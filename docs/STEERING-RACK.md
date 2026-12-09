# 2002 U.S. Land Cruiser steering gear

Open `chatbot/index.html#rack-lookup` directly to use the keyless browser intake. It accepts the vehicle market and model year, model code, manufacture month, requested component and offered number. A single reference still requires a vehicle-specific parts check. The source links and the expandable decision receipt come from the same matcher as the CLI. Choose **Try an August 2002 example** to see the overlapping rows; both dates are shown to month precision. The owner’s actual truck, invoices and part numbers are outside these examples.

Run `npm run demo:rack --silent` with Node 22.12+ or a current Node 24 LTS. This offline pilot uses reviewed source annotations. It needs no model, packages, network access or database. The five demo inputs are illustrative and do not describe the owner's truck. Run `npm run evaluate:rack --silent` for regression controls.

For a single lookup:

```sh
npm run demo:rack --silent -- --query '{"market":"US","modelYear":2002,"modelCode":"UZJ100L-GNAEKA","component":"power-steering-gear","buildMonth":"2002-08"}'
```

Optional `candidatePartNumber` checks a supplied number against the displayed rows. Use uppercase model codes as published, U.S. market `US`, and a four-digit production year and two-digit month. The pilot accepts only 2002 model-year and 2002 calendar-year builds for the two listed UZJ100L codes. An unknown vehicle scope or extra qualifier produces a hold. No VIN is needed for this demo.

The independent catalog gives month-level intervals for callout 44250. The August intervals overlap. September is also an endpoint with no exact day. A single interior-month match is a catalog reference; no output authorizes a purchase or establishes vehicle-specific fitment. The separate 44200-60100 dealer assembly listing does not establish equivalence with the 44250-60100 gear row. The source-reviewed fixture includes URLs, its review date and source roles. For a specific order, verify the full vehicle record, supersessions and exact item with a Toyota parts counter.

Receipts use the `steering-rack/v1` schema label. The `scope` object contains the recognized vehicle and component, a valid in-pilot build month when supplied, and a candidate number only when it is present in the reviewed catalog or adjacent assembly reference. For unknown vehicle scope or unexpected input fields, it is empty.
