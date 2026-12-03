/**
 * refusal.ts — what actually refused, and why. The A1 taxonomy, applied to evidence.
 *
 * M5.53 opens by saying "the actual Studio provider refuses all five fixtures". That sentence
 * carries an assumption worth taking apart before anything is corrected, because the correction
 * depends on which half is true.
 *
 * There is no external AI provider in this repository. `mockProvider` in
 * scripts/create-engines/blueprint.mjs is a seeded, local, deterministic function, and
 * `PROVIDER_CONTRACT` is the shape any future one must satisfy. It cannot refuse: it has no
 * refusal path, makes no request and returns a page plan for every brief it is given. What refuses
 * the five fixtures is this package's own export adapter, AFTER generation succeeded — so all five
 * are application-level rejections and none is a provider refusal. That distinction is exactly
 * what A1 asks for, and it is also why "do not weaken schema validation to obtain successful
 * generation" is the wrong lever here: generation was never the thing that failed.
 *
 * The classes below are the mission's list, narrowed to the ones this repository can actually
 * produce. A class no code path can reach is named in the report, not invented here.
 */
import type { ExportDiagnostic } from "./adapter";

/** The A1 classes. `provider-*` exist so a future provider's refusal has somewhere to land. */
export type RefusalClass =
  | "unsupported-block-reference"
  | "unsupported-component-reference"
  | "canonical-schema-incompatibility"
  | "invalid-generated-property"
  | "request-validation"
  | "capability-restriction"
  | "provider-configuration"
  | "provider-safety-refusal"
  | "credit-boundary"
  | "operational-failure";

/** Where the rejection happened. The whole point of A1 is that these are not the same thing. */
export type RefusalOrigin = "provider" | "application";

export type ClassifiedRefusal = {
  class: RefusalClass;
  origin: RefusalOrigin;
  /** How many nodes or requirements produced it. */
  count: number;
  /** The exact refs or names, sorted and de-duplicated, so the reader can check each one. */
  subjects: string[];
  /** Blocking classes stop export; advisory ones are reported and export proceeds. */
  severity: "blocking" | "advisory";
  reason: string;
};

const CLASS_OF: Record<ExportDiagnostic["code"], RefusalClass> = {
  "unsupported-block": "unsupported-block-reference",
  "unsupported-component": "unsupported-component-reference",
  "unsupported-node-kind": "canonical-schema-incompatibility",
  "migration-rejected": "canonical-schema-incompatibility",
  "export-threw": "operational-failure",
};

const REASON_OF: Record<RefusalClass, string> = {
  "unsupported-block-reference":
    "the document names a canonical block, and the Studio v2 model has no block node kind at all — assertDocument rejects one before any emitter is reached",
  "unsupported-component-reference":
    "the document names a catalogue component that has no entry in ADAPTERS, so neither the Studio model nor the exporter can express it",
  "canonical-schema-incompatibility":
    "the document shape itself is outside what the canonical migration accepts",
  "invalid-generated-property":
    "a generated property failed validateProps for its ref — a wrong enum member, type or missing accessible name",
  "request-validation":
    "the request named something that is not a component or block in this repository at all",
  "capability-restriction":
    "the request named a commercial Pro capability row; measured, every Pro row is planned with no evidence and is a capability rather than a component, so it restricts no document",
  "provider-configuration": "the provider is absent, unreachable or misconfigured",
  "provider-safety-refusal": "the provider declined the request on its own safety grounds",
  "credit-boundary": "the request exceeded a credit or reservation boundary",
  "operational-failure": "the run failed for a reason that is neither the request nor the document",
};

/** Group export diagnostics into classes. One fixture usually produces more than one. */
export function classifyExportRefusal(diagnostics: readonly ExportDiagnostic[]): ClassifiedRefusal[] {
  const groups = new Map<RefusalClass, Set<string>>();
  for (const diagnostic of diagnostics) {
    const key = CLASS_OF[diagnostic.code];
    const subject = diagnostic.ref ?? diagnostic.nodeId ?? diagnostic.message;
    const set = groups.get(key) ?? new Set<string>();
    set.add(subject);
    groups.set(key, set);
  }
  return [...groups.entries()]
    .map(([klass, subjects]) => ({
      class: klass,
      origin: "application" as const,
      count: diagnostics.filter((d) => CLASS_OF[d.code] === klass).length,
      subjects: [...subjects].sort(),
      severity: "blocking" as const,
      reason: REASON_OF[klass],
    }))
    .sort((a, b) => a.class.localeCompare(b.class));
}

/**
 * The request-side classes, from `classifyRequirements`'s output. These are advisory: a requirement
 * nobody can build does not stop the pages that do not depend on it, and saying otherwise would
 * refuse five applications over one word in a brief.
 */
export function classifyRequestRefusal(classified: {
  unknown?: readonly string[];
  unverifiedPro?: readonly string[];
}): ClassifiedRefusal[] {
  const out: ClassifiedRefusal[] = [];
  const unsupported = [...new Set(classified.unknown ?? [])].sort();
  const restricted = [...new Set(classified.unverifiedPro ?? [])].sort();
  if (unsupported.length > 0)
    out.push({ class: "request-validation", origin: "application", count: unsupported.length, subjects: unsupported, severity: "advisory", reason: REASON_OF["request-validation"] });
  if (restricted.length > 0)
    out.push({ class: "capability-restriction", origin: "application", count: restricted.length, subjects: restricted, severity: "advisory", reason: REASON_OF["capability-restriction"] });
  return out;
}

/** Classes no code path in this repository can currently produce, and why. Reported, not inferred. */
export const UNREACHABLE_CLASSES: Readonly<Record<string, string>> = Object.freeze({
  "provider-configuration": "no external provider is configured, so there is nothing to misconfigure; mockProvider is a local function call",
  "provider-safety-refusal": "mockProvider has no refusal path — PROVIDER_CONTRACT does not define one",
  "credit-boundary": "no metering, credit or reservation code exists in this repository",
});
