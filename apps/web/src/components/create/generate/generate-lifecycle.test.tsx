/**
 * generate-lifecycle.test.tsx — Lane B: the ten lifecycle conditions, at the surface a person uses.
 *
 * `session.test.ts` and `resilience.test.ts` cover the engine side. These cover the four conditions
 * only the component owns — unmount and disposal, loading-state consistency, input preservation and
 * accessibility during generation — plus the component's own handling of the engine's dispositions.
 *
 * The fetch stub here HONOURS `init.signal`, which the existing one in `generate.test.tsx` ignores.
 * A stub that ignores the signal cannot fail a cancellation test, so every cancellation assertion
 * made through it would have been vacuous.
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

const RUN = {
  brief: "an agriculture monitoring dashboard", requestId: "req_lane_b", status: "fully-supported",
  support: "full", stages: [{ n: 1, name: "description and capability discovery", executed: true, passed: true, detail: "ok" }],
  requirements: [], document: { pages: [] }, pages: [], components: [], blocks: [], removed: [],
  diagnostics: [], source: "export function Screen1() { return null; }\n", theme: ":root {}\n",
};

/**
 * A fetch whose POSTs are held open until the test releases them, and which REJECTS with an
 * AbortError when its signal aborts — the way a real fetch behaves. Every pending request's signal
 * is recorded, so "the in-flight request was aborted" is a reading rather than an inference.
 */
function controllableFetch() {
  const posts: {
    body: unknown;
    signal: AbortSignal | undefined;
    settle: (r: { status: number; body: unknown }) => void;
    /** The connection going away, which is not an abort and carries its own reason. */
    reject: (error: unknown) => void;
  }[] = [];
  vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
    if (!init || init.method !== "POST") {
      return Promise.resolve({ ok: true, status: 200, json: async () => CAPABILITY } as Response);
    }
    return new Promise((resolve, reject) => {
      const entry = {
        body: JSON.parse(String(init.body)),
        signal: init.signal ?? undefined,
        settle: (r: { status: number; body: unknown }) =>
          resolve({ ok: r.status < 400, status: r.status, json: async () => r.body } as Response),
        reject,
      };
      posts.push(entry);
      init.signal?.addEventListener("abort", () => {
        const error = new Error("The operation was aborted.");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    });
  }));
  return posts;
}

/** Renders, waits for the capability, types a brief and starts a run. Returns the render result. */
const start = async (posts: ReturnType<typeof controllableFetch>, brief = "an agriculture monitoring dashboard") => {
  const view = render(<GenerateWorkspace />);
  await waitFor(() => expect(screen.getByText(/15 components, 3 blocks/)).toBeInTheDocument());
  await userEvent.type(screen.getByLabelText("What should it do?"), brief);
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => expect(posts.length).toBeGreaterThan(0));
  return view;
};

beforeEach(() => { vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async () => {} } }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Lane B — unmount and disposal", () => {
  it("aborts the in-flight request when the workspace unmounts", async () => {
    const posts = controllableFetch();
    const view = await start(posts);
    expect(posts[0].signal?.aborted, "the request must be live before the unmount").toBe(false);

    // The route navigates away mid-run. Nobody will ever read this request's answer, so leaving it
    // open is work the server keeps doing for no one — and the run's continuation then calls
    // setState on a component that is gone.
    view.unmount();
    expect(posts[0].signal?.aborted, "an unmount must dispose of the run it started").toBe(true);
  });

  it("does not abort a request the user is still waiting for: the control", async () => {
    const posts = controllableFetch();
    await start(posts);
    await new Promise((r) => { setTimeout(r, 20); });
    expect(posts[0].signal?.aborted).toBe(false);
  });
});

describe("Lane B — loading-state consistency and out-of-order responses", () => {
  /**
   * MEASURED, and not what I expected: the clobber these arms were written for is UNREACHABLE
   * through this component. `run` only ever starts from Generate or Retry, Generate is disabled
   * while a run is in flight and Retry is not rendered then, so a second run cannot begin until the
   * first has settled — and a run that has settled has already written its phase. The arms below
   * therefore PASS on the unfixed tree, and they are kept as the regression tests that hold the
   * serialisation in place: if the disabled state is ever relaxed, the clobber becomes reachable and
   * the arm immediately below is what notices.
   *
   * The engine-side `superseded` guard is still the thing that makes out-of-order settlement safe
   * for any OTHER caller of `ExportSession`, and that is covered in `resilience.test.ts`.
   */
  it("serialises runs: Generate is disabled and Retry is absent while one is in flight", async () => {
    const posts = controllableFetch();
    await start(posts);
    expect(screen.getByRole("button", { name: "Generating…" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Retry/ }), "a second run cannot be started from Retry either").toBeNull();
    expect(posts, "no second request can have been issued").toHaveLength(1);
    posts[0].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeEnabled());
  });

  it("leaves Generating when a partial run is stopped and reports no `removed` list", async () => {
    // The shape `runGeneration` returns when the audit blocks a partial run. Settling it used to
    // throw inside the session, so the phase was never written and the screen waited for good.
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({
      status: 200,
      body: { ...RUN, removed: undefined, source: undefined, theme: undefined, status: "partially-supported", support: "partial", errors: [{ code: "blocked", message: "a blocking finding" }] },
    });
    await waitFor(() => expect(screen.getByText(/Generated: partially-supported/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Generate" })).toBeEnabled();
  });

  it("a stale run settling after a newer one does not take the screen out of Generating", async () => {
    const posts = controllableFetch();
    await start(posts);
    expect(screen.getByRole("button", { name: "Generating…" })).toBeDisabled();

    // The user presses Cancel and immediately starts again. The first run's own continuation now
    // settles as `cancelled` while the SECOND run is in flight.
    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(posts[0].signal?.aborted).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(posts).toHaveLength(2));

    // The defect: run 1's late `cancelled` writes the phase, so the screen says Cancelled and drops
    // out of its loading state while run 2 is still running.
    expect(screen.getByRole("button", { name: "Generating…" }), "the newer run still owns the screen").toBeDisabled();
    expect(screen.queryByText(/^Cancelled\./), "a stale cancellation must not be announced over a live run").toBeNull();

    posts[1].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByText(/Generated: fully-supported/)).toBeInTheDocument());
  });

  it("a stale FAILURE does not overwrite a newer run either", async () => {
    const posts = controllableFetch();
    await start(posts);
    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(posts[0].signal?.aborted).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    // Run 1 answers with an error AFTER run 2 started. Its controller is aborted, so the session
    // calls it cancelled; either way it is not the run on screen.
    posts[0].settle({ status: 500, body: { message: "the stale run's own failure" } });
    await new Promise((r) => { setTimeout(r, 20); });
    expect(screen.queryByText(/the stale run's own failure/)).toBeNull();
    expect(screen.getByRole("button", { name: "Generating…" })).toBeDisabled();
  });

  it("the run the user is watching DOES report its own cancellation: the control", async () => {
    const posts = controllableFetch();
    await start(posts);
    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(screen.getByText(/^Cancelled\./)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Generate" })).toBeEnabled();
  });
});

describe("Lane B — input preservation and error recovery", () => {
  it("keeps the description, the requirements and the mode through a failed run", async () => {
    const posts = controllableFetch();
    render(<GenerateWorkspace />);
    await waitFor(() => expect(screen.getByText(/15 components, 3 blocks/)).toBeInTheDocument());
    await userEvent.type(screen.getByLabelText("What should it do?"), "a clinic appointment application");
    const requirements = screen.getByLabelText(/Requirements to check/);
    await userEvent.type(requirements, "Button\nCalendar");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    posts[0].settle({ status: 500, body: { message: "the generator fell over" } });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/the generator fell over/));
    // Nothing the user typed is lost by the failure, which is what makes Retry a recovery rather
    // than a re-typing exercise.
    expect(screen.getByLabelText("What should it do?")).toHaveValue("a clinic appointment application");
    expect(requirements).toHaveValue("Button\nCalendar");
    expect(screen.getByRole("button", { name: /Retry/ })).toBeEnabled();
  });

  it("recovers: Retry repeats the same run and succeeds", async () => {
    const posts = controllableFetch();
    await start(posts, "a clinic appointment application");
    posts[0].settle({ status: 500, body: { message: "the generator fell over" } });
    await waitFor(() => expect(screen.getByRole("button", { name: /Retry/ })).toBeEnabled());

    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
    await waitFor(() => expect(posts).toHaveLength(2));
    // The retry carries the SAME description, from `lastRun`, not whatever is in the box now.
    expect((posts[1].body as { brief: string }).brief).toBe("a clinic appointment application");
    posts[1].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByText(/Generated: fully-supported/)).toBeInTheDocument());
  });
});

describe("Lane B — accessibility during generation", () => {
  it("announces the run politely, disables Generate and offers Cancel", async () => {
    const posts = controllableFetch();
    await start(posts);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent(/Generating\./);
    expect(screen.getByRole("button", { name: "Generating…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Cancel/ })).toBeEnabled();
    posts[0].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Generated: fully-supported/));
  });

  it("a failure is an alert, not a polite status", async () => {
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({ status: 500, body: { message: "the generator fell over" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/the generator fell over/));
    // The polite region does not also carry the failure: one event, one announcement.
    expect(screen.getByRole("status")).not.toHaveTextContent(/fell over/);
  });

  it("moves focus from Cancel to Retry when the run settles under a keyboard user", async () => {
    const posts = controllableFetch();
    await start(posts);
    const cancel = screen.getByRole("button", { name: /Cancel/ });
    cancel.focus();
    expect(document.activeElement).toBe(cancel);
    posts[0].settle({ status: 500, body: { message: "the generator fell over" } });
    // Cancel is unmounted when the run settles; focus must land on the row's new first button
    // rather than on the body.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Retry/ })));
  });
});

describe("M5.13 §10 — the timeout, as its own condition", () => {
  /**
   * The component's timeout is 120s, so a real one cannot be waited for. Fake timers advance it,
   * which is the only honest way to reach the branch: the alternative — asserting the timeout
   * message from a hand-set phase — would test the renderer and not the lifecycle.
   */
  const reachTheTimeout = async (posts: ReturnType<typeof controllableFetch>) => {
    await vi.advanceTimersByTimeAsync(120_001);
    await waitFor(() => expect(posts[0].signal?.aborted).toBe(true));
  };

  it("says a timeout is a timeout, keeps the description and offers Retry", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const posts = controllableFetch();
      await start(posts, "a clinic appointment application");
      await reachTheTimeout(posts);
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/passed two minutes/));
      // A timeout is not a cancellation and not a failure: no alert, and the words differ.
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByRole("status")).not.toHaveTextContent(/^Cancelled/);
      expect(screen.getByLabelText("What should it do?")).toHaveValue("a clinic appointment application");
      expect(screen.getByRole("button", { name: /Retry/ })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("recovers from the timeout: Retry runs the same description and succeeds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const posts = controllableFetch();
      await start(posts, "a clinic appointment application");
      await reachTheTimeout(posts);
      await waitFor(() => expect(screen.getByRole("button", { name: /Retry/ })).toBeEnabled());
      await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
      await waitFor(() => expect(posts).toHaveLength(2));
      expect((posts[1].body as { brief: string }).brief).toBe("a clinic appointment application");
      posts[1].settle({ status: 200, body: RUN });
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Generated: fully-supported/));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("M5.13 §10 — interrupted recovery", () => {
  it("a dropped connection is a failure with its own reason, and the next run succeeds", async () => {
    const posts = controllableFetch();
    await start(posts, "a clinic appointment application");
    // Not an AbortError: the network went away. This is the shape that used to be recorded as the
    // literal text "undefined", which is why the reason is asserted and not just the phase.
    posts[0].reject(new TypeError("Failed to fetch"));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Failed to fetch/));

    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
    await waitFor(() => expect(posts).toHaveLength(2));
    posts[1].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Generated: fully-supported/));
    // The failure notice is gone once the recovery succeeded: one state on screen, not two.
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a cancelled run can be started again, and the cancellation says the earlier result survives", async () => {
    const posts = controllableFetch();
    await start(posts);
    posts[0].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Generated: fully-supported/));

    // A second run, cancelled. The status promises the previous result is still below, so that is
    // asserted rather than taken on trust.
    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
    await waitFor(() => expect(posts).toHaveLength(2));
    await userEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/^Cancelled\./));
    expect(screen.getByRole("status")).toHaveTextContent(/previous result is still below/);
    expect(screen.getByText(/Generated source/i), "the earlier result is still on screen").toBeInTheDocument();

    // And a third run recovers from the cancellation.
    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
    await waitFor(() => expect(posts).toHaveLength(3));
    posts[2].settle({ status: 200, body: RUN });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Generated: fully-supported/));
  });
});

describe("M5.13 §10 — focus is moved, never stolen", () => {
  it("leaves focus alone when the user is typing somewhere else as the run settles", async () => {
    const posts = controllableFetch();
    await start(posts);
    const brief = screen.getByLabelText("What should it do?");
    brief.focus();
    expect(document.activeElement).toBe(brief);
    posts[0].settle({ status: 500, body: { message: "the generator fell over" } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    // The refocus exists for the keyboard user standing on Cancel when it unmounts. Moving focus
    // out of a field someone is typing in would be the opposite of help.
    expect(document.activeElement, "focus must not be taken from the description").toBe(brief);
  });
});
