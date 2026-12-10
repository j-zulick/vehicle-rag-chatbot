const { corpus, examples, rackCatalog } = JSON.parse(document.querySelector("#data").textContent);
const result = document.querySelector("#result");
const form = document.querySelector("#form");
const question = document.querySelector("#question");
const market = document.querySelector("#market");
const researchEnabled = document.body.dataset.research === "enabled";
const crossvetEnabled = document.body.dataset.crossvet === "enabled";
const titles = { supported: "Answer supported", partial: "Partial answer",
  clarification_needed: "More detail needed", insufficient_evidence: "Insufficient evidence",
  out_of_scope: "Outside this collection", conflicting_evidence: "Conflicting evidence", stale_evidence: "Evidence review needed" };
const researchStatus = {
  verified: "SerpVet verified a new Toyota passage. The answer includes it below.",
  conflicting_evidence: "Verified sources conflict. The lookup left this fact unresolved.",
  pagevet_guard_hold: "PageVet could not clear all relevant sources. The lookup left this fact unresolved.",
  insufficient_evidence: "The lookup did not establish this fact. The bundled answer is shown.",
  provider_unavailable: "Live research is unavailable. The bundled answer is shown.",
  timed_out: "Live research timed out. The bundled answer is shown.",
  authentication_failed: "SerpVet authentication failed. The bundled answer is shown.",
  research_busy: "A lookup is already running. The bundled answer is shown.",
};
const exclusions = {
  source_mismatch: "Source identity could not be confirmed",
  invalid_quote: "Invalid quotation",
  model_year_unconfirmed: "Requested model year could not be confirmed",
  market_unconfirmed: "U.S. market could not be confirmed",
  topic_unconfirmed: "Requested specification could not be confirmed",
  pagevet_guard_missing: "PageVet guard evidence is missing",
  pagevet_guard_unverified: "PageVet guard result could not be verified",
  pagevet_guard_blocked: "PageVet blocked the source",
  verification_limit: "Verification limit reached",
  verification_unavailable: "Source verification was unavailable",
  verification_source_mismatch: "Verifier could not confirm source identity",
  quote_not_verified: "Exact quote or source integrity could not be verified",
  conflicting_evidence: "Conflicting evidence",
  incomplete_verification: "Verification incomplete",
  factory_source_required: "Toyota documentation required",
};
let revision = 0;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function sourceLink(url, label) {
  const link = element("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function showReceipt(receipt) {
  const details = element("details");
  details.append(element("summary", "Research receipt"),
    element("p", "Bundled evidence gap · " + describeMissingLandCruiserFact(receipt.requested) + " · U.S. market"));
  for (const [label, evidence] of [["Accepted evidence", receipt.accepted], ["Excluded evidence", receipt.excluded]]) {
    details.append(element("h3", label));
    if (!evidence.length) {
      details.append(element("p", "None"));
      continue;
    }
    const list = element("ul");
    for (const row of evidence) {
      const item = element("li");
      if (row.url) item.append(sourceLink(row.url, row.url));
      if (row.reason) item.append(element("p", exclusions[row.reason] ?? row.reason));
      if (row.pageVetGuard === "verified") item.append(element("p", "PageVet cleared the saved source"));
      if (row.quote) item.append(element("p", "“" + row.quote + "”"));
      list.append(item);
    }
    details.append(list);
  }
  result.append(details);
}

function addEvidenceFilter(cards) {
  const years = [...new Set(cards.map(({ citation }) => citation.year))].sort((a, b) => a - b);
  if (years.length < 2) return null;
  const control = element("label", "Show cited evidence for ");
  const select = element("select");
  const all = element("option", "All model years");
  all.value = "";
  select.append(all);
  for (const year of years) {
    const option = element("option", String(year));
    option.value = year;
    select.append(option);
  }
  select.addEventListener("change", () => {
    for (const { article, citation } of cards) {
      article.hidden = Boolean(select.value) && String(citation.year) !== select.value;
    }
  });
  control.className = "evidence-filter";
  control.append(select);
  result.append(control);
  return select;
}

function addCrossvetSpotlight(input, current, cards, filter) {
  if (!cards.some(({ citation }) => citation.topic === "ahc_availability" && citation.source?.kind === "toyota_factory")) return;
  const section = element("div");
  section.className = "research";
  const button = element("button", "Ask Crossvet which source to open first");
  button.type = "button";
  const status = element("p");
  status.setAttribute("role", "status");
  section.append(button, element("p", "Sends the reviewed Toyota summaries to the configured model. A model call may incur a charge."), status);
  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "Reviewing the cited sources…";
    try {
      const response = await fetch("/api/crossvet-spotlight", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, optIn: true }),
      });
      if (!response.ok) throw new Error("Crossvet request could not run");
      const review = await response.json();
      if (current !== revision || !status.isConnected) return;
      const selection = cards.find(({ citation }) => citation.id === review.passageId);
      if (review.status !== "selected" || !selection) {
        const reason = review.status === "spend_or_rate_limit" ? "Crossvet hit a budget or rate limit."
          : review.status === "invalid_selection" ? "Crossvet did not choose an eligible citation."
            : "Crossvet could not select a source.";
        status.textContent = reason + " The answer and citations are unchanged.";
        return;
      }
      if (filter) {
        filter.value = String(selection.citation.year);
        filter.dispatchEvent(new Event("change"));
      }
      selection.article.classList.add("spotlight");
      selection.article.prepend(element("strong", "Suggested first read"));
      const cost = review.cost === null ? "cost unavailable" : "reported cost " + review.cost.toLocaleString("en-US", {
        style: "currency", currency: "USD", maximumFractionDigits: 6,
      });
      status.textContent = review.model + " · " + cost;
    } catch {
      if (current === revision && status.isConnected) {
        status.textContent = "Crossvet is unavailable. The answer and citations are unchanged.";
      }
    }
  });
  result.append(section);
}

function render(route, input, current, browserStatus) {
  const { answer, receipt, gaps } = route;
  result.replaceChildren(element("h2", titles[answer.status]));
  result.dataset.status = answer.status;
  const outcome = receipt?.outcome ?? browserStatus;
  if (outcome) result.append(element("p", researchStatus[outcome]));
  for (const vehicle of answer.vehicles ?? []) {
    if (vehicle.status !== "resolved") continue;
    const detail = [vehicle.year, vehicle.make, vehicle.modelFamily, vehicle.market.toUpperCase(), vehicle.seriesId, vehicle.chassisId].filter(Boolean);
    const reasons = {
      explicit_chassis: "Exact chassis match",
      alias_and_market_year: "Name and market-year match",
      market_year_in_land_cruiser_tool: "Market-year match",
    };
    const entry = element("p", detail.join(" · ") + " — " + reasons[vehicle.reason]);
    entry.className = "vehicle";
    result.append(entry);
  }
  if (!answer.citations.length) result.append(element("p", answer.output));
  const cards = answer.citations.map(citation => {
    const article = element("article");
    const label = citation.locator ? citation.title + " · " + citation.locator : citation.title;
    article.append(element("p", citation.summary), sourceLink(citation.url, label));
    for (const supporting of citation.supporting ?? []) {
      const note = element("p", supporting.summary + " ");
      note.append(sourceLink(supporting.url, supporting.title + " · " + supporting.locator));
      article.append(note);
    }
    return { article, citation };
  });
  const filter = addEvidenceFilter(cards);
  result.append(...cards.map(({ article }) => article));
  if (answer.citations.length && answer.missing?.length) {
    result.append(element("p", "Unverified: " + answer.missing.map(describeMissingLandCruiserFact).join(", ") + "."));
  }
  if (answer.citations.length) {
    for (const item of answer.evidence ?? []) {
      if (item.outcome === "conflicting_evidence" || item.outcome === "stale_evidence") {
        result.append(element("p", describeMissingLandCruiserFact(item) + " requires evidence review."));
      }
    }
  }
  if (answer.forumExperience?.length) {
    result.append(element("h3", "Forum experience"));
    for (const row of answer.forumExperience) {
      const item = element("p", row.summary + " ");
      item.append(sourceLink(row.source.url, row.source.title + " · " + row.locator));
      result.append(item);
    }
  }
  if (crossvetEnabled && !receipt) addCrossvetSpotlight(input, current, cards, filter);
  if (answer.receipt) {
    const details = element("details");
    details.append(element("summary", "Answer receipt"), element("pre", JSON.stringify(answer.receipt, null, 2)));
    result.append(details);
  }
  if (receipt) showReceipt(receipt);
  if (researchEnabled && gaps?.length) {
    const choices = element("div");
    choices.className = "research";
    choices.append(element("p", "Ask SerpVet to look up one missing fact."));
    for (const gap of gaps) {
      const button = element("button", "Research " + describeMissingLandCruiserFact(gap));
      button.type = "button";
      button.addEventListener("click", async () => {
        for (const item of choices.querySelectorAll("button")) item.disabled = true;
        choices.append(element("p", "Checking sources with SerpVet…"));
        try {
          const response = await fetch("/api/research", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ ...input, gap, optIn: true }),
          });
          if (current !== revision) return;
          if (response.status === 429) return render(route, input, current, "research_busy");
          if (!response.ok) throw new Error("Research request failed");
          const updated = await response.json();
          if (current === revision) render(updated, input, current);
        } catch {
          if (current === revision) render(route, input, current, "provider_unavailable");
        }
      });
      choices.append(button);
    }
    result.append(choices);
  }
}

async function show() {
  const current = ++revision;
  try {
    const input = { question: question.value.trim(), market: market.value };
    if (!researchEnabled) {
      render({ answer: landCruiserChat({ ...input, corpus }) }, input, current);
      return;
    }
    const response = await fetch("/api/answer", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error("Unable to load the answer. Check the question or server catalog.");
    const route = await response.json();
    if (current === revision) render(route, input, current);
  } catch (error) {
    if (current !== revision) return;
    result.replaceChildren(element("h2", "Check your question"), element("p", error.message));
    result.dataset.status = "invalid";
  }
}

form.addEventListener("submit", event => { event.preventDefault(); show(); });
for (const item of examples) {
  const button = element("button", item.question);
  button.type = "button";
  button.addEventListener("click", () => {
    question.value = item.question;
    market.value = item.market;
    show();
  });
  document.querySelector("#examples").append(button);
}
question.value = examples[0].question;
show();
