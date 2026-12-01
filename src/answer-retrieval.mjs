import { withAnswerReceipt } from "./answer-receipt.mjs";
import { withReviewedCatalog } from "./catalog.mjs";
import { composeLandCruiserAnswer, scopeLandCruiserQuestion } from "./land-cruiser.mjs";
import { decideLandCruiserResearch } from "./research-decision.mjs";
import { createSupabaseRetrieval } from "./supabase-retrieval.mjs";

export function supabaseFromEnvironment(env = process.env) {
  return createSupabaseRetrieval({
    url: env.VEHICLE_SUPABASE_URL, apiKey: env.VEHICLE_SUPABASE_API_KEY, readToken: env.VEHICLE_SUPABASE_READ_TOKEN,
  });
}

export async function prepareAnswerCorpus(input, { catalogDir, retrieval } = {}) {
  const corpus = await withReviewedCatalog(input.corpus, catalogDir);
  if (!retrieval) return { corpus, runs: [] };
  const scope = scopeLandCruiserQuestion({ ...input, corpus });
  const topic = "ahc_availability";
  if (scope.decision || !scope.topics.includes(topic)) return { corpus, runs: [] };
  const runs = await Promise.all(scope.vehicles.filter(vehicle => vehicle.status === "resolved").map(async vehicle => ({
    vehicle, topic, ...await retrieval.retrieve({ vehicle, topic, query: input.question }),
  })));
  const passages = runs.flatMap(run => run.accepted.filter(item => item.kind === "toyota_factory").map(item => item.row));
  return { corpus: { ...corpus, passages: [...corpus.passages, ...passages] }, runs };
}

export function applyRetrievalReceipt(answer, runs) {
  if (!runs.length) return withAnswerReceipt(answer);
  const conflicts = new Set(runs.filter(run => run.outcome === "conflicting_evidence").map(run => run.vehicle.year));
  if (conflicts.size) {
    const held = fact => conflicts.has(fact.year) && fact.topic === "ahc_availability";
    answer = composeLandCruiserAnswer({ market: answer.market, vehicles: answer.vehicles, retrieved: [{
      citations: answer.citations.filter(fact => !held(fact)),
      missing: answer.missing.filter(fact => !held(fact)),
      evidence: answer.evidence.map(fact => held(fact) ? { ...fact, outcome: "conflicting_evidence" } : fact),
    }] });
  }
  return withAnswerReceipt({
    ...answer,
    retrieval: runs.map(run => ({
      scope: run.vehicle, topic: run.topic, outcome: run.outcome,
      ...(run.resolverReason ? { reason: run.resolverReason } : {}),
      accepted: run.accepted.map(({ row, ...item }) => item), excluded: run.excluded,
    })),
    forumExperience: runs.flatMap(run => run.accepted.filter(item => item.kind === "forum_experience").map(item => ({
      id: item.passageId, source: item.row.source, scope: item.row.scope,
      summary: item.row.summary, locator: item.row.locator,
    }))),
  });
}

export async function answerWithRetrieval(input, options) {
  const { corpus, runs } = await prepareAnswerCorpus(input, options);
  const route = decideLandCruiserResearch({ ...input, corpus });
  const answer = applyRetrievalReceipt(route.answer, runs);
  const gaps = route.gaps?.filter(gap => answer.missing?.some(row => row.year === gap.year && row.topic === gap.topic));
  if (gaps?.length === 0) return { answer, decision: "evidence_hold" };
  return { ...route, ...(gaps ? { gaps } : {}), answer };
}
