import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { saveReviewedPassage } from "../src/catalog.mjs";

const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
const question = "Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?";

function readCli(env) {
  return JSON.parse(execFileSync(process.execPath, ["tools/land-cruiser-chat.mjs", question], { env, encoding: "utf8" }));
}

function readMcp(env, protocolVersion) {
  const modern = protocolVersion === "2026-07-28";
  const _meta = { "io.modelcontextprotocol/protocolVersion": protocolVersion };
  const input = [
    ...(modern ? [{ id: 1, method: "server/discover", params: { _meta } }] : [
      { id: 1, method: "initialize", params: { protocolVersion } },
      { method: "notifications/initialized" },
    ]),
    { id: 2, method: "tools/list", params: modern ? { _meta } : {} },
    { id: 3, method: "tools/call", params: { ...(modern ? { _meta } : {}), name: "answer_land_cruiser", arguments: { input: { question } } } },
  ].map(message => JSON.stringify({ jsonrpc: "2.0", ...message })).join("\n") + "\n";
  const lines = execFileSync(process.execPath, ["tools/agent.mjs", "--mcp"], { env, input, encoding: "utf8", timeout: 15_000 });
  const replies = lines.trim().split("\n").map(line => JSON.parse(line));
  assert.equal(replies.find(reply => reply.id === 2).result.tools[0].name, "answer_land_cruiser");
  return JSON.parse(replies.find(reply => reply.id === 3).result.content[0].text).result;
}

test("the stable receipt matches across the CLI and old and current MCP clients after catalog restore", async t => {
  const root = await mkdtemp(join(tmpdir(), "land-cruiser-recovery-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const primary = join(root, "primary");
  const restored = join(root, "restored");
  const base = corpus.passages[0];
  const reviewed = { ...base, id: "recovered-reviewed-example", summary: "Additional test review of the 2005 options listing." };
  await saveReviewedPassage(primary, reviewed);
  await cp(primary, restored, { recursive: true });
  const original = readCli({ ...process.env, VEHICLE_CATALOG_DIR: primary });
  const env = { ...process.env, VEHICLE_CATALOG_DIR: restored };
  const replay = readCli(env);
  assert.equal(replay.receipt.schema, "land-cruiser-answer-receipt/1");
  assert.deepEqual(replay.receipt, original.receipt);
  assert.deepEqual(replay.receipt.scope.map(scope => scope.year), [2005, 2006, 2007]);
  const recovered = replay.receipt.evidence.find(row => row.passageId === reviewed.id);
  assert.equal(recovered.decision, "accepted");
  assert.equal(recovered.outcome, "not_offered");
  assert.equal(recovered.source.id, reviewed.source.id);
  assert.equal(recovered.locator, reviewed.locator);
  assert.deepEqual(readMcp(env, "2025-11-25").receipt, replay.receipt);
  assert.deepEqual(readMcp(env, "2026-07-28").receipt, replay.receipt);
});
