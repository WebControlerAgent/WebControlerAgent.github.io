"""Evidence-gated, read-only multi-team project qualification."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from urllib.parse import quote

from controller.agent_checks import check_target_repo, http_json
from controller import seo_worker, health_worker

READY = "READY_FOR_CAPTAIN_REVIEW"
SAFE_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")


def check_branch(repository, branch):
    status, body = http_json(
        f"https://api.github.com/repos/{repository}/branches/{quote(branch, safe='')}"
    )
    data = json.loads(body)
    sha = data.get("commit", {}).get("sha", "")
    ok = status == 200 and data.get("name") == branch and bool(re.fullmatch(r"[a-f0-9]{40}", sha))
    return ok, f"Branch {branch}: HTTP {status}; commit {sha if ok else 'unverified'}"


def parse_chat_request(body):
    lines = body.splitlines()
    match = re.fullmatch(r"Active site: [^\r\n]+ \(([A-Za-z0-9_-]+)\)", lines[1]) if len(lines) >= 2 else None
    marker = "LATEST USER INSTRUCTION — this is the only request to answer or act on now:"
    if not match or marker not in lines or "\n".join(lines[lines.index(marker)+1:]).strip().lower() not in {"/project-audit", "project audit"}:
        raise ValueError("Expected exact project audit instruction and active site.")
    return match.group(1)


def run_project_audit(site_id, sites, project_id, repo_fn=check_target_repo,
                      branch_fn=check_branch, seo_fn=seo_worker.execute_task,
                      qa_fn=health_worker.execute_task):
    if not SAFE_ID.fullmatch(project_id) or not SAFE_ID.fullmatch(site_id):
        raise ValueError("Invalid project or site identifier")
    matches = [s for s in sites.get("sites", []) if s.get("id") == site_id
               and s.get("enabled") is True and s.get("authorized") is True]
    if len(matches) != 1:
        raise ValueError("Site is not uniquely enabled and authorized")
    site = matches[0]
    repo, branch = site.get("repository", ""), site.get("branch", "")
    if not REPO.fullmatch(repo) or not branch or not site.get("live_url", "").startswith(("http://", "https://")):
        raise ValueError("Invalid authorized repository, branch, or live URL")

    def probe(fn, *args):
        try:
            ok, evidence = fn(*args)
            return {"passed": ok is True and isinstance(evidence, str) and bool(evidence.strip()),
                    "evidence": str(evidence)[:4000]}
        except Exception as exc:
            return {"passed": False, "evidence": f"{type(exc).__name__}: {exc}"[:4000]}

    primary = probe(repo_fn, repo)
    checker = probe(branch_fn, repo, branch)
    stages = [{"team": "Repository research", "state": READY if primary["passed"] and checker["passed"] else "VERIFYING",
               "primary": primary, "checker": checker,
               "verification": "Separate repository and branch API checks"}]
    for team, kind, fn in (("SEO", "seo_issue", seo_fn), ("QA", "read_only_health_check", qa_fn)):
        task = {"task_id": f"{project_id}-{team.lower()}", "site": site_id,
                "repository": repo, "task_type": kind,
                "objective": f"Read-only project qualification: {team} evidence"}
        try:
            result = fn(task, sites)
            p, c = result.get("primary_result", {}), result.get("independent_checker_result", {})
            verified = (
                result.get("task_id") == task["task_id"] and result.get("site") == site_id
                and result.get("repository") == repo and result.get("state") == READY
                and result.get("contract_gate", {}).get("state") == READY
                and result.get("evidence_consistent") is True
                and result.get("write_access") is False
                and result.get("automatic_merge") is False and result.get("automatic_deploy") is False
                and p.get("task_id") == c.get("task_id") == task["task_id"]
                and bool(p.get("agent_id")) and bool(c.get("agent_id")) and p.get("agent_id") != c.get("agent_id")
                and p.get("state") == "DONE" and c.get("state") == "REVIEWED"
                and bool(p.get("evidence")) and bool(c.get("independent_evidence"))
                and not p.get("changed_files")
            )
            stages.append({"team": team, "state": READY if verified else "VERIFYING",
                           "primary": p, "checker": c,
                           "verification": "Separate SEO implementations" if team == "SEO" else "Repeated QA check; same implementation"})
        except Exception as exc:
            stages.append({"team": team, "state": "VERIFYING", "error": f"{type(exc).__name__}: {exc}"[:1000]})
    return {"project_id": project_id, "site": site_id, "repository": repo,
            "state": READY if all(s["state"] == READY for s in stages) else "VERIFYING",
            "stages": stages, "project_completed": False, "write_access": False,
            "automatic_merge": False, "automatic_deploy": False, "captain_approval_required": True,
            "scope": "Repository reachability and branch, technical SEO, live-site health; not full project qualification."}


def format_comment(report):
    lines = ["**Project Audit Result**", "", f"State: **{report['state']}**",
             f"Site: {report.get('site', 'unverified')}", ""]
    for stage in report.get("stages", []):
        lines += [f"### {stage['team']}: {stage['state']}", stage.get("verification", "Execution failed")]
        for name, field in (("Primary", "primary"), ("Checker", "checker")):
            evidence = stage.get(field, {}).get("evidence", stage.get(field, {}).get("independent_evidence", "Not available"))
            lines.append(f"- {name}: {str(evidence)[:3000]}")
        if stage.get("error"):
            lines.append("Error: " + stage["error"])
    if report.get("error"):
        lines.append("Error: " + report["error"])
    lines.extend(["", "Read-only qualification only. No target files changed; no merge, deployment, or project completion. Captain review required."])
    return "\n".join(lines) + "\n"


def main():
    import os
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site")
    parser.add_argument("--project", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--comment", required=True)
    args = parser.parse_args()
    try:
        site = args.site if args.site else parse_chat_request(os.environ.get("ISSUE_BODY", ""))
        config = json.loads(Path("controller/sites.json").read_text(encoding="utf-8"))
        report = run_project_audit(site, config, args.project)
    except Exception as exc:
        report = {"state": "BLOCKED", "error": f"{type(exc).__name__}: {exc}"[:1000],
                  "project_completed": False, "automatic_merge": False, "automatic_deploy": False}
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    Path(args.comment).write_text(format_comment(report), encoding="utf-8")
    print(report["state"])
    return 0 if report["state"] == READY else 2


if __name__ == "__main__":
    raise SystemExit(main())
