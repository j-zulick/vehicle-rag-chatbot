import assert from "node:assert/strict";
import test from "node:test";
import { landCruiserChat } from "../src/land-cruiser.mjs";
import { researchLandCruiser } from "../src/research.mjs";
import { createSerpVetAdapter } from "../src/serpvet.mjs";
import { corpus, cases, recordedAdapter, replayResearchCase } from "../tools/replay-research.mjs";

const gap = cases.find(item => item.id === "verified-gap");

for (const item of cases) {
  test("research replay: " + item.id, async () => { await replayResearchCase(item); });
}

test("a held lookup preserves the bundled answer and unsupported inputs never reach the adapter", async () => {
  const outage = cases.find(item => item.id === "provider-outage");
  const result = await researchLandCruiser({ ...outage.request, corpus }, recordedAdapter(outage.provider));
  assert.deepEqual(result.answer, landCruiserChat({ ...outage.request, corpus }));
  const calls = [];
  const provider = recordedAdapter(gap.provider, calls);
  for (const changes of [
    { question: "How do I bleed the AHC on a 2008 Land Cruiser?" },
    { question: "Was AHC available in Canada on the 2008 Land Cruiser?" },
    { question: "What AHC modes were available?" },
    { gap: { year: 2009, topic: "ahc_availability" } },
    { market: "ca" },
    { optIn: "true" },
  ]) {
    const held = await researchLandCruiser({ ...gap.request, ...changes, corpus }, provider);
    assert.equal(held.receipt, undefined);
  }
  assert.deepEqual(calls, []);
});

test("an independently verified secondary passage cannot establish factory equipment", async () => {
  const provider = { sources: [{ ...gap.provider.sources[0], host: "owner-club.com" }] };
  const result = await researchLandCruiser({ ...gap.request, corpus }, recordedAdapter(provider));
  assert.equal(result.receipt.outcome, "insufficient_evidence");
  assert.deepEqual(result.receipt.excluded.map(row => row.reason), ["factory_source_required"]);
});

test("an abort during the HTTP request returns a timeout and the bundled answer", async () => {
  const provider = createSerpVetAdapter({
    endpoint: "https://serpvet.example/v1/call", token: "a".repeat(43),
    fetchImpl: async (_url, { signal }) => {
      // Keep a timer referenced while the production-style AbortSignal is pending.
      const timer = setTimeout(() => {}, 1000);
      try {
        return await new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
      } finally { clearTimeout(timer); }
    },
  });
  const result = await researchLandCruiser({ ...gap.request, corpus }, provider, { timeoutMs: 10 });
  assert.equal(result.receipt.outcome, "timed_out");
  assert.deepEqual(result.answer, landCruiserChat({ ...gap.request, corpus }));
});
