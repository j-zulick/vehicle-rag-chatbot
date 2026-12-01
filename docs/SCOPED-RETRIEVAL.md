# Scoped retrieval

## Keyless replay

Run `npm run evaluate --silent` to reproduce the exact filter and keyword results. The shipped fixture contains reviewed Toyota summaries and synthetic decoys. Each case lists expected passages and its hold decision. The normalization dry run emits accepted, duplicate, and unresolved inputs. It leaves the existing ingestion pipeline alone.

`recheckCitation` accepts a reviewed passage with an expected `source.revision` and a source lookup. Its contract expects the retrieved document identity, revision, and matching passage ID, locator, and summary. The caller can retain the result as the pilot record’s `recheck` field. A known change, missing passage, or unavailable recheck excludes that record from candidate selection.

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
