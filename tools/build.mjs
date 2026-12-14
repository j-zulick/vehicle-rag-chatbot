import { mkdir, readFile, writeFile } from "node:fs/promises";
import { landCruiserChat } from "../src/land-cruiser.mjs";
import { isObject } from "../src/agent-harness/json.mjs";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const write = (path, content) => writeFile(new URL(`../${path}`, import.meta.url), content);
const corpus = JSON.parse(await read("fixtures/land-cruiser.json"));
const source = (await Promise.all(["src/feed.mjs", "src/answer-receipt.mjs", "src/vehicle-identity.mjs", "src/scoped-evidence.mjs", "src/land-cruiser.mjs", "src/research-decision.mjs"].map(read)))
  .join("\n").replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");
const example = "Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?";
const examples = [
  { question: example, market: "us", status: "supported" },
  { question: "Compare AHC options on 2007 and 2008 Land Cruisers", market: "us", status: "partial" },
  { question: "What are the AHC height modes?", market: "us", status: "clarification_needed" },
  { question: "How do I bleed the AHC on my 2007 Land Cruiser?", market: "us", status: "insufficient_evidence" },
  { question: "What series is the 2024 U.S. Land Cruiser?", market: "us", status: "supported" },
  { question: "Is a 2024 U.S. Land Cruiser with chassis UZJ100 a 250 series?", market: "us", status: "clarification_needed" },
];
for (const { question, market, status } of examples) {
  if (landCruiserChat({ question, market, corpus }).status !== status) throw new Error(question);
}
await mkdir(new URL("../chatbot", import.meta.url), { recursive: true });

const [template, css, app, rackUi, rackMatcher, rackFixture] = await Promise.all(
  ["tools/browser/template.html", "tools/browser/style.css", "tools/browser/app.js",
    "tools/browser/rack.js", "src/steering-rack.mjs", "fixtures/steering-rack.json"].map(read),
);
const payload = JSON.stringify({ corpus, examples, rackCatalog: JSON.parse(rackFixture) }).replaceAll("<", "\\u003c");
const rackScript = rackMatcher.replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");
const html = template
  .replace("<!-- CHAT_STYLE -->", () => `<style>\n${css}</style>`)
  .replace("<!-- CHAT_DATA -->", () => `<script type="application/json" id="data">${payload}</script>`)
  .replace("<!-- CHAT_SCRIPT -->", () => `<script>\n${source}\n${app}\n{\nconst catalog = rackCatalog;\n${isObject.toString()}\n${rackScript}\n${rackUi}\n}</script>`);
// Ship the report in the same offline file. Keep its form and styles isolated.
const report = await read("buyer/index.html");
const reportBody = report.slice(report.indexOf("<style>"), report.indexOf("<script type="))
  .replace("../chatbot/index.html#ahc-lookup", "#ahc-lookup")
  .replace("body{", ":host{display:block;");
const reportScript = (await Promise.all(["identity.mjs","core.mjs","ui.mjs"].map(file => read("buyer/" + file))))
  .join("\n").replace(/^import .*$/gm, "").replace(/^export /gm, "");
const reportBundle = `<div id="buyer" hidden></div>
<script>
(() => {
  const panel = document.getElementById("buyer");
  const catalogView = document.querySelector("main");
  const root = panel.attachShadow({mode:"open"});
  root.innerHTML = ${JSON.stringify(reportBody).replaceAll("<", "\\u003c")};
  function switchView(){
    const active = location.hash === "#buyer";
    catalogView.hidden = active;
    panel.hidden = !active;
    panel.style.display = active ? "block" : "none";
    if(active) window.scrollTo(0,0);
    else document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
  window.addEventListener("hashchange", switchView);
  switchView();
  ((document) => {
    ${reportScript}
  })(root);
})();
</script>`;
await write("chatbot/index.html", html.replace("</body>", () => reportBundle + "</body>"));
