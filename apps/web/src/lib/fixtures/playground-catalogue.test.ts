import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../../../../../components.manifest.json";
import { ENTRY_BY_SLUG, GROUP_ORDER, PLAYGROUND_ENTRIES, type PlaygroundEntry } from "./playground-catalogue";
import { TABS_MOTION } from "@kinetixui/ui";
import { parseVariants } from "./variant-source";

/**
 * The playground's controls are claims about the library's API. These are the assertions that make a
 * false claim fail rather than render.
 *
 * The one failure mode worth building a suite around: a control that offers a prop or an option the
 * component does not have. It does not throw — React drops an unknown prop and `cva` falls back to its
 * default — so the reader sees a plausible result and believes an API that is not there. Every check
 * below exists to turn that silent outcome into a red test.
 */

const UI_SOURCE = path.resolve(__dirname, "../../../../../packages/ui/src/components");
const read = (slug: string) => readFileSync(path.join(UI_SOURCE, `${slug}.tsx`), "utf8");
const registry = manifest.components as Record<string, unknown>;

/** `source` with its line and block comments removed, so prose cannot satisfy a structural assertion. */
function structureOf(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/** True when `prop` occurs as a bare identifier — not as part of `aria-prop`, `propName` or `onProp`. */
function namesProp(source: string, prop: string): boolean {
  return new RegExp(`(?<![\\w-])${prop}(?![\\w-])`).test(source);
}

describe("playground catalogue", () => {
  it("names only slugs the component registry has", () => {
    const unknown = PLAYGROUND_ENTRIES.filter((entry) => !(entry.slug in registry)).map((e) => e.slug);
    expect(unknown).toEqual([]);
  });

  it("covers every declared group and declares no empty one", () => {
    const used = new Set(PLAYGROUND_ENTRIES.map((entry) => entry.group));
    expect([...used].sort()).toEqual([...GROUP_ORDER].sort());
  });

  it("holds no duplicate slug", () => {
    const slugs = PLAYGROUND_ENTRIES.map((entry) => entry.slug);
    expect(slugs.length).toBe(new Set(slugs).size);
  });

  /**
   * A component's `cva` is read, not transcribed, so this does not compare option lists. What it does
   * check is that every entry claiming a `variantSource` has one with variants — an entry pointing at a
   * file with no `cva` would render a variant panel with nothing in it and read as a component that
   * lost its variants.
   */
  it("every declared variantSource actually carries cva variants", () => {
    const empty: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      if (!entry.variantSource) continue;
      if (!parseVariants(read(entry.variantSource)).length) empty.push(entry.slug);
    }
    expect(empty).toEqual([]);
  });

  /**
   * A one-option variant group is the visible symptom of a parser miss — it is how Input Group's
   * single-line `variants: { align: { start, end } }` showed up before the value skip became structural.
   */
  it("no parsed variant group collapses to a single option", () => {
    const collapsed: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      if (!entry.variantSource) continue;
      for (const group of parseVariants(read(entry.variantSource))) {
        if (group.options.length < 2) collapsed.push(`${entry.slug}.${group.prop}`);
      }
    }
    expect(collapsed).toEqual([]);
  });

  it("no parsed option is anything but an identifier or kebab token", () => {
    const odd: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      if (!entry.variantSource) continue;
      for (const group of parseVariants(read(entry.variantSource))) {
        for (const option of group.options) {
          if (!/^[A-Za-z][\w-]*$/.test(option)) odd.push(`${entry.slug}.${group.prop}=${option}`);
        }
      }
    }
    expect(odd).toEqual([]);
  });

  const declared = (entry: PlaygroundEntry) => [
    ...(entry.flags ?? []),
    ...(entry.numbers ?? []),
    ...(entry.choices ?? []),
  ];

  /**
   * The hardening this check needed, and why.
   *
   * It first searched the raw source for `\bprop\b`. `Toggle.pressed` passed that — not because Toggle
   * names the prop (Radix's Root owns it) but because `\b` sits happily inside `aria-pressed`, in a
   * COMMENT. A check that passes for the wrong reason is worse than no check, so two things changed:
   * comments are stripped first, and the boundary excludes `-` so a hyphenated attribute cannot stand in
   * for a prop name. `toggle.pressed` is now declared `passthrough`, which is what it is.
   */
  it("every control marked `own` names a prop the component's own source writes", () => {
    const missing: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      const source = structureOf(read(entry.slug));
      for (const control of declared(entry)) {
        if (control.origin !== "own") continue;
        if (!namesProp(source, control.prop)) missing.push(`${entry.slug}.${control.prop}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("rejects a prop name that only occurs inside a hyphenated attribute or a comment", () => {
    // The exact text that made the weaker check pass.
    const source = structureOf(`
      /** \`aria-pressed\` and \`data-state\` change at once; only the paint interpolates. */
      const Toggle = React.forwardRef((({ className, variant, size, ...props }, ref) => null));
    `);
    expect(namesProp(source, "pressed")).toBe(false);
    expect(namesProp(source, "variant")).toBe(true);
  });

  /**
   * A passthrough prop is real but invisible in our file, so the assertion moves to the mechanism that
   * makes it real: the component must spread the rest of its props onto something.
   */
  it("every control marked `passthrough` belongs to a component that spreads its rest props", () => {
    const notSpread: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      if (!declared(entry).some((control) => control.origin === "passthrough")) continue;
      if (!/\{\s*\.\.\.props\s*\}/.test(read(entry.slug))) notSpread.push(entry.slug);
    }
    expect(notSpread).toEqual([]);
  });

  /**
   * The assertion that keeps the panel honest in the other direction. A "composition" control is the
   * stage building something different, not a prop; if the component turns out to name it after all,
   * the label is wrong and the reader is being told a composition is an API.
   */
  it("no control marked `composition` collides with a prop the component names", () => {
    const collides: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      const source = read(entry.slug);
      for (const control of declared(entry)) {
        if (control.origin !== "composition") continue;
        if (new RegExp(`\\b${control.prop}\\?:`).test(source)) collides.push(`${entry.slug}.${control.prop}`);
      }
    }
    expect(collides).toEqual([]);
  });

  it("every choice control's initial value is one of its options", () => {
    const bad: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      for (const choice of entry.choices ?? []) {
        if (!choice.options.includes(choice.initial)) bad.push(`${entry.slug}.${choice.prop}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("every number control's initial value is inside its own range", () => {
    const bad: string[] = [];
    for (const entry of PLAYGROUND_ENTRIES) {
      for (const number of entry.numbers ?? []) {
        if (number.initial < number.min || number.initial > number.max) bad.push(`${entry.slug}.${number.prop}`);
      }
    }
    expect(bad).toEqual([]);
  });

  /**
   * The one option list the catalogue writes out rather than reads. It cannot be imported into the
   * catalogue module (see the comment there), so the equality it would have had is asserted here.
   */
  it("the Tabs motion options are exactly the library's TABS_MOTION", () => {
    const control = ENTRY_BY_SLUG.get("tabs")?.choices?.find((choice) => choice.prop === "motion");
    expect(control?.options).toEqual([...TABS_MOTION]);
  });

  it("every entry says what the reader is looking at", () => {
    for (const entry of PLAYGROUND_ENTRIES) {
      expect(entry.summary.length, entry.slug).toBeGreaterThan(20);
    }
  });
});

describe("variant source parser", () => {
  /**
   * The two defects this parser actually had, kept as cases so neither can come back: a commented
   * variant map leaking prose into the option list, and a single-line map losing every option after the
   * first.
   */
  it("does not read a comment as a variant option", () => {
    const groups = parseVariants(`
      const v = cva("base", {
        variants: {
          variant: {
            // rest = --primary; hover/active dim it via opacity so it works in BOTH themes.
            Primary: "bg-action",
            /* taste: not a key */
            Secondary: "bg-secondary",
          },
        },
        defaultVariants: { variant: "Primary" },
      });
    `);
    expect(groups).toEqual([{ prop: "variant", options: ["Primary", "Secondary"], initial: "Primary" }]);
  });

  it("does not read a class string as structure", () => {
    const groups = parseVariants(`
      const v = cva("base", {
        variants: { variant: { only: "[&>svg]:absolute hover:bg-accent peer-focus:ring-1" } },
      });
    `);
    expect(groups).toEqual([{ prop: "variant", options: ["only"], initial: null }]);
  });

  it("reads every option of a single-line variant map", () => {
    const groups = parseVariants(`
      const v = cva("base", {
        variants: { align: { start: "ps-3", end: "pe-3" } },
        defaultVariants: { align: "start" },
      });
    `);
    expect(groups).toEqual([{ prop: "align", options: ["start", "end"], initial: "start" }]);
  });

  it("returns nothing for a component with no cva", () => {
    expect(parseVariants(`const Checkbox = React.forwardRef(() => null);`)).toEqual([]);
  });
});
