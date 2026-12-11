// @vitest-environment node
/**
 * run.test.ts — the shared run path, and the development-only route that exposes it.
 *
 * The workspace tests stub the endpoint, which is right for asserting what a reader sees and says
 * nothing about whether a real run works. So this drives `runGeneration` on the actual engines, and
 * then drives the route itself for the two things only it owns: the gate, and the shapes it refuses.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { compile, inMemoryAdapter, loadSpacing } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { validateProps } from "../create-studio/registry";
import { runGeneration } from "./run";
import { refOfSlug } from "./capability";

const deps = () => ({
  buildBlueprint: buildBlueprint as never,
  check: check as never,
  inspect: inspect as never,
  validateProps: validateProps as never,
  registries: loadRegistries(),
  classifyRequirements: classifyRequirements as never,
  figma: { compile: compile as never, adapter: inMemoryAdapter, spacing: loadSpacing },
});

describe("one run, on the actual engines", () => {
  it("carries a description through every stage and reports what each one said", () => {
    const outcome = runGeneration(
      { brief: "an agriculture monitoring dashboard for a greenhouse", requestId: "req_runtest01" },
      deps(),
    );
    expect(outcome.status).toBe("fully-supported");
    // Every stage ran, and each one's detail is its own words rather than a tick.
    expect(outcome.stages.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(outcome.stages.every((s) => s.executed && s.passed)).toBe(true);
    expect(outcome.stages[0].detail).toMatch(/refs the contract allows/);

    // What it produced, counted from the document rather than from the plan.
    expect(outcome.pages!.length).toBeGreaterThan(0);
    expect(outcome.components!.length).toBeGreaterThan(0);
    expect(outcome.source).toMatch(/from "@kinetixui\/ui"/);
    // A default preset emits a theme that says it uses the shipped one rather than custom
    // properties, so what is asserted is that a theme came back and names what it does.
    expect(outcome.theme).toMatch(/KinetixUI theme|--kx-/);
    expect(outcome.figma!.operations).toBeGreaterThan(0);
    // Local adapter only: no log line names a remote address, and the stage says so.
    expect(outcome.figma!.log.filter((line) => /https?:|api\.figma/.test(line))).toEqual([]);
    expect(outcome.stages.find((s) => s.n === 6)!.detail).toMatch(/0 remote attempts/);
  });

  it("names each requirement it cannot build, rather than approximating it", () => {
    const outcome = runGeneration(
      {
        brief: "a healthcare appointment workspace",
        requirements: ["alert", "let a nurse edit the record offline"],
        requestId: "req_runtest02",
      },
      deps(),
    );
    const unsupported = outcome.requirements.filter((r) => r.support === "none");
    expect(outcome.requirements.map((r) => r.text)).toContain("let a nurse edit the record offline");
    expect(unsupported.map((r) => r.text)).toContain("let a nurse edit the record offline");
    expect(unsupported[0].reason).toMatch(/outside the exportable surface/);
    // And the one that IS in the surface is not reported as a gap.
    expect(outcome.requirements.find((r) => r.text === "alert")!.support).toBe("full");
    expect(outcome.support).toBe("partial");
  });

  it("is steered by what a domain's workflows cite, when it is given them", () => {
    const preferred = ["amount-display", "price-breakdown", "reference-code", "result-state"]
      .map(refOfSlug)
      .filter((r): r is string => r !== undefined);
    expect(preferred).toHaveLength(4);
    const outcome = runGeneration(
      { brief: "a commerce storefront checkout", requestId: "req_runtest03" },
      { ...deps(), preferred },
    );
    expect(outcome.status).toBe("fully-supported");
    // A preference, not a filter: the run still plans from the whole contract.
    const refs = (outcome.components ?? []).map((c) => c.ref);
    expect(refs.length).toBeGreaterThan(0);
    expect(refs.every((ref) => ref.startsWith("component:") || ref.startsWith("layout:"))).toBe(true);
  });

  it("returns a refusal as a result with its reason, never as an exception", () => {
    // The brief is fine; the registries are not. A run that cannot proceed must still come back as
    // an outcome, because "it declined, and here is why" is what the preview has to show.
    const outcome = runGeneration(
      { brief: "an application the registries cannot support", requestId: "req_runtest04" },
      { ...deps(), registries: { spaces: {}, capabilities: [], blocks: [], components: [] } as never },
    );
    expect(outcome.status).not.toBe("fully-supported");
    expect(outcome.errors?.length ?? 0).toBeGreaterThan(0);
    expect(outcome.stages.length).toBeGreaterThan(0);
  });
});

describe("the development-only route", () => {
  const request = (body?: unknown, extra: Record<string, string> = {}) =>
    new NextRequest("http://localhost:3137/api/create-generate", {
      method: body ? "POST" : "GET",
      headers: { host: "127.0.0.1:3137", origin: "http://127.0.0.1:3137", ...extra },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  beforeEach(() => { vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("KINETIX_CREATE_DEV", "1"); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("is a 404 in production, flag or no flag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { GET, POST } = await import("../../app/api/create-generate/route");
    expect((await GET(request())).status).toBe(404);
    expect((await POST(request({ brief: "a commerce storefront" }))).status).toBe(404);
  });

  it("is a 404 without the flag, and on a nonlocal host", async () => {
    const { GET } = await import("../../app/api/create-generate/route");
    vi.stubEnv("KINETIX_CREATE_DEV", "");
    expect((await GET(request())).status).toBe(404);
    vi.stubEnv("KINETIX_CREATE_DEV", "1");
    expect((await GET(request(undefined, { host: "kinetixui.com" }))).status).toBe(404);
  });

  it("rejects a foreign origin, an unreadable body and a description too short to mean anything", async () => {
    const { POST } = await import("../../app/api/create-generate/route");
    expect((await POST(request({ brief: "a commerce storefront" }, { origin: "https://attacker.test" }))).status).toBe(403);
    expect((await POST(request({}))).status).toBe(400);
    expect((await POST(request({ brief: "short" }))).status).toBe(400);
  });

  it("serves the capability on GET, and runs a generation on POST", async () => {
    const { GET, POST } = await import("../../app/api/create-generate/route");
    const capability = await (await GET(request())).json();
    expect(capability.components.length).toBe(15);
    expect(capability.summary).toMatch(/component/i);

    const body = await (await POST(request({ brief: "an enterprise administration workspace", domain: "commerce" }))).json();
    expect(body.status).toBe("fully-supported");
    expect(body.stages.length).toBe(7);
    expect(body.discovery.domain).toBe("commerce");
    // The four components commerce's workflows cite reach the provider as a preference.
    expect(body.discovery.preferred).toContain("component:AmountDisplay");
  }, 60_000);
});
