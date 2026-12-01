import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { saveReviewedPassage, withReviewedCatalog } from "../src/catalog.mjs";
import { landCruiserChat } from "../src/land-cruiser.mjs";
import { researchLandCruiser } from "../src/research.mjs";

const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
const question = "Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?";
const availability = "Was AHC offered on the 2007 Land Cruiser?";
const ask = (question, selected = corpus) => landCruiserChat({ question, corpus: selected });
const reviewed = corpus.passages.find(row => row.scope.year === 2007);
const withoutReviewed = { ...corpus, passages: [] };

test("the AHC comparison distinguishes documented absence from gaps and uses Toyota model years", () => {
  const answer = ask(question);
  assert.deepEqual(answer.vehicles.map(({ year, seriesId }) => [year, seriesId]), [[2005, "J100"], [2006, "J100"], [2007, "J100"]]);
  assert.ok(answer.vehicles.every(vehicle => !Object.hasOwn(vehicle, "chassisId")));
  assert.deepEqual(answer.citations.map(row => [row.year, row.outcome, new URL(row.url).hash]),
    [[2005, "not_offered", "#page=2"], [2006, "offered_as_option", "#page=5"], [2007, "offered_as_option", "#page=6"]]);
  assert.equal(answer.citations[1].supporting[0].source.publicationYear, 2005);
  assert.equal(answer.citations[1].supporting[0].source.modelYear, 2006);
  assert.equal(ask(availability, withoutReviewed).evidence[0].outcome, "missing_evidence");
});

test("the keyless resolver distinguishes 2007, 2024, chassis matches and contradictory inputs", () => {
  assert.equal(ask(availability).vehicles[0].modelId, "TOYOTA_LAND_CRUISER_FULLSIZE");
  assert.equal(ask("What series is the 2024 U.S. Land Cruiser?").vehicles[0].seriesId, "J250");
  const chassis = ask("Which series is UZJ100?").vehicles[0];
  assert.equal(chassis.seriesId, "J100");
  assert.equal(chassis.chassisId, "UZJ100");
  assert.equal(chassis.year, undefined);
  const hold = ask("What series is the 2024 U.S. Land Cruiser UZJ100?");
  assert.equal(hold.status, "clarification_needed");
  assert.equal(hold.vehicles[0].reason, "chassis_year_conflict");
  assert.deepEqual(hold.citations, []);
});

test("catalog persistence is available to a restarted CLI and the outage path cites saved evidence", async t => {
  const directory = await mkdtemp(join(tmpdir(), "land-cruiser-catalog-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const saves = await Promise.all([saveReviewedPassage(directory, reviewed), saveReviewedPassage(directory, reviewed)]);
  assert.deepEqual(saves.map(row => row.outcome).sort(), ["duplicate", "saved"]);
  const readFromNewProcess = () => JSON.parse(execFileSync(process.execPath, ["tools/land-cruiser-chat.mjs", "--catalog", directory, availability], { encoding: "utf8" }));
  const restarted = readFromNewProcess();
  assert.equal(restarted.citations.length, 1);
  assert.ok(restarted.evidence[0].decisions.some(row => row.decision === "duplicate"));
  const agent = JSON.parse(execFileSync(process.execPath, ["tools/agent.mjs", "-"], {
    input: JSON.stringify({ question: availability }), encoding: "utf8",
    env: { ...process.env, VEHICLE_CATALOG_DIR: directory },
  }));
  assert.deepEqual(agent.result, restarted);
  const recovered = await withReviewedCatalog(withoutReviewed, directory);
  const outcome = await researchLandCruiser({
    question: "Compare AHC options on the 2007 and 2008 Land Cruisers", corpus: recovered,
    gap: { year: 2008, topic: "ahc_availability" }, optIn: true,
  }, null);
  assert.equal(outcome.receipt.outcome, "provider_unavailable");
  assert.deepEqual(outcome.answer.citations.map(row => row.id), [reviewed.id]);
});

test("stale, wrong-scope and conflicting passages have distinct decisions", async t => {
  const directory = await mkdtemp(join(tmpdir(), "land-cruiser-scope-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const save = row => saveReviewedPassage(directory, row);
  await save({ ...reviewed, id: "stale", review: { state: "reviewed", validThrough: "2001-01-01" } });
  await save({ ...reviewed, id: "wrong-market", scope: { ...reviewed.scope, market: "ca" } });
  await save({ ...reviewed, id: "wrong-year", scope: { ...reviewed.scope, year: 2006 }, source: { ...reviewed.source, modelYear: 2006 } });
  const replay = async () => ask(availability, await withReviewedCatalog(withoutReviewed, directory));
  const hold = await replay();
  assert.equal(hold.status, "stale_evidence");
  assert.deepEqual(hold.evidence[0].decisions.map(row => row.decision).sort(), ["stale", "wrong_market", "wrong_year"]);
  assert.deepEqual(hold.citations, []);
  await save(reviewed);
  await save({ ...reviewed, id: "contradiction", outcome: "not_offered", summary: "Synthetic contradiction for the retention gate." });
  const conflict = await replay();
  assert.equal(conflict.status, "conflicting_evidence");
  assert.deepEqual(conflict.citations, []);
  assert.equal(conflict.evidence[0].decisions.filter(row => row.decision === "conflicting").length, 2);
});
