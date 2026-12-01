import { evidenceScopeMismatch } from "./scoped-evidence.mjs";

const ignored = new Set(["a", "an", "and", "are", "did", "for", "in", "is", "of", "on", "the", "was", "were", "what"]);
const words = value => (value.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(word => !ignored.has(word));

export function rankKeywords(rows, query) {
  const terms = [...new Set(words(query))];
  return rows.map(row => {
    const tokens = new Set(words([row.source.title, row.locator, row.summary].join(" ")));
    return { row, score: terms.filter(term => tokens.has(term)).length };
  }).filter(match => match.score > 0)
    .sort((a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id, "en"))
    .map(match => match.row);
}

export async function recheckCitation(row, lookup) {
  let snapshot;
  try {
    snapshot = await lookup(row.source.id);
  } catch {
    return "verification_unavailable";
  }
  if (!snapshot || snapshot.sourceId !== row.source.id || typeof snapshot.revision !== "string") return "verification_unavailable";
  if (snapshot.revision !== row.source.revision) return "changed_source";
  return snapshot.passages?.some(passage => passage.id === row.id && passage.locator === row.locator && passage.summary === row.summary)
    ? "verified" : "missing_passage";
}

export function retrieveScopedPassages({ rows, vehicle, topic, query, mode = "keyword", limit = 8, today = new Date().toISOString().slice(0, 10) }) {
  if (vehicle?.status !== "resolved") return { outcome: "vehicle_hold", accepted: [], excluded: [] };
  const excluded = [];
  const scoped = [];
  const seen = new Set();
  for (const row of rows) {
    const kind = row.source.kind;
    const mismatch = evidenceScopeMismatch(vehicle, row.scope);
    const key = JSON.stringify([row.source.id, row.locator, row.summary, row.outcome, row.scope.chassisId ?? null]);
    const reason = mismatch ?? (row.topic !== topic ? "wrong_topic" : null)
      ?? (row.review?.state !== "reviewed" || row.review.validThrough < today ? "stale" : null)
      ?? (row.recheck && row.recheck !== "verified" ? row.recheck : null)
      ?? (seen.has(key) ? "duplicate" : null)
      ?? (!["toyota_factory", "forum_experience"].includes(kind) ? "unknown_source_kind" : null);
    if (reason) {
      excluded.push({ passageId: row.id, sourceId: row.source.id, kind, reason });
      continue;
    }
    seen.add(key);
    scoped.push(row);
  }

  // Evaluate all in-scope factory evidence for conflict before shortening or ranking the list.
  const factory = scoped.filter(row => row.source.kind === "toyota_factory");
  const conflict = new Set(factory.map(row => row.outcome)).size > 1;
  if (conflict) {
    excluded.push(...factory.map(row => ({ passageId: row.id, sourceId: row.source.id, kind: row.source.kind, reason: "conflicting_evidence" })));
  }
  const eligible = conflict ? scoped.filter(row => row.source.kind === "forum_experience") : scoped;
  const ranked = (mode === "keyword" ? rankKeywords(eligible, query) : eligible).slice(0, limit);
  const accepted = ranked.map(row => ({ passageId: row.id, sourceId: row.source.id, kind: row.source.kind, row }));
  const held = excluded.some(row => ["stale", "changed_source", "missing_passage", "verification_unavailable"].includes(row.reason));
  return {
    outcome: conflict ? "conflicting_evidence" : accepted.length ? "retrieved" : held ? "verification_hold" : "missing_evidence",
    accepted, excluded,
  };
}
