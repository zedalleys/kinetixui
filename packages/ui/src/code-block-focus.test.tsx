import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CodeBlock } from "./components/code-block";

/**
 * The CodeBlock header's file buttons carried `outline-none` and no replacement, so they were
 * keyboard tab stops that painted nothing when focused. Measured on the shipped
 * `/docs/components/code-block` route in Chromium 158: 0 of 4,278 pixels of the focused button
 * changed, max channel delta 0.
 *
 * jsdom computes no box-shadow, so these pin the declaration and the keyboard contract; the paint is
 * measured in a browser (see the `m5.58-focus-fixes` evidence bundle).
 */
const files = [
  { name: "app/page.tsx", code: "export default function Page() {}" },
  { name: "tailwind.config.ts", code: "export default { content: [] };" },
];

describe("CodeBlock file tabs", () => {
  it("declares a focus ring on every file button, open or not", () => {
    render(<CodeBlock files={files} />);
    for (const f of files) {
      const b = screen.getByRole("button", { name: f.name });
      expect(b.className).toMatch(/focus-visible:ring-2/);
      expect(b.className).toMatch(/focus-visible:ring-inset/);
      expect(b.className).toMatch(/focus-visible:ring-ring/);
    }
  });

  it("has an outline for forced colours, and none painted while unfocused", () => {
    // A forced palette drops the ring and paints a transparent outline, so a bare `outline-none` outlined
    // every button all the time. The paint itself is a browser question; this pins the declaration.
    render(<CodeBlock files={files} />);
    for (const f of files) {
      const classes = screen.getByRole("button", { name: f.name }).className.split(/\s+/);
      expect(classes).not.toContain("outline-none");
      expect(classes).toContain("forced-colors:focus-visible:[outline:2px_solid_Highlight]");
    }
  });

  it("marks the open file with a border, so the ring is not the thing that says which file is open", () => {
    render(<CodeBlock files={files} />);
    const open = screen.getByRole("button", { name: "app/page.tsx" });
    const closed = screen.getByRole("button", { name: "tailwind.config.ts" });
    expect(open.className).toMatch(/border-action/);
    expect(closed.className).toMatch(/border-transparent/);
    // Both carry the same ring declaration, so focus never doubles as the open-file marker.
    expect(open.className).toMatch(/focus-visible:ring-ring/);
    expect(closed.className).toMatch(/focus-visible:ring-ring/);
  });

  it("Tab reaches each file button and Enter switches the file", async () => {
    const user = userEvent.setup();
    render(<CodeBlock files={files} />);
    const open = screen.getByRole("button", { name: "app/page.tsx" });
    const closed = screen.getByRole("button", { name: "tailwind.config.ts" });

    await user.tab();
    expect(open).toHaveFocus();
    await user.tab();
    expect(closed).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(screen.getByText(/content: \[\]/)).toBeInTheDocument();
    expect(closed.className).toMatch(/border-action/);
    expect(open.className).toMatch(/border-transparent/);
    // Activation must not cost the keyboard its place.
    expect(closed).toHaveFocus();
  });

  it("Space activates it too", async () => {
    const user = userEvent.setup();
    render(<CodeBlock files={files} />);
    await user.tab();
    await user.tab();
    await user.keyboard(" ");
    expect(screen.getByText(/content: \[\]/)).toBeInTheDocument();
  });
});
