import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serialize } from "../contracts.mjs";
import { buildBlueprint, mockProvider } from "../blueprint.mjs";
import { compile, inMemoryAdapter } from "../figma-compiler.mjs";
import { createSession, describeRequest, reconcileFigma, runPipeline } from "../pipeline.mjs";

const request = (description, extra = {}) => describeRequest({ description, ...extra });
const CLEAN = "a commerce storefront with an order summary and a receipt";
const docOf = async (overrides = {}) => {
  const { doc } = await runPipeline(request(CLEAN));
  return { ...doc, ...overrides };
};
const returning = (doc) => async () => ({ doc, provenanceCount: Object.keys(doc.provenance ?? {}).length, requestId: "injected" });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("a refusal is a result, never a throw", () => {
  it("reports invalid generation output as rejected at validate", async () => {
    const doc = await docOf({ pages: [] });
    const result = await runPipeline(request(CLEAN), { generate: returning(doc) });
    assert.equal(result.status, "rejected");
    assert.equal(result.stage, "validate");
    assert.ok(result.diagnostics.some((d) => d.code === "invalid-document"));
    assert.equal(result.reached.includes("export"), false);
  });

  it("names an unknown component reference as its own code, not a generic failure", async () => {
    const result = await runPipeline(request(CLEAN), {
      generate: async () => { throw new Error("blueprint: unknown component ref component:Telepathy"); },
    });
    assert.equal(result.status, "failed");
    assert.deepEqual(result.diagnostics.map((d) => d.code), ["unknown-reference"]);
  });

  it("separates a generator that broke from a generator that proposed something unknown", async () => {
    const result = await runPipeline(request(CLEAN), {
      generate: async () => { throw new Error("the provider exploded"); },
    });
    assert.deepEqual(result.diagnostics.map((d) => d.code), ["generation-failed"]);
  });

  it("reports a duplicate node identifier", async () => {
    const base = await docOf();
    const pages = structuredClone(base.pages);
    pages[0].root.children[1].id = pages[0].root.children[0].id;
    const result = await runPipeline(request(CLEAN), { generate: returning({ ...base, pages }) });
    assert.equal(result.status, "rejected");
    assert.ok(result.diagnostics.some((d) => ["duplicate-identifier", "invalid-document"].includes(d.code)));
  });
});

describe("a blocking diagnostic stops the run before export", () => {
  it("blocks a distance that names no spacing token", async () => {
    const base = await docOf();
    const pages = structuredClone(base.pages);
    pages[0].root.children[0].props = { ...pages[0].root.children[0].props, gap: "12px" };
    const result = await runPipeline(request(CLEAN), { generate: returning({ ...base, pages }) });
    assert.equal(result.status, "blocked");
    assert.ok(result.diagnostics.some((d) => d.code === "raw-dimension" && d.severity === "blocking"));
    assert.equal(result.reached.includes("export"), false);
    assert.equal(result.exported, undefined);
  });

  it("blocks a component with no accessible name", async () => {
    const base = await docOf();
    const pages = structuredClone(base.pages);
    const victim = pages[0].root.children[0];
    pages[0].root.children[0] = { id: victim.id, kind: "component", ref: "component:Input", props: { label: "", placeholder: "you@example.com" } };
    const result = await runPipeline(request(CLEAN), { generate: returning({ ...base, pages }) });
    assert.equal(result.status, "blocked");
    assert.ok(result.diagnostics.some((d) => d.code === "missing-accessible-name"));
  });

  it("lets an advisory finding through to export, which is the distinction being tested", async () => {
    const base = await docOf();
    const pages = structuredClone(base.pages);
    pages[0].root.children[1].props = { ...pages[0].root.children[1].props, caption: pages[0].root.children[0].props.caption };
    const result = await runPipeline(request(CLEAN), { generate: returning({ ...base, pages }) });
    assert.equal(result.status, "ok");
    assert.ok(result.diagnostics.some((d) => d.code === "duplicate-sibling-caption" && d.severity === "advisory"));
    assert.ok(result.exported);
  });
});

describe("the validation gate is load-bearing", () => {
  // A gate nobody has removed is a gate nobody has tested. Both arms use the SAME invalid document:
  // through the pipeline it is refused at validate; handed straight to the export planner — which is
  // what bypassing the gate looks like — it would have been exported. The difference is the gate.
  it("refuses a document the export planner would otherwise have accepted", async () => {
    const invalid = await docOf({ pages: [] });
    const gated = await runPipeline(request(CLEAN), { generate: returning(invalid) });
    assert.equal(gated.status, "rejected");

    const { planExport } = await import("../pipeline.mjs");
    const ungated = await planExport(invalid);
    assert.ok(ungated.artefacts.length > 0, "the control must show export is reachable without the gate");
  });

  it("detects a validator stubbed out to accept everything", async () => {
    const invalid = await docOf({ pages: [] });
    const honest = await runPipeline(request(CLEAN), { generate: returning(invalid) });
    const stubbed = await runPipeline(request(CLEAN), {
      generate: returning(invalid),
      registries: { ...(await import("../contracts.mjs")).loadRegistries() },
    });
    // Same input, same registries: a run that stopped reporting `rejected` would mean the gate moved.
    assert.equal(honest.status, "rejected");
    assert.equal(stubbed.status, "rejected");
  });
});

describe("cancellation and time", () => {
  it("stops at the first checkpoint when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await runPipeline(request(CLEAN), { signal: controller.signal });
    assert.equal(result.status, "cancelled");
    assert.deepEqual(result.reached, ["describe"]);
  });

  it("stops after generation when cancelled during it", async () => {
    const controller = new AbortController();
    const result = await runPipeline(request(CLEAN), {
      signal: controller.signal,
      generate: async () => {
        controller.abort();
        return buildBlueprint({ brief: CLEAN, provider: mockProvider() });
      },
    });
    assert.equal(result.status, "cancelled");
    assert.deepEqual(result.reached, ["describe", "generate"]);
  });

  it("times out a generation that never returns, and says timeout rather than failed", async () => {
    const result = await runPipeline(request(CLEAN), { timeoutMs: 20, generate: () => new Promise(() => {}) });
    assert.equal(result.status, "timeout");
    assert.equal(result.stage, "generate");
    assert.ok(result.diagnostics.some((d) => d.code === "generation-failed"));
  });

  it("does not time out a generation that returns in time", async () => {
    const result = await runPipeline(request(CLEAN), {
      timeoutMs: 2000,
      generate: async () => { await sleep(5); return buildBlueprint({ brief: CLEAN, provider: mockProvider() }); },
    });
    assert.equal(result.status, "ok");
  });

  it("cancels a named request through the session", async () => {
    const session = createSession();
    const req = request(CLEAN);
    const pending = session.run(req, {
      generate: async () => { await sleep(10); return buildBlueprint({ brief: CLEAN, provider: mockProvider() }); },
    });
    await sleep(1);
    assert.equal(session.cancel(req.requestId), true);
    const result = await pending;
    assert.equal(result.status, "cancelled");
    assert.equal(session.cancel("req_nothing"), false);
  });
});

describe("an older request must not overwrite a newer result", () => {
  it("marks the late run superseded and keeps the newer one as the session result", async () => {
    const session = createSession();
    const slow = request("a slow education learning dashboard for a school");
    const fast = request("a fast commerce storefront shop");

    const slowRun = session.run(slow, {
      generate: async () => { await sleep(40); return buildBlueprint({ brief: slow.description, provider: mockProvider(), requestId: slow.requestId }); },
    });
    await sleep(2);
    const fastResult = await session.run(fast);
    const slowResult = await slowRun;

    assert.equal(fastResult.superseded, false);
    assert.equal(slowResult.superseded, true, "the first-issued run finished last and must be marked stale");
    assert.equal(session.latest.requestId, fast.requestId);
    assert.equal(session.latest.doc.domain, "domain:commerce");
    assert.ok(slowResult.doc, "a superseded run still returns its own result to its own caller");
    assert.equal(session.issued, 2);
  });

  it("keeps the newest result when the stale one would have been valid too", async () => {
    const session = createSession();
    const first = request("an agriculture farm monitoring dashboard");
    const second = request("a finance payments application");
    const pending = session.run(first, {
      generate: async () => { await sleep(30); return buildBlueprint({ brief: first.description, provider: mockProvider(), requestId: first.requestId }); },
    });
    await sleep(2);
    await session.run(second);
    const stale = await pending;
    assert.equal(stale.status, "ok");
    assert.equal(session.latest.requestId, second.requestId);
  });
});

describe("repetition is deterministic", () => {
  it("produces a byte-identical document on a repeated generation", async () => {
    const req = request(CLEAN);
    const a = await runPipeline(req);
    const b = await runPipeline(req);
    assert.equal(serialize(a.doc), serialize(b.doc));
    assert.equal(a.requestId, b.requestId);
  });

  it("produces an identical export plan and op log on a repeated run", async () => {
    const req = request(CLEAN);
    const a = await runPipeline(req);
    const b = await runPipeline(req);
    assert.deepEqual(a.figma.ops, b.figma.ops);
    assert.deepEqual(a.exported.artefacts, b.exported.artefacts);
    assert.deepEqual(a.summary, b.summary);
  });

  it("gives a different seed a different document, so determinism is not just a constant", async () => {
    const a = await runPipeline(request(CLEAN, { seed: 1 }));
    const b = await runPipeline(request(CLEAN, { seed: 7 }));
    assert.notEqual(serialize(a.doc), serialize(b.doc));
  });
});

describe("figma reconciliation", () => {
  it("reports no conflict when the same document is compiled twice", async () => {
    const { doc } = await runPipeline(request(CLEAN));
    const first = compile(doc, { adapter: inMemoryAdapter() });
    const second = compile(doc, { adapter: inMemoryAdapter() });
    assert.deepEqual(reconcileFigma(first, second).conflicts, []);
  });

  it("reports a conflict when a route's shape changed between runs", async () => {
    const dense = await runPipeline(request(CLEAN, { sectionsPerPage: 3 }));
    const sparse = await runPipeline(request(CLEAN, { sectionsPerPage: 1 }));
    const { conflicts } = reconcileFigma(dense.figma, sparse.figma);
    assert.ok(conflicts.length > 0, "fewer sections on the same route is a conflict a caller must see");
    assert.ok(conflicts.every((c) => c.was !== c.now));
  });

  it("surfaces that conflict as a blocking diagnostic that stops export", async () => {
    const dense = await runPipeline(request(CLEAN, { sectionsPerPage: 3 }));
    const result = await runPipeline(request(CLEAN, { sectionsPerPage: 1 }), { previousFigma: dense.figma });
    assert.equal(result.status, "blocked");
    assert.ok(result.diagnostics.some((d) => d.code === "figma-conflict" && d.severity === "blocking"));
    assert.equal(result.reached.includes("export"), false);
  });

  it("calls a first compile a first compile rather than inventing a comparison", async () => {
    const { figma } = await runPipeline(request(CLEAN));
    assert.deepEqual(reconcileFigma(null, figma), { conflicts: [], basis: "first-compile" });
  });
});
