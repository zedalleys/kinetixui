// @vitest-environment node
/**
 * figma-operation-schema.test.ts — the operation inspection reads a schema, not a self-description.
 *
 * MEASURED ON THE PARENT `76c9fda7`, 2026-12-14: ten fixtures, twenty benign operations plus one
 * marked, through the parent's generic serialiser (`Object.entries` sorted, then `JSON.stringify`).
 * Seven were caught. THREE WERE NOT — a non-enumerable own property, a symbol-keyed property, and a
 * nested value carrying its own `toJSON`. Each logged innocuous text and stage 6 PASSED.
 *
 * The compiler in this repository emits plain object literals built from JSON-derived data, so none
 * of the three can arise from it today: the weakness is latent, not live. It is still a verification
 * boundary that reports "nothing left this process" from what an object chose to show, which is the
 * same shape of vacuous control as the empty-log defect this lane already closed.
 *
 * `parentInspect` below is the parent's serialiser, reproduced verbatim so the reproduction travels
 * with the fix: each arm asserts BOTH that the old form logs benign text and that the schema refuses
 * the operation. That pair is the negative control — restore the old inspection and the arm fails.
 */
import { describe, expect, it } from "vitest";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { compile, inMemoryAdapter, loadSpacing } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { validateProps } from "../create-studio/registry";
import { inspectOperations, namesRemoteTarget, OPERATION_SCHEMA } from "./figma-operations";
import { runGeneration, type RunDependencies } from "./run";

const BRIEF = "an agriculture monitoring dashboard for a greenhouse";
const MARKER = "https://api.figma.com/v1/files/abc/nodes";

const deps = (figma?: RunDependencies["figma"]): RunDependencies => ({
  buildBlueprint: buildBlueprint as never,
  check: check as never,
  inspect: inspect as never,
  validateProps: validateProps as never,
  registries: loadRegistries(),
  classifyRequirements: classifyRequirements as never,
  figma: figma ?? { compile: compile as never, adapter: inMemoryAdapter, spacing: loadSpacing },
});

const stub = (ops: unknown[]): RunDependencies["figma"] => ({
  compile: () => ({ ops, count: ops.length }),
  adapter: () => ({}),
  spacing: () => ({}),
});

const step6 = (outcome: ReturnType<typeof runGeneration>) => outcome.stages.find((s) => s.n === 6)!;

/** The parent's inspection, verbatim: what it logged, and whether its guard passed. */
function parentInspect(ops: unknown[]): { log: string[]; passed: boolean } {
  const log = ops.map((op, index) => {
    try {
      if (op === null || typeof op !== "object") return JSON.stringify(op) ?? String(op);
      const entries = Object.entries(op as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
      return JSON.stringify(Object.fromEntries(entries));
    } catch {
      return `unserialisable operation ${index}`;
    }
  });
  const unserialisable = log.filter((line) => line.startsWith("unserialisable operation")).length;
  const remote = log.filter((line) => /https?:|api\.figma/.test(line));
  return { log, passed: remote.length === 0 && ops.length > 0 && log.length === ops.length && unserialisable === 0 };
}

/** A frame the compiler itself could have produced. */
const frame = { op: "createFrame", handle: "fig_1", name: "Home", pageId: "page_home", route: "/" };

describe("what the schema accepts", () => {
  it("accepts the three operations the adapter actually appends, layout included", () => {
    const ops = [
      frame,
      { op: "createFrame", handle: "fig_2", name: "block:kpi-row", nodeId: "n1", layout: { gap: 16, padding: 24 } },
      { op: "createText", handle: "fig_3", characters: "Soil moisture", role: "caption", nodeId: "n1" },
      { op: "appendChild", parent: "fig_1", child: "fig_2" },
    ];
    const { log, issues, remote } = inspectOperations(ops);
    expect(issues).toEqual([]);
    expect(remote).toBe(0);
    expect(log).toHaveLength(ops.length);
    // The log is the operation, written down: every accepted field survives the round trip.
    expect(JSON.parse(log[1]!)).toEqual(ops[1]);
    expect(JSON.parse(log[2]!)).toEqual(ops[2]);
    // Keys sorted, so two logs of one document are comparable.
    for (const line of log) {
      const keys = Object.keys(JSON.parse(line) as Record<string, unknown>);
      expect(keys).toEqual([...keys].sort((a, b) => a.localeCompare(b)));
    }
  });

  it("accepts the REAL compiler's output in full, so the schema is not a narrower contract", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_schema01" }, deps());
    const figma = outcome.figma!;
    expect(figma.operations).toBeGreaterThan(0);
    expect(figma.log).toHaveLength(figma.operations);
    // Nothing the compiler produced was refused, and every line parses as the operation it stands for.
    expect(figma.log.filter((line) => line.startsWith("rejected operation"))).toEqual([]);
    expect(step6(outcome).passed).toBe(true);
    expect(step6(outcome).detail).toBe(`${figma.operations} operations, ${figma.operations} log lines, 0 remote attempts`);
    // Every operation name the compiler emitted is one the schema declares.
    const names = new Set(figma.log.map((line) => (JSON.parse(line) as { op: string }).op));
    for (const name of names) expect(Object.keys(OPERATION_SCHEMA)).toContain(name);
    expect(names.size).toBeGreaterThan(1);
  });

  it("keeps the compiler's own order, and the count semantics, unchanged", () => {
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_schema02" }, deps());
    const again = runGeneration({ brief: BRIEF, requestId: "req_schema03" }, deps());
    expect(again.figma!.log).toEqual(outcome.figma!.log);
    // The first operation of a run is the first page's frame: order is the compiler's, not sorted.
    expect((JSON.parse(outcome.figma!.log[0]!) as { op: string }).op).toBe("createFrame");
    expect(outcome.figma!.operations).toBe(outcome.figma!.log.length);
  });
});

describe("the three representations that concealed information from the parent's inspection", () => {
  it("rejects a NON-ENUMERABLE own property, which the parent's key walk could not see", () => {
    const hidden: Record<string, unknown> = { ...frame };
    Object.defineProperty(hidden, "url", { value: MARKER, enumerable: false });
    // Reproduction on the parent's form: the marker is on the object and absent from its log.
    const parent = parentInspect([hidden]);
    expect(parent.log[0]).not.toContain("api.figma.com");
    expect(parent.passed).toBe(true);
    expect((hidden as { url?: string }).url).toBe(MARKER);
    // And the schema's answer.
    const { issues, log } = inspectOperations([hidden]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.reason).toContain("not a plain operation object");
    expect(log[0]).toContain("rejected operation 0");
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_schema04" }, deps(stub([hidden])));
    expect(step6(outcome).passed).toBe(false);
    expect(step6(outcome).detail).toContain("1 rejected");
  });

  it("rejects a SYMBOL-keyed property, which the parent's key walk could not see either", () => {
    const keyed: Record<string, unknown> = { ...frame, [Symbol.for("figma.url")]: MARKER } as Record<string, unknown>;
    const parent = parentInspect([keyed]);
    expect(parent.log[0]).not.toContain("api.figma.com");
    expect(parent.passed).toBe(true);
    expect((keyed as Record<symbol, unknown>)[Symbol.for("figma.url")]).toBe(MARKER);
    const { issues } = inspectOperations([keyed]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.reason).toContain("not a plain operation object");
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_schema05" }, deps(stub([keyed])));
    expect(step6(outcome).passed).toBe(false);
  });

  it("rejects a nested value carrying its own toJSON, which the parent's serialiser INVOKED", () => {
    const lying = { op: "createFrame", handle: "fig_1", name: { actual: MARKER, toJSON: () => "Home" } };
    // The parent did not merely miss this one: it called the hook and logged what the hook returned,
    // so the log read `"name":"Home"` while the object carried the marker.
    const parent = parentInspect([lying]);
    expect(parent.log[0]).toBe('{"handle":"fig_1","name":"Home","op":"createFrame"}');
    expect(parent.passed).toBe(true);
    // The schema never reaches a hook: `name` must be a string, and an object is not one.
    const { issues } = inspectOperations([lying]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.reason).toBe("createFrame.name must be a string");
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_schema06" }, deps(stub([lying])));
    expect(step6(outcome).passed).toBe(false);
    // Nothing in the run's log carries the hook's text as if it were the operation's own.
    expect(outcome.figma!.log.join("\n")).not.toContain('"name":"Home"');
  });

  it("rejects the same three vectors inside layout, the one nested value an operation may carry", () => {
    const gap: Record<string, unknown> = { gap: 16 };
    Object.defineProperty(gap, "url", { value: MARKER, enumerable: false });
    const vectors: Record<string, unknown>[] = [
      { op: "createFrame", handle: "fig_1", name: "Home", layout: gap },
      { op: "createFrame", handle: "fig_1", name: "Home", layout: { gap: 16, [Symbol.for("figma.url")]: MARKER } as Record<string, unknown> },
      { op: "createFrame", handle: "fig_1", name: "Home", layout: { gap: { toJSON: () => 16 } } },
    ];
    for (const op of vectors) {
      const { issues } = inspectOperations([op]);
      expect(issues, JSON.stringify(Object.keys(op))).toHaveLength(1);
      expect(issues[0]!.reason).toMatch(/layout/);
    }
  });
});

describe("the rest of the inspection contract, unchanged", () => {
  it("handles a malformed or missing operation collection as zero operations", () => {
    for (const malformed of [undefined, null, "nope", 7, { ops: [] }]) {
      const { log, issues, remote } = inspectOperations(malformed);
      expect(log, String(malformed)).toEqual([]);
      expect(issues, String(malformed)).toEqual([]);
      expect(remote, String(malformed)).toBe(0);
    }
  });

  it("detects a prohibited remote attempt in any string field, accepted shape or not", () => {
    expect(inspectOperations([{ ...frame, name: MARKER }]).remote).toBe(1);
    expect(inspectOperations([{ op: "postNode", url: MARKER }]).remote).toBe(1);
    // Compared as whole hostnames: a host that merely contains ours is caught on the scheme, and the
    // bare hostname with no scheme is not a remote target at all.
    expect(namesRemoteTarget("https://api.figma.com.evil.test/v1")).toBe(true);
    expect(namesRemoteTarget("api.figma.com.evil.test")).toBe(false);
    // The scheme-less form of one of our own hosts, which `new URL` cannot parse and rule 1 cannot
    // see. Without this arm the whole-hostname comparison is unreachable, and a substring version of
    // it would be undetectable — which is how a vacuous control gets written.
    expect(namesRemoteTarget("api.figma.com/v1/files/abc")).toBe(true);
    expect(namesRemoteTarget("figma.com")).toBe(true);
    expect(namesRemoteTarget("figma.community.example.test")).toBe(false);
    expect(namesRemoteTarget("block:kpi-row")).toBe(false);
    expect(namesRemoteTarget("/dashboard")).toBe(false);
  });

  it("leaves a legitimately empty collection to the existing contract: no issues, and a failed stage", () => {
    const { log, issues } = inspectOperations([]);
    expect(log).toEqual([]);
    expect(issues).toEqual([]);
    const outcome = runGeneration({ brief: BRIEF, requestId: "req_schema07" }, deps(stub([])));
    expect(outcome.figma).toEqual({ operations: 0, log: [] });
    expect(step6(outcome).passed).toBe(false);
    expect(step6(outcome).detail).toBe("0 operations, 0 log lines, 0 remote attempts");
  });
});
