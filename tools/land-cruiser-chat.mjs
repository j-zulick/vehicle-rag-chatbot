import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { answerWithRetrieval, supabaseFromEnvironment } from "../src/answer-retrieval.mjs";

const { values, positionals } = parseArgs({
  options: { market: { type: "string", default: "us" }, catalog: { type: "string" } }, allowPositionals: true,
});
const question = positionals.join(" ").trim();
if (!question) throw new TypeError("Supply a question with a model year");
const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url), "utf8"));
const route = await answerWithRetrieval({ question, corpus, market: values.market }, {
  catalogDir: values.catalog ?? process.env.VEHICLE_CATALOG_DIR, retrieval: supabaseFromEnvironment(),
});
process.stdout.write(JSON.stringify(route.answer, null, 2) + "\n");
