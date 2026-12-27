# AIWCU role training and qualification

## Training definition
The 99 roles use the existing model providers and tools with narrowly scoped, role-conditioned instructions. A curriculum is not fine-tuning, nor proof of work. The primary worker and independent checker must have different role IDs.

## Qualification ladder

1. Curriculum defined: mission, procedure, expected output, evidence and partner.
2. Offline dispatch drill: exact site/repository scope and trained pair selected; no model call.
3. Adapter readiness: executable, bounded permission and tool prerequisites verified.
4. Live practice: use an approved read-only fixture or isolated patch proposal with source evidence.
5. Independent verification: separate result, actual checks, unresolved limitations recorded.
6. Captain acceptance: review evidence; never auto-merge or deploy.

## Run the offline training drills

```bash
python controller/agent_training.py
python -m unittest discover -s controller -p 'test_*.py' -v
python -m unittest discover -s tests/worker_contract -p 'test_*.py' -v
```

The tests cover all 45 paired dispatch routes. They are deterministic fixture checks, not 45 live provider tasks.

## Next controlled live practice

- SEO: authorized homepage metadata/robots/sitemap read-only audit with separate checker.
- Quality: authorized UI and functional smoke test; record actual browser output.
- Diagnostics: analyze a known redacted failing workflow, reproduce it and distinguish cause from hypothesis.
- Repair: bounded patch on a disposable checkout; independently review diff and regression tests; no target write.
- Publishing: release candidate verification; no real deployment without owner approval.
- Research, Media, Innovation: authorize source material and verify adapters before running; record provenance, evidence and limitations.
- Operations: plan a one-site task graph, validate state transitions and verify completion evidence.

Do not schedule an autonomous loop, auto-spend model credits, or expand permissions from these training profiles.
