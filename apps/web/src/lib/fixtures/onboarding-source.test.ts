/**
 * The onboarding page's claims are checked here, not asserted in prose.
 *
 * The important one is the last: every symbol a snippet tells a newcomer to import must actually be
 * exported by the built library. A getting-started snippet with a bad import is the worst possible
 * first contact with a design system, and nothing else in this repository was checking it.
 */
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as library from "@kinetixui/ui";
import { SNIPPET_SYMBOLS, readOnboardingFacts } from "./onboarding-source";

const ROOT = path.resolve(process.cwd(), "../..");
const facts = await readOnboardingFacts();

describe("readOnboardingFacts", () => {
  it("reads each package's real name and version from its own manifest", async () => {
    for (const entry of facts.packages) {
      const manifest = JSON.parse(await readFile(path.join(ROOT, "packages", entry.dir, "package.json"), "utf8"));
      expect(entry.name, entry.dir).toBe(manifest.name);
      expect(entry.version, entry.dir).toBe(manifest.version);
      expect(entry.private, entry.dir).toBe(manifest.private === true);
    }
  });

  it("names the native targets that have no npm package rather than leaving a gap", () => {
    expect(facts.nativeDirsWithoutPackage.length).toBeGreaterThan(0);
    for (const dir of facts.nativeDirsWithoutPackage) {
      expect(facts.packages.map((entry) => entry.dir)).not.toContain(dir);
    }
  });

  it("keeps publication separate from presence: a package in the tree is not a published package", () => {
    const unpublished = facts.platforms.filter((platform) => !platform.published);
    expect(unpublished.length, "at least one platform is unpublished, which is why the page shows the two separately").toBeGreaterThan(0);
  });

  it("reads the catalogue total and the semantic token count from the files", async () => {
    const manifest = JSON.parse(await readFile(path.join(ROOT, "components.manifest.json"), "utf8"));
    expect(facts.catalogueTotal).toBe(Object.keys(manifest.components).length);
    expect(facts.tokenRoles).toBeGreaterThan(0);
  });

  it("every symbol the onboarding snippets cite is exported by the built library", () => {
    const exported = new Set(Object.keys(library));
    const cited = new Set(Object.values(SNIPPET_SYMBOLS).flat());
    expect(cited.size).toBeGreaterThan(0);
    for (const symbol of cited) {
      expect(exported.has(symbol), `the onboarding page imports { ${symbol} } from "@kinetixui/ui"`).toBe(true);
    }
  });

  it("negative control: a symbol the library does not export is caught", () => {
    const exported = new Set(Object.keys(library));
    // If this were to pass, the check above would prove nothing.
    expect(exported.has("KinetixNoSuchComponent")).toBe(false);
  });
});
