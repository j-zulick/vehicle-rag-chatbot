import { parseArgs } from "node:util";
import { evaluateRack } from "../src/steering-rack.mjs";

const example = {
  market: "US", modelYear: 2002, modelCode: "UZJ100L-GNAEKA",
  component: "power-steering-gear"
};

try {
  const { values } = parseArgs({ options: { query: { type: "string" } } });
  const requests = values.query === undefined
    ? [undefined, "2002-07", "2002-08", "2002-09", "2002-11"].map(buildMonth => ({ ...example, buildMonth }))
    : [JSON.parse(values.query)];
  for (const request of requests) {
    const result = evaluateRack(request);
    console.log(JSON.stringify({ buildMonth: result.scope.buildMonth ?? null, ...result }));
  }
} catch (error) {
  console.error("Use --query followed by a JSON object containing the vehicle and build fields.");
  process.exitCode = 1;
}
