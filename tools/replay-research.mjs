import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { researchLandCruiser } from "../src/research.mjs";
import { createSerpVetAdapter } from "../src/serpvet.mjs";

const read = async path => JSON.parse(await readFile(new URL("../fixtures/" + path, import.meta.url), "utf8"));
export const corpus = await read("land-cruiser.json");
export const cases = await read("research-replay.json");
const jobId = "rj_" + "a".repeat(24);
const fixtureToken = "fixture".repeat(6);
const reportDigest = "b".repeat(64);
const cleared = { status: "ok", allowed: true, findings: 0, max_severity: null, input: "raw_html" };

export function recordedAdapter(provider = {}, calls = []) {
  const sources = Object.fromEntries((provider.sources ?? []).map(row => [row.id, {
    ...row, url: "https://" + (row.host ?? "pressroom.toyota.com") + "/" + row.path + "/",
  }]));
  return createSerpVetAdapter({
    endpoint: "https://serpvet.example/v1/call", token: fixtureToken,
    async fetchImpl(url, request) {
      assert.equal(url.href, "https://serpvet.example/v1/call");
      assert.equal(request.headers.authorization, "Bearer " + fixtureToken);
      assert.equal(request.redirect, "error");
      assert.ok(request.signal instanceof AbortSignal);
      const { tool, arguments: args } = JSON.parse(request.body);
      calls.push(tool);
      if (provider.status) return Response.json({ error: true, detail: fixtureToken }, { status: provider.status });
      if (tool === "research") {
        assert.equal(args.depth, 1);
        assert.equal(args.wait_seconds, 60);
        assert.match(args.question, /2008 Toyota Land Cruiser.*United States.*Active Height Control/);
        if (provider.running) return Response.json({ status: "running", job_id: jobId });
        return Response.json({ status: "ok", job_id: jobId,
          report_sha256: reportDigest,
          sources: Object.fromEntries(Object.values(sources).map(row => [row.id, {
            url: row.url, ...(provider.compact ? {} : { guard: row.guard === undefined ? cleared : row.guard }),
          }])),
          findings: Object.values(sources).map(row => ({ claim: "Synthetic evidence fixture",
            citations: [{ source_id: row.id, url: row.url, quote: row.quote }] })),
        });
      }
      if (tool === "research_report") {
        assert.deepEqual(args, { job_id: jobId });
        if (provider.reportStatus) return Response.json({ status: "denied" }, { status: provider.reportStatus });
        return Response.json({ status: "ok", report_sha256: provider.reportDigest ?? reportDigest,
          report: { job_id: provider.reportJobId ?? jobId,
            sources: Object.values(sources).map(row => ({
              source_id: row.id, url: row.reportUrl ?? row.url, guard: row.guard === undefined ? cleared : row.guard,
            })),
          },
        });
      }
      assert.equal(tool, "verify");
      const source = sources[args.source_id];
      assert.deepEqual(args, { job_id: jobId, source_id: source.id, quote: source.quote, check_live: true });
      return Response.json({ status: "ok", job_id: jobId, source_id: source.id, url: source.url,
        verifiable: true, integrity: { cleaned_ok: true }, quote: { status: "present_at_locator" },
        drift: source.drift ?? "unchanged" });
    },
  });
}

export async function replayResearchCase(item) {
  const calls = [];
  const result = await researchLandCruiser({ ...item.request, corpus }, recordedAdapter(item.provider, calls));
  const actual = { decision: result.decision, answerStatus: result.answer.status,
    ...(result.receipt ? { outcome: result.receipt.outcome } : {}), calls,
    accepted: result.receipt?.accepted.length ?? 0, excluded: result.receipt?.excluded.map(row => row.reason) ?? [] };
  assert.deepEqual(actual, item.expected, item.id);
  assert.ok(!JSON.stringify(result).includes(fixtureToken));
  return { id: item.id, ...actual, ...(result.receipt ? { receipt: result.receipt } : {}) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outcomes = await Promise.all(cases.map(replayResearchCase));
  console.log(JSON.stringify({ provider: "fixture-verified", liveAcceptance: "pending", syntheticEvidence: true, outcomes }, null, 2));
}
