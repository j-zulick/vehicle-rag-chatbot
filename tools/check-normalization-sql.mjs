import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const [engine] = process.argv.slice(2);
if (!engine) throw new Error("Supply the path to a disposable PGlite module");
const { PGlite } = await import(pathToFileURL(engine));
const db = new PGlite();
try {
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await db.exec(await readFile(new URL("../migrations/050_reviewed_passages.sql", import.meta.url), "utf8"));
  const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
  const [row] = corpus.passages;
  const values = [row.id, row.scope.makeId, row.scope.modelId, row.scope.seriesId,
    row.scope.market, row.scope.year, row.topic, JSON.stringify(row)];
  const insert = "INSERT INTO public.vehicle_rag_reviewed_passages " +
    "(passage_id, make_id, model_id, series_id, market, model_year, topic, passage) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)";
  await db.query(insert, values);
  await assert.rejects(db.query(insert, values), { code: "23505" });
  await assert.rejects(db.query(insert, ["wrong-scope", ...values.slice(1, 4), "ca", ...values.slice(5, 7),
    JSON.stringify({ ...row, id: "wrong-scope" })]), { code: "23514" });
  const read = await db.query("SELECT passage->>'id' AS id FROM public.vehicle_rag_reviewed_passages " +
    "WHERE make_id=$1 AND model_id=$2 AND series_id=$3 AND market=$4 AND model_year=$5 AND topic=$6", values.slice(1, 7));
  assert.deepEqual(read.rows, [{ id: row.id }]);
  await db.exec("SET ROLE anon");
  await assert.rejects(db.query("SELECT * FROM public.vehicle_rag_reviewed_passages"), { code: "42501" });
  console.log(JSON.stringify({ engine: "disposable PGlite", migration: "passed", scope: "passed", duplicates: "rejected", anonymousRead: "denied" }));
} finally {
  await db.close();
}
