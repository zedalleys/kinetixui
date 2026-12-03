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
 */
export function printExample(entry: PlaygroundEntry, state: SpecimenState): string {
  const attributes: string[] = [];
  for (const [prop, value] of Object.entries(state.variants)) attributes.push(`${prop}="${value}"`);
  for (const choice of entry.choices ?? []) {
    if (choice.origin === "composition") continue;
    const value = state.choices[choice.prop];
    if (value === undefined) continue;
    if (value === "true" || value === "false") attributes.push(`${choice.prop}={${value}}`);
    else attributes.push(`${choice.prop}="${value}"`);
  }
  for (const number of entry.numbers ?? []) {
    if (number.origin === "composition") continue;
    const value = state.numbers[number.prop];
    if (value !== undefined) attributes.push(`${number.prop}={${value}}`);
  }
  for (const flag of entry.flags ?? []) {
    if (flag.origin === "composition") continue;
    if (state.flags[flag.prop]) attributes.push(flag.prop);
  }

  const tag = entry.label.replace(/\s+/g, "");
  const composed = (entry.flags ?? []).some((flag) => flag.origin === "composition" && state.flags[flag.prop]);
  const header = composed || (entry.numbers ?? []).some((n) => n.origin === "composition")
    ? `// Composed in the fixture; the props below are the component's own.\n`
    : "";

  if (!attributes.length) return `${header}<${tag} />`;
  if (attributes.join(" ").length <= 54) return `${header}<${tag} ${attributes.join(" ")} />`;
  return `${header}<${tag}\n${attributes.map((a) => `  ${a}`).join("\n")}\n/>`;
}
