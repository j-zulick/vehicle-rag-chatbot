const scopeKeys = ["makeId", "modelId", "market", "year", "seriesId"];

export function evidenceScopeMismatch(expected, actual) {
  for (const key of scopeKeys) {
    if (expected[key] !== actual[key]) return "wrong_" + key.replace(/Id$/, "").toLowerCase();
  }
  if (actual.chassisId && expected.chassisId !== actual.chassisId) return "wrong_chassis";
  return null;
}

function isReviewed(row, today) {
  return row.review?.state === "reviewed" && (!row.review.validThrough || row.review.validThrough >= today);
}

export function selectScopedEvidence({ rows, vehicle, year, topic, today }) {
  const decisions = [];
  const eligible = [];
  const seen = new Set();
  const candidates = rows.filter(row => row.topic === topic && (row.scope.year === year || row.origin === "catalog"));
  for (const row of candidates) {
    const reason = vehicle?.status === "resolved"
      ? evidenceScopeMismatch(vehicle, row.scope)
      : "vehicle_unresolved";
    const key = JSON.stringify([row.source.id, row.locator, row.scope.chassisId ?? null, row.outcome, row.summary]);
    const reference = { passageId: row.id, source: { id: row.source.id, kind: row.source.kind }, locator: row.locator };
    if (reason || !isReviewed(row, today) || seen.has(key)) {
      decisions.push({ ...reference, decision: reason ?? (seen.has(key) ? "duplicate" : "stale") });
      continue;
    }
    seen.add(key);
    eligible.push(row);
  }
  const conflict = new Set(eligible.map(row => row.outcome)).size > 1;
  const stale = decisions.some(row => row.decision === "stale");
  for (const row of eligible) decisions.push({ passageId: row.id, source: { id: row.source.id, kind: row.source.kind }, locator: row.locator, decision: conflict ? "conflicting" : "accepted" });
  return {
    outcome: conflict ? "conflicting_evidence" : eligible[0]?.outcome ?? (stale ? "stale_evidence" : "missing_evidence"),
    decisions, passages: conflict ? [] : eligible,
  };
}
