# Run and recover the local chatbot

## Clean setup and verification

Use Node.js 22 or newer and a recent Chrome or Chromium. Check out the desired published tag from `https://github.com/j-zulick/vehicle-rag-chatbot.git`, or extract its source archive after running `sha256sum --check SHA256SUMS` from the download directory. On macOS, use `shasum -a 256 -c SHA256SUMS`.

From the source directory, run:

```sh
npm run build
npm test
npm run demo --silent
node --test tools/check-research-server.mjs
bash tools/check-browser.sh
npm run evaluate --silent
```

Expect a three-year response, matching answer receipts via CLI and MCP, successful loopback and Chrome checks, and the labeled retrieval results. The standalone `chatbot/index.html` opens directly. Run `npm run serve` to access the server at `http://127.0.0.1:8789/`. If the port is in use, set `PORT` to a free port and use that loopback URL.

## Configuration and storage

| Variable | Purpose |
| --- | --- |
| `PORT` | Loopback HTTP port. Defaults to 8789. |
| `VEHICLE_CATALOG_DIR` | Absolute path to the operator-reviewed catalog directory. Set it for the server and MCP processes to share the catalog. CLI can also take `--catalog`. |
| `VEHICLE_SUPABASE_URL`, `VEHICLE_SUPABASE_API_KEY`, `VEHICLE_SUPABASE_READ_TOKEN` | Optional approved read-only retrieval profile. See [Scoped retrieval](SCOPED-RETRIEVAL.md). |
| `SERPVET_CALL_URL`, `SERPVET_PROJECT_TOKEN` | Optional research binding for opt-in evidence gaps in served mode. The lookup uses `research` and `verify`. If the compact response omits PageVet summaries, it also needs read-only `research_report` access for the same job. A missing summary or denied report access leaves the gap unresolved. The built-in replay uses fixtures. |

The server listens on loopback. To operate it from another trusted machine, use an authenticated SSH forward to the machine running the process and open the forwarded loopback port. The same-origin API expects the actual loopback host and port. Hosting and protected remote acceptance require a separately approved target.

An MCP client starts `node /absolute/path/to/tools/agent.mjs --mcp` and calls `answer_land_cruiser` with `{"input":{"question":"Was factory height control offered on the U.S. Toyota Land Cruiser in 2005, 2006, and 2007?","market":"us"}}`. The existing run envelope and tool name stay compatible. Extract the answer receipt from `result.receipt` in the returned run. The served `POST /api/answer` route returns the same answer payload under `answer`.

## Upgrade, backup, and recovery

1. Record the current release tag and catalog directory. Pause operator saves and copy the whole catalog directory to a new private backup directory. Each visible JSON file is checksummed. Run `node tools/catalog.mjs list /path/to/backup` to validate every record. A digest mismatch requires using a verified backup before restarting.
2. Extract or check out the new release into a fresh directory and run the local verification commands. Leave the previous installation and backup available.
3. Start the new server using the existing verified catalog path. Run the same question through the browser and CLI. For a configured catalog, also ask a question that matches an existing reviewed passage and compare its passage ID and outcome with the prior receipt.
4. If the upgrade fails, stop the new process and restart the prior source with its verified catalog path. If the catalog itself needs recovery, copy the verified backup into a fresh directory, run the catalog list command there, then start the prior server with `VEHICLE_CATALOG_DIR` pointing at that copy. Repeat the question and compare the receipt before resuming writes.

The test suite replays backup restoration through the CLI and both existing MCP modes. The loopback check saves a reviewed passage, restarts the server, and compares its answer with the CLI. [Answer receipt schema](../schemas/answer-receipt-v1.schema.json)
