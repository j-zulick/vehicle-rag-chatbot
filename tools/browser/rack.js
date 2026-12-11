const rackForm = document.querySelector("#rack-form");
const rackAnswer = document.querySelector("#rack-answer");
const code = document.querySelector("#rack-code");
const candidate = document.querySelector("#rack-candidate");
const build = document.querySelector("#rack-build");
const selectedMarket = document.querySelector("#rack-market");
const modelYear = document.querySelector("#rack-year");
const component = document.querySelector("#rack-component");

function addOption(select, value) {
  const option = element("option", value);
  option.value = value;
  select.append(option);
}

for (const value of catalog.modelCodes) addOption(code, value);
for (const value of [...new Set(catalog.rows.map(row => row.number)), catalog.relatedAssemblyNumber]) {
  addOption(candidate, value);
}

const reasonLabels = {
  missing_build_month: "Manufacture month needed",
  invalid_build_month: "Check the manufacture date",
  unverified_vehicle_or_component: "Vehicle or component scope unconfirmed",
  outside_pilot_build_year: "Build year outside the reviewed scope",
  no_reviewed_row: "No reviewed entry for this month",
  overlapping_catalog_month: "Two entries share this month",
  endpoint_day_unspecified: "The catalog omits the day of the change",
  candidate_not_supported: "The supplied number does not match the reviewed gear row",
  one_interior_month_match: "Catalog reference found"
};

function showRack() {
  const input = {market: selectedMarket.value, modelYear: Number(modelYear.value),
    modelCode: code.value, component: component.value, buildMonth: build.value};
  if (candidate.value) input.candidatePartNumber = candidate.value;
  const receipt = evaluateRack(input);
  rackAnswer.dataset.decision = receipt.decision;
  rackAnswer.replaceChildren(element("h3", reasonLabels[receipt.reason] ?? "Unresolved application"));
  for (const row of receipt.rows) {
    const entry = element("p");
    entry.append(element("strong", row.number), document.createTextNode(" · " + row.from + " through " + row.to));
    rackAnswer.append(entry);
  }
  rackAnswer.append(element("p", receipt.next));
  if (receipt.sources.length) {
    const list = element("ul");
    for (const source of receipt.sources) {
      const item = element("li");
      item.append(sourceLink(source.url, new URL(source.url).hostname + " · " + source.type), element("p", source.note));
      list.append(item);
    }
    rackAnswer.append(element("h4", "Sources reviewed " + receipt.reviewedOn), list);
  }
  const detail = element("details");
  detail.append(element("summary", "Decision receipt"), element("pre", JSON.stringify(receipt, null, 2)));
  rackAnswer.append(detail);
}

rackForm.addEventListener("submit", event => { event.preventDefault(); showRack(); });
function tryRackExample(buildMonth, offered = "") {
  selectedMarket.value = catalog.market;
  modelYear.value = String(catalog.modelYear);
  component.value = catalog.component;
  code.value = catalog.modelCodes[0];
  build.value = buildMonth;
  candidate.value = offered;
  showRack();
}
document.querySelector("#rack-example").addEventListener("click", () => tryRackExample("2002-08"));
const rackExamples = [
  ["July 2002 build: one catalog row", "2002-07"],
  ["September 2002 build: day of the change not published", "2002-09"],
  ["November 2002 build: no reviewed row", "2002-11"],
  ["No manufacture month given", ""],
  ["July 2002 with the assembly number offered", "2002-07", catalog.relatedAssemblyNumber]
];
for (const [label, buildMonth, offered] of rackExamples) {
  const button = element("button", label);
  button.type = "button";
  button.dataset.build = buildMonth;
  button.dataset.candidate = offered ?? "";
  button.addEventListener("click", () => tryRackExample(buildMonth, offered));
  document.querySelector("#rack-examples").append(button);
}
showRack();
