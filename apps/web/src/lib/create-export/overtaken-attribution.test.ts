/**
 * overtaken-attribution.test.ts: a run that was promoted and then overtaken must stop reading `latest`.
 *
 * `resource-determinism.test.ts` submits twenty runs and assumes they settle newest first. On a busy
 * runner two timers can fire in submission order, and each run is then promoted in turn. This drives
 * that order on purpose instead of waiting for a slow machine to produce it.
 */
import { describe, expect, it } from "vitest";
import { createExportSession } from "./session";

const gate = () => {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => { open = resolve; });
  return { open, opened };
};
const ok = { status: "fully-supported" } as never;

describe("a promoted run that is overtaken", () => {
  it("leaves exactly one latest when runs settle oldest first", async () => {
    const session = createExportSession();
    const [a, b] = [gate(), gate()];
    const first = session.submit(async () => { await a.opened; return ok; });
    const second = session.submit(async () => { await b.opened; return ok; });
    a.open();
    const one = await first;
    // At this moment it really is the newest settled run.
    expect(one.disposition).toBe("latest");
    b.open();
    const two = await second;
    expect([one, two].map((s) => s.disposition)).toEqual(["superseded", "latest"]);
    expect(session.history.map((s) => s.disposition)).toEqual(["superseded", "latest"]);
    expect(session.latest()?.sequence).toBe(2);
  });

  it("is not demoted by a newer request that failed", async () => {
    const session = createExportSession();
    const one = await session.submit(async () => ok);
    await session.submit(async () => { throw new Error("no"); });
    expect(one.disposition).toBe("latest");
    expect(session.lastSuccessful()).toBe(one);
  });
});
