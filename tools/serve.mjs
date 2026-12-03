import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { answerWithRetrieval, supabaseFromEnvironment } from "../src/answer-retrieval.mjs";
import { withReviewedCatalog } from "../src/catalog.mjs";
import { createCrossvetSpotlight } from "../src/crossvet-spotlight.mjs";
import { landCruiserChat } from "../src/land-cruiser.mjs";
import { decideLandCruiserResearch } from "../src/research-decision.mjs";
import { researchLandCruiser } from "../src/research.mjs";
import { createSerpVetAdapter } from "../src/serpvet.mjs";

const root = new URL("../", import.meta.url);
const corpus = JSON.parse(await readFile(new URL("fixtures/land-cruiser.json", root), "utf8"));
const html = await readFile(new URL("chatbot/index.html", root), "utf8");
const loopback = "127.0.0.1";
const headers = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
};
const json = (res, status, value) => {
  res.writeHead(status, { ...headers, "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
};

export function createChatServer(adapter, { catalogDir = process.env.VEHICLE_CATALOG_DIR, retrieval, spotlight } = {}) {
  let active = false;
  let spotlightActive = false;
  // Keep the model integration on the public fixture even when the server is used with private data.
  const review = catalogDir || retrieval ? null : spotlight;
  const servedHtml = html.replace("<body>", review
    ? '<body data-research="enabled" data-crossvet="enabled">' : '<body data-research="enabled">');
  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (req, res) => {
    const expectedHost = loopback + ":" + req.socket.localPort;
    if (req.headers.host !== expectedHost) return json(res, 403, { error: "local_access_only" });
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { ...headers, "content-type": "text/html; charset=utf-8" });
      return res.end(servedHtml);
    }
    if (req.method !== "POST" || !["/api/answer", "/api/research", "/api/crossvet-spotlight"].includes(req.url)) {
      return json(res, 404, { error: "not_found" });
    }
    if (req.headers.origin !== "http://" + expectedHost ||
        req.headers["content-type"]?.split(";")[0] !== "application/json") {
      return json(res, 403, { error: "same_origin_json_required" });
    }

    let request;
    try {
      let length = 0;
      const chunks = [];
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        length += chunk.length;
        if (length > 4096) {
          res.setHeader("connection", "close");
          return json(res, 413, { error: "request_too_large" });
        }
        chunks.push(chunk);
      }
      request = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!request || typeof request !== "object" || Array.isArray(request)) throw new TypeError("Expected a question object");
    } catch {
      return json(res, 400, { error: "invalid_question" });
    }

    const { question, market, gap, optIn } = request;
    if (req.url === "/api/crossvet-spotlight") {
      if (!review) return json(res, 404, { error: "not_found" });
      if (optIn !== true) return json(res, 400, { error: "opt_in_required" });
      if (spotlightActive) return json(res, 429, { error: "spotlight_busy" });
      let answer;
      try {
        answer = landCruiserChat({ question, market, corpus });
      } catch {
        return json(res, 400, { error: "invalid_question" });
      }
      spotlightActive = true;
      try {
        return json(res, 200, await review(answer));
      } catch {
        return json(res, 200, { status: "unavailable" });
      } finally {
        spotlightActive = false;
      }
    }
    if (req.url === "/api/answer") {
      try {
        return json(res, 200, await answerWithRetrieval({ question, market, corpus }, { catalogDir, retrieval }));
      } catch {
        return json(res, 400, { error: "answer_unavailable" });
      }
    }
    let selectedCorpus;
    try {
      selectedCorpus = await withReviewedCatalog(corpus, catalogDir);
    } catch {
      return json(res, 503, { error: "catalog_unavailable" });
    }
    const input = { question, market, gap, optIn, corpus: selectedCorpus };
    try {
      const route = decideLandCruiserResearch(input);
      if (optIn !== true) return json(res, 400, { error: "opt_in_required" });
      if (!route.gaps?.some(item => item.year === gap?.year && item.topic === gap?.topic)) return json(res, 200, route);
    } catch {
      return json(res, 400, { error: "invalid_question" });
    }
    if (active) return json(res, 429, { error: "research_busy" });
    active = true;
    try {
      json(res, 200, await researchLandCruiser(input, adapter));
    } catch {
      json(res, 500, { error: "research_unavailable" });
    } finally {
      active = false;
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? "8789");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535");
  const adapter = createSerpVetAdapter({
    endpoint: process.env.SERPVET_CALL_URL,
    token: process.env.SERPVET_PROJECT_TOKEN,
  });
  const spotlight = createCrossvetSpotlight({
    model: process.env.VEHICLE_CROSSVET_MODEL,
    token: process.env.CROSSVET_TOKEN,
  });
  createChatServer(adapter, { retrieval: supabaseFromEnvironment(), spotlight }).listen(port, loopback, () => {
    console.log(`Chat at http://${loopback}:${port}/ · SerpVet ${adapter ? "configured" : "unavailable"}`);
  });
}
