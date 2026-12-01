import assert from "node:assert/strict";
import test from "node:test";
import { createChatServer } from "./serve.mjs";
import { cases, recordedAdapter } from "./replay-research.mjs";

const gap = cases.find(item => item.id === "verified-gap");

test("the served browser starts locally and its lookup API requires a same-origin opt-in", async t => {
  const calls = [];
  const server = createChatServer(recordedAdapter(gap.provider, calls));
  await new Promise((resolve, reject) => server.listen(0, "127.0.0.1", resolve).once("error", reject));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const origin = "http://127.0.0.1:" + server.address().port;
  const html = await (await fetch(origin)).text();
  assert.match(html, /<body data-research="enabled">/);
  assert.doesNotMatch(html, /fixturefixture|SERPVET_PROJECT_TOKEN|serpvet\.example/);
  const send = (body, requestOrigin = origin) => fetch(origin + "/api/research", {
    method: "POST", headers: { origin: requestOrigin, "content-type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await send(gap.request, "https://another.example")).status, 403);
  assert.equal((await send({ ...gap.request, optIn: false })).status, 400);
  assert.deepEqual(calls, []);
  const response = await send(gap.request);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.receipt.outcome, "verified");
  assert.deepEqual(result.answer.citations.map(row => row.year), [2007, 2008]);
  assert.equal(result.answer.citations[1].summary, gap.provider.sources[0].quote);
  assert.deepEqual(result.receipt.sourceUrls, [result.answer.citations[1].url]);
  assert.deepEqual(calls, ["research", "verify"]);
});

test("served chat returns the same versioned answer as the CLI and recovers its catalog after restart", async t => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtemp, readFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { saveReviewedPassage } = await import("../src/catalog.mjs");
  const catalogDir = await mkdtemp(join(tmpdir(), "land-cruiser-served-restart-"));
  t.after(() => rm(catalogDir, { recursive: true, force: true }));
  const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
  const row = { ...corpus.passages[0], id: "restart-review", summary: "Additional test review of Toyota’s 2005 suspension specs." };
  const question = "Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?";
  async function callServer() {
    const server = createChatServer(null, { catalogDir });
    await new Promise((resolve, reject) => server.listen(0, "127.0.0.1", resolve).once("error", reject));
    try {
      const origin = "http://127.0.0.1:" + server.address().port;
      const response = await fetch(origin + "/api/answer", {
        method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ question }),
      });
      assert.equal(response.status, 200);
      return (await response.json()).answer;
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  }
  const before = await callServer();
  assert.ok(!before.receipt.evidence.some(entry => entry.passageId === row.id));
  await saveReviewedPassage(catalogDir, row);
  const after = await callServer();
  assert.ok(after.receipt.evidence.some(entry => entry.passageId === row.id && entry.decision === "accepted"));
  const cli = JSON.parse(execFileSync(process.execPath, ["tools/land-cruiser-chat.mjs", "--catalog", catalogDir, question], { encoding: "utf8" }));
  assert.deepEqual(after, cli);
  assert.deepEqual(await callServer(), after);
});
