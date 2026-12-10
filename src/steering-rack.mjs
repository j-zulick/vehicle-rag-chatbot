import catalog from "../fixtures/steering-rack.json" with { type: "json" };
import { isObject } from "./agent-harness/json.mjs";

const fields = ["market", "modelYear", "modelCode", "component", "buildMonth", "candidatePartNumber"];
const verify = "Ask a Toyota parts counter for the vehicle-specific steering-gear application and any supersession, using the build record and VIN or frame number privately.";

export function evaluateRack(request) {
  const scope = {};
  function receipt(decision, reason, rows = [], next = verify, extraSources = []) {
    const sourceIds = new Set([...rows.flatMap(row => row.sources), ...extraSources]);
    return {
      schemaVersion: "steering-rack/v1", scope, decision, reason, purchaseApproved: false, reviewedOn: catalog.reviewedOn,
      rows, sources: catalog.sources.filter(source => sourceIds.has(source.id)), next
    };
  }

  if (!isObject(request) || Object.keys(request).some(key => !fields.includes(key))) {
    return receipt("hold", "unsupported_input", [], "Use the reviewed input fields. Submit extra equipment or identifiers to a parts counter privately.");
  }
  if (request.market !== catalog.market || request.modelYear !== catalog.modelYear ||
      !catalog.modelCodes.includes(request.modelCode) || request.component !== catalog.component) {
    return receipt("hold", "unverified_vehicle_or_component", [], "Confirm U.S. market, 2002 model year, full model code and power steering gear (diagram callout 44250).");
  }
  Object.assign(scope, {
    market: catalog.market, modelYear: catalog.modelYear, modelCode: request.modelCode,
    component: catalog.component
  });
  // The source-backed candidate allowlist keeps arbitrary identifiers out of receipts.
  const knownNumbers = [...catalog.rows.map(row => row.number), catalog.relatedAssemblyNumber];
  if (knownNumbers.includes(request.candidatePartNumber)) {
    scope.candidatePartNumber = request.candidatePartNumber;
  }
  const month = request.buildMonth;
  if (month === undefined || month === null || month === "") {
    return receipt("hold", "missing_build_month", [], "Check the build label for its month and year. Model year alone cannot resolve the split.");
  }
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return receipt("hold", "invalid_build_month", [], "Use the manufacture date in YYYY-MM format.");
  }
  if (!month.startsWith("2002-")) return receipt("hold", "outside_pilot_build_year");
  scope.buildMonth = month;
  const rows = catalog.rows.filter(row => month >= row.from && month <= row.to);
  if (!rows.length) return receipt("hold", "no_reviewed_row");
  if ("candidatePartNumber" in request && !rows.some(row => row.number === request.candidatePartNumber)) {
    return receipt("hold", "candidate_not_supported", rows, verify,
      request.candidatePartNumber === catalog.relatedAssemblyNumber ? ["longo"] : []);
  }
  if (rows.length > 1) return receipt("hold", "overlapping_catalog_month", rows);
  if (month === rows[0].from || month === rows[0].to) {
    return receipt("hold", "endpoint_day_unspecified", rows);
  }
  return receipt("catalog_reference", "one_interior_month_match", rows);
}
