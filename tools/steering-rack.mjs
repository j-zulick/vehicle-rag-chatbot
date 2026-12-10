import { parseArgs } from "node:util";
import { evaluateRack } from "../src/steering-rack.mjs";
import { createRackRecord, readRackRecord, saveRackRecord } from "../src/steering-rack-record.mjs";
import { explainRack } from "../src/steering-rack-explanation.mjs";

const example = {
  market: "US", modelYear: 2002, modelCode: "UZJ100L-GNAEKA",
  component: "power-steering-gear"
};

try {
  const { values } = parseArgs({ options: {
    query: { type: "string" }, save: { type: "string" }, replay: { type: "string" }, explain: { type: "boolean" }
  } });
  if (values.replay !== undefined && (values.query !== undefined || values.save !== undefined)) {
    throw new Error("Use --replay separately from --query and --save");
  }
  if (values.save !== undefined && values.query === undefined) throw new Error("--save requires --query");
  if (values.explain && values.query === undefined && values.replay === undefined) {
    throw new Error("--explain requires one --query or --replay");
  }
  let results;
  if (values.replay !== undefined) {
    results = [await readRackRecord(values.replay)];
  } else if (values.query !== undefined) {
    let input;
    try { input = JSON.parse(values.query); } catch { throw new Error("--query requires valid JSON"); }
    const record = createRackRecord(input);
    if (values.save !== undefined) await saveRackRecord(values.save, record);
    results = [record.receipt];
  } else {
    results = [undefined, "2002-07", "2002-08", "2002-09", "2002-11"]
      .map(buildMonth => evaluateRack({ ...example, buildMonth }));
  }
  for (const result of results) {
    const explanation = values.explain ? { explanation: await explainRack(result) } : {};
    console.log(JSON.stringify({ buildMonth: result.scope.buildMonth ?? null, ...result, ...explanation }));
  }
} catch (error) {
  console.error(error.code === "EEXIST" ? "Receipt destination already exists. Choose a new file." : error.message);
  process.exitCode = 1;
}
