/**
 * harness.mjs — the local demonstration surface, as a terminal program.
 *
 *   node --experimental-strip-types scripts/create-engines/harness.mjs --list
 *   node --experimental-strip-types scripts/create-engines/harness.mjs --fixture commerce-storefront
 *   node --experimental-strip-types scripts/create-engines/harness.mjs --describe "an education dashboard"
 *   … --cancel-at before-generate|after-generate     … --retry 2     … --json
 *
 * Why this is not a page. The website's Create surface is frozen, a new public route is explicitly
 * not authorized, and the thing being demonstrated is a pipeline whose entire output is text and
 * structure. A terminal harness shows every stage, every diagnostic and the node tree without
 * touching a single file another track owns, and it cannot be mistaken for a shipped feature —
 * which a route in the app, however it was labelled, eventually would be.
 *
 * Every run says MOCK PROVIDER · LOCAL ONLY at the top. Not decoration: the one claim this must
 * never leave ambiguous is whether a model was called, and the honest answer is that none was.
 */
import { FIXTURES, fixture } from "./fixtures.mjs";
import { createSession, describeRequest, runPipeline } from "./pipeline.mjs";

const BANNER = "MOCK PROVIDER · LOCAL ONLY · no network, no paid request, no Figma write";

export function parseArgs(argv) {
  const out = { retry: 0 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--list") out.list = true;
    else if (arg === "--json") out.json = true;
    else if (arg === "--fixture") out.fixture = argv[++i];
    else if (arg === "--describe") out.describe = argv[++i];
    else if (arg === "--cancel-at") out.cancelAt = argv[++i];
    else if (arg === "--retry") out.retry = Number(argv[++i] ?? 0);
    else if (arg === "--seed") out.seed = Number(argv[++i] ?? 1);
    else throw new Error(`harness: unknown argument ${arg}`);
  }
  return out;
}

/** The example prompts a reader needs before they can type anything useful. */
export const examplePrompts = () => FIXTURES.map((f) => ({ id: f.id, label: f.label, description: f.description }));

/** The node tree, as a tree. Three levels is all v1 has, so no recursion theatre. */
export function nodeTree(doc) {
  const lines = [];
  for (const page of doc.pages) {
    lines.push(`${page.route}  ${page.name}  [${page.id}]`);
    lines.push(`  └ ${page.root.kind} ${page.root.name ?? ""} (#${page.root.id})`.trimEnd());
    for (const child of page.root.children ?? []) {
      const props = child.props ? ` ${Object.entries(child.props).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(" ")}` : "";
      lines.push(`     • ${child.kind} ${child.ref} (#${child.id})${props}`);
    }
  }
  return lines;
}

export function inventory(doc) {
  const counts = new Map();
  for (const page of doc.pages) {
    for (const child of page.root.children ?? []) counts.set(child.ref, (counts.get(child.ref) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([ref, n]) => ({ ref, n }));
}

export function render(result, { request, attempt } = {}) {
  const out = [BANNER, ""];
  out.push(`request   ${request?.requestId ?? result.requestId}${attempt > 1 ? `  (attempt ${attempt})` : ""}`);
  out.push(`state     ${result.status.toUpperCase()} at ${result.stage}`);
  out.push(`stages    ${result.reached.join(" → ")}`);
  if (result.doc) {
    out.push("", `blueprint ${result.doc.name} · ${result.doc.domain} · ${result.doc.pages.length} pages · ${Object.keys(result.doc.provenance).length} nodes`);
    out.push("", "pages and nodes");
    for (const line of nodeTree(result.doc)) out.push(`  ${line}`);
    out.push("", "inventory");
    for (const { ref, n } of inventory(result.doc)) out.push(`  ${String(n).padStart(2)} × ${ref}`);
  }
  if (result.audit) {
    out.push("", `accessibility and quality  ${result.audit.findings.length === 0 ? "no findings" : `${result.audit.findings.length} findings, worst ${result.audit.worst}`}`);
    for (const f of result.audit.findings) out.push(`  ${f.severity.padEnd(8)} ${f.code}  ${f.message}`);
  }
  if (result.requirements) {
    const { unverifiedPro, unknown, verifiedProEntries, proEntries } = result.requirements;
    if (unverifiedPro.length || unknown.length) {
      out.push("", "unsupported requirements");
      for (const name of unverifiedPro) out.push(`  pro       ${name} — planned, no evidence (${verifiedProEntries} of ${proEntries} pro entries verified). Reported, not restricted.`);
      for (const name of unknown) out.push(`  unknown   ${name} — no component, block or capability by that name`);
    }
  }
  if (result.figma) {
    out.push("", `figma     ${result.figma.count} ops across ${result.figma.pages.length} page frames (in-memory adapter)`);
    for (const op of result.figma.ops.slice(0, 6)) out.push(`  ${op.op} ${op.handle ?? ""} ${op.name ?? op.route ?? ""}`.trimEnd());
    if (result.figma.ops.length > 6) out.push(`  … ${result.figma.ops.length - 6} more`);
    if (result.reconciliation?.conflicts?.length) {
      out.push("  conflicts:");
      for (const c of result.reconciliation.conflicts) out.push(`    ${c.route}: was ${c.was} ops, now ${c.now}`);
    }
  }
  if (result.exported) {
    out.push("", "export");
    for (const a of result.exported.artefacts) out.push(`  available   ${a.name} (${a.kind})`);
    for (const d of result.exported.diagnostics) out.push(`  unavailable ${d.code} — ${d.message}`);
  }
  const blocking = result.diagnostics.filter((d) => d.severity === "blocking");
  if (blocking.length) {
    out.push("", "blocking diagnostics — this run did not reach export");
    for (const d of blocking) out.push(`  ${d.code} @ ${d.stage}  ${d.message}`);
  }
  return out.join("\n");
}

/**
 * The pipeline checks for cancellation at its stage boundaries, so the harness can only cancel
 * where the pipeline can observe it: before generation starts, or once generation has returned.
 * Naming the options after the checkpoints rather than after a stage keeps the output truthful —
 * an earlier spelling of this offered `--cancel-at figma` and then reported `CANCELLED at generate`.
 */
export async function main(argv = process.argv.slice(2), log = console.log) {
  const args = parseArgs(argv);
  if (args.list || (!args.fixture && !args.describe)) {
    log(BANNER);
    log("\nexample prompts:");
    for (const p of examplePrompts()) log(`  --fixture ${p.id.padEnd(26)} ${p.label}\n      ${p.description}`);
    log("\nor: --describe \"<your own application description>\"  [--seed N] [--cancel-at before-generate|after-generate] [--retry N] [--json]");
    return 0;
  }

  const chosen = args.fixture ? fixture(args.fixture) : null;
  if (args.fixture && !chosen) {
    log(`harness: no fixture called ${args.fixture}. Try --list.`);
    return 1;
  }
  const request = describeRequest({
    description: chosen ? chosen.description : args.describe,
    requirements: chosen ? chosen.requirements : [],
    ...(args.seed === undefined ? {} : { seed: args.seed }),
  });

  const session = createSession();
  let result;
  for (let attempt = 1; attempt <= Math.max(1, args.retry + 1); attempt += 1) {
    const options = {};
    if (args.cancelAt === "before-generate") {
      const controller = new AbortController();
      controller.abort();
      options.signal = controller.signal;
    } else if (args.cancelAt === "after-generate") {
      const controller = new AbortController();
      options.signal = controller.signal;
      options.generate = async () => {
        const { buildBlueprint, mockProvider } = await import("./blueprint.mjs");
        const built = buildBlueprint({ brief: request.description, provider: mockProvider(request.provider), preset: request.preset, now: request.now, requestId: request.requestId });
        controller.abort();
        return built;
      };
    }
    result = await session.run(request, options);
    if (result.status === "ok" || result.status === "cancelled") {
      log(args.json ? JSON.stringify(result.summary ?? { status: result.status, stage: result.stage }, null, 2) : render(result, { request, attempt }));
      return result.status === "ok" ? 0 : 2;
    }
    if (attempt > args.retry) break;
    log(`attempt ${attempt} ended ${result.status} at ${result.stage}; retrying`);
  }
  log(args.json ? JSON.stringify({ status: result.status, stage: result.stage, diagnostics: result.diagnostics }, null, 2) : render(result, { request }));
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then((code) => process.exit(code));
}
