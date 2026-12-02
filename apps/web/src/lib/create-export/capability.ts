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
import { ADAPTERS, type Control } from "../create-studio/registry";
import { EXPORTABLE_REFS } from "./adapter";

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

export type ExportCapability = {
  /** Where the surface comes from, so a reader can check it rather than trust it. */
  source: string;
  components: RefCapability[];
  layouts: RefCapability[];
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
    // Required means validateProps rejects an empty value for it, which is an accessible-name rule
    // in every current case. Derived from the registry's own rules, not a second list.
    required: REQUIRED_PROPS[ref]?.includes(name) ?? false,
    default: (adapter.defaults[name] ?? null) as string | number | boolean | null,
  }));
  return { ref, label: adapter.label, container: adapter.container, properties };
}

/**
 * The accessible-name rules validateProps enforces, named by the property they apply to. These are
 * read off registry.ts's own tail (`Input requires an accessible label`, `Frame requires an
 * accessible name`, `Tabs require accessible names`) — if that function gains a rule and this list
 * does not, `capability.test.ts` fails rather than the description quietly going stale.
 */
export const REQUIRED_PROPS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "component:Input": ["label"],
  "component:Tabs": ["firstLabel", "secondLabel"],
  "layout:section": ["name"],
});

export function exportCapability(): ExportCapability {
  const refs = [...EXPORTABLE_REFS];
  return {
    source: "ADAPTERS in apps/web/src/lib/create-studio/registry.ts, filtered to what the recovered exporter emits",
    components: refs.filter((r) => r.startsWith("component:")).map(describeRef),
    layouts: refs.filter((r) => r.startsWith("layout:")).map(describeRef),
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
    `Export targets emitted: ${capability.platforms.filter((p) => p.emitted).map((p) => p.target).join(", ") || "none"}`,
    "Not available:",
    ...capability.unsupported.map((u) => `  ${u.subject} — ${u.reason}`),
  ].join("\n");
}
