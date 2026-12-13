import type { SpecimenState } from "@/components/fixtures/playground-specimen";
import type { PlaygroundEntry, VariantGroupsBySlug } from "./playground-types";

/**
 * The playground's state, its URL form, and the code it prints.
 *
 * One rule runs through all three: the object the controls write, the object the specimen spreads and
 * the object the example is printed from are the SAME object. A playground that prints an example from
 * a second description of its state can print an example that does not reproduce what is on screen,
 * and the reader has no way to tell. So there is one shape, and the printer is a pure function of it.
 */

export function initialState(entry: PlaygroundEntry, groups: VariantGroupsBySlug[string]): SpecimenState {
  const variants: Record<string, string> = {};
  for (const group of groups ?? []) {
    if (group.initial) variants[group.prop] = group.initial;
  }
  const flags: Record<string, boolean> = {};
  for (const flag of entry.flags ?? []) flags[flag.prop] = flag.initial ?? false;
  const numbers: Record<string, number> = {};
  for (const number of entry.numbers ?? []) numbers[number.prop] = number.initial;
  const choices: Record<string, string> = {};
  for (const choice of entry.choices ?? []) choices[choice.prop] = choice.initial;
  return { variants, flags, numbers, choices };
}

/** The state as one compact query value, so a stage URL opened directly shows what the panel shows. */
export function encodeState(state: SpecimenState): string {
  return encodeURIComponent(JSON.stringify(state));
}

export function decodeState(raw: string | undefined): SpecimenState {
  const empty: SpecimenState = { variants: {}, flags: {}, numbers: {}, choices: {} };
  if (!raw) return empty;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (!parsed || typeof parsed !== "object") return empty;
    const shape = parsed as Partial<SpecimenState>;
    return {
      variants: shape.variants ?? {},
      flags: shape.flags ?? {},
      numbers: shape.numbers ?? {},
      choices: shape.choices ?? {},
    };
  } catch {
    return empty;
  }
}

/**
 * The example, printed from the live state.
 *
 * It prints only what is set, and only as the specimen sets it. A `false` flag is omitted rather than
 * written `disabled={false}`, because that is what a developer would write; an initial variant IS
 * printed, because `cva`'s default is an implementation detail of the component and a reader copying
 * the line should get the thing they can see without having to know which value was the default.
 *
 * ── The defect this printer was rewritten for ─────────────────────────────
 *
 * It used to open the tag with `entry.label.replace(/\s+/g, "")` and put every prop on it. Two things
 * were wrong with that, and both produced a snippet the reader could not use:
 *
 *   THE TAG WAS NOT THE EXPORT. "Number input" printed `<Numberinput />` and "Radio group" printed
 *   `<Radiogroup />`. Neither is exported by `@kinetixui/ui`, so the copied line does not compile.
 *   The symbol is now declared per entry and asserted against the library's own exports.
 *
 *   THE PROP WAS NOT ON ITS COMPONENT. `motion` is a `TabsList` prop and `side` a `SheetContent` prop —
 *   the stage sets them there — but the printer wrote them on `Tabs` and `Sheet`, where React drops
 *   them silently. Attributes are now grouped by the symbol the catalogue says owns them.
 *
 * Nothing here decides placement: the catalogue declares it and the specimen performs it. This module
 * only reads the declaration, which is what keeps the three descriptions from drifting apart.
 */

/** The composed specimens, printed the way `playground-specimen.tsx` composes them. */
const COMPOSITIONS: Record<string, (attributes: (symbol: string) => string) => string> = {
  tabs: (attributes) => `<Tabs defaultValue="overview"${attributes("Tabs")}>
  <TabsList${attributes("TabsList")}>
    <TabsTrigger value="overview">Overview</TabsTrigger>
    <TabsTrigger value="activity">Activity</TabsTrigger>
    <TabsTrigger value="settings">Settings</TabsTrigger>
  </TabsList>
  <TabsContent value="overview">Overview panel</TabsContent>
</Tabs>`,
  sheet: (attributes) => `<Sheet${attributes("Sheet")}>
  <SheetTrigger asChild>
    <Button>Open sheet</Button>
  </SheetTrigger>
  <SheetContent${attributes("SheetContent")}>
    <SheetHeader>
      <SheetTitle>Filters</SheetTitle>
    </SheetHeader>
  </SheetContent>
</Sheet>`,
};

/**
 * Every symbol the compositions above name, so the suite can assert the library exports all of them —
 * the same guarantee `SNIPPET_SYMBOLS` gives the onboarding page's snippets.
 */
export const COMPOSITION_SYMBOLS: Record<string, string[]> = {
  tabs: ["Tabs", "TabsList", "TabsTrigger", "TabsContent"],
  sheet: ["Sheet", "SheetTrigger", "SheetContent", "SheetHeader", "SheetTitle", "Button"],
};

/** prop -> the symbol the catalogue says it is set on, root included. */
function attributesByTarget(entry: PlaygroundEntry, state: SpecimenState): Map<string, string[]> {
  const root = entry.symbol;
  const by = new Map<string, string[]>();
  const push = (target: string | undefined, attribute: string) => {
    const key = target ?? root;
    by.set(key, [...(by.get(key) ?? []), attribute]);
  };

  for (const [prop, value] of Object.entries(state.variants)) {
    push(entry.variantTarget, `${prop}="${value}"`);
  }
  for (const choice of entry.choices ?? []) {
    if (choice.origin === "composition") continue;
    const value = state.choices[choice.prop];
    if (value === undefined) continue;
    if (value === "true" || value === "false") push(choice.target, `${choice.prop}={${value}}`);
    else push(choice.target, `${choice.prop}="${value}"`);
  }
  for (const number of entry.numbers ?? []) {
    if (number.origin === "composition") continue;
    const value = state.numbers[number.prop];
    if (value !== undefined) push(number.target, `${number.prop}={${value}}`);
  }
  for (const flag of entry.flags ?? []) {
    if (flag.origin === "composition") continue;
    if (state.flags[flag.prop]) push(flag.target, flag.prop);
  }
  return by;
}

export function printExample(entry: PlaygroundEntry, state: SpecimenState): string {
  const by = attributesByTarget(entry, state);
  const composed = (entry.flags ?? []).some((flag) => flag.origin === "composition" && state.flags[flag.prop]);
  const header = composed || (entry.numbers ?? []).some((n) => n.origin === "composition")
    ? `// Composed in the fixture; the props below are the component's own.\n`
    : "";

  const composition = COMPOSITIONS[entry.slug];
  if (composition) {
    const inline = (symbol: string) => {
      const attributes = by.get(symbol) ?? [];
      return attributes.length ? ` ${attributes.join(" ")}` : "";
    };
    return `${header}${composition(inline)}`;
  }

  const attributes = by.get(entry.symbol) ?? [];
  // A prop declared on another symbol with no composition to put it in is still printed, nested, rather
  // than dropped: a missing prop reads as a component that does not take it.
  const nested = [...by.entries()].filter(([symbol]) => symbol !== entry.symbol);
  if (nested.length) {
    const children = nested.map(([symbol, own]) => `  <${symbol} ${own.join(" ")} />`).join("\n");
    const open = attributes.length ? `<${entry.symbol} ${attributes.join(" ")}>` : `<${entry.symbol}>`;
    return `${header}${open}\n${children}\n</${entry.symbol}>`;
  }

  if (!attributes.length) return `${header}<${entry.symbol} />`;
  if (attributes.join(" ").length <= 54) return `${header}<${entry.symbol} ${attributes.join(" ")} />`;
  return `${header}<${entry.symbol}\n${attributes.map((a) => `  ${a}`).join("\n")}\n/>`;
}
