"use client";

import dynamic from "next/dynamic";

/** A preview whose code never arrives leaves its reserved box empty; the note and the platform strip still read. */
export const SpotlightPreview = dynamic(
  () => import("./spotlight-previews").catch(() => ({ default: () => null })),
  { ssr: false },
);
