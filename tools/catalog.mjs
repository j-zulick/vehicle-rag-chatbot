import { readFile } from "node:fs/promises";
import { loadReviewedPassages, saveReviewedPassage } from "../src/catalog.mjs";

const [command, directory, file] = process.argv.slice(2);
if (command === "save" && directory && file) {
  console.log(JSON.stringify(await saveReviewedPassage(directory, JSON.parse(await readFile(file, "utf8")))));
} else if (command === "list" && directory && !file) {
  console.log(JSON.stringify(await loadReviewedPassages(directory), null, 2));
} else {
  throw new Error("Usage: node tools/catalog.mjs save DIRECTORY REVIEWED-PASSAGE.json | list DIRECTORY");
}
