import { resolveVehicle } from "./vehicle-identity.mjs";

export function normalizeReviewedSample(rows, identity) {
  const accepted = [];
  const unresolved = [];
  const duplicates = [];
  const seen = new Set();
  for (const row of rows) {
    const modelText = row.modelText?.trim();
    const market = row.market?.toLowerCase();
    const vehicle = modelText && market && Number.isInteger(row.year) &&
      /^(?:toyota\s+)?(?:land\s*cruiser|lc100|lc250|uzj100)(?:\s+uzj100)?$/i.test(modelText)
      ? resolveVehicle({ question: modelText, year: row.year, market, identity })
      : null;
    if (vehicle?.status !== "resolved") {
      unresolved.push({ id: row.id, reason: vehicle?.reason ?? "scope_input_missing_or_ambiguous" });
      continue;
    }
    if (typeof row.fingerprint !== "string" || !row.fingerprint.trim()) {
      unresolved.push({ id: row.id, reason: "missing_fingerprint" });
      continue;
    }
    const key = JSON.stringify([vehicle.modelId, vehicle.seriesId, vehicle.market, vehicle.year, vehicle.chassisId, row.fingerprint]);
    if (seen.has(key)) {
      duplicates.push(row.id);
      continue;
    }
    seen.add(key);
    accepted.push({ id: row.id, fingerprint: row.fingerprint, vehicle });
  }
  return { mode: "dry_run", accepted, unresolved, duplicates };
}
