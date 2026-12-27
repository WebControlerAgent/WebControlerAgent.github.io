"""Offline curriculum drills: test every registered pair and runtime prompt wiring.

No provider calls, site edits, deployment or model-weight training occur here.
"""
from __future__ import annotations
import copy
import json
import unittest
from unittest.mock import patch

from controller.agent_training import load_curriculum, role_pair, manager_context, validate_curriculum, TrainingError
from controller.task_dispatcher import prepare_assignment, load_json, ROUTING_PATH, SITES_PATH, DispatchError
from controller.model_worker_runtime import run_runtime


class AgentTrainingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.curriculum = load_curriculum()
        cls.routing = load_json(ROUTING_PATH)
        cls.sites = load_json(SITES_PATH)
        cls.site = next(s for s in cls.sites["sites"] if s.get("enabled") and s.get("authorized"))

    def task(self, **updates):
        return {
            "task_id": "training-fixture",
            "site": self.site["id"], "repository": self.site["repository"],
            "parent_captain": "publisher", "task_type": "feature_or_visual_change",
            "objective": "Offline fixture. Prepare a role-appropriate proposal only.",
            "allowed_paths": ["public/"], "constraints": ["No production writes", "No live deployment"],
            "success_criteria": ["Return evidence and independent review"], **updates,
        }

    def test_curriculum_covers_all_99_roles_without_execution_claim(self):
        self.assertEqual(validate_curriculum(self.curriculum, self.routing), {
            "captains": 9, "child_roles": 90, "independent_pairs": 45,
        })
        self.assertEqual(manager_context()["curriculum_status"], "INSTRUCTIONS_DEFINED_NOT_LIVE_EXECUTION_CERTIFIED")

    def test_each_of_45_pairs_can_prepare_a_scoped_training_dispatch(self):
        for captain, info in self.routing["captains"].items():
            for pair in info["role_pairs"]:
                with self.subTest(captain=captain, pair=pair["primary"]):
                    result = prepare_assignment(self.task(
                        parent_captain=captain,
                        task_type=f"role:{captain}/{pair['primary']}",
                    ), self.routing, self.sites)
                    primary, checker = result["assignments"]
                    self.assertEqual(primary["agent_id"], f"{captain}/{pair['primary']}")
                    self.assertEqual(checker["agent_id"], f"{captain}/{pair['checker']}")
                    self.assertEqual(primary["training_profile"]["partner_id"], checker["agent_id"])
                    self.assertTrue(result["acceptance_gate"]["captain_must_approve"])
                    self.assertEqual(result["status"], "READY_FOR_WORKER_ADAPTER")

    def test_missing_or_mismatched_curriculum_is_blocked(self):
        changed = copy.deepcopy(self.curriculum)
        del changed["roles"]["qa/ui-tester"]
        with self.assertRaises(TrainingError):
            validate_curriculum(changed, self.routing)
        with self.assertRaises(TrainingError):
            role_pair("qa", "ui-tester", "journey-reviewer")

    def test_checker_is_not_a_primary_route(self):
        with self.assertRaises(DispatchError):
            prepare_assignment(self.task(parent_captain="qa", task_type="role:qa/visual-regression-checker"),
                               self.routing, self.sites)

    def test_role_route_does_not_cross_captain(self):
        with self.assertRaises(DispatchError):
            prepare_assignment(self.task(parent_captain="qa", task_type="role:seo-agent/metadata-worker"),
                               self.routing, self.sites)

    def test_role_conditioned_model_prompts_and_independent_evidence(self):
        proposal = {"summary": "Fixture proposal", "evidence": ["Source text supplied by fixture"],
                    "files": [{"path": "public/example.json", "content": "{}"}]}
        review = {"independent_summary": "Read-only static fixture review",
                  "independent_evidence": ["Inspected the proposed content and allowed path"],
                  "findings": [], "recommendation": "APPROVE_FOR_CAPTAIN_REVIEW"}
        with patch("controller.model_worker_runtime.api_json", side_effect=[proposal, review]) as api:
            result = run_runtime(self.task(), "not-a-real-key", "mock-model")
        self.assertEqual(api.call_count, 2)
        self.assertIn("publisher/frontend-worker", api.call_args_list[0].args[2])
        self.assertIn("publisher/frontend-reviewer", api.call_args_list[1].args[2])
        self.assertEqual(result["state"], "READY_FOR_CAPTAIN_REVIEW")
        self.assertFalse(result["security"]["proposal_applied"])
        self.assertFalse(result["security"]["automatic_deploy"])
        with patch("controller.model_worker_runtime.api_json",
                   side_effect=[proposal, dict(review, independent_evidence=[])]) as api:
            result = run_runtime(self.task(), "not-a-real-key", "mock-model")
        self.assertEqual(result["state"], "VERIFYING")


if __name__ == "__main__":
    unittest.main()
