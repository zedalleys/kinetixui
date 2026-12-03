import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The playground's variant controls, read from the component's own source.
 *
 * ── Why not a hand-written control schema ──────────────────────────────────
 *
 * A playground's whole value is that the options it offers are the options the component has. A
 * transcribed list is a second copy of an enumeration, and the failure mode is not that it goes stale
 * quietly — it is that a reader selects `variant="primary"`, sees a button that looks right because
 * `cva` fell back to its default, and concludes a variant exists that does not. Button's variants are
 * capitalised (`Primary`), Badge's are not (`default`); a schema written from memory gets that wrong
 * and nothing in the rendered result says so.
 *
 * So the options are parsed out of `packages/ui/src/components/<slug>.tsx` at request time. There is no
 * generated artifact to regenerate, no fixed point to hold, and no state in which the controls disagree
 * with the library: the file on disk IS the schema. This is affordable precisely because the playground
 * is one development-only page — the same reasoning that makes an iframe affordable here and not on 98
 * static component pages.
 *
 * ── What it does and does not extract ──────────────────────────────────────
 *
 * It reads the FIRST `cva(...)` call's `variants` block and its `defaultVariants`, which is the one
 * convention every variant-bearing component in `packages/ui` follows. It does NOT read:
 *
 *   • `compoundVariants` — those are consequences of a selection, not selections.
 *   • boolean props (`disabled`, `loading`, `checked`) — not in the `cva` map; the catalogue declares
 *     those explicitly and `playground-catalogue.test.ts` asserts each declared prop name appears in
 *     the component's own props interface.
 *   • a second `cva` in the same file (Empty, Input Group and others have more than one) — only the
 *     first is read, and the catalogue records which element that first one styles.
 *
 * A component whose source has no `cva` returns no variant groups rather than an error: Checkbox,
 * Switch and Progress are genuinely variant-free, and a playground that invented a `size` for them
 * would be describing a component that does not exist.
 */

export type VariantGroup = {
  /** The prop name, e.g. `variant`, `size`, `state`, `corners`. */
  prop: string;
  /** Every option the source enumerates, in source order. */
  options: string[];
  /** The option `defaultVariants` names, when it names one. */
  initial: string | null;
};

/** The repository root, reached from `apps/web` at runtime. `process.cwd()` is the Next app directory. */
function componentPath(slug: string): string {
  return path.resolve(process.cwd(), "../../packages/ui/src/components", `${slug}.tsx`);
}

/**
 * The substring from `open` to its matching close, exclusive of both.
 * A depth counter rather than a regular expression, because a variant body nests braces three deep and
 * the shortest-match regex that looks correct stops at the first inner `}`.
 */
function balanced(source: string, from: number): { body: string; end: number } | null {
  const open = source.indexOf("{", from);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return { body: source.slice(open + 1, i), end: i };
    }
  }
  return null;
}

/**
 * The index just past the value starting at `from` — the next `,` or `}` that is not inside a nested
 * brace, bracket or quote.
 *
 * Structure, not lines. The first version of this stepped to the end of the line instead, which is
 * correct for every multi-line variant map in the library and wrong for the one written on a single
 * line: Input Group's is `variants: { align: { start: "ps-3", end: "pe-3" } }`, and a line-based skip
 * read `start` and then jumped over `end`, reporting a one-option group. A group with one option is the
 * visible symptom of this class of miss, which is why `playground-catalogue.test.ts` asserts that no
 * catalogue entry offers a variant control with fewer than two options.
 */
function endOfValue(body: string, from: number): number {
  let depth = 0;
  for (let i = from; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "{" || ch === "[") depth += 1;
    else if (ch === "}" || ch === "]") {
      if (depth === 0) return i;
      depth -= 1;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      i += 1;
      while (i < body.length && body[i] !== ch) i += body[i] === "\\" ? 2 : 1;
    } else if (ch === "," && depth === 0) return i + 1;
  }
  return body.length;
}

/**
 * Keys declared at the top level of `body`, with the span each one's value occupies.
 *
 * Scanning forward and SKIPPING each brace-delimited value is what makes "top level" mean it: a naive
 * line-start scan over the `variants` block returns the group names and their option names mixed
 * together, because an option is at the start of a line too, only indented further. Indentation is not
 * structure, so the parser does not read it as structure.
 */
function topLevelKeys(body: string): { key: string; at: number; nested: boolean }[] {
  const keys: { key: string; at: number; nested: boolean }[] = [];
  const pattern = /(?:"([^"]+)"|([A-Za-z_$][\w$]*))[ \t]*:/g;
  let cursor = 0;
  while (cursor < body.length) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(body);
    if (!match) break;
    const after = body.slice(match.index + match[0].length);
    const nextGlyph = after.match(/^\s*(.)/);
    const nested = nextGlyph?.[1] === "{";
    keys.push({ key: match[1] ?? match[2], at: match.index, nested });
    if (nested) {
      const value = balanced(body, match.index + match[0].length);
      cursor = value ? value.end + 1 : match.index + match[0].length;
    } else {
      cursor = endOfValue(body, match.index + match[0].length);
    }
  }
  return keys;
}

/**
 * `source` reduced to its STRUCTURE: comments removed, and every string literal's interior replaced
 * by spaces of the same length, so offsets still index the original.
 *
 * This is not tidiness, it is correctness, and the parser was wrong without it. Button's variant map is
 * commented line by line — `// rest = --primary; hover/active dim it via opacity` — and a comment
 * contains colons, so a key scanner reads prose as structure. Parsing Button before this existed
 * returned sixteen `variant` options, six of which were the words `taste`, `light`, `hover` and
 * `check`. A playground offering `variant="taste"` is exactly the invented API the whole
 * parse-the-source approach exists to rule out, so the input is normalised before a key is looked for.
 *
 * A character walk rather than a regular expression because a class string may hold `/` (`bg-action/90`)
 * and a comment may hold a quote; only a scanner that knows which state it is in gets both right.
 */
function skeleton(source: string, blankLiterals = true): string {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      i = end < 0 ? source.length : end;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end < 0 ? source.length : end + 2;
      // A block comment is replaced by a space so two adjacent tokens do not fuse.
      out += " ";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < source.length) {
        const inside = source[i];
        if (inside === "\\") {
          out += "  ";
          i += 2;
          continue;
        }
        if (inside === quote) {
          out += quote;
          i += 1;
          break;
        }
        // The interior is blanked, not kept: a Tailwind class string holds both `hover:` and `]`, and a
        // key scanner reading those as a key and an array terminator is how Button first parsed eleven
        // `variant` options — `Primary, hover, Secondary, hover, …` — out of six real ones. A space per
        // character keeps every later offset identical to the real source, so `defaultVariants` can
        // still be read from the unblanked copy at the same index.
        out += blankLiterals || inside === "\n" ? (inside === "\n" ? "\n" : " ") : inside;
        i += 1;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function parseVariants(input: string): VariantGroup[] {
  const source = skeleton(input);
  // Defaults are read from a copy whose literals survive; blanking keeps every offset identical, so the
  // two copies index the same positions and `defaultVariants` can be found at the same place in either.
  const literals = skeleton(input, false);
  const variantsAt = source.indexOf("variants: {");
  if (variantsAt < 0) return [];
  const block = balanced(source, variantsAt);
  if (!block) return [];

  const defaults = new Map<string, string>();
  const defaultsAt = source.indexOf("defaultVariants:");
  if (defaultsAt >= 0) {
    const defaultsBlock = balanced(literals, defaultsAt);
    if (defaultsBlock) {
      for (const pair of defaultsBlock.body.matchAll(
        /(?:"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*"([^"]*)"/g,
      )) {
        defaults.set(pair[1] ?? pair[2], pair[3]);
      }
    }
  }

  const groups: VariantGroup[] = [];
  for (const { key, at, nested } of topLevelKeys(block.body)) {
    if (!nested) continue;
    const inner = balanced(block.body, at);
    if (!inner) continue;
    const options = topLevelKeys(inner.body).map((entry) => entry.key);
    if (!options.length) continue;
    groups.push({ prop: key, options, initial: defaults.get(key) ?? null });
  }
  return groups;
}

/** The variant groups of one catalogue slug, or `[]` when the component has no `cva`. */
export async function readVariantGroups(slug: string): Promise<VariantGroup[]> {
  try {
    return parseVariants(await readFile(componentPath(slug), "utf8"));
  } catch {
    return [];
  }
}
