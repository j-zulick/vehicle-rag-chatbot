import { mkdir, readFile, writeFile } from "node:fs/promises";
import { landCruiserChat } from "../src/land-cruiser.mjs";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const write = (path, content) => writeFile(new URL(`../${path}`, import.meta.url), content);
const corpus = JSON.parse(await read("fixtures/land-cruiser.json"));
const source = (await Promise.all(["src/feed.mjs", "src/land-cruiser.mjs", "src/research-decision.mjs"].map(read)))
  .join("\n").replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");
const example = "Compare AHC on 2006 and 2007 Land Cruisers";
const examples = [
  { question: example, market: "us", status: "supported" },
  { question: "Compare AHC options on 2007 and 2008 Land Cruisers", market: "us", status: "partial" },
  { question: "What are the AHC height modes?", market: "us", status: "clarification_needed" },
  { question: "How do I bleed the AHC on my 2007 Land Cruiser?", market: "us", status: "insufficient_evidence" },
];
for (const { question, market, status } of examples) {
  if (landCruiserChat({ question, market, corpus }).status !== status) throw new Error(question);
}
await mkdir(new URL("../chatbot", import.meta.url), { recursive: true });

const [template, css, app] = await Promise.all(
  ["tools/browser/template.html", "tools/browser/style.css", "tools/browser/app.js"].map(read),
);
const payload = JSON.stringify({ corpus, examples }).replaceAll("<", "\\u003c");
const html = template
  .replace("<!-- CHAT_STYLE -->", () => `<style>\n${css}</style>`)
  .replace("<!-- CHAT_DATA -->", () => `<script type="application/json" id="data">${payload}</script>`)
  .replace("<!-- CHAT_SCRIPT -->", () => `<script>\n${source}\n${app}</script>`);
await write("chatbot/index.html", html);
