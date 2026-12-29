"use client";

import * as React from "react";
import Link from "next/link";

/**
 * `next/link`, fetching the destination when the reader heads for it instead of when it is on screen.
 *
 * Next prefetches every visible link once the page hydrates, and running the destination's scripts is part of
 * that. From the homepage it meant the gallery, the charts and the docs previews were parsed during startup, and
 * from the mobile menu all of its links at once. Hover, keyboard focus and the start of a touch all come before
 * the click, so the destination is still on its way by then.
 */
export const IntentLink = React.forwardRef<HTMLAnchorElement, Omit<React.ComponentProps<typeof Link>, "prefetch">>(
  function IntentLink({ onPointerEnter, onFocus, onTouchStart, ...props }, ref) {
    const [heading, setHeading] = React.useState(false);
    return (
      <Link
        {...props}
        ref={ref}
        // `null` is Next's own default for the App Router; `false` is never.
        prefetch={heading ? null : false}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          setHeading(true);
        }}
        onFocus={(e) => {
          onFocus?.(e);
          setHeading(true);
        }}
        onTouchStart={(e) => {
          onTouchStart?.(e);
          setHeading(true);
        }}
      />
    );
  },
);
