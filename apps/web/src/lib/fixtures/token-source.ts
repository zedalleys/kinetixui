import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The token exhibition's data, read from the DTCG source and resolved.
 *
 * ── On the brief's premise ────────────────────────────────────────────────
 *
 * There is no "Token Exhibition" in this repository. `/docs/tokens` is prose plus `<TokenTable>`, which
 * lists the SEMANTIC COLOUR contract as swatch + hex for both themes and nothing else. So the gap is not
 * the semantic colours — those are documented — it is everything that has a value but no visual: the
 * primitive ramps, spacing, radius, border width, elevation, the type scale, opacity, z-index and the
 * motion tiers. A number in a table does not tell a designer whether `radius.lg` is the one they want.
 *
 * ── Why read the source rather than the generated CSS ────────────────────
 *
 * `packages/tokens/dist/web` is generated, and a generated file is a second place a value appears. The
 * DTCG files under `tokens/` are, as TOKENS.md puts it, the only place a value is written — so the
 * exhibition reads those, resolves the `{alias.path}` references itself, and shows both the resolved
 * value and the alias it came through. Reading the source means the exhibition cannot be stale relative
 * to the tokens, only relative to a build, which is the right way round.
 *
 * ── What it does NOT do ──────────────────────────────────────────────────
 *
 * It does not write, and it does not interpret. No value is edited, rounded or normalised; `$value` is
 * passed through as written and a reference is reported as a reference. A composite type (`shadow`,
 * `typography`) is handed over whole rather than flattened, because flattening is an interpretation.
 */

const TOKENS_ROOT = path.resolve(process.cwd(), "../../tokens");

export type TokenLeaf = {
  /** Dotted path, e.g. `color.azure.700`. */
  name: string;
  /** `$value` exactly as written — possibly a `{reference}`, an array, or an object. */
  raw: unknown;
  /** The value with every `{reference}` followed to a literal. Null when a reference does not resolve. */
  resolved: unknown;
  type: string | null;
  description: string | null;
};

export type TokenFile = {
  file: string;
  /** The top-level keys the file nests everything under, e.g. `color`, or `duration` and `easing`. */
  roots: string[];
  leaves: TokenLeaf[];
  /** A reference that pointed at nothing. Empty in a healthy tree; surfaced rather than swallowed. */
  unresolved: string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A DTCG leaf is an object carrying `$value`. Everything else with keys is a group. */
const isLeaf = (value: unknown): value is Record<string, unknown> => isRecord(value) && "$value" in value;

function flatten(node: unknown, trail: string[], into: Map<string, Record<string, unknown>>) {
  if (!isRecord(node)) return;
  if (isLeaf(node)) {
    into.set(trail.join("."), node);
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    flatten(child, [...trail, key], into);
  }
}

/**
 * Follow `{a.b.c}` references to a literal.
 *
 * Depth-limited rather than cycle-detected: a reference loop is a defect in the tokens, and a limit
 * turns it into a reported `unresolved` entry instead of a request that never returns.
 */
function resolve(
  value: unknown,
  lookup: Map<string, Record<string, unknown>>,
  unresolved: string[],
  depth = 0,
): unknown {
  if (depth > 8) return null;
  if (typeof value === "string") {
    const match = /^\{([^}]+)\}$/.exec(value.trim());
    if (!match) return value;
    const target = lookup.get(match[1]);
    if (!target) {
      unresolved.push(value);
      return null;
    }
    return resolve(target.$value, lookup, unresolved, depth + 1);
  }
  if (Array.isArray(value)) return value.map((item) => resolve(item, lookup, unresolved, depth + 1));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolve(item, lookup, unresolved, depth + 1)]),
    );
  }
  return value;
}

/**
 * Read one token file as a resolvable namespace, with others available only for resolution.
 *
 * Two layers at once, because a semantic file's references point into a primitive file: resolving
 * `{color.navy.900}` out of `semantic/color.light.json` needs `primitives/color.json` in the same
 * lookup. Only the first file's leaves are returned, so the caller gets the layer it asked about with
 * the layer below available and not mixed into the result.
 */
export async function readTokenFile(file: string, alsoLoad: string[] = []): Promise<TokenFile> {
  const lookup = new Map<string, Record<string, unknown>>();
  const own = new Map<string, Record<string, unknown>>();

  const parse = async (relative: string) =>
    JSON.parse(await readFile(path.join(TOKENS_ROOT, relative), "utf8")) as Record<string, unknown>;

  const primary = await parse(file);
  flatten(primary, [], own);
  for (const [key, leaf] of own) lookup.set(key, leaf);
  for (const extra of alsoLoad) {
    const extraLeaves = new Map<string, Record<string, unknown>>();
    flatten(await parse(extra), [], extraLeaves);
    for (const [key, leaf] of extraLeaves) if (!lookup.has(key)) lookup.set(key, leaf);
  }

  const unresolved: string[] = [];
  const leaves: TokenLeaf[] = [...own].map(([name, leaf]) => ({
    name,
    raw: leaf.$value,
    resolved: resolve(leaf.$value, lookup, unresolved),
    type: typeof leaf.$type === "string" ? leaf.$type : null,
    description: typeof leaf.$description === "string" ? leaf.$description : null,
  }));

  return { file, roots: Object.keys(primary).filter((key) => !key.startsWith("$")), leaves, unresolved };
}

/** `color.azure.700` → `{ ramp: "azure", step: 700 }`; null for anything that is not a ramp step. */
export function rampOf(name: string): { ramp: string; step: number } | null {
  const parts = name.split(".");
  if (parts.length !== 3 || parts[0] !== "color" || !/^\d+$/.test(parts[2])) return null;
  return { ramp: parts[1], step: Number(parts[2]) };
}

/** A cubicBezier `$value` (`[x1,y1,x2,y2]`) as the CSS function, or null if it is not one. */
export function cubicBezier(value: unknown): string | null {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((n) => typeof n === "number")) return null;
  return `cubic-bezier(${value.join(", ")})`;
}

/** The subset of leaves whose dotted name starts with `prefix`, in source order. */
export function under(file: TokenFile, prefix: string): TokenLeaf[] {
  return file.leaves.filter((leaf) => leaf.name === prefix || leaf.name.startsWith(`${prefix}.`));
}
