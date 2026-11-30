import assert from "node:assert/strict";
import test from "node:test";
import { workflow } from "../src/agent-workflow.mjs";
import { runWorkflow } from "../src/agent-harness/run.mjs";

import { readFile } from "node:fs/promises";
import { landCruiserChat } from "../src/land-cruiser.mjs";

test("year workers preserve ordered partial evidence and scope limits", async () => {
  const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
  const question = "Compare the 2024 and 2025 powertrains";
  const partial = await runWorkflow(workflow, { question });
  assert.deepEqual(partial.result, landCruiserChat({ question, corpus }));
  assert.equal(partial.status, "partial");
  assert.deepEqual(partial.trace.map(row => [row.stage, row.id]), [
    [1, "scope"], [2, "year-2024"], [2, "year-2025"], [3, "answer"],
  ]);
  const refused = await runWorkflow(workflow, { question, market: "uk" });
  assert.equal(refused.status, "out_of_scope");
  assert.deepEqual(refused.trace.map(row => row.id), ["scope"]);
});

test("AHC comparison uses both year workers and returns Toyota source locations", async () => {
  const report = await runWorkflow(workflow, workflow.demo());
  assert.equal(report.status, "supported");
  assert.deepEqual(report.trace.map(row => row.id), ["scope", "year-2006", "year-2007", "answer"]);
  assert.deepEqual(report.result.citations.map(row => row.year), [2006, 2006, 2007, 2007]);
  assert.ok(report.result.citations.every(row => row.locator && row.url.startsWith("https://")));
});
