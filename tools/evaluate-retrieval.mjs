import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeReviewedSample } from "../src/normalization-pilot.mjs";
import { scopeLandCruiserQuestion } from "../src/land-cruiser.mjs";
import { retrieveScopedPassages } from "../src/scoped-retrieval.mjs";

const read = async name => JSON.parse(await readFile(new URL("../fixtures/" + name, import.meta.url), "utf8"));
const [corpus, evaluation] = await Promise.all([read("land-cruiser.json"), read("retrieval-evaluation.json")]);
const base = corpus.passages[1];
const decoys = [
  { ...base, id: "synthetic-canadian-decoy", scope: { ...base.scope, market: "ca" } },
  { ...base, id: "synthetic-wrong-year-decoy", scope: { ...base.scope, year: 2004 } },
];
const rows = [...corpus.passages, ...decoys];

const baselines = ["exact", "keyword"].map(mode => {
  const cases = evaluation.queries.map(item => {
    const scope = scopeLandCruiserQuestion({ question: item.question, corpus });
    const vehicle = scope.vehicles?.[0];
    const resolved = vehicle?.status === "resolved";
    const result = retrieveScopedPassages({ rows, vehicle, topic: "ahc_availability", query: item.question, mode });
    const accepted = result.accepted.map(row => row.passageId);
    const recovered = item.expected.filter(id => accepted.includes(id)).length;
    assert.equal(resolved, item.resolved, item.id);
    assert.equal(result.outcome, item.outcome, item.id);
    assert.deepEqual([...accepted].sort(), [...item.expected].sort(), item.id);
    return { id: item.id, resolved, expected: item.expected.length, recovered, outcome: result.outcome,
      wrongScopeExcluded: result.excluded.filter(row => row.reason.startsWith("wrong_")).length };
  });
  const count = key => cases.reduce((total, row) => total + row[key], 0);
  const holds = evaluation.queries.filter(item => item.outcome !== "retrieved").length;
  return { mode, resolverCoverage: { resolved: cases.filter(row => row.resolved).length, total: cases.length },
    correctPassageRecall: { recovered: count("recovered"), labeled: count("expected") },
    excludedWrongScope: count("wrongScopeExcluded"), correctHolds: { achieved: holds, labeled: holds }, cases };
});
const pilot = normalizeReviewedSample(evaluation.sample, corpus.identity);
assert.deepEqual(pilot.accepted.map(row => row.id), ["exact", "alias"]);
assert.deepEqual(pilot.duplicates, ["duplicate"]);
assert.equal(pilot.unresolved.length, 3);
console.log(JSON.stringify({ evidence: "deterministic_fixture", baselines, normalization: pilot }, null, 2));
