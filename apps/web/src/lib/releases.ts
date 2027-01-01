/**
 * Curated release history — the source for /docs/changelog and the infographic's timeline.
 * Distilled from packages/{cli,tokens,ui}/CHANGELOG.md (Changesets-generated, commit-level) into
 * readable highlights per version. Newest first.
 *
 * When you cut a release, add an entry at the top of RELEASES. `pnpm check:releases` (CI) fails if
 * the top entry isn't the version the packages published, if a version in the package changelogs has
 * no entry, or if an entry after 0.6.0 leaves `breaking` out. Which packages actually changed is
 * generated (release-packages.json), not written here. The per-package CHANGELOG.md files stay the
 * exhaustive record, linked from the page footer.
 */
import uiPackage from "../../../../packages/ui/package.json";
import packageMeta from "./release-packages.json";

/** Which of the three (version-locked) packages actually changed in a release — generated, see scripts/gen-release-meta.mjs. */
export function packagesChanged(version: string): { cli: boolean; tokens: boolean; ui: boolean } | undefined {
  return (packageMeta.versions as Record<string, { cli: boolean; tokens: boolean; ui: boolean }>)[version];
}

/** What kind of change this is — drives the tag on each line and the page's filters. */
export type ChangeKind = "new" | "improved" | "fixed" | "security" | "accessibility" | "breaking" | "deprecated";

/** Which part of the system it touches. `platforms` = SwiftUI / Compose / Flutter; `release` = publishing plumbing. */
export type ChangeArea = "components" | "tokens" | "cli" | "platforms" | "release";

export type ReleaseChange = {
  /** short bold lead */
  title: string;
  /** optional one- or two-sentence detail */
  body?: string;
  /** omitted on the oldest entries (before 0.6.1), which predate this classification */
  kind?: ChangeKind;
  /** one area, or several when a change is both (e.g. a CLI command that reports platform coverage) */
  area?: ChangeArea | ChangeArea[];
  /** where to read more — a docs route, e.g. "/docs/cli#inspect" */
  href?: string;
};

export type Release = {
  version: string;
  /** ISO date, YYYY-MM-DD (the release tag's date) */
  date: string;
  /** one line — what this release is about */
  summary: string;
  changes: ReleaseChange[];
  /**
   * Explicit breaking changes. `[]` means "none, and I checked". Required from 0.6.1 on; the older
   * entries were not audited for it, so they leave it out rather than claim "none".
   */
  breaking?: string[];
  /** what to do about a breaking or behaviour change */
  migration?: string;
  /** what this release deliberately does NOT do — as visible as the features */
  limitations?: string[];
  /** new components, grouped for scanning; the page adds platform badges from platform-parity.json */
  newComponents?: { group: string; slugs: string[] }[];
  /**
   * A real GitHub Release page for this version. Optional and never inferred: many versions have only a
   * git tag — nothing created Releases between `v0.5.0` and the release-automation change — so the
   * changelog links the tag unless this is set. Add it only once the Release exists, whether that was
   * `scripts/release/github-releases.mjs` during the release or a hand-made one from
   * `pnpm release:notes <version>`. `check:releases` verifies the shape.
   */
  githubReleaseUrl?: string;
};

export const RELEASES: Release[] = [
  {
    version: "0.30.0",
    summary: "Apps that use @kinetixui/ui now load only the components they import. The eight chart colours are easier to tell apart, on every platform, and chart text is readable in light and dark. DataGrid columns resize by keyboard and by button as well as by mouse, and Toggle and PasswordInput show a focus ring. Upgrading needs no code changes, but charts change colour, and DataGrid columns now stop at 1000px unless you set `maxWidth`.",
    breaking: [],
    changes: [
      {
        kind: "improved",
        area: "components",
        title: "Apps load only the components they import",
        body: "`@kinetixui/ui` now ships one file per component instead of one file for the whole library. In a Next.js 15 production build, a page with one Button adds about 11 kB of gzipped JavaScript, where it added about 299 kB before. Imports, exports and types are unchanged, and your Tailwind `content` entry keeps working whether it names `dist/**/*.js` or only `dist/index.js`. In the App Router, add `experimental.optimizePackageImports: [\"@kinetixui/ui\"]` so that each page loads only its own components; without it, server components share one set for the whole app. The exact saving depends on which components an app uses, and an app that uses nearly all of them saves nothing.",
        href: "/docs/installation"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "DataGrid columns resize by keyboard, by button and by mouse",
        body: "Each column edge is now a named separator with a value and limits. F2 on a header moves to it, the arrow keys resize, and clicking or tapping it shows narrower and wider buttons. Dragging an edge with a mouse works again on columns that can be reordered, and the target is 24px wide. A column stops at 1000px unless you set `maxWidth` on it.",
        href: "/docs/components/data-grid"
      },
      {
        kind: "new",
        area: "components",
        title: "Metric can show that a falling number is good",
        body: "`Metric` takes a `tone` of positive, negative or neutral. `trend` still picks the arrow. Without `tone`, nothing changes.",
        href: "/docs/components/metric"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "A selected Toggle shows keyboard focus",
        body: "The selected state used to hide the focus ring in Toggle and ToggleGroup. Focus is now drawn outside the control in every state.",
        href: "/docs/components/toggle"
      },
      {
        kind: "improved",
        area: "tokens",
        title: "Eight chart colours that are easier to tell apart",
        body: "`chart-1` to `chart-8` have new values on every platform, except `chart-1` in light mode. Each series keeps one hue in light and dark, has at least 3:1 contrast with the page and card backgrounds, and no longer matches a status colour. If you drew gains and losses with `chart-2` and `chart-4`, use `success` and `destructive` instead, because those two series are no longer green and red. Names do not change, and your own `--chart-*` values are kept. Charts with many series still need labels or a table, because colour alone cannot separate all eight for every reader.",
        href: "/docs/colors"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "A pie or donut chart is one tab stop",
        body: "Recharts gave each pie a second tab stop that had no name and answered no key. ChartContainer removes it. The arrow keys announce the same slices as before.",
        href: "/docs/components/chart"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "The handles of a chart's Brush say what they select",
        body: "Both handles used to have the same name, often \"Min value: undefined, Max value: undefined\", and a pixel position as the value. They are now \"Range start\" and \"Range end\", with the row each one is on and the range the arrow keys can move it in. An `ariaLabel` on `<Brush>` is kept as the name of both.",
        href: "/docs/components/chart"
      },
      {
        kind: "fixed",
        area: "components",
        title: "Chart axis labels follow the theme on Recharts 3.11",
        body: "Recharts 3.11 writes its own grey on each label, which left dark-mode labels on a card at 2.5:1. They are 7.3:1 again. A `fill` or `stroke` you set on `<XAxis>` or `<YAxis>` now wins on Recharts 3.10 too, where the theme colour used to replace it.",
        href: "/docs/components/chart"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Chart labels and axis titles are readable in light and dark",
        body: "Recharts paints labels, axis titles and polar axis labels in fixed greys, as low as 1.6:1 on a card. They follow the theme now and are at least 5:1. Colours you set are kept.",
        href: "/docs/components/chart"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "The show/hide button in PasswordInput is easier to hit and to see",
        body: "It is a 24px target instead of 16px and shows a focus ring. The icon did not move.",
        href: "/docs/components/password-input"
      },
      {
        kind: "improved",
        area: "platforms",
        title: "Angular accepts tokens 0.30",
        body: "`@kinetixui/angular` 0.26.5 works with `@kinetixui/tokens` 0.24.0 up to, but not including, 0.31.0. The components did not change, and Angular remains Preview.",
        href: "/docs/angular"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Historical note: 0.28.0 changed Progress's internal markup",
        body: "This describes a change that shipped in 0.28.0 and that the 0.28.0 notes left out. Nothing about Progress changes in this release. When 0.28.0 made Progress announce the value it paints, it also changed the bar's internal markup. The indicator element became twice the track's width and is scaled with scaleX rather than translated along the track, and the visible fill is painted by a nested span inside the indicator instead of by the indicator element itself. The public React props did not change, but a consumer whose CSS or DOM selectors target the earlier indicator structure, for example a rule that sets the indicator's own background or a test that asserts the indicator has no children, may need adjusting. Two visible behaviours changed with it. The fill grows from the inline start, which is the right edge in a right-to-left layout, where it previously always filled from the left. Its transition uses the `base` duration with `standard` easing, is suppressed while the amount is unknown, and is instant under reduced motion. The copy-paste registry component changed with the package.",
        href: "/docs/components/progress"
      }
    ],
    limitations: [
      "In charts linked with `syncId`, Recharts does not move the other chart's Brush handles, so they keep describing the range they were left on.",
      "After new data, Recharts draws the handles of a Brush that has `startIndex` or `endIndex` at both ends until one is moved. They are announced with the rows the chart shows.",
      "Text that Recharts paints in a series' colour, such as its own legend, can still be hard to read. `ChartLegendContent` and `ChartTooltipContent` are readable.",
      "`tone` on Metric is available in React only.",
      "`@kinetixui/cli` moves to 0.30.0 with the rest of the core packages and has no change of its own."
    ],
    date: "2027-01-02"
  },
  {
    version: "0.29.1",
    summary: "KinetixUI 0.29.1 is a keyboard and focus release for React. Arrow keys in a SegmentedControl now choose the segment they land on, TreeView rows and CodeBlock file tabs paint the focus ring they were missing, and DataTable paging and the sidebar toggle no longer submit a form around them. No API changes, but one behaviour does: `onValueChange` on SegmentedControl fires on every arrow press. Presses made while a Sheet or Drawer is closing now land instead of being lost. The documented audio player also ships a clip that plays. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together to 0.29.1; tokens and cli carry no change of their own.",
    breaking: [],
    changes: [
      {
        kind: "accessibility",
        area: "components",
        title: "Arrow keys choose a segment, not only focus it",
        body: "SegmentedControl is a radiogroup, where an arrow key is expected to move focus and check what it lands on. It moved focus alone, so a keyboard user had to press Enter as well. Arrow keys, Home and End now select as they move, follow the reading direction, and step over a disabled segment. Tabbing into a strip with nothing chosen still chooses nothing. `onValueChange` therefore fires once per arrow press: a handler that does expensive work on each change, such as refetching, will now run while the reader arrows through the strip. Pointer presses, the single tab stop and the guarantee that one segment stays chosen are unchanged.",
        href: "/docs/components/segmented-control"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "A focused TreeView row paints its focus ring",
        body: "TreeView declared its focus ring on the row inside [role=treeitem] while the treeitem itself carried outline-none. :focus-visible matches only the focused element, never a descendant of it, so the ring could not paint and the browser's own outline was suppressed: a keyboard user moving through a tree saw no indicator at all. Measured on the shipped docs route in Chromium 158, with real Tab presses and the focused row compared against itself unfocused, 0 of 13,280 pixels changed. The ring stays on the row, where it can paint over that row's own background, and is now driven from the treeitem's focus through group / group-focus-visible. Moving the ring up onto the treeitem instead does not work: an inset box-shadow paints behind its element's descendants, so a selected row's own fill covered it and only 24 pixels changed. The repaired row changes 708 pixels in light and dark, selected or not, and 1,056 inside a scrolling container, because ring-inset keeps the indicator inside the row's box. Selection is still the filled row and focus is the ring, so a row that is both shows both. In forced colours, where rings are dropped, the focused row now takes a highlight outline and the others take none; before, every row was outlined all the time. No API change.",
        href: "/docs/components/tree-view"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "A focused CodeBlock file tab paints a focus ring",
        body: "CodeBlock's header file buttons carried outline-none with nothing in its place. They are keyboard tab stops, one per file and one for the single-file header, and focusing one painted nothing: measured on the shipped docs route in Chromium 158, with real Tab presses and the focused button compared against itself unfocused, 0 of 4,278 pixels changed. They now carry the same focus ring Tabs triggers use, inset because the CodeBlock root clips its header, and a ring on all four sides reads differently from the 2px bottom border that marks the open file, so focus stays distinguishable from which file is showing even though both draw from the accent. The repaired button changes 436 pixels when it is the open file and 596 when it is not, in light and dark. The copy button's own indicator is unchanged, and Enter and Space still switch files; those always worked, only the indicator was missing. In forced colours, where rings are dropped, the focused file button now takes a highlight outline and the others take none; before, every file button was outlined all the time. No API change.",
        href: "/docs/components/code-block"
      },
      {
        kind: "fixed",
        area: "components",
        title: "DataTable paging and the sidebar toggle do not submit a form",
        body: "DataTable's pagination controls and SidebarTrigger rendered native buttons with no `type`, which makes them submit buttons. Paging a table of editable rows inside a form submitted the form, and so did opening the sidebar. Both now default to `type=\"button\"`, and a consumer who passes another type still gets it.",
        href: "/docs/components/data-table"
      },
      {
        kind: "fixed",
        area: "components",
        title: "A press made while a Sheet or Drawer is closing lands",
        body: "Both surfaces stay mounted for their exit animation, and the page behind them did not respond properly until it ended. The fading scrim still took the pointer, a press on the trigger reopened the surface and closed it again, and a control that did receive the press lost focus back to the trigger. Measured in Chromium, the scrim swallowed presses for about 120ms on the Sheet and for the whole 500ms exit on the Drawer. The scrim now stops taking the pointer when closing starts, the trigger reopens the surface with focus inside it, and a pressed control keeps its focus. An open surface still shields the page, and a close with no press still returns focus to the trigger. No API change.",
        href: "/docs/components/sheet"
      },
      {
        kind: "fixed",
        area: "components",
        title: "The documented audio player ships the clip it plays",
        body: "The AudioPlayer demo, and the Storybook story generated from it, pointed both players at an MP3 on a third-party host. The website serves itself under `default-src 'self'` with no `media-src`, so the browser did not fetch that clip slowly — it refused the load: both players reported MEDIA error 4, `networkState` 3 and a null duration, and pressing Play did nothing. The documented player could not play. The clip is now an eight-second tone figure synthesised for this repository and served alongside the site, so it reaches no outside host and carries no third-party rights. The component's API, props and markup are unchanged — only the demo's source and its title. A consumer who copied the demo's `src` verbatim should point it at their own audio.",
        href: "/docs/components/audio-player"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Historical note: 0.28.0 changed Progress's internal markup",
        body: "This describes a change that shipped in 0.28.0 and that the 0.28.0 notes left out. Nothing about Progress changes in this release. When 0.28.0 made Progress announce the value it paints, it also changed the bar's internal markup. The indicator element became twice the track's width and is scaled with scaleX rather than translated along the track, and the visible fill is painted by a nested span inside the indicator instead of by the indicator element itself. The public React props did not change, but a consumer whose CSS or DOM selectors target the earlier indicator structure, for example a rule that sets the indicator's own background or a test that asserts the indicator has no children, may need adjusting. Two visible behaviours changed with it. The fill grows from the inline start, which is the right edge in a right-to-left layout, where it previously always filled from the left. Its transition uses the `base` duration with `standard` easing, is suppressed while the amount is unknown, and is instant under reduced motion. The copy-paste registry component changed with the package.",
        href: "/docs/components/progress"
      }
    ],
    limitations: [
      "The focus and keyboard evidence is for React. No native platform and no Angular component changes in this release.",
      "The focus-ring pixel measurements were made in Chromium. No other browser engine was measured.",
      "The closing behaviour was measured in Chromium with a mouse. No other browser engine and no touch input was measured.",
      "Only the React Sheet and Drawer change. Dialog, AlertDialog, Modal and Select still hold the page until their shorter exits end.",
      "@kinetixui/tokens and @kinetixui/cli are published at 0.29.1 by the fixed core cohort and carry no change of their own.",
      "@kinetixui/angular stays on 0.26.4 and remains Preview, and @kinetixui/iot stays on 0.6.0."
    ],
    date: "2027-01-01"
  },
  {
    version: "0.29.0",
    summary: "KinetixUI 0.29.0 is a Carousel accessibility release, and it carries a breaking change for one configuration. Arrow keys now follow the carousel's axis: ArrowLeft/ArrowRight drive a horizontal track and ArrowUp/ArrowDown drive a vertical one. A vertical carousel previously answered the horizontal pair and ignored the vertical pair, which was the exact inverse of @kinetixui/angular. Three further fixes keep the reader inside the slides they can see, keep focus on an endpoint control, and read the carousel in the document's own direction. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together to 0.29.0; @kinetixui/tokens and @kinetixui/cli carry no change of their own in this release. @kinetixui/angular publishes 0.26.4 on its own line, where its @kinetixui/tokens peer range widens to >=0.24.0 <0.30.0 so it accepts these tokens while still supporting every line back to 0.24.0. @kinetixui/angular remains Preview and @kinetixui/iot stays on 0.6.0.",
    breaking: [
      "Carousel arrow keys follow the axis. A vertical carousel driven by ArrowLeft/ArrowRight must move to ArrowUp/ArrowDown. Nothing else changes: onKeyDown is still composed first, so a consumer who handled those keys themselves is unaffected; a modifier chord (Alt/Ctrl/Meta+Arrow) still belongs to the browser on both axes; and a key a nested control has already handled is still not claimed, so a text field inside a slide keeps its caret keys. A vertical carousel's keys do not depend on the document's direction, because the block axis has no direction to resolve."
    ],
    changes: [
      {
        kind: "accessibility",
        area: "components",
        title: "Carousel arrow keys follow the axis",
        body: "ArrowLeft/ArrowRight drive a horizontal track, still resolved against the engine's direction so right-to-left is unchanged, and ArrowUp/ArrowDown drive a vertical one. A vertical carousel answered the horizontal pair and ignored the vertical pair, the inverse of @kinetixui/angular, which has shipped the block pair since it was written. No existing test covered the vertical inline keys: the suite passed both before and after the key change in isolation, so the behaviour this replaces was invisible to the tests that were supposed to protect it. A rendered browser gate now measures it, with its own negative controls."
      },
      {
        kind: "accessibility",
        area: "components",
        title: "A Carousel reader reaches only the slides they can see",
        body: "Slides scrolled out of view stayed reachable to assistive technology and to sequential focus, so a reader could land on content the sighted user had moved past. The slides left behind are now inert. Measured in a real browser across 106 assertions, with four inert slides confirmed per run rather than inferred from attributes."
      },
      {
        kind: "fixed",
        area: "components",
        title: "A Carousel endpoint keeps the reader's focus",
        body: "Pressing a navigation control at the first or last slide dropped focus to the document body, so a keyboard user lost their place at exactly the moment the control refused to move. Focus now stays on the control through every activation, including the refused presses past an endpoint, and neither control submits a surrounding form. The gate's negative control restores the native disabled attribute and fails on six of fifteen assertions, each naming focus falling to BODY."
      },
      {
        kind: "accessibility",
        area: "components",
        title: "A Carousel reads in its own direction",
        body: "The navigation controls and the announced position were mirrored against the document rather than the engine, so in a right-to-left document Next moved backwards. Direction is now resolved from the engine, and the contract holds in both directions and across a runtime flip of dir."
      },
      {
        kind: "improved",
        area: "platforms",
        title: "@kinetixui/angular accepts the 0.29 tokens without raising its floor",
        body: "The @kinetixui/tokens peer range's upper bound moves to <0.30.0 so this package accepts these tokens. The lower bound stays at >=0.24.0. The widening is declared explicitly because, without it, versioning rewrites the range to >=0.29.0 <0.30.0 and raises the published floor by five minors inside a patch release, dropping support that @kinetixui/angular 0.26.3 already claims. The peer-floor audit rejects that rewrite, naming 0.24.0. Nothing installed today changes behaviour, and the wider range admits a newer tokens without narrowing what consumers may install."
      },
      {
        kind: "fixed",
        area: "components",
        title: "A new Next.js 15 app can build with @kinetixui/ui",
        body: "react-resizable-panels 4.16.0 started importing Activity from React. React added it in 19.2, and the copy of React that Next.js 15 builds App Router code with does not export it. @kinetixui/ui accepted any 4.x from 4.14.4, so a fresh install picked up a version that could not build there. The accepted range is now >=4.14.4 <4.16.0. ResizablePanelGroup, ResizablePanel and ResizableHandle keep the same props. Adding Resizable with the CLI now installs a 4.15 release too.",
        href: "/docs/components/resizable"
      }
    ],
    limitations: [
      "@kinetixui/angular remains Preview. Its graduation criteria are tracked separately and this release does not move them.",
      "The @kinetixui/angular peer range and the compatibility evidence behind it are not the same size, and the range is the larger of the two. The range DECLARES `>=0.24.0 <0.30.0` — every tokens line from 0.24.0 through 0.29.x. What was EXECUTED is one point in it: tokens 0.29.0 against Angular 21.2.25, RxJS 7.8.2 and TypeScript 5.9.3, installed and built offline with no `--legacy-peer-deps` and no `--force`, plus twelve behaviour and accessibility arms and eight paired 0.28-against-0.29 comparisons, with each instrument shown able to fail and then restored. The floor of the range was not re-measured in this release; it is carried forward from the lines this package already published as supported. No 0.29.x beyond 0.29.0 exists to measure. The measurement used an experimental tarball that changes only version and peer metadata — every code, style and typing file matches the actual packed 0.26.3 by hash — and that tarball was never published. Treat the range as a supported-and-not-known-to-break claim, not as executed proof across its width.",
      "@kinetixui/tokens and @kinetixui/cli are published at 0.29.0 by the fixed core cohort and carry no change of their own.",
      "The Carousel evidence is rendered browser measurement in Chromium. No other engine was measured, and no native platform receives these changes in this release.",
      "@kinetixui/iot stays on 0.6.0.",
      "A stricter 0.02 endpoint assumption applied to scaled text during the Angular pass fails on the published 0.28 baseline and the experimental 0.29 build identically — it is the normal-text travel assertion applied where the large-text contract governs. It is retained as a diagnostic and is not a 0.29 regression. An optional Home/End diagnostic also fails because this native-radio contract does not implement that extension. Neither was resolved, and no threshold was lowered to pass.",
      "The registry fix reaches the CLI when this website is deployed, not through an npm version. A project that added Resizable earlier keeps the react-resizable-panels version it installed; on Next.js 15, set it to 4.15 by hand."
    ],
    date: "2026-12-31"
  },
  {
    version: "0.28.1",
    summary: "KinetixUI 0.28.1 gives a chart's category axis an opt-in adaptive label policy, and brings the registry copy of the chart that consumers install back into step with its source. The policy is opt-in: `axisLabels` defaults to `\"verbatim\"`, so a chart that does not ask for the new behaviour renders as it did on 0.28.0. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together on the 0.28.1 line.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "A chart's category axis can adapt labels that do not fit",
        body: "ChartContainer takes `axisLabels`, which chooses how a category axis presents labels too long for the room it has. Under `\"adaptive\"` the axis climbs a four-rung ladder: show every label, then show fewer of them, then wrap onto two lines, then truncate with an ellipsis. It measures each label with the browser's own text metrics in the font the ticks are painted in, falling back to an estimate from the grapheme count where those metrics are unavailable, such as a server render. Wrapping is reached only on a horizontal axis whose labels all have a place to break; elsewhere the ladder goes from fewer labels straight to truncation. A numeric axis is never wrapped or truncated, because half a number reads as a different number. The default is `\"verbatim\"`: Recharts' own behaviour, unchanged.",
        href: "/docs/components/chart"
      },
      {
        kind: "fixed",
        area: "release",
        title: "The chart registry payload is back in sync with its source",
        body: "`apps/web/public/r/chart.json` is the file the CLI and the registry hand to consumers, and it had been carrying a 35,375-character chart while the source had grown to 81,854 — so anyone installing the chart received a copy from before the axis work, missing all eight of the commits that built it. The cause was that `pnpm gen:registry` regenerates the mirrored source but not the distributed payload, which only the `shadcn build` step of `pnpm build:registry` writes. The payload is regenerated here and is now byte-equal to its source, and a second regeneration pass changes nothing further, so the committed tree is a fixed point rather than merely in step once."
      }
    ],
    limitations: [
      "The adaptive policy measures the axis line that Recharts renders. A chart that sets `axisLine={false}` has no such element, so the policy does nothing there and that axis behaves exactly as it does under `\"verbatim\"`. On this site's own charts page, this applies to 39 of 43 horizontal axes and 16 of 22 vertical axes. The adaptive policy remains opt-in.",
      "Under `\"adaptive\"` the plan is computed after the first paint, so a chart that opts in shows its verbatim axis briefly — about 70 milliseconds in our own measurements — before the adapted one replaces it.",
      "The plan is recomputed as part of rendering, and its cost grows faster than the number of labels: in a bench of the planning function alone, a wide axis of 120 long labels took tens of milliseconds per call. A chart that opts in with many long labels should be measured in its own page before it is relied on."
    ],
    date: "2026-12-26"
  },
  {
    version: "0.28.0",
    summary: "KinetixUI 0.28.0 gives Tabs a selectable indicator motion, makes the reduced-motion floor cap delays as well as durations, and adds the Kinetic Weave colour ramps to the generated tokens. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together on the 0.28.0 line. @kinetixui/angular publishes 0.26.3 on its own line, widening its tokens peer range to >=0.24.0 <0.29.0 so it supports tokens 0.28.x; it remains Preview. @kinetixui/iot publishes 0.6.0 with the device-ledger surface.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "Tabs takes a selectable indicator motion",
        body: "Tabs can now choose how its selected indicator moves: classic, fluid, or none. The choice is exported as TABS_MOTION with a TabsMotion type, and TabsListProps becomes public. Nothing is removed and the default behaviour is unchanged, so an existing Tabs renders and animates exactly as before.",
        href: "/docs/components/tabs"
      },
      {
        kind: "accessibility",
        area: [
          "components",
          "tokens"
        ],
        title: "Reduced motion caps the delays, not only the durations",
        body: "The shared Tailwind preset carries the only library-wide reduced-motion guarantee, and under prefers-reduced-motion: reduce it capped animation-duration and transition-duration while saying nothing about the delays. That inverted the setting: a reader who asked for less motion still waited out the full delay for content everyone else saw at once. Measured in Chromium, an animation with a 700ms delay fired animationend at 719ms; with the delays zeroed it fires at 13ms. The floor now sets animation-delay and transition-delay to 0ms alongside the duration caps. Normal-motion behaviour is untouched, and no call site needed changing — the audit found every existing delay either already gated behind motion-safe, already zeroed, or on decoration already set to animation: none.",
        href: "/docs/accessibility"
      },
      {
        kind: "new",
        area: "tokens",
        title: "Kinetic Weave colour ramps",
        body: "The generated tokens gain the navy ramp (50 through 950), indigo (50 through 900), cyan (100, 400, 700) and violet (100, 400, 600), plus a blue-75 step: 25 new CSS custom properties and 5 new keys on the token object, emitted across the web, iOS, Android and Flutter outputs. Nothing is renamed and nothing is removed, so every token that existed keeps its name and its value semantics. The addition is why this is a minor rather than a patch.",
        href: "/docs/tokens"
      },
      {
        kind: "fixed",
        area: "platforms",
        title: "Angular supports tokens 0.28.x",
        body: "@kinetixui/angular 0.26.3 widens its @kinetixui/tokens peer range from >=0.24.0 <0.28.0 to >=0.24.0 <0.29.0. The ceiling moves by one token minor and the 0.24.0 floor is held, so consumers on tokens 0.24 through 0.28 are all still supported rather than the lower bound being dragged forward with the upper one. The bound stays closed rather than open-ended: tokens 0.28.0 is additive, which is evidence for 0.28 and not a warrant for 0.29. No Angular source, selector or public class name changed in this release, and Angular remains Preview.",
        href: "/docs/angular"
      },
      {
        kind: "new",
        area: "components",
        title: "IoT publishes the device-ledger surface",
        body: "@kinetixui/iot 0.6.0 adds thirteen function exports and eight type exports for the device ledger — creating a ledger, requesting a device change, deriving device state, expiring commands, applying signals and selecting connectivity or capability lifecycle. The change is additive: no export was renamed or removed, and the React entry point's export set is unchanged. IoT remains a React-only module on its own release line.",
        href: "/docs/iot"
      },
      {
        kind: "improved",
        area: "release",
        title: "Core moves together on the 0.28.0 release line",
        body: "@kinetixui/ui and @kinetixui/tokens carry the changes. @kinetixui/cli moves with them because the three packages are one fixed Changesets cohort, even though it has no change of its own in this release. Angular and IoT continue on their independent release lines, at 0.26.3 and 0.6.0."
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Field names only the description and message that exist, and announces an error",
        body: "Field no longer points aria-describedby at ids that are not in the document, and an inline error is announced once as an alert. The attribute is resolved at render time, so server markup is already correct and hydration does not change it."
      },
      {
        kind: "fixed",
        area: "components",
        title: "Carousel leaves arrow keys to the control that owns them",
        body: "A text field inside a slide keeps its caret keys, a nested control that handled the arrow keeps it, and Alt+ArrowLeft (browser Back) is no longer cancelled. A plain arrow from a button or the slide still scrolls."
      },
      {
        kind: "fixed",
        area: "components",
        title: "SegmentedControl cannot be emptied by pressing the selected segment",
        body: "Activating the selected segment again no longer clears the selection, so one segment is always marked. A controlled consumer can still pass value=\"\" to clear it."
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Removing a chip or a file row keeps the keyboard",
        body: "After Tag, FileUpload or MultiSelect removes an item, focus moves to a surviving neighbour, in either text direction, and never overrides a focus move the consumer made."
      },
      {
        kind: "fixed",
        area: "components",
        title: "The Image demo's artwork ships with the package",
        body: "The Image story's demo artwork is served from the repository instead of picsum.photos. The published story carried a third-party image URL, so it rendered three blank frames wherever that host was unreachable. The artwork is now three committed SVGs drawn with KinetixUI primitive token colours; the component's API, the demo's layout and its alt semantics are unchanged."
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Progress announces the value it paints",
        body: "Progress destructured `value` out of its props and never passed it to the underlying primitive. The bar painted its fill from that value directly, but the primitive stayed indeterminate and emitted no `aria-valuenow`, so a determinate bar showed progress to a sighted reader while telling a screen-reader user there was none. The value and the maximum now reach the primitive, the painted fraction is computed from `value / max` instead of from `value` alone — so a bar with a maximum other than 100 paints the right fraction rather than nothing — and a non-finite maximum is withheld so it cannot be announced as an infinite range. The public props are unchanged.",
        href: "/docs/components/progress"
      }
    ],
    limitations: [
      "The reduced-motion delay fix is proven in Chromium against the compiled preset; it is not verified in WebKit or Gecko.",
      "Angular's tokens 0.28.x support is a range widening justified by the token change being additive. No rendered Angular measurement against tokens 0.28.0 was taken, and the ceiling must be re-evidenced before it moves again.",
      "Angular remains Preview; this release does not graduate it.",
      "SwiftUI, Jetpack Compose and Flutter remain source-checkout distributions rather than packages published to their platform registries.",
      "The Storybook category rename that accompanied the component taxonomy work changes story titles only; it is not published package API."
    ],
    date: "2026-12-07"
  },
  {
    version: "0.27.0",
    summary: "KinetixUI 0.27.0 turns React's Rating into a real radio group, stops Metric's value and trend from colliding, and adds four rem-based responsive variants to the shared Tailwind preset. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together on the 0.27.0 line. @kinetixui/angular publishes 0.26.2 on its own line, carrying the same Metric fix and a tokens peer range widened to >=0.24.0 <0.28.0; it remains Preview. @kinetixui/iot stays on 0.5.0.",
    breaking: [],
    changes: [
      {
        kind: "accessibility",
        area: "components",
        title: "Rating is a radio group of real radios",
        body: "Rating declared role=radiogroup but held five independent aria-pressed buttons, so nothing was ever checked, no position was announced and it was five tab stops with no arrow keys. The stars are now native radio inputs in one group per instance, named \"1 star\" to \"5 stars\"; the roving tab stop, arrow movement, RTL mirroring and the \"3 of 5\" announcement come from the browser, and Home and End choose the first and last. readOnly is unchanged in appearance and is exposed as an image named \"Rated 3 out of 5\". No props changed. The markup inside the group changed from a button per star to a label with a visually hidden radio, so a stylesheet or test that targets `.rating button` may need to target the label or the star instead. Keyboard behaviour is verified through user-event's emulation of radio-group navigation, not a real browser.",
        href: "/docs/components/rating"
      },
      {
        kind: "fixed",
        area: "components",
        title: "Metric's value and trend wrap instead of colliding",
        body: "The value and trend row now wraps rather than compressing: the figure is never broken mid-number, a trend too wide to sit beside the value moves to its own line, and the arrow and figure wrap last. In a browser the pair had overflowed its card by 14.1px at 1280px, and at 320px with 200% text two cards overlapped. After the change the sweep shows no overflow. MetricProps is unchanged; a data-kx-metric-pair marker is added as a measurement handle, not a styling hook.",
        href: "/docs/components/metric"
      },
      {
        kind: "new",
        area: [
          "components",
          "tokens"
        ],
        title: "Four rem-based responsive variants in the Tailwind preset",
        body: "The preset exported as ./tailwind.config now registers sm-rem (40rem), md-rem (48rem), lg-rem (64rem) and xl-rem (80rem) as variants, so they follow the reader's text size. md-rem is new; the other three previously existed only in the website's own config, so a consumer's sm-rem: utility generated no rule. Nothing is removed or renamed and no existing utility changes the widths it applies at. They are variants rather than theme.screens entries because Tailwind 3.4 silently emits no min-* or max-* rules when screens mix units."
      },
      {
        kind: "fixed",
        area: "platforms",
        title: "kx-metric wraps, and the tokens peer range widens",
        body: "@kinetixui/angular 0.26.2 applies the same wrapping contract to .kx-metric using the existing spacing tokens; no selector or public class name changed. Its @kinetixui/tokens peer range is >=0.24.0 <0.28.0, so it keeps supporting tokens 0.24 to 0.27. The Angular change was verified by the package's stylesheet gates, not by a rendered Angular measurement. Angular remains Preview."
      },
      {
        kind: "fixed",
        title: "Documentation site layout corrections",
        body: "The blocks gallery now takes its two-column step at 420px, which previously emitted no rule in the built site, and the homepage spotlight and preview toolbar spacing were corrected. These change the website only and are not published package API."
      },
      {
        kind: "improved",
        area: "release",
        title: "Core moves together on the 0.27.0 release line",
        body: "@kinetixui/ui carries the changes. @kinetixui/tokens and @kinetixui/cli move with it because the three packages are one fixed Changesets cohort. Angular and IoT continue on their independent release lines."
      }
    ],
    limitations: [
      "Rating's keyboard behaviour is verified through user-event emulation, not a real browser keyboard session.",
      "Angular remains Preview; this release does not graduate it, and its Metric fix was not measured in a rendered Angular browser.",
      "SwiftUI, Jetpack Compose and Flutter remain source-checkout distributions rather than packages published to their platform registries.",
      "IoT remains a React-only module. @kinetixui/iot is not published by this release."
    ],
    date: "2026-10-31"
  },
  {
    version: "0.26.1",
    summary: "KinetixUI 0.26.1 is a single accessibility fix. DatePicker rendered its visible label and helper text as elements nothing referenced, so the field's accessible name was \"Select date\" or the formatted date and never said which field it was, and the hint or error message was sighted-only. The trigger's accessible name is now the label followed by the shown date, and helperText is its accessible description. No API changed: the same props, read correctly. A new check:label-association gate runs in CI so no component may render a <label> that labels nothing, and every component rendering a visible label prop must be proven by a test to put it in its control's accessible name. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together to 0.26.1; @kinetixui/tokens and @kinetixui/cli carry no change of their own. @kinetixui/angular is unchanged on its own line at 0.26.1 and remains Preview, and @kinetixui/iot stays on 0.5.0 while its device-integration work awaits real-device validation.",
    breaking: [],
    changes: [
      {
        kind: "accessibility",
        area: "components",
        title: "A date field's visible label now names the field",
        body: "DatePicker's label was a bare <label> with no htmlFor, beside a trigger that carried no naming attribute, so the label was associated with nothing: the accessible name was \"Select date\", or the formatted date once one was chosen, and a screen reader never said which field it was. helperText had the same shape — visible, referenced by nothing — so a hint and an error message were sighted-only. The trigger's accessible name is now the label followed by the shown date, helperText is its accessible description, and the open calendar is named by the same label. DateRangeInput and GuestPicker already state this contract; this is their pattern rather than a new one. The label renders as a <span> the trigger references rather than as a <label for>: a <button> is labelable, so a <label> would work, but the name computation prefers a label element over the contents, which would drop the chosen date out of the name, and clicking the label would open the calendar. Nothing is added for a field with no label and no helper text — no attribute, and no reference to an element that does not exist."
      },
      {
        kind: "improved",
        area: "release",
        title: "CI gates that a visible label names its field",
        body: "check:label-association joins the CI run: no component may render a <label> that labels nothing, and every component rendering a visible label prop must be proven by a test to put that label in its control's accessible name. axe cannot see this class of defect, because a trigger carrying the wrong accessible name still has one — the control passes every rule while telling a screen-reader user the wrong thing. The gate is a repository check, not a runtime behaviour change, so it affects no published artifact."
      }
    ],
    limitations: [
      "The fix is React-only. DatePicker ships on four platforms, not five — @kinetixui/angular has no date picker. The other three were examined from source and recorded rather than fixed: SwiftUI is already correct, because it wraps the system DatePicker(label, selection:) and the platform owns the association; Compose has the same defect React had, KinetixLabel being a sibling Text with no semantic relationship to the anchor button; Flutter is a GestureDetector with no Semantics wrapper at all and no label parameter to associate, so its API has to change before its accessibility can. Each is a change to a shipped native component and is tracked as its own slice. Nothing was run on a device or a simulator, so no native evidence tier moves.",
      "@kinetixui/tokens and @kinetixui/cli are published at 0.26.1 by the fixed core cohort and carry no change of their own.",
      "@kinetixui/angular remains Preview. Its graduation criteria are tracked separately and this release does not move them."
    ],
    date: "2026-10-28"
  },
  {
    version: "0.26.0",
    summary: "KinetixUI 0.26.0 is an accessibility release. Status notices no longer fail WCAG AA when they sit on a muted surface, which required three new theme-aware foreground roles in @kinetixui/tokens and moved Banner and Inform onto them on all five platforms, with ResultState on React. @kinetixui/angular publishes 0.26.1 on its own line, where a disabled <a kxButton> is no longer operable from the keyboard or by middle-click, and its @kinetixui/tokens peer range widens to >=0.24.0 <0.27.0 so it accepts these tokens while still supporting the older ones. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together to 0.26.0; @kinetixui/cli carries no change of its own in this release. @kinetixui/angular remains Preview and @kinetixui/iot stays on 0.5.0 while its device-integration work awaits real-device validation.",
    breaking: [],
    changes: [
      {
        kind: "accessibility",
        area: [
          "components",
          "tokens"
        ],
        title: "Status notices clear AA on a muted surface",
        body: "Banner, Inform and ResultState drew their success, warning and error text in the status colour on that colour's own tint. Measured inside a muted panel, the tightest surface these ship on, success was 4.20:1 in light, success 4.4982:1 in dark and error 4.28:1 in dark — all below AA for body text. The information variant was already correct because it had a dedicated foreground role; the other three had simply never been measured there. They now draw on three new roles and clear AA at 6.26:1, 6.03:1 and 6.38:1 at the same worst case. Tints, borders, icons, layout and API are unchanged, and the information and action variants are byte-identical."
      },
      {
        kind: "new",
        area: "tokens",
        title: "Theme-aware foreground roles for success, warning and error containers",
        body: "--on-success-container, --on-warning-container and --on-destructive-container join the existing --on-info-container, tuned against --muted as the worst case in both light and dark. Web exposes them as text-success-on-container, text-warning-on-container and text-destructive-on-container; SwiftUI, Compose and Flutter as onSuccessContainer, onWarningContainer and onDestructiveContainer. Warning in both modes and error in light keep the value they had, which already cleared AA, but gain a role of their own so a theme that moves --warning cannot silently take the notice text with it. A colour set built before these roles existed falls back to the plain status role on every native platform, which is what those views drew before."
      },
      {
        kind: "accessibility",
        area: "platforms",
        title: "A disabled <a kxButton> is inert to the keyboard and to middle-click",
        body: "aria-disabled on the anchor form was enforced by the stylesheet alone, with pointer-events: none. That suppressed the pointer and nothing else: the anchor stayed in the tab order and Enter still navigated, so the control was inert for a mouse and live for a keyboard. KxButton now guards activation itself — click, auxclick, Enter and Space are cancelled while aria-disabled is true, read at event time, so href can stay and no second input is needed. The control stays focusable on purpose, which is the difference between aria-disabled and disabled: it remains discoverable, so a keyboard user reaches it and hears why it is unavailable instead of finding a gap. pointer-events: none gives way to cursor: not-allowed so a pointer user can hover it and read the cursor. The <button> form is untouched, since the browser disables it and never dispatches these events."
      },
      {
        kind: "improved",
        area: "platforms",
        title: "@kinetixui/angular accepts the 0.26 tokens without dropping the 0.24 and 0.25 lines",
        body: "The @kinetixui/tokens peer range's upper bound moves to <0.27.0 so this package accepts the tokens that define the new container roles. The lower bound stays at >=0.24.0: each of the three reads carries a CSS fallback to the plain status role, so on the older tokens the notices keep the colour they had before this change rather than inheriting an arbitrary ancestor colour. Nothing installed today changes behaviour, and the wider range admits a newer tokens without narrowing what consumers may install."
      }
    ],
    limitations: [
      "@kinetixui/angular remains Preview. Its graduation criteria are tracked separately and this release does not move them.",
      "The three native platforms receive the new token roles as source-level wiring with consumption assertions. Nothing in this release was rendered on a device or simulator, so no native evidence tier moves.",
      "@kinetixui/cli is published at 0.26.0 by the fixed core cohort and carries no change of its own."
    ],
    date: "2026-10-25"
  },
  {
    version: "0.25.0",
    summary: "KinetixUI 0.25.0 expands the React library with transactional and booking foundations, restyles SegmentedControl and Tabs, puts the selection controls on the motion tokens, and fixes range and disabled Sliders along with several accessibility defects. The fixed core cohort moves @kinetixui/ui, @kinetixui/tokens and @kinetixui/cli together on the 0.25.0 line. @kinetixui/angular publishes 0.26.0 on its own line and remains Preview; @kinetixui/iot stays on 0.5.0 while its device-integration work awaits real-device validation.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "Transactional foundations for business workflows",
        body: "React adds beta ResultState, ReferenceCode, PriceBreakdown and PassCard foundations for outcomes, references, totals and passes/tickets. They compose existing primitives, keep formatted values supplied by the application, and avoid inventing payment, barcode or document-generation behavior. Native platforms currently have composition guidance; Angular is planned."
      },
      {
        kind: "new",
        area: "components",
        title: "Money, status and booking fields",
        body: "React adds beta AmountDisplay, GuestPicker, CountrySelect, PhoneInput, DateRangeInput, TimeSlotPicker and AddressFields. Timeline gains optional per-item statuses, NumberInput gets localisable stepper labels and keeps bound steppers focusable with aria-disabled, and Calendar uses logical classes with mirrored navigation inside KinetixDirectionProvider. Native platforms currently have composition guidance; Angular is planned."
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Calendar, DateRangeInput and TreeView say what they show",
        body: "Calendar day buttons now include the visible day number in their accessible name before the full date, so DateRangeInput inherits WCAG 2.5.3 Label in Name support. TreeItem now owns its child group as a sibling instead of including the whole subtree in its visible text; keyboard behavior is preserved and clicking a nested item no longer also selects its parent."
      },
      {
        kind: "improved",
        area: "components",
        title: "Tabs, filters and mode controls are easier to reuse",
        body: "Tabs use text-first line navigation with a base rail and active underline, SegmentedControl keeps its enclosed mode treatment and can reflow, and Toggle gains a pill variant plus a decorative leadingIcon slot for filter chips. Reduced-motion behavior is preserved."
      },
      {
        kind: "improved",
        area: "components",
        title: "SegmentedControl is filled, and the Tabs indicator travels",
        body: "The segmented track is now a soft grey well with a subtle edge, and the chosen segment is filled with foreground - near-black in light, near-white in dark - with background text. Tabs draw one 2px indicator per list that travels to the chosen tab: its leading edge moves first and the trailing edge follows, so it stretches across and settles. It follows the list direction and orientation, snaps on resize or text-size changes, and jumps straight to the new tab under reduced motion. Under forced colours both controls use the system SelectedItem pair, so the choice stays marked. No API changes.",
        href: "/docs/components/tabs"
      },
      {
        kind: "fixed",
        area: "components",
        title: "Range and disabled Sliders work",
        body: "Slider draws one thumb per value. A range such as defaultValue={[20, 80]} used to render a single thumb, so every value after the first had no handle to drag, focus or read; with more than one value the root is now a named role=group and each thumb keeps its position name. A disabled Slider is announced and drawn as disabled: the thumb carries aria-disabled, which Radix put only on the role-less root. Single-value Sliders are unchanged.",
        href: "/docs/components/slider"
      },
      {
        kind: "improved",
        area: [
          "components",
          "tokens"
        ],
        title: "One shape for every text-entry field",
        body: "GuestPicker, CountrySelect, DateRangeInput, NumberInput, PhoneInput and the end slots of InputOTP were rounded at 8px while Input, Textarea and Select were at 4px. They all take --radius-field now, and the other fields read the role token too, so a theme that overrides --radius-field reshapes every field. The picker triggers are 46px like Input. DatePicker trigger is a field rather than an outline button, with a 3:1 edge where the button had 2.2:1, and MarkdownEditor draws a focus ring it previously had none of. Angular follows: kx-input focuses with the action edge and is 46px.",
        href: "/docs/tokens"
      },
      {
        kind: "improved",
        area: "components",
        title: "Selection controls move on the motion tokens",
        body: "Checkbox, RadioGroup, Toggle, ToggleGroup and Switch now run selection and pointer feedback on the motion tokens rather than untokenised Tailwind timings: selection over --duration-fast (200ms) where it belongs, a hover and press state layer on --duration-instant (100ms), and Switch left on instant. Under forced colours the chosen item uses the system Highlight pair and the Switch thumb draws in CanvasText, where on and off used to look identical. An uncontrolled Checkbox with defaultChecked=\"indeterminate\" now draws the dash instead of a tick. Semantics change at once, reduced motion lands on the same end state without moving, and no API changed. This release covers React only.",
        href: "/docs/foundations#motion"
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Code and diff scroll regions are keyboard reachable",
        body: "At a phone width a long line made CodeBlock and DiffViewer scrollable regions no keyboard could reach (axe scrollable-region-focusable, WCAG 2.1.1). Each now takes a tab stop only while it can actually scroll, with a visible focus ring, following the contract Table already held. A CodeBlock showing a file is named by that file. No new props or exports."
      },
      {
        kind: "improved",
        area: "components",
        title: "Sheet and CommandDialog cover logical navigation and command-palette needs",
        body: "Sheet adds logical start/end sides, scrolling for tall side panels and closeLabel. CommandDialog adds a required title, optional description, a single-element trigger for focus return, commandProps for the inner Command and stable top anchoring while filtering; CommandProps is exported."
      },
      {
        kind: "improved",
        area: "release",
        title: "Core moves together on the 0.25.0 release line",
        body: "@kinetixui/ui carries the feature and accessibility changes. @kinetixui/tokens and @kinetixui/cli move with it because the three packages are one fixed Changesets cohort. Angular and IoT continue on their independent release lines."
      }
    ],
    limitations: [
      "Angular remains Preview; this release does not graduate it. It carries 80 of the 109 catalogue entries, and 6 of 13 graduation criteria are still open.",
      "The selection-control motion work in this release is React only. Angular and the native platforms do not yet carry the same reduced-motion and forced-colours behaviour.",
      "The new business components are beta on React. Native platforms have composition guidance rather than ports for these additions, and Angular implementation is planned.",
      "SwiftUI, Jetpack Compose and Flutter remain source-checkout distributions rather than packages published to their platform registries.",
      "IoT remains a React-only module and is not a sixth core platform. @kinetixui/iot is not published by this release."
    ],
    date: "2026-10-23"
  },
  {
    version: "0.24.0",
    date: "2026-10-06",
    summary:
      "The type scale follows the reader's text size, one theme means the same thing on every platform, and surfaces, selection controls and text fields share one state contract. On their own version lines: @kinetixui/angular 0.25.0 takes the Preview catalogue from 31 to 64 of 98, and @kinetixui/iot 0.3.0 learns to operate a device, not only display one.",
    breaking: [
      "`@kinetixui/tokens`: `fontSize.*` and `lineHeight.*` values, and the `--font-size-*` / `--line-height-*` custom properties, are now rem strings (`\"0.875rem\"`, not `\"14px\"`). Nothing renders differently at the default text size, but code that does arithmetic on the raw values gets a different number.",
      "Compose (`com.kinetixui:ui-compose`, not yet published): `KinetixColors` gains `onInfoContainer` and `scrim` before `chart`, so positional constructor arguments, `componentN()` destructuring and binary compatibility shift. Named-argument callers are unaffected.",
      "`@kinetixui/ui` Tailwind preset: under `prefers-reduced-motion: reduce`, a base layer now shortens every animation and transition in the app to 0.01ms, not only KinetixUI's.",
      "`@kinetixui/iot` 0.3.0: `DevicePowerControl` with `requested` now keeps the switch at the device's reported state while the command is pending (`strategy=\"confirmed\"`, the default) instead of moving it.",
      "`@kinetixui/iot` 0.3.0: a device with no connectivity reported is `unknown`, not `offline`. `KinetixConnectivityState` gains `connecting` and `unknown`.",
      "`@kinetixui/angular` 0.25.0: requires `@kinetixui/tokens` 0.24.0 or later (peer `>=0.24.0 <0.25.0`).",
    ],
    migration:
      'If you read token values directly, treat `fontSize` and `lineHeight` as rem strings. In Compose, construct `KinetixColors` with named arguments. For the previous power-control look, pass `strategy="hybrid"` to `DevicePowerControl`; an exhaustive `switch` over availability or connectivity needs `unknown` and `connecting` arms. With `@kinetixui/angular` 0.25.0, move `@kinetixui/tokens` to 0.24.0 — 0.23.x lacks `--surface-grouped` and `--on-info-container`, which its segmented control and information banner read.',
    changes: [
      {
        kind: "accessibility",
        area: ["tokens", "platforms"],
        title: "The type scale follows the reader's text size",
        body: "Raising the browser's default text size used to leave every KinetixUI type-scale step where it was. Web font sizes and line heights are now rem, SwiftUI uses `Font.custom(_:size:relativeTo:)` so Dynamic Type applies, and Compose and Flutter were already correct. At the default size every step computes to the pixel value it always did.",
        href: "/docs/tokens",
      },
      {
        kind: "fixed",
        area: ["tokens", "platforms"],
        title: "One theme means one thing in the preview, the CSS and every native export",
        body: "Pinning `primary` in Create now moves `action`, `link` and `focus` in the preview and in the SwiftUI, Compose and Flutter exports, not only in the web CSS. New roles `scrim` (the backdrop behind dialogs, sheets and drawers) and `on-info-container` (text on a tinted info surface) reach every platform, and the status focus rings follow their roles.",
        href: "/docs/theming",
      },
      {
        kind: "new",
        area: ["components", "tokens"],
        title: "A surface model, and a Card that looks raised",
        body: "New role `surface-grouped` for the section raised content sits on. Card rests on a softer edge and the `md` elevation step, and gains `asChild` for an opt-in interactive contract: hover, pressed, current and focus states keyed on the link or button it renders as.",
        href: "/docs/components/card",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "One state contract for selection controls, text fields and tabs",
        body: "Checkbox and RadioGroup edges, and the resting edge of Input, Textarea, Select and NativeSelect, now clear the 3:1 non-text contrast they fell short of. Hover, pressed, invalid and disabled are drawn the same way across the family, in React and Angular, and composite fields (InputGroup, NumberInput, MultiSelect, InputOTP) follow the same rules.",
      },
      {
        kind: "improved",
        area: ["components", "tokens"],
        title: "Motion is on the tokens, with a reduced-motion floor",
        body: "Four motion tokens that no class could reach are mapped in the preset, twenty components move onto the scale, Collapsible gets the disclosure motion Accordion already had, and a `prefers-reduced-motion` base layer stops every overlay animating at full speed when the system asks it not to.",
      },
      {
        kind: "fixed",
        area: "components",
        title: "Right-to-left and overlays",
        body: "Overlays now open with the direction of the section that opened them. The form family, the Switch thumb and directional icons (back chevrons, pagination, breadcrumb separators, tree chevrons) mirror correctly under `dir=\"rtl\"`. Banner and Inform take a replaceable `dismissIcon`, and a table that scrolls can be reached by keyboard.",
        href: "/docs/rtl",
      },
      {
        kind: "fixed",
        area: "cli",
        title: "The CLI honours the registry in kinetixui.json",
        body: "`init`, `add`, `list`, `inspect` and `doctor` use the `registry` set in `kinetixui.json` when `--registry` is not passed, and a registry that cannot be reached or returns invalid JSON now produces an error naming it. `preset` output carries the 0.24.0 roles and rem type scale. No command or flag changed.",
        href: "/docs/cli",
      },
      {
        kind: "new",
        area: "components",
        title: "@kinetixui/angular 0.25.0 — 64 of 98, still Preview",
        body: "Four waves on Angular's own version line: content, the rest of the input family, navigation and disclosure, and the overlay layer with the dialog family. The catalogue goes from 31 to 64 of 98 components. Angular stays a Preview implementation.",
        href: "/docs/angular",
      },
      {
        kind: "new",
        area: "components",
        title: "@kinetixui/iot 0.3.0 — operate a device, not only display it",
        body: "Four controls (power, level, setpoint, mode) that draw what the user asked for differently from what the device confirmed, on a command lifecycle with a `confirmed` / `optimistic` / `hybrid` strategy. Identity and card compositions, and the Connected Product System patterns: alerts, automations, cameras, energy, health, pairing and telemetry, each with React-free functions in `@kinetixui/iot/functions`.",
        href: "/docs/iot",
      },
    ],
    limitations: [
      "`@kinetixui/angular` remains **Preview** at 64 of 98 components; this release does not graduate it.",
      "`@kinetixui/iot` remains **Experimental** and versioned on its own line. It has no SwiftUI, Compose or Flutter ports and no transport or protocol adapters, and it is not counted in the component catalogue. Its React components need the 0.24.0 token stylesheet.",
      "The SwiftUI, Compose and Flutter packages are not published by this release. Native CI compiles and unit-tests them; nothing here was validated on a simulator, emulator or device.",
    ],
  },
  {
    version: "0.23.3",
    date: "2026-09-28",
    summary:
      "`preset swiftui` finishes what 0.23.2 started: a Create design's corner radii and shadow ladder now reach the generated Swift file instead of stopping at the web. Alongside it, and on its own version line, the first connected-device module — @kinetixui/iot 0.1.0, Experimental.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: ["cli", "platforms"],
        title: "`preset swiftui` exports the whole design, not just its colours",
        body: "0.23.2 gave the SwiftUI package `KinetixRadii` and `KinetixElevations` and left the exporter writing colours only — so a design could move its corners on the web and see nothing change in Swift. The generated file now carries both ladders beside the existing `KinetixColors` pair, applied together through `KinetixTheme(light:dark:radii:elevations:)`. A ladder the design did not touch is written as `KinetixRadii.default` rather than a copy of today's numbers, so it keeps following the library — the same rule the colours already followed.",
        href: "/docs/cli",
      },
    ],
    limitations: [
      "SwiftUI's `.shadow` has no `spread` and CSS shadows carry one, so it is dropped: the larger elevation steps render slightly wider than on the web. The generated header says so, and the shipped `KinetixElevations.default` is mapped the same way — a generated theme and the built-in one differ from the web identically rather than in two directions.",
      "`preset compose` and `preset flutter` are unchanged. Their radius and elevation are still generated constants with no runtime theme to override.",
      "`@kinetixui/tokens` and `@kinetixui/ui` carry no changes of their own — they move to 0.23.3 because the three npm packages are one lockstep release cohort.",
      "`@kinetixui/iot` is **Experimental** and versioned independently of this train, starting at 0.1.0. It ships framework-independent models and functions plus five React primitives; there are no SwiftUI, Compose or Flutter ports, no transport or protocol adapters, and no IoT blocks. It is not counted in the component catalogue.",
    ],
  },
  {
    version: "0.23.2",
    date: "2026-09-27",
    summary:
      "SwiftUI gains real corner-radius and elevation theming: KinetixRadii and KinetixElevations sit beside KinetixColors, and the components read them. The npm packages move for one reason — the CLI stops telling you that native radius has nowhere to go.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: "platforms",
        title: "SwiftUI corners and shadows are themeable",
        body: "`KinetixColors` used to be the whole themeable surface: every corner radius and every shadow was a literal inside a view, so a design could not move them. `KinetixRadii` names four corners by the job they do — `field`, `control`, `container`, `surface` — and `KinetixElevations` is the `sm`/`md`/`lg`/`xl` ladder, each step an ordered list of shadow layers like Flutter's. 57 corners and 7 shadows across 31 components now read them, and `KinetixTheme(radii:elevations:)` sets them. Every existing call still compiles.",
        href: "/docs/swiftui",
      },
      {
        kind: "fixed",
        area: "cli",
        title: "`preset swiftui` stops blaming the platform for an exporter gap",
        body: 'The generated file said corner radius and elevation had "no token to override" and that "there is nowhere for them to go yet". There is somewhere now — the exporter simply does not write it. The header says that instead, and tells the reader to set `radii:` and `elevations:` by hand in the meantime.',
        href: "/docs/cli",
      },
    ],
    limitations: [
      "`preset swiftui` still exports colours only. The SwiftUI runtime accepts radii and elevation; the exporter does not emit them yet, so a Create design's radius still has to be applied by hand.",
      "SwiftUI's `.shadow` has no `spread`, and the shared elevation ladder uses it on `lg` — so a SwiftUI `lg` renders slightly larger than the web's.",
      "Eight corners across five components (AppBar, ColorPicker, FileUpload, InputOtp, Sidebar) sit at 6, which is not a step on the 4/8/12/16 ladder. They stay literal rather than being moved silently in a refactor.",
      "Compose and Flutter are unchanged: their radius and elevation are still generated constants with no runtime theme to override.",
      "`@kinetixui/tokens` and `@kinetixui/ui` carry no changes of their own — they move to 0.23.2 because the three npm packages are one lockstep release cohort.",
    ],
  },
  {
    version: "0.23.1",
    date: "2026-09-27",
    summary:
      "A patch for one thing: the CLI told you native theme output did not exist yet. It has since 0.23.0 — the command that is CSS-only is `theme build`, and the messages now say that instead.",
    breaking: [],
    changes: [
      {
        kind: "fixed",
        area: "cli",
        title: "`theme build` and `preset css` no longer deny that native themes exist",
        body: 'Three shipped strings announced that native output "isn\'t built yet". `preset swiftui`, `preset compose` and `preset flutter` have written SwiftUI, Compose and Flutter theme files since 0.23.0, so the claim was not a caveat but a wrong answer — someone reading it would conclude the feature was missing and stop looking. The real limitation is narrower: `theme build` compiles a CSV of literal colours to CSS. Each message now says that and names the commands that do produce a native theme. Two descriptions also pointed at a "Copy CSS" button, which is now an Export panel with four targets.',
        href: "/docs/cli",
      },
    ],
    limitations: [
      "Text only — no command, flag, argument or output format changed, and nothing new is exported. The capability being described has been there since 0.23.0.",
      "`@kinetixui/tokens` and `@kinetixui/ui` carry no changes of their own. They move to 0.23.1 because the three npm packages are one lockstep release cohort.",
    ],
  },
  {
    version: "0.23.0",
    date: "2026-09-26",
    summary:
      "A Create preset becomes a real theme file — web CSS, SwiftUI, Compose or Flutter — from one shared engine. Eleven components reach Stable, every component's React API is documented, and Angular arrives as a preview implementation, versioned here but not yet on npm.",
    breaking: [
      "`ColorPicker` and `MarkdownEditor` (Beta): `onChange` is now `onValueChange`, and `value` is no longer required — both accept `value?` / `defaultValue?` / `onValueChange?`.",
      "`JsonViewer` (Beta): `hideCopy` is now `copyable`, defaulting to true.",
      "`@kinetixui/angular` (preview): `kxInput` no longer matches `<textarea>`; use `kxTextarea`.",
    ],
    migration:
      'Rename `onChange` to `onValueChange` on ColorPicker and MarkdownEditor; a controlled component is otherwise unchanged. Replace `hideCopy` on JsonViewer with `copyable={false}`. In Angular, change `<textarea kxInput>` to `<textarea kxTextarea>`. Nothing in the Stable set changed — these are pre-1.0 Beta corrections, made now rather than carried to 1.0 behind an alias.',
    limitations: [
      "The native exporters write colours and nothing else. SwiftUI, Compose and Flutter all read radius from generated constants and have no runtime elevation theme, so a design's radius and surface treatment apply on the web and nowhere else — each generated file says so in its own header.",
      "Compose's `KinetixColors` has no field for `input`, `ring` or `tertiary-foreground`, so a preset overriding either of the first two reaches the web, SwiftUI and Flutter but not Compose. SwiftUI and Flutter carry the whole contract.",
      "There is no Android XML exporter, and no single command that exports every platform at once.",
      "The native libraries are not versioned with these npm packages. `@kinetixui/angular` is a preview implementation and is not published to npm in this release: 31 of 98 components, and its own lifecycle is separate from the React set's.",
    ],
    changes: [
      {
        kind: "new",
        area: "cli",
        title: "`kinetixui preset` — read a Create design, and turn it into a theme",
        body: "`preset decode` prints what a `KX1_` code contains and `preset url` prints its share link. `preset css`, `preset swiftui`, `preset compose` and `preset flutter` resolve it into a real artifact: a `:root` / `.dark` override block, or a light/dark colour pair for the platform's own theme type. All four run one shared engine over one resolved theme, so a design means the same thing everywhere — the CLI's output is asserted byte-identical to the workspace's Copy CSS.",
        href: "/docs/cli",
      },
      {
        kind: "new",
        area: "platforms",
        title: "The three native packages accept a custom palette",
        body: "SwiftUI's `KinetixTheme(light:dark:)`, Compose's `KinetixTheme(light = …, dark = …)` and Flutter's `KinetixTheme.custom` install an exported theme while still following the system appearance. Flutter's Material and Cupertino adapters gain `fromColors`. Every existing call — `KinetixTheme { }`, `KinetixTheme(child:)`, `KinetixMaterialTheme.light()` — behaves exactly as before, and Compose's original JVM entry point is preserved for apps already compiled against it.",
        href: "/docs/flutter",
      },
      {
        kind: "accessibility",
        area: ["components", "tokens"],
        title: "A generated theme's buttons stay readable while hovered and pressed",
        body: "The action foreground was chosen against the resting fill and never re-checked against `action-hover` / `action-pressed`, so a generated theme could put a button label at 3.37:1 — below AA — the moment it was pressed. The foreground is now scored across all three fills and the state movement scales back when the label cannot follow. Contrast is also measured on the colour a platform actually receives, not the one the engine computed, because integer-HSL output cost up to 0.37 of a ratio.",
        href: "/create",
      },
      {
        kind: "breaking",
        area: "components",
        title: "Four Beta APIs corrected before 1.0",
        body: "ColorPicker and MarkdownEditor could only be used controlled and used `onChange` against the convention every other value control follows. TreeView's selection had no `defaultSelected`, so an uncontrolled tree could never show one. JsonViewer's `hideCopy` was a negative boolean. See the migration note above.",
        href: "/components",
      },
      {
        kind: "improved",
        area: "components",
        title: "Eleven audited components graduate to Stable",
        body: "Each one audited against its React source, its docs page and its tests before the lifecycle moved — the manifest refuses a maturity the evidence does not support.",
        href: "/docs/platforms",
      },
      {
        kind: "new",
        area: "components",
        title: "Every component's React API is on its docs page",
        body: "Props, types and defaults, generated from the source rather than written twice.",
        href: "/components",
      },
      {
        kind: "new",
        area: ["components", "platforms"],
        title: "`@kinetixui/angular` — a preview implementation",
        body: "31 components, built AOT with strict template checking in CI. Preview: the API may still change, and it is not at parity with the React set. It is not on npm in this release — it is versioned and CI-validated in the repository, and there is no install command to give yet.",
        href: "/docs/angular",
      },
      {
        kind: "accessibility",
        area: "platforms",
        title: "A Tag's dismiss control is named after its tag",
        body: 'On SwiftUI, Compose, Flutter and Angular the remove button announced only "Remove", so a screen reader user hearing it out of context could not tell which tag it belonged to.',
      },
      {
        kind: "new",
        area: "release",
        title: "Implementation verification, kept separate from package maturity",
        body: "What each platform's implementation has actually been verified to do — build, interaction, accessibility, RTL — derived from the test files themselves rather than declared. A manifest claim the evidence does not support now fails CI.",
        href: "/docs/platforms",
      },
    ],
  },
  {
    version: "0.22.1",
    date: "2026-09-21",
    summary: "`kinetixui parity` now explains why its list is shorter than the component total on the site.",
    breaking: [],
    changes: [
      {
        kind: "improved",
        area: "cli",
        title: "`parity` says its list is registry items only",
        body: "A few components ship inside another registry item, or are documented compositions, so they have no entry of their own and the count is smaller than the total on kinetixui.com. The full listing now ends with a note saying so and linking /docs/platforms. `parity <name>` is unchanged.",
        href: "/docs/cli",
      },
    ],
  },
  {
    version: "0.22.0",
    date: "2026-09-21",
    summary: "The spatial grid is documented and extended, radius gets role aliases, and the native ports gain the same spacing and radius constants.",
    breaking: [
      "`AlertTitle` is now a `div` and its ref type is `HTMLDivElement` (it was `HTMLParagraphElement`). This is a TypeScript-only change for code that typed a ref to it; the rendered output changes from `<h5>` to `<div>`.",
    ],
    migration:
      "If you typed a ref to `AlertTitle`, change `useRef<HTMLParagraphElement>` to `useRef<HTMLDivElement>`. If you relied on it being a heading, pass `role=\"heading\"` and `aria-level={n}` to `AlertTitle`.",
    limitations: [
      "The new tokens (spacing 10–32, `radius.xxl`, `duration.instant`, `easing.enter` / `exit` / `emphasized`, and the radius roles) are defined and generated for every platform, but components do not use them yet — they adopt them one at a time.",
      "The native libraries are not versioned with these npm packages; their accessibility fixes in this period cover the five core controls only. The other components on each platform are still compile-checked only.",
    ],
    changes: [
      {
        kind: "new",
        area: "tokens",
        title: "The spatial scale is an 8-unit grid with a 4-unit half-step, and reaches 128",
        body: "New `spacing.10`, `12`, `16`, `20`, `24` and `32` (40, 48, 64, 80, 96, 128 — the numbering stays n × 4), `radius.xxl` (24), `duration.instant` and the `easing.enter`, `easing.exit` and `easing.emphasized` curves. Nothing existing was renamed or changed.",
        href: "/docs/foundations",
      },
      {
        kind: "new",
        area: ["tokens", "platforms"],
        title: "Radius role aliases: field, control, container, surface",
        body: "Sizes say how round; roles say what is round, so a theme can reshape every field or every card by overriding one token. On the web each is a live reference (`--radius-control: var(--radius-md)`) and the Tailwind preset gains `rounded-field`, `rounded-control`, `rounded-container` and `rounded-surface`. Additive; components move to the roles incrementally.",
        href: "/docs/foundations",
      },
      {
        kind: "new",
        area: "platforms",
        title: "SwiftUI, Compose and Flutter get KinetixSpacing and KinetixRadius",
        body: "Spacing and radius previously reached only the web and Android; the SwiftUI and Flutter components hardcoded their numbers. Both scales are now generated for all three native libraries from the same source.",
        href: "/docs/foundations",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "AlertTitle no longer hardcodes an h5",
        body: "A component cannot know where it sits in the page's outline, so the fixed level skipped heading levels under any `h2` (WCAG 1.3.1). `role=\"alert\"` on Alert still carries the semantics.",
        href: "/docs/components/alert",
      },
      {
        kind: "accessibility",
        area: "platforms",
        title: "Native accessibility fixes for the core controls",
        body: "Flutter's Button, Checkbox, Switch, Toggle and Tabs now announce their role and state (only 2 of its 97 widget files declared any semantics), its Switch mirrors under RTL, and its NavigationBar no longer overflows at large text. Compose's Tabs now announce the Tab role and the selected state. Both are covered by new interaction, semantics and RTL tests.",
        href: "/docs/platforms",
      },
      {
        kind: "improved",
        area: "release",
        title: "Guardrails: the grid and the site's own pages",
        body: "`pnpm check:grid` keeps the spacing tokens on the 4-unit grid and stops the component library gaining new off-grid arbitrary pixel values. A new CI scan runs axe and a horizontal-overflow check over 18 site pages in light and dark at phone, tablet and desktop width, and the findings it surfaced (a phone-width overflow on `/blocks`, `/charts`, `/docs` and `/docs/tokens`, plus contrast and naming issues) are fixed.",
      },
    ],
  },
  {
    version: "0.21.0",
    date: "2026-09-20",
    summary: "DataGrid selects whole columns and rows, and scrolls while you drag-select.",
    breaking: [],
    limitations: [
      "DataGrid has no row-header gutter, so whole rows are selected from the keyboard (Shift+Space) rather than by clicking a row header. After Shift+Space, Shift+arrows shrinks the selection back to the focused column instead of growing whole rows.",
      "Drag auto-scroll is skipped horizontally under RTL; vertical auto-scroll works in both directions of reading.",
      "The SwiftUI, Compose and Flutter DataGrid selection behaviour is unchanged; these are web (@kinetixui/ui) changes.",
    ],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "DataGrid: select whole columns and rows",
        body: "With selectable, Ctrl/Cmd+click a column header (or press Ctrl+Space on it) to select the whole column while keeping any other ranges; Shift+click a second header extends across columns. A plain header click still sorts. Shift+Space on a cell selects its row. Fully selected column headers set aria-selected and take the accent fill, and onSelectionChange reports these like any other range.",
        href: "/docs/components/data-grid",
      },
      {
        kind: "new",
        area: "components",
        title: "DataGrid: auto-scroll while drag-selecting",
        body: "Hold the button at or past the top, bottom, left or right edge of the grid and it scrolls toward the pointer (faster the further out you go) and keeps extending the range. Releasing stops it, and the last cell reached becomes the active one so Shift+arrows continue from it. The growable area excludes the sticky header and pinned columns.",
        href: "/docs/components/data-grid",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "The mobile menu on this site is a real modal dialog",
        body: "The site's mobile navigation now traps Tab, makes the page behind it inert, closes on Esc and returns focus to its button. It is the documentation site, not a package change.",
        href: "/docs/accessibility",
      },
    ],
  },
  {
    version: "0.20.1",
    date: "2026-09-20",
    summary: "The light warning focus ring now clears WCAG 1.4.11, and CI checks every focus ring.",
    breaking: [],
    changes: [
      {
        kind: "accessibility",
        area: "tokens",
        title: "Light warning focus ring meets 3:1",
        body: "--shadow-focus-warning used the Figma orange #f97907 (2.70:1 against the page), which failed WCAG 1.4.11 as a focus indicator. It now uses amber.800 (#7f5b21, 5.8:1), matching the light --warning colour. Dark is unchanged.",
        href: "/docs/accessibility",
      },
      {
        kind: "improved",
        area: "release",
        title: "check:contrast covers every focus ring",
        body: "The edge of every --shadow-focus* ring is now checked against the page in both themes, so a regression fails CI.",
      },
    ],
  },
  {
    version: "0.20.0",
    date: "2026-09-20",
    summary: "DataGrid drag-select and separate selection ranges; the native Buttons show hover and pressed states.",
    breaking: [],
    limitations: [
      "DataGrid does not auto-scroll while you drag past the edge (scroll with the wheel while dragging, or extend with Shift+click), and it has no whole-row or whole-column header selection.",
      "Native hover and pressed states are wired for the primary Button only; other native components keep the platform's own interaction feedback.",
    ],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "DataGrid: drag-select and separate ranges",
        body: "With selectable, drag across cells to select a rectangle. Ctrl/Cmd+click (or Ctrl+Space from the keyboard) keeps the current range and starts another; Shift+click and Shift+arrows extend the newest one. Ctrl/Cmd+C copies every range as tab-separated text with a blank line between ranges. onSelectionChange now also reports ranges (all of them); rows and columns still describe the newest.",
        href: "/docs/components/data-grid",
      },
      {
        kind: "fixed",
        area: "components",
        title: "DataGridSelection is exported from the package",
        body: "The type behind onSelectionChange shipped in 0.19.0 but was not exported, so consumers could not name it. It is now exported along with the new DataGridRange.",
        href: "/docs/components/data-grid",
      },
      {
        kind: "improved",
        area: "platforms",
        title: "SwiftUI, Compose and Flutter: the primary Button shows hover and pressed states",
        body: "It uses the explicit actionHover and actionPressed tokens, mirroring React's hover and active fills. The SwiftUI Button used a plain style with no press feedback at all. This is in the native libraries, which are not versioned with these npm packages, and it supersedes the 0.19.0 note that native hover and pressed states were not done.",
        href: "/docs/theming",
      },
    ],
  },
  {
    version: "0.19.0",
    date: "2026-09-20",
    summary: "DataGrid range selection with copy, opt-in.",
    breaking: [],
    limitations: [
      "DataGrid selection is a single rectangle: no disjoint Ctrl+click selection and no drag-select.",
      "Copy uses each column's value() and writes tab-separated text.",
      "The SwiftUI, Compose and Flutter components now read action, link and focus, but their hover and pressed states still use platform defaults rather than actionHover / actionPressed.",
    ],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "DataGrid: opt-in range selection and copy",
        body: "Set selectable. Shift+arrows or Shift+click extend a rectangle from the anchor cell (even after it has scrolled out of the virtualized window), Ctrl/Cmd+A selects all, Ctrl/Cmd+C copies it as tab-separated text and Esc clears it. The grid gets aria-multiselectable, every cell aria-selected, a live region announces the count, and onSelectionChange reports the rows and columns. Re-sorting clears the selection. Grids without selectable are unchanged.",
        href: "/docs/components/data-grid",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Component docs no longer claim Radix provides all keyboard behaviour",
        body: "The generated component pages now say that hand-built widgets (DataGrid, TreeView, ColorPicker, MultiSelect, Tour, KanbanBoard) have their own documented interaction models, and show bg-action.",
        href: "/docs/accessibility",
      },
      {
        kind: "improved",
        area: "platforms",
        title: "SwiftUI, Compose and Flutter components read the role tokens",
        body: "About 80 native component files use action / actionForeground for fills and focus for rings, and the Button Link variant uses link. Nothing changes by default. This is in the native libraries (not versioned with these npm packages), and supersedes the 0.18.0 note that native components did not read action yet.",
        href: "/docs/theming",
      },
    ],
  },
  {
    version: "0.18.0",
    date: "2026-09-19",
    summary: "Role tokens (action, link, focus, brand), a keyboard-navigable DataGrid, and the accessibility baseline closed out.",
    breaking: [
      "Components now use bg-action / text-action-foreground / text-link instead of primary, so components copied into your project need the matching @kinetixui/ui/tailwind.config preset — it defines the new colours. Update the package when you re-add components with the CLI. With the default theme nothing looks different.",
      "DataGrid: every editable cell and sortable header used to be its own tab stop. The grid is now one tab stop; move between cells with the arrow keys.",
      "Markup changes that can affect tests or selectors: a pressable ListItem is now a listitem containing a button (was a button in place of the listitem); FileUpload's dropzone is a plain drop surface (the Browse button is the one control, and it is no longer a role=\"button\" containing a button); Banner no longer has role=\"banner\"; Slider and ColorPicker put aria-label on the thumb rather than the root; MarkdownEditor puts aria-label on its textarea.",
    ],
    migration:
      "Update @kinetixui/ui (and @kinetixui/tokens) together, and re-add any component you copied so its classes match the new preset. If your theme sets --primary, nothing else changes: action, link and focus default to primary and ring. To split them, override --action, --link, --focus or --brand on their own. If a test or selector targets one of the markup changes above (the role on a pressable ListItem, the FileUpload dropzone, a Banner, or the label on a Slider), update it to the new element.",
    limitations: [
      "SwiftUI, Compose and Flutter receive the new colours as tokens (action, actionHover, actionPressed, brand, link, focus), but their components do not read action yet.",
      "DataGrid has no multi-cell selection.",
    ],
    changes: [
      {
        kind: "new",
        area: "tokens",
        title: "Role tokens: action, link, focus and brand",
        body: "primary was doing four jobs: the button fill, the link colour, the focus ring and, for many brands, the brand colour. action (+ action-foreground), link and focus now default to primary / ring, and brand is a separate identity colour. A theme that only sets --primary keeps working; override a role on its own to split it off. Explicit action-hover and action-pressed values are included for the native ports, and a CI check asserts they equal the web's 90% / 85% derivation.",
        href: "/docs/theming",
      },
      {
        kind: "improved",
        area: "cli",
        title: "`theme create` / `theme build` and the web theme-builder accept the new tokens",
        body: "They are optional overrides: unset, they resolve to primary and ring. action and brand get contrast reporting and an auto-derived foreground.",
        href: "/docs/cli",
      },
      {
        kind: "new",
        area: "platforms",
        title: "New colours in the SwiftUI, Compose and Flutter tokens",
        body: "action, actionHover, actionPressed, brand, link and focus are in the compiled colour sets of all three native libraries.",
        href: "/docs/tokens",
      },
      {
        kind: "fixed",
        area: "components",
        title: "Fab's Primary hover no longer inverts in dark mode",
        body: "It used the same hard-coded hover (--color-blue-600) that Button dropped earlier because it does not follow the theme and inverts in dark mode; it now uses the same action-derived states as Button.",
        href: "/docs/components/fab",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "DataGrid follows the ARIA grid keyboard pattern",
        body: "One tab stop; arrow keys move between cells (the header row included, mirrored under RTL); Home / End, Ctrl+Home / Ctrl+End and PageUp / PageDown; virtualized rows scroll into view. Alt+←/→ reorders a column and Shift+←/→ resizes it from its header, announced in a live region. Rows and cells carry aria-rowindex / aria-colindex, and the grid aria-rowcount / aria-colcount, so screen readers report the right position in a virtualized grid.",
        href: "/docs/accessibility",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Every story is axe-clean, in light and dark, in a real browser",
        body: "Fixed: Banner used the site-header landmark role; a pressable List row was a button standing in for a listitem; DiffViewer rows had no cells and JsonViewer's nested items no group; FileUpload's dropzone was a role=\"button\" containing a real button; ScrollArea and VirtualList scroll regions were not keyboard-focusable; ColorPicker's hex field was unlabeled; MultiSelect now removes the last chip on Backspace.",
        href: "/docs/accessibility",
      },
      {
        kind: "accessibility",
        area: "components",
        title: "Forced colors and reduced motion",
        body: "InputOTP's active slot and the Chart SVG kept no focus outline in forced-colors mode (a box-shadow ring is stripped there). Skeleton, the chart loading placeholder and MessageBubble's typing dots now stop under prefers-reduced-motion, and Spinner slows to one turn per three seconds instead of stopping, so it still reads as \"working\".",
        href: "/docs/accessibility",
      },
    ],
  },
  {
    version: "0.17.0",
    date: "2026-09-19",
    summary: "Accessibility hardening for the hand-built widgets, contrast fixes, and a richer `inspect`.",
    breaking: [],
    limitations: [
      "DataGrid still has no arrow-key movement between cells, and its column reorder and resize are pointer-only.",
    ],
    changes: [
      {
        kind: "accessibility",
        area: "components",
        title: "Tour, MultiSelect, DataGrid and sliders work from the keyboard",
        body: "Tour now has an accessible name, moves focus into its card, traps Tab and restores focus on close. MultiSelect can be opened and an option chosen without a mouse. DataGrid sortable headers and editable cells are reachable with Tab (Enter / Space / F2 / Esc). Slider and ColorPicker put their accessible name on the thumb — the element that actually has role=\"slider\".",
        href: "/docs/accessibility",
      },
      {
        kind: "accessibility",
        area: "tokens",
        title: "Contrast fixes on tinted and pressed surfaces",
        body: "Banner and Inform information text was 4.15:1 on its own tint; it now uses a new text-info-on-container utility (--semantic-on-info-container). Button Primary pressed is 4.54:1 (was 4.11) and Secondary pressed is a solid fill (was 3.97). All clear WCAG AA in both themes.",
        href: "/docs/colors",
      },
      {
        kind: "new",
        area: "cli",
        title: "`kinetixui inspect` shows parts and props",
        body: "It now prints a component's first release and status, and each part (the component and its sub-components) with the props it declares itself. Specs exist for every component — previously only the 18 that define a cva() variant matrix.",
        href: "/docs/cli#inspect",
      },
      {
        kind: "improved",
        area: "components",
        title: "Components use the type-scale aliases",
        body: "Button, Badge, Tag, Kbd, Input, Select, NativeSelect, Textarea and Modal use text-label-* / text-body-md / text-title-dialog instead of re-deriving them from Tailwind literals. No visual change. cn() now knows the type scale so a text-label-* class no longer swallows a text colour.",
        href: "/docs/tokens",
      },
    ],
  },
  {
    version: "0.16.1",
    date: "2026-09-18",
    summary: "CLI reliability and security hardening for the commands added since 0.13.",
    breaking: [],
    changes: [
      {
        kind: "security",
        area: "cli",
        title: "Theme names are validated before they touch the filesystem",
        body: "`kinetixui theme create ../../../tmp/evil` could read or write outside kinetixui-themes/. Theme names now go through the same charset validation as every other user-supplied identifier. Upgrade if you run the CLI on untrusted input.",
        href: "/docs/cli#theme",
      },
      {
        kind: "fixed",
        area: "cli",
        title: "`inspect` survives a malformed kinetixui.json",
        body: "It prints a warning on the Installed line and carries on, instead of aborting with a raw JSON.parse error — matching how `doctor` already behaved.",
        href: "/docs/cli#inspect",
      },
      {
        kind: "fixed",
        area: "cli",
        title: "`doctor` checks the utils alias",
        body: "The alias points at a file, not a directory like the other three, so it was silently skipped. It now gets its own extension-aware existence check.",
        href: "/docs/cli#doctor",
      },
      {
        kind: "fixed",
        area: "cli",
        title: "`lint` no longer scans a nested ui directory twice",
        body: "Directories are de-duplicated by containment before any recursive walk starts.",
        href: "/docs/cli#lint",
      },
      {
        kind: "improved",
        area: "cli",
        title: "`lint` spacing pattern hardened",
        body: "Negative arbitrary values (-top-[10px], -inset-[6px]) are now an explicit part of the pattern. The old pattern already caught them, so this is a hardening, not a fix for a missed case.",
        href: "/docs/cli#lint",
      },
    ],
  },
  {
    version: "0.16.0",
    date: "2026-09-18",
    summary: "Design-system linting: `kinetixui lint`.",
    breaking: [],
    limitations: [
      "Does not detect unknown or deprecated tokens (needs a live token list).",
      "Does not check accessibility (needs a real a11y engine) or cross-platform inconsistencies (doesn't apply to a single-platform project).",
    ],
    changes: [
      {
        kind: "new",
        area: "cli",
        title: "`kinetixui lint [path]`",
        body: "Scans for hardcoded hex colours and arbitrary spacing values in Tailwind utilities and inline styles that should be semantic tokens. With no path it scans your components and ui aliases. Reports file:line with a suggestion, skips comments, and only fires in real Tailwind/style contexts (not anchor links or URL fragments). Exits non-zero on any hit unless --no-fail is passed, so it is CI-safe.",
        href: "/docs/cli",
      },
    ],
  },
  {
    version: "0.15.0",
    date: "2026-09-18",
    summary: "Theme tooling: `theme create` and `theme build`.",
    breaking: [],
    limitations: [
      "CSS output only. Native (SwiftUI / Compose / Flutter) theme compilation is not included.",
    ],
    changes: [
      {
        kind: "new",
        area: "cli",
        title: "`kinetixui theme create <name>` and `theme build <name>`",
        body: "Scaffold a token override file (kinetixui-themes/<name>.csv) and compile it to a drop-in CSS :root override block plus a WCAG AA contrast report. It ports the same hex / HSL / contrast maths as the /theme-builder web tool, so both produce identical output for the same input.",
        href: "/create",
      },
    ],
  },
  {
    version: "0.14.0",
    date: "2026-09-18",
    summary: "Cross-platform inspection from the CLI: `kinetixui parity`.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: ["cli", "platforms"],
        title: "`kinetixui parity [components...]`",
        body: "A table of which native platforms carry each component, with a status tag for anything beta or deprecated. It reads the same registry index (platform-parity.json / component-status.json) that powers the docs site, so the two cannot drift.",
        href: "/docs/cli#parity",
      },
    ],
  },
  {
    version: "0.13.0",
    date: "2026-09-18",
    summary: "Inspect, Doctor, interaction tokens and the first RTL support.",
    breaking: [],
    limitations: [
      "RTL is slice 1: most components are not yet converted. scripts/check-rtl.mjs tracks the rest and fails CI if a converted file regresses or a new component ships with physical-direction classes.",
      "Only two interaction tokens are wired to a component so far (focus.width and drag.threshold).",
    ],
    changes: [
      {
        kind: "new",
        area: "cli",
        title: "`kinetixui inspect` and `kinetixui doctor`",
        body: "`inspect <name>` shows a registry item's description, dependencies, files, whether it is installed, and — for the ~20 components with a variant matrix — its variant axes. `doctor` checks kinetixui.json, its aliases, the Tailwind CSS target and registry reachability, and exits non-zero on failure so it is CI-safe.",
        href: "/docs/cli#inspect",
      },
      {
        kind: "new",
        area: "tokens",
        title: "Interaction tokens",
        body: "target.minimum (44px), target.default (40px), focus.width (1px), focus.offset (2px), press.opacity (0.8) and drag.threshold (4): behavioural values alongside motion and opacity. focus.width now backs every shadow.focus* token (compiled CSS unchanged) and drag.threshold drives KanbanBoard's activation distance — which gives @kinetixui/ui a new runtime dependency on @kinetixui/tokens.",
        href: "/docs/tokens",
      },
      {
        kind: "new",
        area: "components",
        title: "RTL support: KinetixDirectionProvider",
        body: "A thin wrapper over @radix-ui/react-direction, plus logical-property CSS in InputGroup, Select, NativeSelect, Dialog, Sheet, Drawer, DropdownMenu, Alert and AppBar. Radix portals default to ltr regardless of the page's dir, so converting classes alone left every portaled component mispositioned under dir=\"rtl\"; wrap your app in the provider to fix that.",
        href: "/docs/rtl",
      },
    ],
    newComponents: [{ group: "Internationalisation", slugs: ["direction-provider"] }],
  },
  {
    version: "0.12.0",
    date: "2026-09-17",
    summary: "Twelve advanced components, the largest component release so far.",
    breaking: [],
    limitations: [
      "All twelve are currently marked beta. Platform badges show today's coverage: KanbanBoard and Tour are React-only by design.",
    ],
    changes: [
      {
        kind: "new",
        area: "components",
        title: "Twelve new components",
        body: "Grouped below. Where Radix has no primitive the widget is hand-built: ColorPicker's 2D square, TreeView, and KanbanBoard's drag and drop (on @dnd-kit).",
      },
    ],
    newComponents: [
      { group: "Data & developer tools", slugs: ["data-grid", "json-viewer", "diff-viewer", "virtual-list"] },
      { group: "Productivity", slugs: ["kanban-board", "markdown-editor"] },
      { group: "Communication", slugs: ["message-bubble", "notification-center"] },
      { group: "Selection & input", slugs: ["color-picker", "multi-select"] },
      { group: "Navigation & guidance", slugs: ["tree-view", "tour"] },
    ],
  },
  {
    version: "0.11.0",
    date: "2026-09-16",
    summary: "ComparisonSlider, Marquee and PageHeader.",
    breaking: [],
    changes: [
      { kind: "new", area: "components", title: "ComparisonSlider", body: "A drag handle wiping between two stacked layers (before/after image, a redesign preview), built on Radix Slider for the drag, keyboard and ARIA behaviour." },
      { kind: "new", area: "components", title: "Marquee", body: "An auto-scrolling horizontal ticker that pauses on hover and respects prefers-reduced-motion." },
      { kind: "new", area: "components", title: "PageHeader", body: "Title, optional breadcrumb, description, action cluster and optional tabs row, closed off with a bottom border." },
    ],
    newComponents: [{ group: "Layout & display", slugs: ["comparison-slider", "marquee", "page-header"] }],
  },
  {
    version: "0.10.0",
    date: "2026-09-16",
    summary: "Banner, DescriptionList, SegmentedControl and Timeline.",
    breaking: [],
    changes: [
      { kind: "new", area: "components", title: "Banner", body: "A full-bleed, page-level notice (info / promo / maintenance), optionally dismissible with an action. Distinct from Alert (in-flow, static)." },
      { kind: "new", area: "components", title: "DescriptionList", body: "<dl> term / detail rows in the site's spec-sheet skin." },
      { kind: "new", area: "components", title: "SegmentedControl", body: "An iOS-style single-select strip — a documented preset over ToggleGroup type=\"single\"." },
      { kind: "new", area: "components", title: "Timeline", body: "Ordered events down a rail; `alternating` lays content either side of a centred rail." },
    ],
    newComponents: [{ group: "Layout & display", slugs: ["banner", "description-list", "segmented-control", "timeline"] }],
  },
  {
    version: "0.9.0",
    date: "2026-09-16",
    summary: "ButtonGroup and NativeSelect.",
    breaking: [],
    changes: [
      { kind: "new", area: "components", title: "ButtonGroup and NativeSelect", body: "ButtonGroup / ButtonGroupSeparator / ButtonGroupText, and NativeSelect / NativeSelectOption / NativeSelectOptGroup — closing gaps flagged in an audit against shadcn/ui's component matrix. NativeSelect is React-only by design (KinetixSelect already wraps each platform's own native picker)." },
    ],
    newComponents: [{ group: "Actions & input", slugs: ["button-group", "native-select"] }],
  },
  {
    version: "0.8.0",
    date: "2026-09-16",
    summary: "Empty and Kbd.",
    breaking: [],
    changes: [
      { kind: "new", area: "components", title: "Empty", body: "A composable placeholder for zero-result states (empty table, empty search, fresh workspace)." },
      { kind: "new", area: "components", title: "Kbd and KbdGroup", body: "A single keyboard key glyph, plus a wrapper for shortcut combos. Ships on all four platforms." },
    ],
    newComponents: [{ group: "Feedback & display", slugs: ["empty", "kbd"] }],
  },
  {
    version: "0.7.0",
    date: "2026-09-16",
    summary: "Motion, opacity and z-index tokens; asChild on Badge and Tag.",
    breaking: [],
    changes: [
      {
        kind: "new",
        area: "tokens",
        title: "Motion, opacity and z-index tokens",
        body: "Three new DTCG primitives — duration / easing, opacity and z-index — grounded in the values already hard-coded across the component library (duration-200/300/500/1000, ease-linear / ease-in-out, the opacity-0/50/70/100 usages, the z-10…z-50 layers).",
        href: "/docs/tokens",
      },
      {
        kind: "improved",
        area: "components",
        title: "Badge and Tag support asChild",
        body: "Both can render as a single wrapped element (<Badge asChild><a href=\"/new\">New</a></Badge>) instead of always forcing a <div> / <span>.",
      },
    ],
  },
  {
    version: "0.6.5",
    date: "2026-09-15",
    summary: "CLI reports its real version.",
    breaking: [],
    changes: [
      { kind: "fixed", area: "cli", title: "`kinetixui --version` printed a stale \"0.3.0\"", body: "The version is now read from package.json and inlined at build time, so it can't drift from a release again." },
    ],
  },
  {
    version: "0.6.4",
    date: "2026-09-15",
    summary: "React 19 toolchain and dependency upgrade.",
    breaking: [
      "Public props are unchanged, but Calendar, Chart, DataTable and ResizablePanel* were ported to react-day-picker v10, recharts v3, @tanstack/react-table v9 and react-resizable-panels v4. Anything that reaches past them into the underlying library's DOM, class names or data attributes (e.g. .day-range-start, data-panel-group-direction) may change.",
    ],
    migration:
      "If you style or query Calendar, Chart, DataTable or the Resizable components by the underlying library's class names or data attributes, re-check those selectors against the new libraries' output. Nothing changes if you only use the components' own props.",
    changes: [
      { kind: "improved", area: "components", title: "Upgrade to React 19 and current Radix, recharts, react-day-picker, @tanstack/react-table, react-resizable-panels and zod", body: "The peer range is still react >=18." },
    ],
  },
  {
    version: "0.6.3",
    date: "2026-09-09",
    summary: "Release plumbing: npm trusted publishing.",
    breaking: [],
    changes: [
      { kind: "improved", area: "release", title: "Publish via npm trusted publishing (OIDC)", body: "Each package has a trusted publisher configured on npmjs.com, replacing a long-lived NPM_TOKEN." },
    ],
  },
  {
    version: "0.6.2",
    date: "2026-09-09",
    summary: "Release plumbing: provenance-preserving publish.",
    breaking: [],
    changes: [
      { kind: "fixed", area: "release", title: "Provenance was being dropped", body: "Releases now publish with `pnpm -r publish --provenance` (a directory publish) instead of `changeset publish`, whose tarball step drops the attestation. Git tags come from `changeset git-tag`." },
    ],
  },
  {
    version: "0.6.1",
    date: "2026-09-09",
    summary: "Publishes carry npm provenance.",
    breaking: [],
    changes: [
      { kind: "security", area: "release", title: "npm provenance attestation on every publish", body: "You can verify each package was built from this repository by the release workflow." },
    ],
  },
  {
    version: "0.6.0",
    date: "2026-09-08",
    summary: "New AppBar component — a web application top bar.",
    changes: [
      {
        title: "AppBar",
        body: "AppBar + AppBarBrand / AppBarNav / AppBarLink / AppBarActions (and a useAppBar hook): a sticky bordered header with a brand slot, a row of primary nav links (active marks the current one, asChild forwards to a framework <Link>), and a trailing actions slot. Below the md breakpoint the nav collapses behind a menu toggle. NavigationBar stays the mobile back-button bar; AppBar is the desktop app shell. Ported to SwiftUI, Jetpack Compose and Flutter (native ports keep the nav visible and horizontally scrollable instead of a menu toggle).",
      },
    ],
  },
  {
    version: "0.5.1",
    date: "2026-09-08",
    summary: "Security hardening for the CLI and the chart style injection.",
    changes: [
      {
        title: "@kinetixui/cli input validation",
        body: "The CLI now validates the registry base URL (http/https only), every component / registry-dependency name, and every npm dependency spec before it reaches a fetch URL or the package manager, and refuses to write files outside the project root — a hostile registry or a checked-in kinetixui.json can no longer steer it.",
      },
      {
        title: "chart.tsx <style> sanitisation",
        body: "The one component that emits an inline <style> now strips its interpolated identifiers to [\\w-] and drops colour values carrying characters that could close the declaration, the rule, or the element.",
      },
      {
        title: "Published with npm provenance",
        body: "Releases now carry OIDC provenance attestations, and the site ships a Content-Security-Policy plus the standard hardening headers.",
      },
    ],
  },
  {
    version: "0.5.0",
    date: "2026-09-06",
    summary: "Action-blue primary set per theme; component gallery and infographic overhaul.",
    changes: [
      {
        title: "New azure token ramp — --primary is a real action blue",
        body: "The Figma navy read as near-black once pushed for contrast, so --primary / --ring / --accent-foreground now resolve to a dedicated 15-step azure ramp: #1d4ed8 on light, #60a5fa on dark, each chosen to clear WCAG AA on its own surface. Light and dark are two independent palettes. --secondary deepened to green.200 so a secondary control reads against the page.",
      },
      {
        title: "Components gallery — every card previews its component",
        body: "Portal components (dialog, sheet, menus, popover…) and near-empty ones (table, chart, image…) get a purpose-built static mock instead of a lone trigger button. Cards gain a hover lift, an accent edge, and a loading skeleton on navigation.",
      },
      {
        title: "Infographic trimmed to the visual modules",
        body: "Dropped the prose-heavy sections; the world map is now interactive — hover or focus a platform node to trace its link back to the token contract.",
      },
      {
        title: "/colors — azure ramp listed first",
        body: "Ramp notes corrected: blue is the navy surface family, azure backs the interactive tokens.",
      },
    ],
  },
  {
    version: "0.4.3",
    date: "2026-09-06",
    summary: "Data-visualisation expansion.",
    changes: [
      {
        title: "--chart-6 / --chart-7 / --chart-8",
        body: "Three more data-viz hues (light + dark, plus the chart.6/7/8 Tailwind colours) so stacked and categorical charts past five series stay distinguishable.",
      },
      {
        title: "ChartContainer states",
        body: 'Adds state ("loading" | "empty" | "error") with a shimmer / message / alert placeholder, stateMessage, and srTable — a visually-hidden data table for screen readers.',
      },
      {
        title: "+14 chart recipes, +8 infographic modules, a dotted world map",
      },
    ],
  },
  {
    version: "0.4.2",
    date: "2026-09-06",
    summary: "Chart and focus-ring accessibility.",
    changes: [
      {
        title: "Dark-mode focus ring",
        body: "--shadow-focus{,-destructive,-success,-warning} now carry a real dark set built from the dark --ring / semantic primitives. The ring went from ~1.7:1 to 8.8:1 against the dark surface. New export @kinetixui/tokens/css/extras/dark.",
      },
      {
        title: "Light --warning to WCAG AA",
        body: "Moved from the Figma orange #f97907 (2.6–2.7:1 as text) to amber.800 #7f5b21 (5.8–6.1:1). Dark --warning unchanged.",
      },
      {
        title: "Chart text alternative",
        body: 'ChartContainer renders role="img" with a label summary; redundant Recharts a11y artefacts are scrubbed from the output.',
      },
      {
        title: "NumberInput steppers get a focus-visible ring",
      },
    ],
  },
  {
    version: "0.4.1",
    date: "2026-09-06",
    summary: "Destructive colour to WCAG AA; repository move.",
    changes: [
      {
        title: "Light --destructive to WCAG AA",
        body: "Resolves to red.500 #c60a0a instead of the Figma error value #ec5047, which failed AA (3.3:1 as button text, 3.6:1 on the page). It now clears 5.6–6.1:1. Dark mode unchanged.",
      },
      {
        title: "Repository moved to github.com/zedalleys",
      },
    ],
  },
  {
    version: "0.4.0",
    date: "2026-09-06",
    summary: "Four-platform component parity.",
    changes: [
      {
        title: "SwiftUI and Flutter libraries",
        body: "packages/ui-swiftui and packages/ui-flutter join Jetpack Compose — each a 1:1 port of ~68 components on the same token contract, CI-verified per platform. Standing non-ports: Form, NavigationMenu, Combobox.",
      },
      {
        title: "Type scale wired on all four platforms",
        body: "KinetixType.swift / KinetixType.kt / app_text.dart are generated from the typography composites and consumed by the native components.",
      },
      {
        title: "The four-platform rule",
        body: "A new /docs/contributing page: a component or block isn't done until it ships on all four platforms (or is a documented non-port).",
      },
    ],
  },
  {
    version: "0.3.1",
    date: "2026-09-05",
    summary: "One shared version line.",
    changes: [
      {
        title: "@kinetixui/{cli,tokens,ui} on a single version",
        body: "Changesets fixed group — tokens and ui realigned from 0.1.0 to match the CLI. From here they always version and publish together.",
      },
    ],
  },
  {
    version: "0.3.0",
    date: "2026-09-05",
    summary: "CLI list + add --all; Jetpack Compose library.",
    changes: [
      {
        title: "CLI list + add --all",
        body: "npx @kinetixui/cli list prints every component in the registry; add --all installs all of them at once. Backed by a new registry index manifest (apps/web/public/r/registry.json).",
      },
      {
        title: "Jetpack Compose library",
        body: "packages/ui-compose — native Kinetix* composables on the token contract, one per React component, compiled in CI on every push.",
      },
    ],
  },
  {
    version: "0.2.0",
    date: "2026-09-03",
    summary: "Rebrand to KinetixUI.",
    changes: [
      { title: "Strata → KinetixUI", body: "New scope @kinetixui/*, new home kinetixui.com." },
      { title: "Input and Textarea", body: "Generated 1:1 from the design source." },
      { title: "kinetixui.com", body: "The Next.js App Router site, built on @kinetixui/ui." },
    ],
  },
  {
    version: "0.1.0",
    date: "2026-09-02",
    summary: "First public release.",
    changes: [
      {
        title: "@kinetixui/tokens",
        body: "The token contract — CSS variables (light + dark), --shadow-* / --text-* composites, a typed tokens object, and native text styles.",
      },
      {
        title: "@kinetixui/ui",
        body: "React components on the token contract (CVA + Radix + Tailwind) plus the Tailwind preset. Also installable through the shadcn registry at kinetixui.com/r/*.json.",
      },
      {
        title: "@kinetixui/cli",
        body: "A first-party install tool — kinetixui init sets up kinetixui.json, @kinetixui/cli add <name> resolves registry dependencies and writes the source into your tree.",
      },
      {
        title: "Token engine + portable registry",
        body: "DTCG source compiled to web / iOS / Android / Flutter; every component serialised to a shadcn-compatible descriptor. Button generated 1:1 from the design source.",
      },
    ],
  },
];

export type ReleaseType = "Major" | "Minor" | "Patch" | "Initial";

/** Major / Minor / Patch, by comparing a release with the one before it (the oldest is the "Initial" release). */
export function releaseTypeAt(index: number): ReleaseType {
  const cur = RELEASES[index]!.version.split(".").map(Number);
  const prev = RELEASES[index + 1]?.version.split(".").map(Number);
  if (!prev) return "Initial";
  if (cur[0] !== prev[0]) return "Major";
  if (cur[1] !== prev[1]) return "Minor";
  return "Patch";
}

/**
 * Feature releases and any patch that carries something users must know (security, accessibility or a
 * breaking change) get a full entry; other patches render compactly, and are left off the infographic.
 */
export function isNotable(index: number): boolean {
  const r = RELEASES[index]!;
  return (
    releaseTypeAt(index) !== "Patch" ||
    (r.breaking?.length ?? 0) > 0 ||
    r.changes.some((c) => c.kind === "security" || c.kind === "accessibility" || c.kind === "breaking")
  );
}

/**
 * The version the packages actually published — read from packages/ui/package.json, never from
 * RELEASES[0]. This is what froze the page at 0.6.0 for eleven releases. `scripts/check-releases.mjs`
 * (CI) fails if the top entry above doesn't match it.
 */
export const LATEST_VERSION: string = uiPackage.version;

/** GitHub links to the exhaustive, commit-level per-package changelogs. */
export const PACKAGE_CHANGELOGS: { name: string; href: string }[] = [
  { name: "@kinetixui/ui", href: "https://github.com/zedalleys/kinetixui/blob/main/packages/ui/CHANGELOG.md" },
  { name: "@kinetixui/tokens", href: "https://github.com/zedalleys/kinetixui/blob/main/packages/tokens/CHANGELOG.md" },
  { name: "@kinetixui/cli", href: "https://github.com/zedalleys/kinetixui/blob/main/packages/cli/CHANGELOG.md" },
];
