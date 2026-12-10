import { isObject, readJson } from "./agent-harness/json.mjs";

// These are parts-counter questions. The catalog evaluator owns all facts, rows and decisions.
const questions = {
  unsupported_input: "Which reviewed vehicle and component fields can I supply without disclosing personal identifiers?",
  unverified_vehicle_or_component: "Can you confirm the market, model year, model code and diagram callout for this vehicle?",
  missing_build_month: "Where can I find the manufacture month on this vehicle’s build label?",
  invalid_build_month: "Can you confirm the manufacture date as a four-digit year and two-digit month?",
  outside_pilot_build_year: "Which vehicle-specific catalog covers the build date on my label?",
  no_reviewed_row: "Can you check a vehicle-specific catalog for this build month and identify the source row?",
  candidate_not_supported: "Can you check the offered number against the vehicle-specific gear row and any documented supersession?",
  overlapping_catalog_month: "Which vehicle-specific catalog record resolves the overlapping build month for this gear?",
  endpoint_day_unspecified: "Can you verify the change point for this endpoint month using the vehicle’s build record?",
  one_interior_month_match: "Can you verify this catalog reference and any supersession for my specific vehicle before purchase?"
};

const endpoint = "http://127.0.0.1:8080/v1/chat/completions";
const model = "qwen4-35b-a3b-q4-k-m";

export async function explainRack(receipt, fetchImpl = fetch) {
  const fallback = status => ({ source: "deterministic", status, text: receipt.next });
  const question = questions[receipt.reason];
  if (!question) return fallback("unknown_reason");
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(90000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model, stream: false, temperature: 0, max_tokens: 64,
        chat_template_kwargs: { enable_thinking: false },
        response_format: { type: "json_schema", json_schema: { name: "parts_counter_wording", strict: true,
          schema: { type: "object", additionalProperties: false, required: ["choice"],
            properties: { choice: { type: "string", enum: ["instruction", "question"] } } } } },
        messages: [
          { role: "system", content: 'Select an approved next step for a parts-counter conversation. Return only {"choice":"instruction"} or {"choice":"question"}.' },
          { role: "user", content: JSON.stringify({ reason: receipt.reason, instruction: receipt.next, question }) }
        ]
      })
    });
    if (!response.ok || !response.body) return fallback("endpoint_unavailable");
    const reply = await readJson(response.body, 16384);
    if (reply?.model !== model || reply.choices?.length !== 1) return fallback("unsupported_reply");
    const choice = reply.choices[0];
    if (choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string") return fallback("unsupported_reply");
    const parsed = JSON.parse(choice.message.content);
    if (!isObject(parsed) || Object.keys(parsed).length !== 1 ||
        !["instruction", "question"].includes(parsed.choice)) return fallback("unsupported_reply");
    return { source: "local_qwen", status: "selected_reviewed_wording",
      text: parsed.choice === "question" ? question : receipt.next };
  } catch (error) {
    return fallback(error instanceof SyntaxError ? "unsupported_reply" : "endpoint_unavailable");
  }
}
