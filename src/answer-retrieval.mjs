import { withReviewedCatalog } from "./catalog.mjs";
import { composeLandCruiserAnswer, scopeLandCruiserQuestion } from "./land-cruiser.mjs";
import { decideLandCruiserResearch } from "./research-decision.mjs";
import { createSupabaseRetrieval } from "./supabase-retrieval.mjs";

export function supabaseFromEnvironment(env = process.env) {
  return createSupabaseRetrieval({
    url: env.VEHICLE_SUPABASE_URL, apiKey: env.VEHICLE_SUPABASE_API_KEY, readToken: env.VEHICLE_SUPABASE_READ_TOKEN,
  });
}

export async function answerWithRetrieval(input, { catalogDir, retrieval } = {}) {
  const corpus = await withReviewedCatalog(input.corpus, catalogDir);
  if (!retrieval) return decideLandCruiserResearch({ ...input, corpus });
  const scope = scopeLandCruiserQuestion({ ...input, corpus });
  if (scope.decision) return decideLandCruiserResearch({ ...input, corpus });
  const topic = "ahc_availability";
  const requests = scope.topics.includes(topic)
    ? scope.vehicles.filter(vehicle => vehicle.status === "resolved").map(async vehicle => ({
      vehicle, topic, ...await retrieval.retrieve({ vehicle, topic, query: input.question }),
    }))
    : [];
  const runs = await Promise.all(requests);
  const passages = runs.flatMap(run => run.accepted.filter(item => item.kind === "toyota_factory").map(item => item.row));
  const forumExperience = runs.flatMap(run => run.accepted.filter(item => item.kind === "forum_experience").map(item => ({
    id: item.passageId, source: item.row.source, scope: item.row.scope,
    summary: item.row.summary, locator: item.row.locator,
  })));
  const route = decideLandCruiserResearch({ ...input, corpus: { ...corpus, passages: [...corpus.passages, ...passages] } });
  const conflictingYears = new Set(runs.filter(run => run.outcome === "conflicting_evidence").map(run => run.vehicle.year));
  if (conflictingYears.size) {
    const conflict = fact => conflictingYears.has(fact.year) && fact.topic === topic;
    route.answer = composeLandCruiserAnswer({ market: scope.market, vehicles: scope.vehicles, retrieved: [{
      citations: route.answer.citations.filter(fact => !conflict(fact)),
      missing: route.answer.missing.filter(fact => !conflict(fact)),
      evidence: route.answer.evidence.map(fact => conflict(fact) ? { ...fact, outcome: "conflicting_evidence" } : fact),
    }] });
    route.gaps = route.gaps?.filter(fact => !conflict(fact));
    route.decision = route.gaps?.length ? "offer_research" : "evidence_hold";
  }
  if (runs.length) {
    route.answer.retrieval = runs.map(run => ({
      scope: run.vehicle, topic: run.topic, outcome: run.outcome, reason: run.resolverReason,
      accepted: run.accepted.map(({ row, ...item }) => item), excluded: run.excluded,
    }));
    route.answer.forumExperience = forumExperience;
  }
  return route;
}
