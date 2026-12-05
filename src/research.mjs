import { withAnswerReceipt } from "./answer-receipt.mjs";
import { composeLandCruiserAnswer } from "./land-cruiser.mjs";
import { decideLandCruiserResearch } from "./research-decision.mjs";
import { ResearchUnavailable } from "./serpvet.mjs";

const topics = {
  ahc_availability: ["factory Active Height Control (AHC) availability", /\b(?:AHC|(?:active|automatic|adjustable) height control)\b/i],
  ahc_modes: ["driver-selectable Active Height Control (AHC) height modes", /\b(?:AHC|height control)\b.*\b(?:high|normal|low|hi|lo|modes?|positions?|settings?)\b/is],
  seating: ["factory seating capacity and rows", /\b(?:seats? \d|seat(?:s|ing)?|(?:first|second|third|2nd|3rd)[ -]row|passengers?)\b/i],
  series: ["factory Land Cruiser series and platform", /\b(?:series|platform|chassis|generation|\d{2,3}[ -]series)\b/i],
  powertrain: ["factory powertrain and drivetrain specifications", /\b(?:hybrid|engine|powertrain|four[ -]wheel drive|4WD)\b/i],
  grades: ["factory trim grades", /\b(?:grades?|trims?|1958)\b/i],
};
const toyotaHosts = new Set(["toyota.com", "www.toyota.com", "pressroom.toyota.com", "assets.sia.toyota.com"]);
const sourceId = /^S\d{1,4}$/;
const jobId = /^rj_[a-f0-9]{24}$/;
const maxCitations = 4;
const usMarket = /\b(?:U\.\s*S\.(?:A\.)?|US|USA|United States)(?![a-z])/;
const foreignMarket = /\b(?:canad(?:a|ian)|mexic(?:o|an)|europe(?:an)?|uk|australia(?:n)?|japan(?:ese)?|uae|gcc|middle east)\b/i;
const sourceQuote = quote => typeof quote === "string" && quote.length >= 12 && quote.length <= 600 &&
  !/\b(?:bearer\s+[\w.-]{20,}|(?:api[_ -]?key|access[_ -]?token|password|secret)\s*[:=]\s*\S{8,})/i.test(quote);
const list = value => Array.isArray(value) ? value : [];

function safeSourceUrl(value) {
  try {
    if (typeof value !== "string" || value.length > 2048) return null;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password ||
        !/\.[a-z]{2,63}$/.test(url.hostname) || /\.(?:test|example|invalid|local|localhost|internal)$/.test(url.hostname)) return null;
    return { url: url.origin + url.pathname, toyota: toyotaHosts.has(url.hostname) };
  } catch { return null; }
}

function availability(quote) {
  const clause = quote.split(/[.!?;]\s+/).find(part => topics.ahc_availability[1].test(part));
  if (!clause) return null;
  if (/\b(?:unavailable|never offered|not[- ]available|not offered|not equipped|did not (?:offer|include|have|come with)|(?:does|did) not feature|without (?:factory )?(?:AHC|active height control))\b/i.test(clause)) return "unavailable";
  if (/\b(?:optional|option(?:al)? equipment|available as an option)\b/i.test(clause)) return "optional";
  if (/\b(?:standard|standard equipment)\b/i.test(clause)) return "standard";
  if (/\b(?:available|offered|equipped|includes?|features?)\b/i.test(clause)) return "available";
  return null;
}

function checkScope({ quote, topic, year }) {
  const vehicle = "(?:Toyota\\s+)?Land\\s+Cruiser(?:s)?\\b";
  const yearLabel = new RegExp(`\\b${year}(?:\\s+model[- ]year)?\\s+${vehicle}|${vehicle}.{0,45}\\b(?:model[- ]year\\s+${year}|${year}\\s+model[- ]year)\\b`, "i");
  const years = [...quote.matchAll(/\b(?:19|20)\d{2}\b/g)].map(match => Number(match[0]));
  if (!yearLabel.test(quote) || years.some(value => value !== year && !(value === 1958 && topic === "grades"))) return "model_year_unconfirmed";
  if (!usMarket.test(quote) || foreignMarket.test(quote)) return "market_unconfirmed";
  if (!topics[topic][1].test(quote) || (topic === "ahc_availability" && !availability(quote))) return "topic_unconfirmed";
  return null;
}

function candidates(report) {
  const found = [];
  const seen = new Set();
  for (const finding of list(report.findings).slice(0, 12)) {
    for (const entry of list(finding?.citations).slice(0, 4)) {
      if (!sourceId.test(entry?.source_id ?? "")) continue;
      const key = JSON.stringify([entry.source_id, entry.quote]);
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(entry);
    }
  }
  return found;
}

async function loadGuardSources(adapter, report, signal) {
  if (!/^[a-f0-9]{64}$/.test(report.report_sha256 ?? "") || typeof adapter.report !== "function") return [];
  try {
    const result = await adapter.report(report.job_id, signal);
    if (result?.status === "ok" && result.report?.job_id === report.job_id &&
        result.report_sha256 === report.report_sha256) return list(result.report.sources);
  } catch (error) {
    if (signal.aborted) throw error;
  }
  return [];
}

function pageVetStatus(guard) {
  if (guard == null) return "missing";
  if (guard.status === "blocked" && guard.allowed === false) return "blocked";
  if (guard.status === "ok" && guard.allowed === true) return "verified";
  return "unverified";
}

async function verifyEvidence(adapter, report, gap, signal, receipt) {
  const verified = [];
  const proposed = candidates(report);
  let guardSources;
  for (const [index, entry] of proposed.entries()) {
    const source = report.sources?.[entry.source_id];
    const publicSource = safeSourceUrl(source?.url);
    const record = { sourceId: entry.source_id, url: publicSource?.url ?? null };
    if (record.url && !receipt.sourceUrls.includes(record.url)) receipt.sourceUrls.push(record.url);
    const exclude = reason => receipt.excluded.push({ ...record, reason });
    if (!publicSource || source.url !== entry.url) { exclude("source_mismatch"); continue; }
    if (!sourceQuote(entry.quote)) { exclude("invalid_quote"); continue; }
    if (index >= maxCitations) { exclude("verification_limit"); continue; }
    const reason = checkScope({ ...gap, quote: entry.quote });
    if (reason) { exclude(reason); continue; }
    let guard = source.guard;
    if (guard === undefined) {
      guardSources ??= await loadGuardSources(adapter, report, signal);
      const matching = guardSources.filter(row => row?.source_id === entry.source_id && row.url === source.url);
      if (matching.length === 1) guard = matching[0].guard;
    }
    const guardStatus = pageVetStatus(guard);
    if (guardStatus !== "verified") { exclude("pagevet_guard_" + guardStatus); continue; }
    let result;
    try {
      result = await adapter.verify({ job_id: report.job_id, source_id: entry.source_id, quote: entry.quote }, signal);
    } catch (error) {
      exclude("verification_unavailable");
      receipt.excluded.push(...verified.map(({ toyota, ...row }) => ({ ...row, reason: "incomplete_verification" })));
      throw error;
    }
    if (result?.status !== "ok" || result.job_id !== report.job_id ||
        result.source_id !== entry.source_id || result.url !== source.url) { exclude("verification_source_mismatch"); continue; }
    if (result.verifiable !== true || result.integrity?.cleaned_ok !== true ||
        result.integrity.warc_ok === false || result.integrity.warc_matches_evidence === false ||
        result.integrity.raw_ok === false || !["present_at_locator", "moved"].includes(result.quote?.status) ||
        !["unchanged", "changed_quote_present"].includes(result.drift)) { exclude("quote_not_verified"); continue; }
    verified.push({ ...record, quote: entry.quote, toyota: publicSource.toyota, pageVetGuard: guardStatus });
  }

  const stances = new Set(verified.map(row => availability(row.quote)).filter(Boolean));
  const availabilityConflict = gap.topic === "ahc_availability" &&
    ((stances.has("unavailable") && stances.size > 1) || (stances.has("optional") && stances.has("standard")));
  const verifiedIds = new Set(verified.map(row => row.sourceId));
  const reportedConflict = list(report.contradictions).some(item =>
    new Set(list(item?.source_ids).filter(id => verifiedIds.has(id))).size > 1);
  const uncheckedConflict = list(report.contradictions).some(item =>
    list(item?.source_ids).some(id => verifiedIds.has(id)));
  if (availabilityConflict || reportedConflict) {
    receipt.excluded.push(...verified.map(({ toyota, ...row }) => ({ ...row, reason: "conflicting_evidence" })));
    return "conflicting_evidence";
  }
  if (receipt.excluded.some(row => row.reason.startsWith("pagevet_guard_"))) {
    receipt.excluded.push(...verified.map(({ toyota, ...row }) => ({ ...row, reason: "incomplete_verification" })));
    return "pagevet_guard_hold";
  }
  if (uncheckedConflict || receipt.excluded.some(row => row.reason === "verification_limit")) {
    receipt.excluded.push(...verified.map(({ toyota, ...row }) => ({ ...row, reason: "incomplete_verification" })));
    return "insufficient_evidence";
  }
  for (const { toyota, ...row } of verified) {
    if (toyota) receipt.accepted.push(row);
    else receipt.excluded.push({ ...row, reason: "factory_source_required" });
  }
  return receipt.accepted.length ? "verified" : "insufficient_evidence";
}

export async function researchLandCruiser(input, adapter, { timeoutMs = 85_000 } = {}) {
  const route = decideLandCruiserResearch(input);
  if (input.optIn !== true || route.decision !== "offer_research") return route;
  const gap = route.gaps.find(item => item.year === input.gap?.year && item.topic === input.gap?.topic);
  if (!gap) return route;
  const receipt = { provider: "SerpVet", requested: { ...gap, market: "us" }, reason: "bundled_evidence_gap",
    outcome: "provider_unavailable", sourceUrls: [], accepted: [], excluded: [] };
  if (!adapter) return { ...route, receipt };

  const signal = AbortSignal.timeout(timeoutMs);
  try {
    // The user question stays local. Send one bounded, normalized gap to the project.
    const question = `For the ${gap.year} Toyota Land Cruiser in the United States (U.S.) market, what is documented about ${topics[gap.topic][0]}? Use official Toyota documentation. Quote a short exact passage that explicitly identifies this model year, U.S. market, and the requested specification. Report conflicting passages and leave unsupported facts unresolved.`;
    const report = await adapter.research(question, signal);
    if (report?.status === "running") throw new ResearchUnavailable("timed_out");
    if (report?.status !== "ok" || !jobId.test(report.job_id ?? "") || !Array.isArray(report.findings) ||
        !report.sources || typeof report.sources !== "object") throw new ResearchUnavailable();
    receipt.outcome = await verifyEvidence(adapter, report, gap, signal, receipt);
  } catch (error) {
    receipt.outcome = signal.aborted ? "timed_out" : error instanceof ResearchUnavailable ? error.status : "provider_unavailable";
  }
  if (receipt.outcome !== "verified") return { ...route, receipt };
  const citations = receipt.accepted.map((row, index) => ({ id: `serpvet-${row.sourceId.toLowerCase()}-${index + 1}`,
    ...gap, title: "Toyota source verified by SerpVet", url: row.url, summary: row.quote, basis: "verified_exact_quote" }));
  const missing = route.answer.missing.filter(item => item !== gap);
  return { ...route, decision: "researched_answer", gaps: missing, receipt,
    answer: withAnswerReceipt(composeLandCruiserAnswer({ market: "us", vehicles: route.answer.vehicles, retrieved: [{ citations: [...route.answer.citations, ...citations], missing, evidence: route.answer.evidence }] })),
  };
}
