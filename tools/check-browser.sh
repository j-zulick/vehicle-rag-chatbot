#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${CHROME:-}" ]]; then CHROME=$(command -v google-chrome || command -v chromium || true); fi
[[ -n "$CHROME" ]] || { echo 'Set CHROME to Chrome or Chromium.' >&2; exit 1; }
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
node --input-type=module - "$scratch/check.html" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync("chatbot/index.html", "utf8");
const test = `<script>
  function verify(condition) { if (!condition) throw new Error("chatbot smoke failed"); }
  verify(result.dataset.status === "supported");
  verify(result.querySelectorAll("a").length === 4);
  verify(result.textContent.includes("2006 Land Cruiser") && result.textContent.includes("2007 Land Cruiser"));
  const buttons = document.querySelectorAll("#examples button");
  buttons[1].click();
  verify(result.dataset.status === "partial");
  verify(!document.body.dataset.research && !result.querySelector("button"));
  verify(result.textContent.includes("2008 AHC availability"));
  buttons[2].click();
  verify(result.dataset.status === "clarification_needed");
  buttons[3].click();
  verify(result.dataset.status === "insufficient_evidence" && !result.querySelector("a"));
  question.value = examples[0].question;
  market.value = "ca";
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  verify(result.dataset.status === "out_of_scope");
  document.body.dataset.smoke = "passed";
</script>`;
writeFileSync(process.argv[2], html.replace("</body>", () => test + "</body>"));
JS
flags=(--headless --disable-background-networking --disable-extensions --no-first-run --dump-dom)
if [[ "${CI:-}" == true ]]; then flags+=(--no-sandbox --disable-dev-shm-usage); fi
"$CHROME" "${flags[@]}" --user-data-dir="$scratch/profile" "file://$scratch/check.html" > "$scratch/dom.html"
node -e 'const html = require("node:fs").readFileSync(process.argv[1], "utf8"); if (!html.includes("<body data-smoke=\"passed\">")) process.exit(1);' "$scratch/dom.html"
echo 'Chatbot browser smoke passed'
