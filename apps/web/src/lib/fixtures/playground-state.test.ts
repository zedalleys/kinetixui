/**
 * The printed example is a claim about the library's API, and it is the one claim on this page a
 * reader acts on by pasting it. These are the assertions that make a false one fail rather than render.
 *
 * Both defects held here were found by review on the live fixture:
 *
 *   THE TAG WAS DERIVED FROM THE LABEL. `entry.label.replace(/\s+/g, "")` turns "Number input" into
 *   `Numberinput` and "Radio group" into `Radiogroup`. Neither is an export, so the snippet does not
 *   compile — and nothing failed, because a string is a string.
 *
 *   THE PROP WAS PUT ON THE WRONG SYMBOL. `motion` belongs to `TabsList` and `side` to `SheetContent`.
 *   Printed on `Tabs` and `Sheet` they are props React drops in silence, so the copied example renders
 *   the component without the thing the reader selected.
 *
 * Each check is paired with the superseded expression as its negative control, so a pass means the
 * defect is absent rather than that the assertion cannot see it.
 */
import { describe, expect, it } from "vitest";
import * as library from "@kinetixui/ui";
import { ENTRY_BY_SLUG, PLAYGROUND_ENTRIES } from "./playground-catalogue";
import { COMPOSITION_SYMBOLS, initialState, printExample } from "./playground-state";
import { parseVariants } from "./variant-source";
import { readFileSync } from "node:fs";
import path from "node:path";

const UI_SOURCE = path.resolve(__dirname, "../../../../../packages/ui/src/components");
const exported = new Set(Object.keys(library));

/** The state the panel opens on, which is the state the first printed example is printed from. */
const opening = (slug: string) => {
  const entry = ENTRY_BY_SLUG.get(slug);
  if (!entry) throw new Error(`no catalogue entry for ${slug}`);
  const groups = entry.variantSource
    ? parseVariants(readFileSync(path.join(UI_SOURCE, `${entry.variantSource}.tsx`), "utf8"))
    : [];
  return { entry, state: initialState(entry, groups) };
};

/** `<Tag` — every element the printed example opens. */
const tagsIn = (example: string) => [...example.matchAll(/<([A-Za-z][\w.]*)/g)].map((match) => match[1]);

describe("printed example", () => {
  it("every declared symbol and target is exported by the built library", () => {
    const missing: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      if (!exported.has(entry.symbol)) missing.push(`${entry.slug}.symbol=${entry.symbol}`);
      if (entry.variantTarget && !exported.has(entry.variantTarget)) {
        missing.push(`${entry.slug}.variantTarget=${entry.variantTarget}`);
      }
      for (const control of [...(entry.flags ?? []), ...(entry.numbers ?? []), ...(entry.choices ?? [])]) {
        if (control.target && !exported.has(control.target)) {
          missing.push(`${entry.slug}.${control.prop}.target=${control.target}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("every symbol a composition template names is exported too", () => {
    const missing: string[] = [];
    for (const [slug, symbols] of Object.entries(COMPOSITION_SYMBOLS)) {
      for (const symbol of symbols) if (!exported.has(symbol)) missing.push(`${slug}:${symbol}`);
    }
    expect(missing).toEqual([]);
    expect(Object.keys(COMPOSITION_SYMBOLS).length).toBeGreaterThan(0);
  });

  it("opens every example with a real export, never with the label's spaces removed", () => {
    const unresolvable: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      const { state } = opening(entry.slug);
      for (const tag of tagsIn(printExample(entry, state))) {
        if (!exported.has(tag)) unresolvable.push(`${entry.slug}: <${tag}>`);
      }
    }
    expect(unresolvable).toEqual([]);
  });

  it("negative control: the superseded tag expression is not an export for two entries", () => {
    // The exact expression the printer used, run over the catalogue it ran over.
    const derived = PLAYGROUND_ENTRIES.map((entry) => entry.label.replace(/\s+/g, ""));
    const broken = derived.filter((tag) => !exported.has(tag));
    expect(broken.sort()).toEqual(["Numberinput", "Radiogroup"]);
    // And the declarations that replaced it name the exports those two labels were standing in for.
    expect(ENTRY_BY_SLUG.get("number-input")?.symbol).toBe("NumberInput");
    expect(ENTRY_BY_SLUG.get("radio-group")?.symbol).toBe("RadioGroup");
  });

  it("puts a composite's prop on the component that takes it", () => {
    const tabs = opening("tabs");
    const tabsExample = printExample(tabs.entry, tabs.state);
    expect(tabsExample).toMatch(/<TabsList motion="classic"/);
    expect(tabsExample, "`motion` is not a Tabs prop").not.toMatch(/<Tabs\b[^>]*\bmotion=/);

    const sheet = opening("sheet");
    const sheetExample = printExample(sheet.entry, { ...sheet.state, variants: { side: "end" } });
    expect(sheetExample).toMatch(/<SheetContent side="end"/);
    expect(sheetExample, "`side` is not a Sheet prop").not.toMatch(/<Sheet\b[^>]*\bside=/);
  });

  it("negative control: with the targets dropped, both props land on the root", () => {
    // The catalogue as it was: no `target`, no `variantTarget`.
    const tabs = opening("tabs");
    const flat = {
      ...tabs.entry,
      choices: tabs.entry.choices?.map((choice) => ({ ...choice, target: undefined })),
    };
    expect(printExample(flat, tabs.state)).toMatch(/<Tabs\b[^>]*\bmotion=/);

    const sheet = opening("sheet");
    const flatSheet = { ...sheet.entry, variantTarget: undefined };
    expect(printExample(flatSheet, { ...sheet.state, variants: { side: "end" } })).toMatch(/<Sheet side="end"/);
  });

  it("prints no prop the catalogue declares on a symbol the example never opens", () => {
    const orphaned: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      const { state } = opening(entry.slug);
      const example = printExample(entry, state);
      const tags = new Set(tagsIn(example));
      const targets = [
        entry.variantTarget,
        ...[...(entry.flags ?? []), ...(entry.numbers ?? []), ...(entry.choices ?? [])].map((c) => c.target),
      ].filter((target): target is string => Boolean(target));
      for (const target of targets) if (!tags.has(target)) orphaned.push(`${entry.slug}: ${target}`);
    }
    expect(orphaned).toEqual([]);
  });

  it("still omits a false flag and still prints the component's own default variant", () => {
    const button = opening("button");
    const off = printExample(button.entry, button.state);
    expect(off, "a disabled={false} is not what a developer writes").not.toContain("disabled");
    expect(off).toContain("<Button");
    expect(off).toContain('variant="Primary"');
    const on = printExample(button.entry, { ...button.state, flags: { disabled: true } });
    expect(on).toContain("disabled");
  });
});
