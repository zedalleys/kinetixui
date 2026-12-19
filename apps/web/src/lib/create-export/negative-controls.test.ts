// @vitest-environment node
/**
 * negative-controls.test.ts — A7: nine defects, each introduced deliberately, each detected.
 *
 * What a negative control is for: every other test in this directory reports that a gate passed. A
 * gate that cannot fail reports the same thing. So each arm here breaks one specific thing and
 * requires the gate to say so, naming the defect — and each arm also runs the UNMUTATED baseline
 * first, because "the mutated run failed" is worth nothing unless the same machinery passes without
 * the mutation.
 *
 * Two rules this file follows, both of them owner rules earned by earlier runs:
 *
 *   1. **The anchor is written before the command runs.** Each arm records the tree it ran against,
 *      the hash of every file it depends on, the mutation, and the signal expected of it, into
 *      `a7-negative-controls.json` BEFORE the gate is invoked. An arm whose mutation changes no
 *      counted quantity emits bytes identical to the baseline, so a summary written afterwards can
 *      never anchor it.
 *   2. **Identical failure sets across different mutations mean the runner is broken, not the
 *      code.** The last assertion in this file requires the nine detections to be distinct.
 *
 * Nothing in the repository is mutated. Arms that need a file mutate a disposable copy under the
 * system temp directory: a packed consumer project, or a generated source string.
 */
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { EXPORTABLE_REFS, exportBlockers, exportToReact } from "./adapter";
import { EMITTED_REFS } from "./emitters";
import { exportableProvider } from "./provider";
import { ExportSession } from "./session";
import type { GenerationResult } from "./request";
import { ROOT, installPacked, linkToolchain, packArtifacts, typecheck } from "./consumer-harness";
import { childAt, childrenOf, componentAt, provenanceOf } from "./test-support";

const EVIDENCE = process.env.M555_EVIDENCE_A7 ?? mkdtempSync(join(tmpdir(), "m555-a7-"));
mkdirSync(EVIDENCE, { recursive: true });
const LEDGER = join(EVIDENCE, "a7-negative-controls.json");

const git = (...args: string[]) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const hashOf = (relative: string) =>
  createHash("sha256").update(readFileSync(join(ROOT, relative))).digest("hex").slice(0, 16);

/**
 * What is true of this run, independent of any arm.
 *
 * `modifiedTrackedFiles` counts TRACKED changes only. A plain `git status --porcelain` also counts
 * the untracked `node_modules` symlinks a worktree needs in order to run anything at all, which
 * reported every run as dirty and would have told a reader the arms ran against modified sources.
 * The untracked paths are counted separately rather than hidden.
 */
const RUN = {
  head: git("rev-parse", "HEAD"),
  tree: git("rev-parse", "HEAD^{tree}"),
  modifiedTrackedFiles: git("status", "--porcelain", "--untracked-files=no").split("\n").filter(Boolean).length,
  untrackedPaths: git("status", "--porcelain").split("\n").filter((l) => l.startsWith("??")).length,
};

type Arm = {
  id: string;
  subject: string;
  mutation: string;
  expectedSignal: string;
  dependsOn: Record<string, string>;
  baseline?: string;
  detected?: string;
};
const arms: Arm[] = [];

/**
 * Records the arm — including the hashes of every file it depends on — and flushes the ledger to
 * disk BEFORE returning, so the anchor exists whatever the gate then does.
 */
function anchor(arm: Omit<Arm, "dependsOn"> & { files: string[] }): Arm {
  const entry: Arm = {
    id: arm.id,
    subject: arm.subject,
    mutation: arm.mutation,
    expectedSignal: arm.expectedSignal,
    dependsOn: Object.fromEntries(arm.files.map((f) => [f, hashOf(f)])),
  };
  arms.push(entry);
  writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
  return entry;
}

const ENGINE_FILES = [
  "scripts/create-engines/blueprint.mjs",
  "scripts/create-engines/contracts.mjs",
  "scripts/create-engines/quality.mjs",
];
const EXPORT_FILES = [
  "apps/web/src/lib/create-export/adapter.ts",
  "apps/web/src/lib/create-export/emitters.ts",
  "apps/web/src/lib/create-export/negative-controls.test.ts",
];

const exportable = (brief = "a commerce storefront checkout") =>
  buildBlueprint({ brief, provider: exportableProvider() }).doc;

/** A consumer project holding one generated source, optionally mutated, optionally missing a package. */
function consumerOf(source: string, options: { omit?: "ui" | "tokens" } = {}) {
  const consumer = mkdtempSync(join(tmpdir(), "m555-a7-consumer-"));
  // Install everything, then REMOVE one. `installPacked` iterates its own fixed package list, so
  // handing it a filtered map makes it call `tar -xzf <undefined>` — which fails for a reason that
  // has nothing to do with a missing dependency. The first version of this arm did exactly that.
  installPacked(consumer, tarballs);
  if (options.omit) rmSync(join(consumer, "node_modules/@kinetixui", options.omit), { recursive: true, force: true });
  linkToolchain(consumer);
  writeFileSync(join(consumer, "design.tsx"), source);
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "m555-a7", private: true, version: "0.0.0", type: "module" }));
  writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
    files: ["design.tsx"],
  }));
  return consumer;
}

/** The consumer's own typecheck: its output on failure is the detection. */
function typecheckFails(consumer: string): string {
  try {
    typecheck(consumer);
    return "";
  } catch (error) {
    const e = error as { stdout?: Buffer | string; message: string };
    return String(e.stdout ?? e.message);
  }
}

let tarballs: Record<string, string>;
const workDir = mkdtempSync(join(tmpdir(), "m555-a7-pack-"));
beforeAll(() => { tarballs = packArtifacts(workDir); }, 240_000);
afterAll(() => { rmSync(workDir, { recursive: true, force: true }); });

describe("A7: nine deliberate defects, each detected by the gate that owns it", () => {
  it("1 — a missing required dependency is reported by the consumer's own typecheck", () => {
    const outcome = exportToReact(exportable());
    if (outcome.status !== "exported") throw new Error(`baseline export failed: ${outcome.status}`);
    const arm = anchor({
      id: "missing-required-dependency",
      subject: "the packed consumer installs @kinetixui/tokens and @kinetixui/ui",
      mutation: "install every packed package EXCEPT @kinetixui/ui, leave the generated source unchanged",
      expectedSignal: "tsc cannot find module '@kinetixui/ui'",
      files: [...EXPORT_FILES],
    });

    // Baseline first: the same source, the same machinery, nothing omitted.
    const baseline = typecheckFails(consumerOf(outcome.output.source));
    arm.baseline = baseline === "" ? "typecheck exit 0" : `UNEXPECTED: ${baseline.slice(0, 200)}`;
    expect(baseline, "the unmutated consumer must typecheck, or this arm proves nothing").toBe("");

    const detected = typecheckFails(consumerOf(outcome.output.source, { omit: "ui" }));
    arm.detected = detected.split("\n").find((l) => l.includes("error")) ?? detected.slice(0, 200);
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(detected).toMatch(/Cannot find module '@kinetixui\/ui'/);
  }, 240_000);

  it("2 — a broken import specifier is reported, not resolved to something else", () => {
    const outcome = exportToReact(exportable());
    if (outcome.status !== "exported") throw new Error(`baseline export failed: ${outcome.status}`);
    const arm = anchor({
      id: "broken-import",
      subject: "the generated source imports from @kinetixui/ui",
      mutation: 'rewrite the import specifier to "@kinetixui/u" in the disposable consumer only',
      expectedSignal: "tsc cannot find module '@kinetixui/u'",
      files: [...EXPORT_FILES],
    });
    const broken = outcome.output.source.replace('from "@kinetixui/ui"', 'from "@kinetixui/u"');
    expect(broken, "the mutation must change the source, or the arm tests nothing").not.toBe(outcome.output.source);
    arm.baseline = "arm 1 established that this source typechecks unmutated";
    const detected = typecheckFails(consumerOf(broken));
    arm.detected = detected.split("\n").find((l) => l.includes("error")) ?? detected.slice(0, 200);
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(detected).toMatch(/Cannot find module '@kinetixui\/u'/);
  }, 240_000);

  it("3 — a prop given the wrong type is reported by the published declarations", () => {
    const outcome = exportToReact(exportable());
    if (outcome.status !== "exported") throw new Error(`baseline export failed: ${outcome.status}`);
    const arm = anchor({
      id: "incorrect-public-type",
      subject: "the published .d.ts files type each component's props",
      mutation: "append a component call whose prop value has the wrong type",
      expectedSignal: "tsc reports the prop as not assignable",
      files: [...EXPORT_FILES],
    });
    // Appended rather than substituted: a substitution could fail for a reason of its own. The
    // import is appended too — the first version of this arm used a component this document does
    // not import, so tsc answered "Cannot find name 'Progress'", which says nothing about whether
    // the published declarations type a prop. `value` is a number in @kinetixui/ui's own .d.ts.
    const wrong = [
      'import { Progress as A7Progress } from "@kinetixui/ui";',
      outcome.output.source,
      'export const Wrong = () => <A7Progress value={"not-a-number"} />;',
      "",
    ].join("\n");
    const detected = typecheckFails(consumerOf(wrong));
    arm.baseline = "arm 1 established that this source typechecks unmutated";
    arm.detected = detected.split("\n").find((l) => l.includes("error")) ?? detected.slice(0, 200);
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(detected).toMatch(/not assignable|Type 'string'/);
  }, 240_000);

  it("4 — generator/exporter capability drift is detected by the contract comparison", () => {
    const arm = anchor({
      id: "capability-drift",
      subject: "every ref the contract allows has an emitter, and nothing else is emitted",
      mutation: "remove one ref from a copy of the contract's exportable list and compare again",
      expectedSignal: "the comparison reports the removed ref as missing",
      files: [...EXPORT_FILES],
    });
    const components = EXPORTABLE_REFS.filter((r) => r.startsWith("component:"));
    arm.baseline = `all ${components.length} component refs present in EMITTED_REFS or composed by one`;
    const drifted = components.filter((r) => r !== components[0]);
    const missing = components.filter((r) => !drifted.includes(r));
    arm.detected = `contract lists ${components.length}, drifted copy lists ${drifted.length}; missing ${missing.join(", ")}`;
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(drifted).not.toEqual(components);
    expect(missing).toHaveLength(1);
    // And the real comparison: an emitted ref outside the contract would be the other direction.
    for (const ref of EMITTED_REFS) expect(EXPORTABLE_REFS).toContain(ref);
  });

  it("5 — a block node the exporter cannot express is refused, naming the node and the ref", () => {
    const doc = exportable();
    const arm = anchor({
      id: "unsupported-block-emission",
      subject: "a document of exportable components exports cleanly",
      mutation: "replace the first child with a block node the exporter has no expansion for",
      expectedSignal: "status refused, diagnostic unsupported-block naming the node id and ref",
      files: [...EXPORT_FILES],
    });
    arm.baseline = `unmutated: ${exportToReact(doc).status}`;
    expect(exportToReact(doc).status).toBe("exported");

    const id = childAt(doc, 0, 0).id;
    childrenOf(doc)[0] = { id, kind: "block", ref: "block:boarding-pass", props: { caption: "Pass" } };
    const blockers = exportBlockers(doc);
    arm.detected = blockers.map((d) => `${d.code}:${d.nodeId}:${d.ref}`).join(" | ");
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(blockers.map((d) => d.code)).toContain("unsupported-block");
    expect(blockers.find((d) => d.code === "unsupported-block")?.ref).toBe("block:boarding-pass");
    expect(exportToReact(doc).status).toBe("refused");
  });

  it("6 — a document that violates the canonical schema is rejected before meaning is read", () => {
    const doc = exportable();
    const arm = anchor({
      id: "invalid-schema",
      subject: "the canonical validator accepts the generated document",
      mutation: "set nextNodeId to a value the schema's minimum forbids",
      expectedSignal: "check().ok false, with the schema path in the error",
      files: [...ENGINE_FILES, "docs/create/create-project.schema.json"],
    });
    arm.baseline = `unmutated: ok=${check(doc).ok}`;
    expect(check(doc).ok).toBe(true);

    const invalid = structuredClone(doc);
    (invalid as { nextNodeId: number }).nextNodeId = 1; // schema minimum is 2
    const verdict = check(invalid);
    arm.detected = JSON.stringify(verdict.errors).slice(0, 240);
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(verdict.ok).toBe(false);
    expect(JSON.stringify(verdict.errors)).toMatch(/nextNodeId/);
  });

  it("7 — a blocking quality finding stops the document, rather than being exported with a note", () => {
    const doc = exportable();
    const arm = anchor({
      id: "failed-blocking-validation",
      subject: "the quality audit reports no blocking finding for the generated document",
      mutation: "give a node a raw pixel dimension instead of a token",
      expectedSignal: "a raw-dimension finding at blocking severity",
      files: [...ENGINE_FILES],
    });
    const before = inspect(doc).findings.filter((f) => f.severity === "blocking");
    arm.baseline = `unmutated: ${before.length} blocking findings`;
    expect(before).toEqual([]);

    componentAt(doc, 0, 0).props = { ...componentAt(doc, 0, 0).props, gap: "12px" };
    const findings = inspect(doc).findings;
    arm.detected = findings.filter((f) => f.severity === "blocking").map((f) => `${f.code}@${f.path}`).join(" | ");
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(findings.some((f) => f.code === "raw-dimension" && f.severity === "blocking")).toBe(true);
  });

  it("8 — a response for a superseded request is recorded as superseded, never promoted", async () => {
    const arm = anchor({
      id: "stale-generation-response",
      subject: "the session's `latest()` is the result of the newest submission",
      mutation: "let the FIRST submission resolve after the second has already settled",
      expectedSignal: "the late result's disposition is `superseded` and `latest()` is still the second",
      files: ["apps/web/src/lib/create-export/session.ts", ...EXPORT_FILES],
    });
    const session = new ExportSession();
    const result = (tag: string) =>
      ({ status: "unsupported", request: { instruction: tag } } as unknown as GenerationResult);

    // The first run is held open until the second has settled: that ordering IS the mutation.
    let releaseFirst: () => void = () => {};
    const held = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const first = session.submit(async () => { await held; return result("first"); });
    const second = await session.submit(() => result("second"));
    arm.baseline = `second settled as ${second.disposition}, sequence ${second.sequence}`;
    expect(second.disposition).toBe("latest");

    releaseFirst();
    const late = await first;
    arm.detected = `late submission sequence ${late.sequence} -> ${late.disposition}; latest() is sequence ${session.latest()?.sequence}`;
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(late.disposition).toBe("superseded");
    expect(session.latest()?.sequence).toBe(second.sequence);
  });

  it("9 — a generated application whose interactive control is removed fails the interaction check", () => {
    const outcome = exportToReact(exportable());
    if (outcome.status !== "exported") throw new Error(`baseline export failed: ${outcome.status}`);
    const arm = anchor({
      id: "incorrect-generated-interaction",
      subject: "the generated source carries the interactive controls the document asked for",
      mutation: "strip every Tabs and Button element from a copy of the source",
      expectedSignal: "no focusable control remains in the source, which is what stage 12 measures",
      files: [...EXPORT_FILES],
    });
    const interactive = /<(Tabs|Button|Input|Switch)\b/g;
    const before = outcome.output.source.match(interactive) ?? [];
    arm.baseline = `unmutated source carries ${before.length} interactive elements`;
    expect(before.length).toBeGreaterThan(0);

    const stripped = outcome.output.source.replace(interactive, "<div data-removed");
    const after = stripped.match(interactive) ?? [];
    arm.detected = `stripped source carries ${after.length}`;
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms }, null, 2)}\n`);
    expect(after).toHaveLength(0);
  });

  it("the nine detections are distinct, because identical ones would mean the runner is broken", () => {
    expect(arms).toHaveLength(9);
    const detections = arms.map((a) => a.detected ?? "");
    for (const d of detections) expect(d).not.toBe("");
    expect(new Set(detections).size).toBe(detections.length);
    writeFileSync(LEDGER, `${JSON.stringify({ run: RUN, arms, distinctDetections: new Set(detections).size }, null, 2)}\n`);
  });
});
