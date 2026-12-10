import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { digest } from "../src/agent-harness/json.mjs";
import { evaluateRack } from "../src/steering-rack.mjs";
import { createRackRecord, verifyRackRecord } from "../src/steering-rack-record.mjs";
import { explainRack } from "../src/steering-rack-explanation.mjs";

const vehicle = { market: "US", modelYear: 2002, modelCode: "UZJ100L-GNAEKA", component: "power-steering-gear" };
const august = { ...vehicle, buildMonth: "2002-08" };
const secret = "owner-document-0001";

for (const [label, fields] of [
  ["unrecognized property", { vin: secret }], ["unknown scope", { modelCode: secret }],
  ["missing month", {}], ["invalid month", { buildMonth: secret }],
  ["outside coverage", { buildMonth: "1999-03" }], ["single row", { buildMonth: "2002-07" }],
  ["overlap", { buildMonth: "2002-08" }], ["endpoint", { buildMonth: "2002-09" }],
  ["uncovered month", { buildMonth: "2002-11" }], ["hidden candidate", { buildMonth: "2002-07", candidatePartNumber: secret }],
  ["assembly evidence", { buildMonth: "2002-07", candidatePartNumber: "44200-60100" }]
]) {
  test("replay a redacted rack record: " + label, () => {
    const input = { ...vehicle, ...fields };
    const record = createRackRecord(input);
    assert.ok(!JSON.stringify(record).includes(secret));
    assert.match(record.catalogSha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(verifyRackRecord(JSON.parse(JSON.stringify(record))), evaluateRack(input));
  });
}

test("replay rejects changed catalog, checksum, invented citations and resealed approvals", () => {
  for (const [edit, reseal, error] of [
    [r => { r.catalogSha256 = "0".repeat(64); }, true, /Catalog revision/],
    [r => { r.receipt.rows[0].number = "00000-00000"; }, false, /integrity/],
    [r => { r.receipt.sources[0].url = "https://example.invalid"; }, true, /catalog replay/],
    [r => { r.receipt.purchaseApproved = true; }, true, /catalog replay/],
    [r => { r.raw = secret; }, true, /catalog replay/]
  ]) {
    const record = structuredClone(createRackRecord(august));
    edit(record);
    if (reseal) { const { recordSha256, ...payload } = record; record.recordSha256 = digest(payload); }
    assert.throws(() => verifyRackRecord(record), error);
  }
});

test("CLI saves one private decision and replays without replacing existing files", async t => {
  const root = await mkdtemp(join(tmpdir(), "rack-record-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "saved.json");
  const cmd = "tools/steering-rack.mjs";
  const args = [cmd, "--query", JSON.stringify(august), "--save", file];
  const receipt = execFileSync(process.execPath, args, { encoding: "utf8" });
  assert.equal(execFileSync(process.execPath, [cmd, "--replay", file], { encoding: "utf8" }), receipt);
  const bytes = await readFile(file, "utf8");
  assert.match(bytes, /steering-rack-record\/v1/);
  assert.equal(spawnSync(process.execPath, args).status, 1);
  assert.equal(await readFile(file, "utf8"), bytes);
  assert.equal(spawnSync(process.execPath, [cmd, "--save", file]).status, 1);
});

for (const version of ["2025-11-25", "2026-07-28"]) {
  test("actual stdio steering tool preserves the receipt under " + version, () => {
    const _meta = version === "2026-07-28" ? { "io.modelcontextprotocol/protocolVersion": version } : undefined;
    const requests = [
      _meta ? { id: 1, method: "server/discover", params: { _meta } }
        : { id: 1, method: "initialize", params: { protocolVersion: version } },
      { id: 2, method: "tools/list", params: { _meta } },
      { id: 3, method: "tools/call", params: { _meta, name: "lookup_steering_rack", arguments: { input: august } } },
      { id: 4, method: "tools/call", params: { _meta, name: "lookup_steering_rack" } }
    ];
    const input = requests.map(r => JSON.stringify({ jsonrpc: "2.0", ...r })).join("\n") + "\n";
    const wire = execFileSync(process.execPath, ["tools/agent.mjs", "--mcp"], { input, encoding: "utf8" });
    const byId = new Map(wire.trim().split("\n").map(s => { const r = JSON.parse(s); return [r.id, r]; }));
    assert.deepEqual(byId.get(2).result.tools.map(x => x.name), ["answer_land_cruiser", "lookup_steering_rack"]);
    assert.equal(byId.get(3).result.isError, false);
    assert.deepEqual(JSON.parse(byId.get(3).result.content[0].text), evaluateRack(august));
    assert.equal(byId.get(4).error.code, -32602);
  });
}

const model = "qwen4-35b-a3b-q4-k-m";
function reply(content, modelName = model) {
  return Response.json({ model: modelName, choices: [{ finish_reason: "stop", message: { content } }] });
}

test("optional local explanation only selects approved wording and excludes raw input", async () => {
  const receipt = evaluateRack({ ...august, candidatePartNumber: secret });
  const before = JSON.stringify(receipt);
  const out = await explainRack(receipt, async (url, options) => {
    assert.equal(url, "http://127.0.0.1:8080/v1/chat/completions");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    assert.equal(body.model, model);
    assert.equal(body.chat_template_kwargs.enable_thinking, false);
    assert.deepEqual(body.response_format.json_schema.schema.properties.choice.enum, ["instruction", "question"]);
    assert.ok(!options.body.includes(secret));
    return reply('{"choice":"question"}');
  });
  assert.equal(out.source, "local_qwen");
  assert.match(out.text, /offered number/);
  assert.equal(JSON.stringify(receipt), before);
});

test("offline, oversize, foreign, malformed and unapproved model replies all retain the catalog action", async () => {
  const receipt = evaluateRack(august);
  for (const transport of [
    async () => { throw new Error("offline"); }, async () => new Response(null, { status: 503 }),
    async () => reply('{"choice":"question"}', "some-other-model"), async () => reply("x".repeat(20000)),
    async () => reply('{"choice":"question","PN":"fake"}'), async () => reply("buy this rack"),
    async () => reply('{"choice":"buy"}'), async () => Response.json({})
  ]) {
    const output = await explainRack(receipt, transport);
    assert.equal(output.source, "deterministic");
    assert.equal(output.text, receipt.next);
    assert.equal(receipt.purchaseApproved, false);
  }
});
