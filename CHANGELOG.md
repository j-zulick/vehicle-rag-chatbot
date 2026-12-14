# Changelog

## 1.6.0 - 2026-12-13

- Add a printable US 100 Series buyer report to the offline demo. The practice listing uses fictional sales, shows why records were excluded and lets a shopper simulate source changes.
- Ask for clarification on 100LC, keep unrelated vehicles outside the factory equipment answers and flag conflicting series or chassis references.
- Include buyer and vehicle scope tests. The demo uses no live pricing or seller data.

## 1.5.0 - 2026-12-11

- Add five one-click steering-gear examples to the keyless browser lookup, next to the August 2002 example: a July 2002 build with one catalog row, a September 2002 build where the catalog omits the day of the change, a November 2002 build with no reviewed row, a lookup with no manufacture month, and a July 2002 lookup offered the separate assembly number. Each example shows a different decision reason from the bundled catalog and uses the same matcher as the CLI and MCP tool.
- The browser check now clicks every example and requires the receipt shown to match the matcher's own result for that input.
- No change to the catalog, the matcher, the equipment answers or the MCP tools.

## 1.4.0 - 2026-12-10

- Add a held-out evaluation for the steering-gear pilot: 29 original synthetic cases frozen by an independent labeler (`evaluation/heldout/cases-v1.json`, sha256 `d32e8f96a0afa537a9e73b8d1e5379bf185a75f3bdcb67e0677cfca35f349271`), a harness that refuses any other case file or resolver tree, and the results of December 9, 2026 (`evaluation/heldout/results-2026-12-09.json`). The cases are 7 expected catalog references and 22 expected holds, 14 of them critical negatives (other part families, vehicles, model years or markets).
- Structured fields (browser form, CLI, MCP) through the resolver: 7/7 references, 22/22 holds, 0/14 wrong-scope answers on critical negatives, 0/29 purchase approvals, 29/29 decisions and reasons. The year-only comparator on the same inputs: 7/7 references, 5/22 holds, 17 unsupported references, 9/14 wrong-scope answers.
- Free-text extraction was evaluated on the 29 held-out cases and not promoted. A deterministic extractor recovered 1/7 references with 0/14 wrong-scope answers. A local Qwen extractor (one run, prompt tuned on the 12 visible development cases) recovered 7/7 references but gave 3/14 wrong-scope answers. Structured fields are the only supported input.
- Not measured: human time-to-answer. BGE-M3 retrieval: gate not met. Adapter: not tested.
- Document how to start the keyless stdio MCP server, which catalog month decides the August result, and operator notes for Hermes Agent 0.23.6.

## 1.3.0 - 2026-12-10

- Add a reviewed 2002 U.S. Land Cruiser steering-gear pilot (callout 44250). One shared matcher decides the result in every interface from the bundled source-reviewed catalog, and every result keeps `purchaseApproved=false`.
- Add a keyless browser intake at `chatbot/index.html#rack-lookup` for market, model year, model code, manufacture month, component and an optional offered number. Results show the matching catalog rows, a link to each source and the decision receipt.
- Add a CLI (`npm run demo:rack`, `node tools/steering-rack.mjs --query`) and the read-only MCP tool `lookup_steering_rack` beside `answer_land_cruiser`.
- Save a redacted decision and replay it against the bundled catalog. Replay rejects a changed catalog or checksum, invented citations and resealed approvals, and never replaces an existing file.
- Optionally let a loopback Qwen model choose between two approved parts-counter wordings for one CLI decision (`--explain`). An unavailable endpoint, a different model or an unsupported reply falls back to the catalog's own next step.
- Not measured: lookup or model speed, and any time or money saved.

## 1.2.0

- Require a PageVet guard result for new Toyota citations from SerpVet. A missing, unverified, or blocked result leaves the fact unresolved and records why in the research receipt.

- Report per-case retrieval metrics in `npm run evaluate`: eligible corpus and eligible expected passages, retrieved relevant passages, requested and returned counts, and wrong-year and wrong-market picks counted separately.
- Add labeled synthetic cases for fewer eligible passages than requested, zero eligible passages (a hold with recall not applicable) and conflicting eligible factory evidence.
- Fail the evaluation on any wrong-scope pick, even when recall stays the same or improves.

## 1.1.0

- Filter existing citation cards by model year without changing the answer receipt or evidence gaps.
- Add an opt-in Crossvet source spotlight to the local server. The model can select one of the eligible bundled Toyota citations and report its model and cost. Private catalog and server retrieval modes keep the action disabled.
- Replay invalid selections, the budget or rate-limit response, and same-origin opt-in in keyless fixtures.

## 1.0.0

- Stabilize the versioned answer receipt across the keyless demo, served chat, CLI, and existing MCP tool.
- Verify catalog recovery across restarted processes and older MCP clients.
- Document clean setup, configuration, backup and restore for the self-hostable loopback server.

## 0.5.0

- Apply canonical vehicle scope before exact and keyword retrieval.
- Distinguish Toyota factory sources from reviewed forum experience and record citation recheck holds.
- Add a bounded normalization dry run, labeled evaluation and disposable database migration check.

## 0.4.0

- Compare U.S. 2005–2007 factory AHC with Toyota’s brochures and May 2005 announcement for model year 2006.
- Resolve the vehicle first, display its series, and hold conflicting chassis and model-year requests.
- Persist reviewed passages locally with duplicate, staleness, and scope checks.

## 0.3.0

- Offer a lookup when a U.S. Land Cruiser question has a gap in the bundled evidence. Each opt-in sends one model year and topic to SerpVet from the local server.
- Check Toyota factory sources against SerpVet’s live exact-quote verification and the requested model year, market, and topic. Preserve the bundled answer on conflicts, weak evidence, or provider failures.
- Show a research receipt with source URLs and evidence decisions. Verify the optional provider path with synthetic fixtures. Live SerpVet acceptance is pending.

## 0.2.0

Code-first agent release for Vehicle RAG Chatbot. Adds a coordinator, bounded worker roles, a replayable JSON receipt, an MCP tool and optional model ordering. The verified agent path runs without workflow orchestration setup.

- Classify the question by market, year and topic, then delegate each requested year in parallel. Assemble the answer in the original question order with its source summaries.
- Support selected U.S. Toyota evidence from 2021, 2024 and 2025. Clarify ambiguous questions. Preserve known and missing parts of comparisons and keep VIN/service questions outside the curated answer.
- The bundled HTML chat uses the same retrieval and answer functions locally. The agent CLI shows the scope, per-year retrieval and composition steps in its trace.

- Added a 2006–2007 Land Cruiser AHC focus with four cited Toyota records, an AHC-first browser and CLI demo, and per-year comparisons.
