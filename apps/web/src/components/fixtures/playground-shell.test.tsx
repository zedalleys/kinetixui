import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PlaygroundShell } from "./playground-shell";

/**
 * The regression this file exists for.
 *
 * Changing a variant took the whole panel down with "Cannot read properties of null (reading 'value')".
 * The handler read `event.currentTarget.value` from inside the `setState` updater, and React nulls
 * `currentTarget` once the handler has returned — the updater is a closure that runs afterwards. It
 * typechecked, it rendered, and it only failed when a control was actually used, which is why it
 * survived until a browser run drove the controls. One `fireEvent.change` reproduces it.
 */

const GROUPS = {
  button: [
    { prop: "variant", options: ["Primary", "Secondary", "Destructive"], initial: "Primary" },
    { prop: "size", options: ["sm", "md", "lg", "icon"], initial: "md" },
    { prop: "state", options: ["Default", "Hover"], initial: "Default" },
    { prop: "corners", options: ["sharp", "default", "pill"], initial: "default" },
  ],
};

afterEach(cleanup);

describe("playground panel", () => {
  it("changes a variant without throwing, and says so in the example", () => {
    render(<PlaygroundShell variantGroups={GROUPS} />);
    expect(screen.getByText(/<Button/)).toHaveTextContent('variant="Primary"');
    fireEvent.change(screen.getByLabelText("variant"), { target: { value: "Destructive" } });
    expect(screen.getByText(/<Button/)).toHaveTextContent('variant="Destructive"');
  });

  it("prints a boolean prop by name only when it is on", () => {
    render(<PlaygroundShell variantGroups={GROUPS} />);
    expect(screen.getByText(/<Button/)).not.toHaveTextContent("disabled");
    fireEvent.click(screen.getByLabelText("Disabled"));
    expect(screen.getByText(/<Button/)).toHaveTextContent("disabled");
    expect(screen.getByText(/<Button/)).not.toHaveTextContent("disabled={true}");
  });

  it("hides the painted-state control behind a switch, because it paints a state the browser owns", () => {
    render(<PlaygroundShell variantGroups={GROUPS} />);
    expect(screen.queryByLabelText("state")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Show painted states/));
    expect(screen.getByLabelText("state")).toBeTruthy();
  });

  it("resets to the component's own defaults rather than to an empty object", () => {
    render(<PlaygroundShell variantGroups={GROUPS} />);
    fireEvent.change(screen.getByLabelText("size"), { target: { value: "lg" } });
    expect(screen.getByText(/<Button/)).toHaveTextContent('size="lg"');
    fireEvent.click(screen.getByRole("button", { name: /^Reset / }));
    expect(screen.getByText(/<Button/)).toHaveTextContent('size="md"');
  });

  it("switching component clears the previous component's controls", () => {
    render(<PlaygroundShell variantGroups={{ ...GROUPS, badge: [{ prop: "variant", options: ["default", "subtle"], initial: "default" }] }} />);
    fireEvent.change(screen.getByLabelText("size"), { target: { value: "lg" } });
    fireEvent.change(screen.getByLabelText("Component"), { target: { value: "badge" } });
    const example = screen.getByText(/<Badge/);
    expect(example).toHaveTextContent('variant="default"');
    expect(example).not.toHaveTextContent("size");
  });

  it("says a component has no variants rather than showing an empty variant panel", () => {
    render(<PlaygroundShell variantGroups={{ ...GROUPS, switch: [] }} />);
    fireEvent.change(screen.getByLabelText("Component"), { target: { value: "switch" } });
    expect(screen.getByText(/declares no variants/)).toBeTruthy();
  });
});
