# Vehicle RAG Chatbot

Compare Active Height Control (AHC) on U.S. 2006 and 2007 Toyota Land Cruisers with year-specific Toyota references.

## Run the agent

Use Node.js 22 or newer. The default run uses the bundled evidence and runs locally.

```sh
npm run agent --silent
npm run agent --silent -- input.json
npm run agent --silent -- -
```

Supply `{"question":"Compare AHC on 2006 and 2007 Land Cruisers","market":"us"}` as a JSON file or stdin. Open `chatbot/index.html` for the browser demo. The direct text CLI at `tools/land-cruiser-chat.mjs` still returns the original answer object.

## Features

- Classify the question by market, year and topic, then delegate each requested year in parallel. Assemble the answer in the original question order with its source summaries.
- Focus on 2006–2007 factory AHC availability and selectable height modes. Selected 2021, 2024 and 2025 reference facts remain available. Clarify ambiguous questions. Preserve known and missing parts of comparisons and keep VIN/service questions outside the curated answer.
- The bundled HTML chat uses the same retrieval and answer functions locally. The agent CLI shows the scope, per-year retrieval and composition steps in its trace.

## Optional SerpVet research

The downloadable [standalone HTML demo](https://github.com/j-zulick/vehicle-rag-chatbot/releases/latest/download/vehicle-rag-chatbot-demo.html) and the CLI and MCP commands use the bundled catalog. To try the research flow, provide these values through the local server's runtime environment and run `npm run serve`.

| Variable | Value |
| --- | --- |
| `SERPVET_CALL_URL` | The authorized SerpVet HTTPS API endpoint ending in `/v1/call` |
| `SERPVET_PROJECT_TOKEN` | A project bearer token granted SerpVet's `research` and `verify` tools |
| `PORT` | Optional local port, default `8789` |

Open [http://127.0.0.1:8789/](http://127.0.0.1:8789/) and try **Compare AHC options on 2007 and 2008 Land Cruisers**. The bundled 2007 answer appears first. Choose **Research 2008 AHC availability** to send one normalized U.S. model-year and topic request to SerpVet. The browser sends its question to the local server. SerpVet receives the normalized gap and the credential stays server-side.

The worker runs one depth-1 lookup and checks up to four exact citations under an 85-second deadline. Toyota documentation must explicitly establish the requested vehicle, model year, U.S. market and topic in the verified passage. The answer adds that passage verbatim. When verified evidence conflicts or a quote cannot be checked, the answer shows what the catalog already supports and explains the hold. Expand **Research receipt** to see the accepted and excluded evidence. A provider outage, missing configuration, timeout or authentication failure preserves the bundled answer.

Provider behavior is fixture-verified. Live acceptance is pending a run using a scoped project token. For live acceptance, use the same browser flow once, expand the receipt, and check that a verified Toyota passage answers the gap or that the expected hold is backed by the recorded sources and outcome. If the opt-in reports authentication failure, check that the server was started with the project credential and that its SerpVet grant includes both tools.

## AHC evidence

The query router accepts Active, Automatic, or Adjustable Height Control as AHC. It retrieves factory availability from Toyota’s [2006 eBrochure](https://cdn.dealereprocess.org/cdn/brochures/toyota/2006-landcruiser.pdf) and [2007 eBrochure](https://xr793.com/wp-content/uploads/2025/02/2007-Toyota-Land-Cruiser-Specs.pdf), and the selectable modes from the [2006 owner’s manual mirror](https://manuals.plus/m/62b52b44cc218e46208a86142fcd3ad15bb08b54329e818890d829c6264e8c8f.pdf) and [2007 Toyota owner’s manual](https://assets.sia.toyota.com/publications/en/om-s/OM60C79U/pdf/OM60C79U.pdf). Factory availability is year-level evidence. Individual equipment needs its own records.

## Agent runtime and MCP

A Node.js coordinator dispatches named worker roles with at most four active workers and a fixed role and time budget. Receipts include the input digest, planning order, per-worker outcome and output digest, and final result digest. Worker threads separate execution contexts for trusted built-in tools.

To run the MCP server, use `npm run mcp --silent` or configure an MCP client to launch `node /absolute/path/to/tools/agent.mjs --mcp`. The server exposes `answer_land_cruiser`. Pass a JSON object in the tool's `input` argument, or omit the argument for the demo. It supports modern `2026-07-28` discovery and legacy initialization.

The default coordinator uses code to determine role eligibility and execution order. To experiment with model ordering, provide `OPENAI_API_KEY` through your environment and set `--model MODEL_ID`. The Responses API receives eligible role IDs and role types. The coordinator requires the model to return the exact eligible set and uses the local workers to determine results. MCP always uses the keyless path.

## Verify

Run `npm run build`, `git diff --exit-code`, and `npm test`. Run `node tools/replay-research.mjs` to inspect the synthetic fixture receipts. The fixtures use Workflow Agent Runner's `id`, `request`, and `expected` case format. They cover local answers, opt-in, a verified gap, conflicts, wrong-year and wrong-market quotes, quote drift, outage, authentication and timeout.

CI also runs `node --test tools/check-research-server.mjs` on a loopback-capable runner and `bash tools/check-browser.sh` with Chrome. The release attaches the source archive, verification receipt, self-contained demo and `SHA256SUMS`. The receipt records the tested commit, CI run, bundled agent proof and fixture outcomes.

Based on the domain code from Innotui’s Evidence Workflow Suite at `8bc4bee4436d29e7599308a4e358bfb316188450`.
