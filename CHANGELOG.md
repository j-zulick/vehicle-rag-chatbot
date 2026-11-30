# 0.3.0

- Offer a lookup when a U.S. Land Cruiser question has a gap in the bundled evidence. Each opt-in sends one model year and topic to SerpVet from the local server.
- Check Toyota factory sources against SerpVet’s live exact-quote verification and the requested model year, market, and topic. Preserve the bundled answer on conflicts, weak evidence, or provider failures.
- Show a research receipt with source URLs and evidence decisions. Verify the optional provider path with synthetic fixtures. Live SerpVet acceptance is pending.

# 0.2.0

Code-first agent release for Vehicle RAG Chatbot. Adds a coordinator, bounded worker roles, a replayable JSON receipt, an MCP tool and optional model ordering. The verified agent path runs without workflow orchestration setup.

- Classify the question by market, year and topic, then delegate each requested year in parallel. Assemble the answer in the original question order with its source summaries.
- Support selected U.S. Toyota evidence from 2021, 2024 and 2025. Clarify ambiguous questions. Preserve known and missing parts of comparisons and keep VIN/service questions outside the curated answer.
- The bundled HTML chat uses the same retrieval and answer functions locally. The agent CLI shows the scope, per-year retrieval and composition steps in its trace.

- Added a 2006–2007 Land Cruiser AHC focus with four cited Toyota records, an AHC-first browser and CLI demo, and per-year comparisons.
