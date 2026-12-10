# Held-out steering-gear evaluation (CA-Q4-RACK-20261209-01)

`run.mjs` reads only the frozen case file `rack-heldout-20261209-v1` (sha256 `d32e8f96a0afa537a9e73b8d1e5379bf185a75f3bdcb67e0677cfca35f349271`, 29 cases written by an independent labeler) and refuses any other bytes. It also refuses a resolver checkout whose tree is not `2fea0d095d5f7535e5bce39cee61a21b325da6f0` or that has local changes.

```sh
node evaluation/heldout/run.mjs CASE_FILE RESOLVER_CHECKOUT NEW_OUTPUT_DIR [--predictions NAME=predictions.json]
```

Arms:
- **A1 year-only** (negative control, gold structured inputs): any model year 2002 returns the first catalog number. The run is invalid unless it gives 7/7 positives and 17 unsupported references, 9 of them on the 14 critical negatives.
- **A2 exact scope** (gold structured inputs): the shipped resolver.
- **B1 deterministic extractor** (prompt text → `extract-deterministic.mjs` → resolver). No model. Its vocabulary comes only from `docs/STEERING-RACK.md` and `fixtures/steering-rack.json`, and it was committed before the held-out prompts were read.
- **B2 predictions**: any `[{id, request}]` file, for example from a local model collector. Its digest is recorded. A predictions file alone does not prove which model made it.

The report covers each arm, overall and per stratum (`same_family`, `other_part_family`, `cross_family`), with denominators: positives retained, justified holds (policy-induced holds broken out), unsupported references, wrong-scope answers on critical negatives, purchase approvals, decision and reason match, and extraction errors by ID.

## Files and results

- `cases-v1.json` is the frozen case file; `cases-v1.json.sha256` records its digest.
- `results-2026-12-09.json` holds the per-arm, per-stratum results of December 9, 2026 (resolver tree `2fea0d09`). Run against a checkout of that tree, the harness reproduces them.
- Structured fields met every gate. Free-text extraction did not and is not a supported input: see the 1.4.0 entry in `CHANGELOG.md`.
