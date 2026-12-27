"""Role-specific curriculum and deterministic coverage checks.

This is instruction conditioning and validation, not model-weight training or a
claim that the agents ran. Live provider/tool capability must be verified separately.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CURRICULUM = ROOT / "agents" / "agent_curriculum.json"
ROUTING = ROOT / "agents" / "task_routing.json"


class TrainingError(ValueError):
    pass


def validate_curriculum(curriculum: dict[str, Any], routing: dict[str, Any]) -> dict[str, int]:
    captains, roles = curriculum.get("captains", {}), curriculum.get("roles", {})
    routed = routing.get("captains", {})
    if set(captains) != set(routed):
        raise TrainingError("Captain curriculum does not match registered routing.")
    expected = set()
    count_pairs = 0
    for captain_id, spec in routed.items():
        cap = captains[captain_id]
        if cap.get("team") != spec.get("team") or not cap.get("mission") or not cap.get("procedure"):
            raise TrainingError(f"Incomplete captain curriculum: {captain_id}")
        paired = set()
        for pair in spec["role_pairs"]:
            worker, checker = pair["primary"], pair["checker"]
            if worker == checker or worker in paired or checker in paired:
                raise TrainingError(f"Non-independent or duplicated role pair: {captain_id}")
            paired.update((worker, checker))
            count_pairs += 1
            for role, kind, partner in ((worker, "primary_worker", checker), (checker, "independent_checker", worker)):
                agent_id = f"{captain_id}/{role}"
                expected.add(agent_id)
                profile = roles.get(agent_id, {})
                if (profile.get("agent_id") != agent_id or profile.get("captain") != captain_id
                        or profile.get("team") != spec["team"] or profile.get("kind") != kind
                        or profile.get("partner_id") != f"{captain_id}/{partner}"
                        or not all(profile.get(k) for k in ("mission", "expected_output", "procedure", "required_evidence"))):
                    raise TrainingError(f"Incomplete or inconsistent profile: {agent_id}")
        if paired != set(spec["children"]):
            raise TrainingError(f"Unpaired children: {captain_id}")
    if set(roles) != expected:
        raise TrainingError("Role curriculum has missing or unregistered IDs.")
    return {"captains": len(captains), "child_roles": len(roles), "independent_pairs": count_pairs}


@lru_cache(maxsize=1)
def load_curriculum() -> dict[str, Any]:
    curriculum = json.loads(CURRICULUM.read_text(encoding="utf-8"))
    routing = json.loads(ROUTING.read_text(encoding="utf-8"))
    validate_curriculum(curriculum, routing)
    return curriculum


def profile_for(agent_id: str) -> dict[str, Any]:
    profile = load_curriculum()["roles"].get(agent_id)
    if not profile:
        raise TrainingError(f"No registered training profile for {agent_id}")
    return profile


def role_pair(captain_id: str, primary: str, checker: str) -> tuple[dict[str, Any], dict[str, Any]]:
    worker = profile_for(f"{captain_id}/{primary}")
    reviewer = profile_for(f"{captain_id}/{checker}")
    if worker["kind"] != "primary_worker" or reviewer["kind"] != "independent_checker" or worker["partner_id"] != reviewer["agent_id"] or reviewer["partner_id"] != worker["agent_id"]:
        raise TrainingError("Requested training roles are not an independent registered pair.")
    return worker, reviewer


def prompt_profile(profile: dict[str, Any]) -> str:
    return json.dumps({k: profile[k] for k in ("agent_id", "mission", "procedure", "expected_output", "required_evidence")}, ensure_ascii=False)


def manager_context() -> dict[str, Any]:
    curriculum = load_curriculum()
    return {
        "curriculum_status": "INSTRUCTIONS_DEFINED_NOT_LIVE_EXECUTION_CERTIFIED",
        "policy": curriculum["policy"],
        "captains": {key: {"mission": cap["mission"], "outputs": cap["outputs"],
                           "primary_checker_pairs": [[r["agent_id"], r["partner_id"]]
                            for r in curriculum["roles"].values()
                            if r["captain"] == key and r["kind"] == "primary_worker"]}
                     for key, cap in curriculum["captains"].items()},
    }


if __name__ == "__main__":
    summary = validate_curriculum(load_curriculum(), json.loads(ROUTING.read_text(encoding="utf-8")))
    print(json.dumps({"state": "CURRICULUM_VALIDATED", **summary,
                      "model_weights_trained": False, "live_agents_executed": False}, indent=2))
