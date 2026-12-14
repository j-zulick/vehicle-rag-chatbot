# Toyota Land Cruiser RAG Chatbot

**Is a 2007 100 Series worth a trip?** [Try the buyer report](https://j-zulick.github.io/vehicle-rag-chatbot/#buyer) or choose **Buyer report** in the [offline demo](https://github.com/j-zulick/vehicle-rag-chatbot/releases/download/v1.6.0/vehicle-rag-chatbot-demo.html). Inspect why only five of thirteen fictional records qualify. Change the history to unknown to see the price withheld. Simulate a missing listing or a change in search ranking and print a checklist for an independent inspection.

Try **100LC**, **100 Series** and **UZJ100** in the vehicle field. The first needs confirmation, the second identifies a family and the third supplies a chassis code to verify. The US buyer exercise covers 1998–2007. Its fictional sales cover one 2007 Northeast example. The [comparison rules](buyer/core.mjs) illustrate a method and provide no live appraisal. Equipment questions use the separate cited catalog below.

**Does a steering gear listed for a 2002 U.S. Land Cruiser match its production month?** Open [the offline parts and equipment demo](chatbot/index.html) and select **Try an August 2002 example**. The two catalog intervals share that month. The result shows both rows and the missing vehicle-specific evidence. Five more one-click examples cover a single catalog row, an unpublished change day, a month with no reviewed row, a missing manufacture month and an offered number that does not match. [Steering gear cases and CLI](docs/STEERING-RACK.md)

**Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?**

![The keyless demo showing J100 vehicle scope and Toyota citations for model years 2005, 2006, and 2007](https://github.com/j-zulick/vehicle-rag-chatbot/releases/download/v0.4.0/land-cruiser-demo.png)

[Download the keyless HTML demo](https://github.com/j-zulick/vehicle-rag-chatbot/releases/latest/download/vehicle-rag-chatbot-demo.html) and open it in a browser. The page runs from the downloaded file with no account, API key, or server.

| U.S. model year | Factory AHC | Toyota evidence |
| --- | --- | --- |
| 2005 | No factory offering | [Options, PDF p. 2](https://www.auto-brochures.com/makes/Toyota/Land%20Cruiser/Toyota_US%20LandCruiser_2005.pdf#page=2) and [suspension specifications, PDF p. 3](https://www.auto-brochures.com/makes/Toyota/Land%20Cruiser/Toyota_US%20LandCruiser_2005.pdf#page=3) |
| 2006 | Introduced as an option | [Option combinations, p. 5](https://cdn.dealereprocess.org/cdn/brochures/toyota/2006-landcruiser.pdf#page=5) and [Toyota’s May 20, 2005 announcement for model year 2006](https://www.autointell.com/News-2005/May-2005/May-2005-4/May-25-05-p10.htm) |
| 2007 | Offered again as an option | [Options, p. 6](https://cdn.dealereprocess.org/cdn/brochures/toyota/2007-landcruiser.pdf#page=6) |

The 2005 answer rests on a reviewed option list, matching suspension specifications, and the introduction in Toyota’s 2006 announcement. The demo gives a missing source a separate outcome. Contradictory reviewed passages go on hold. Option availability does not establish the equipment on a specific vehicle.

[Evidence map: one supported year, one held year](docs/EVIDENCE-MAP.md) traces the cited year from vehicle identity to the brochure page, and states what would reopen the held year.

## How the data model was built

```mermaid
flowchart LR
  Vehicle["Resolved vehicle scope"] --> Evidence["Scoped evidence"]
  Source["Toyota document"] --> Passage["Page and reviewed passage"]
  Passage --> Evidence
  Evidence --> Answer["Answer with citation"]
```

The Automotive Supabase schema separates identity from the text corpus. The relationships below were checked through its Postgres constraints.

| Observed table | Relationship |
| --- | --- |
| `vehicle_model` | `make_id` references `vehicle_make.id`. Models also carry a family. |
| `vehicle_chassis` | `model_id` and `series_id` reference `vehicle_model.id` and `vehicle_series.id`. UZJ100 links to the full-size model and J100. |
| `model_alias` | Optional foreign keys connect a name or identifier to make, model, series, and chassis. |
| `market_model_naming` | Each rule has a market and model-year range. It references a model and can provide a series hint. |
| `scraped_content` | Optional foreign keys connect each embedded content row to resolved make, model, series, and chassis. |

The public fixture mirrors a reviewed subset of this taxonomy. It resolves identity first, then matches an equipment passage on make, model, market, year, and series. Each passage identifies a Toyota document and a page or section, stores a short reviewed summary, and records an equipment outcome. Publication year lives on the source. Applicable model year lives on the source and the vehicle scope. The evidence document–passage links in the diagram are implemented in the local fixture and catalog. Hosted tables for this evidence model are a later track.

The live resolver returned the full-size family for 2007 U.S. Land Cruiser with series and chassis unset. The demo adds J100 via its reviewed 100-series model-year rule and leaves the chassis unset. The live resolver returns J250 for 2024 and J100 for the explicit chassis UZJ100. An explicit chassis can override the year in the live resolver, so the demo checks those signals together and holds 2024/U.S./UZJ100 before selecting citations.

The reviewed identity fixture and Toyota evidence example run independently of the forum index. Corpus-wide filter coverage requires a dated count of records with populated identity fields.

## Scoped retrieval and measured coverage

The optional server adapter checks the Supabase vehicle resolver first, then filters a reviewed passage sample by canonical make, model, series, market, model year and topic. It rechecks returned scope before keyword ranking. Toyota factory evidence can support an equipment answer. Reviewed forum experience appears separately and retains its source kind in the receipt.

| Seven labeled fixture queries | Exact filters | Exact filters and keyword ranking |
| --- | ---: | ---: |
| Resolver coverage | 4/7 | 4/7 |
| Correct-passage recall | 4/4 | 4/4 |
| Wrong-scope exclusions across queries | 20 | 20 |
| Correct holds | 4/4 | 4/4 |
| Wrong-year / wrong-market picks | 0 / 0 | 0 / 0 |

The normalization dry run accepted 2 of 6 reviewed fixture inputs, deduplicated 1, and held 3 as unresolved. Vector ranking was outside this run. A citation recheck distinguishes a changed source revision, a missing passage, and unavailable verification. The fixture confirms each hold. Three labeled synthetic cases cover fewer eligible passages than requested, zero eligible passages (held, recall not applicable) and conflicting eligible factory evidence (held). [Pilot setup, metrics and replay](docs/SCOPED-RETRIEVAL.md)

The live read-only Supabase check inspected the seven rows with canonical model and series populated. None of those rows supplied both `market` and `year` metadata keys. The table sample and live resolver checks are separate from the offline retrieval metrics. The new reviewed-passage table and hosted adapter acceptance are pending an approved deployment target.

## Run locally

Use Node.js 22 or newer. No package install is required.

```sh
npm run build
npm run demo --silent
npm run serve
npm run mcp --silent
```

The local chat is at `http://127.0.0.1:8789/`. Open `chatbot/index.html` directly for the downloadable experience. `npm run mcp --silent` starts the stdio MCP server with no API key, network listener or environment variable; an MCP client launches the same server as `node /absolute/path/to/tools/agent.mjs --mcp`. The stdio MCP server exposes `answer_land_cruiser` for equipment questions and `lookup_steering_rack` for structured parts lookups. Equipment questions accept an optional market. The CLI accepts a question and `--market us`. The optional SerpVet lookup requires a PageVet clearance and an exact quote recheck before it can add a citation. If guard evidence is missing, unverified, or blocked, the lookup leaves the fact unresolved and shows the reason in its research receipt. The included replay uses synthetic evidence. [Release history](CHANGELOG.md)

The versioned answer receipt is available in the browser’s **Answer receipt** panel, the CLI’s `receipt` field, and the MCP run’s `result.receipt`. Every cited passage carries its vehicle scope, source identity, locator where available, decision, and outcome. [Self-hosting and upgrades](docs/OPERATIONS.md) · [Receipt schema](schemas/answer-receipt-v1.schema.json)

### Compare sources by model year

Ask about 2005–2007 factory AHC, then choose a year under **Show cited evidence for**. The view narrows the citation cards. Open each Toyota source from its card or reset to all years. The answer receipt and evidence holds remain visible.

### Try Crossvet with the bundled evidence

For a local model-assisted demo, start Crossvet at its default loopback address with `crossvet start`. On the same machine run `VEHICLE_CROSSVET_MODEL=provider:model npm run serve`, replacing `provider:model` with a named model you have configured and permitted. If your Crossvet service uses a token, supply `CROSSVET_TOKEN` to the local server through your usual secret store.

After asking a covered question, choose **Ask Crossvet which source to open first**. The server sends only reviewed Toyota summaries from the bundled public example. Crossvet can select an already-cited passage and report its model and cost. A missing or invalid choice leaves the answer, citations, and receipt intact. The optional action is disabled when private catalog or server retrieval is configured. The downloadable HTML remains keyless. Configure spending limits in Crossvet before making an optional model call. [Crossvet](https://github.com/j-zulick/crossvet-next)

### Store and replay reviewed evidence

Extract a bundled passage to inspect the catalog format, then save it to a private directory. The `save` command is for operator-reviewed evidence. It validates record shape and scope fields. Source accuracy remains part of the review.

```sh
node -e 'console.log(JSON.stringify(require("./fixtures/land-cruiser.json").passages[0]))' > /tmp/land-cruiser-reviewed.json
node tools/catalog.mjs save ./catalog-data /tmp/land-cruiser-reviewed.json
node tools/catalog.mjs list ./catalog-data
VEHICLE_CATALOG_DIR=./catalog-data npm run demo --silent
```

Set `VEHICLE_CATALOG_DIR` for the local server, CLI, or MCP process to read the catalog at runtime. Each save writes a checksummed record. A duplicate is idempotent. A stale or conflicting passage is held and remains visible in the evidence decisions. The standalone HTML reads its bundled data without access to the server-side catalog.

### Verify

```sh
npm run build
npm test
node --test tools/check-research-server.mjs
bash tools/check-browser.sh
```

The browser check uses Chrome or Chromium. Set `CHROME` to its executable path if needed. Release downloads include the source archive, standalone demo, verification receipt, captured demo screenshot, and `SHA256SUMS`.
