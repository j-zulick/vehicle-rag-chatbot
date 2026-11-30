import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { landCruiserChat } from "../src/land-cruiser.mjs";

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const corpus = read("fixtures/land-cruiser.json");
const ask = (question, market = "us") => landCruiserChat({ question, market, corpus });
const seating = "Was a third row available on the 2021 Heritage Edition?";
const compare = "Compare the 2024 and 2025 powertrains";
const recall = "Give me a VIN recall lookup for a 2024 Land Cruiser.";

test("seating answer carries the Toyota citation for the requested year", () => {
  const answer = ask(seating);
  assert.equal(answer.status, "supported");
  assert.equal(answer.citations.length, 1);
  assert.equal(answer.citations[0].id, "lc-2021-seating");
  assert.equal(new URL(answer.citations[0].url).hostname, "pressroom.toyota.com");
});

test("comparisons preserve known and missing facts by year", () => {
  const answer = ask(compare);
  assert.equal(answer.status, "partial");
  assert.deepEqual(answer.citations.map(item => item.year), [2024]);
  assert.deepEqual(answer.missing, [{ year: 2025, topic: "powertrain" }]);
});

test("a grade name does not count as a model year", () => {
  assert.equal(ask("What is the 1958 grade?").status, "clarification_needed");
  assert.equal(ask("What is the 1958 grade on the 2024 Land Cruiser?").citations[0].id, "lc-2024-name");
});

test("unsupported market, model inputs, or safety questions stay outside the answer", () => {
  assert.deepEqual(ask(seating, "ca").citations, []);
  assert.equal(ask(seating, "ca").status, "out_of_scope");
  assert.equal(ask("Did it have third-row seats?").status, "clarification_needed");
  assert.deepEqual(ask(recall).citations, []);
  assert.equal(ask(recall).status, "insufficient_evidence");
});

test("the documented CLI agrees with the core", () => {
  const output = execFileSync(process.execPath, ["tools/land-cruiser-chat.mjs", seating], { encoding: "utf8" });
  assert.deepEqual(JSON.parse(output), ask(seating));
});

test("AHC aliases retrieve independent factory availability and height mode records", () => {
  const offered = ask("Was automatic height control standard on the 2006 and 2007 Land Cruiser?");
  assert.equal(offered.status, "supported");
  assert.deepEqual(offered.citations.map(item => [item.year, item.topic]), [
    [2006, "ahc_availability"], [2007, "ahc_availability"],
  ]);
  for (const record of offered.citations) {
    assert.ok(record.locator);
    assert.match(record.summary, /option/i);
  }
  const modes = ask("What were the 2006 and 2007 Land Cruiser AHC height modes?");
  assert.deepEqual(modes.citations.map(item => item.id), ["lc-2006-ahc-modes", "lc-2007-ahc-modes"]);
  assert.ok(modes.citations.every(item => /HI.*\bN\b.*LO/.test(item.summary)));
});

test("AHC respects model-year gaps and defers service questions", () => {
  const partial = ask("Compare AHC options on 2007 and 2008 Land Cruisers");
  assert.equal(partial.status, "partial");
  assert.deepEqual(partial.missing, [{ year: 2008, topic: "ahc_availability" }]);
  assert.equal(ask("How do I bleed the AHC on my 2007 Land Cruiser?").status, "insufficient_evidence");
  assert.equal(ask("What AHC modes did the 2007 Lexus LX470 have?").status, "out_of_scope");
});
