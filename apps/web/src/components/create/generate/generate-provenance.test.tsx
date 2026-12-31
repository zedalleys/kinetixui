/**
 * generate-provenance.test.tsx — M5.73 Phase H: which request the result on screen belongs to.
 *
 * `generate-lifecycle.test.tsx` already proves each disposition is REPORTED as itself and that a
 * cancellation or a failure does not take the previous result away. What nothing asserted is the
 * other half of that promise: once the previous result stays on screen, the screen has to say it is
 * the previous one. Measured on `3993e8f9` composed onto `main`, sections [03]–[10] render the older
 * run's requirements, stages, document and source with no marker at all, so an older successful
 * export is presented exactly as the current one — the state Phase H names.
 *
 * Seven conditions, each read from the rendered output rather than from state.
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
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
  brief: "an agriculture monitoring dashboard", requestId: "req_prov", status: "fully-supported",
  support: "full", stages: [{ n: 1, name: "description and capability discovery", executed: true, passed: true, detail: "ok" }],
  requirements: [], document: { pages: [] }, pages: [], components: [], blocks: [], removed: [],
  diagnostics: [], source: "export function Screen1() { return null; }\n", theme: ":root {}\n",
  ...over,
});

function controllableFetch() {
  const posts: {
    body: unknown;
    signal: AbortSignal | undefined;
    settle: (r: { status: number; body: unknown }) => void;
  }[] = [];
  vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
    if (!init || init.method !== "POST") {
      return Promise.resolve({ ok: true, status: 200, json: async () => CAPABILITY } as Response);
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

const start = async (posts: ReturnType<typeof controllableFetch>, brief = "an agriculture monitoring dashboard") => {
  render(<GenerateWorkspace />);
  await waitFor(() => expect(screen.getByText(/15 components, 3 blocks/)).toBeInTheDocument());
  await userEvent.type(screen.getByLabelText("What should it do?"), brief);
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => expect(posts.length).toBeGreaterThan(0));
};

/** The one result region a reader meets first, read by its own landmark rather than by position. */
const provenance = () => screen.queryByTestId("generate-outcome-provenance");

/** Succeeds run 1, then starts run 2 and leaves it in flight. */
const succeedThenStartAnother = async (posts: ReturnType<typeof controllableFetch>) => {
  await start(posts);
  posts[0].settle({ status: 200, body: run() });
  await waitFor(() => expect(screen.getByText(/Generated: fully-supported/)).toBeInTheDocument());
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => expect(posts).toHaveLength(2));
};

beforeEach(() => { vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async () => {} } }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("M5.73 Phase H — the result on screen says which request produced it", () => {
  it("a CURRENT successful export carries no staleness marker at all", async () => {
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({ status: 200, body: run() });
    await waitFor(() => expect(screen.getByText(/Generated: fully-supported/)).toBeInTheDocument());
    // The marker must be absent, not merely empty: a marker that is always present and sometimes
    // blank is a marker a reader learns to ignore.
    expect(provenance(), "a current result must not be labelled as an earlier one").toBeNull();
  });

  it("a NEW request PENDING marks the result below as the earlier one", async () => {
    const posts = controllableFetch();
    await succeedThenStartAnother(posts);
    const note = provenance();
    expect(note, "a result shown under a live request is not that request's result").not.toBeNull();
    expect(note).toHaveTextContent(/earlier request/i);
    expect(note).toHaveTextContent(/still running|in progress|has not finished/i);
  });

  it("a FAILED new request leaves the older export reachable and says it is older", async () => {
    const posts = controllableFetch();
    await succeedThenStartAnother(posts);
    posts[1].settle({ status: 500, body: { message: "the generator fell over" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/the generator fell over/));
    const note = provenance();
    expect(note).not.toBeNull();
    expect(note).toHaveTextContent(/earlier request/i);
    expect(note).toHaveTextContent(/failed/i);
    // The older output is still THERE — preserved access is the other half of the requirement.
    expect(screen.getByText(/export function Screen1/)).toBeInTheDocument();
  });

  it("a TIMED-OUT new request is distinguished from a failed one", async () => {
    // The timeout is the client's own 120s limit. A 504 is an HTTP failure and settles as `failed`,
    // so only advancing the clock reaches this branch.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const posts = controllableFetch();
      await succeedThenStartAnother(posts);
      await vi.advanceTimersByTimeAsync(120_001);
      await waitFor(() => expect(screen.getByText(/passed two minutes/)).toBeInTheDocument());
      expect(screen.queryByRole("alert")).toBeNull();
      const note = provenance();
      expect(note).toHaveTextContent(/earlier request/i);
      expect(note).toHaveTextContent(/timed out/i);
      expect(note).not.toHaveTextContent(/failed/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a CANCELLED new request marks the older result as the earlier one", async () => {
    const posts = controllableFetch();
    await succeedThenStartAnother(posts);
    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(screen.getByText(/^Cancelled\./)).toBeInTheDocument());
    const note = provenance();
    expect(note).not.toBeNull();
    expect(note).toHaveTextContent(/earlier request/i);
    expect(note).toHaveTextContent(/cancell?ed/i);
  });

  it("a PARTIAL result is named as partial where the result itself is read", async () => {
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({
      status: 200,
      body: run({ status: "partially-supported", support: "partial", removed: [{ ref: "component:Chart", reason: "not exportable" }] }),
    });
    await waitFor(() => expect(screen.getByText(/Generated: partially-supported/)).toBeInTheDocument());
    // Partial is a property of THIS request's result, so it is not a staleness marker.
    expect(provenance()).toBeNull();
    expect(screen.getByTestId("generate-outcome-standing")).toHaveTextContent(/partial/i);
  });

  it("the marker names the request, so two results are told apart rather than merely dated", async () => {
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({ status: 200, body: run({ requestId: "req_first" }) });
    await waitFor(() => expect(screen.getByText(/Generated: fully-supported/)).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    posts[1].settle({ status: 500, body: { message: "the generator fell over" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/the generator fell over/));
    expect(within(provenance() as HTMLElement).getByText(/req_first/)).toBeInTheDocument();
  });
});

/** What a run that stopped before export answers with: no source, no theme, no `removed` list. */
const stopped = (over: Record<string, unknown>) =>
  run({ source: undefined, theme: undefined, removed: undefined, errors: [{ code: "stopped", message: "why it stopped" }], ...over });

/** The label over a single settled run, after `Generated: <status>` says it has settled. */
const standingOf = async (body: Record<string, unknown>) => {
  const posts = controllableFetch();
  await start(posts);
  posts[0].settle({ status: 200, body });
  await waitFor(() => expect(screen.getByText(`Generated: ${String(body.status)}.`)).toBeInTheDocument());
  expect(provenance(), "the newest request's result is never labelled as an earlier one").toBeNull();
  return screen.getByTestId("generate-outcome-standing");
};

describe("M5.73 Phase H — the label describes what was generated, not how the requirements were classified", () => {
  it.each(["partial", "none"])("a fully-supported run whose requirements read `%s` carries no qualifier", async (support) => {
    const note = await standingOf(run({ support }));
    expect(note.textContent).toBe("Showing request req_prov — the result of your most recent request.");
  });

  it("a partially-supported run says partial even when its requirements read `full`, and counts what went", async () => {
    const removed = [{ nodeId: "a", ref: "component:Chart", reason: "not exportable" }, { nodeId: "b", reason: "not exportable" }];
    const note = await standingOf(run({ status: "partially-supported", support: "full", removed }));
    expect(note).toHaveTextContent("It is a partial result: 2 parts could not be built and were removed.");
  });

  it("one removed part is counted in the singular, and an unreported list is not given a number", async () => {
    const one = await standingOf(run({ status: "partially-supported", removed: [{ nodeId: "a", reason: "not exportable" }] }));
    expect(one).toHaveTextContent("It is a partial result: 1 part could not be built and was removed.");
    cleanup();
    const unreported = await standingOf(run({ status: "partially-supported", removed: undefined }));
    expect(unreported).toHaveTextContent("It is a partial result: some parts could not be built and were removed.");
  });

  it("a refused run is not a partial result: it produced no app", async () => {
    const note = await standingOf(stopped({ status: "invalid-output", support: "partial" }));
    expect(note.textContent).toBe("Your most recent request, req_prov, did not produce an app to export.");
  });

  it.each(["fully-supported", "partially-supported"])("a %s run the audit stopped produced no app either", async (status) => {
    const note = await standingOf(stopped({ status }));
    expect(note.textContent).toBe("Your most recent request, req_prov, did not produce an app to export.");
  });

  /** Settles run 1 with `first`, fails run 2, and returns the label over what is still on screen. */
  const earlierLabelOver = async (first: Record<string, unknown>) => {
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({ status: 200, body: first });
    await waitFor(() => expect(screen.getByText(/^Generated: /)).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    posts[1].settle({ status: 500, body: { message: "the generator fell over" } });
    await waitFor(() => expect(provenance()).toHaveTextContent(/failed/));
    return provenance() as HTMLElement;
  };

  it("an earlier complete result keeps the wording it had", async () => {
    expect((await earlierLabelOver(run())).textContent).toBe(
      "Showing the result of an earlier request (req_prov). Your most recent request failed, so what follows is not its result. It is kept so you do not lose it.",
    );
  });

  it("an earlier partial result says it was partial, and is still kept", async () => {
    const note = await earlierLabelOver(run({ status: "partially-supported", removed: [{ nodeId: "a", reason: "not exportable" }] }));
    expect(note).toHaveTextContent("That earlier result was partial.");
    expect(note).toHaveTextContent("It is kept so you do not lose it.");
  });

  it("an earlier run that produced no app does not promise to keep one", async () => {
    const note = await earlierLabelOver(stopped({ status: "invalid-output" }));
    expect(note).toHaveTextContent("That earlier request did not produce an app to export.");
    expect(note).not.toHaveTextContent(/do not lose it/);
  });
});
