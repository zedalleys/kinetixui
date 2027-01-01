/**
 * request.ts — A2/A3: prepare the request against the capability, and say honestly what came back.
 *
 * The correction A1 pointed at is small and is entirely on the request side. Nothing here weakens
 * `validateCreateProject`, removes a capability check or edits the canonical schema. What it does is
 * narrow the catalogue the provider plans against to the refs the exporter can emit, and then
 * classify the result into states a user can act on.
 *
 * The narrowing is STRICTER than the canonical registries, not looser: a scoped view's id sets are
 * subsets, so every document that passes scoped resolution also passes unscoped resolution. That is
 * the property that makes this a correction rather than a bypass.
 *
 * Partial generation earns its place here too. Before this, a document holding one unexportable node
 * among twelve produced nothing at all; a user asking for an application with a Gantt chart in it got
 * no application. Partial mode drops the nodes that cannot be expressed, names every one of them, and
 * labels the result `partially-supported` — the one thing it must never do is return pruned output
 * wearing the word "exported", so `status` and `removed` travel together.
 */
import type { Props } from "../create-studio/registry";
import type { Document, Node as StudioNode } from "../create-studio/model";
import type { CreateProjectV1, Registries } from "../../../../../scripts/create-engines/contracts.mjs";
import type { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";

/**
 * The document a generation result carries. It is the v1 blueprint when the provider planned no
 * block, and the v2 document `expandBlocks` produced when it did. A v1 node is structurally a v2
 * node — v2's kinds are a superset — but the `schemaVersion` const differs, so collapsing the two
 * into one type would misstate whichever it was not.
 */
export type ResultDocument = CreateProjectV1 | Document;
import type { Provider } from "../../../../../scripts/create-engines/blueprint.mjs";
import { EXPORTABLE_REFS, exportToReact, type ExportDiagnostic } from "./adapter";
import { describeCapability, exportCapability, type ExportCapability } from "./capability";
import { COMPOSABLE_BLOCKS, expandBlocks, type Expansion } from "./blocks";
import { classifyExportRefusal, classifyRequestRefusal, type ClassifiedRefusal } from "./refusal";

export type SupportLevel = "full" | "partial" | "none";

/**
 * The six states a user must be able to tell apart (M5.53 A3). Each is produced by exactly one path
 * below, and `lifecycle.test.ts` asserts no two paths can produce the same one.
 */
export type GenerationStatus =
  | "fully-supported"
  | "partially-supported"
  | "unsupported"
  | "invalid-output"
  | "provider-refused"
  | "operational-failure";

export type PreparedRequest = {
  requestId: string;
  brief: string;
  requirements: string[];
  capability: ExportCapability;
  /** The exact text handed to the provider. */
  instruction: string;
  /** Requirement-level classification: what of what was asked can be built at all. */
  support: SupportLevel;
  /**
   * The same judgement, per requirement. A7's preview has to show a reader which of the things they
   * asked for can be built, and the met/unmet split already exists here — recomputing it in the UI
   * would be a second rule for one question, and `kebab` lives in the engine besides.
   */
  requirementSupport: { text: string; support: SupportLevel; reason: string }[];
  classes: ClassifiedRefusal[];
  /** The refs the provider may plan with — a subset of the canonical registries, never a superset. */
  allowedRefs: string[];
};

export type RemovedNode = { nodeId: string; ref?: string; reason: string };

export type GenerationResult =
  | { status: "fully-supported"; request: PreparedRequest; document: ResultDocument; source: string; theme: string; removed: []; diagnostics: []; expansions: Expansion[] }
  | { status: "partially-supported"; request: PreparedRequest; document: ResultDocument; source: string; theme: string; removed: RemovedNode[]; diagnostics: ExportDiagnostic[]; expansions: Expansion[] }
  | { status: "unsupported"; request: PreparedRequest; diagnostics: ExportDiagnostic[]; classes: ClassifiedRefusal[] }
  | { status: "invalid-output"; request: PreparedRequest; errors: string[] }
  | { status: "provider-refused"; request: PreparedRequest; reason: string }
  | { status: "operational-failure"; request: PreparedRequest; stage: string; error: string };

/** A provider may decline. Throwing this is how it says so, as opposed to failing. */
export class ProviderRefusal extends Error {
  readonly isProviderRefusal = true;
  constructor(reason: string) {
    super(reason);
    this.name = "ProviderRefusal";
  }
}

const kebab = (name: string) =>
  name.replace(/^(component|block|layout):/, "").replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/**
 * A registries view narrowed to the exportable surface. Everything except the two id sets is kept by
 * reference, so capability facts, sources and normalisers behave exactly as they do unscoped.
 */
export function scopedRegistries(
  registries: Registries,
  composableBlocks: readonly string[] = COMPOSABLE_BLOCKS,
): Registries {
  const components = new Set(
    EXPORTABLE_REFS.filter((r) => r.startsWith("component:")).map((r) => kebab(r)),
  );
  const blocks = new Set(composableBlocks.map((b) => kebab(b)));
  return {
    ...registries,
    spaces: {
      ...registries.spaces,
      component: { ...registries.spaces.component, ids: components },
      block: { ...registries.spaces.block, ids: blocks },
    },
  };
}

export function prepareRequest(input: {
  brief: string;
  requirements?: readonly string[];
  requestId?: string;
  classifyRequirements: (requirements: readonly string[]) => { supported: string[]; unknown: string[]; unverifiedPro: string[] };
  /** Defaults to the contract's own list; a caller overrides it only to test a narrower surface. */
  composableBlocks?: readonly string[];
}): PreparedRequest {
  const capability = exportCapability();
  const composableBlocks = input.composableBlocks ?? COMPOSABLE_BLOCKS;
  const requirements = [...(input.requirements ?? [])];
  const classified = input.classifyRequirements(requirements);
  const exportableNames = new Set([
    ...capability.components.map((c) => kebab(c.ref)),
    ...capability.layouts.map((c) => kebab(c.ref)),
    ...composableBlocks.map(kebab),
  ]);

  // Support is about what was ASKED for, measured against what can be emitted. A requirement the
  // repository knows but this exporter cannot emit is still unmet, so it counts against support —
  // reporting "full" because the catalogue contains it is the overstatement this is here to prevent.
  const met = requirements.filter((r) => exportableNames.has(kebab(r)));
  const support: SupportLevel =
    requirements.length === 0 ? "full" : met.length === requirements.length ? "full" : met.length > 0 ? "partial" : "none";

  const unmet = requirements.filter((r) => !exportableNames.has(kebab(r)));
  const requirementSupport = requirements.map((text) => (
    exportableNames.has(kebab(text))
      ? { text, support: "full" as SupportLevel, reason: "names a part of the exportable surface" }
      : { text, support: "none" as SupportLevel, reason: "outside the exportable surface, so the generated application will not contain it" }
  ));
  const classes = [
    ...classifyRequestRefusal(classified),
    ...(unmet.length > 0
      ? [{
          class: "unsupported-component-reference" as const,
          origin: "application" as const,
          count: unmet.length,
          subjects: [...new Set(unmet)].sort(),
          severity: "advisory" as const,
          reason: "named in the request and known to this repository, but outside the exportable surface, so the generated application will not contain it",
        }]
      : []),
  ];

  return {
    requestId: input.requestId ?? `req_${Math.random().toString(16).slice(2, 10)}`,
    brief: input.brief,
    requirements,
    capability,
    instruction: `${input.brief}\n\n${describeCapability(capability)}`,
    support,
    requirementSupport,
    classes,
    allowedRefs: [...EXPORTABLE_REFS, ...composableBlocks.map((b) => `block:${kebab(b)}`)].sort(),
  };
}

// The canonical v2 node, from the module that composes the schema and its extension. The local
// structural copy this replaces declared `props?: Record<string, unknown>`, which is why the
// registry's own `validateProps` could not be passed to the function that calls it.
type Node = StudioNode;

/**
 * Every generated property that its own adapter rejects, named by node and ref. Nodes whose ref has
 * no adapter are skipped: those are an unsupported REFERENCE, a different class, reported by the
 * export adapter with the right word for it.
 */
export function invalidProperties(
  doc: unknown,
  validateProps: (ref: string, props: Props) => string[],
  known: readonly string[] = EXPORTABLE_REFS,
): string[] {
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node.ref && known.includes(node.ref) && node.props)
      for (const error of validateProps(node.ref, node.props)) out.push(`invalid-generated-property: ${node.id} ${node.ref} — ${error}`);
    for (const child of node.children ?? []) walk(child);
  };
  for (const page of (doc as { pages?: { root: Node }[] }).pages ?? []) walk(page.root);
  return out;
}

/**
 * Remove every node the export adapter named, and the provenance that described it. A page whose
 * root loses all its children is dropped too, because an empty page is a validator rejection
 * (`empty-page`) and shipping one would trade an honest refusal for a dishonest pass.
 */
export function pruneUnexportable(doc: unknown, diagnostics: readonly ExportDiagnostic[]): { document: ResultDocument; removed: RemovedNode[] } {
  const blocked = new Map(diagnostics.filter((d) => d.nodeId).map((d) => [d.nodeId!, d]));
  const removed: RemovedNode[] = [];
  // The input is a document; the cast names it as one rather than as the members this touches.
  const clone = structuredClone(doc) as Document;

  const keep = (node: Node): Node | null => {
    const hit = blocked.get(node.id);
    if (hit) {
      const collect = (n: Node) => {
        removed.push({ nodeId: n.id, ref: n.ref, reason: n.id === node.id ? hit.message : `removed with its parent ${node.id}` });
        for (const child of n.children ?? []) collect(child);
      };
      collect(node);
      return null;
    }
    if (node.children) {
      const children = node.children.map(keep).filter((n): n is Node => n !== null);
      return { ...node, children };
    }
    return node;
  };

  const pages = [];
  for (const page of clone.pages) {
    const root = keep(page.root);
    if (root && (root.children?.length ?? 0) > 0) pages.push({ ...page, root });
    else {
      removed.push({ nodeId: page.root.id, reason: `page ${page.id} held nothing exportable and was dropped; an empty page is a validator rejection` });
      if (root) for (const n of [root]) void n;
    }
  }
  clone.pages = pages;
  if (clone.provenance) {
    const gone = new Set(removed.map((r) => r.nodeId));
    const surviving: NonNullable<Document["provenance"]> = {};
    for (const [id, entry] of Object.entries(clone.provenance)) if (!gone.has(id)) surviving[id] = entry;
    clone.provenance = surviving;
  }
  return { document: clone, removed };
}

/**
 * Generate, export, and return one of the six states. `mode: "partial"` is opt-in: a caller who did
 * not ask for a partial application does not silently receive one.
 */
const findingsOf = (verdict: { errors?: { code: string; message?: string }[]; findings?: { code: string; message?: string }[] }) =>
  [...(verdict.errors ?? []), ...(verdict.findings ?? [])].map((f) => `${f.code}: ${f.message ?? ""}`.trim());

export function generateExportable(input: {
  request: PreparedRequest;
  // The engine's own provider contract, not a structural copy of it. `assertProvider` enforces
  // the three keys at runtime and `PROVIDER_CONTRACT` states the shape; blueprint.d.mts types it.
  provider: Provider;
  // The engine's own signature, from blueprint.d.mts. The hand-written one returned
  // `{ doc: unknown }`, which is where every `doc.pages[0].root` type error began.
  buildBlueprint: typeof buildBlueprint;
  /**
   * The canonical validator. It reports under `errors`; the quality engine reports under `findings`,
   * and reading only the latter made every invalid-output result carry an empty error list — the
   * status was right and the evidence was missing, which is the worse of the two failures.
   */
  check: (doc: unknown, options?: Record<string, unknown>) => { ok: boolean; errors?: { code: string; message?: string }[]; findings?: { code: string; message?: string }[] };
  /** The Studio registry's own property validator, injected so this file adds no second copy of it. */
  validateProps: (ref: string, props: Props) => string[];
  registries: Parameters<typeof scopedRegistries>[0];
  composableBlocks?: readonly string[];
  mode?: "strict" | "partial";
}): GenerationResult {
  const { request, provider, mode = "strict" } = input;
  const scoped = scopedRegistries(input.registries, input.composableBlocks ?? COMPOSABLE_BLOCKS);

  // Either version, per `ResultDocument`: the engine hands back a v1 blueprint and `expandBlocks`
  // replaces it with the v2 document it produced when a block was expanded.
  let doc: ResultDocument;
  try {
    doc = input.buildBlueprint({ brief: request.instruction, provider, registries: scoped, requestId: request.requestId }).doc;
  } catch (error) {
    if ((error as ProviderRefusal).isProviderRefusal) return { status: "provider-refused", request, reason: String((error as Error).message) };
    // A blueprint that throws has produced output the engine would not stand behind. The canonical
    // validator's own message is the evidence, so it is reported rather than summarised.
    const message = String((error as Error).message);
    if (message.startsWith("blueprint: refusing") || message.includes("unknown ") || message.includes("Invalid ") || message.includes("Unsupported "))
      return { status: "invalid-output", request, errors: [message] };
    return { status: "operational-failure", request, stage: "generate", error: message };
  }

  // Validation uses the CANONICAL registries, never the scoped view. Scoping exists to constrain
  // what the provider may plan; a document is valid or invalid against the repository's own
  // registries, and judging it against a deliberately narrowed set would report a perfectly valid
  // canonical document as invalid output. That is the same error as weakening validation, pointing
  // the other way, and it also makes partial generation impossible: the node partial mode exists to
  // prune would be rejected before pruning could run.
  const verdict = input.check(doc);
  if (!verdict.ok)
    return { status: "invalid-output", request, errors: findingsOf(verdict) };

  // A composable block is part of the contract, so a provider may plan one — and it has to be
  // expanded into components before export, because the v2 model has no block node kind. Expansion
  // happens here rather than inside the exporter so the EXPANDED document is what gets validated,
  // quality-audited and exported: the alternative is a document that passed validation and an export
  // built from a different tree.
  const expanded = expandBlocks(doc);
  const expansions = expanded.expansions;
  doc = expanded.document;
  if (expansions.length > 0) {
    const reverdict = input.check(doc);
    if (!reverdict.ok) return { status: "invalid-output", request, errors: findingsOf(reverdict) };
  }

  // The canonical validator checks document structure, references and provenance; it does NOT check
  // a node's properties against its adapter's controls — `validateProps` in the Studio registry is
  // the only thing that does, and before this it ran for the first time inside `migrateDocument`,
  // deep in the export path. A Button carrying `variant: "default"` (a Badge value) therefore
  // reached export and came back as an unsupported REQUEST, which is the wrong thing to tell a user
  // about output that was simply wrong. Checking here names the node, the ref and the property, and
  // keeps invalid output from proceeding to export at all.
  const propertyErrors = invalidProperties(doc, input.validateProps);
  if (propertyErrors.length > 0) return { status: "invalid-output", request, errors: propertyErrors };

  const outcome = exportToReact(doc);
  if (outcome.status === "exported")
    return { status: "fully-supported", request, document: doc, source: outcome.output.source, theme: outcome.output.theme, removed: [], diagnostics: [], expansions };

  if (mode !== "partial")
    return { status: "unsupported", request, diagnostics: outcome.diagnostics, classes: classifyExportRefusal(outcome.diagnostics) };

  const { document, removed } = pruneUnexportable(doc, outcome.diagnostics);
  if ((document as { pages: unknown[] }).pages.length === 0)
    return { status: "unsupported", request, diagnostics: outcome.diagnostics, classes: classifyExportRefusal(outcome.diagnostics) };

  const pruned = input.check(document);
  if (!pruned.ok)
    return { status: "invalid-output", request, errors: findingsOf(pruned) };

  const second = exportToReact(document);
  if (second.status !== "exported")
    // Pruning removed every node the adapter named and the adapter still refuses: the two disagree,
    // which is a defect here rather than a property of the request.
    return { status: "operational-failure", request, stage: "prune", error: `pruned document still refused: ${second.diagnostics.map((d) => d.code).join(", ")}` };

  return { status: "partially-supported", request, document, source: second.output.source, theme: second.output.theme, removed, diagnostics: [...outcome.diagnostics], expansions };
}
