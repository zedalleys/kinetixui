"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "../lib/utils";

const THEMES = { light: "", dark: ".dark" } as const;

export type ChartConfig = {
  [k in string]: {
    label?: React.ReactNode;
    icon?: React.ComponentType;
  } & ({ color?: string; theme?: never } | { color?: never; theme: Record<keyof typeof THEMES, string> });
};

type ChartContextProps = {
  config: ChartConfig;
  /**
   * Publishes the currently inspected point for assistive technology. Supplied
   * by `ChartContainer`, which owns the live region and decides whether to
   * speak — see the note on its `announce` below. Optional so that any other
   * consumer of this context keeps working unchanged.
   */
  announce?: (text: string) => void;
};
const ChartContext = React.createContext<ChartContextProps | null>(null);

/**
 * The keys Recharts' own keyboard middleware acts on — ArrowLeft / ArrowRight
 * move the active point and Enter toggles it (`keyboardEventsMiddleware.js`).
 * Pressing one of these is what marks an inspection as keyboard-driven.
 */
const ARROW_OR_ENTER = new Set(["ArrowLeft", "ArrowRight", "Enter"]);
// The coalescing window for live-region publishing. 150 ms is below the ~200 ms
// floor of deliberate repeated keypresses, so ordinary stepping is untouched,
// while key-repeat (25-50 ms) collapses to its leading and final points.
const ANNOUNCE_COALESCE_MS = 150;

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used within a <ChartContainer />");
  return context;
}

const ChartContainer = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div"> & {
    config: ChartConfig;
    children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
    /**
     * Text alternative for the chart (WCAG 1.1.1). A chart conveys its data by
     * colour + position, which a screen reader can't relay — pass a one-line
     * summary of what it shows and the trend. Falls back to "Chart".
     * Cartesian charts should also get `accessibilityLayer` on the Recharts
     * primitive for keyboard data-point navigation.
     */
    label?: string;
    /**
     * Render a placeholder in place of the chart. `"loading"` shows a shimmer,
     * `"empty"` / `"error"` show a message (override with `stateMessage`).
     */
    state?: "loading" | "empty" | "error";
    stateMessage?: string;
    /**
     * Visually-hidden `<table>` rendered after the chart so a screen reader can
     * read the underlying numbers. Pair with a concise `label`.
     */
    srTable?: { columns: React.ReactNode[]; rows: React.ReactNode[][] };
  }
>(({
  id,
  className,
  children,
  config,
  label,
  state,
  stateMessage,
  srTable,
  role,
  "aria-label": ariaLabel,
  ...props
}, ref) => {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;
  const name = ariaLabel ?? label ?? "Chart";
  // While a placeholder is showing there is no chart to be an image OF, and
  // `label` describes data ("…desktop rising, mobile flat") that is not on
  // screen. Carrying role="img" + that name there states something untrue and
  // buries the live `status` / `alert` region inside an image, whose children
  // the spec makes presentational. Let the state region do the talking.
  const placeholder = Boolean(state);

  // Keyboard point inspection WORKS and is invisible to assistive technology:
  // Recharts' accessibilityLayer moves the active point on ArrowLeft/Right and
  // the tooltip repaints, but the focused <svg role="application"> keeps the
  // same accessible name, carries no aria-activedescendant, and the page has no
  // live region — measured in Chromium 158 (CH-03 §14: three ArrowRights walked
  // Mon 12 → Tue 0 → Wed "No data" → Thu -4 with nothing announced at any step).
  // So the container owns one polite live region and `ChartTooltipContent`
  // publishes into it.
  //
  // It speaks only after a keyboard interaction. A live region that also fired
  // on pointer movement would queue an utterance for every point crossed on the
  // way to the one wanted, which is why the modality is tracked rather than
  // assumed.
  // The modality is gated at RENDER, not at publish. Gating the publish looked
  // equivalent and was not: the tooltip only republishes when the spoken text
  // CHANGES, so a pointer pass that blanked the region left a later keyboard
  // press on the same point unable to say anything. Measured, then fixed here.
  //
  // `setKeyboardDriven(false)` on an already-false state is a React bail-out, so
  // tracking the pointer costs no re-render on the common path.
  //
  // Publishing is COALESCED on a leading-plus-trailing window. A live region is
  // read aloud, and `aria-live="polite"` queues rather than interrupts, so a user
  // holding ArrowRight across a long axis would hear a backlog of points they had
  // already left. Measured on a 40-point axis: a 20-press burst at 25 ms published
  // all 21 points, one utterance each.
  //
  // Leading edge, not a plain debounce: the FIRST press after a pause still speaks
  // immediately, because a deliberate single press must not feel delayed, and the
  // trailing publish guarantees the point the user actually stopped on always
  // arrives. Only superseded intermediate points are dropped. A traversal slower
  // than the window is unaffected and still announces every point.
  const [announcement, setAnnouncement] = React.useState("");
  const [keyboardDriven, setKeyboardDriven] = React.useState(false);
  const lastPublishedAt = React.useRef(0);
  const trailing = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const announce = React.useCallback((text: string) => {
    if (trailing.current !== undefined) clearTimeout(trailing.current);
    const now = Date.now();
    if (now - lastPublishedAt.current >= ANNOUNCE_COALESCE_MS) {
      lastPublishedAt.current = now;
      setAnnouncement(text);
      return;
    }
    trailing.current = setTimeout(() => {
      trailing.current = undefined;
      lastPublishedAt.current = Date.now();
      setAnnouncement(text);
    }, ANNOUNCE_COALESCE_MS);
  }, []);
  // A pending trailing publish must not outlive the chart: the mount/unmount leak
  // arm counts one live region per cycle and a stray timer would set state after
  // teardown.
  React.useEffect(
    () => () => {
      if (trailing.current !== undefined) clearTimeout(trailing.current);
    },
    [],
  );

  const chartContextValue = React.useMemo(() => ({ config, announce }), [config, announce]);

  const innerRef = React.useRef<HTMLDivElement | null>(null);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [ref],
  );

  // The container carries the text alternative (role="img" + aria-label).
  // Recharts additionally (a) tags individual sector / dot <path>s with
  // role="img" and no <title> — redundant noise that fails axe's svg-img-alt —
  // and (b) leaves its accessibilityLayer <svg role="application"> unnamed.
  // Fix both on the rendered output; re-run on Recharts re-layout.
  React.useEffect(() => {
    const el = innerRef.current;
    if (!el || placeholder) return;
    const scrub = () => {
      el.querySelector(".recharts-surface")?.setAttribute("aria-label", name);
      el.querySelectorAll('[role="img"]:not([data-chart])').forEach((n) => n.removeAttribute("role"));
    };
    scrub();
    const mo = new MutationObserver(scrub);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [name, placeholder]);

  return (
    <ChartContext.Provider value={chartContextValue}>
      <div
        data-chart={chartId}
        ref={setRef}
        role={role ?? (placeholder ? undefined : "img")}
        aria-label={placeholder && !ariaLabel ? undefined : name}
        // Axis tick text is targeted by `.recharts-cartesian-axis-tick-value`, NOT by
        // `.recharts-cartesian-axis-tick text`. Recharts 3.10.1 puts the tick LINES under
        // `.recharts-cartesian-axis-tick` and the tick LABELS under a sibling
        // `.recharts-cartesian-axis-tick-label`, so the older descendant selector matches
        // nothing and the tick colour was never applied: measured computed `fill` was Recharts'
        // own `#666`, which is the same grey in light and dark. A plain stylesheet rule using the
        // old selector was injected into a rendered chart and did not take effect either, which
        // is what separates a wrong selector from an unbuilt utility class.
        //
        // `unicode-bidi: plaintext` on the same element is the RTL fix. Under `dir="rtl"` a
        // signed tick painted its sign on the wrong side — `-45` rendered as `45-`, measured by
        // the x position of each character rather than read off the string. `plaintext` resolves
        // each label's direction from its own first strong character, so a number is laid out
        // left-to-right while an Arabic label stays right-to-left. Measured: the sign is restored
        // and mixed Arabic/Latin labels are unchanged, each Latin run keeping its internal order.
        // Quantitative scales are NOT mirrored by this and must not be.
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-surface:focus-visible]:[outline:2px_solid_hsl(var(--ring))] [&_.recharts-surface:focus-visible]:rounded-sm [&_.recharts-cartesian-axis-tick-value]:fill-muted-foreground [&_.recharts-cartesian-axis-tick-value]:[unicode-bidi:plaintext] [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-none [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-sector]:outline-none [&_.recharts-surface]:outline-none",
          className,
        )}
        {...props}
        onKeyDown={(event) => {
          if (ARROW_OR_ENTER.has(event.key)) setKeyboardDriven(true);
          props.onKeyDown?.(event);
        }}
        onPointerMove={(event) => {
          setKeyboardDriven(false);
          props.onPointerMove?.(event);
        }}
        onPointerDown={(event) => {
          setKeyboardDriven(false);
          props.onPointerDown?.(event);
        }}
      >
        <ChartStyle id={chartId} config={config} />
        {state ? (
          <ChartState state={state} message={stateMessage} />
        ) : (
          <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
        )}
        {srTable && !state ? <ChartSrTable {...srTable} /> : null}
      </div>
      {placeholder ? null : (
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {keyboardDriven ? announcement : ""}
        </div>
      )}
    </ChartContext.Provider>
  );
});
ChartContainer.displayName = "Chart";

const STATE_COPY = {
  loading: "Loading chart…",
  empty: "No data to show",
  error: "Couldn't load this chart",
} as const;

function ChartState({
  state,
  message,
}: {
  state: "loading" | "empty" | "error";
  message?: string;
}) {
  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center text-xs",
        state === "error" ? "border-destructive/40 text-destructive" : "border-border text-muted-foreground",
      )}
    >
      {state === "loading" ? (
        <div aria-hidden className="flex w-full max-w-[220px] items-end justify-between gap-1.5">
          {[40, 72, 56, 88, 48, 64, 80].map((h, i) => (
            <span
              key={i}
              className="w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none"
              style={{ height: `${h}px`, animationDelay: `${i * 90}ms` }}
            />
          ))}
        </div>
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.5}>
          {state === "empty" ? (
            <path d="M3 3v18h18M7 15l4-4 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M12 9v4m0 4h.01M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.42 0Z" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
      )}
      <span>{message ?? STATE_COPY[state]}</span>
    </div>
  );
}

function ChartSrTable({
  columns,
  rows,
}: {
  columns: React.ReactNode[];
  rows: React.ReactNode[][];
}) {
  return (
    <table className="sr-only">
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={i} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// This is the one spot that writes an inline <style>. `id`, the config keys and
// the colour strings are author-supplied, but harden the interpolation anyway:
// strip everything but `[\w-]` from identifiers, and drop any colour value that
// carries characters able to close the declaration or the rule.
const cssIdent = (s: string) => String(s).replace(/[^\w-]/g, "");
// keep parens (hsl(), var(), color-mix()…); reject only what can end the
// declaration, close the rule, open an at-rule, a comment, or the <style>.
const cssValue = (s: string) => (/[<>{}[\];@]|\/\*|\*\//.test(s) ? "" : s.trim());

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = Object.entries(config).filter(([, c]) => c.theme || c.color);
  if (!colorConfig.length) return null;

  const chartSelector = cssIdent(id);

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: Object.entries(THEMES)
          .map(
            ([theme, prefix]) => `
${prefix} [data-chart=${chartSelector}] {
${colorConfig
  .map(([key, itemConfig]) => {
    const raw = itemConfig.theme?.[theme as keyof typeof itemConfig.theme] || itemConfig.color;
    const color = raw ? cssValue(raw) : "";
    return color ? `  --color-${cssIdent(key)}: ${color};` : null;
  })
  .join("\n")}
}
`,
          )
          .join("\n"),
      }}
    />
  );
};

// Which `config` entry does one legend / tooltip payload row describe?
//
// `nameKey` names a FIELD ON THE DATUM, not a config key: a Pie, Donut, Radial
// or Funnel gives every payload row the SAME `dataKey` (the value key), so
// resolving on `dataKey` alone collapses every series onto one config entry and
// the legend labels every slice identically. Resolution order:
//   1. `payload[nameKey]` — the datum's own series name (`nameKey="browser"`)
//   2. `item.value`, when `config` actually has an entry under it — this is how
//      a Pie legend resolves with no `nameKey` passed. Gated on presence in
//      `config` so it can never change a cartesian chart, whose legend `value`
//      IS its `dataKey`.
//   3. `dataKey`, then `"value"` — the cartesian case, unchanged.
function configKeyFor(
  item: { dataKey?: unknown; value?: unknown; payload?: unknown },
  config: ChartConfig,
  nameKey?: string,
): string {
  const datum = item.payload as Record<string, unknown> | undefined;
  if (nameKey) {
    const fromDatum = datum?.[nameKey];
    if (typeof fromDatum === "string" && fromDatum) return fromDatum;
    if (config[nameKey]) return nameKey;
  }
  if (typeof item.value === "string" && config[item.value]) return item.value;
  return `${item.dataKey ?? "value"}`;
}

/**
 * Recharts' `Tooltip`, with `filterNull` defaulted to **false**.
 *
 * Recharts drops any payload row whose value is null or undefined
 * (`Tooltip.js`: `payload.filter(e => e.value != null && …)`), and the surviving
 * length becomes `hasPayload`, which is what decides its wrapper's visibility
 * (`TooltipBoundingBox.js`). Two measured consequences, both of which make a
 * MISSING observation unreadable:
 *
 *   - one series: an active category whose only observation is missing has an
 *     empty payload, so the wrapper is HIDDEN and hovering the gap shows
 *     nothing at all. A reader cannot tell a gap in the data from a gap in the
 *     chart, or from having missed the hover target.
 *   - several series: the row simply VANISHES from a tooltip that is otherwise
 *     visible and trusted — "Wed · Air temp 20" with no sign that soil moisture
 *     was ever a series. This is the more dangerous of the two.
 *
 * `filterNull: false` keeps those rows so `ChartTooltipContent` can SAY that a
 * value is missing. It is Recharts' own documented prop, so the wrapper's
 * visibility still follows `active` and no tooltip can go stale.
 *
 * It also switches off Recharts' `hide !== true` filter, which rode on the same
 * flag — so `ChartTooltipContent` applies that part itself, honouring
 * `includeHidden`. It does NOT cost deduplication: `getUniqPayload` is a no-op
 * unless `payloadUniqBy` is passed, and Recharts does not default it. A
 * consumer who passes `payloadUniqBy` and needs it can pass `filterNull` back
 * as `true`.
 */
function ChartTooltip({
  filterNull = false,
  ...props
}: React.ComponentProps<typeof RechartsPrimitive.Tooltip>) {
  return <RechartsPrimitive.Tooltip filterNull={filterNull} {...props} />;
}
ChartTooltip.displayName = "ChartTooltip";

const ChartTooltipContent = React.forwardRef<
  HTMLDivElement,
  // Recharts v3 moved active/payload/label/coordinate to context-only props
  // (`PropertiesReadFromContext`, omitted from `TooltipProps`) — the custom
  // `content` render prop receives them back via `TooltipContentProps`.
  // Partial because `<ChartTooltip content={<ChartTooltipContent />} />`
  // constructs the element with no props — Recharts clones it with the real
  // values at render time.
  Partial<RechartsPrimitive.TooltipContentProps> &
    Omit<React.ComponentProps<"div">, "content"> & {
      hideLabel?: boolean;
      hideIndicator?: boolean;
      indicator?: "line" | "dot" | "dashed";
      nameKey?: string;
      labelKey?: string;
    }
>(
  (
    { active, payload, className, indicator = "dot", hideLabel = false, hideIndicator = false, label, labelFormatter, formatter, nameKey, labelKey, includeHidden = false },
    ref,
  ) => {
    const { config, announce } = useChart();

    // `ChartTooltip` turns Recharts' `filterNull` off so that a missing
    // observation can be STATED rather than dropped — see the comment there.
    // That flag also carried Recharts' hidden-series filter, so apply that part
    // here: a series the chart is not drawing must not appear in a tooltip.
    const rows = (payload ?? []).filter((item) => includeHidden || item.hide !== true);
    const labelValue =
      labelKey && rows.length
        ? (((rows[0]?.payload as Record<string, unknown> | undefined)?.[labelKey] as React.ReactNode) ?? label)
        : label;
    // The spoken form of the point currently under inspection. It is derived
    // from the same `rows` the tooltip paints — including the "No data" wording
    // for a missing observation — so the two can never disagree; a screen
    // reader hearing a value the tooltip does not show would be worse than
    // silence. Publishing happens in an effect, and both run before the
    // `active` check so that going inactive CLEARS the region rather than
    // leaving the last point to be read as current.
    const announcement = React.useMemo(() => {
      const visible = (payload ?? []).filter((item) => includeHidden || item.hide !== true);
      if (!active || !visible.length) return "";
      const spoken = visible.map((item) => {
        const key = configKeyFor(
          { dataKey: item.name || item.dataKey, value: item.name, payload: item.payload },
          config,
          nameKey,
        );
        const itemName = config[key]?.label ?? item.name ?? key;
        const itemValue = item.value == null ? "No data" : item.value.toLocaleString();
        return `${String(itemName)}: ${itemValue}`;
      });
      const head = labelValue == null || labelValue === "" ? "" : String(labelValue);
      return head ? `${head}. ${spoken.join(". ")}` : spoken.join(". ");
    }, [active, payload, includeHidden, labelValue, config, nameKey]);

    React.useEffect(() => {
      announce?.(announcement);
    }, [announce, announcement]);

    if (!active) return null;

    const hasLabel = !hideLabel && labelValue != null && labelValue !== "";
    const heading = hasLabel ? (labelFormatter ? labelFormatter(labelValue, rows) : labelValue) : null;

    // An ACTIVE category whose observations are ALL missing arrives here with an
    // empty `rows`, and Recharts hides its own wrapper for it
    // (TooltipBoundingBox.js: `active && hasPayload ? "visible" : "hidden"`), so
    // nothing this component renders can be seen. Returning null keeps that
    // honest rather than painting content into a hidden box. Stating "no data"
    // for such a category needs the wrapper's visibility, which is a separate
    // change with its own stale-tooltip risk — see the CH-01 report.
    if (!rows.length) return null;

    return (
      <div
        ref={ref}
        className={cn(
          "grid min-w-[8rem] items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl",
          className,
        )}
      >
        {hasLabel && <div className="font-medium">{heading}</div>}
        <div className="grid gap-1.5">
          {rows.map((item, i) => {
            const key = configKeyFor(
              { dataKey: item.name || item.dataKey, value: item.name, payload: item.payload },
              config,
              nameKey,
            );
            const itemConfig = config[key];
            const indicatorColor = (item.payload as Record<string, string>)?.fill || item.color;
            return (
              <div key={key + i} className="flex w-full items-center gap-2">
                {!hideIndicator && (
                  <div
                    className={cn("shrink-0 rounded-[2px]", {
                      "size-2.5": indicator === "dot",
                      "w-1": indicator === "line",
                      "w-0 border-[1.5px] border-dashed bg-transparent": indicator === "dashed",
                    })}
                    // The mark carries the series identity, so forced-colors
                    // must not repaint it: it would collapse every indicator
                    // to one colour while the SVG marks keep theirs. Same
                    // reason as packages/iot/src/react/device-color-control.tsx.
                    style={{ backgroundColor: indicatorColor, borderColor: indicatorColor, forcedColorAdjust: "none" }}
                  />
                )}
                <div className="flex flex-1 justify-between leading-none">
                  <span className="text-muted-foreground">{itemConfig?.label || item.name}</span>
                  {item.value == null ? (
                    // A missing observation is STATED — never blank, never 0.
                    // `formatter` is deliberately not called here: a consumer's
                    // formatter is written for a value and need not survive null.
                    <span className="text-muted-foreground">No data</span>
                  ) : (
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {formatter ? formatter(item.value, item.name!, item, i, rows) : item.value.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  },
);
ChartTooltipContent.displayName = "ChartTooltipContent";

const ChartLegend = RechartsPrimitive.Legend;

const ChartLegendContent = React.forwardRef<
  HTMLDivElement,
  // Recharts v3 dropped `payload` from the exported `LegendProps` (also
  // context-only now, like Tooltip's) — type it from `LegendPayload` directly.
  React.ComponentProps<"div"> & {
    payload?: ReadonlyArray<RechartsPrimitive.LegendPayload>;
    verticalAlign?: RechartsPrimitive.LegendProps["verticalAlign"];
    hideIcon?: boolean;
    nameKey?: string;
  }
>(({ className, payload, verticalAlign = "bottom", hideIcon = false, nameKey }, ref) => {
  const { config } = useChart();
  if (!payload?.length) return null;

  return (
    <div
      ref={ref}
      className={cn("flex items-center justify-center gap-4", verticalAlign === "top" ? "pb-3" : "pt-3", className)}
    >
      {payload.map((item, i) => {
        const key = configKeyFor(item, config, nameKey);
        const itemConfig = config[key];
        return (
          <div key={`${item.value ?? key}-${i}`} className="flex items-center gap-1.5">
            {!hideIcon && (
              <div
                className="size-2 shrink-0 rounded-[2px] forced-color-adjust-none"
                style={{ backgroundColor: item.color }}
              />
            )}
            {itemConfig?.label || item.value}
          </div>
        );
      })}
    </div>
  );
});
ChartLegendContent.displayName = "ChartLegendContent";

export { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, ChartStyle };
