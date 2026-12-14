const marketNames = {
  us: /\b(?:u\.s\.?a?\.?|usa?|united states|american)(?![a-z])/i,
  ca: /\b(?:canada|canadian)\b/i,
  foreign: /\b(?:mexico|europe(?:an)?|uk|australia(?:n)?|japan(?:ese)?|uae|gcc|middle east)\b/i,
};

export function resolveVehicle({ question, year, market, identity }) {
  const explicitMarkets = Object.keys(marketNames).filter(key => marketNames[key].test(question));
  if (explicitMarkets.some(key => key !== market)) return { status: "clarification_needed", reason: "market_conflict", year, market };

  const codes = new Set(Array.from(question.matchAll(/\b[A-Z]{2,4}J\d{2,3}[A-Z]?\b/gi), match => match[0].toUpperCase()));
  if (codes.size > 1) return { status: "clarification_needed", reason: "chassis_year_conflict", year, market };
  const [chassisId] = codes;
  const chassis = identity.chassis.find(row => row.id === chassisId);
  const rule = identity.rules.find(row => row.market === market && year >= row.from && year <= row.to);
  if (chassisId && (!chassis || (year && (!rule || rule.seriesId !== chassis.seriesId)))) {
    return { status: "clarification_needed", reason: chassis ? "chassis_year_conflict" : "unknown_chassis", year, market, chassisId };
  }
  const explicitSeries = new Set(Array.from(
    question.matchAll(/\b(?:LC[\s-]*|J)(\d{2,3})\b/gi), match => "J" + match[1]));
  for (const match of question.matchAll(/\b(\d{2,3})[\s-]*series\b/gi)) explicitSeries.add("J" + match[1]);
  if (/\b(?:100[\s-]*series|land[\s-]*cruiser[\s-]+100)\b/i.test(question)) explicitSeries.add("J100");
  if (explicitSeries.size > 1 || [...explicitSeries].some(id =>
      (rule && rule.seriesId !== id) || (chassis && chassis.seriesId !== id))) {
    return { status: "clarification_needed", reason: "series_year_conflict", year, market };
  }
  const alias = identity.aliases.find(label => question.toLowerCase().includes(label));
  if (!rule && !chassis) return { status: "unresolved", reason: "no_reviewed_market_year_rule", year, market };
  const modelId = chassis?.modelId ?? rule.modelId;
  const model = identity.models.find(row => row.id === modelId);
  return {
    status: "resolved", makeId: model.makeId, make: identity.make, modelId,
    modelFamily: model.family, model: model.name, market, year,
    seriesId: chassis?.seriesId ?? rule.seriesId, ...(chassis ? { chassisId: chassis.id } : {}),
    reason: chassis ? "explicit_chassis" : alias ? "alias_and_market_year" : "market_year_in_land_cruiser_tool",
  };
}
