import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { landCruiserChat } from "../src/land-cruiser.mjs";

const { values, positionals } = parseArgs({
  options: { market: { type: "string", default: "us" } }, allowPositionals: true,
});
const question = positionals.join(" ").trim();
if (!question) throw new TypeError("Supply a question with a model year");
const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url), "utf8"));
process.stdout.write(JSON.stringify(landCruiserChat({ question, corpus, market: values.market }), null, 2) + "\n");
