/**
 * The reveal control of PasswordInput.
 *
 * Two properties are covered here, and the first is the regression this file exists for: a DISABLED
 * field's reveal button must be disabled too. `{...props}` reaches the <input>, so for as long as the
 * button carried no `disabled` of its own, the password of a disabled field could still be revealed
 * from the keyboard. `disabled` is used rather than `aria-disabled` so the button also leaves the tab
 * order, which is what a control that cannot act should do.
 *
 * `readOnly` is deliberately NOT treated the same way: a read-only field is still readable, so
 * revealing it stays legitimate. Conflating the two would be a behaviour change, not a fix.
 *
 * What this file does NOT establish: the rendered target size (24px, 40px on a coarse pointer). jsdom
 * has no layout engine, so a pass here would be no evidence — those figures are measured in a browser.
 * Nor does it establish screen-reader acceptance; the naming and state arms assert the DOM semantics
 * an assistive technology would read, which is not the same as reading them with one.
 */
import { describe, it, expect } from "vitest";
import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PasswordInput } from "./components/password-input";

const reveal = () => screen.getByRole("button");
const field = () => screen.getByLabelText("Password") as HTMLInputElement;
const Field = (p: Record<string, unknown> = {}) => (
  <label>
    Password
    <PasswordInput defaultValue="correct horse" {...p} />
  </label>
);

describe("PasswordInput reveal control", () => {
  it("a disabled field cannot be revealed by pointer", async () => {
    const u = userEvent.setup();
    render(<Field disabled />);
    expect(reveal()).toBeDisabled();
    await u.click(reveal());
    expect(field().type).toBe("password");
  });

  it("a disabled field cannot be revealed by keyboard either", async () => {
    const u = userEvent.setup();
    render(<Field disabled />);
    reveal().focus();
    // Assert after EACH activation. Asserting only at the end would let two toggles cancel out, and
    // the arm would then pass on the very defect it exists to catch — measured: it did.
    await u.keyboard("{Enter}");
    expect(field().type).toBe("password");
    await u.keyboard(" ");
    expect(field().type).toBe("password");
  });

  it("a disabled reveal button is not a tab stop", async () => {
    const u = userEvent.setup();
    render(
      <>
        <button type="button">before</button>
        <Field disabled />
        <button type="button">after</button>
      </>,
    );
    screen.getByText("before").focus();
    await u.tab();
    // The disabled input and the disabled reveal button are both skipped.
    expect(screen.getByText("after")).toHaveFocus();
  });

  it("an enabled field is still operable, and the type round-trips", async () => {
    const u = userEvent.setup();
    render(<Field />);
    expect(reveal()).toBeEnabled();
    expect(field().type).toBe("password");
    await u.click(reveal());
    expect(field().type).toBe("text");
    await u.click(reveal());
    expect(field().type).toBe("password");
  });

  it("an enabled reveal button is reachable and operable from the keyboard", async () => {
    const u = userEvent.setup();
    render(<Field />);
    field().focus();
    await u.tab();
    expect(reveal()).toHaveFocus();
    await u.keyboard("{Enter}");
    expect(field().type).toBe("text");
    await u.keyboard(" ");
    expect(field().type).toBe("password");
  });

  it("the accessible name says what the control will do, and flips", async () => {
    const u = userEvent.setup();
    render(<Field />);
    expect(reveal()).toHaveAccessibleName("Show password");
    await u.click(reveal());
    expect(reveal()).toHaveAccessibleName("Hide password");
  });

  it("the pressed state is exposed and tracks visibility", async () => {
    const u = userEvent.setup();
    render(<Field />);
    expect(reveal()).toHaveAttribute("aria-pressed", "false");
    await u.click(reveal());
    expect(reveal()).toHaveAttribute("aria-pressed", "true");
    await u.click(reveal());
    expect(reveal()).toHaveAttribute("aria-pressed", "false");
  });

  it("disabled semantics reach the field as well as the control", () => {
    render(<Field disabled />);
    expect(field()).toBeDisabled();
    expect(reveal()).toBeDisabled();
  });

  it("a read-only field is still revealable, which is the documented contract", async () => {
    const u = userEvent.setup();
    render(<Field readOnly />);
    expect(field()).toHaveAttribute("readonly");
    expect(reveal()).toBeEnabled();
    await u.click(reveal());
    expect(field().type).toBe("text");
    expect(field().value).toBe("correct horse");
  });

  it("the value survives reveal and conceal", async () => {
    const u = userEvent.setup();
    render(<Field defaultValue="" />);
    await u.type(field(), "s3cret-value");
    await u.click(reveal());
    expect(field().value).toBe("s3cret-value");
    await u.click(reveal());
    expect(field().value).toBe("s3cret-value");
  });

  it("the selection survives reveal", async () => {
    const u = userEvent.setup();
    render(<Field />);
    field().focus();
    field().setSelectionRange(2, 7);
    await u.click(reveal());
    expect([field().selectionStart, field().selectionEnd]).toEqual([2, 7]);
  });

  it("activation keeps focus on the control", async () => {
    const u = userEvent.setup();
    render(<Field />);
    field().focus();
    await u.tab();
    await u.keyboard("{Enter}");
    expect(reveal()).toHaveFocus();
  });

  it("forwards its ref to the input, not to the wrapper", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(
      <label>
        Password
        <PasswordInput ref={ref} defaultValue="x" />
      </label>,
    );
    expect(ref.current).toBe(field());
  });
});
