const maxResponseBytes = 256 * 1024;

export class ResearchUnavailable extends Error {
  constructor(status = "provider_unavailable") {
    super(status);
    this.status = status;
  }
}

export function createSerpVetAdapter({ endpoint, token, fetchImpl = fetch }) {
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== "https:" || url.pathname !== "/v1/call" || url.username || url.password ||
      url.search || url.hash || !/^[\w.-]{32,4096}$/.test(token ?? "")) return null;

  async function call(tool, args, signal) {
    // The service credential stays in this closure. Errors and bodies are never logged.
    const response = await fetchImpl(url, {
      method: "POST", redirect: "error", signal,
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ tool, arguments: args }),
    });
    if (response.status === 401 || response.status === 403) throw new ResearchUnavailable("authentication_failed");
    if (!response.ok || !response.body) throw new ResearchUnavailable();
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > maxResponseBytes) throw new ResearchUnavailable();
      chunks.push(chunk);
    }
    const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!result || typeof result !== "object" || Array.isArray(result) ||
        JSON.stringify(result).includes(token)) throw new ResearchUnavailable();
    if (result.error && !["source_not_found", "not_found"].includes(result.status)) throw new ResearchUnavailable();
    return result;
  }

  return {
    research: (question, signal) => call("research", { question, depth: 1, wait_seconds: 60 }, signal),
    report: (jobId, signal) => call("research_report", { job_id: jobId }, signal),
    verify: (citation, signal) => call("verify", { ...citation, check_live: true }, signal),
  };
}
