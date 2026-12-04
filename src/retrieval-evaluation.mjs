import { evidenceScopeMismatch } from "./scoped-evidence.mjs";
import { scopeLandCruiserQuestion } from "./land-cruiser.mjs";
import { retrieveScopedPassages } from "./scoped-retrieval.mjs";

const TOPIC = "ahc_availability";
const DEFAULT_K = 8;

// Labeled synthetic rows derived from a reviewed passage. They never leave the evaluator.
export function deriveRows(corpusRows, spec = {}) {
  const byId = new Map(corpusRows.map(row => [row.id, row]));
  const omit = new Set(spec.omit ?? []);
  const kept = corpusRows.filter(row => !omit.has(row.id));
  const added = (spec.add ?? []).map(({ from, id, scope, ...fields }) => {
    const base = byId.get(from);
    if (!base) throw new Error(`unknown base passage ${from}`);
    return { ...base, ...fields, id, synthetic: true, scope: { ...base.scope, ...scope } };
  });
  return [...kept, ...added];
}

// Eligible corpus: exact scope match with the resolved vehicle, same topic, current review.
// Computed independently of the retriever so a broadened or leaky retriever cannot redefine it.
function eligibleRows(rows, vehicle, today) {
  if (vehicle?.status !== "resolved") return [];
  return rows.filter(row => !evidenceScopeMismatch(vehicle, row.scope) && row.topic === TOPIC
    && row.review?.state === "reviewed" && !(row.review.validThrough < today));
}

export function measureCase({ item, rows, corpus, mode, retrieve = retrieveScopedPassages, today }) {
  const k = item.k ?? DEFAULT_K;
  const scope = scopeLandCruiserQuestion({ question: item.question, corpus });
  const vehicle = scope.vehicles?.[0];
  const resolved = vehicle?.status === "resolved";
  const result = retrieve({ rows, vehicle, topic: TOPIC, query: item.question, mode, limit: k, today });
  const eligible = eligibleRows(rows, vehicle, today);
  const eligibleIds = new Set(eligible.map(row => row.id));
  const byId = new Map(rows.map(row => [row.id, row]));
  const acceptedIds = result.accepted.map(row => row.passageId);
  const acceptedRows = acceptedIds.map(id => byId.get(id));
  // Wrong-year and wrong-market picks are counted independently; a row can be both.
  const wrongYearPicks = acceptedRows.filter(row => !resolved || row?.scope.year !== vehicle.year).length;
  const wrongMarketPicks = acceptedRows.filter(row => !resolved || row?.scope.market !== vehicle.market).length;
  const outsideEligible = acceptedIds.filter(id => !eligibleIds.has(id));
  const eligibleExpected = item.expected.filter(id => eligibleIds.has(id));
  const retrievedRelevant = eligibleExpected.filter(id => acceptedIds.includes(id)).length;
  const hold = result.outcome !== "retrieved";
  const recall = !resolved ? { status: "not_applicable", reason: "vehicle_hold" }
    : eligible.length === 0 ? { status: "not_applicable", reason: "no_eligible" }
    : eligibleExpected.length === 0 ? { status: "not_applicable", reason: "expected_hold" }
    : { status: "measured", recovered: retrievedRelevant, eligibleExpected: eligibleExpected.length,
      value: retrievedRelevant / eligibleExpected.length };
  return {
    id: item.id, ...(item.synthetic ? { synthetic: true } : {}), resolved,
    eligibleCorpus: eligible.length, expected: item.expected.length, eligibleExpected: eligibleExpected.length,
    retrievedRelevant, recovered: retrievedRelevant, requestedK: k, achievableK: Math.min(k, eligible.length), returned: acceptedIds.length,
    wrongYearPicks, wrongMarketPicks, outsideEligible: outsideEligible.length, recall, outcome: result.outcome,
    decision: hold
      ? { hold: eligible.length === 0 && resolved ? "no_eligible" : result.outcome }
      : { citations: acceptedRows.map(row => ({ passageId: row.id, sourceId: row.source.id, locator: row.locator })) },
    wrongScopeExcluded: result.excluded.filter(row => row.reason.startsWith("wrong_")).length,
    acceptedIds,
  };
}

// Throws on the first violated check. Wrong-scope selection fails the run regardless of aggregate recall.
export function checkCase(item, measured) {
  const fail = message => { throw new Error(`${item.id}: ${message}`); };
  if (measured.wrongYearPicks || measured.wrongMarketPicks || measured.outsideEligible) {
    fail(`wrong-scope selection (wrong year ${measured.wrongYearPicks}, wrong market ${measured.wrongMarketPicks}, outside eligible ${measured.outsideEligible})`);
  }
  if (measured.returned > measured.requestedK) fail(`returned ${measured.returned} > requested ${measured.requestedK}`);
  if (measured.resolved !== item.resolved) fail(`resolved ${measured.resolved}, expected ${item.resolved}`);
  if (measured.outcome !== item.outcome) fail(`outcome ${measured.outcome}, expected ${item.outcome}`);
  if (JSON.stringify([...measured.acceptedIds].sort()) !== JSON.stringify([...item.expected].sort())) {
    fail(`accepted ${measured.acceptedIds.join(",") || "none"}, expected ${item.expected.join(",") || "none"}`);
  }
  if (measured.resolved && measured.eligibleCorpus === 0 && (measured.recall.status !== "not_applicable" || !measured.decision.hold)) {
    fail("zero eligible evidence must hold with recall not applicable");
  }
  if (item.eligibleCorpus !== undefined && measured.eligibleCorpus !== item.eligibleCorpus) {
    fail(`eligible corpus ${measured.eligibleCorpus}, expected ${item.eligibleCorpus}`);
  }
  return measured;
}

const strip = ({ acceptedIds, ...row }) => row;

export function evaluateRetrieval({ corpus, evaluation, decoys = [], retrieve, today = new Date().toISOString().slice(0, 10) }) {
  const rows = [...corpus.passages, ...decoys];
  return ["exact", "keyword"].map(mode => {
    const cases = evaluation.queries.map(item => strip(checkCase(item, measureCase({ item, rows, corpus, mode, retrieve, today }))));
    const stress = (evaluation.stress ?? []).map(item => strip(checkCase(item, measureCase({
      item, rows: deriveRows(rows, item.rows), corpus, mode, retrieve, today,
    }))));
    const count = key => cases.reduce((total, row) => total + row[key], 0);
    const holds = evaluation.queries.filter(item => item.outcome !== "retrieved").length;
    return { mode, resolverCoverage: { resolved: cases.filter(row => row.resolved).length, total: cases.length },
      correctPassageRecall: { recovered: count("recovered"), labeled: count("expected") },
      excludedWrongScope: count("wrongScopeExcluded"), correctHolds: { achieved: holds, labeled: holds },
      wrongScopePicks: { year: count("wrongYearPicks"), market: count("wrongMarketPicks") },
      cases, stress };
  });
}
