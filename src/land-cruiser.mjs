import { withAnswerReceipt } from "./answer-receipt.mjs";
import { textValue, token, webUrl } from "./feed.mjs";
import { resolveVehicle } from "./vehicle-identity.mjs";
import { selectScopedEvidence } from "./scoped-evidence.mjs";

function citationUrl(value) {
  const validated = webUrl(value);
  const fragment = new URL(value).hash;
  return /^#page=\d+$/.test(fragment) ? validated + fragment : validated;
}

function landCruiserTopics(question) {
  const asksForHeightControl = /\b(?:ahc|(?:active|automatic|adjustable) height control|(?:ride )?height (?:control|modes?))\b/i.test(question);
  if (asksForHeightControl) {
    const availability = /\b(?:available|availability|offered|option(?:al|s)?|standard|equipped|factory|include[ds]?)\b/i.test(question);
    const modes = /\b(?:modes?|settings?|positions?|high|low|normal)\b/i.test(question);
    return [
      ...(availability || !modes ? ["ahc_availability"] : []),
      ...(modes || !availability ? ["ahc_modes"] : []),
    ];
  }
  const patterns = {
    seating: /\b(seat(?:s|ing)?|rows?|third.row)\b/i,
    series: /\b(series|generation|platform|chassis|250)\b/i,
    powertrain: /\b(hybrid|engine|powertrains?|four.wheel drive|4wd)\b/i,
    grades: /\b(grade|trim|1958)\b/i,
  };
  return Object.keys(patterns).filter(key => patterns[key].test(question));
}

export function scopeLandCruiserQuestion({ question, corpus, market = "us" }) {
  textValue(question, "Land Cruiser question", 300);
  if (market !== corpus?.market) {
    return { decision: { status: "out_of_scope", output: "This collection covers the U.S. market.", citations: [] } };
  }
  if (/\b(?:fj[\s-]*cruiser|lexus|lx\s?(?:470|570|600)|prado|4runner)\b/i.test(question)) {
    return { decision: { status: "out_of_scope", output: "This collection covers the Toyota Land Cruiser. Other vehicle lines need their own documentation.", citations: [] } };
  }
  // A recorded nickname is a lead, not a verified chassis or model.
  if (/\b100[\s-]*lc\b/i.test(question)) {
    return { decision: { status: "clarification_needed", citations: [],
      output: "Does 100LC mean the Toyota Land Cruiser 100 Series? Confirm the vehicle and model year." } };
  }
  // Questions about a specific VIN, safety or mechanical procedures need appropriate service information.
  if (/\b(vin|recalls?|repair|torque|tow(?:s|ing)?|fluids?|pressure|warning lights?|part numbers?|safety|jack(?:s|ing)?|bleed(?:ing)?|calibrat(?:e|ion)|bypass|diagnos(?:e|is))\b/i.test(question)) {
    return { decision: { status: "insufficient_evidence", output: "This collection cannot verify that request. Use the manual, service information, or official VIN lookup that applies to your vehicle.", citations: [] } };
  }
  const years = [...new Set((question.match(/\b(?:19|20)\d{2}\b/g) ?? []).map(Number))];
  const topics = landCruiserTopics(question);
  if (years.includes(1958) && topics.includes("grades")) years.splice(years.indexOf(1958), 1);
  const vehicles = corpus.identity
    ? (years.length ? years : [undefined]).map(year => resolveVehicle({ question, year, market, identity: corpus.identity }))
    : [];
  const conflict = vehicles.find(vehicle => vehicle.status === "clarification_needed");
  if (conflict) return { decision: {
    status: "clarification_needed", citations: [], vehicles,
    output: conflict.reason === "market_conflict"
      ? "Confirm the U.S. market before selecting evidence."
      : "Confirm the model year and chassis before selecting evidence.",
  } };
  if (!years.length || !topics.length) {
    return { decision: { status: "clarification_needed", output: "Include a model year and ask about AHC availability or height modes, or a covered series, grade, seating, or powertrain fact.", citations: [], ...(vehicles.some(vehicle => vehicle.status === "resolved") ? { vehicles } : {}) } };
  }
  if (years.length > 3 || topics.length > 3) {
    return { decision: { status: "clarification_needed", output: "Ask about a smaller set of model years and topics.", citations: [] } };
  }
  if (!Array.isArray(corpus.records) || corpus.records.length > 100) throw new TypeError("Invalid automotive corpus");
  return { years, topics, market, vehicles };
}

export function retrieveLandCruiserYear({ year, topics, corpus, vehicle, today = new Date().toISOString().slice(0, 10) }) {
  const citations = [];
  const missing = [];
  const evidence = [];
  for (const topic of topics) {
    if (topic === "ahc_availability" && corpus.passages) {
      const selection = selectScopedEvidence({ rows: corpus.passages, vehicle, year, topic, today });
      evidence.push({ year, topic, outcome: selection.outcome, decisions: selection.decisions });
      if (selection.outcome === "missing_evidence") missing.push({ year, topic });
      const primary = selection.passages.filter(row => !row.supplemental);
      const supporting = selection.passages.filter(row => row.supplemental).map(row => ({
        id: row.id, title: row.source.title, url: citationUrl(row.source.url), locator: row.locator,
        summary: row.summary, source: row.source, scope: row.scope, outcome: row.outcome,
      }));
      for (const [index, row] of (primary.length ? primary : selection.passages).entries()) {
        citations.push({
          id: row.id, year, topic, title: row.source.title, url: citationUrl(row.source.url), summary: row.summary,
          locator: row.locator, basis: "curated_source_summary", source: row.source, scope: row.scope, outcome: row.outcome,
          ...(primary.length && index === 0 && supporting.length ? { supporting } : {}),
        });
      }
      continue;
    }
    const matches = corpus.records.filter(item => item.year === year && item.topic === topic);
    if (!matches.length) missing.push({ year, topic });
    for (const row of matches) {
      citations.push({
        id: token(row.id, "evidence ID"), year, topic,
        title: textValue(row.title, "source title", 200),
        url: webUrl(row.url),
        summary: textValue(row.text, "source summary", 600),
        basis: "curated_source_summary",
        ...(vehicle?.status === "resolved" ? { scope: vehicle } : {}),
        ...(row.locator ? { locator: textValue(row.locator, "source location", 180) } : {}),
      });
    }
  }
  return { citations, missing, evidence };
}

export function describeMissingLandCruiserFact({ year, topic }) {
  const names = { ahc_availability: "AHC availability", ahc_modes: "AHC modes" };
  return year + " " + (Object.hasOwn(names, topic) ? names[topic] : topic);
}

export function composeLandCruiserAnswer({ market, retrieved, vehicles = [] }) {
  const citations = retrieved.flatMap(facts => facts.citations);
  const missing = retrieved.flatMap(facts => facts.missing);
  const evidence = retrieved.flatMap(facts => facts.evidence ?? []);
  const holds = evidence.filter(item => ["conflicting_evidence", "stale_evidence"].includes(item.outcome));
  const status = holds.length ? (citations.length ? "partial" : holds[0].outcome)
    : citations.length ? (missing.length ? "partial" : "supported") : "insufficient_evidence";
  const lines = citations.flatMap(row => [row, ...(row.supporting ?? [])]).map(row => row.summary + " [Source: " + row.url + "]");
  if (missing.length) lines.push("Unverified in this collection: " + missing.map(describeMissingLandCruiserFact).join(", ") + ".");
  for (const hold of holds) {
    lines.push(describeMissingLandCruiserFact(hold) + ": " + (hold.outcome === "stale_evidence" ? "review expired" : "reviewed sources conflict") + ".");
  }
  return { status, market, output: lines.join("\n\n"), citations, missing, vehicles, evidence };
}

export function landCruiserChat({ question, corpus, market = "us" }) {
  const scope = scopeLandCruiserQuestion({ question, corpus, market });
  if (scope.decision) return withAnswerReceipt({ ...scope.decision, market });
  const retrieved = scope.years.map((year, index) => retrieveLandCruiserYear({ year, topics: scope.topics, corpus, vehicle: scope.vehicles[index] }));
  return withAnswerReceipt(composeLandCruiserAnswer({ market, retrieved, vehicles: scope.vehicles }));
}
