import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { link, open, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import catalog from "../fixtures/steering-rack.json" with { type: "json" };
import { digest, isObject, readJson } from "./agent-harness/json.mjs";
import { evaluateRack } from "./steering-rack.mjs";

const schema = "steering-rack-record/v1";
const catalogSha256 = digest(catalog);

export function createRackRecord(request) {
  const payload = { schema, catalogSha256, receipt: evaluateRack(request) };
  return { ...payload, recordSha256: digest(payload) };
}

// A fixed representative reproduces each withheld input class without keeping private values.
function replayInput({ scope, reason }) {
  switch (reason) {
    case "unsupported_input": return null;
    case "invalid_build_month": return { ...scope, buildMonth: "invalid" };
    case "outside_pilot_build_year": return { ...scope, buildMonth: "2001-01" };
    case "candidate_not_supported": return { candidatePartNumber: "unknown", ...scope };
    default: return scope;
  }
}

export function verifyRackRecord(record) {
  if (!isObject(record) || record.schema !== schema || !isObject(record.receipt) ||
      !isObject(record.receipt.scope)) throw new Error("Unsupported rack record format");
  const { recordSha256, ...payload } = record;
  if (record.catalogSha256 !== catalogSha256) throw new Error("Catalog revision differs from this record");
  if (recordSha256 !== digest(payload)) throw new Error("Rack record integrity check failed");
  const expected = createRackRecord(replayInput(record.receipt));
  if (expected.recordSha256 !== recordSha256) throw new Error("Rack record differs from current catalog replay");
  return expected.receipt;
}

export async function saveRackRecord(path, record) {
  verifyRackRecord(record);
  const temp = join(dirname(path), ".rack-" + randomUUID() + ".tmp");
  const file = await open(temp, "wx", 0o600);
  try {
    try {
      await file.writeFile(JSON.stringify(record, null, 2) + "\n");
      await file.sync();
    } finally {
      await file.close();
    }
    await link(temp, path);
  } finally {
    await unlink(temp);
  }
}

export async function readRackRecord(path) {
  let value;
  try { value = await readJson(createReadStream(path)); }
  catch (error) {
    if (error instanceof SyntaxError) throw new Error("Rack record contains invalid JSON");
    throw error;
  }
  return verifyRackRecord(value);
}
