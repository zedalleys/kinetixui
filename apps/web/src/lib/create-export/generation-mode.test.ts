// @vitest-environment node
/**
 * generation-mode.test.ts — the submitted generation mode reaches the generator.
 *
 * Codex finding 4905631940, on the reviewed parent `52d9946f`: `GenerateWorkspace` submits
 * `mode: partial ? "partial" : "strict"`, and `api/create-generate/route.ts` called `runGeneration`
 * with `mode: "partial"` written in. The reader's choice did nothing, and the strict refusal path
 * `generateExportable` implements could not be reached through the preview at all.
 *
 * Three things have to hold, and each is a separate arm:
 *   1. the mode CHANGES something — the same document is refused in strict mode and pruned in
 *      partial mode, so passing it through is not decoration;
 *   2. the route PASSES THROUGH what was submitted, observed at the generator boundary, by driving
 *      the actual route handler rather than a stand-in for it;
 *   3. a mode this server does not have is refused instead of quietly read as partial.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { childrenOf, provenanceOf } from "./test-support";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { exportableProvider } from "./provider";
import { validateProps } from "../create-studio/registry";
import { generateExportable, prepareRequest } from "./request";

const registries = loadRegistries();

/** One generated application with a single unexportable node added, as `request.test.ts` builds it. */
function mixedDocument() {
  const brief = "A clinic booking application with a button";
  const doc = buildBlueprint({ brief, provider: exportableProvider() }).doc;
  const id = `node_${doc.nextNodeId}`;
  childrenOf(doc).push({ id, kind: "block", ref: "block:receipt", props: { caption: "Receipt" } });
  provenanceOf(doc)[id] = { by: "ai", model: "mock/1", requestId: "req_mode", at: "2026-12-13T00:00:00Z" };
  doc.nextNodeId += 1;
  return { brief, doc, id };
}

describe("the generation mode is a real choice", () => {
  it("refuses a document it cannot fully build in strict mode, and prunes it in partial mode", () => {
    const run = (mode: "strict" | "partial") => {
      const { brief, doc } = mixedDocument();
      return generateExportable({
        request: prepareRequest({ brief, requirements: [], classifyRequirements, requestId: "req_mode" }),
        provider: { id: "fixed", model: "fixed/1", propose: () => { throw new Error("unused"); } },
        buildBlueprint: () => ({ doc, provenanceCount: Object.keys(provenanceOf(doc)).length }),
        check, validateProps, registries, mode,
      });
    };
    // Strict refuses the whole application rather than shipping a partial one.
    expect(run("strict").status).toBe("unsupported");
    // Partial keeps what it can and names what it dropped. Same document, same provider, one word.
    const partial = run("partial");
    expect(partial.status).toBe("partially-supported");
    if (partial.status === "partially-supported") expect(partial.removed.length).toBeGreaterThan(0);
  });
});

describe("the route hands the submitted mode to the generator", () => {
  const request = (body: unknown, extra: Record<string, string> = {}) =>
    new NextRequest("http://localhost:3137/api/create-generate", {
      method: "POST",
      headers: { host: "127.0.0.1:3137", origin: "http://127.0.0.1:3137", ...extra },
      body: JSON.stringify(body),
    });

  /** What the route actually passed, captured at the boundary the finding is about. */
  const received: { mode?: string }[] = [];
  beforeEach(() => {
    received.length = 0;
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("KINETIX_CREATE_DEV", "1");
    vi.resetModules();
    vi.doMock("@/lib/create-export/run", () => ({
      runGeneration: (input: { mode?: string }) => {
        received.push({ mode: input.mode });
        return { brief: "", requestId: "req_spy", status: "fully-supported", support: "full", stages: [], requirements: [], diagnostics: [] };
      },
    }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock("@/lib/create-export/run"); vi.resetModules(); });

  it("passes strict through — the arm that fails on the reviewed parent", async () => {
    const { POST } = await import("../../app/api/create-generate/route");
    expect((await POST(request({ brief: "a commerce storefront for a bakery", mode: "strict" }))).status).toBe(200);
    expect(received).toEqual([{ mode: "strict" }]);
  });

  it("passes partial through, and leaves an absent mode to the run's own default", async () => {
    const { POST } = await import("../../app/api/create-generate/route");
    await POST(request({ brief: "a commerce storefront for a bakery", mode: "partial" }));
    await POST(request({ brief: "a commerce storefront for a bakery" }));
    // Absent is `undefined` at this boundary, so `runGeneration`'s documented `?? "partial"` applies
    // and the preview's existing default is unchanged.
    expect(received).toEqual([{ mode: "partial" }, { mode: undefined }]);
  });

  it("refuses a mode it does not have, rather than silently generating a partial one", async () => {
    const { POST } = await import("../../app/api/create-generate/route");
    for (const mode of ["turbo", "", "STRICT", 7, null, { strict: true }, ["strict"]]) {
      const answer = await POST(request({ brief: "a commerce storefront for a bakery", mode }));
      expect(answer.status, `mode ${JSON.stringify(mode)} must be refused`).toBe(400);
      expect((await answer.json()).code).toBe("INVALID_REQUEST");
    }
    // Not one of them reached the generator, so none was quietly downgraded.
    expect(received).toEqual([]);
  });
});

describe("the route runs a real generation in each mode", () => {
  const request = (body: unknown) =>
    new NextRequest("http://localhost:3137/api/create-generate", {
      method: "POST",
      headers: { host: "127.0.0.1:3137", origin: "http://127.0.0.1:3137" },
      body: JSON.stringify(body),
    });
  beforeEach(() => { vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("KINETIX_CREATE_DEV", "1"); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("completes in strict mode on the real engines, and reports the same result partial mode does", async () => {
    const { POST } = await import("../../app/api/create-generate/route");
    const strict = await (await POST(request({ brief: "an enterprise administration workspace", mode: "strict" }))).json();
    const partial = await (await POST(request({ brief: "an enterprise administration workspace", mode: "partial" }))).json();
    // Both succeed, and they agree: every node the CONTRACT provider proposes is exportable, so this
    // corpus reaches no refusal in either mode. That is a property of the provider, not evidence that
    // the mode is inert — the first arm above is what shows it is not.
    expect(strict.status).toBe("fully-supported");
    expect(partial.status).toBe("fully-supported");
    expect(strict.removed ?? []).toEqual([]);
    expect(strict.pages.map((p: { route: string }) => p.route)).toEqual(partial.pages.map((p: { route: string }) => p.route));
  }, 120_000);
});
