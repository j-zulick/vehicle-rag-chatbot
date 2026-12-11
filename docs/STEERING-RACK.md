# 2002 U.S. Land Cruiser steering gear

Open `chatbot/index.html#rack-lookup` directly to use the keyless browser intake. It accepts the vehicle market and model year, model code, manufacture month, requested component and offered number. A single reference still requires a vehicle-specific parts check. The source links and the expandable decision receipt come from the same matcher as the CLI. Choose **Try an August 2002 example** to see the overlapping rows; both dates are shown to month precision. Five more buttons show five other outcomes: one catalog row (July 2002), an unpublished change day (September 2002), no reviewed row (November 2002), a missing manufacture month, and an offered assembly number that is not the gear row. The owner’s actual truck, invoices and part numbers are outside these examples.

Run `npm run demo:rack --silent` with Node 22.12+ or a current Node 24 LTS. This offline pilot uses reviewed source annotations. It needs no model, packages, network access or database. The five demo inputs are illustrative and do not describe the owner's truck. Run `npm run evaluate:rack --silent` for regression controls.

For a single lookup:

```sh
npm run demo:rack --silent -- --query '{"market":"US","modelYear":2002,"modelCode":"UZJ100L-GNAEKA","component":"power-steering-gear","buildMonth":"2002-08"}'
```

Optional `candidatePartNumber` checks a supplied number against the displayed rows. Use uppercase model codes as published, U.S. market `US`, and a four-digit production year and two-digit month. The pilot accepts only 2002 model-year and 2002 calendar-year builds for the two listed UZJ100L codes. An unknown vehicle scope or extra qualifier produces a hold. No VIN is needed for this demo.

The independent catalog gives month-level intervals for callout 44250. The August intervals overlap. The end month of the 44250-60050 row (08/2002) decides the result; its start month differs by source (ToyotaPartsDeal 01/1998, the Lakeland dealer page 1998-02) and no decision depends on it. September is also an endpoint with no exact day. A single interior-month match is a catalog reference; no output authorizes a purchase or establishes vehicle-specific fitment. The separate 44200-60100 dealer assembly listing does not establish equivalence with the 44250-60100 gear row. The source-reviewed fixture includes URLs, its review date and source roles. For a specific order, verify the full vehicle record, supersessions and exact item with a Toyota parts counter.

Receipts use the `steering-rack/v1` schema label. The `scope` object contains the recognized vehicle and component, a valid in-pilot build month when supplied, and a candidate number only when it is present in the reviewed catalog or adjacent assembly reference. For unknown vehicle scope or unexpected input fields, it is empty.

## Save and replay a decision

Run from the checkout. Choose a new filename inside a directory you control. The shell example uses the synthetic August case.

```sh
mkdir -p output
rack_query='{"market":"US","modelYear":2002,"modelCode":"UZJ100L-GNAEKA","component":"power-steering-gear","buildMonth":"2002-08"}'
node tools/steering-rack.mjs --query "$rack_query" --save output/rack-august.json
node tools/steering-rack.mjs --replay output/rack-august.json
```

Both commands print the same catalog decision. Existing files are preserved. The file stores the redacted receipt, a digest covering its contents and a second digest of the bundled catalog, including its sources. Replay verifies both and repeats the lookup. Redacted inputs replay using representatives of the same decision class. An unknown offered number, for example, remains an unsupported candidate and its original value is discarded. An integrity error calls for the original receipt or a fresh lookup. A changed catalog requires a new receipt from the new revision. Digests detect stale and inconsistent records. A signed issuer, chain of custody and preserved copies of the original webpages would be needed for stronger provenance.

## Use the tool from Hermes or another MCP client

Configure a local stdio server with the absolute path from `command -v node` as its command and the absolute checkout path to `tools/agent.mjs` followed by `--mcp` as its two arguments. The server uses no API key or network listener. Discover its tools and call `lookup_steering_rack` with the input below. The existing `answer_land_cruiser` tool continues serving the equipment evidence workflow.

```json
{"input":{"market":"US","modelYear":2002,"modelCode":"UZJ100L-GNAEKA","component":"power-steering-gear","buildMonth":"2002-08"}}
```

Acceptance requires `decision=hold`, `reason=overlapping_catalog_month`, two gear rows with sources and `purchaseApproved=false`. Omitting the manufacture month produces `missing_build_month`. Keep VINs, frame numbers and invoices out of chat, shell history and MCP arguments.

## Select parts-counter wording with local Qwen

With the configured MoEShift service already running, request optional wording for one lookup or a saved receipt.

```sh
node tools/steering-rack.mjs --replay output/rack-august.json --explain
```

The CLI sends the decision reason and two approved wordings to `http://127.0.0.1:8080/v1/chat/completions` using `qwen4-35b-a3b-q4-k-m`. It requests constrained JSON with thinking disabled, accepts no redirects and times out after 90 seconds. The only model contribution is its choice of a parts-counter question or an instruction. A completed selection reports `explanation.source=local_qwen`. An unavailable endpoint, different model identity or unsupported reply returns the catalog next step with `source=deterministic`. Either path preserves the receipt. Normal lookups stay offline. The offline tests use simulated model responses. A live run on a Mac on December 9, 2026 returned `source=local_qwen` with the service running, `source=deterministic` after it was stopped, and `local_qwen` again after a restart, each with the same decision. How long a selection takes, and any time saved at the parts counter, is not measured.
