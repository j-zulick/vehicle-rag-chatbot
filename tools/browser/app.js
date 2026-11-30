const { corpus, examples } = JSON.parse(document.querySelector("#data").textContent);
const result = document.querySelector("#result");
const form = document.querySelector("#form");
const question = document.querySelector("#question");
const market = document.querySelector("#market");
const titles = { supported: "Answer supported", partial: "Partial answer",
  clarification_needed: "More detail needed", insufficient_evidence: "Insufficient evidence",
  out_of_scope: "Outside this collection" };

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function show() {
  try {
    const answer = landCruiserChat({ question: question.value.trim(), market: market.value, corpus });
    result.replaceChildren(element("h2", titles[answer.status]));
    result.dataset.status = answer.status;
    if (!answer.citations.length) result.append(element("p", answer.output));
    for (const citation of answer.citations) {
      const article = element("article");
      const source = element("a", citation.locator ? citation.title + " · " + citation.locator : citation.title);
      source.href = citation.url;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      article.append(element("p", citation.summary), source);
      result.append(article);
    }
    if (answer.citations.length && answer.missing?.length) {
      result.append(element("p", "Unverified: " + answer.missing.map(describeMissingLandCruiserFact).join(", ") + "."));
    }
  } catch (error) {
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
