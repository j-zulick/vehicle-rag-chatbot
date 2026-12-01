import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { answerWithRetrieval } from "../src/answer-retrieval.mjs";
import { scopeLandCruiserQuestion } from "../src/land-cruiser.mjs";
import { recheckCitation, retrieveScopedPassages } from "../src/scoped-retrieval.mjs";
import { createSupabaseRetrieval } from "../src/supabase-retrieval.mjs";

const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
const question = "Was AHC offered on the 2007 U.S. Land Cruiser?";
const vehicle = scopeLandCruiserQuestion({ question, corpus }).vehicles[0];
const factory = corpus.passages.find(row => row.scope.year === 2007);
const forum = { ...factory, id: "synthetic-forum-experience", outcome: "owner_report",
  source: { ...factory.source, id: "forum-sample", title: "Synthetic forum observation", url: "https://example.com/synthetic", kind: "forum_experience" } };
const inputs = { vehicle, topic: factory.topic, query: question };

function fixtureAdapter(rows, calls = []) {
  return createSupabaseRetrieval({
    url: "https://fixture.supabase.co", apiKey: "fixture-client", readToken: "fixture-read",
    async fetchImpl(url, request) {
      assert.equal(request.headers.authorization, "Bearer fixture-read");
      assert.equal(request.redirect, "error");
      calls.push(url);
      if (url.pathname.endsWith("/rpc/rpc_resolve_vehicle")) {
        assert.deepEqual(JSON.parse(request.body), { p_make: "Toyota", p_model: "Land Cruiser", p_market: "US", p_year: 2007 });
        return Response.json({ make_canonical: vehicle.makeId, model_canonical: vehicle.modelId, series_code: null, reason: "market_rule:US:2007" });
      }
      return Response.json(rows.map(passage => ({ passage })));
    },
  });
}

test("the Supabase adapter filters scope before ranking and rechecks returned rows", async () => {
  const calls = [];
  const decoy = { ...forum, id: "foreign", scope: { ...vehicle, market: "ca" } };
  const adapter = fixtureAdapter([factory, forum, decoy], calls);
  const result = await adapter.retrieve(inputs);
  assert.deepEqual(result.accepted.map(item => item.kind).sort(), ["forum_experience", "toyota_factory"]);
  assert.deepEqual(result.excluded.map(item => item.reason), ["wrong_market"]);
  assert.deepEqual(calls.map(url => url.pathname), ["/rest/v1/rpc/rpc_resolve_vehicle", "/rest/v1/vehicle_rag_reviewed_passages"]);
  const params = calls[1].searchParams;
  assert.deepEqual([params.get("model_id"), params.get("series_id"), params.get("market"), params.get("model_year"), params.get("chassis_id")],
    ["eq.TOYOTA_LAND_CRUISER_FULLSIZE", "eq.J100", "eq.us", "eq.2007", "is.null"]);
  const merged = await answerWithRetrieval({ question, corpus }, { retrieval: adapter });
  assert.deepEqual(merged.answer.citations.map(row => row.id), [factory.id]);
  assert.deepEqual(merged.answer.forumExperience.map(row => row.id), [forum.id]);
  assert.ok(merged.answer.retrieval[0].accepted.every(row => !Object.hasOwn(row, "row")));
  const ambiguous = await answerWithRetrieval({ question: "Was AHC offered on the Land Cruiser?", corpus }, { retrieval: adapter });
  assert.equal(ambiguous.answer.status, "clarification_needed");
  assert.equal(calls.length, 4);
});

test("source revision rechecks keep stale and absent passages off the answer", async () => {
  const row = { ...factory, source: { ...factory.source, revision: "observed-r1" } };
  const snapshot = { sourceId: row.source.id, revision: row.source.revision, passages: [row] };
  assert.equal(await recheckCitation(row, async () => snapshot), "verified");
  const states = await Promise.all([
    recheckCitation(row, async () => ({ ...snapshot, revision: "observed-r2" })),
    recheckCitation(row, async () => ({ ...snapshot, passages: [] })),
    recheckCitation(row, async () => { throw new Error("source unavailable"); }),
  ]);
  assert.deepEqual(states, ["changed_source", "missing_passage", "verification_unavailable"]);
  for (const state of states) {
    const result = retrieveScopedPassages({ ...inputs, rows: [{ ...row, recheck: state }] });
    assert.equal(result.outcome, "verification_hold");
    assert.deepEqual(result.accepted, []);
    assert.equal(result.excluded[0].reason, state);
  }
});

test("a supplement with conflicting factory passages is held before applying ranking or cutoffs", async () => {
  const contradictory = { ...factory, id: "contradictory", summary: "Synthetic disagreement", outcome: "not_offered" };
  const result = retrieveScopedPassages({ ...inputs, rows: [factory, forum, contradictory], limit: 1 });
  assert.equal(result.outcome, "conflicting_evidence");
  assert.equal(result.excluded.filter(row => row.reason === "conflicting_evidence").length, 2);
  assert.equal(result.accepted[0].kind, "forum_experience");
  const route = await answerWithRetrieval({ question, corpus }, { retrieval: fixtureAdapter([factory, contradictory]) });
  assert.equal(route.answer.status, "conflicting_evidence");
  assert.deepEqual(route.answer.citations, []);
});
