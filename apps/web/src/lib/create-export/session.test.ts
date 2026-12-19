// @vitest-environment node
/**
 * session.test.ts — A5: every lifecycle condition the mission names, each with a failing control.
 *
 * The stale-response tests are the point of the file. "An older request must not overwrite a newer
 * result" is only demonstrated by a run that genuinely finishes last and is genuinely discarded, so
 * the slow run resolves after the fast one and the assertion is on `latest()`, not on a flag.
 */
import { describe, expect, it, vi } from "vitest";
import { childAt, childrenOf, provenanceOf } from "./test-support";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { validateProps } from "../create-studio/registry";
import { exportableProvider } from "./provider";
import { generateExportable, prepareRequest, ProviderRefusal, type GenerationResult } from "./request";
import { createExportSession, eligibility } from "./session";

const registries = loadRegistries();
const BRIEF = "A healthcare clinic application for booking a patient appointment";
const generate = (provider: Parameters<typeof generateExportable>[0]["provider"], mode?: "strict" | "partial") =>
  generateExportable({
    request: prepareRequest({ brief: BRIEF, classifyRequirements, requestId: "req_session" }),
    provider, buildBlueprint, check, validateProps, registries: registries as never, mode,
  });

const delay = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

describe("export eligibility", () => {
  it("lets a whole application through with no acknowledgement", () => {
    const verdict = eligibility(generate(exportableProvider()));
    expect(verdict).toMatchObject({ eligible: true, acknowledgementRequired: false });
  });

  it("requires a partial application to be presented as partial", () => {
    const partial = { status: "partially-supported", removed: [{ nodeId: "node_9", reason: "a block" }] } as unknown as GenerationResult;
    const verdict = eligibility(partial);
    expect(verdict.eligible).toBe(true);
    expect(verdict.acknowledgementRequired).toBe(true);
    expect(verdict.reason).toContain("1 node");
  });

  it("refuses to let invalid, unsupported, refused or failed output reach export", () => {
    for (const status of ["invalid-output", "unsupported", "provider-refused", "operational-failure"] as const) {
      const verdict = eligibility({ status } as unknown as GenerationResult);
      expect(verdict.eligible, status).toBe(false);
      expect(verdict.reason.length).toBeGreaterThan(10);
    }
    expect(eligibility(undefined).eligible).toBe(false);
  });
});

describe("the request lifecycle", () => {
  it("records a successful run as the latest result", async () => {
    const session = createExportSession();
    const settled = await session.submit(() => generate(exportableProvider()));
    expect(settled.disposition).toBe("latest");
    expect(session.latest()?.sequence).toBe(settled.sequence);
  });

  it("does not let an older request overwrite a newer result", async () => {
    const session = createExportSession();
    const slow = session.submit(async () => { await delay(60); return generate(exportableProvider({ seed: 1 })); });
    await delay(5);
    const fast = await session.submit(() => generate(exportableProvider({ seed: 2 })));
    const late = await slow;
    expect(fast.disposition).toBe("latest");
    expect(late.disposition).toBe("superseded");
    expect(session.latest()?.sequence).toBe(fast.sequence);
    // The control: without the sequence rule the late run WOULD be latest, because it settled last.
    expect(late.sequence).toBeLessThan(fast.sequence);
    expect(session.history.map((h) => h.disposition).sort()).toEqual(["latest", "superseded"]);
  });

  it("reports a cancelled request as cancelled, with no result", async () => {
    const session = createExportSession();
    const controller = new AbortController();
    const settled = session.submit(async ({ signal }) => {
      await delay(50);
      if (signal.aborted) throw new Error("aborted");
      return generate(exportableProvider());
    }, { signal: controller.signal });
    controller.abort();
    expect((await settled).disposition).toBe("cancelled");
    expect((await settled).result).toBeUndefined();
    expect(session.latest()).toBeUndefined();
  });

  it("reports a timeout as a timeout, not as a cancellation", async () => {
    const session = createExportSession();
    const settled = await session.submit(async () => { await delay(200); return generate(exportableProvider()); }, { timeoutMs: 20 });
    expect(settled.disposition).toBe("timed-out");
    expect(session.latest()).toBeUndefined();
  });

  it("recovers: a refusal is followed by a successful request on the same session", async () => {
    const session = createExportSession();
    const declining = { id: "d", model: "d/1", propose: () => { throw new ProviderRefusal("declined"); } };
    const refused = await session.submit(() => generate(declining));
    expect(refused.status).toBe("provider-refused");
    const recovered = await session.submit(() => generate(exportableProvider()));
    expect(recovered.status).toBe("fully-supported");
    expect(session.latest()?.sequence).toBe(recovered.sequence);
  });

  it("repeats a request without the first result leaking into the second", async () => {
    const session = createExportSession();
    const first = await session.submit(() => generate(exportableProvider({ seed: 3 })));
    const second = await session.submit(() => generate(exportableProvider({ seed: 9 })));
    expect(first.status).toBe("fully-supported");
    expect(second.status).toBe("fully-supported");
    const sourceOf = (s: typeof first) => s.result?.status === "fully-supported" ? s.result.source : "";
    expect(sourceOf(first)).not.toBe(sourceOf(second));
    expect(session.latest()?.sequence).toBe(second.sequence);
  });

  it("reports a thrown run as failed, distinct from cancelled and from a refusal", async () => {
    const session = createExportSession();
    const settled = await session.submit(() => { throw new TypeError("socket hang up"); });
    expect(settled.disposition).toBe("failed");
    expect(settled.error).toContain("socket hang up");
  });

  it("clears its timeout timer, so a settled run leaves nothing pending", async () => {
    const spy = vi.spyOn(globalThis, "clearTimeout");
    const session = createExportSession();
    await session.submit(() => generate(exportableProvider()), { timeoutMs: 5_000 });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("duplicate identifiers", () => {
  it("are rejected as invalid output before export, not emitted twice", () => {
    const doc = buildBlueprint({ brief: BRIEF, provider: exportableProvider() }).doc;
    const duplicated = structuredClone(doc);
    const children = childrenOf(duplicated);
    children.push(structuredClone(childAt(duplicated, 0, 0)));
    const result = generateExportable({
      request: prepareRequest({ brief: BRIEF, classifyRequirements }),
      provider: { id: "fixed", model: "f/1", propose: () => { throw new Error("unused"); } },
      buildBlueprint: () => ({ doc: duplicated, provenanceCount: Object.keys(provenanceOf(duplicated)).length }),
      check, validateProps, registries,
    });
    expect(result.status).toBe("invalid-output");
    if (result.status === "invalid-output") expect(result.errors.join(" ").toLowerCase()).toContain("duplicate");
  });
});
