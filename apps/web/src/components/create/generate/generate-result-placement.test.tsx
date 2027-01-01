/**
 * generate-result-placement.test.tsx — what sits directly under Generate, and whose it is.
 *
 * "What can be built" used to sit between Generate and the result. Measured in Chromium that put the
 * label over 2,000px below the button on a phone, so a run settled and the answer to it was off
 * screen. The result now follows the status area, and the capability follows the result.
 *
 * Order is read from the document, because reading order and tab order come from there. Pixel
 * distance is a browser measurement and is not claimed here.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GenerateWorkspace } from "./generate-workspace";

const CAPABILITY = {
  summary: "15 components, 3 blocks", source: "ADAPTERS", components: [], layouts: [], blocks: [],
  interactions: { supported: [], reason: "" }, platforms: [], unsupported: [], domains: [],
};

/** A completed run with an app. `id` marks every part of it, so a mixed-up part can be recognised. */
const app = (id: string, over: Record<string, unknown> = {}) => ({
  brief: "b", requestId: `req_${id}`, status: "fully-supported", support: "full",
  stages: [{ n: 1, name: `stage of ${id}`, executed: true, passed: true, detail: "ok" }],
  requirements: [{ text: `requirement of ${id}`, support: "full", reason: "covered" }],
  document: { pages: [] }, pages: [], components: [], blocks: [], removed: [],
  diagnostics: [{ code: `advice-${id}`, severity: "advisory", message: "m" }],
  source: `export const app = "${id}";\n`, theme: `:root { --app: ${id}; }\n`, ...over,
});

/** Answers each POST in turn; `"hang"` leaves it in flight until it is aborted. Counts the GETs. */
function answers(...replies: ({ status?: number; body: unknown } | "hang")[]) {
  const seen = { gets: 0, posts: 0 };
  vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method !== "POST") {
      seen.gets += 1;
      return Promise.resolve({ ok: true, status: 200, json: async () => CAPABILITY } as Response);
    }
    const reply = replies[seen.posts];
    seen.posts += 1;
    if (reply === "hang") {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
      });
    }
    const status = reply.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: async () => reply.body } as Response);
  }));
  return seen;
}

const open = async () => {
  const user = userEvent.setup();
  render(<GenerateWorkspace />);
  await waitFor(() => expect(screen.getByText(/15 components, 3 blocks/)).toBeInTheDocument());
  await user.type(screen.getByLabelText("What should it do?"), "an agriculture dashboard");
  return user;
};
const generate = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeEnabled());
};

const region = (name: string) => screen.getByRole("region", { name });
const label = () => screen.queryByTestId("generate-outcome-standing") ?? screen.getByTestId("generate-outcome-provenance");
const follows = (later: Element, earlier: Element) =>
  !!(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
/** The visible section numbers, in document order. */
const numbers = () => screen.getAllByRole("region")
  .map((section) => /\[(\d\d)\]/.exec(section.textContent ?? "")?.[1])
  .filter((n): n is string => n !== undefined).map(Number);

afterEach(() => { vi.unstubAllGlobals(); });

describe("the result, with its label, sits directly under Generate", () => {
  it("with no result, What can be built follows the form", async () => {
    answers();
    await open();
    expect(region("Describe the application").nextElementSibling).toBe(region("What can be built"));
    expect(numbers()).toEqual([1, 2]);
  });

  it("with a result, the label is next after the form and What can be built comes after the result", async () => {
    answers({ body: app("A") });
    const user = await open();
    await generate(user);
    // The form's own section ends with the status area, so being its next sibling means nothing but
    // the status area is between Generate and the label.
    expect(region("Describe the application").nextElementSibling).toBe(label());
    expect(follows(region("What can be built"), label())).toBe(true);
    expect(follows(region("What can be built"), region("Rendered preview"))).toBe(true);
  });

  it("the visible section numbers read in order with a result too", async () => {
    answers({ body: app("A") });
    const user = await open();
    await generate(user);
    expect(numbers()).toEqual([...numbers()].sort((a, b) => a - b));
    expect(new Set(numbers()).size).toBe(numbers().length);
  });

  it("What can be built is the same element across a run, asked for once", async () => {
    const seen = answers({ body: app("A") });
    const user = await open();
    const before = region("What can be built");
    await generate(user);
    expect(region("What can be built"), "the first result must not remount it").toBe(before);
    expect(seen).toEqual({ gets: 1, posts: 1 });
  });
});

/** A completed run with no `source`: what a refusal, a failed validation and an audit block share. */
const noApp = (id: string, over: Record<string, unknown> = {}) => app(id, {
  status: "invalid-output", source: undefined, theme: undefined, removed: undefined, document: undefined,
  pages: undefined, diagnostics: [], errors: [{ code: "invalid-output", message: `reason of ${id}` }], ...over,
});
const FAILED = { status: 500, body: { message: "the generator fell over" } };
const KEPT = (id: string, newest: string) =>
  `Showing the result of an earlier request (req_${id}). Your most recent request ${newest}, so what follows is not its result. It is kept so you do not lose it.`;
const NO_APP = "did not produce an app to export";
/** Everything on screen that belongs to the run marked `id`, wherever it is drawn. */
const shows = (id: string) => ({
  stage: !!screen.queryByText(`stage of ${id}`),
  requirement: !!screen.queryByText(`requirement of ${id}`),
  advice: !!screen.queryByText(new RegExp(`advice-${id}`)),
  source: !!screen.queryByText(new RegExp(`export const app = "${id}"`)),
  reason: screen.queryAllByText(new RegExp(`reason of ${id}`)).length,
});
const APP_ONLY = { stage: true, requirement: true, advice: true, source: true, reason: 0 };
const NOTHING = { stage: false, requirement: false, advice: false, source: false, reason: 0 };

describe("a request that produces no app keeps the earlier app on screen", () => {
  it.each([
    ["a refusal", {}],
    ["an audit block on a fully-supported run", { status: "fully-supported" }],
    ["a stopped partial run", { status: "partially-supported" }],
  ])("%s: status area, reason, label, then the earlier app, with nothing mixed", async (_name, over) => {
    answers({ body: app("A") }, { body: noApp("B", over) });
    const user = await open();
    await generate(user);
    await generate(user);
    expect(label().textContent).toBe(KEPT("A", NO_APP));
    expect(shows("A")).toEqual(APP_ONLY);
    expect(shows("B"), "only its reason, and only once").toEqual({ ...NOTHING, reason: 1 });

    const reason = screen.getByRole("alert");
    expect(within(reason).getByRole("heading")).toHaveTextContent("Why your most recent request, req_B, produced no app");
    expect(reason).toHaveTextContent("reason of B");
    expect(region("Describe the application")).toContainElement(reason);
    expect(follows(label(), reason)).toBe(true);
    expect(region("Describe the application").nextElementSibling).toBe(label());
    expect(screen.queryByRole("region", { name: "Why nothing was generated" })).toBeNull();
  });

  it("announces the refusal once: the alert speaks and the status line says nothing", async () => {
    answers({ body: app("A") }, { body: noApp("B") });
    const user = await open();
    await generate(user);
    await generate(user);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    for (const status of screen.getAllByRole("status")) expect(status).toBeEmptyDOMElement();
  });

  it("names the status when the run reports no reason of its own", async () => {
    answers({ body: app("A") }, { body: noApp("B", { errors: undefined }) });
    const user = await open();
    await generate(user);
    await generate(user);
    expect(screen.getByRole("alert")).toHaveTextContent("invalid-output");
  });

  it("gives the failed stage as the reason when only the export stage failed", async () => {
    // `runGeneration` returns no `errors` here: the document was accepted and the exporter was not
    // able to write it, so the status still reads `fully-supported`, which is no reason at all.
    const stages = [{ n: 1, name: "canonical validation", executed: true, passed: true, detail: "accepted" }, { n: 7, name: "React source generation", executed: true, passed: false, detail: "unsupported-ref" }];
    answers({ body: app("A") }, { body: noApp("B", { status: "fully-supported", errors: undefined, stages }) });
    const user = await open();
    await generate(user);
    await generate(user);
    expect(screen.getByRole("alert")).toHaveTextContent("React source generation — unsupported-ref");
    expect(screen.getByRole("alert")).not.toHaveTextContent(/fully-supported|canonical validation/);
  });

  it("copies the earlier app's source while the newer reason is on screen", async () => {
    answers({ body: app("A") }, { body: noApp("B") });
    const user = await open();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    await generate(user);
    await generate(user);
    await user.click(screen.getByRole("button", { name: "Copy design.tsx" }));
    expect(write).toHaveBeenCalledExactlyOnceWith('export const app = "A";\n');
    expect(shows("B").reason).toBe(1);
  });

  it("a partial app is kept too, and is still said to be partial", async () => {
    const removed = [{ nodeId: "n", reason: "not exportable" }];
    answers({ body: app("A", { status: "partially-supported", removed }) }, { body: noApp("B") });
    const user = await open();
    await generate(user);
    await generate(user);
    expect(label().textContent).toBe(KEPT("A", NO_APP).replace("It is kept", "That earlier result was partial. It is kept"));
    expect(shows("A").source).toBe(true);
  });

  it("a partial app replaces an earlier one", async () => {
    answers({ body: app("A") }, { body: app("B", { status: "partially-supported", removed: [{ nodeId: "n", reason: "r" }] }) });
    const user = await open();
    await generate(user);
    await generate(user);
    expect(label()).toHaveTextContent(/Showing request req_B/);
    expect(shows("A")).toEqual(NOTHING);
  });

  it("with no earlier app a refusal looks as it did, and a second one replaces the first", async () => {
    answers({ body: noApp("B") }, { body: noApp("C") });
    const user = await open();
    await generate(user);
    expect(label().textContent).toBe(`Your most recent request, req_B, ${NO_APP}.`);
    expect(region("Why nothing was generated")).toHaveTextContent("reason of B");
    await generate(user);
    expect(label().textContent).toBe(`Your most recent request, req_C, ${NO_APP}.`);
    expect(shows("B")).toEqual(NOTHING);
    expect(shows("C").reason).toBe(1);
  });

  it("app A, refused B, refused C, failed D, app E", async () => {
    answers({ body: app("A") }, { body: noApp("B") }, { body: noApp("C") }, FAILED, { body: app("E") });
    const user = await open();
    await generate(user);
    await generate(user);
    await generate(user);
    expect(label().textContent).toBe(KEPT("A", NO_APP));
    expect([shows("A"), shows("B"), shows("C")]).toEqual([APP_ONLY, NOTHING, { ...NOTHING, reason: 1 }]);
    expect(screen.getByRole("alert")).toHaveTextContent(/req_C/);

    await generate(user);
    expect(label().textContent).toBe(KEPT("A", "failed"));
    expect([shows("A"), shows("C")]).toEqual([APP_ONLY, NOTHING]);
    expect(screen.getByRole("alert")).toHaveTextContent(/the generator fell over/);

    await generate(user);
    expect(label().textContent).toBe("Showing request req_E — the result of your most recent request.");
    expect([shows("A"), shows("E")]).toEqual([NOTHING, APP_ONLY]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears the old reason while a new request runs, and keeps the app when that one is cancelled", async () => {
    answers({ body: app("A") }, { body: noApp("B") }, "hang");
    const user = await open();
    await generate(user);
    await generate(user);
    expect(shows("B").reason).toBe(1);
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(label()).toHaveTextContent(/still running/));
    expect(shows("B"), "the old reason is not the running request's").toEqual(NOTHING);
    await user.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(label().textContent).toBe(KEPT("A", "was cancelled")));
    expect([shows("A"), shows("B")]).toEqual([APP_ONLY, NOTHING]);
  });

  it("keeps the app and drops the reason when the next request times out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      answers({ body: app("A") }, { body: noApp("B") }, "hang");
      const user = await open();
      await generate(user);
      await generate(user);
      expect(shows("B").reason).toBe(1);
      await user.click(screen.getByRole("button", { name: "Generate" }));
      await vi.advanceTimersByTimeAsync(120_001);
      await waitFor(() => expect(label().textContent).toBe(KEPT("A", "timed out")));
      expect([shows("A"), shows("B")]).toEqual([APP_ONLY, NOTHING]);
    } finally {
      vi.useRealTimers();
    }
  });
});
