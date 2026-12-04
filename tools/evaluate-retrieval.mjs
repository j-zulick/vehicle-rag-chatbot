import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeReviewedSample } from "../src/normalization-pilot.mjs";
import { evaluateRetrieval } from "../src/retrieval-evaluation.mjs";

const read = async name => JSON.parse(await readFile(new URL("../fixtures/" + name, import.meta.url), "utf8"));
const [corpus, evaluation] = await Promise.all([read("land-cruiser.json"), read("retrieval-evaluation.json")]);
const base = corpus.passages[1];
const decoys = [
  { ...base, id: "synthetic-canadian-decoy", scope: { ...base.scope, market: "ca" } },
  { ...base, id: "synthetic-wrong-year-decoy", scope: { ...base.scope, year: 2004 } },
];

// Each case is checked as it is measured; a wrong-year or wrong-market pick fails the run.
const baselines = evaluateRetrieval({ corpus, evaluation, decoys });
const pilot = normalizeReviewedSample(evaluation.sample, corpus.identity);
assert.deepEqual(pilot.accepted.map(row => row.id), ["exact", "alias"]);
assert.deepEqual(pilot.duplicates, ["duplicate"]);
assert.equal(pilot.unresolved.length, 3);
console.log(JSON.stringify({ evidence: "deterministic_fixture", baselines, normalization: pilot }, null, 2));
