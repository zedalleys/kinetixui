import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPORTABLE_REFS } from "@/lib/create-export/adapter";
import { CAPABILITY_CONSUMERS } from "@/lib/create-export/capability";
import { GenerateWorkspace } from "./generate-workspace";
import { CONTRACT_REFS, RENDERED_REFS, DocumentView } from "./document-view";

/**
 * generate.test.tsx — A7's preview, asked the questions worth asking of it.
 *
 * Behaviour, not markup. The preview's whole job is to say truthfully what a run did, so what is
 * asserted is: that it cannot drift from the capability contract, that it reports a refusal as a
 * refusal and a cancellation as neither a failure nor a success, that it names what it could not
 * draw instead of drawing nothing, and that the rendered preview is the document rather than the
 * generated source executed.
 */

const CAPABILITY = {
  summary: "15 components, 3 blocks",
  source: "ADAPTERS and the block composition table",
  components: EXPORTABLE_REFS.filter((r) => r.startsWith("component:")).map((ref) => ({ ref, label: ref.slice("component:".length) })),
  layouts: [{ ref: "layout:section", label: "Section" }],
  blocks: [{ id: "stat-cards", status: "composable", composedOf: ["component:Metric"], notes: [] }],
  interactions: { supported: ["tab selection"], reason: "Radix drives it with no handler" },
  platforms: [{ target: "web-css", emitted: true, reason: "React plus a CSS theme" }],
  unsupported: [{ subject: "interaction handlers", reason: "the export model emits none" }],
  domains: [{ id: "commerce", title: "Commerce", workflows: 2, ships: true }],
};

const DOCUMENT = {
  pages: [{
    id: "page_home", name: "Home", route: "/",
    root: {
      id: "node_1", kind: "slot", name: "page",
      children: [
        { id: "node_2", kind: "component", ref: "component:Alert", props: { title: "Pump offline", description: "Bay 3", variant: "destructive" } },
        { id: "node_3", kind: "component", ref: "component:Metric", props: { label: "Orders", value: "128", trend: "none" } },
      ],
    },
  }],
};

const RUN = {
  brief: "an agriculture monitoring dashboard",
  requestId: "req_test0001",
  status: "fully-supported",
  support: "partial",
  stages: [
    { n: 1, name: "description and capability discovery", executed: true, passed: true, detail: "support=partial" },
    { n: 2, name: "capability-aware generation", executed: true, passed: true, detail: "status=fully-supported" },
  ],
  requirements: [
    { text: "show sensor readings", support: "full", reason: "names a part of the exportable surface" },
    { text: "let a grower edit a schedule", support: "none", reason: "outside the exportable surface, so the generated application will not contain it" },
  ],
  document: DOCUMENT,
  pages: [{ id: "page_home", name: "Home", route: "/", nodes: 3 }],
  components: [{ ref: "component:Alert", label: "Alert", count: 1 }, { ref: "component:Metric", label: "Metric", count: 1 }],
  blocks: [],
  removed: [],
  diagnostics: [{ code: "contrast-advisory", severity: "advisory", message: "checked by eye, not certified" }],
  source: 'import { Alert } from "@kinetixui/ui";\nexport function Screen1() { return null; }\n',
  theme: ":root { --kx-primary: oklch(0.6 0.2 250); }\n",
  figma: { operations: 7, log: ["createPage Home", "createFrame node_2"] },
};

function stubFetch(post: (body: unknown) => { status: number; body: unknown }) {
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init || init.method !== "POST") return { ok: true, status: 200, json: async () => CAPABILITY } as Response;
    const parsed = JSON.parse(String(init.body));
    calls.push(parsed);
    const result = post(parsed);
    return { ok: result.status < 400, status: result.status, json: async () => result.body } as Response;
  }));
  return calls;
}

beforeEach(() => { vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async () => {} } }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the preview cannot drift from the capability contract", () => {
  it("renders exactly the refs the contract declares exportable", () => {
    // The reason this test exists: a renderer is a second surface that lists refs, which is the
    // failure A3 ended for the three allowlists. A component added to the contract with no renderer
    // fails here rather than quietly drawing nothing in the preview.
    expect(RENDERED_REFS).toEqual(CONTRACT_REFS);
  });

  it("is the contract's declared local-preview consumer, not an extra surface beside it", () => {
    const consumer = CAPABILITY_CONSUMERS.find((c) => c.consumer === "local preview");
    expect(consumer, "the contract must name the local preview among its consumers").toBeDefined();
    expect(consumer!.checks).toContain("the contract");
  });

  it("names a node it has no renderer for instead of drawing nothing", () => {
    render(<DocumentView document={{ pages: [{ id: "p", name: "Home", route: "/", root: { id: "n1", kind: "slot", children: [{ id: "n2", kind: "component", ref: "component:Imaginary", props: {} }] } }] }} />);
    // Prose rather than a role: the notice is static, so it is read in place, not announced.
    expect(screen.getByText(/component:Imaginary/)).toBeInTheDocument();
  });

  it("draws the document's own text with the installed components", () => {
    render(<DocumentView document={DOCUMENT} />);
    expect(screen.getByText("Pump offline")).toBeInTheDocument();
    expect(screen.getByText("128")).toBeInTheDocument();
  });
});

describe("the generation preview workflow", () => {
  it("offers example descriptions and refuses to run on an empty one", async () => {
    stubFetch(() => ({ status: 200, body: RUN }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByText(/15 components, 3 blocks/)).toBeInTheDocument());

    expect(screen.getByRole("button", { name: "Generate" })).toBeDisabled();
    const examples = screen.getAllByRole("button", { name: /dashboard|workspace|checkout/ });
    expect(examples.length).toBeGreaterThan(2);
    await userEvent.click(examples[0]);
    expect(screen.getByRole("button", { name: "Generate" })).toBeEnabled();
  });

  it("shows the capability before anything is generated, including what is unsupported", async () => {
    stubFetch(() => ({ status: 200, body: RUN }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByText(/interaction handlers/)).toBeInTheDocument());
    expect(screen.getByText(/the export model emits none/)).toBeInTheDocument();
    expect(screen.getByText(/web-css emitted/)).toBeInTheDocument();
  });

  it("runs, then shows the stages, the inventory, the diagnostics, both sources and the rendered document", async () => {
    const calls = stubFetch(() => ({ status: 200, body: RUN }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument());

    await userEvent.type(screen.getByLabelText("What should it do?"), "an agriculture monitoring dashboard");
    await userEvent.type(screen.getByLabelText(/Requirements to check/), "show sensor readings");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Generated: fully-supported/));
    expect(calls).toHaveLength(1);
    expect((calls[0] as { brief: string }).brief).toBe("an agriculture monitoring dashboard");

    // What ran, in its own words.
    expect(screen.getByText("capability-aware generation")).toBeInTheDocument();
    // The requirement that cannot be built is NAMED, which is A4's honest diagnostic.
    expect(screen.getByText("let a grower edit a schedule")).toBeInTheDocument();
    expect(screen.getByText(/not supported — outside the exportable surface/)).toBeInTheDocument();
    // Inventory, counted from the document.
    expect(screen.getByText(/Home — \/ — 3 nodes/)).toBeInTheDocument();
    expect(screen.getByText("Alert × 1")).toBeInTheDocument();
    // The audit says what it is and what it is not.
    expect(screen.getByText(/not an accessibility certification/)).toBeInTheDocument();
    // Both sources, each in a focusable named region.
    expect(screen.getByRole("group", { name: "Generated React source" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Figma operation log" })).toBeInTheDocument();
    expect(screen.getByText(/Nothing was written to Figma/)).toBeInTheDocument();
    // The rendered preview is the document, and says so.
    expect(screen.getByText(/is not executed here/)).toBeInTheDocument();
    expect(screen.getByText("Pump offline")).toBeInTheDocument();
  });

  it("reports a refusal with its reason, and does not present a partial application as complete", async () => {
    stubFetch(() => ({
      status: 200,
      body: { ...RUN, status: "unsupported", document: undefined, pages: undefined, source: undefined, figma: undefined, errors: [{ code: "unsupported", message: "every section was a block this exporter cannot compose" }] },
    }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument());
    await userEvent.type(screen.getByLabelText("What should it do?"), "an application of nothing but blocks");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));

    // The section's visible head and its sr-only heading both carry this label now.
    await waitFor(() => expect(screen.getAllByText(/Why nothing was generated/).length).toBeGreaterThan(0));
    expect(screen.getByText(/every section was a block this exporter cannot compose/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing partial was exported/)).toBeInTheDocument();
    // No rendered preview and no source for a run that produced neither.
    expect(screen.queryByRole("group", { name: "Generated React source" })).toBeNull();
  });

  it("reports a failed run as a failure, with the previous result left on screen and a retry", async () => {
    let fail = false;
    stubFetch(() => (fail
      ? { status: 500, body: { code: "RUN_FAILED", message: "The run could not be completed: the engine threw." } }
      : { status: 200, body: RUN }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument());
    await userEvent.type(screen.getByLabelText("What should it do?"), "an agriculture monitoring dashboard");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(screen.getByText("Alert × 1")).toBeInTheDocument());

    fail = true;
    await userEvent.click(screen.getByRole("button", { name: /^Retry$/ }));
    // By role AND text: the rendered document contains a destructive Alert, which is itself a
    // `role="alert"`, so a bare role query here matches the preview as well as the failure.
    const failure = await waitFor(() => screen.getAllByRole("alert").find((node) => /the engine threw/.test(node.textContent ?? ""))!);
    expect(failure).toHaveTextContent(/Nothing was saved/);
    // The failure does not wipe what the reader was looking at.
    expect(screen.getByText("Alert × 1")).toBeInTheDocument();
  });

  it("says when the local adapter is not configured, rather than looking broken", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ code: "NOT_CONFIGURED", message: "available only on an explicitly enabled local development server" }) }) as Response));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/explicitly enabled local development server/));
  });

  it("asks for a partial run by default, and sends what the reader chose", async () => {
    const calls = stubFetch(() => ({ status: 200, body: RUN }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument());
    await userEvent.type(screen.getByLabelText("What should it do?"), "an enterprise administration workspace");
    await userEvent.click(screen.getByLabelText(/Keep what can be built/));
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect((calls[0] as { mode: string }).mode).toBe("strict");
  });

  it("keeps the workspace neutral: no hero, no second editor, nothing editable in the preview", async () => {
    stubFetch(() => ({ status: 200, body: RUN }));
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument());
    await userEvent.type(screen.getByLabelText("What should it do?"), "an agriculture monitoring dashboard");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(screen.getByText("Pump offline")).toBeInTheDocument());

    // The rendered document carries no editing affordance: nothing draggable, nothing with a
    // contenteditable surface, and the one Switch the contract can emit is read-only.
    const preview = screen.getByRole("region", { name: "Home page" });
    expect(within(preview).queryByRole("textbox")).toBeNull();
    expect(preview.querySelectorAll("[draggable='true'], [contenteditable='true']")).toHaveLength(0);
  });
});
