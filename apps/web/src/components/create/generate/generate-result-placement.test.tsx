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
import { render, screen, waitFor } from "@testing-library/react";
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
