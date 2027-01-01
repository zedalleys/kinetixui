/**
 * capability.ts — what a generated application can actually be made of, derived and never restated.
 *
 * A1 measured the cause of the five refusals, and it is not a refusal at all: `mockProvider.propose`
 * reads `catalogue.blocks` and emits `kind: "block"` for every section it plans (blueprint.mjs:79-115).
 * The Studio v2 model has no block node kind, so a document it produces can never be exported, for
 * any brief, deterministically. The request and the exportable surface were simply never introduced
 * to each other.
 *
 * So this file is the introduction. Everything in it is read out of `ADAPTERS` and the block
 * composition table, because a hand-written capability list is a promise that drifts the day a
 * component is added — and a capability description that overstates what can be built is the exact
 * failure M5.53 asks to end: "Manifest declarations must never exceed verified implementation
 * evidence."
 */
import { ADAPTERS, validateProps, type Control } from "../create-studio/registry";
import { EXPORTABLE_REFS } from "./adapter";
import { BLOCK_COMPOSITIONS, COMPOSABLE_BLOCKS, NOT_COMPOSABLE } from "./blocks";

export type PropertyCapability = {
  name: string;
  type: Control["type"];
  values?: readonly string[];
  min?: number;
  max?: number;
  required: boolean;
  default: string | number | boolean | null;
};

export type RefCapability = {
  ref: string;
  label: string;
  /** Whether it may hold children. A non-container with children is a request this cannot satisfy. */
  container: boolean;
  properties: PropertyCapability[];
};

export type UnsupportedCapability = { subject: string; reason: string };

export type BlockCapability = {
  id: string;
  status: "composable" | "not-composable";
  /** For a composable block, the refs its expansion produces. Empty otherwise. */
  composedOf: string[];
  /** What the expansion cannot reproduce, or why it cannot be composed at all. */
  notes: string[];
  industries: string[];
};

export type ExportCapability = {
  /** Where the surface comes from, so a reader can check it rather than trust it. */
  source: string;
  components: RefCapability[];
  layouts: RefCapability[];
  blocks: BlockCapability[];
  /** Interaction contracts the exported application can express. */
  interactions: { supported: string[]; reason: string };
  /** Export targets, and which of them this adapter actually emits. */
  platforms: { target: string; emitted: boolean; reason: string }[];
  unsupported: UnsupportedCapability[];
};

function describeRef(ref: string): RefCapability {
  const adapter = ADAPTERS[ref];
  const properties = Object.entries(adapter.controls).map(([name, control]) => ({
    name,
    type: control.type,
    ...(control.values ? { values: control.values } : {}),
    ...(control.min !== undefined ? { min: control.min } : {}),
    ...(control.max !== undefined ? { max: control.max } : {}),
    // Required is PROBED from validateProps, not read from a list. See deriveRequired below.
    required: deriveRequired(ref).includes(name),
    default: (adapter.defaults[name] ?? null) as string | number | boolean | null,
  }));
  return { ref, label: adapter.label, container: adapter.container, properties };
}

/**
 * Which properties are required, asked of `validateProps` rather than remembered.
 *
 * This replaced a hand-written list, and the reason is worth keeping: M5.53 shipped its two halves
 * on separate branches, one of which added six accessible-name rules to `validateProps` while the
 * other held the list of which properties were required. Each half passed its own suite. Joining
 * them failed immediately — `component:Alert.title: capability says required=false, validateProps
 * says true` — which is the "separate incompatible allowlists" failure M5.54 A3 names, caught by a
 * test rather than by a reader.
 *
 * So the capability no longer keeps a second list. It probes: set each text property to whitespace
 * and see whether the registry's own validator objects. A rule added to `validateProps` is therefore
 * in the capability the moment it exists, with nothing to update.
 */
const PROBE = "   ";
const requiredCache = new Map<string, readonly string[]>();
export function deriveRequired(ref: string): readonly string[] {
  const cached = requiredCache.get(ref);
  if (cached) return cached;
  const out: string[] = [];
  for (const [name, control] of Object.entries(ADAPTERS[ref].controls))
    if (control.type === "text" && validateProps(ref, { [name]: PROBE }).length > 0) out.push(name);
  const frozen = Object.freeze(out);
  requiredCache.set(ref, frozen);
  return frozen;
}

/**
 * The same facts, DECLARED, so that a change to the registry's rules is noticed rather than merely
 * absorbed. `capability.test.ts` asserts the declaration equals the probe: the probe keeps the
 * capability correct, and the declaration keeps the change deliberate. One of the two has to be
 * written down for anyone to notice an accessible-name rule disappearing.
 */
export const REQUIRED_PROPS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "component:Alert": ["title"],
  "component:AmountDisplay": ["value"],
  "component:PriceBreakdown": ["firstLabel", "firstValue", "totalLabel", "totalValue"],
  "component:ReferenceCode": ["label", "value"],
  "component:ResultState": ["title"],
  "component:Avatar": ["fallback"],
  "component:DescriptionList": ["firstTerm", "firstDetail"],
  "component:Input": ["label"],
  "component:Metric": ["label", "value"],
  "component:Progress": ["label"],
  "component:Switch": ["label"],
  "component:Tabs": ["firstLabel", "secondLabel"],
  "layout:section": ["name"],
});

export function exportCapability(): ExportCapability {
  const refs = [...EXPORTABLE_REFS];
  return {
    source: "ADAPTERS in apps/web/src/lib/create-studio/registry.ts, filtered to what the recovered exporter emits",
    components: refs.filter((r) => r.startsWith("component:")).map(describeRef),
    layouts: refs.filter((r) => r.startsWith("layout:")).map(describeRef),
    blocks: [
      ...BLOCK_COMPOSITIONS.map((composition) => ({
        id: composition.id,
        status: "composable" as const,
        composedOf: [...new Set(composition.nodes.map((spec) => spec.ref))].sort(),
        notes: [...composition.fidelity],
        industries: [...composition.industries],
      })),
      ...NOT_COMPOSABLE.map((entry) => ({
        id: entry.id, status: "not-composable" as const, composedOf: [], notes: [entry.reason], industries: [],
      })),
    ].sort((a, b) => a.id.localeCompare(b.id)),
    interactions: {
      supported: [],
      reason:
        "the recovered exporter emits static JSX with literal props and no state, handlers or effects, so no interaction contract can be expressed; a generated control renders and is reachable but does nothing",
    },
    platforms: [
      { target: "web-css", emitted: true, reason: "React source plus a CSS custom-property theme block" },
      { target: "swiftui", emitted: false, reason: "no SwiftUI emitter exists in this adapter; packages/create-theme exports a theme only" },
      { target: "compose", emitted: false, reason: "no Compose emitter exists in this adapter; packages/create-theme exports a theme only" },
      { target: "flutter", emitted: false, reason: "no Flutter emitter exists in this adapter; packages/create-theme exports a theme only" },
    ],
    unsupported: [
      { subject: "block:* (every canonical block as a node)", reason: "the Studio v2 model has no block node kind; assertDocument rejects one before any emitter runs" },
      { subject: "any component outside ADAPTERS", reason: "neither the Studio model nor the exporter has a mapping for it" },
      { subject: "interaction handlers, state, data fetching", reason: "the exporter emits literal props only" },
      { subject: "icons and images", reason: "no adapter property carries a node, so no icon or image slot can be filled" },
    ],
  };
}

/**
 * The accessible-name rules, as the quality engine's `NAME_RULES` keys them: by component NAME, with
 * a reason per property. The engine is a `.mjs` module and cannot import this file — `registry.ts`
 * imports JSON without import attributes, so plain Node cannot load it — so the rules exist in two
 * places and `contract.test.ts` binds them. They can no longer diverge silently, which is the part
 * that was actually broken: the engine's table covered Input and Tabs only, so it reported no
 * blocking finding on a document whose Alert had no title and whose Switch had no accessible name,
 * both of which `validateProps` rejects at export. Collapsing the two copies needs a shared
 * generated artifact, which is an owner decision and not taken here.
 */
export function accessibleNameRules(): Record<string, [string, string][]> {
  const out: Record<string, [string, string][]> = {};
  for (const ref of EXPORTABLE_REFS) {
    if (!ref.startsWith("component:")) continue;
    const name = ref.slice("component:".length);
    const required = deriveRequired(ref);
    if (required.length === 0) continue;
    out[name] = required.map((property) => [property, `a ${name} node needs ${property} so a screen reader can announce it`]);
  }
  return out;
}

/**
 * The catalogue slug a contract ref names, and back.
 *
 * These are two namespaces for one component and nothing in the repository joined them: the contract
 * and the Studio registry speak refs (`component:AmountDisplay`), while `components.manifest.json`,
 * the roadmap rows and therefore business-purpose discovery speak kebab slugs (`amount-display`).
 * `discovery-overlap.test.ts` first measured the overlap between the cited components and the
 * exportable ones by comparing one against the other directly, which can only ever return the empty
 * set — it reported `[]` and the answer happened to be right, for sets that did not intersect anyway.
 * A measurement that cannot return a non-empty answer is not a measurement, so the comparison runs
 * through here now, and `catalogue-slugs` asserts every slug it derives is a real manifest key.
 */
export function catalogueSlug(ref: string): string {
  return ref
    .slice(ref.indexOf(":") + 1)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase();
}

/** Every exportable component ref, by the catalogue slug discovery would cite it under. */
export const REF_OF_SLUG: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(EXPORTABLE_REFS.filter((r) => r.startsWith("component:")).map((r) => [catalogueSlug(r), r])),
);
export const refOfSlug = (slug: string): string | undefined => REF_OF_SLUG[slug];

/**
 * Which properties become VISIBLE TEXT in the exported source, as opposed to an attribute.
 *
 * Only the emitter knows this, and getting it wrong is not cosmetic: the consumer suite asserts that
 * every visible string from the blueprint appears on the rendered page, and it was using one
 * hardcoded list of property NAMES. That list held "label" — which is visible text on an Input, and
 * an `aria-label` on Progress and Switch. The moment a generated application happened to contain a
 * Progress, the suite failed with `"Completion" came from the blueprint but is not on the page`,
 * accusing the exporter of losing text it had correctly put in an attribute.
 *
 * So the fact lives here, per ref, beside the emitters that decide it. A ref with an empty list
 * paints no text of its own — which is a real answer, not a gap.
 *
 * The list is what the emitter paints for ANY valid props, which makes it safe to assert and makes
 * it a lower bound rather than an enumeration. `Metric.change` is the reason the distinction is
 * written down: `emitters.ts` passes it only when `trend !== "none"`, so a document carrying the
 * adapter's default trend paints the value and never the change. Listing it anyway made the
 * whole-surface render fail against text the exporter was right not to emit.
 */
export const VISIBLE_PROPS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "component:Alert": ["title", "description"],
  "component:AmountDisplay": ["value", "currency"],
  "component:Avatar": ["fallback"],
  "component:Badge": ["text"],
  "component:Button": ["text"],
  "component:Card": ["title", "description"],
  "component:DescriptionList": ["firstTerm", "firstDetail", "secondTerm", "secondDetail"],
  "component:Input": ["label"],
  // `change` is deliberately absent: painted only when `trend` is not "none" (emitters.ts).
  "component:Metric": ["label", "value"],
  "component:PriceBreakdown": ["firstLabel", "firstValue", "secondLabel", "secondValue", "totalLabel", "totalValue"],
  "component:Progress": [],
  "component:ReferenceCode": ["label", "value"],
  "component:ResultState": ["title", "description"],
  "component:Switch": [],
  // `secondContent` is deliberately absent: Radix renders only the selected panel, so the second
  // tab's body is not on the page until a reader clicks its trigger.
  "component:Tabs": ["firstLabel", "secondLabel", "firstContent"],
  "layout:grid": [],
  "layout:section": [],
  "layout:stack": [],
});

/**
 * Who consumes this contract, and for what. Listed so that "one contract" is a checkable claim
 * rather than an intention: `contract.test.ts` holds one assertion per row.
 */
export const CAPABILITY_CONSUMERS = Object.freeze([
  { consumer: "local generator", via: "prepareRequest -> scopedRegistries", checks: "may only plan refs the contract allows" },
  { consumer: "blueprint validator", via: "canonical registries", checks: "every contract ref resolves canonically" },
  { consumer: "quality auditor", via: "accessibleNameRules()", checks: "its NAME_RULES equals the contract's" },
  { consumer: "React exporter", via: "exportBlockers + EMITTERS", checks: "refuses exactly what the contract excludes" },
  { consumer: "Figma compiler", via: "compile()", checks: "emits ops for every contract ref" },
  { consumer: "local preview", via: "exportCapability()", checks: "shows the contract, not a copy of it" },
] as const);

/**
 * The same surface as a sentence a provider can be given. This is the text that goes INTO the
 * request, which is the whole correction: the provider is told what may be built before it plans,
 * instead of being told afterwards that its plan cannot be exported.
 */
export function describeCapability(capability: ExportCapability = exportCapability()): string {
  const line = (r: RefCapability) =>
    `  ${r.ref} (${r.label}${r.container ? ", may contain children" : ""}): ${r.properties
      .map((p) => `${p.name}:${p.type}${p.values ? `[${p.values.join("|")}]` : ""}${p.required ? " (required)" : ""}`)
      .join(", ")}`;
  return [
    "You may use ONLY the following layouts and components. Any other reference cannot be exported.",
    "Layouts:",
    ...capability.layouts.map(line),
    "Components:",
    ...capability.components.map(line),
    `Interactions: ${capability.interactions.supported.length === 0 ? "none" : capability.interactions.supported.join(", ")} — ${capability.interactions.reason}`,
    `Composable blocks (each expands to components, no wrapper): ${capability.blocks.filter((b) => b.status === "composable").map((b) => b.id).join(", ") || "none"}`,
    `Export targets emitted: ${capability.platforms.filter((p) => p.emitted).map((p) => p.target).join(", ") || "none"}`,
    "Not available:",
    ...capability.unsupported.map((u) => `  ${u.subject} — ${u.reason}`),
  ].join("\n");
}
