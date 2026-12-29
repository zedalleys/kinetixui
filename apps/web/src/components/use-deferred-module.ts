"use client";

import * as React from "react";

/**
 * Loads an overlay's code when the reader first heads for its trigger, instead of with every page.
 *
 * `preload` starts the request and is safe to call from every pointer or focus event. If the chunk cannot be
 * fetched, `onError` runs and the next call tries again, so a dropped request costs one press, not the control.
 */
export function useDeferredModule<T>(load: () => Promise<T>, onError?: () => void): [T | null, () => void] {
  const [module, setModule] = React.useState<T | null>(null);
  const pending = React.useRef(false);
  const latest = React.useRef({ load, onError });
  React.useEffect(() => {
    latest.current = { load, onError };
  });
  const preload = React.useCallback(() => {
    if (pending.current) return;
    pending.current = true;
    latest.current.load().then(
      (m) => setModule(() => m),
      () => {
        pending.current = false;
        latest.current.onError?.();
      },
    );
  }, []);
  return [module, preload];
}

/**
 * Stands in for a trigger that is already on the page.
 *
 * The overlay's own trigger is what Radix returns focus to on close. The visible button has to exist before the
 * overlay's code does, so the overlay gets this instead: it renders nothing and hands Radix
 * the real button.
 */
export const ExistingTrigger = React.forwardRef<
  HTMLButtonElement,
  { button: React.RefObject<HTMLButtonElement | null>; "aria-controls"?: string }
>(function ExistingTrigger({ button, "aria-controls": controls }, ref) {
  React.useImperativeHandle(ref, () => button.current as HTMLButtonElement, [button]);
  React.useLayoutEffect(() => {
    const el = button.current;
    if (!el || !controls) return;
    el.setAttribute("aria-controls", controls);
    return () => el.removeAttribute("aria-controls");
  }, [button, controls]);
  return null;
});
