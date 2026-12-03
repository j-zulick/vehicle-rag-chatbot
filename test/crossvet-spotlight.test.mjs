import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createCrossvetSpotlight } from "../src/crossvet-spotlight.mjs";
import { landCruiserChat } from "../src/land-cruiser.mjs";
import { createChatServer } from "../tools/serve.mjs";

const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));
const question = "Compare AHC options on 2007 and 2008 Land Cruisers";
const model = "openai:fixture";

test("Crossvet can select an existing Toyota source and cannot add evidence or clear the hold", async () => {
  const answer = landCruiserChat({ question, corpus });
  const original = structuredClone(answer);
  const replies = [
    { status: "selected", passageId: "lc-2007-ahc-availability", model, cost: 0.001 },
    { status: "invalid_selection" },
    { status: "spend_or_rate_limit" },
  ];
  let calls = 0;
  const spotlight = createCrossvetSpotlight({ model, token: "fixture", fetchRequest: async (url, request) => {
    assert.equal(url, "http://127.0.0.1:8787/v1/chat/completions");
    assert.equal(request.headers.authorization, "Bearer fixture");
    assert.equal(request.redirect, "error");
    const body = JSON.parse(request.body);
    assert.equal(body.model, model);
    assert.ok(!request.body.includes(question));
    assert.deepEqual(JSON.parse(body.messages[1].content).map(row => row.year), [2007]);
    calls++;
    if (calls === 3) return new Response(null, { status: 429 });
    const content = calls === 1 ? "lc-2007-ahc-availability" : "unverified-2008";
    return Response.json({ model, crossvet: { cost: 0.001 }, choices: [{ finish_reason: "stop", message: { content } }] });
  } });
  for (const reply of replies) assert.deepEqual(await spotlight(answer), reply);
  assert.deepEqual(await spotlight(landCruiserChat({ question, corpus, market: "ca" })), { status: "no_eligible_evidence" });
  assert.equal(calls, 3);
  assert.deepEqual(answer, original);
  assert.deepEqual(answer.receipt.gaps.map(gap => gap.year), [2008]);
});

test("local Crossvet action is opt-in and disabled when private evidence retrieval is configured", async t => {
  const received = [];
  for (const catalogDir of [null, "/unused-fixture"]) {
    const server = createChatServer(null, { catalogDir, spotlight: async answer => {
      received.push(answer);
      return { status: "selected", passageId: "lc-2007-ahc-availability", model, cost: null };
    } });
    await new Promise((resolve, reject) => server.listen(0, "127.0.0.1", resolve).once("error", reject));
    t.after(() => server.close());
    const origin = "http://127.0.0.1:" + server.address().port;
    const page = await (await fetch(origin)).text();
    assert.equal(page.includes('data-crossvet="enabled"'), !catalogDir);
    const send = (optIn, requestOrigin = origin) => fetch(origin + "/api/crossvet-spotlight", {
      method: "POST", headers: { origin: requestOrigin, "content-type": "application/json" },
      body: JSON.stringify({ question, market: "us", optIn }),
    });
    assert.equal((await send(true, "https://another.example")).status, 403);
    if (catalogDir) {
      assert.equal((await send(true)).status, 404);
    } else {
      assert.equal((await send(false)).status, 400);
      assert.deepEqual(await (await send(true)).json(), {
        status: "selected", passageId: "lc-2007-ahc-availability", model, cost: null,
      });
    }
  }
  assert.equal(received.length, 1);
  assert.equal(received[0].status, "partial");
});
