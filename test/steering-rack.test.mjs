import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRack } from "../src/steering-rack.mjs";

const vehicle = { market: "US", modelYear: 2002, modelCode: "UZJ100L-GNAEKA", component: "power-steering-gear" };
const answer = fields => evaluateRack({ ...vehicle, ...fields });
const early = ["44250-60050"];
const both = ["44250-60050", "44250-60100"];

for (const [label, fields, reason, numbers] of [
  ["model year only", {}, "missing_build_month", []],
  ["June", { buildMonth: "2002-06" }, "one_interior_month_match", early],
  ["July", { buildMonth: "2002-07" }, "one_interior_month_match", early],
  ["second model code", { buildMonth: "2002-07", modelCode: "UZJ100L-GNPEKA" }, "one_interior_month_match", early],
  ["overlap", { buildMonth: "2002-08" }, "overlapping_catalog_month", both],
  ["offered number cannot clear overlap", { buildMonth: "2002-08", candidatePartNumber: "44250-60100" }, "overlapping_catalog_month", both],
  ["end month", { buildMonth: "2002-09" }, "endpoint_day_unspecified", ["44250-60100"]],
  ["November", { buildMonth: "2002-11" }, "no_reviewed_row", []],
  ["unknown shipping market", { buildMonth: "2002-07", market: "AU" }, "unverified_vehicle_or_component", []],
  ["different chassis", { buildMonth: "2002-07", modelCode: "HDJ100" }, "unverified_vehicle_or_component", []],
  ["different model year", { buildMonth: "2002-07", modelYear: 2003 }, "unverified_vehicle_or_component", []],
  ["outer tie rod", { buildMonth: "2002-07", component: "outer-tie-rod" }, "unverified_vehicle_or_component", []],
  ["different supplied component number", { buildMonth: "2002-07", candidatePartNumber: "45046-69195" }, "candidate_not_supported", early],
  ["day supplied", { buildMonth: "2002-08-01" }, "invalid_build_month", []],
  ["invalid month", { buildMonth: "2002-13" }, "invalid_build_month", []],
  ["outside calendar-year trial", { buildMonth: "1998-07" }, "outside_pilot_build_year", []],
  ["extra equipment parameter", { buildMonth: "2002-07", equipment: "modified" }, "unsupported_input", []]
]) {
  test(label, () => {
    const receipt = answer(fields);
    assert.equal(receipt.reason, reason);
    assert.equal(receipt.decision, reason === "one_interior_month_match" ? "catalog_reference" : "hold");
    assert.equal(receipt.purchaseApproved, false);
    assert.deepEqual(receipt.rows.map(row => row.number), numbers);
    assert.deepEqual(receipt.sources.map(source => source.id).sort(), [...new Set(receipt.rows.flatMap(row => row.sources))].sort());
  });
}

test("separate assembly number has its own source and never confirms this gear", () => {
  const r = answer({ buildMonth: "2002-08", candidatePartNumber: "44200-60100" });
  assert.equal(r.decision, "hold");
  assert.equal(r.reason, "candidate_not_supported");
  assert.deepEqual(r.rows.map(row => row.number), both);
  assert.ok(r.sources.some(source => source.id === "longo"));
});

test("raw VIN or unstructured input is neither used nor echoed", () => {
  for (const query of [null, [], { ...vehicle, vin: "private-identifier" }]) {
    const result = evaluateRack(query);
    assert.equal(result.reason, "unsupported_input");
    assert.ok(!JSON.stringify(result).includes("private-identifier"));
  }
});


test("receipts bind the selected scope and catalog number", () => {
  const query = { ...vehicle, buildMonth: "2002-08", candidatePartNumber: "44250-60100" };
  const r = evaluateRack(query);
  assert.equal(r.schemaVersion, "steering-rack/v1");
  assert.deepEqual(r.scope, query);
  assert.equal(r.decision, "hold");
});

test("unknown or tampered scope, dates and numbers are redacted", () => {
  for (const change of [{ modelCode: "JTEPRIVATEVALUE12" }, { vin: "JTEPRIVATEVALUE12" }, { modelYear: 2099 }]) {
    const r = answer({ buildMonth: "2002-07", ...change });
    assert.equal(r.decision, "hold");
    assert.deepEqual(r.scope, {});
    assert.ok(!JSON.stringify(r).includes(Object.values(change)[0].toString()));
  }
  for (const candidatePartNumber of ["JTEPRIVATEVALUE12", "12345-67890"]) {
    const r = answer({ buildMonth: "2002-07", candidatePartNumber });
    assert.equal(r.reason, "candidate_not_supported");
    assert.deepEqual(r.scope, { ...vehicle, buildMonth: "2002-07" });
    assert.ok(!JSON.stringify(r).includes(candidatePartNumber));
  }
  assert.deepEqual(answer({ buildMonth: "1901-10" }).scope, vehicle);
});
