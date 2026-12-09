import { evaluateRack } from "./steering-rack.mjs";

export const steeringRackTool = {
  description: {
    name: "lookup_steering_rack",
    description: "Look up reviewed U.S. model-year 2002 Land Cruiser power steering gear catalog rows. Missing information returns a hold. Supply the build month when available. Exclude VIN, frame number and owner details.",
    inputSchema: {
      type: "object", required: ["input"], additionalProperties: false,
      properties: {
        input: {
          type: "object", additionalProperties: false,
          properties: {
            market: { type: "string" }, modelYear: { type: "integer" },
            modelCode: { type: "string" }, component: { type: "string" },
            buildMonth: { type: "string", description: "Manufacture month in YYYY-MM format" },
            candidatePartNumber: { type: "string", description: "Optional offered gear number" }
          }
        }
      }
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
  },
  run: evaluateRack
};
