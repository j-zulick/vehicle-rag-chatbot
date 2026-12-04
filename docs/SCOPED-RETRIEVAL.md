# Scoped retrieval

## Keyless replay

Run `npm run evaluate --silent` to reproduce the exact filter and keyword results. The shipped fixture contains reviewed Toyota summaries and synthetic decoys. Each case lists expected passages and its hold decision. The normalization dry run emits accepted, duplicate, and unresolved inputs. It leaves the existing ingestion pipeline alone.

`recheckCitation` accepts a reviewed passage with an expected `source.revision` and a source lookup. Its contract expects the retrieved document identity, revision, and matching passage ID, locator, and summary. The caller can retain the result as the pilot record’s `recheck` field. A known change, missing passage, or unavailable recheck excludes that record from candidate selection.

### Per-case metrics

Each case in both modes reports:

- `eligibleCorpus`: passages whose make, model, market, year and series exactly match the resolved vehicle, on the asked topic, with a current review. The evaluator computes this set itself, so a retriever cannot widen it.
- `eligibleExpected` and `retrievedRelevant`: labeled passages inside the eligible set, and how many of those were returned.
- `requestedK`, `achievableK` (requested k capped at the eligible count) and `returned`.
- `wrongYearPicks` and `wrongMarketPicks`, counted separately. A row can count in both.
- `recall`: retrieved relevant over eligible expected. It is `not_applicable` when the vehicle is unresolved (`vehicle_hold`), nothing is eligible (`no_eligible`), or the labeled answer is a hold (`expected_hold`).
- `decision`: the cited passages with source and locator, or the hold.

Any wrong-year, wrong-market or out-of-scope pick fails the run, even if recall stays the same or improves. Retrieval is never widened to fill k.

The `stress` cases in `fixtures/retrieval-evaluation.json` are labeled synthetic. Each derives its rows from a reviewed passage:

| Case | Requested k | Eligible | Returned | Decision |
| --- | ---: | ---: | ---: | --- |
| `fewer-than-k` (2007 U.S.) | 3 | 1 | 1 | Cites `lc-2007-brochure`, recall 1/1 |
| `zero-eligible` (2005 U.S., only Canadian and 2004 near-misses) | 8 | 0 | 0 | Hold `no_eligible`, recall not applicable |
| `conflicting-eligible` (2007 U.S. plus a contradictory factory row) | 8 | 2 | 0 | Hold `conflicting_evidence` |

## Disposable database check

With Node.js 22 or later, install `@electric-sql/pglite@0.5.16` into a temporary prefix and run the same test as CI.

```sh
vehicle_sql_check=$(mktemp -d)
npm install --prefix "$vehicle_sql_check" --no-audit --no-fund --ignore-scripts @electric-sql/pglite@0.5.16
node tools/check-normalization-sql.mjs "$vehicle_sql_check/node_modules/@electric-sql/pglite/dist/index.js"
```

Expect a JSON receipt showing successful migration and scope checks, duplicate rejection, and anonymous-read denial. The runner uses an in-memory database and closes it on completion.

## Optional managed data adapter

An approved deployment needs the existing `rpc_resolve_vehicle` RPC, the candidate `migrations/050_reviewed_passages.sql` on an approved database, and a separately granted reader role limited to the reviewed passage table. The migration creates a separate table with row-level security. A bounded reviewed sample must be loaded by the database owner through an approved import. Use a server-side project URL in `VEHICLE_SUPABASE_URL`, its application key in `VEHICLE_SUPABASE_API_KEY`, and a reader bearer in `VEHICLE_SUPABASE_READ_TOKEN`. Start with `npm run serve`. The request sends normalized vehicle identity to the resolver and selects up to 50 exact-scope rows from the pilot table. If it sees a larger result, a resolver disagreement, or an unavailable connection, the receipt gives the reason and the bundled example remains available.

Hosted acceptance requires an approved scoped read plus a known passage and wrong-scope negatives on that target. The current release candidate verifies the HTTP contract with deterministic fixtures and exercises the SQL migration in disposable Postgres.
