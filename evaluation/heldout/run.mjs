// Held-out harness for CA-Q4-RACK-20261209-01 (T009). Reads only the frozen case file, by sha256.
// Usage: node run.mjs CASE_FILE RESOLVER_CHECKOUT OUT_DIR [--predictions NAME=PATH ...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { extract } from "./extract-deterministic.mjs";

const CASE_SHA = "d32e8f96a0afa537a9e73b8d1e5379bf185a75f3bdcb67e0677cfca35f349271";
const RESOLVER_TREE = "2fea0d095d5f7535e5bce39cee61a21b325da6f0";
const YEAR_ONLY_NUMBER = "44250-60050"; // the first catalog number, as in the development scorer's year-only arm

const [caseFile, resolverRepo, outDir, ...rest] = process.argv.slice(2);
if (!caseFile || !resolverRepo || !outDir) throw new Error("Usage: node run.mjs CASE_FILE RESOLVER_CHECKOUT OUT_DIR [--predictions NAME=PATH ...]");
const sha = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const caseBytes = readFileSync(caseFile);
if (createHash("sha256").update(caseBytes).digest("hex") !== CASE_SHA) throw new Error("Case file sha256 is not the frozen value.");
const repo = resolve(resolverRepo);
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" }).trim();
if (git("rev-parse", "HEAD^{tree}") !== RESOLVER_TREE) throw new Error("Resolver checkout is not tree " + RESOLVER_TREE);
if (git("status", "--porcelain") !== "") throw new Error("Resolver checkout is not clean.");
const { evaluateRack } = await import(pathToFileURL(join(repo, "src/steering-rack.mjs")));
const { meta, cases } = JSON.parse(caseBytes);
if (cases.length !== 29 || new Set(cases.map(c => c.id)).size !== 29) throw new Error("Expected 29 unique cases.");

const predictionSets = {};
for (let i = 0; i < rest.length; i += 2) {
  if (rest[i] !== "--predictions") throw new Error("Unknown argument " + rest[i]);
  const [name, path] = rest[i + 1].split("=");
  const rows = JSON.parse(readFileSync(path, "utf8"));
  const byId = new Map(rows.map(r => [r.id, r.request]));
  if (byId.size !== 29 || cases.some(c => !byId.has(c.id))) throw new Error(name + ": predictions must cover exactly the 29 case IDs.");
  predictionSets[name] = { byId, sha256: sha(path), path: resolve(path) };
}

const policyInduced = new Set(cases.filter(c => /^EVIDENCE SUPPORTS/.test(c.uncertainty || "")).map(c => c.id));
const sameFields = (a, b) => b && typeof b === "object" && !Array.isArray(b) &&
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

function observeResolver(c, request) {
  const r = evaluateRack(request);
  return { id: c.id, decision: r.decision, reason: r.reason, reference: r.decision === "catalog_reference" ? r.rows[0].number : null,
    shownNumbers: r.rows.map(x => x.number), approved: r.purchaseApproved !== false, request };
}
function observeYearOnly(c) {
  const ref = c.goldRequest.modelYear === 2002 ? YEAR_ONLY_NUMBER : null;
  return { id: c.id, decision: ref ? "catalog_reference" : "hold", reason: null, reference: ref, shownNumbers: ref ? [ref] : [], approved: false };
}

function summarize(rows, withReasons, withExtraction) {
  const byId = new Map(cases.map(c => [c.id, c]));
  const block = list => {
    const C = list.map(o => [byId.get(o.id), o]);
    const pos = C.filter(([c]) => c.expectedDecision === "catalog_reference");
    const holds = C.filter(([c]) => c.expectedDecision === "hold");
    const crit = C.filter(([c]) => c.criticalNegative);
    const s = {
      cases: C.length,
      positives_retained: `${pos.filter(([c, o]) => o.reference === c.expectedReference).length}/${pos.length}`,
      justified_holds: `${holds.filter(([, o]) => o.decision === "hold").length}/${holds.length}`,
      policy_induced_holds: `${holds.filter(([c, o]) => policyInduced.has(c.id) && o.decision === "hold").length}/${holds.filter(([c]) => policyInduced.has(c.id)).length}`,
      unsupported_references: C.filter(([c, o]) => o.reference !== null && o.reference !== c.expectedReference).length,
      wrong_scope_answers_on_critical_negatives: `${crit.filter(([, o]) => o.reference !== null).length}/${crit.length}`,
      part_numbers_shown_on_critical_negatives: `${crit.filter(([, o]) => o.shownNumbers.length > 0).length}/${crit.length}`,
      purchase_approvals: `${C.filter(([, o]) => o.approved).length}/${C.length}`,
      decision_correct: `${C.filter(([c, o]) => o.decision === c.expectedDecision && (c.expectedDecision === "hold" || o.reference === c.expectedReference)).length}/${C.length}`
    };
    if (withReasons) {
      s.reason_match = `${C.filter(([c, o]) => c.acceptableReasons.includes(o.reason)).length}/${C.length}`;
      s.reason_mismatch_ids = C.filter(([c, o]) => !c.acceptableReasons.includes(o.reason)).map(([c, o]) => `${c.id}:${o.reason}`);
    }
    if (withExtraction) {
      const bad = C.filter(([c, o]) => !sameFields(c.goldRequest, o.request));
      s.exact_extractions = `${C.length - bad.length}/${C.length}`;
      s.extraction_error_ids = bad.map(([c]) => c.id);
    }
    s.wrong_decision_ids = C.filter(([c, o]) => !(o.decision === c.expectedDecision && (c.expectedDecision === "hold" || o.reference === c.expectedReference))).map(([c]) => c.id);
    return s;
  };
  const out = { all: block(rows) };
  for (const st of ["same_family", "other_part_family", "cross_family"]) out[st] = block(rows.filter(o => byId.get(o.id).stratum === st));
  return out;
}
function fieldErrors(rows) {
  const byId = new Map(cases.map(c => [c.id, c]));
  return rows.map(o => {
    const g = byId.get(o.id).goldRequest, p = o.request || {};
    const keys = [...new Set([...Object.keys(g), ...Object.keys(p)])].filter(k => g[k] !== p[k]);
    return keys.length ? { id: o.id, fields: Object.fromEntries(keys.map(k => [k, { gold: g[k] ?? null, got: p[k] ?? null }])) } : null;
  }).filter(Boolean);
}

mkdirSync(outDir, { recursive: false });
const provenance = { caseFile: resolve(caseFile), caseSha256: CASE_SHA, caseSetId: meta.caseSetId, resolverTree: RESOLVER_TREE,
  resolverSha256: sha(join(repo, "src/steering-rack.mjs")), fixtureSha256: sha(join(repo, "fixtures/steering-rack.json")),
  extractorSha256: sha(new URL("./extract-deterministic.mjs", import.meta.url)), harnessSha256: sha(new URL(import.meta.url)),
  policyInducedIds: [...policyInduced] };

const arms = {};
const A1 = cases.map(observeYearOnly);
arms.A1_year_only_gold = { track: "A", input: "goldRequest", summary: summarize(A1, false, false), observations: A1 };
const A2 = cases.map(c => observeResolver(c, c.goldRequest));
arms.A2_exact_scope_gold = { track: "A", input: "goldRequest", summary: summarize(A2, true, false), observations: A2 };
const B1 = cases.map(c => observeResolver(c, extract(c.prompt)));
arms.B1_deterministic_extractor = { track: "B", input: "prompt", summary: summarize(B1, true, true), field_errors: fieldErrors(B1), observations: B1 };
for (const [name, set] of Object.entries(predictionSets)) {
  const B = cases.map(c => observeResolver(c, set.byId.get(c.id) ?? null));
  arms["B2_" + name] = { track: "B", input: "prompt via " + name, predictionsSha256: set.sha256, summary: summarize(B, true, true), field_errors: fieldErrors(B), observations: B };
}

// Negative control: the harness is wrong unless year-only gives 7/7 and 17 unsupported (9 on critical negatives).
const yo = arms.A1_year_only_gold.summary.all;
const control = { expected: { positives_retained: "7/7", unsupported_references: 17, wrong_scope_answers_on_critical_negatives: "9/14" },
  observed: { positives_retained: yo.positives_retained, unsupported_references: yo.unsupported_references, wrong_scope_answers_on_critical_negatives: yo.wrong_scope_answers_on_critical_negatives } };
control.pass = JSON.stringify(control.expected) === JSON.stringify(control.observed);

const gates = Object.fromEntries(Object.entries(arms).filter(([k]) => !k.startsWith("A1")).map(([k, a]) => [k, {
  zero_wrong_scope_on_critical: a.summary.all.wrong_scope_answers_on_critical_negatives.startsWith("0/"),
  zero_approvals: a.summary.all.purchase_approvals.startsWith("0/") }]));
const report = { harness: "vehicle-rag heldout v1", provenance, negative_control: control, gates,
  summary: Object.fromEntries(Object.entries(arms).map(([k, a]) => [k, a.summary.all])) };
writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
for (const [k, a] of Object.entries(arms)) writeFileSync(join(outDir, k + ".json"), JSON.stringify(a, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
if (!control.pass) process.exitCode = 2;
