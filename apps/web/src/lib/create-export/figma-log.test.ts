// @vitest-environment node
/**
 * figma-log.test.ts — the Figma operation log is the compiler's actual output, and its guard can fail.
 *
 * Codex finding 4905631944, on the reviewed parent `52d9946f`: step 6 read `compiled.log`, and
 * `figma-compiler.mjs` returns `{ ops, count, pages, adapter }` — there is no `log`. Two things
 * followed, and the second is the worse one:
 *
 *   1. the reader saw a positive operation count beside an EMPTY `figma-operations.log`, so the
 *      specification could not be inspected at all;
 *   2. the step's own "nothing left this process" guard filtered that empty list, so it passed by
 *      matching nothing. A remote operation would not have failed it.
 *
 * `assertLocalOnly` inside the compiler is a real check and did run, so nothing escaped; what was
 * missing is any proof of that in the run the reader is shown. The arms below drive the real
 * compiler for the positive case and inert stub compilers for every failure mode, so nothing here
 * performs or imitates a remote operation.
 */
import { describe, expect, it } from "vitest";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { compile, inMemoryAdapter, loadSpacing } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { validateProps } from "../create-studio/registry";
import { namesRemoteTarget } from "./figma-operations";
import { runGeneration, type RunDependencies } from "./run";

const BRIEF = "an agriculture monitoring dashboard for a greenhouse";

const deps = (figma?: RunDependencies["figma"]): RunDependencies => ({
  buildBlueprint: buildBlueprint as never,
  check: check as never,
  inspect: inspect as never,
  validateProps: validateProps as never,
  registries: loadRegistries(),
  classifyRequirements: classifyRequirements as never,
  figma: figma ?? { compile: compile as never, adapter: inMemoryAdapter, spacing: loadSpacing },
});

/** A compiler that returns exactly what the arm wants to see handled. Inert: it compiles nothing. */
const stub = (result: unknown): RunDependencies["figma"] => ({
  compile: () => result as { ops?: unknown[]; count?: number },
  adapter: () => ({}),
  spacing: () => ({}),
});

const step6 = (outcome: ReturnType<typeof runGeneration>) => outcome.stages.find((s) => s.n === 6)!;

describe("the operation log comes from the compiler's own operations", () => {
  it("writes one line per operation, and the count, the log and the compiler agree", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog01" }, deps());
    const figma = outcome.figma!;
    // The arm the parent fails: the log is as long as the operation count, and neither is zero.
    expect(figma.operations).toBeGreaterThan(0);
    expect(figma.log.length).toBe(figma.operations);
    // Every line is the operation itself, written down — not a summary and not a placeholder.
    const first = JSON.parse(figma.log[0]) as Record<string, unknown>;
    expect(Object.keys(first)).toContain("op");
    expect(figma.log.join("\n")).toMatch(/"op":"create(Frame|Text)"/);
    expect(figma.log.some((line) => line.includes('"op":"appendChild"'))).toBe(true);
    const detail = step6(outcome).detail;
    expect(detail).toBe(`${figma.operations} operations, ${figma.operations} log lines, 0 remote attempts`);
    expect(step6(outcome).passed).toBe(true);
  });

  it("writes the same log twice for the same document, so two logs can be compared", () => {
    const once = runGeneration({ brief: BRIEF, requestId: "req_figlog02" }, deps()).figma!.log;
    const twice = runGeneration({ brief: BRIEF, requestId: "req_figlog03" }, deps()).figma!.log;
    expect(twice).toEqual(once);
    // Keys are sorted, which is what makes that equality a property of the document rather than of
    // the order the compiler happened to build each object in.
    for (const line of once.slice(0, 5)) {
      const keys = Object.keys(JSON.parse(line) as Record<string, unknown>);
      expect(keys).toEqual([...keys].sort((a, b) => a.localeCompare(b)));
    }
  });

  it("keeps the operations, the pages and the displayed specification in step", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog04" }, deps());
    // One createFrame per page at least, and every page in the inventory is named in the log.
    for (const page of outcome.pages!) expect(outcome.figma!.log.join("\n")).toContain(page.id);
    expect(outcome.figma!.log.filter((l) => l.includes('"op":"createFrame"')).length).toBeGreaterThanOrEqual(outcome.pages!.length);
  });
});

describe("the guard can fail, which is what makes it a guard", () => {
  it("fails on an empty operation collection instead of passing over nothing", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog05" }, deps(stub({ ops: [], count: 0 })));
    expect(outcome.figma).toEqual({ operations: 0, log: [] });
    expect(step6(outcome).passed).toBe(false);
    expect(step6(outcome).detail).toBe("0 operations, 0 log lines, 0 remote attempts");
  });

  it("fails on malformed compiler output rather than reading it as a clean run", () => {
    for (const malformed of [{}, { ops: "nope" }, { ops: null, count: 3 }, { log: ["createFrame"] }]) {
      const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog06" }, deps(stub(malformed)));
      expect(step6(outcome).passed, JSON.stringify(malformed)).toBe(false);
      expect(outcome.figma!.operations, JSON.stringify(malformed)).toBe(0);
    }
  });

  it("fails when a SUPPORTED operation names a remote target — the check the parent could not perform", () => {
    // A schema-valid operation whose own `name` field carries the URL: it is logged verbatim, so the
    // reader can see exactly what was attempted, and it still fails the stage.
    const url = "https://api.figma.com/v1/files/abc/nodes";
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog07" }, deps(stub({
      ops: [
        { op: "createFrame", handle: "fig_1", name: "Home" },
        { op: "createFrame", handle: "fig_2", name: url },
      ],
      count: 2,
    })));
    expect(step6(outcome).passed).toBe(false);
    expect(step6(outcome).detail).toBe("2 operations, 2 log lines, 1 remote attempts");
    // The offending operation is in the log, read as the operation it is rather than as text. The
    // host is compared WHOLE, through the production contract itself: a substring check would also
    // be true of `https://api.figma.com.evil.test`, which is CodeQL alert 32 on the parent's form of
    // this line (js/incomplete-url-substring-sanitization).
    const logged = outcome.figma!.log.map((line) => JSON.parse(line) as { name?: string });
    const offending = logged.filter((op) => typeof op.name === "string" && namesRemoteTarget(op.name));
    expect(offending).toHaveLength(1);
    expect(new URL(offending[0]!.name!).hostname).toBe("api.figma.com");
    // And the test's own subject, stated against the contract rather than against a spelling: a host
    // that merely CONTAINS ours is a different host, and is caught on the scheme instead.
    expect(namesRemoteTarget("https://api.figma.com.evil.test/v1/files")).toBe(true);
    expect(namesRemoteTarget("api.figma.com.evil.test")).toBe(false);
  });

  it("rejects an UNSUPPORTED operation that names a remote target, and reports both", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog10" }, deps(stub({
      ops: [
        { op: "createFrame", handle: "fig_1", name: "Home" },
        { op: "postNode", url: "https://api.figma.com/v1/files/abc/nodes" },
      ],
      count: 2,
    })));
    expect(step6(outcome).passed).toBe(false);
    // Both facts are on the record: the shape is not one this adapter produces, AND it was a remote
    // attempt. Detecting the second does not depend on accepting the first.
    expect(step6(outcome).detail).toBe("2 operations, 2 log lines, 1 remote attempts, 1 rejected");
    expect(outcome.figma!.log[1]).toBe('rejected operation 1: unsupported operation "postNode"');
  });

  it("names an operation it cannot accept, and fails, rather than dropping it", () => {
    // A cycle, which the parent's generic serialiser could only report by throwing. The schema
    // refuses it earlier and for a plainer reason: `self` is not a field any operation has.
    const circular: Record<string, unknown> = { op: "createFrame" };
    circular.self = circular;
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog08" }, deps(stub({ ops: [circular], count: 1 })));
    expect(outcome.figma!.operations).toBe(1);
    expect(outcome.figma!.log).toEqual(['rejected operation 0: createFrame carries an unsupported field "self"']);
    expect(step6(outcome).passed).toBe(false);
    expect(step6(outcome).detail).toContain("1 rejected");
  });

  it("fails when the compiler's own count disagrees with the operations it returned", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_figlog09" }, deps(stub({
      ops: [{ op: "createFrame", handle: "fig_1", name: "Home" }, { op: "appendChild", parent: "fig_1", child: "fig_2" }],
      count: 5,
    })));
    expect(step6(outcome).passed).toBe(false);
    expect(step6(outcome).detail).toContain("count 5 disagrees");
  });
});
