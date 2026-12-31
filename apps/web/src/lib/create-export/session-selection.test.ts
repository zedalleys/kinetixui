/**
 * session-selection.test.ts — the selection side of ExportSession, against
 * EXPORT-SESSION-CONTRACT.md.
 *
 * The history side (`disposition`, `history`, `latest()`) is covered by resilience.test.ts and
 * resource-determinism.test.ts and is deliberately not re-asserted here. What these arms cover is
 * the question those files cannot answer: of everything that settled, which one may be handed to
 * the user right now, and what is shown while the answer is "none".
 */
import { describe, expect, it } from "vitest";
import { createExportSession, eligibility } from "./session";
import type { GenerationResult } from "./request";

const ok = (source = "<app/>"): GenerationResult =>
  ({ status: "fully-supported", removed: [], source } as unknown as GenerationResult);
const partial = (): GenerationResult =>
  ({ status: "partially-supported", removed: ["Chart"], source: "<app/>" } as unknown as GenerationResult);
const invalid = (): GenerationResult =>
  ({ status: "invalid-output", removed: [], source: "<broken" } as unknown as GenerationResult);

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A run whose completion the test controls, so no arm depends on a timer racing another. */
function gated(result: () => GenerationResult) {
  let release: () => void = () => {};
  const open = new Promise<void>((r) => (release = r));
  return { run: async () => { await open; return result(); }, release: () => release() };
}

describe("Rule 1 + current identity — only the latest submitted valid export becomes current", () => {
  it("one request that succeeds is both current and last successful, and they are the same object", async () => {
    const session = createExportSession();
    const settled = await session.submit(() => ok());
    expect(session.currentExport()).toBe(settled);
    expect(session.lastSuccessful()).toBe(settled);
    expect(session.failure()).toBeUndefined();
    expect(session.latestRequested()).toBe(1);
    expect(session.pending()).toEqual([]);
  });

  it("sequential requests hand the current export forward, one at a time", async () => {
    const session = createExportSession();
    const first = await session.submit(() => ok("one"));
    expect(session.currentExport()?.sequence).toBe(first.sequence);
    const second = await session.submit(() => ok("two"));
    expect(session.currentExport()?.sequence).toBe(second.sequence);
    expect(session.lastSuccessful()?.sequence).toBe(second.sequence);
    expect(session.history).toHaveLength(2);
  });
});

describe("Rule 6 — submitting clears the current export before the run starts", () => {
  it("while a newer request is in flight there is no current export, only a last successful", async () => {
    const session = createExportSession();
    const first = await session.submit(() => ok("one"));
    const second = gated(() => ok("two"));
    const inFlight = session.submit(second.run);
    await tick();
    // The defect this arm exists for: `latest()` still reports the older success here, and a
    // caller reading it has no way to learn that a newer request is outstanding.
    expect(session.latest()?.sequence, "the history-side answer is unchanged").toBe(first.sequence);
    expect(session.currentExport(), "nothing is current while the newest request is pending").toBeUndefined();
    expect(session.lastSuccessful()?.sequence, "the user still has their application").toBe(first.sequence);
    expect(session.pending()).toEqual([2]);
    second.release();
    await inFlight;
    expect(session.currentExport()?.sequence).toBe(2);
    expect(session.pending()).toEqual([]);
  });
});

describe("Rule 4 — a failed latest stays visibly failed", () => {
  it("a newer request that FAILS leaves no current export and names the failure", async () => {
    const session = createExportSession();
    const first = await session.submit(() => ok("one"));
    const failed = await session.submit(() => { throw new Error("502 from the generator"); });
    expect(failed.disposition).toBe("failed");
    expect(session.currentExport(), "a failed newest request has no current export").toBeUndefined();
    expect(session.failure()?.sequence).toBe(failed.sequence);
    expect(session.failure()?.error).toBe("502 from the generator");
    expect(session.lastSuccessful()?.sequence, "the older success survives, as last successful").toBe(first.sequence);
    expect(session.latest()?.sequence, "the history-side answer still reports it, which is the ambiguity").toBe(first.sequence);
  });

  it("a status eligibility refuses is a failure, not an export", async () => {
    const session = createExportSession();
    await session.submit(() => ok("one"));
    const bad = await session.submit(() => invalid());
    expect(bad.disposition, "it finished newest, so the history side still promotes it").toBe("latest");
    expect(session.currentExport(), "invalid output must not reach export").toBeUndefined();
    expect(session.failure()?.sequence).toBe(bad.sequence);
    expect(session.lastSuccessful()?.sequence).toBe(1);
  });

  it("a partial result is eligible and does become current: the status quo, recorded (U1)", async () => {
    const session = createExportSession();
    const settled = await session.submit(() => partial());
    expect(session.currentExport()?.sequence).toBe(settled.sequence);
  });

  it("a later success replaces a failure, and the failure is cleared", async () => {
    const session = createExportSession();
    await session.submit(() => { throw new Error("502"); });
    expect(session.failure()?.sequence).toBe(1);
    const recovered = await session.submit(() => ok("two"));
    expect(session.failure()).toBeUndefined();
    expect(session.currentExport()?.sequence).toBe(recovered.sequence);
  });
});

describe("Rule 2 — an older completion never overwrites a newer submission's selection", () => {
  it("reverse completion: the newest settles first, the older lands after and sets nothing", async () => {
    const session = createExportSession();
    const slow = session.submit(async () => { await delay(40); return ok("one"); });
    const fast = await session.submit(() => ok("two"));
    expect(session.currentExport()?.sequence).toBe(fast.sequence);
    const late = await slow;
    expect(late.disposition).toBe("superseded");
    expect(session.currentExport()?.sequence, "the late older run must not displace it").toBe(fast.sequence);
    expect(session.lastSuccessful()?.sequence).toBe(fast.sequence);
  });

  it("an older run landing after a newer FAILURE sets nothing either", async () => {
    const session = createExportSession();
    const slow = session.submit(async () => { await delay(40); return ok("one"); });
    const failed = await session.submit(() => { throw new Error("socket hang up"); });
    const late = await slow;
    expect(late.disposition).toBe("superseded");
    expect(session.currentExport()).toBeUndefined();
    expect(session.failure()?.sequence).toBe(failed.sequence);
    expect(session.lastSuccessful(), "nothing eligible was ever the newest request").toBeUndefined();
  });
});

describe("concurrent schedules — twenty submits, every completion order", () => {
  it("ascending completion: history records twenty promotions, exactly one current export", async () => {
    const session = createExportSession();
    const gates = Array.from({ length: 20 }, (_, i) => gated(() => ok(`r${i + 1}`)));
    const all = gates.map((g) => session.submit(g.run));
    expect(session.pending()).toHaveLength(20);
    for (const g of gates) { g.release(); await tick(); }
    const settled = await Promise.all(all);
    expect(settled).toHaveLength(20);
    expect(session.history, "Rule 3: every settlement stays").toHaveLength(20);
    expect(
      session.history.filter((h) => h.disposition === "latest").length,
      "the settlement-time label is not exclusive, and the contract keeps it that way (U4)",
    ).toBe(20);
    expect(session.currentExport()?.sequence, "but there is exactly one current export").toBe(20);
    expect(session.lastSuccessful()?.sequence).toBe(20);
    expect(session.pending()).toEqual([]);
  });

  it("descending completion: the newest settles first and stays current throughout", async () => {
    const session = createExportSession();
    const gates = Array.from({ length: 20 }, (_, i) => gated(() => ok(`r${i + 1}`)));
    const all = gates.map((g) => session.submit(g.run));
    for (let i = gates.length - 1; i >= 0; i -= 1) {
      gates[i].release();
      await tick();
      expect(session.currentExport()?.sequence, `after ${i + 1} settled`).toBe(20);
    }
    await Promise.all(all);
    expect(
      session.history.filter((h) => h.disposition === "latest").length,
      "only the first to settle was newest at its settlement",
    ).toBe(1);
    expect(session.currentExport()?.sequence).toBe(20);
  });

  it("the 19 -> 20 -> 18..1 schedule: two promotions in history, one current export", async () => {
    const session = createExportSession();
    const gates = Array.from({ length: 20 }, (_, i) => gated(() => ok(`r${i + 1}`)));
    const all = gates.map((g) => session.submit(g.run));
    const order = [19, 20, ...Array.from({ length: 18 }, (_, i) => 18 - i)];
    for (const n of order) { gates[n - 1].release(); await tick(); }
    await Promise.all(all);
    expect(
      session.history.filter((h) => h.disposition === "latest").length,
      "19 then 20 were each newest when they settled; this is the shipped CI assertion's 2",
    ).toBe(2);
    expect(session.currentExport()?.sequence, "and still exactly one current export").toBe(20);
  });

  it("the newest in a concurrent batch failing leaves no current export, however the rest land", async () => {
    const session = createExportSession();
    const earlier = Array.from({ length: 5 }, (_, i) => gated(() => ok(`r${i + 1}`)));
    const all = earlier.map((g) => session.submit(g.run));
    const newest = session.submit(() => { throw new Error("quota exceeded"); });
    await newest;
    for (const g of earlier) { g.release(); await tick(); }
    await Promise.all(all);
    expect(session.currentExport(), "five later completions must not resurrect a current export").toBeUndefined();
    expect(session.failure()?.sequence).toBe(6);
    expect(session.lastSuccessful()).toBeUndefined();
    expect(session.history).toHaveLength(6);
  });
});

describe("cancellation", () => {
  it("cancelling the newest request clears the current export and names it (U2: a behaviour change)", async () => {
    const session = createExportSession();
    const first = await session.submit(() => ok("one"));
    const controller = new AbortController();
    controller.abort();
    const cancelled = await session.submit(() => ok("two"), { signal: controller.signal });
    expect(cancelled.disposition).toBe("cancelled");
    expect(session.currentExport(), "the newest request was withdrawn, so nothing is current").toBeUndefined();
    expect(session.failure()?.sequence).toBe(cancelled.sequence);
    expect(session.lastSuccessful()?.sequence, "the withdrawn request did not take the old app away").toBe(first.sequence);
    expect(session.pending(), "an already-aborted request must not be left pending").toEqual([]);
  });

  it("cancelling an OLDER request changes nothing about the current export", async () => {
    const session = createExportSession();
    const controller = new AbortController();
    const older = session.submit(({ signal }) => new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }), { signal: controller.signal });
    const newer = await session.submit(() => ok("two"));
    controller.abort();
    const cancelled = await older;
    expect(cancelled.disposition).toBe("cancelled");
    expect(session.currentExport()?.sequence).toBe(newer.sequence);
  });
});

describe("history integrity and repeats", () => {
  it("repeated identical submissions each get their own sequence and settlement", async () => {
    const session = createExportSession();
    for (let i = 0; i < 6; i += 1) await session.submit(() => ok("same"));
    expect(session.history).toHaveLength(6);
    expect(new Set(session.history.map((h) => h.sequence)).size).toBe(6);
    expect(session.latestRequested()).toBe(6);
    expect(session.currentExport()?.sequence).toBe(6);
  });

  it("no settlement is ever rewritten once recorded", async () => {
    const session = createExportSession();
    const first = await session.submit(() => ok("one"));
    const snapshot = JSON.stringify(session.history);
    await session.submit(() => { throw new Error("502"); });
    expect(JSON.stringify(session.history.slice(0, 1)), "Rule 3").toBe(snapshot);
    expect(session.history[0]).toBe(first);
  });

  it("pending is a copy: mutating it cannot reach the session", async () => {
    const session = createExportSession();
    const gate = gated(() => ok());
    const inFlight = session.submit(gate.run);
    const taken = session.pending();
    taken.push(999);
    expect(session.pending()).toEqual([1]);
    gate.release();
    await inFlight;
  });
});

describe("eligibility() answers for every value it is handed, including ones it does not know", () => {
  it("a status outside GenerationStatus is not eligible, and does not throw", () => {
    // The switch is exhaustive over the type, so this was `undefined` at runtime and every caller
    // reading `.eligible` threw at the moment it asked whether something was shippable. The three
    // C5 arms in resource-determinism.test.ts hand ExportSession exactly such a result.
    const answer = eligibility({ status: "who-knows" } as unknown as GenerationResult);
    expect(answer, "the function must return an answer, not undefined").toBeDefined();
    expect(answer.eligible).toBe(false);
    expect(answer.reason).toMatch(/does not recognise/);
    expect(answer.acknowledgementRequired).toBe(false);
  });

  it("a result with no status at all is not eligible either", () => {
    const answer = eligibility({} as unknown as GenerationResult);
    expect(answer.eligible).toBe(false);
  });

  it("the six known statuses still answer as they did: the control", () => {
    const known = ["fully-supported", "partially-supported", "unsupported", "invalid-output", "provider-refused", "operational-failure"] as const;
    const got = known.map((status) => eligibility({ status, removed: [] } as unknown as GenerationResult).eligible);
    expect(got).toEqual([true, true, false, false, false, false]);
  });

  it("a partial result that does not report `removed` settles, and is still partial", async () => {
    // `runGeneration` returns exactly this when validation or the quality audit stops a partial run:
    // the status stays `partially-supported` and the `removed` list is not in the response at all.
    const session = createExportSession();
    const settled = await session.submit(() => ({ status: "partially-supported" } as unknown as GenerationResult));
    expect(settled.disposition).toBe("latest");
    expect(session.pending(), "the request must not be left unanswered").toEqual([]);
    const answer = eligibility(settled.result);
    expect(answer).toMatchObject({ eligible: true, acknowledgementRequired: true });
    expect(answer.reason).toMatch(/did not report which parts were removed/);
    expect(answer.reason).toMatch(/must still be presented as partial/);
  });

  it("a partial result that does report `removed` keeps its counted sentence: the control", () => {
    expect(eligibility(partial()).reason).toBe(
      "1 node(s) could not be expressed and were removed; the application is incomplete and must be presented as partial",
    );
  });

  it("a session handed an unrecognised status records no current export", async () => {
    const session = createExportSession();
    await session.submit(() => ok("one"));
    const odd = await session.submit(() => ({ status: "who-knows" } as unknown as GenerationResult));
    expect(odd.disposition).toBe("latest");
    expect(session.currentExport()).toBeUndefined();
    expect(session.failure()?.sequence).toBe(2);
  });
});
