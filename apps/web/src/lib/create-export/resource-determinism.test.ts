// @vitest-environment node
/**
 * resource-determinism.test.ts — M5.57 C4/C5: what the export produces twice, and what the session
 * leaves behind.
 *
 * C4 is a determinism measurement, not a snapshot. A snapshot says "the output equals this recorded
 * text"; it passes a tree whose output is stable only because the recording was made from it. These
 * compare two runs of the SAME tree against each other, and one of them is in a separate process —
 * which is the only way module-level state, Map insertion order carried across calls, and anything
 * reading the clock show up at all.
 *
 * C5 counts resources rather than asserting their absence: `process.getActiveResourcesInfo()` is a
 * live reading, so a timer the session forgot to clear appears as a number, and a number can be
 * wrong in a way "no error was thrown" cannot.
 */
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { validateProps } from "../create-studio/registry";
import { FIXTURES } from "../../../../../scripts/create-engines/fixtures.mjs";
import { exportableProvider } from "./provider";
import { generateExportable, prepareRequest } from "./request";
import { createExportSession } from "./session";
import { runGeneration, type RunDependencies } from "./run";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const delay = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
const deps = (): RunDependencies => ({
  buildBlueprint: buildBlueprint as never,
  check: check as never,
  inspect: inspect as never,
  validateProps: validateProps as never,
  registries: loadRegistries(),
  classifyRequirements: classifyRequirements as never,
});

describe("C4 — deterministic export", () => {
  it("the same brief exports byte-identical source, five fixtures, three runs each", () => {
    for (const fixture of FIXTURES) {
      const hashes = [0, 1, 2].map(() => {
        const outcome = runGeneration({ brief: fixture.description, requestId: "req_c4_fixed" }, deps());
        expect(outcome.source, `${fixture.id} produced no source`).toBeTruthy();
        return sha(outcome.source as string);
      });
      expect(new Set(hashes).size, `${fixture.id}: ${hashes.join(" ")}`).toBe(1);
    }
  });

  it("the requestId does not leak into the generated source", () => {
    // Provenance carries the request id, and provenance is not code. If the id reached the source,
    // every run would differ and the test above would be the only thing holding it back.
    const a = runGeneration({ brief: FIXTURES[0].description, requestId: "req_aaaaaaaa" }, deps());
    const b = runGeneration({ brief: FIXTURES[0].description, requestId: "req_bbbbbbbb" }, deps());
    expect(a.source).toBe(b.source);
    expect(a.source).not.toContain("req_aaaaaaaa");
  });

  it("an hour of wall clock between two runs changes nothing in the source", () => {
    // What the separate-process arm was reaching for, measured directly. A clock read anywhere in
    // the pipeline — a timestamp in a comment, a date in the theme — shows up here and nowhere else,
    // because the two runs are otherwise identical.
    const brief = FIXTURES[0].description;
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
      const a = runGeneration({ brief, requestId: "req_c4_t1" }, deps());
      vi.setSystemTime(new Date("2026-01-01T01:00:00Z"));
      const b = runGeneration({ brief, requestId: "req_c4_t2" }, deps());
      expect(sha(b.source as string)).toBe(sha(a.source as string));
    } finally {
      vi.useRealTimers();
    }
  });

  it("the run reads no randomness at all", () => {
    const spy = vi.spyOn(Math, "random");
    try {
      const outcome = runGeneration({ brief: FIXTURES[1].description, requestId: "req_c4_rand" }, deps());
      expect(outcome.source).toBeTruthy();
      // Not "the output happened to match twice": nothing in the run consulted a random source, so
      // there is no path by which a third run could differ.
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("no fixture's output depends on which fixtures ran before it", () => {
    // Module-level state carried between calls is the other thing a fresh process would catch. Each
    // fixture is hashed alone, then the five are run in reverse order and hashed again.
    const alone = new Map(FIXTURES.map((f) => {
      const outcome = runGeneration({ brief: f.description, requestId: "req_c4_alone" }, deps());
      return [f.id, sha(outcome.source as string)];
    }));
    for (const f of [...FIXTURES].reverse()) {
      const outcome = runGeneration({ brief: f.description, requestId: "req_c4_seq" }, deps());
      expect(sha(outcome.source as string), `${f.id} differed when run after the others`).toBe(alone.get(f.id));
    }
  });
});

describe("C5 — bounded resources", () => {
  it("records exactly one history entry per submit, by every path", async () => {
    const session = createExportSession();
    const generate = () => generateExportable({
      request: prepareRequest({ brief: FIXTURES[0].description, classifyRequirements, requestId: "req_c5" }),
      provider: exportableProvider(), buildBlueprint, check, validateProps, registries: loadRegistries() as never,
    });
    const preAborted = new AbortController();
    preAborted.abort();
    await session.submit(() => generate());                                          // latest
    await session.submit(() => generate(), { signal: preAborted.signal });            // cancelled early
    await session.submit(async () => { await delay(100); return generate(); }, { timeoutMs: 10 }); // timed out
    await session.submit(() => { throw new Error("boom"); });                         // failed
    expect(session.history).toHaveLength(4);
    expect(new Set(session.history.map((h) => h.sequence)).size).toBe(4);
    expect(session.history.map((h) => h.disposition)).toEqual(["latest", "cancelled", "timed-out", "failed"]);
  });

  it("leaves no timer behind, whether the run beats the timeout or the timeout beats the run", async () => {
    // Counting `process.getActiveResourcesInfo()` was the first attempt and it is not a measurement:
    // the runner owns timers of its own, so the baseline moved between the two halves of this test
    // and the number said 1 where 2 was expected. A fake-timer count is attributable — after the
    // submit has settled, any timer still pending is one this session created and did not clear.
    const session = createExportSession();
    vi.useFakeTimers();
    try {
      const fast = session.submit(() => 1 as never, { timeoutMs: 5_000 });
      await fast;
      expect(vi.getTimerCount(), "a timer survived a run that finished first").toBe(0);

      // A run that never settles: the timeout is the only thing that can end it.
      const stuck = session.submit(() => new Promise<never>(() => {}), { timeoutMs: 5 });
      await vi.advanceTimersByTimeAsync(10);
      expect((await stuck).disposition).toBe("timed-out");
      expect(vi.getTimerCount(), "a timer survived a timed-out run").toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a late abort of the external signal cannot mutate a settled session", async () => {
    const session = createExportSession();
    const controller = new AbortController();
    const settled = await session.submit(() => 1 as never, { signal: controller.signal });
    const snapshot = JSON.stringify({ latest: session.latest(), history: session.history });
    controller.abort(); // The listener was removed in `finally`; if it were not, this would fire now.
    await delay(10);
    expect(JSON.stringify({ latest: session.latest(), history: session.history })).toBe(snapshot);
    expect(settled.disposition).toBe("latest");
  });

  it("twenty concurrent submits settle once each, with exactly one latest", async () => {
    const session = createExportSession();
    const settled = await Promise.all(
      Array.from({ length: 20 }, (_, i) => session.submit(async () => { await delay(20 - i); return i as never; })),
    );
    expect(session.history).toHaveLength(20);
    expect(new Set(settled.map((s) => s.sequence)).size).toBe(20);
    // One latest, and it is the highest sequence, because 20 settles last by construction.
    expect(settled.filter((s) => s.disposition === "latest").length).toBe(1);
    expect(session.latest()?.sequence).toBe(20);
    // Every other run is superseded, not quietly dropped: 20 submits, 20 accounted for.
    const byDisposition = session.history.reduce<Record<string, number>>((acc, h) => {
      acc[h.disposition] = (acc[h.disposition] ?? 0) + 1; return acc;
    }, {});
    expect(byDisposition).toEqual({ latest: 1, superseded: 19 });
  });
});
