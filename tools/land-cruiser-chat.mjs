import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { withReviewedCatalog } from "../src/catalog.mjs";
import { landCruiserChat } from "../src/land-cruiser.mjs";

const { values, positionals } = parseArgs({
  options: { market: { type: "string", default: "us" }, catalog: { type: "string" } }, allowPositionals: true,
});
const question = positionals.join(" ").trim();
if (!question) throw new TypeError("Supply a question with a model year");
const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url), "utf8"));
process.stdout.write(JSON.stringify(landCruiserChat({ question, corpus: await withReviewedCatalog(corpus, values.catalog ?? process.env.VEHICLE_CATALOG_DIR), market: values.market }), null, 2) + "\n");
