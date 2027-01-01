/**
 * generate-experience.test.tsx — M5.14 §9: the lifecycle conditions no earlier arm reached, and the
 * three defects the product-experience review found at the surface.
 *
 * The six conditions M5.14 names were measured against the 16 arms in `generate-lifecycle.test.tsx`
 * first. Explicit cancellation, out-of-order responses, focus and the status announcements are
 * already covered there, so they are NOT re-asserted here — a second arm over covered behaviour
 * buys nothing and hides which arm is load-bearing. What was genuinely uncovered is two things: a
 * repeated run with a CHANGED description (the covered repeat is Retry, which repeats the same one),
 * and input preservation through a CANCELLATION rather than a failure.
 *
 * The last three arms are defects, each written here before its fix and each failing against the
 * parent commit.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPORTABLE_REFS } from "@/lib/create-export/adapter";
import { GenerateWorkspace } from "./generate-workspace";

const CAPABILITY = {
  summary: "15 components, 3 blocks",
  source: "ADAPTERS and the block composition table",
  components: EXPORTABLE_REFS.filter((r) => r.startsWith("component:")).map((ref) => ({ ref, label: ref.slice("component:".length) })),
  layouts: [], blocks: [], interactions: { supported: [], reason: "" }, platforms: [],
  unsupported: [], domains: [],
};

const run = (over: Record<string, unknown> = {}) => ({
  brief: "an agriculture monitoring dashboard", requestId: "req_m514", status: "fully-supported",
  support: "full", stages: [{ n: 1, name: "description and capability discovery", executed: true, passed: true, detail: "ok" }],
  requirements: [], document: { pages: [] }, pages: [], components: [], blocks: [], removed: [],
  diagnostics: [], source: "export function Screen1() { return null; }\n", theme: ":root {}\n",
  ...over,
});

/** The POST-holding, signal-honouring stub from the Lane B arms, with the GET answer parameterised. */
function controllableFetch(capability: { ok: boolean; body: unknown } | { throws: unknown } = { ok: true, body: CAPABILITY }) {
  const posts: {
    body: { brief: string; requirements: string[]; mode: string };
    signal: AbortSignal | undefined;
    settle: (r: { status: number; body: unknown }) => void;
  }[] = [];
  vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
    if (!init || init.method !== "POST") {
      if ("throws" in capability) return Promise.reject(capability.throws);
      return Promise.resolve({ ok: capability.ok, status: capability.ok ? 200 : 500, json: async () => capability.body } as Response);
    }
    return new Promise((resolve, reject) => {
      posts.push({
        body: JSON.parse(String(init.body)),
        signal: init.signal ?? undefined,
        settle: (r) => resolve({ ok: r.status < 400, status: r.status, json: async () => r.body } as Response),
      });
      init.signal?.addEventListener("abort", () => {
        const error = new Error("The operation was aborted.");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    });
  }));
  return posts;
}

const ready = async () => {
  render(<GenerateWorkspace />);
  await waitFor(() => expect(screen.getByText(/15 components, 3 blocks/)).toBeInTheDocument());
};

const generate = async (brief: string, posts: ReturnType<typeof controllableFetch>) => {
  const field = screen.getByLabelText("What should it do?");
  await userEvent.clear(field);
  await userEvent.type(field, brief);
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => expect(posts.length).toBeGreaterThan(0));
};

beforeEach(() => { vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async () => {} } }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("M5.14 — a repeated run with a changed description", () => {
  it("runs the NEW description, and the result on screen is the new run's", async () => {
    const posts = controllableFetch();
    await ready();

    await generate("an agriculture monitoring dashboard", posts);
    posts[0].settle({ status: 200, body: run({ status: "fully-supported", pages: [{ id: "p1", name: "Fields", route: "/fields", nodes: 3 }] }) });
    await waitFor(() => expect(screen.getByText(/Fields — \/fields — 3 nodes/)).toBeInTheDocument());

    // The second run is NOT a Retry: the description changed, so what must be sent is the new text
    // and what must be on screen afterwards is the new run's inventory, not a mix of the two.
    await generate("a commerce storefront checkout", posts);
    expect(posts).toHaveLength(2);
    expect(posts[1].body.brief, "the second run must carry the NEW description").toBe("a commerce storefront checkout");

    posts[1].settle({ status: 200, body: run({ status: "partially-supported", pages: [{ id: "p2", name: "Checkout", route: "/checkout", nodes: 7 }] }) });
    await waitFor(() => expect(screen.getByText(/Checkout — \/checkout — 7 nodes/)).toBeInTheDocument());
    expect(screen.queryByText(/Fields — \/fields — 3 nodes/), "the replaced run's inventory must be gone").not.toBeInTheDocument();
    expect(screen.getByText("Generated: partially-supported.")).toBeInTheDocument();
  });
});

describe("M5.14 — input preservation through a cancellation", () => {
  it("keeps the description, the requirements and the mode, and keeps the earlier result", async () => {
    const posts = controllableFetch();
    await ready();

    // A first run that produced something, so there IS a previous result for the cancellation to
    // leave alone. A cancelled run changed nothing, so it must take nothing away.
    await generate("an agriculture monitoring dashboard", posts);
    posts[0].settle({ status: 200, body: run({ pages: [{ id: "p1", name: "Fields", route: "/fields", nodes: 3 }] }) });
    await waitFor(() => expect(screen.getByText(/Fields — \/fields — 3 nodes/)).toBeInTheDocument());

    await userEvent.type(screen.getByLabelText(/Requirements to check/), "show the frost warning");
    await userEvent.click(screen.getByLabelText(/Keep what can be built/));
    await generate("an education learning dashboard", posts);
    expect(posts[1].body.mode, "the mode the user set must reach the run").toBe("strict");

    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(screen.getByText(/^Cancelled\./)).toBeInTheDocument());

    expect(screen.getByLabelText("What should it do?")).toHaveValue("an education learning dashboard");
    expect(screen.getByLabelText(/Requirements to check/)).toHaveValue("show the frost warning");
    expect(screen.getByLabelText(/Keep what can be built/)).not.toBeChecked();
    expect(screen.getByText(/Fields — \/fields — 3 nodes/), "a cancellation must not take the earlier result away").toBeInTheDocument();
  });
});

describe("M5.14 — the three defects the experience review found", () => {
  it("does not promise a previous result that was never produced", async () => {
    const posts = controllableFetch();
    await ready();

    // The FIRST run, cancelled. There is nothing below, so a message saying the previous result is
    // still below sends the reader to look for something that does not exist.
    await generate("an agriculture monitoring dashboard", posts);
    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));

    const status = await screen.findByText(/^Cancelled\./);
    expect(status.textContent, "there is no previous result to point at").not.toMatch(/still below/);
    // Case-insensitive because it sits mid-sentence in the replacement copy. The discriminating
    // half of this arm is the negative above; this one only holds the reassurance in place.
    expect(status.textContent).toMatch(/nothing was changed/i);
  });

  it("says what went wrong when the capability request rejects with something that is not an Error", async () => {
    // A rejection carrying a status body, which is what a gateway between the browser and the dev
    // server produces. `String((error as Error).message)` is the literal text "undefined" for it,
    // and the cast is what makes the typechecker agree that cannot happen.
    controllableFetch({ throws: { status: 502, message: "" } });
    render(<GenerateWorkspace />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent, "the reason must survive whatever was thrown").not.toMatch(/undefined/);
    expect(alert.textContent).toMatch(/502/);
  });

  it("renders two identical requirement lines as two rows, without colliding their keys", async () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const posts = controllableFetch();
    await ready();

    await generate("an agriculture monitoring dashboard", posts);
    // The same requirement typed twice is a thing people do. Keyed by its text, the second row is a
    // duplicate key: React warns, and the rows are no longer independently reconcilable.
    posts[0].settle({ status: 200, body: run({ requirements: [
      { text: "show appointment status", support: "full", reason: "Badge carries it" },
      { text: "show appointment status", support: "none", reason: "the second reading differs" },
    ] }) });

    await waitFor(() => expect(screen.getAllByText("show appointment status")).toHaveLength(2));
    expect(screen.getByText(/the second reading differs/)).toBeInTheDocument();
    const duplicateKey = warn.mock.calls.map((c) => String(c[0])).filter((m) => /same key|duplicate key/i.test(m));
    expect(duplicateKey, `React warned: ${duplicateKey.join(" ;; ")}`).toHaveLength(0);
  });
});
