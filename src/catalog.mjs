import { randomUUID, createHash } from "node:crypto";
import { link, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const identifier = /^[a-z0-9_-]{1,100}$/i;
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function validatePassage(row) {
  const { id, topic, scope, source, locator, summary, outcome, review } = row;
  const url = new URL(source?.url);
  if (![id, scope?.makeId, scope?.modelId, scope?.seriesId, source?.id].every(value =>
      typeof value === "string" && identifier.test(value)) ||
      (scope.chassisId !== undefined && !identifier.test(scope.chassisId)) ||
      !/^[a-z]{2}$/.test(scope.market) || !Number.isInteger(scope.year) || scope.year < 1900 || scope.year > 2100 ||
      topic !== "ahc_availability" || !["offered_as_option", "not_offered", "standard"].includes(outcome) ||
      source.kind !== "toyota_factory" || source.modelYear !== scope.year ||
      (source.publicationYear !== undefined && !Number.isInteger(source.publicationYear)) ||
      review?.state !== "reviewed" || (review.validThrough !== undefined && !validDate(review.validThrough)) ||
      url.protocol !== "https:" || url.username || url.password ||
      ![source.title, locator, summary].every(value => typeof value === "string" && value.trim() && value.length <= 600)) {
    throw new TypeError("Invalid reviewed factory passage");
  }
  return {
    id, topic,
    scope: { makeId: scope.makeId, modelId: scope.modelId, market: scope.market, year: scope.year,
      seriesId: scope.seriesId, ...(scope.chassisId ? { chassisId: scope.chassisId } : {}) },
    source: { id: source.id, title: source.title, url: url.href, kind: source.kind, modelYear: source.modelYear,
      ...(source.publicationYear !== undefined ? { publicationYear: source.publicationYear } : {}) },
    locator, summary, outcome,
    review: { state: review.state, ...(review.validThrough ? { validThrough: review.validThrough } : {}) },
    ...(row.supplemental === true ? { supplemental: true } : {}),
  };
}

export async function saveReviewedPassage(directory, input) {
  const row = validatePassage(input);
  const bytes = JSON.stringify(row) + "\n";
  const digest = createHash("sha256").update(bytes).digest("hex");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temp = join(directory, "." + randomUUID());
  await writeFile(temp, bytes, { flag: "wx", mode: 0o600, flush: true });
  try {
    // A complete entry becomes visible at once. Concurrent identical saves share the same name.
    await link(temp, join(directory, digest + ".json"));
    return { outcome: "saved", digest };
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (await readFile(join(directory, digest + ".json"), "utf8") !== bytes) throw new Error("Catalog digest mismatch");
    return { outcome: "duplicate", digest };
  } finally {
    await unlink(temp);
  }
}

export async function loadReviewedPassages(directory) {
  if (!directory) return [];
  let entries;
  try {
    entries = await readdir(directory);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return Promise.all(entries.filter(name => /^[a-f0-9]{64}\.json$/.test(name)).sort().map(async name => {
    const bytes = await readFile(join(directory, name), "utf8");
    if (createHash("sha256").update(bytes).digest("hex") + ".json" !== name) throw new Error("Catalog digest mismatch: " + name);
    return { ...validatePassage(JSON.parse(bytes)), origin: "catalog" };
  }));
}

export async function withReviewedCatalog(corpus, directory) {
  const passages = await loadReviewedPassages(directory);
  return passages.length ? { ...corpus, passages: [...corpus.passages, ...passages] } : corpus;
}
