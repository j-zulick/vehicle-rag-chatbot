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
