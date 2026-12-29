"use client";

import type * as React from "react";
import { Kbd } from "@kinetixui/ui";

/**
 * The library Kbd, at the site's 12px floor for readable compact text (`check:web-quality`'s type check). Kbd's
 * own size is the library's 11px label step, which is right inside a component preview but below what this
 * site holds its chrome to; `text-label-md` is the next step of the same scale.
 */
export function Key(props: React.ComponentProps<typeof Kbd>) {
  return <Kbd {...props} className="text-label-md" />;
}
