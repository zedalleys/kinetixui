/**
 * pipeline.mjs — the one local workflow the three engines make when they are joined up.
 *
 * The engines already exist and this file adds no capability of its own. What it adds is the
 * ORDER, the boundary at each seam, and the one place a reader can look to see what a run decided:
 *
 *   describe → generate → validate → references → quality → figma → export → summary
 *
 * Three design positions are worth stating, because each of them is a thing this file refuses to do.
 *
 * 1. It owns no vocabulary of its own for problems. A quality finding becomes a diagnostic under
 *    its OWN code and severity, and a validator error becomes `invalid-document`. A pipeline that
 *    renamed them would be a third dialect to keep in step with two that already agree.
 *
 * 2. Blocking and non-blocking are decided once, here, and nothing downstream re-decides. A run
 *    carrying a blocking diagnostic does not reach export — not "exports with a warning". The whole
 *    point of a diagnostic severity is that someone acts on it, and an export that happens anyway
 *    is the behaviour of a system where nobody does.
 *
 * 3. A late result never wins. Stage order is sequential, but RUNS are not: a session hands out
 *    monotonic sequence numbers, and a run that finishes after a newer one started is recorded as
 *    `superseded` and does not become the session's result. Without that, a slow first request
 *    silently overwrites the answer the user is already reading, which is the hardest class of bug
 *    to see in a generator because every individual run looks correct.
 */
import { check, kebab, loadRegistries, restrictionFacts, serialize } from "./contracts.mjs";
import { buildBlueprint, mockProvider } from "./blueprint.mjs";
import { compile, inMemoryAdapter, loadSpacing } from "./figma-compiler.mjs";
import { inspect } from "./quality.mjs";
import { readPreset } from "./theme-preset.mjs";

export const STAGES = ["describe", "generate", "validate", "references", "quality", "figma", "export", "summary"];

/**
 * Diagnostic codes this layer itself raises. Quality codes are NOT listed: they arrive under their
 * own names from `quality.mjs`, and copying them here is how two lists start to differ.
 */
export const PIPELINE_CODES = {
  "generation-failed": "blocking",
  "invalid-document": "blocking",
  "unknown-reference": "blocking",
  "duplicate-identifier": "blocking",
  "figma-conflict": "blocking",
  "unsupported-requirement": "advisory",
  "unsupported-capability": "advisory",
  "export-unsupported": "advisory",
  "theme-preset-unreadable": "advisory",
  "theme-decoder-unavailable": "advisory",
};

const diag = (code, stage, message, detail) => ({
  code,
  severity: PIPELINE_CODES[code] ?? "advisory",
  stage,
  message,
  ...(detail === undefined ? {} : { detail }),
});

/** A typed generation request. Frozen, because a stage that edited the request would hide its own input. */
export function describeRequest({
  description,
  requirements = [],
  requestId,
  seed = 1,
  pageCount = 2,
  sectionsPerPage = 3,
  now = "2026-12-01T00:00:00Z",
  preset = "KX1_eyJ2IjoxfQ",
} = {}) {
  if (typeof description !== "string" || !description.trim()) {
    throw new Error("request: description must be a non-empty string");
  }
  if (!Array.isArray(requirements) || requirements.some((r) => typeof r !== "string")) {
    throw new Error("request: requirements must be an array of strings");
  }
  return Object.freeze({
    description: description.trim(),
    requirements: Object.freeze([...requirements]),
    requestId: requestId ?? `req_${Math.abs([...description].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString(16)}`,
    provider: Object.freeze({ kind: "mock", local: true, seed, pageCount, sectionsPerPage }),
    now,
    preset,
  });
}

/**
 * Which named requirements this repository can actually satisfy today.
 *
 * A requirement naming a component or block is supported. One naming a Pro capability row is NOT
 * refused — it is reported, with the reason, because M5.50 measured all eight Pro rows as `planned`
 * with no evidence and the owner's direction is that specialist restriction applies only to VERIFIED
 * commercial pro entries. So this function classifies; it never gates. Nothing here restricts MIT
 * Core, offline use, deterministic export or the accessibility audit.
 */
export function classifyRequirements(requirements, registries = loadRegistries()) {
  const facts = restrictionFacts(registries);
  const pro = new Set(
    (registries.capabilities.families ?? []).flatMap((f) =>
      (f.capabilities ?? []).filter((c) => c.tier === "pro").map((c) => c.name),
    ),
  );
  const supported = [];
  const unverifiedPro = [];
  const unknown = [];
  for (const want of requirements) {
    // A component is referenced in PascalCase and stored under its kebab slug; a block is already
    // kebab. Looking both up by the normalised form is what `registries.spaces.component.normalise`
    // is for, and skipping it reads "Button" as an unknown requirement.
    const id = kebab(want.replace(/^(component|block):/, ""));
    if (registries.spaces.component.ids.has(id) || registries.spaces.block.ids.has(id)) supported.push(want);
    else if (pro.has(want)) unverifiedPro.push(want);
    else unknown.push(want);
  }
  return { supported, unverifiedPro, unknown, verifiedProEntries: facts.verified, proEntries: facts.total };
}

/** Two compiles of the same route must agree. A route that changed shape between them is a conflict. */
export function reconcileFigma(previous, next) {
  if (!previous) return { conflicts: [], basis: "first-compile" };
  const shapeOf = (run) => {
    const map = new Map();
    let route = null;
    for (const op of run.ops) {
      if (op.route) route = op.route;
      if (route) map.set(route, (map.get(route) ?? 0) + 1);
    }
    return map;
  };
  const before = shapeOf(previous);
  const after = shapeOf(next);
  const conflicts = [];
  for (const [route, count] of after) {
    if (before.has(route) && before.get(route) !== count) {
      conflicts.push({ route, was: before.get(route), now: count });
    }
  }
  return { conflicts, basis: "compared" };
}

/**
 * What a validated document can be handed to today, measured against MERGED main rather than hoped.
 *
 * There is no document-to-code emitter in this repository: the four exporters in
 * `packages/create-theme/src/exporters/` take a `ResolvedCreateTheme`, not a `CreateProject`. So a
 * React export is not "not wired up yet", it has nothing to attach to, and this stage says so under
 * `export-unsupported` instead of emitting a file nothing produced.
 */
export async function planExport(doc, { presetOptions = {} } = {}) {
  const artefacts = [
    { name: "blueprint.json", kind: "document", bytes: serialize(doc).length },
  ];
  const diagnostics = [];
  const theme = await readPreset(doc?.designSystem?.preset, presetOptions);
  if (theme.status === "decoded") {
    artefacts.push({ name: "theme.config", kind: "design-system", via: "packages/create-preset", config: theme.config });
  } else if (theme.status === "unavailable") {
    diagnostics.push(diag("theme-decoder-unavailable", "export", "The canonical preset decoder could not be loaded, so the design system was not read.", theme.reason));
  } else {
    diagnostics.push(diag("theme-preset-unreadable", "export", "The canonical decoder rejected this document's preset.", theme.reason));
  }
  diagnostics.push(
    diag(
      "export-unsupported",
      "export",
      "No React export: merged main has no CreateProject-to-code emitter. Its four exporters take a ResolvedCreateTheme.",
      { exporters: "packages/create-theme/src/exporters", takes: "ResolvedCreateTheme" },
    ),
  );
  return { artefacts, diagnostics, reachedCodeExport: false };
}

const aborted = (signal) => Boolean(signal?.aborted);

/**
 * Run one request all the way through. Never throws for a bad document — a refusal is a result.
 *
 * `generate` is injectable so a test can make generation slow, hang or fail without a fake provider
 * pretending to be one; the seam under test is this stage's timeout, not the provider's honesty.
 */
export async function runPipeline(request, {
  registries = loadRegistries(),
  spacing = loadSpacing(),
  adapter = inMemoryAdapter(),
  previousFigma = null,
  signal,
  timeoutMs = 0,
  generate,
  presetOptions = {},
} = {}) {
  const diagnostics = [];
  const reached = [];
  const at = (stage) => (reached.push(stage), stage);
  const stop = (status, stage, extra = {}) => ({
    status,
    requestId: request.requestId,
    stage,
    reached: [...reached],
    diagnostics,
    blocking: diagnostics.filter((d) => d.severity === "blocking"),
    ...extra,
  });

  at("describe");
  if (aborted(signal)) return stop("cancelled", "describe");

  // ---- generate -------------------------------------------------------------------------------
  at("generate");
  const run = generate ?? (async () => buildBlueprint({
    brief: request.description,
    provider: mockProvider(request.provider),
    preset: request.preset,
    now: request.now,
    registries,
    requestId: request.requestId,
  }));
  let built;
  let timer;
  try {
    // The timer is cleared in `finally`, never unref'd: an unref'd timer does not hold the event
    // loop open, so under a test runner the loop drains while the race is still pending and the
    // run is cancelled instead of timing out — the failure wears the wrong name.
    built = timeoutMs > 0
      ? await Promise.race([
          Promise.resolve().then(run),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("pipeline: generation timed out")), timeoutMs); }),
        ])
      : await Promise.resolve().then(run);
  } catch (error) {
    const message = String(error?.message ?? error);
    const timedOut = /timed out/.test(message);
    // A proposal naming something the registries do not know is its own problem, not a generic failure.
    const code = /unknown (domain|block ref|component ref)|must be block:/.test(message) ? "unknown-reference" : "generation-failed";
    diagnostics.push(diag(code, "generate", message));
    return stop(timedOut ? "timeout" : "failed", "generate");
  } finally {
    clearTimeout(timer);
  }
  if (aborted(signal)) return stop("cancelled", "generate");
  const doc = built.doc;

  // ---- validate -------------------------------------------------------------------------------
  at("validate");
  const verdict = check(doc, { registries });
  if (!verdict.ok) {
    for (const error of verdict.errors) {
      const code = error.code ?? "invalid-document";
      const mapped = code === "node-id-duplicate" ? "duplicate-identifier" : "invalid-document";
      diagnostics.push(diag(mapped, "validate", error.message ?? String(error), { canonicalCode: code }));
    }
    return stop("rejected", "validate", { doc });
  }

  // ---- references -----------------------------------------------------------------------------
  at("references");
  const requirements = classifyRequirements(request.requirements, registries);
  for (const name of requirements.unverifiedPro) {
    diagnostics.push(diag("unsupported-capability", "references",
      `"${name}" is a commercial pro capability row with status planned and no evidence, so it cannot be built today. It is reported, not restricted: ${requirements.verifiedProEntries} of ${requirements.proEntries} pro entries are verified.`));
  }
  for (const name of requirements.unknown) {
    diagnostics.push(diag("unsupported-requirement", "references", `"${name}" resolves to no component, block or capability in this repository.`));
  }

  // ---- quality --------------------------------------------------------------------------------
  at("quality");
  const audit = inspect(doc, { registries, spacing });
  for (const finding of audit.findings) {
    diagnostics.push({ code: finding.code, severity: finding.severity, stage: "quality", message: finding.message, detail: finding.path });
  }

  // ---- figma ----------------------------------------------------------------------------------
  at("figma");
  let figma = null;
  try {
    figma = compile(doc, { adapter, spacing, registries });
  } catch (error) {
    diagnostics.push(diag("generation-failed", "figma", String(error?.message ?? error)));
    return stop("rejected", "figma", { doc });
  }
  const reconciliation = reconcileFigma(previousFigma, figma);
  for (const conflict of reconciliation.conflicts) {
    diagnostics.push(diag("figma-conflict", "figma",
      `Route ${conflict.route} compiled to ${conflict.now} ops where the previous run produced ${conflict.was}.`, conflict));
  }
  if (aborted(signal)) return stop("cancelled", "figma", { doc, figma });

  // ---- export ---------------------------------------------------------------------------------
  const blocking = diagnostics.filter((d) => d.severity === "blocking");
  if (blocking.length > 0) {
    return stop("blocked", "quality", { doc, figma, reconciliation, requirements, audit });
  }
  at("export");
  const exported = await planExport(doc, { presetOptions });
  diagnostics.push(...exported.diagnostics);

  // ---- summary --------------------------------------------------------------------------------
  at("summary");
  return stop("ok", "summary", {
    doc,
    figma,
    reconciliation,
    requirements,
    audit,
    exported,
    summary: {
      name: doc.name,
      domain: doc.domain,
      pages: doc.pages.length,
      nodes: Object.keys(doc.provenance).length,
      routes: doc.pages.map((p) => p.route),
      figmaOps: figma.count,
      worst: audit.worst,
      artefacts: exported.artefacts.map((a) => a.name),
    },
  });
}

/**
 * A session, which exists only to make "an older request must not overwrite a newer result" true.
 *
 * `run` is sequenced on entry, not on completion. Anything that lands while a higher sequence is
 * outstanding is returned to its own caller — it is not a lie, it happened — but it is marked
 * `superseded` and `latest` keeps the newer result.
 */
export function createSession() {
  let issued = 0;
  let newest = 0;
  let latest = null;
  const controllers = new Map();

  return {
    get latest() { return latest; },
    get issued() { return issued; },
    cancel(requestId) {
      const controller = controllers.get(requestId);
      if (!controller) return false;
      controller.abort();
      return true;
    },
    async run(request, options = {}) {
      const seq = ++issued;
      newest = seq;
      const controller = new AbortController();
      controllers.set(request.requestId, controller);
      const signal = options.signal
        ? anySignal([options.signal, controller.signal])
        : controller.signal;
      try {
        const result = await runPipeline(request, { ...options, signal });
        const stale = seq < newest;
        const stamped = { ...result, seq, superseded: stale };
        if (!stale) latest = stamped;
        return stamped;
      } finally {
        controllers.delete(request.requestId);
      }
    },
  };
}

/** Node 22 has no AbortSignal.any in every build this repo runs on, so compose by hand. */
function anySignal(signals) {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) { controller.abort(); break; }
    signal.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return controller.signal;
}
