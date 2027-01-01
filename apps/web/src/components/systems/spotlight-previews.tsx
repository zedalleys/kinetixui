"use client";

import type * as React from "react";
import {
  NativeSelect,
  NativeSelectOption,
  SegmentedControl,
  SegmentedControlItem,
  Slider,
} from "@kinetixui/ui";
import { PreferencesPanel } from "@/examples/flagship-preferences";

const PREVIEW: Record<string, () => React.ReactNode> = {
  "flagship-preferences": () => <PreferencesPanel />,
  "segmented-control": () => (
    <SegmentedControl defaultValue="grid" aria-label="View" className="w-full max-w-xs">
      <SegmentedControlItem value="list">List</SegmentedControlItem>
      <SegmentedControlItem value="grid">Grid</SegmentedControlItem>
      <SegmentedControlItem value="board">Board</SegmentedControlItem>
    </SegmentedControl>
  ),
  slider: () => <Slider aria-label="Volume" defaultValue={[64]} max={100} step={1} className="w-full max-w-xs" />,
  "native-select": () => (
    <NativeSelect aria-label="Region" className="max-w-xs" defaultValue="eu">
      <NativeSelectOption value="eu">Europe</NativeSelectOption>
      <NativeSelectOption value="us">United States</NativeSelectOption>
      <NativeSelectOption value="apac">Asia Pacific</NativeSelectOption>
    </NativeSelect>
  ),
};

/** The live components in the spotlight's tiles, loaded by `SpotlightPreview` as a tile nears the screen. */
export default function SpotlightPreviews({ slug }: { slug: string }) {
  return PREVIEW[slug]?.() ?? null;
}
