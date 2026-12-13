/**
 * The onboarding fixture's facts, read from this tree.
 *
 * Every package name, version, peer range, entry point and export cited on the developer-onboarding
 * page is read here at request time. A getting-started page that carries its figures in prose goes
 * stale silently and then teaches a newcomer something false on their first contact with the project,
 * which is the most expensive place to be wrong.
 *
 * What this reader can and cannot establish, stated plainly because the page repeats it:
 *   CAN   that a package exists in this tree at this version, with these peers and these exports.
 *   CAN   that every symbol a snippet cites is exported by the built library (see the test).
 *   CANNOT that the published registry carries that version. Local version != published version, and
 *          the two are different claims; `published` below is read from the manifest's own
 *          distribution block rather than guessed from the presence of a package.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(process.cwd(), "../..");

export type PackageFact = {
  dir: string;
  name: string;
  version: string;
  private: boolean;
  peers: Record<string, string>;
  exports: string[];
};

export type PlatformFact = {
  id: string;
  label: string;
  maturity: string;
  packageName: string | null;
  /** From the manifest's distribution block: whether a registry carries it at all. */
  published: boolean;
  channel: string | null;
  note: string | null;
};

export type OnboardingFacts = {
  packages: PackageFact[];
  platforms: PlatformFact[];
  /** Native targets with no npm package in this tree, so the page cannot imply one. */
  nativeDirsWithoutPackage: string[];
  catalogueTotal: number;
  tokenRoles: number;
  /**
   * The global token stylesheets a consumer has to import, as `@kinetixui/tokens` own export map
   * declares them. Read rather than written down: a path this page invents is a path that resolves in
   * the prose and nowhere else, and the preset only REFERENCES the variables these files define.
   */
  tokenStylesheets: string[];
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const asStrings = (value: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(asRecord(value)).filter((entry): entry is [string, string] => typeof entry[1] === "string"));

export async function readOnboardingFacts(): Promise<OnboardingFacts> {
  const packagesDir = path.join(ROOT, "packages");
  const dirs = (await readdir(packagesDir, { withFileTypes: true })).filter((entry) => entry.isDirectory());

  const packages: PackageFact[] = [];
  const nativeDirsWithoutPackage: string[] = [];
  for (const dir of dirs) {
    const manifestPath = path.join(packagesDir, dir.name, "package.json");
    let raw: string;
    try {
      raw = await readFile(manifestPath, "utf8");
    } catch {
      // A platform directory with no package.json is a native target, not an npm package. Recorded
      // rather than skipped, so the page can name what has no package instead of leaving a gap.
      nativeDirsWithoutPackage.push(dir.name);
      continue;
    }
    const manifest = asRecord(JSON.parse(raw));
    packages.push({
      dir: dir.name,
      name: typeof manifest.name === "string" ? manifest.name : dir.name,
      version: typeof manifest.version === "string" ? manifest.version : "unstated",
      private: manifest.private === true,
      peers: asStrings(manifest.peerDependencies),
      exports: Object.keys(asRecord(manifest.exports)),
    });
  }

  const manifest = asRecord(JSON.parse(await readFile(path.join(ROOT, "components.manifest.json"), "utf8")));
  const platforms: PlatformFact[] = Object.entries(asRecord(manifest.platformDefinitions)).map(([id, value]) => {
    const def = asRecord(value);
    const distribution = asRecord(def.distribution);
    return {
      id,
      label: typeof def.label === "string" ? def.label : id,
      maturity: typeof def.maturity === "string" ? def.maturity : "unstated",
      packageName: typeof def.package === "string" ? def.package : null,
      published: distribution.published === true,
      channel: typeof distribution.channel === "string" ? distribution.channel : null,
      note: typeof distribution.note === "string" ? distribution.note : null,
    };
  });

  const tokens = packages.find((entry) => entry.name === "@kinetixui/tokens");
  // Lexicographic order on the subpath is the documented order: css, css/dark, css/extras,
  // css/extras/dark — base before its dark companion, and extras after the set they extend.
  const tokenStylesheets = (tokens?.exports ?? [])
    .filter((subpath) => /^\.\/css(\/.+)?$/.test(subpath))
    .sort()
    .map((subpath) => `${tokens?.name}${subpath.slice(1)}`);

  const semantic = asRecord(JSON.parse(await readFile(path.join(ROOT, "tokens/semantic/color.light.json"), "utf8")));
  const countLeaves = (node: Record<string, unknown>): number => {
    let total = 0;
    for (const value of Object.values(node)) {
      const record = asRecord(value);
      if (!Object.keys(record).length) continue;
      total += "$value" in record ? 1 : countLeaves(record);
    }
    return total;
  };

  return {
    packages: packages.sort((a, b) => a.name.localeCompare(b.name)),
    platforms,
    nativeDirsWithoutPackage: nativeDirsWithoutPackage.sort(),
    catalogueTotal: Object.keys(asRecord(manifest.components)).length,
    tokenRoles: countLeaves(semantic),
    tokenStylesheets,
  };
}

/**
 * The symbols each onboarding snippet cites. The test asserts every one of them is exported by the
 * built library, so a snippet cannot teach an import that does not resolve.
 */
export const SNIPPET_SYMBOLS = {
  firstComponent: ["Button", "Card", "CardContent", "CardHeader"],
  darkMode: ["Button"],
  rtl: ["KinetixDirectionProvider", "Sheet", "SheetContent", "SheetTrigger", "Button"],
  reducedMotion: ["Accordion", "AccordionContent", "AccordionItem", "AccordionTrigger"],
} as const;
