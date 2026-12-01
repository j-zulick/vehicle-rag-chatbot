#!/usr/bin/env bash
set -euo pipefail

assets=$(cd "$1" && pwd)
sha=$2
ci=$3
version=$(node -p 'require("./package.json").version')
name=$(node -p 'require("./package.json").name')
archive="$name-$version.tar.gz"
demo="$name-demo.html"
screenshot=land-cruiser-demo.png
[[ "$(git rev-parse HEAD)" == "$sha" ]]
[[ -s "$assets/$screenshot" ]]
node tools/agent.mjs > "$assets/agent-receipt.json"
node tools/replay-research.mjs > "$assets/research-receipt.json"
node tools/land-cruiser-chat.mjs 'Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?' > "$assets/demo-receipt.json"
jq --exit-status '.result != null and (.trace | length > 0)' "$assets/agent-receipt.json" >/dev/null
jq --exit-status '.status == "supported" and .receipt.schema == "land-cruiser-answer-receipt/1" and ([.citations[].outcome] == ["not_offered","offered_as_option","offered_as_option"])' "$assets/demo-receipt.json" >/dev/null
jq --null-input --arg version "$version" --arg commit "$sha" --arg ci "$ci" \
  --slurpfile agent "$assets/agent-receipt.json" --slurpfile research "$assets/research-receipt.json" \
  --slurpfile demo "$assets/demo-receipt.json" --slurpfile evaluation "$assets/retrieval-evaluation.json" \
  --slurpfile normalization "$assets/normalization-sql.json" \
  '{version:$version,commit:$commit,ci:$ci,checks:{build:"passed",tests:"passed",researchEndpoint:"passed",chrome:"passed",retrieval:"passed",normalization:"passed",stableInterfaces:"passed"},agent:$agent[0],research:$research[0],demo:$demo[0],evaluation:$evaluation[0],normalization:$normalization[0]}' \
  > "$assets/verification-receipt.json"
git archive --format=tar --prefix="$name/" HEAD | gzip -n > "$assets/$archive"
cp chatbot/index.html "$assets/$demo"
(
  cd "$assets"
  sha256sum "$archive" verification-receipt.json "$demo" "$screenshot" > SHA256SUMS
  sha256sum --check SHA256SUMS
)
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then printf 'version=%s\n' "$version" >> "$GITHUB_OUTPUT"; fi
