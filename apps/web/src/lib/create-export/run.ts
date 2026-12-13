/**
 * run.ts — one server-side generation run, from a description to everything a reader can inspect.
 *
 * A7 needs a local preview of the whole workflow, and the five A5 fixtures already drive that
 * workflow stage by stage inside a test. Two copies of a pipeline is two pipelines, so the stages
 * live here and both the fixtures' successor and the development-only API call this. Nothing in it
 * is new behaviour: it calls the same `prepareRequest`, `generateExportable`, `check`, `inspect`,
 * `compile` and `exportToReact` in the same order, and returns what each one said.
 *
 * Server-only on purpose. The three engines are Node ESM modules and the Figma compiler writes
 * through an in-memory adapter; neither belongs in a browser bundle, and keeping them out is also
 * what keeps the "no live Figma write, no paid request" promise structural rather than stated.
 */
import type { Props } from "../create-studio/registry";
import type { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import type { Registries } from "../../../../../scripts/create-engines/contracts.mjs";
import { COMPOSABLE_BLOCKS } from "./blocks";
import { exportCapability, type ExportCapability } from "./capability";
import { contractProvider } from "./provider";
import { generateExportable, prepareRequest, type GenerationResult, type SupportLevel } from "./request";
import { exportToReact } from "./adapter";

/** One stage of the run, as the reader sees it: what it was, whether it ran, and what it said. */
export type RunStage = {
  n: number;
  name: string;
  executed: boolean;
  passed: boolean;
  detail: string;
};

export type Requirement = { text: string; support: SupportLevel; reason: string };

export type RunOutcome = {
  brief: string;
  requestId: string;
  status: GenerationResult["status"];
  support: SupportLevel;
  stages: RunStage[];
  requirements: Requirement[];
  /** What the run produced, when it produced anything. */
  document?: unknown;
  pages?: { id: string; name: string; route: string; nodes: number }[];
  components?: { ref: string; label: string; count: number }[];
  blocks?: { ref: string; expandedTo: string[] }[];
  removed?: { nodeId: string; ref?: string; reason: string }[];
  diagnostics: { code: string; severity: string; message: string }[];
  source?: string;
  theme?: string;
  figma?: { operations: number; log: string[] };
  /** Why the run produced nothing, in the words of whichever stage refused. */
  errors?: { code: string; message?: string }[];
};

export type RunDependencies = {
  // The engine's own signature, from blueprint.d.mts. The hand-written one returned
  // `{ doc: unknown }`, which is where every `doc.pages[0].root` type error began.
  buildBlueprint: typeof buildBlueprint;
  check: (doc: unknown, options?: Record<string, unknown>) => { ok: boolean; errors?: { code: string; message?: string }[]; findings?: { code: string; message?: string }[] };
  inspect: (doc: unknown) => { findings: { code: string; severity: string; message: string }[] };
  validateProps: (ref: string, props: Props) => string[];
  // `loadRegistries()`'s own return type. `unknown` here is what pushed `as never` onto every
  // caller that had the real thing in hand.
  registries: Registries;
  classifyRequirements: Parameters<typeof prepareRequest>[0]["classifyRequirements"];
  /** The Figma compiler and its local adapter, injected so this module imports no engine itself. */
  figma?: {
    /** `figma-compiler.mjs`'s own return: `{ ops, count, pages, adapter }`. There is no `log`. */
    compile: (doc: unknown, options: Record<string, unknown>) => { ops?: unknown[]; count?: number };
    adapter: () => unknown;
    spacing: () => unknown;
  };
  /** Which parts of the contract the brief's domain reaches for. Empty is a fallback, not a filter. */
  preferred?: readonly string[];
  capability?: ExportCapability;
};

const nodesOf = (root: unknown): { ref?: string; kind?: string }[] => {
  const out: { ref?: string; kind?: string }[] = [];
  const walk = (node: { ref?: string; kind?: string; children?: unknown[] }) => {
    out.push({ ref: node.ref, kind: node.kind });
    for (const child of (node.children as typeof out) ?? []) walk(child as never);
  };
  if (root) walk(root as never);
  return out;
};

/** The marker a line carries when an operation could not be written down. */
const UNSERIALISABLE = "unserialisable operation";

/**
 * One operation as one deterministic line. Keys are sorted so the same document always produces the
 * same log, which is what makes two logs comparable; a value that cannot be written down (a cycle,
 * a bigint) is named rather than dropped, so an incomplete log is visible instead of short.
 */
function serialiseOperation(op: unknown, index: number): string {
  try {
    if (op === null || typeof op !== "object") return JSON.stringify(op) ?? String(op);
    const entries = Object.entries(op as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify(Object.fromEntries(entries));
  } catch {
    return `${UNSERIALISABLE} ${index}`;
  }
}

/**
 * Runs the workflow once. It never throws for a refusal: a refusal is a result with the stage that
 * produced it, because "the generator declined and here is why" is the output A4 asks for, and an
 * exception would make it indistinguishable from a broken run.
 */
export function runGeneration(
  input: { brief: string; requirements?: readonly string[]; requestId: string; mode?: "strict" | "partial" },
  deps: RunDependencies,
): RunOutcome {
  const capability = deps.capability ?? exportCapability();
  const stages: RunStage[] = [];
  const add = (n: number, name: string, executed: boolean, passed: boolean, detail: string) =>
    stages.push({ n, name, executed, passed, detail });

  // 1 — the description, and what the contract can say about each named requirement.
  const request = prepareRequest({
    brief: input.brief,
    requirements: input.requirements ?? [],
    classifyRequirements: deps.classifyRequirements,
    requestId: input.requestId,
  });
  const requirements: Requirement[] = request.requirementSupport.map((r) => ({ text: r.text, support: r.support, reason: r.reason }));
  add(1, "description and capability discovery", true, true,
    `support=${request.support}; ${requirements.length} named requirements; ${request.allowedRefs.length} refs the contract allows`);

  // 2 — generation, from the whole contract, steered by the domain's own citations.
  const provider = contractProvider({
    components: capability.components.map((c) => c.ref.slice("component:".length)),
    blocks: capability.blocks.filter((b) => b.status === "composable").map((b) => b.id),
    preferred: deps.preferred ?? [],
  });
  const result = generateExportable({
    request, provider: provider as never,
    buildBlueprint: deps.buildBlueprint,
    check: deps.check,
    validateProps: deps.validateProps,
    registries: deps.registries as never,
    composableBlocks: COMPOSABLE_BLOCKS,
    mode: input.mode ?? "partial",
  });
  const generated = result.status === "fully-supported" || result.status === "partially-supported";
  add(2, "capability-aware generation", true, generated,
    `status=${result.status}${"expansions" in result ? `; ${result.expansions.length} block expansions` : ""}${"removed" in result ? `; ${result.removed.length} removed` : ""}`);

  const base: RunOutcome = {
    brief: input.brief, requestId: input.requestId, status: result.status, support: request.support,
    stages, requirements, diagnostics: [],
  };
  if (!generated) {
    // `invalid-output` carries validator errors, the other refusals carry a reason. Both become one
    // shape, because a reader asking "why did nothing come out" should not have to know which.
    const raw: unknown[] = "errors" in result ? [...result.errors] : [];
    const errors: { code: string; message?: string }[] = raw.length > 0
      ? raw.map((e) => (typeof e === "string"
          ? { code: "invalid-output", message: e }
          : { code: String((e as { code?: unknown }).code ?? "invalid-output"), message: (e as { message?: string }).message }))
      : [{ code: result.status, message: "reason" in result ? String(result.reason) : undefined }];
    return { ...base, errors };
  }

  const document = result.document as { pages?: { id: string; name: string; route: string; root: unknown }[] };

  // 3 — canonical validation of exactly what will be exported.
  const verdict = deps.check(document);
  add(3, "canonical validation", true, verdict.ok, verdict.ok ? "accepted" : JSON.stringify(verdict.errors ?? []));
  if (!verdict.ok) return { ...base, status: result.status, document, errors: verdict.errors ?? [] };

  // 4 — the quality audit. A blocking finding stops the export; an advisory one is shown.
  const audit = deps.inspect(document);
  const advisories = audit.findings.map((f) => ({ code: f.code, severity: f.severity, message: f.message }));
  const blocking = audit.findings.filter((f) => f.severity === "blocking");
  add(4, "quality audit", true, blocking.length === 0,
    `${audit.findings.length} findings, ${blocking.length} blocking`);
  if (blocking.length > 0) {
    // The sentence above was the whole of the enforcement until M5.57: the stage recorded
    // `passed: false` and the run carried on to produce `source`, so blocked output reached export
    // with a failed stage sitting beside it. The export now stops here.
    //
    // The remaining stages are REPORTED and marked not executed rather than left out. A stage that
    // vanishes from the list is indistinguishable from a stage that passed, and this run's whole
    // purpose is to let a reader see where it stopped. The document is returned too, because the
    // blocking finding is about that document and withholding it would make the finding unreadable.
    for (const [n, name] of [[5, "generated inventory"], [6, "Figma specification (local adapter)"], [7, "React source generation"]] as const) {
      add(n, name, false, false, `not run: the quality audit reported ${blocking.length} blocking finding(s)`);
    }
    return {
      ...base,
      document,
      diagnostics: advisories,
      errors: blocking.map((f) => ({ code: f.code, message: f.message })),
    };
  }

  // 5 — the inventory, counted from the document rather than from the plan.
  const pages = (document.pages ?? []).map((p) => ({ id: p.id, name: p.name, route: p.route, nodes: nodesOf(p.root).length }));
  const counts = new Map<string, number>();
  for (const page of document.pages ?? []) {
    for (const node of nodesOf(page.root)) if (node.ref) counts.set(node.ref, (counts.get(node.ref) ?? 0) + 1);
  }
  const components = [...counts.entries()]
    .map(([ref, count]) => ({ ref, label: capability.components.find((c) => c.ref === ref)?.label ?? capability.layouts.find((l) => l.ref === ref)?.label ?? ref, count }))
    .sort((a, b) => a.ref.localeCompare(b.ref));
  add(5, "generated inventory", true, pages.length > 0,
    `${pages.length} pages, ${components.reduce((n, c) => n + c.count, 0)} nodes, ${components.length} distinct refs`);

  // 6 — the Figma specification, through the local adapter only, when one was supplied.
  //
  // The log is SERIALISED FROM `compiled.ops`, which is what the compiler actually returns
  // (`{ ops, count, pages, adapter }`). It used to read `compiled.log`, a property no compiler has:
  // the log was therefore empty on every run, the reader saw a positive operation count beside no
  // operations at all, and the remote-attempt guard below filtered an EMPTY list — it passed by
  // matching nothing, which is no guard. Codex finding 4905631944.
  let figma: RunOutcome["figma"];
  if (deps.figma) {
    const compiled = deps.figma.compile(document, { adapter: deps.figma.adapter(), spacing: deps.figma.spacing() });
    const ops = Array.isArray(compiled.ops) ? compiled.ops : [];
    // One line per operation, keys sorted, so two runs of one document produce the same log and a
    // diff of two logs is a diff of two specifications. An operation that cannot be serialised is
    // recorded as unserialisable rather than dropped, and fails the stage below.
    const log = ops.map((op, index) => serialiseOperation(op, index));
    const unserialisable = log.filter((line) => line.startsWith(UNSERIALISABLE)).length;
    figma = { operations: ops.length, log };
    // The guard reads the operations the compiler produced. It can now fail: an empty log, a
    // missing line, or a line naming a remote target all fail it, and an `ops` that is not an array
    // at all lands here as zero operations rather than as a silent pass.
    const remote = log.filter((line) => /https?:|api\.figma/.test(line));
    const counted = typeof compiled.count !== "number" || compiled.count === ops.length;
    add(6, "Figma specification (local adapter)", true,
      remote.length === 0 && ops.length > 0 && log.length === ops.length && unserialisable === 0 && counted,
      `${figma.operations} operations, ${log.length} log lines, ${remote.length} remote attempts` +
      `${unserialisable > 0 ? `, ${unserialisable} unserialisable` : ""}${counted ? "" : `, count ${compiled.count} disagrees`}`);
  } else {
    add(6, "Figma specification (local adapter)", false, false, "not run: no compiler supplied to this run");
  }

  // 7 — the React source, which is generated whether or not anyone compiles it.
  const outcome = exportToReact(document);
  const diagnostics = outcome.status === "exported" ? [] : outcome.diagnostics.map((d) => ({ code: d.code, severity: d.severity, message: d.message }));
  add(7, "React source generation", true, outcome.status === "exported",
    outcome.status === "exported" ? `${outcome.output.source.split("\n").length} lines` : outcome.diagnostics.map((d) => d.code).join(", "));

  return {
    ...base,
    document,
    pages,
    components,
    blocks: "expansions" in result ? result.expansions.map((e) => ({ ref: `block:${e.blockId}`, expandedTo: [...e.producedNodeIds] })) : [],
    removed: "removed" in result ? [...result.removed] : [],
    diagnostics: [
      ...advisories,
      ...diagnostics,
    ],
    source: outcome.status === "exported" ? outcome.output.source : undefined,
    theme: outcome.status === "exported" ? outcome.output.theme : undefined,
    figma,
  };
}
