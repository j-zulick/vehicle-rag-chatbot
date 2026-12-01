import { validatePassage } from "./catalog.mjs";
import { webUrl } from "./feed.mjs";
import { retrieveScopedPassages } from "./scoped-retrieval.mjs";

const limit = 50;

export function createSupabaseRetrieval({ url, apiKey, readToken, fetchImpl = fetch }) {
  if (!url && !apiKey && !readToken) return null;
  if (!url || !apiKey || !readToken) throw new TypeError("Set the Supabase URL, API key and approved read-only bearer together");
  const origin = new URL(url);
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== "/") {
    throw new TypeError("Expected the HTTPS origin of the Supabase Data API");
  }
  const headers = { apikey: apiKey, authorization: "Bearer " + readToken, "content-type": "application/json" };
  async function request(endpoint, params, options) {
    const target = new URL("/rest/v1/" + endpoint, origin);
    target.search = new URLSearchParams(params);
    const response = await fetchImpl(target, { ...options, headers, redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("Data API request failed");
    return response.json();
  }

  return {
    async retrieve({ vehicle, topic, query }) {
      if (vehicle?.status !== "resolved" || !vehicle.year) return { outcome: "vehicle_hold", accepted: [], excluded: [] };
      try {
        const result = await request("rpc/rpc_resolve_vehicle", {}, {
          method: "POST", body: JSON.stringify({
            p_make: vehicle.make, p_model: vehicle.chassisId ?? "Land Cruiser",
            p_market: vehicle.market.toUpperCase(), p_year: vehicle.year,
          }),
        });
        if (result?.make_canonical !== vehicle.makeId || result.model_canonical !== vehicle.modelId ||
            (result.series_code && result.series_code !== vehicle.seriesId) ||
            (result.chassis_code ?? undefined) !== vehicle.chassisId) {
          return { outcome: "resolver_disagreement", accepted: [], excluded: [] };
        }
        const filters = {
          select: "passage", order: "passage_id.asc", limit: String(limit + 1),
          make_id: "eq." + vehicle.makeId, model_id: "eq." + vehicle.modelId, series_id: "eq." + vehicle.seriesId,
          market: "eq." + vehicle.market, model_year: "eq." + vehicle.year, topic: "eq." + topic,
          ...(vehicle.chassisId ? { or: "(chassis_id.is.null,chassis_id.eq." + vehicle.chassisId + ")" } : { chassis_id: "is.null" }),
        };
        const response = await request("vehicle_rag_reviewed_passages", filters);
        if (!Array.isArray(response)) throw new Error("Invalid Data API result");
        if (response.length > limit) return { outcome: "sample_limit_exceeded", accepted: [], excluded: [] };
        const rows = response.map(({ passage }) => {
          if (passage.source.kind === "toyota_factory") validatePassage(passage);
          webUrl(passage.source.url);
          return passage;
        });
        const retrieval = retrieveScopedPassages({ rows, vehicle, topic, query });
        return { ...retrieval, resolverReason: result.reason, backend: "supabase" };
      } catch {
        return { outcome: "backend_unavailable", accepted: [], excluded: [] };
      }
    },
  };
}
