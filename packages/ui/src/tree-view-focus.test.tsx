import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { describe, expect, it } from "vitest";
import { TreeItem, TreeView } from "./components/tree-view";

/**
 * A focus ring has to be declared where it can both match and paint.
 *
 * TreeView's ring was `focus-visible:ring-*` on the row `div` *inside* `[role="treeitem"]`, and
 * `:focus-visible` never matches a child of the focused element — so a keyboard user moving through
 * the tree saw nothing. Measured on the shipped `/docs/components/tree-view` route in Chromium 158:
 * 0 of 13,280 pixels of the focused row changed, max channel delta 0, while `:focus-visible` was
 * true.
 *
 * Moving the ring up onto the treeitem is not the fix either: an inset box-shadow paints behind the
 * element's descendants, so on a *selected* row the row's own `bg-accent` covered it and only 24
 * pixels changed, at the corners. An inset shadow does paint above its own element's background, so
 * the ring stays on the row and is driven from the treeitem's focus through `group`.
 *
 * jsdom performs no layout and computes no box-shadow, so these tests pin that arrangement — which
 * is the defect — and not the paint. The paint is measured in a browser (`m5.58-focus-fixes`).
 */
describe("TreeView keyboard focus indicator", () => {
  function Example() {
    const [selected, setSelected] = React.useState<string | undefined>("app");
    return (
      <TreeView aria-label="Files" selected={selected} onSelectedChange={setSelected} defaultExpanded={["src"]}>
        <TreeItem value="src" label="src">
          <TreeItem value="app" label="app.ts" />
        </TreeItem>
      </TreeView>
    );
  }

  const ringClasses = (el: Element) => (typeof el.className === "string" ? el.className : "");

  it("drives the row's ring from the element the Tab key lands on", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.tab();
    const focused = document.activeElement!;
    expect(focused).toBe(screen.getByRole("treeitem", { name: /src/ }));
    // The focused element is the `group`; the row under it declares the ring against that group.
    expect(ringClasses(focused)).toMatch(/(^|\s)group(\s|$)/);
    const row = focused.firstElementChild!;
    expect(ringClasses(row)).toMatch(/group-focus-visible:ring-1/);
    expect(ringClasses(row)).toMatch(/group-focus-visible:ring-inset/);
    expect(ringClasses(row)).toMatch(/group-focus-visible:ring-ring/);
  });

  it("declares no bare `focus-visible:` ring on a descendant, where it could never match", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.tab();
    const unreachable = [...document.activeElement!.querySelectorAll("*")].filter((el) =>
      /(^|[^-])focus-visible:ring/.test(ringClasses(el)),
    );
    expect(unreachable.map((el) => ringClasses(el))).toEqual([]);
  });

  it("keeps the ring on a child row reached with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    const child = screen.getByRole("treeitem", { name: "app.ts" });
    expect(child).toHaveFocus();
    expect(ringClasses(child)).toMatch(/(^|\s)group(\s|$)/);
    expect(ringClasses(child.firstElementChild!)).toMatch(/group-focus-visible:ring-ring/);
  });

  it("has an outline for forced colours, and none painted while unfocused", () => {
    // A forced palette drops the ring and paints a transparent outline, so a bare `outline-none` outlined
    // every row all the time. The paint itself is a browser question; this pins the declaration.
    render(<Example />);
    for (const item of screen.getAllByRole("treeitem")) {
      const classes = item.className.split(/\s+/);
      expect(classes).not.toContain("outline-none");
      expect(classes).toContain("forced-colors:focus-visible:[outline:2px_solid_Highlight]");
    }
  });

  it("keeps focus separate from selection: selection fills the row, focus rings it", async () => {
    const user = userEvent.setup();
    render(<Example />);
    const selectedRow = screen.getByRole("treeitem", { name: "app.ts" });
    expect(selectedRow).toHaveAttribute("aria-selected", "true");
    const row = selectedRow.firstElementChild!;
    // Selection is the fill. The ring is a separate declaration on the same element, so a row that is
    // both selected and focused shows both — and the ring is not what says "selected".
    expect(ringClasses(row)).toMatch(/bg-accent/);
    expect(ringClasses(row)).toMatch(/group-focus-visible:ring-ring/);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(selectedRow).toHaveFocus();
  });
});
