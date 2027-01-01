import * as React from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Toggle } from "./components/toggle";

/**
 * toggle-selected-focus.test.tsx — a SELECTED Toggle must still show focus.
 *
 * The defect this guards: the selected state draws its own ring (`data-[state=on]:ring-1`, which the
 * pill variant zeroes with `data-[state=on]:ring-0`), and a plain `focus-visible:ring-*` ties with that
 * on specificity, so the state won on source order. A selected pill on /components measured
 * BYTE-IDENTICAL in PNG before and after real keyboard focus, with `:focus-visible` true; removing only
 * `data-[state=on]:ring-0` in the live DOM brought a 2px ring back, which is what attributed it.
 *
 * No kx-verify marker on purpose. jsdom computes no Tailwind and paints nothing, so nothing here proves
 * a visible ring; these are assertions about the class contract the painted ring depends on, and about
 * the one step that actually broke it — `cn()`'s tailwind-merge pass, which resolves ring utilities
 * against each other and had already dropped the base `ring-1` from every pill. The rendered proof is a
 * browser measurement at 1440px in light and dark, LTR and RTL, with and without reduced motion.
 *
 * Each rule below is a function over a class string and is also run against the PRE-FIX string, so a
 * rule that could never fail is caught here rather than trusted.
 */

/** The class string a Toggle really ends up with, after variants and tailwind-merge. */
function rendered(props: React.ComponentProps<typeof Toggle>): string {
  const { container } = render(<Toggle {...props} />);
  const el = container.querySelector("button");
  if (!el) throw new Error("no button rendered");
  return el.className;
}

/** Focus width must be marked important, or a state ring of equal specificity wins on order. */
const focusWidthWins = (cls: string) => /(?:^|\s)focus-visible:!ring-2(?:\s|$)/.test(cls);

/** Focus must be drawn OUTSIDE a selected toggle: `--tw-ring-inset` is one variable for the whole shadow. */
const focusIsNotInset = (cls: string) => cls.includes("data-[state=on]:focus-visible:[--tw-ring-inset:_]");

/** The ring needs a colour and a gap, so it reads against both the fill and the surface. */
const focusHasColourAndOffset = (cls: string) =>
  cls.includes("focus-visible:ring-ring") &&
  cls.includes("focus-visible:ring-offset-2") &&
  cls.includes("focus-visible:ring-offset-background");

/** The class string this component shipped with, which produced the defect. */
const PRE_FIX =
  "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring " +
  "data-[state=on]:ring-1 data-[state=on]:ring-inset data-[state=on]:ring-ring " +
  "data-[state=on]:ring-0 focus-visible:ring-2";

describe("a selected Toggle keeps a focus indicator", () => {
  for (const variant of ["default", "pill", "outline"] as const) {
    for (const pressed of [true, false]) {
      it(`${variant}, ${pressed ? "selected" : "unselected"}: focus outranks the state ring`, () => {
        const cls = rendered({ variant, pressed, "aria-label": "t", children: "t" });
        expect(focusWidthWins(cls)).toBe(true);
        expect(focusIsNotInset(cls)).toBe(true);
        expect(focusHasColourAndOffset(cls)).toBe(true);
      });
    }
  }

  it("tailwind-merge keeps the focus ring even where the pill zeroes the state ring", () => {
    const cls = rendered({ variant: "pill", pressed: true, "aria-label": "t", children: "t" });
    // the merge really does resolve these against each other: the base `data-[state=on]:ring-1`
    // is gone from a pill, which is why the focus ring had to stop being a plain `ring-*`
    expect(cls).toContain("data-[state=on]:ring-0");
    expect(cls).not.toContain("data-[state=on]:ring-1");
    expect(focusWidthWins(cls)).toBe(true);
  });

  it("a consumer can still replace the focus ring", () => {
    const cls = rendered({
      variant: "pill",
      pressed: true,
      className: "focus-visible:!ring-4",
      "aria-label": "t",
      children: "t",
    });
    expect(cls).toContain("focus-visible:!ring-4");
    expect(cls).not.toMatch(/(?:^|\s)focus-visible:!ring-2(?:\s|$)/);
  });

  it("each rule fails on the string that shipped the defect", () => {
    expect(focusWidthWins(PRE_FIX)).toBe(false);
    expect(focusIsNotInset(PRE_FIX)).toBe(false);
    expect(focusHasColourAndOffset(PRE_FIX)).toBe(false);
  });
});
