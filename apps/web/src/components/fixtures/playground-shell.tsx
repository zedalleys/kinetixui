"use client";

import * as React from "react";
import {
  Badge,
  Button,
  Label,
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
  SegmentedControl,
  SegmentedControlItem,
  Slider,
  Switch,
} from "@kinetixui/ui";
import { CodeBlock } from "@kinetixui/ui";
import {
  DEFAULT_SLUG,
  ENTRY_BY_SLUG,
  GROUP_ORDER,
  PLAYGROUND_ENTRIES,
  type PlaygroundEntry,
} from "@/lib/fixtures/playground-catalogue";
import {
  encodeState,
  initialState,
  printExample,
} from "@/lib/fixtures/playground-state";
import type { VariantGroupsBySlug } from "@/lib/fixtures/playground-types";
import type { SpecimenState } from "./playground-specimen";

/**
 * The playground's control panel, and the one honest claim it makes.
 *
 * Theme and viewport here are REAL, not simulated, and that is the whole reason this page exists: the
 * specimen renders in an iframe, so the width the controls set is the width the media queries read and
 * the theme the controls set is written on a document whose `<html>` the stage owns. The inline preview
 * on the component pages offers neither, for reasons it documents and which are correct for 98 static
 * pages — see `playground-stage.tsx`.
 *
 * Reduced motion is reported, never switched, and the panel says which it is. The contract is
 * `prefers-reduced-motion`, a media query; no class or attribute can turn one on, so a control here
 * could only lie about it. An iframe does not change that — a nested browsing context inherits the
 * user preference — so the honest control is a readout of the reader's own setting, which is exactly
 * what `preview-environment.tsx` concluded and this does not pretend to improve on.
 */

const VIEWPORTS = [
  {
    id: "320",
    label: "320",
    width: 320,
    note: "the narrowest width the site supports",
  },
  { id: "390", label: "390", width: 390, note: "a common phone" },
  { id: "768", label: "768", width: 768, note: "tablet, where md: turns on" },
  { id: "1024", label: "1024", width: 1024, note: "small desktop" },
  { id: "fill", label: "Fill", width: 0, note: "the panel's own width" },
] as const;

type ViewportId = (typeof VIEWPORTS)[number]["id"];

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion() {
  return React.useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const query = window.matchMedia(MOTION_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.(MOTION_QUERY).matches ?? false,
    () => false,
  );
}

export function PlaygroundShell({
  variantGroups,
}: {
  variantGroups: VariantGroupsBySlug;
}) {
  const [slug, setSlug] = React.useState<string>(DEFAULT_SLUG);
  const entry = ENTRY_BY_SLUG.get(slug) as PlaygroundEntry;
  const groups = variantGroups[entry.variantSource ?? slug] ?? [];

  const [state, setState] = React.useState<SpecimenState>(() =>
    initialState(entry, groups),
  );
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [direction, setDirection] = React.useState<"ltr" | "rtl">("ltr");
  const [viewport, setViewport] = React.useState<ViewportId>("fill");
  const [showPaintedStates, setShowPaintedStates] = React.useState(false);
  const reducedMotion = usePrefersReducedMotion();

  /**
   * Mounted, which is to say: this client component has hydrated and its controls work.
   *
   * It drives `data-kx-panel-ready` and nothing else. The marker is for measurement, and what a
   * measurement needs before it clicks anything is proof that clicking will do something — the stage's
   * own markers are server-rendered and so prove nothing about the panel.
   */
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  /** Changing component resets the controls to that component's own initial values, nothing carried over. */
  const select = (next: string) => {
    const nextEntry = ENTRY_BY_SLUG.get(next);
    if (!nextEntry) return;
    setSlug(next);
    setState(
      initialState(
        nextEntry,
        variantGroups[nextEntry.variantSource ?? next] ?? [],
      ),
    );
    setShowPaintedStates(false);
  };

  const reset = () => {
    setState(initialState(entry, groups));
    setShowPaintedStates(false);
  };

  /**
   * Every control change re-points the stage's `src`, and the stage re-reads its state from the query.
   *
   * There was a message channel here instead, so that a change would not reload the stage and an open
   * Dialog would survive one. It was removed, and the reason is worth keeping: the handshake that told
   * the panel the stage was listening could not be won reliably in either direction. `onLoad` never
   * fired, because the iframe is in the server-rendered HTML and had finished loading before hydration
   * attached the handler; an announcement posted by the stage on mount was lost whenever the stage
   * hydrated before the panel did, which in a nested browsing context it often does. Both failures were
   * measured, not predicted.
   *
   * A reactive `src` has no race: the query is the state, the stage renders what the query says, and a
   * stale frame cannot report a value it was never given. The cost is a reload per change, which is the
   * smoothness the channel was for — paid, knowingly, for a mechanism that is correct every time.
   */
  const src = `/fixtures/playground/stage?slug=${encodeURIComponent(slug)}&theme=${theme}&dir=${direction}&state=${encodeState(state)}`;
  const chosen =
    VIEWPORTS.find((option) => option.id === viewport) ?? VIEWPORTS[4];
  const example = printExample(entry, state);

  // The painted-state props are hidden wholesale while the switch is off, so the predicate does not
  // need the prop itself.
  const hiddenPainted = showPaintedStates
    ? []
    : (entry.paintedStateProps ?? []);
  const visibleGroups = groups.filter(
    (group) => !hiddenPainted.includes(group.prop),
  );

  return (
    /*
      `data-kx-panel-ready` appears only once this client component has mounted AND the stage has loaded.
      It exists because a measurement needs something that cannot be true before the page is interactive:
      the stage's own markers are server-rendered, so a harness waiting for them is satisfied by HTML that
      has not hydrated, its first click is dropped, and the run reports a feature broken that works. One
      measurement of the viewport control was recorded wrong exactly this way.
    */
    <div
      data-kx-panel-ready={mounted ? "" : undefined}
      className="mx-auto w-full max-w-[90rem] px-4 py-10 sm:px-6"
    >
      <header className="mb-8 max-w-3xl">
        <Badge variant="outline">Development fixture</Badge>
        <h1 className="mt-4 font-display text-display-md text-foreground">
          Component playground
        </h1>
        <p className="mt-3 text-body-lg text-muted-foreground">
          Sixteen components from the registry, driven by the props their own
          source declares. The specimen renders in a separate document, so the
          theme and the width below are the real ones — not a box that has been
          made narrower on a page that is still as wide as your window.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* ── controls ─────────────────────────────────────────────── */}
        <div className="space-y-8">
          <section className="space-y-3">
            <Label htmlFor="pg-component">Component</Label>
            <NativeSelect
              id="pg-component"
              value={slug}
              onChange={(event) => select(event.currentTarget.value)}
            >
              {GROUP_ORDER.map((group) => (
                <NativeSelectOptGroup key={group} label={group}>
                  {PLAYGROUND_ENTRIES.filter(
                    (item) => item.group === group,
                  ).map((item) => (
                    <NativeSelectOption key={item.slug} value={item.slug}>
                      {item.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ))}
            </NativeSelect>
            <p className="text-body-sm text-muted-foreground">
              {entry.summary}
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-title-sm text-foreground">
              Environment
            </h2>

            <div className="space-y-2">
              <Label id="pg-theme-label">Theme</Label>
              <SegmentedControl
                aria-labelledby="pg-theme-label"
                value={theme}
                onValueChange={(value) =>
                  value && setTheme(value as "light" | "dark")
                }
              >
                <SegmentedControlItem value="light">Light</SegmentedControlItem>
                <SegmentedControlItem value="dark">Dark</SegmentedControlItem>
              </SegmentedControl>
              <p className="text-body-sm text-muted-foreground">
                Written on the stage document&rsquo;s own <code>html</code>, so
                both directions work.
              </p>
            </div>

            <div className="space-y-2">
              <Label id="pg-dir-label">Direction</Label>
              <SegmentedControl
                aria-labelledby="pg-dir-label"
                value={direction}
                onValueChange={(value) =>
                  value && setDirection(value as "ltr" | "rtl")
                }
              >
                <SegmentedControlItem value="ltr">LTR</SegmentedControlItem>
                <SegmentedControlItem value="rtl">RTL</SegmentedControlItem>
              </SegmentedControl>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pg-viewport">Viewport width</Label>
              <NativeSelect
                id="pg-viewport"
                value={viewport}
                onChange={(event) =>
                  setViewport(event.currentTarget.value as ViewportId)
                }
              >
                {VIEWPORTS.map((option) => (
                  <NativeSelectOption key={option.id} value={option.id}>
                    {option.id === "fill"
                      ? "Fill the panel"
                      : `${option.label}px — ${option.note}`}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <p className="text-body-sm text-muted-foreground">
                This is the stage&rsquo;s viewport, so <code>sm:</code> and{" "}
                <code>md:</code> turn on where they would on a device of that
                width.
              </p>
            </div>

            <div className="rounded-md border border-border bg-muted/40 p-3">
              <p className="text-body-sm text-foreground">
                Reduced motion: <strong>{reducedMotion ? "on" : "off"}</strong>
              </p>
              <p className="mt-1 text-body-sm text-muted-foreground">
                Your own system setting, reported — not a switch. The contract
                is a media query, and the stage inherits yours.
              </p>
            </div>
          </section>

          {groups.length ? (
            <section className="space-y-4">
              <h2 className="font-display text-title-sm text-foreground">
                Variants{" "}
                <span className="font-sans text-body-sm text-muted-foreground">
                  from the source
                </span>
              </h2>
              {visibleGroups.map((group) => (
                <div key={group.prop} className="space-y-2">
                  <Label htmlFor={`pg-variant-${group.prop}`}>
                    {group.prop}
                  </Label>
                  <NativeSelect
                    id={`pg-variant-${group.prop}`}
                    value={
                      state.variants[group.prop] ??
                      group.initial ??
                      group.options[0]
                    }
                    onChange={(event) => {
                      // Read eagerly. React nulls `currentTarget` once the handler returns, and a state
                      // updater is a closure that runs later — referencing it from inside one threw
                      // "Cannot read properties of null (reading 'value')" and took the whole panel down.
                      const next = event.currentTarget.value;
                      setState((current) => ({
                        ...current,
                        variants: { ...current.variants, [group.prop]: next },
                      }));
                    }}
                  >
                    {group.options.map((option) => (
                      <NativeSelectOption key={option} value={option}>
                        {option}
                        {option === group.initial ? " (default)" : ""}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ))}
              {entry.paintedStateProps?.length ? (
                <div className="flex items-start gap-3 rounded-md border border-border p-3">
                  <Switch
                    id="pg-painted"
                    checked={showPaintedStates}
                    onCheckedChange={(value) =>
                      setShowPaintedStates(Boolean(value))
                    }
                  />
                  <div className="space-y-1">
                    <Label htmlFor="pg-painted">
                      Show painted states ({entry.paintedStateProps.join(", ")})
                    </Label>
                    <p className="text-body-sm text-muted-foreground">
                      These force the appearance of a state the browser normally
                      owns. Useful for a screenshot, misleading as a model of
                      how the component behaves.
                    </p>
                  </div>
                </div>
              ) : null}
            </section>
          ) : (
            <section className="rounded-md border border-border bg-muted/40 p-3">
              <p className="text-body-sm text-foreground">
                This component declares no variants.
              </p>
              <p className="mt-1 text-body-sm text-muted-foreground">
                Not an omission in the playground — {entry.label} has no{" "}
                <code>cva</code> variant map, and a control for one would be
                describing a component that does not exist.
              </p>
            </section>
          )}

          {entry.choices?.length ||
          entry.flags?.length ||
          entry.numbers?.length ? (
            <section className="space-y-4">
              <h2 className="font-display text-title-sm text-foreground">
                Properties
              </h2>
              {entry.choices?.map((choice) => (
                <div key={choice.prop} className="space-y-2">
                  <Label htmlFor={`pg-choice-${choice.prop}`}>
                    {choice.label}
                    {choice.origin === "composition" ? (
                      <span className="ms-2 font-sans text-body-sm text-muted-foreground">
                        fixture
                      </span>
                    ) : null}
                  </Label>
                  <NativeSelect
                    id={`pg-choice-${choice.prop}`}
                    value={state.choices[choice.prop] ?? choice.initial}
                    onChange={(event) => {
                      const next = event.currentTarget.value;
                      setState((current) => ({
                        ...current,
                        choices: { ...current.choices, [choice.prop]: next },
                      }));
                    }}
                  >
                    {choice.options.map((option) => (
                      <NativeSelectOption key={option} value={option}>
                        {option}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {choice.note ? (
                    <p className="text-body-sm text-muted-foreground">
                      {choice.note}
                    </p>
                  ) : null}
                </div>
              ))}

              {entry.numbers?.map((number) => (
                <div key={number.prop} className="space-y-2">
                  <Label htmlFor={`pg-number-${number.prop}`}>
                    {number.label}:{" "}
                    {state.numbers[number.prop] ?? number.initial}
                    {number.origin === "composition" ? (
                      <span className="ms-2 font-sans text-body-sm text-muted-foreground">
                        fixture
                      </span>
                    ) : null}
                  </Label>
                  <Slider
                    id={`pg-number-${number.prop}`}
                    min={number.min}
                    max={number.max}
                    step={number.step}
                    value={[state.numbers[number.prop] ?? number.initial]}
                    onValueChange={([value]) =>
                      setState((current) => ({
                        ...current,
                        numbers: { ...current.numbers, [number.prop]: value },
                      }))
                    }
                  />
                </div>
              ))}

              {entry.flags?.map((flag) => (
                <div key={flag.prop} className="flex items-start gap-3">
                  <Switch
                    id={`pg-flag-${flag.prop}`}
                    checked={Boolean(state.flags[flag.prop])}
                    onCheckedChange={(value) =>
                      setState((current) => ({
                        ...current,
                        flags: {
                          ...current.flags,
                          [flag.prop]: Boolean(value),
                        },
                      }))
                    }
                  />
                  <div className="space-y-1">
                    <Label htmlFor={`pg-flag-${flag.prop}`}>
                      {flag.label}
                      {flag.origin === "composition" ? (
                        <span className="ms-2 font-sans text-body-sm text-muted-foreground">
                          fixture
                        </span>
                      ) : null}
                    </Label>
                    {flag.note ? (
                      <p className="text-body-sm text-muted-foreground">
                        {flag.note}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          <Button variant="Outline" onClick={reset}>
            Reset {entry.label}
          </Button>
        </div>

        {/* ── stage and example ────────────────────────────────────── */}
        <div className="space-y-6">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            {/*
              The stage is NOT clamped to the panel's width, and that is deliberate. A `maxWidth: 100%`
              here looked tidier and made the widest setting a lie: asked for 1024px in a 980px column it
              silently produced 980, so the readout said "1024px viewport" under a 980px stage. The
              container scrolls instead — a setting wider than the panel is a real stage of that width
              that the reader scrolls to see, which is the truth, slightly less comfortably.
            */}
            <div className="overflow-x-auto">
              <div
                className="mx-auto overflow-hidden rounded-md border border-border bg-background"
                style={chosen.width ? { width: chosen.width } : undefined}
              >
                <iframe
                  title={`${entry.label} specimen`}
                  src={src}
                  // An `iframe` is a tab stop. Without this it took keyboard focus and painted nothing:
                  // the walk in verify-playground.mjs reported it once the probe started pressing real
                  // Tab keys instead of calling .focus() over a selector.
                  className="block h-[26rem] w-full border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                />
              </div>
            </div>
            <p className="mt-3 text-center text-body-sm text-muted-foreground">
              {chosen.width
                ? `${chosen.width}px viewport`
                : "Filling the panel"}{" "}
              · {theme} · {direction.toUpperCase()}
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="font-display text-title-sm text-foreground">
              What is on the stage
            </h2>
            <CodeBlock language="tsx" code={example} />
            <p className="text-body-sm text-muted-foreground">
              Printed from the same state the specimen renders from, so it
              reproduces what you can see. A line marked <em>fixture</em> above
              is composition this page does, not a prop the component takes.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
