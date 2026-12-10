// Deterministic text extractor for the steering-gear lookup (no model).
// Written before the held-out prompts or labels were read. Its vocabulary comes only from
// docs/STEERING-RACK.md and fixtures/steering-rack.json (see ALIASES), plus plain date and
// identifier patterns. It returns only the reviewed request fields; anything it cannot place
// is omitted so the resolver holds.

export const ALIASES = {
  // docs/STEERING-RACK.md: "power steering gear", "steering gear", "gear row(s)", "callout 44250";
  // the pilot itself is named steering-rack / demo:rack, so a bare "rack" or "steering rack" means the gear.
  gear: [/\bpower[\s-]+steering[\s-]+gear\b/i, /\bsteering[\s-]+gear\b/i, /\bgear\s+assy\b/i,
         /\bcallout\s*44250\b/i, /\b44250\b(?!-)/, /\bsteering[\s-]+rack\b/i, /\brack\b/i, /\bgear\b/i],
  // fixtures/steering-rack.json: 44200-60100 is a "rack assembly" / "rack-and-pinion assembly" (adjacent assembly reference).
  assembly: [/\b(?:complete|whole|full)\s+(?:rack\s+)?assembl(?:y|ies)\b/i, /\brack(?:[\s-]+and[\s-]+pinion)?[\s-]+assembl(?:y|ies)\b/i,
             /\b44200\b(?!-)/],
  // Other part families: generic parts words, used only to avoid claiming the gear.
  other: [/\bboots?\b/i, /\bpumps?\b/i, /\btie[\s-]+rods?\b/i, /\blinkage\b/i, /\bcolumn\b/i, /\bhoses?\b/i, /\bseals?\b/i,
          /\bbushings?\b/i, /\breservoir\b/i, /\bidler\b/i, /\bpitman\b/i, /\bdrag\s+link\b/i, /\bshocks?\b/i, /\bbrakes?\b/i,
          /\bsensor\b/i, /\bfilter\b/i, /\bcaliper\b/i, /\balternator\b/i, /\bradiator\b/i, /\bwater\s+pump\b/i]
};

const NEGATION = /\b(?:not|no|isn'?t|aren'?t|never|without|except|rather\s+than|instead\s+of|other\s+than|besides|already\s+(?:replaced|have|bought|did|fixed))\b[^.;,]{0,30}$/i;
const MONTHS = { jan:1, january:1, feb:2, february:2, mar:3, march:3, apr:4, april:4, may:5, jun:6, june:6, jul:7, july:7,
  aug:8, august:8, sep:9, sept:9, september:9, oct:10, october:10, nov:11, november:11, dec:12, december:12 };
const BUILD_WORDS = /\b(?:built|build|builds|manufactur\w*|production|produced|made|assembled|door[\s-]+(?:jamb\s+)?(?:label|sticker|tag)|build[\s-]+(?:label|date|plate|sticker|tag)|label|sticker|plate|tag)\b/i;
const NOT_BUILD_WORDS = /\b(?:regist\w*|titled?|title|sold|bought|purchased|delivered|delivery|first\s+(?:sold|registered)|plates?\s+issued|inspection|warranty|in\s+service)\b/i;

function mentions(text, patterns) {
  const found = [];
  for (const re of patterns) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    for (const m of text.matchAll(g)) found.push({ index: m.index, end: m.index + m[0].length, text: m[0] });
  }
  return found;
}
const negated = (text, m) => NEGATION.test(text.slice(Math.max(0, m.index - 45), m.index));

function component(text) {
  const live = list => list.filter(m => !negated(text, m));
  const assembly = live(mentions(text, ALIASES.assembly));
  // A gear word inside an assembly phrase (e.g. "rack assembly") belongs to the assembly.
  const otherAll = mentions(text, ALIASES.other);
  // A gear word inside an assembly phrase ("rack assembly") or directly naming another part ("rack boot") is not the gear.
  const gear = live(mentions(text, ALIASES.gear)).filter(g => !assembly.some(a => g.index >= a.index && g.index < a.end)
    && !otherAll.some(o => o.index >= g.end && o.index - g.end <= 2) && !otherAll.some(o => g.index >= o.index && g.index < o.end));
  const other = live(otherAll);
  if (assembly.length && !gear.length) return "complete-assembly";
  if (gear.length && !other.length && !assembly.length) return "power-steering-gear";
  if (gear.length && (other.length || assembly.length)) {
    // Both present and not negated: the part named closest to a request verb wins; otherwise unresolved.
    const verbs = mentions(text, [/\b(?:need|needs|needed|want|wants|looking\s+for|order|ordering|replace|replacing|quote|price|check|find|which|what|fit|fits)\b/i]);
    const nearest = list => Math.min(...list.flatMap(m => verbs.filter(v => v.index <= m.index).map(v => m.index - v.end)), Infinity);
    const g = nearest(gear), o = Math.min(nearest(other), nearest(assembly));
    if (g < o) return "power-steering-gear";
    if (o < g) return assembly.length && nearest(assembly) <= nearest(other) ? "complete-assembly" : "other-part";
    return undefined;
  }
  if (other.length) return "other-part";
  return undefined;
}

function market(text) {
  const us = /\b(?:U\.?\s?S\.?\s?A?\.?|USA|United\s+States|American|US[\s-]?(?:market|spec|model)|North\s+American?)\b/;
  const ca = /\b(?:Canad\w*|CDN)\b/i;
  const other = /\b(?:Japan\w*|JDM|Australi\w*|Europe\w*|UK|British|Middle\s+East\w*|GCC|Gulf|Mexic\w*|German\w*|New\s+Zealand|African?|Asian?|export|international|overseas)\b/i;
  const pick = re => mentions(text, [re]).filter(m => !negated(text, m)).length > 0;
  const hits = [pick(us) && "US", pick(ca) && "CA", pick(other) && "OTHER"].filter(Boolean);
  if (hits.length !== 1) return undefined;
  return hits[0];
}

function modelYear(text) {
  const found = new Set();
  const patterns = [/\b(?:model[\s-]+year|MY)\s*[:#]?\s*'?((?:19|20)\d{2})\b/gi, /\bMY\s*'?(\d{2})\b/gi,
    /\b((?:19|20)\d{2})\s+(?:(?:U\.?S\.?A?\.?|US|USA|American|Canadian|Japanese|Australian)[\s-]*(?:market|spec)?\s+)?(?:Toyota\s+)?(?:Land\s*Cruiser|LC\s?100|LC\b|Lexus|Sequoia|Tundra|4Runner|Tacoma|Toyota)\b/gi,
    /\b'(\d{2})\s+(?:Toyota\s+)?(?:Land\s*Cruiser|LC\b)/gi];
  for (const re of patterns) for (const m of text.matchAll(re)) {
    const ctx = text.slice(Math.max(0, m.index - 25), m.index);
    if (BUILD_WORDS.test(ctx) && !/model/i.test(ctx)) continue;
    let y = m[1]; if (y.length === 2) y = (Number(y) > 50 ? "19" : "20") + y;
    found.add(Number(y));
  }
  return found.size === 1 ? [...found][0] : undefined;
}

function modelCode(text) {
  const codes = new Set([...text.matchAll(/\b([A-Z]{2,4}\d{2,3}[A-Z]?(?:-[A-Z0-9]{4,8})?)\b/gi)]
    .map(m => m[1].toUpperCase()).filter(c => /\d/.test(c) && /^[A-Z]/.test(c) && !/^(?:MY|LC)\d/.test(c) && !/^\d{5}/.test(c)));
  const full = [...codes].filter(c => c.includes("-"));
  if (full.length === 1) return full[0];
  if (full.length === 0 && codes.size === 1) return [...codes][0];
  return undefined;
}

function buildMonth(text) {
  const out = [];
  const pad = n => String(n).padStart(2, "0");
  const add = (index, year, month) => {
    if (year < 100) year += year > 50 ? 1900 : 2000;
    if (month >= 1 && month <= 12 && year >= 1980 && year <= 2035) out.push({ index, value: `${year}-${pad(month)}` });
  };
  for (const m of text.matchAll(/\b((?:19|20)\d{2})[-/.](0?[1-9]|1[0-2])\b(?![-/.]\d)/g)) add(m.index, +m[1], +m[2]);
  for (const m of text.matchAll(/\b(0?[1-9]|1[0-2])\s*[/.-]\s*((?:19|20)\d{2}|\d{2})\b(?![-/.]\d)/g)) add(m.index, +m[2], +m[1]);
  for (const m of text.matchAll(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*(?:of\s+)?'?((?:19|20)\d{2}|\d{2})\b/gi))
    add(m.index, +m[2], MONTHS[m[1].toLowerCase().replace(/\.$/, "")]);
  const build = out.filter(d => {
    const before = text.slice(Math.max(0, d.index - 60), d.index);
    const clause = before.split(/[.;]/).pop();
    return BUILD_WORDS.test(clause) && !NOT_BUILD_WORDS.test(clause.slice(clause.search(BUILD_WORDS) >= 0 ? 0 : clause.length));
  }).filter(d => {
    const before = text.slice(Math.max(0, d.index - 60), d.index).split(/[.;]/).pop();
    // the nearest keyword before the date decides: registration beats build if it is closer
    const lastBuild = [...before.matchAll(new RegExp(BUILD_WORDS.source, "gi"))].pop();
    const lastNot = [...before.matchAll(new RegExp(NOT_BUILD_WORDS.source, "gi"))].pop();
    return lastBuild && (!lastNot || lastBuild.index > lastNot.index);
  });
  const values = new Set(build.map(d => d.value));
  return values.size === 1 ? [...values][0] : undefined;
}

function candidate(text) {
  const nums = [...text.matchAll(/\b(\d{5}-\d{5})\b/g)].filter(m => !negated(text, m)).map(m => m[1]);
  const set = new Set(nums);
  return set.size === 1 ? [...set][0] : undefined;
}

export function extract(text) {
  const request = {};
  const put = (k, v) => { if (v !== undefined) request[k] = v; };
  put("market", market(text)); put("modelYear", modelYear(text)); put("modelCode", modelCode(text));
  put("component", component(text)); put("buildMonth", buildMonth(text)); put("candidatePartNumber", candidate(text));
  return request;
}
