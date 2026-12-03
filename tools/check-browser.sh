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
  verify([2005, 2006, 2007].every(year => result.textContent.includes(year + " Land Cruiser")));
  verify(result.querySelectorAll(".vehicle").length === 3 && result.textContent.includes("J100"));
  verify(result.querySelector('a[href$="#page=2"]') && result.querySelector('a[href$="#page=5"]') && result.querySelector('a[href$="#page=6"]'));
  verify(result.textContent.includes("May 20, 2005"));
  verify(result.querySelector("details").textContent.includes("land-cruiser-answer-receipt/1"));
  const receiptBeforeFilter = result.querySelector("pre").textContent;
  const modelYear = result.querySelector(".evidence-filter select");
  modelYear.value = "2007";
  modelYear.dispatchEvent(new Event("change"));
  verify(result.querySelectorAll("article:not([hidden])").length === 1);
  verify(result.querySelector("article:not([hidden]) a[href$='#page=6']"));
  verify(result.querySelector("pre").textContent === receiptBeforeFilter);
  modelYear.value = "";
  modelYear.dispatchEvent(new Event("change"));
  verify(result.querySelectorAll("article:not([hidden])").length === 3);
  verify(!document.body.dataset.crossvet);
  const buttons = document.querySelectorAll("#examples button");
  buttons[1].click();
  verify(result.dataset.status === "partial");
  verify(!document.body.dataset.research && !result.querySelector("button"));
  verify(result.textContent.includes("2008 AHC availability"));
  buttons[2].click();
  verify(result.dataset.status === "clarification_needed");
  buttons[3].click();
  verify(result.dataset.status === "insufficient_evidence" && !result.querySelector("a"));
  buttons[4].click();
  verify(result.dataset.status === "supported" && result.textContent.includes("J250"));
  buttons[5].click();
  verify(result.dataset.status === "clarification_needed" && !result.querySelector("a"));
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
if [[ -n "${SCREENSHOT_PATH:-}" ]]; then
  demo=$(node -e 'console.log(require("node:url").pathToFileURL(require("node:path").resolve("chatbot/index.html")).href)')
  screenshot_flags=(--headless --disable-background-networking --disable-extensions --no-first-run --window-size=1350,1250)
  if [[ "${CI:-}" == true ]]; then screenshot_flags+=(--no-sandbox --disable-dev-shm-usage); fi
  "$CHROME" "${screenshot_flags[@]}" --user-data-dir="$scratch/profile" --screenshot="$SCREENSHOT_PATH" "$demo"
  test -s "$SCREENSHOT_PATH"
fi
echo 'Chatbot browser smoke passed'
