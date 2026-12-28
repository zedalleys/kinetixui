/**
 * load.mjs — reading the vocabulary from disk. The only part of the vocabulary layer that touches the
 * filesystem, kept apart so `normalise.mjs` can run unchanged in a browser.
 */
import { readFileSync } from "node:fs";

let cached = null;

/** The vocabulary, read once. Shape: { entries: { "<entity key>": { en: {purpose, terms}, ar: {...} } } }. */
export function loadPurposeVocabulary(url = new URL("./business-purpose.json", import.meta.url)) {
  if (cached && cached.url === String(url)) return cached.value;
  const value = JSON.parse(readFileSync(url, "utf8"));
  cached = { url: String(url), value };
  return value;
}
