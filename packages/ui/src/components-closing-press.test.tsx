import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, Sheet, SheetContent, SheetDescription, SheetTitle } from "./index";

/**
 * What the wrapper must not take from a consumer. The behaviour itself — presses landing during an exit — is a
 * hit-testing claim and is measured in Chromium by `scripts/react-closing-press.mjs`, not here.
 */
const SURFACES = {
  Sheet: (open: boolean, props: React.ComponentPropsWithRef<typeof SheetContent>) => (
    <Sheet open={open}>
      <SheetContent {...props}>
        <SheetTitle>Title</SheetTitle>
        <SheetDescription>Description</SheetDescription>
      </SheetContent>
    </Sheet>
  ),
  Drawer: (open: boolean, props: React.ComponentPropsWithRef<typeof SheetContent>) => (
    <Drawer open={open}>
      <DrawerContent {...props}>
        <DrawerTitle>Title</DrawerTitle>
        <DrawerDescription>Description</DrawerDescription>
      </DrawerContent>
    </Drawer>
  ),
};

describe.each(Object.entries(SURFACES))("%s content keeps the consumer's contract", (_name, surface) => {
  it("runs a callback ref's own cleanup once, and never calls it with null", async () => {
    const cleanup = vi.fn();
    const ref = vi.fn(() => cleanup);
    const { rerender } = render(surface(true, { ref }));
    expect(ref).toHaveBeenCalledWith(screen.getByRole("dialog"));
    rerender(surface(false, { ref }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cleanup).toHaveBeenCalledTimes(ref.mock.calls.length);
    expect(ref).not.toHaveBeenCalledWith(null);
  });

  it("sets and clears an object ref", async () => {
    const ref = React.createRef<HTMLDivElement>();
    const { rerender } = render(surface(true, { ref }));
    expect(ref.current).toBe(screen.getByRole("dialog"));
    rerender(surface(false, { ref }));
    await waitFor(() => expect(ref.current).toBeNull());
  });

  it("still calls the consumer's outside-press and close-focus handlers", async () => {
    const onPointerDownOutside = vi.fn((event: Event) => event.preventDefault());
    const onCloseAutoFocus = vi.fn();
    const props = { onPointerDownOutside, onCloseAutoFocus };
    const { rerender } = render(surface(true, props));
    // Radix attaches its outside-press listener on the next task.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    fireEvent.pointerDown(document.body, { button: 0 });
    fireEvent.click(document.body);
    await waitFor(() => expect(onPointerDownOutside).toHaveBeenCalledTimes(1));
    rerender(surface(false, props));
    await waitFor(() => expect(onCloseAutoFocus).toHaveBeenCalledTimes(1));
  });

  it("calls the consumer's handlers before it decides, on a press made during the exit", async () => {
    // jsdom runs no animation and its computed styles are snapshots, so the exit is held open by reporting one:
    // Radix then waits for an `animationend`, which arrives only when this test sends it.
    const computed = window.getComputedStyle.bind(window);
    const styles = vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = computed(el, pseudo);
      Object.defineProperty(style, "animationName", {
        configurable: true,
        get: () => (el.matches("[role=dialog][data-state=closed]") ? "exit" : "none"),
      });
      return style;
    });
    const cancelledAtCall: Record<string, boolean> = {};
    const props = {
      onPointerDownOutside: (event: Event) => void (cancelledAtCall.press = event.defaultPrevented),
      onCloseAutoFocus: (event: Event) => void (cancelledAtCall.focus = event.defaultPrevented),
    };
    const other = document.createElement("button");
    document.body.append(other);
    const { rerender } = render(surface(true, props));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    rerender(surface(false, props));
    const leaving = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(leaving.dataset.state).toBe("closed");

    fireEvent.pointerDown(other, { button: 0 });
    other.focus();
    fireEvent.click(other);
    await waitFor(() => expect(cancelledAtCall.press).toBe(false));
    fireEvent(leaving, Object.assign(new Event("animationend", { bubbles: true }), { animationName: "exit" }));
    await waitFor(() => expect(cancelledAtCall.focus).toBe(false));
    expect(document.activeElement).toBe(other);
    other.remove();
    styles.mockRestore();
  });
});
