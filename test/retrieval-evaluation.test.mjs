import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { checkCase, deriveRows, evaluateRetrieval, measureCase } from "../src/retrieval-evaluation.mjs";
import { rankKeywords, retrieveScopedPassages } from "../src/scoped-retrieval.mjs";

const read = async name => JSON.parse(await readFile(new URL("../fixtures/" + name, import.meta.url), "utf8"));
const [corpus, evaluation] = await Promise.all([read("land-cruiser.json"), read("retrieval-evaluation.json")]);
const base = corpus.passages[1];
const decoys = [
  { ...base, id: "synthetic-canadian-decoy", scope: { ...base.scope, market: "ca" } },
  { ...base, id: "synthetic-wrong-year-decoy", scope: { ...base.scope, year: 2004 } },
];
const today = "2026-12-04";
const byId = (list, id) => list.find(row => row.id === id);

test("the seven baseline cases keep their published aggregates and gain per-case scope metrics", () => {
  for (const run of evaluateRetrieval({ corpus, evaluation, decoys, today })) {
    assert.equal(run.cases.length, 7);
    assert.deepEqual(run.resolverCoverage, { resolved: 4, total: 7 });
    assert.deepEqual(run.correctPassageRecall, { recovered: 4, labeled: 4 });
    assert.deepEqual(run.correctHolds, { achieved: 4, labeled: 4 });
    assert.equal(run.excludedWrongScope, 20);
    assert.deepEqual(run.wrongScopePicks, { year: 0, market: 0 });
    const decoyCase = byId(run.cases, "match-with-decoys");
    assert.deepEqual([decoyCase.eligibleCorpus, decoyCase.eligibleExpected, decoyCase.retrievedRelevant, decoyCase.requestedK, decoyCase.returned],
      [2, 2, 2, 8, 2]);
    assert.deepEqual(byId(run.cases, "alias").decision.citations.map(row => row.sourceId), ["lc-2007-brochure"]);
    assert.deepEqual(byId(run.cases, "ambiguous").recall, { status: "not_applicable", reason: "vehicle_hold" });
  }
});

test("fewer eligible than requested, zero eligible, and conflicting eligible evidence", () => {
  for (const run of evaluateRetrieval({ corpus, evaluation, decoys, today })) {
    const fewer = byId(run.stress, "fewer-than-k");
    assert.deepEqual([fewer.requestedK, fewer.eligibleCorpus, fewer.achievableK, fewer.returned], [3, 1, 1, 1]);
    assert.deepEqual(fewer.recall, { status: "measured", recovered: 1, eligibleExpected: 1, value: 1 });

    const none = byId(run.stress, "zero-eligible");
    assert.equal(none.eligibleCorpus, 0);
    assert.equal(none.returned, 0);
    assert.deepEqual(none.decision, { hold: "no_eligible" });
    assert.deepEqual(none.recall, { status: "not_applicable", reason: "no_eligible" });
    assert.ok(none.wrongScopeExcluded >= 2, "near-miss rows are excluded, not substituted");

    const conflict = byId(run.stress, "conflicting-eligible");
    assert.deepEqual([conflict.eligibleCorpus, conflict.requestedK, conflict.returned], [2, 8, 0]);
    assert.deepEqual(conflict.decision, { hold: "conflicting_evidence" });
    assert.equal(conflict.recall.status, "not_applicable");
  }
});

test("a wrong-scope pick fails the run even when recall stays perfect or improves", () => {
  const rows = [...corpus.passages, ...decoys];
  const item = evaluation.queries.find(row => row.id === "match-with-decoys");
  const leaky = args => {
    const result = retrieveScopedPassages(args);
    const extra = byId(args.rows, "synthetic-canadian-decoy");
    return { ...result, accepted: [...result.accepted, { passageId: extra.id, sourceId: extra.source.id, kind: extra.source.kind, row: extra }] };
  };
  const measured = measureCase({ item, rows, corpus, mode: "keyword", retrieve: leaky, today });
  assert.equal(measured.recall.value, 1);
  assert.deepEqual([measured.wrongMarketPicks, measured.wrongYearPicks], [1, 0]);
  assert.throws(() => checkCase(item, measured), /wrong-scope selection/);

  // Broadening retrieval when nothing is eligible returns more citations but must still fail.
  const zero = evaluation.stress.find(row => row.id === "zero-eligible");
  const broadened = args => {
    const result = retrieveScopedPassages(args);
    if (result.accepted.length) return result;
    const fallback = rankKeywords(args.rows, args.query).slice(0, args.limit);
    return { ...result, outcome: "retrieved", accepted: fallback.map(row => ({ passageId: row.id, sourceId: row.source.id, kind: row.source.kind, row })) };
  };
  const wide = measureCase({ item: zero, rows: deriveRows(rows, zero.rows), corpus, mode: "keyword", retrieve: broadened, today });
  assert.ok(wide.returned > 0);
  assert.ok(wide.wrongYearPicks > 0 && wide.wrongMarketPicks > 0);
  assert.throws(() => checkCase(zero, wide), /wrong-scope selection/);
  assert.throws(() => evaluateRetrieval({ corpus, evaluation, decoys, today, retrieve: broadened }), /wrong-scope selection/);
});

test("synthetic stress rows are derived from reviewed passages and labeled", () => {
  const rows = deriveRows(corpus.passages, evaluation.stress.find(row => row.id === "zero-eligible").rows);
  assert.equal(rows.some(row => row.id === "lc-2005-ahc-availability"), false);
  assert.ok(rows.filter(row => row.synthetic).every(row => row.id.startsWith("synthetic-")));
  assert.throws(() => deriveRows(corpus.passages, { add: [{ from: "missing", id: "x" }] }), /unknown base passage/);
});
