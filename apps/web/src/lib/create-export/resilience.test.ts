// @vitest-environment node
/**
 * resilience.test.ts — M5.57 C1/C2: the three lifecycle defects, each reproduced before it is fixed.
 *
 * Every arm here failed on `5005b654` and the raw output of that run is the evidence
 * (`evidence/C2-repro-before.txt`). An arm that cannot fail on the unfixed tree proves nothing, so
 * each one is written against the DEFECT, not against the fix: a different repair that leaves the
 * behaviour wrong still fails these.
 */
import { describe, expect, it } from "vitest";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { validateProps } from "../create-studio/registry";
import { exportableProvider } from "./provider";
import { generateExportable, prepareRequest, type GenerationResult } from "./request";
import { createExportSession } from "./session";
import { runGeneration, type RunDependencies } from "./run";

const registries = loadRegistries();
const BRIEF = "A healthcare clinic application for booking a patient appointment";
const generate = () => generateExportable({
  request: prepareRequest({ brief: BRIEF, classifyRequirements, requestId: "req_resilience" }),
  provider: exportableProvider(), buildBlueprint, check, validateProps, registries: registries as never,
});
const delay = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

const deps = (over: Partial<RunDependencies> = {}): RunDependencies => ({
  buildBlueprint: buildBlueprint as never,
  check: check as never,
  inspect: inspect as never,
  validateProps: validateProps as never,
  registries: loadRegistries(),
  classifyRequirements: classifyRequirements as never,
  ...over,
});

describe("C2-D1 — a blocking quality finding must stop the export", () => {
  /**
   * The auditor is the real one for every other arm; here it is replaced by one that reports a
   * blocking finding on the real generated document, because the point is what the RUN does with a
   * blocking verdict, not whether this particular document earns one. `inspect`'s own shape is the
   * contract (`quality.d.mts`: code, severity, path, message), so the stub is the engine's answer in
   * the engine's words — not a different shape the run might treat differently.
   */
  const blockingAuditor = () => ({
    findings: [{ code: "c2-d1-blocking", severity: "blocking", path: "/pages/0", message: "a blocking finding, reported by the auditor" }],
  });

  it("marks stage 4 failed and produces NO source", () => {
    const outcome = runGeneration(
      { brief: "a healthcare clinic appointment application", requestId: "req_c2d1" },
      deps({ inspect: blockingAuditor as never }),
    );
    const stage4 = outcome.stages.find((s) => s.n === 4);
    expect(stage4?.passed, "the audit stage must report the blocking finding").toBe(false);
    // The defect: the run continues past a failed stage 4 and returns the source anyway.
    expect(outcome.source, "blocked output must not reach export").toBeUndefined();
    expect(outcome.diagnostics.map((d) => d.code)).toContain("c2-d1-blocking");
  });

  it("does not run the stages after the audit, and says so", () => {
    const outcome = runGeneration(
      { brief: "a healthcare clinic appointment application", requestId: "req_c2d1b" },
      deps({ inspect: blockingAuditor as never }),
    );
    // Stages 5-7 are REPORTED, so a reader can see where the run stopped, and reported as NOT
    // executed. A stage that silently vanishes is indistinguishable from a stage that passed.
    for (const n of [5, 6, 7]) {
      const stage = outcome.stages.find((s) => s.n === n);
      expect(stage, `stage ${n} must still be reported`).toBeDefined();
      expect(stage?.executed, `stage ${n} must not have executed`).toBe(false);
    }
    expect(outcome.errors?.map((e) => e.code)).toContain("c2-d1-blocking");
  });

  it("an advisory finding does NOT stop the export: the control for the arm above", () => {
    const advisory = () => ({
      findings: [{ code: "c2-d1-advisory", severity: "advisory", path: "/pages/0", message: "an advisory finding" }],
    });
    const outcome = runGeneration(
      { brief: "a healthcare clinic appointment application", requestId: "req_c2d1c" },
      deps({ inspect: advisory as never }),
    );
    expect(outcome.source, "an advisory finding must not block anything").toBeTruthy();
    expect(outcome.stages.find((s) => s.n === 7)?.executed).toBe(true);
  });
});

describe("C2-D2 — a request cancelled before it starts must not run", () => {
  it("does not execute the work, and reports cancelled", async () => {
    const session = createExportSession();
    const controller = new AbortController();
    controller.abort(); // Already aborted when submit is called: the listener will never fire.
    let executed = 0;
    const settled = await session.submit(() => { executed += 1; return generate(); }, { signal: controller.signal });
    expect(executed, "the work must not run for an already-cancelled request").toBe(0);
    expect(settled.disposition).toBe("cancelled");
    expect(settled.result).toBeUndefined();
    expect(session.latest(), "a cancelled run must never become the latest result").toBeUndefined();
  });

  it("a signal that is NOT aborted still runs: the control for the arm above", async () => {
    const session = createExportSession();
    const controller = new AbortController();
    let executed = 0;
    const settled = await session.submit(() => { executed += 1; return generate(); }, { signal: controller.signal });
    expect(executed).toBe(1);
    expect(settled.disposition).toBe("latest");
  });
});

describe("C2-D3 — an older result must not be promoted over a newer failure", () => {
  it("a newer run that FAILS still supersedes an older one that lands after it", async () => {
    const session = createExportSession();
    // 1 is slow and succeeds. 2 is submitted after it, fails fast, and settles first. 1 then lands.
    const slow = session.submit(async () => { await delay(60); return generate(); });
    const failed = await session.submit(() => { throw new Error("socket hang up"); });
    const late = await slow;
    expect(failed.disposition).toBe("failed");
    expect(late.sequence).toBeLessThan(failed.sequence);
    // The defect: `#highest` only advances on success, so the older run is promoted to latest and
    // the user is shown an application for a brief they have already replaced.
    expect(late.disposition, "an older run must not be promoted over a newer request").toBe("superseded");
    expect(session.latest(), "no result is current when the newest request failed").toBeUndefined();
  });

  it("the same holds for a newer cancellation and a newer timeout", async () => {
    for (const kind of ["cancelled", "timed-out"] as const) {
      const session = createExportSession();
      const slow = session.submit(async () => { await delay(80); return generate(); });
      const newer = kind === "cancelled"
        ? await (async () => {
            const c = new AbortController();
            // The cancelled run has to SETTLE before the slow one, or the slow one is legitimately
            // the newest thing that finished and `latest` is the right answer. So this run rejects
            // ON the abort event rather than sleeping first and checking the flag afterwards — an
            // earlier draft of this arm slept 200ms and failed for that reason, not for the defect.
            const p = session.submit(({ signal }) => new Promise<never>((_, reject) => {
              signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
            }), { signal: c.signal });
            c.abort();
            return p;
          })()
        : await session.submit(async () => { await delay(200); return generate(); }, { timeoutMs: 10 });
      const late = await slow;
      expect(newer.disposition, kind).toBe(kind);
      expect(late.disposition, `${kind}: the older run must be superseded`).toBe("superseded");
      expect(session.latest(), kind).toBeUndefined();
    }
  });

  it("an older run IS promoted when nothing newer was submitted: the control", async () => {
    const session = createExportSession();
    const settled = await session.submit(() => generate());
    expect(settled.disposition).toBe("latest");
    expect(session.latest()?.sequence).toBe(settled.sequence);
  });
});

describe("C2-D4 — a failure reason must survive whatever was thrown", () => {
  /**
   * `String((error as Error).message)` recorded the literal text "undefined" for anything thrown
   * that is not an Error, which is most of what a fetch layer throws. Each case below names what a
   * reader needs: the sentence, the string, the field, or an honest statement that there was none.
   */
  const cases: { what: string; thrown: unknown; expected: RegExp }[] = [
    { what: "an Error", thrown: new Error("socket hang up"), expected: /^socket hang up$/ },
    { what: "a string", thrown: "quota exceeded", expected: /^quota exceeded$/ },
    { what: "an object with a message", thrown: { message: "502 from the generator" }, expected: /502 from the generator/ },
    { what: "an object with only a code", thrown: { code: 429, retryAfter: 30 }, expected: /429/ },
    { what: "a value with nothing in it", thrown: null, expected: /no message/ },
  ];

  for (const c of cases) {
    it(`reports ${c.what} in words a reader can act on`, async () => {
      const session = createExportSession();
      const settled = await session.submit(() => { throw c.thrown; });
      expect(settled.disposition).toBe("failed");
      expect(settled.error, `${c.what}: ${settled.error}`).toMatch(c.expected);
      expect(settled.error, "the reason must never be the literal text 'undefined'").not.toBe("undefined");
    });
  }

  it("a thrown Error still wins over its serialisation: the control", async () => {
    const session = createExportSession();
    const error = new Error("the one sentence that matters");
    (error as unknown as { code: number }).code = 500;
    const settled = await session.submit(() => { throw error; });
    expect(settled.error).toBe("the one sentence that matters");
  });
});
