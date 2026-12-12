"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

/**
 * PasswordInput — an InputGroup recipe: a password field with a show / hide
 * toggle. Forwards its ref to the underlying <input>.
 */
const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">
>(({ className, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false);
  return (
    <InputGroup className={className}>
      <InputGroupInput ref={ref} type={visible ? "text" : "password"} {...props} />
      <InputGroupAddon align="end">
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          // A disabled field's reveal button must be disabled too. `{...props}` reaches the <input>
          // only, so without this the password of a disabled field could still be revealed from the
          // keyboard. `disabled` (rather than aria-disabled) is deliberate: it also takes the button
          // out of the tab order, which is correct for a control that cannot act. `readOnly` is NOT
          // included — a read-only field is still readable, so revealing it stays legitimate.
          disabled={props.disabled}
          onClick={() => setVisible((v) => !v)}
          // The drawn icon stays 16px (the add-on fixes `[&_svg]:size-4`); the BUTTON is what grows, so the
          // target gets bigger and nothing on screen moves. 24px is WCAG 2.2 SC 2.5.8's minimum, and it is
          // needed rather than merely comfortable here: the Spacing exception is unavailable, because the
          // field's own `<input>` is another target and its box sits 8px from this button's centre, inside
          // the 12px radius the exception measures. 40px on a coarse pointer is the comfortable-touch floor
          // the rest of the system enforces. Both fit inside the shell's 48px height, so neither changes the
          // field's geometry, and the input keeps its own centre either way.
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-[2px] outline-none transition-colors",
            "[@media(pointer:coarse)]:size-10",
            "hover:text-foreground focus-visible:text-foreground",
          )}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </InputGroupAddon>
    </InputGroup>
  );
});
PasswordInput.displayName = "PasswordInput";

export { PasswordInput };
