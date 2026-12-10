# Changelog

## 1.3.0 - RELEASE-DATE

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
