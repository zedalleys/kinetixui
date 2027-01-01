# @kinetixui/ui

## 0.30.0

### Minor Changes

- f218435: The eight chart colours are easier to tell apart, on every platform.
  
  - `chart-1` to `chart-8` have new values, except light `chart-1`. Each series keeps one hue in light and dark mode.
  - Every colour has at least 3:1 contrast with the page and card backgrounds. Light amber had 1.66:1 before.
  - Dark `chart-2` and `chart-3` were the same colours as `success` and `warning`. No series matches a status colour now.
  - Neighbouring series stay distinct for readers with red, green or blue-yellow colour blindness.
  - If you drew gains and losses with `chart-2` and `chart-4`, use `success` and `destructive` instead: those two series
    are no longer green and red.
  - Names and usage do not change. If you set your own `--chart-*` values, nothing changes for you. Charts with many
    series still need labels or a table, because colour alone cannot separate all eight for every reader.
- f218435: `DataGrid` columns can be resized by keyboard from a named handle, and without dragging.
  
  - Dragging a column's edge with a mouse works again on columns that can be reordered. The header's own
    drag-and-drop started after a few pixels and cancelled the resize, so a 60px drag moved the edge 10px.
  - The edge is now a `separator` named "Resize … column", with its width, limits and orientation. F2 on a header
    moves to it; the arrow keys resize by 10px, Shift+arrow by 50px, Home and End go to the limits, and Escape,
    Enter or F2 return to the header. The grid is still one tab stop, and Shift+arrow on the header still resizes.
  - Clicking or tapping the edge shows narrower and wider buttons (WCAG 2.2 SC 2.5.7 Dragging Movements).
  - The pointer target is 24px wide instead of 4px (SC 2.5.8 Target Size), with a thin line that shows where it is.
  - In right-to-left layouts the handle is on the column's end edge, and dragging and keys follow the direction.
  - A column can be resized to 1000px at most. Set `maxWidth` on a column to change that; a column whose `width` starts
    wider than the limit can still return to that width.
- f218435: `Metric` takes a `tone` ("positive", "negative" or "neutral"), so a falling number can be good news.
  
  `trend` still picks the arrow. The colour used to follow it, so lower churn was drawn in the error colour. Without
  `tone` nothing changes.
- f218435: `@kinetixui/ui` ships one file per component, so an app loads only the components it imports.
  
  In a Next.js 15 production build, a page with one `Button` now adds about 11 kB of gzipped JavaScript. It added
  about 299 kB before, because the package was a single file. Imports, exports and types are unchanged.
  
  - Your Tailwind `content` keeps working, whether it names `node_modules/@kinetixui/ui/dist/**/*.js` (the pattern the
    README gives) or only `dist/index.js`. The class names are now in the component files, so `dist/index.js` lists them in
    comments.
  - In the Next.js App Router, add `experimental.optimizePackageImports: ["@kinetixui/ui"]` for each page to load only
    its own components. Without it, server components share one set for the whole app.
  - The stylesheets that Drawer and Toast add at runtime are now added only when the app uses those components.

### Patch Changes

- f218435: Chart axis labels use the theme's muted colour again on Recharts 3.11, and a colour you set on an axis is kept.
  
  Recharts 3.11 writes its default grey on each label, which beat the theme and left dark-mode labels at 2.5:1 on a
  card. They are 7.3:1 now. On Recharts 3.10 the theme colour also replaced a `fill` or `stroke` you set on `<XAxis>` or
  `<YAxis>`. Your colour now wins on both.
- f218435: The two handles of a chart `<Brush>` have their own names, values and limits.
  
  Both were announced as "Min value: undefined, Max value: undefined", with a pixel position as the value. They are now
  "Range start" and "Range end", with the row each one is on, such as "Mar", and the range the arrow keys can move it
  in. An `ariaLabel` on `<Brush>` is kept as the name of both handles.
  
  The brush and the chart's `data` must be inside `<ChartContainer>` directly, not inside a component of your own.
- f218435: Chart labels, axis titles and polar axis labels follow the theme, so they are readable in light and dark.
  
  Recharts paints them in fixed greys, as low as 1.6:1 on a card. They are at least 5:1 now. Colours you set are kept.
- f218435: A pie or donut in `ChartContainer` is one tab stop instead of two.
  
  Recharts makes a pie's own group focusable as well as the chart surface. The second stop had no name and no key
  did anything on it. Arrow-key inspection is on the surface, which keeps the chart's name and still announces each
  slice. Pass `rootTabIndex={0}` to `<Pie>` to keep the extra stop.
- f218435: The show/hide button in `PasswordInput` is a 24px target instead of 16px, and shows a focus ring.
  
  The icon stays where it was. Keyboard focus used to change only the icon's colour.
- f218435: A selected `Toggle` shows a focus ring again.
  
  The selected state draws its own ring, and the pill variant zeroes it; a plain `focus-visible:ring-*`
  ties with those on specificity, so the state won on source order and a chosen toggle had no visible
  focus at all. On the component catalogue the selected filter chip measured byte-identical in PNG before
  and after real keyboard focus. Focus now uses the pattern `Checkbox`, `RadioGroup`, `Switch` and
  `SegmentedControl` already use for the same collision — an important 2px ring with an offset — and is
  drawn outside the control in every state, so focus stays distinct from selection (WCAG 2.2 SC 2.4.7
  Focus Visible).
- Updated dependencies [f218435]
  - @kinetixui/tokens@0.30.0

## 0.29.1

### Patch Changes

- 13ac0e9: The AudioPlayer demo ships its clip instead of fetching one from a third party. Both players in the
  documentation and the generated story pointed at an MP3 on `soundhelix.com`, and the website's own
  Content Security Policy is `default-src 'self'` with no `media-src`, so the browser refused the load:
  measured on a production build, both `<audio>` elements reported `readyState` 0, `networkState` 3,
  a null duration and MEDIA error 4 ("Media load rejected by URL safety check"), and pressing Play left
  the player paused at zero. The documented player could not play, on every visit. The clip is now an
  eight-second tone figure synthesised for this repository and served from `/audio/`, so it carries no
  third-party rights and no outside host, and Storybook is given the same directory. The component's
  API, props and markup are unchanged — only the demo's source and its title.
- 236aa11: `Sheet` and `Drawer` no longer lose a press made while they are closing.
  
  Both stay mounted for their exit animation, and until it ended the page behind them did not respond: the fading scrim still took the pointer, a press on the trigger reopened the surface and closed it again, and a control that did receive the press lost focus back to the trigger when the surface unmounted. Measured in Chromium, a press was swallowed for about 120ms by the Sheet and for the whole 500ms exit by the Drawer, and under reduced motion for a few frames.
  
  Now the scrim stops taking the pointer when closing starts, a press on the trigger reopens the surface with focus inside it, and a control pressed during the exit keeps its focus. An open surface still shields the page, an undisturbed close still returns focus to the trigger, and the closing panel itself still covers what is under it. The other overlays are unchanged.
  
  **No API change.** A consumer's `onPointerDownOutside` and `onCloseAutoFocus` still run first.
- 13ac0e9: A focused `CodeBlock` file tab now paints a focus ring.
  
  The header's file buttons carried `outline-none` with nothing in its place. They are keyboard tab stops — one per file, and one for the single-file header — and focusing one painted nothing: measured on the shipped docs route in Chromium 158, with real Tab presses and the focused button compared against itself unfocused, 0 of 4,278 pixels changed.
  
  They now carry `focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`, the same declaration `Tabs` triggers use. `ring-inset` matters because the `CodeBlock` root clips its header with `overflow-hidden`, and a ring on all four sides reads differently from the 2px bottom border that marks the open file, so focus stays distinguishable from which file is showing even though both draw from the accent. The repaired button changes 436 pixels when it is the open file and 596 when it is not, in light and dark. The copy button's own indicator is unchanged, and Enter and Space still switch files — those always worked; only the indicator was missing.
  
  In forced colours, where rings are dropped, the focused file button now takes a highlight outline and the others take none; before, every file button was outlined all the time.
  
  **No API change.**
- 13ac0e9: Arrow keys in a `SegmentedControl` now move the chosen segment with focus.
  
  The strip is a `radiogroup` of `radio`s, and in a radiogroup the ARIA practices have an arrow key move focus **and** check what it lands on. Radix's roving focus moves focus alone, so arrowing left the reader on a segment that was not the answer until they pressed Enter as well. Home and End behave the same way, the arrows follow the reading direction, and a disabled segment is stepped over rather than chosen. Tabbing into a strip with nothing chosen focuses the first segment and chooses nothing.
  
  **Behaviour change for consumers:** `onValueChange` now fires on an arrow press, once per movement. A handler that does expensive work per change — refetching, re-rendering a preview — will be called while the reader arrows through the strip rather than only when they commit. Nothing else changes: pointer presses, the single tab stop, the chosen segment holding that stop, and the guarantee that the control cannot be left with nothing chosen all behave as before.
  
  The keyboard model is now documented on the component's page, generated from the tests that prove it.
- 13ac0e9: `DataTable`'s pagination controls and `SidebarTrigger` no longer submit a form they are rendered inside.
  `Button` renders a native button and sets no `type`, which makes it a submit button, so paging a table of
  editable rows inside a form submitted the form, as did opening the sidebar. Both now set `type="button"`
  before the props spread, so a consumer who wants another type can still pass one. Measured at one
  submission per press before the change, none after; `Modal`'s footer buttons and `NotificationCenter`'s
  trigger were checked in the same sweep and were already safe.
- 13ac0e9: A focused `TreeView` row now paints its focus ring.
  
  `focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring` was declared on the row `div` nested inside `[role="treeitem"]`, while the treeitem itself carried `outline-none`. `:focus-visible` matches only the focused element, never a descendant of it, so the ring could not paint and the browser's own outline was suppressed: a keyboard user moving through a tree saw no indicator at all. Measured on the shipped docs route in Chromium 158, with real Tab presses and the focused row compared against itself unfocused, 0 of 13,280 pixels changed.
  
  The ring stays on the row, where it can paint over that row's own background, and is now driven from the treeitem's focus through `group` / `group-focus-visible:`. Moving the ring up onto the treeitem instead does not work: an inset box-shadow paints behind its element's descendants, so a selected row's `bg-accent` covered it and only 24 pixels changed. The repaired row changes 708 pixels in light and dark, selected or not, and 1,056 inside a scrolling container — `ring-inset` keeps the indicator inside the row's box, so a clipped tree cannot cut it off. Selection is still the filled row and focus is the ring, so the two stay distinguishable and a row that is both shows both.
  
  In forced colours, where rings are dropped, the focused row now takes a highlight outline and the others take none; before, every row was outlined all the time.
  
  **No API change.**
- @kinetixui/tokens@0.29.1

## 0.29.0

### Minor Changes

- 8f93fc0: **Carousel: arrow keys follow the axis — BREAKING for a vertical carousel.**
  
  `ArrowLeft`/`ArrowRight` drive a horizontal track, still resolved against the engine's direction so
  right-to-left is unchanged, and `ArrowUp`/`ArrowDown` drive a vertical one. A vertical carousel
  previously answered the horizontal pair and ignored the vertical pair — the exact inverse of
  `@kinetixui/angular`, which has shipped the block pair and documented it since it was written
  (`packages/ui-angular/src/lib/carousel.ts:68,352`).
  
  **What a consumer must do.** If you drive a vertical carousel with `ArrowLeft`/`ArrowRight`, move to
  `ArrowUp`/`ArrowDown`. Nothing else changes: `onKeyDown` is still composed first, so a consumer who
  handled those keys themselves is unaffected; a modifier chord (Alt/Ctrl/Meta+Arrow) still belongs to
  the browser on both axes; and a key a nested control has already handled is still not claimed, so a
  text field inside a slide keeps its caret keys.
  
  A vertical carousel's keys do not depend on the document's direction. The block axis has no
  direction to resolve — this carousel does not vary `writing-mode`, and a vertical track runs top to
  bottom — so `ArrowDown` is forward whatever `dir` says.
  
  **No existing test covered the vertical inline keys** before the browser harness this is stacked on:
  the suite passed both before and after the key change in isolation, so the behaviour this replaces
  was invisible to the tests that were supposed to protect it.

### Patch Changes

- 8f93fc0: `Carousel`'s Previous and Next no longer drop the reader's focus at either end of the track.
  
  Both controls carried a native `disabled` attribute at a non-looping end, so the press that exhausted the track disabled the very button under the reader's focus. A natively disabled element cannot hold focus: Chromium moved it to `BODY`, and the following Tab started from the document's position rather than the reader's — stepping to the last slide cost a keyboard reader their place in the page. Measured in Chromium at both endpoints, in LTR, RTL and reduced motion; jsdom reproduces neither form, which is why the guard is `scripts/react-carousel-focus.mjs` and not a unit test.
  
  At an end the control is now `aria-disabled` and refuses its own activation, the shape `@kinetixui/angular`'s carousel already documented and `NumberInput`'s step buttons already use. Focus stays on the button, Tab continues past the carousel, and the forbidden navigation is still refused. A consumer's own `onClick` now runs before the guard instead of replacing it.
  
  **No API change.** One behaviour change a consumer can see: at each end the control stays in the tab order, reachable and announced as unavailable, instead of leaving it.
- 8f93fc0: **Carousel: a reader reaches only the slides they can see, and hears where they are.**
  
  Four accessibility repairs, each bringing React into line with a contract `@kinetixui/angular` has shipped
  and documented since it was written. All four were measured as present on `main` before this change, so
  none of them is a regression in the carousel work that precedes it. **No arrow key changes meaning here**
  — the axis-aligned keys are a published behaviour change and are held out into a separate follow-up, so
  this release is a patch.
  
  - **Slides out of view are `inert`.** Previously Tab walked into every off-screen slide: with a link in
    each of five slides the tab order read `slide 1 → 2 → 3 → 4 → 5 → Previous → Next`, so a keyboard reader
    passed through four slides they could not see before reaching the buttons that would have shown them.
  - **Focus follows the view.** Focus inside a slide that leaves the view moves to the first slide now in
    view, instead of being dropped to the page when the slide it was in became inert.
  - **Each slide is named "N of M"**, unless the consumer names it.
  - **A reader's own move is announced once**, politely, from a region scoped to the carousel — "Slide 2 of
    5", naming the SELECTED slide, as `@kinetixui/angular` already does. A carousel showing several slides at
    once names the selected one rather than the visible range: the range is not final until the engine's
    physics settle, about 1.7s after the slide has visibly arrived, so a range read at any particular moment
    is a different range. Initialization, a resize, a direction flip and an autoplay plugin's tick are all
    silent; a burst of presses or a flung drag announces once, naming where the track came to rest. A press
    that turns out to be a click rather than a drag, and a press against the endpoint of a non-looping
    carousel, announce nothing and leave nothing behind for a later movement to be mistaken for the
    reader's.
  - **The region has an accessible name**, falling back to "Slides" only when the consumer has not named
    it: a consumer's own `aria-label` is kept exactly as passed, and `aria-labelledby` names the region from
    the element it points at with no `aria-label` competing. Two carousels a consumer has not named share
    the fallback, so naming them is the consumer's call. An unnamed `role="region"` is not exposed as a landmark at all, so the
    carousel could not be reached by landmark navigation.
  
  **Arrow keys are unchanged.** A vertical carousel still answers `ArrowLeft`/`ArrowRight` and still ignores
  `ArrowUp`/`ArrowDown`, which is the inverse of `@kinetixui/angular`. Aligning them would break a consumer
  who drives a vertical carousel with the horizontal pair, so it is a separate follow-up rather than part of
  an accessibility patch.
  
  No other public API changes. `CarouselItem` now renders `tabIndex={-1}`, `aria-label` and (when out of view)
  `inert`; a consumer's own `aria-label` still wins, and `tabIndex={-1}` adds no tab stop.
- 8f93fc0: `Carousel` now runs in the reading direction, so a right-to-left carousel is laid out and keyed right to left.
  
  The carousel passed its engine only `axis`, never `direction`. In a right-to-left document the track therefore still travelled left — measured in Chromium, the transforms in RTL were identical to LTR (`-336px` through `-1344px`) — so the first slide sat on the left, "Next" moved away from the reading direction, and ArrowLeft went back when it pointed at the next slide. `@kinetixui/angular`'s carousel had already documented the contract ("Horizontal slides run in the reading direction… ArrowLeft is Next") and React implemented none of it.
  
  The carousel now resolves its own direction from the rendered element — the nearest `[dir]` first, then the computed direction, which is `@kinetixui/angular`'s `isRtl` rule for rule — and passes it to the engine, so in RTL the track travels toward positive x and slide 1 sits on the right. Arrow keys are mapped through the same resolved direction (Angular's `inlineKey`): ArrowLeft advances in RTL, ArrowRight in LTR, each read at the press. A `dir` flipped on an ancestor after mount re-lays the track out, which a language switcher needs and which no resize would otherwise trigger. A vertical carousel keeps the keys it already had, and a consumer's own `opts.direction` still wins.
  
  **No API change.** Guarded by `scripts/react-carousel-direction.mjs` in a real browser, because which way a track travels is a layout question and jsdom performs no layout.
  
  The Previous and Next controls mirror with the track. Tailwind's `-left-*` and `-right-*` are physical, so once the slides ran right to left the buttons did not follow them: Previous kept the physical left and a left-pointing glyph, which put it at the end of the track it rewinds and pointed it away from the slide it shows. Both controls now take their side and their glyph from the direction the engine is running — the consumer's `opts.direction` included, which is why the side is chosen in the component rather than left to `-start-*` / `-end-*`, since those mirror on the document. A vertical carousel has no inline direction and is unchanged.
  
  **No API change.**
- 8f93fc0: A new Next.js 15 app can build with `@kinetixui/ui` again.
  
  `react-resizable-panels` 4.16.0 started importing `Activity` from React. React added it in 19.2, and the copy of React that Next.js 15 builds App Router code with does not export it. `@kinetixui/ui` accepted any 4.x from 4.14.4, so a fresh install picked up a version that could not build there. The range is now `>=4.14.4 <4.16.0`.
  
  **No API change.** A project that already has 4.16.0 or later in its lockfile will move back to a 4.15 release on its next install. The cap is temporary and will be lifted with the grouped dependency update.
- @kinetixui/tokens@0.29.0

## 0.28.1

### Patch Changes

- 4d53b21: Chart: a category axis can thin, wrap and truncate labels that do not fit, under an
  opt-in `axisLabels="adaptive"`. The default is unchanged, so no existing chart
  changes appearance unless its consumer asks for it.
- @kinetixui/tokens@0.28.1

## 0.28.0

### Minor Changes

- ac51106: Selectable indicator motion on Tabs, and reduced motion now caps delays as well as durations.
  
  `Tabs` gains a motion choice — classic, fluid or none — exported as `TABS_MOTION` and the `TabsMotion` type, with `TabsListProps` now public. Nothing is removed and the default behaviour is unchanged.
  
  The shared Tailwind preset's `prefers-reduced-motion: reduce` floor capped `animation-duration` and `transition-duration` but said nothing about the delays, so a reader who asked for less motion waited the full delay for content others saw immediately — an animation with a 700ms delay still fired `animationend` at 719ms. The floor now zeroes `animation-delay` and `transition-delay` too, which brings that case down to 13ms. Normal-motion behaviour is untouched.

### Patch Changes

- cee2fd0: `Carousel` no longer takes an arrow key that something inside a slide owns.
  
  The carousel listened for ArrowLeft and ArrowRight in the capture phase and cancelled them unconditionally, before the focused element saw the key. A text field, textarea or select inside a slide lost caret and option movement, a nested control (a slider, a radio group) that had already handled the arrow was overridden, and Alt+ArrowLeft, the browser's Back shortcut, was cancelled. The carousel now handles the key in the bubble phase, only when nothing inside has claimed it, the target is not an editing control, and no Alt, Ctrl, Meta or Shift modifier is held. A plain arrow from a button or a slide still scrolls, and a consumer's own `onKeyDown` still runs first.
  
  **No API change.**
- e44dedf: `Field` names only the description and message that exist, and an inline error is now announced.
  
  `FieldControl` set `aria-describedby="<id>-description <id>-message"` unconditionally, while both parts are optional and usually conditional (`{error && <FieldMessage/>}`). A field with neither named two ids that were not in the document, which is the resting state of every `AddressFields` row without a description. The attribute now lists an id only when its element is rendered: resolved at render time from `Field`'s own children (so server markup is already correct and hydration does not change it), and by registration after mount for a part rendered deeper than a direct child. A `FieldMessage` with nothing to say renders nothing and is not named.
  
  `FieldControl` also used to overwrite a consumer's own `aria-describedby`. It now merges: yours first, the field's parts appended.
  
  `FieldMessage` had no role, so an error that appears on blur, on submit or after an async check was announced to nobody. An `error` or `warning` is now `role="alert"` and a `success` or `info` is `role="status"`. Either can be overridden with the `role` prop.
  
  **No API change.** What a consumer may notice: a test that asserted the old fixed `aria-describedby` value, or that a `FieldMessage` had no role, will now see the corrected values.
- 260901f: The Image story's demo artwork is served from the repository instead of picsum.photos. The published story carried
  a third-party image URL, so the story rendered three blank frames wherever that host was unreachable — and in the
  docs site the same references made the Image page the only one fetching an outside subresource, which timed the
  accessibility gate's navigation out whenever the host was slow. The artwork is now three committed SVGs drawn with
  KinetixUI primitive token colours; the component's API, the demo's layout and its alt semantics are unchanged.
- 6b1c990: Progress announces the value it paints. The component destructured `value` out of its props and never passed it to the underlying primitive, so every determinate bar painted a fill while the primitive stayed indeterminate and emitted no `aria-valuenow`: a sighted reader saw progress, a screen-reader user was told there was none. The value and the maximum now reach the primitive, the painted fraction is computed from `value / max` rather than from `value` alone, and a non-finite maximum is withheld so it cannot be announced as an infinite range.
- d61228e: Removing a `Tag` chip or a `FileUpload` row keeps the keyboard, and a `MultiSelect` chip can be removed by keyboard at all.
  
  A remove button inside a chip or a row unmounts with it, so nothing held focus and the browser dropped it on `<body>`: the next Tab restarted from the top of the page, once per removal. Focus now moves to the next chip's (or row's) remove button, or the previous one when the last goes; `FileUpload` falls back to its Browse button, and `MultiSelect` back to its field. Focus moves only when the removal actually happened and left the keyboard stranded, so a handler that removes nothing, or that restores focus to an input of its own, keeps the focus it chose. Order follows the document, so it is the same in right-to-left layouts.
  
  In `MultiSelect`, Enter or Space on a chip's remove button bubbled to the field, which opened the listbox and never removed the chip, so a chip could not be removed by keyboard at all. The field now acts only on keys pressed on itself; opening with Enter, Space or the arrows is unchanged.
  
  Also: `lib/utils.ts`, which the CLI installs alongside almost every component, is now generated with the rest of the registry rather than kept by hand.
  
  **No API change.** `Tag` and the `FileUpload` rows gain `data-slot` / `data-kx-remove` attributes, which a consumer's selectors can ignore.
- 99d51ef: Keep SegmentedControl selected when its chosen segment is activated again, in controlled and uncontrolled use. Repeat activation no longer calls onValueChange with an empty string; controlled consumers can still explicitly pass value="". Public props are unchanged. Covers the behavior merged in #555; arrow-key selection work in #559 is separate.
- Updated dependencies [ac51106]
  - @kinetixui/tokens@0.28.0

## 0.27.0

### Minor Changes

- a5fab42: `Metric`'s value and trend now wrap instead of colliding, and the shared Tailwind preset carries the
  `-rem` breakpoints.
  
  **The defect.** `Metric` laid its value and trend out as `flex items-end justify-between gap-2` with
  two intrinsically-sized children. `justify-between` with two such children has no give: once the
  value and the trend together need more than the card's content box, flex has nothing left to take
  and the pair is painted outside it. Measured in a browser at 1280px, in both directions, on the
  Error-rate card of the Theme Creator's dashboard preview: `scrollWidth` 129 against `clientWidth`
  115 — the pair **14.1px past its own box**, with the gap pinned at the 8px floor, which is exactly
  how close the two read before they met. At 320px with 200% text two cards overlapped and `2,420`
  over `1.2%` rendered as the single run `2,42102%`.
  
  **The fix.** The row wraps rather than compresses, and the trend degrades one step at a time:
  `whitespace-nowrap` so a figure is never broken mid-number; the row's `flex-wrap`, which places
  items by their natural size *before* shrinking any, so a trend too wide to sit beside the value
  reaches its own line whole; and `flex-wrap` on the trend itself as the last resort, for the case
  where the trend is alone on a line narrower than it still is (a 158px card at 200% text leaves 92px
  for a 94px trend) — the figure then goes under the arrow. The trend deliberately carries no
  `shrink-0`: that holds it at its natural width and puts the overflow straight back, which was
  measured and is the defect this replaces. The gap moves from `gap-2` to `gap-x-3` / `gap-y-1`.
  
  After, across a 6-width × 2-direction × 2-text-size sweep: overflow 0 everywhere, the gap 27.89px on
  the card that used to collide, and the **minimum gap anywhere in the sweep 18.09px**.
  
  **No API change.** `MetricProps` is untouched. A `data-kx-metric-pair` attribute is added to the row
  as the handle the rendered gate measures it by; it is a marker, never a styling hook.
  
  **Why this is a minor and not a patch.** `sm-rem` (40rem), `md-rem` (48rem), `lg-rem` (64rem) and
  `xl-rem` (80rem) now live in `packages/ui/tailwind.config.ts`, which this package publishes and
  exports as `./tailwind.config`. Four new variant names a consumer can author against is **additive
  public API on a published artifact**, not an internal correction, so it takes a minor even though
  nothing existing changes meaning. `md-rem` is new in this change; the other three previously
  existed only in the website's own config, so any consumer of the preset — the repository's own
  Storybook included — generated **no rule at all** for a `sm-rem:` utility.
  
  Nothing is removed or renamed, and no existing utility changes which widths it applies at: `md-rem`
  is `48rem`, which is Tailwind's `md` for a reader who has not changed their text size.
  
  They are registered as **variants**, not as `theme.screens`, and that distinction is the whole
  point. Tailwind 3.4 emits no rule for **any** `min-*` or `max-*` variant once the screen map mixes
  units, silently: no warning, no error, the class is simply absent. Four `rem` entries beside
  Tailwind's `px` defaults are exactly that mixture. Measured on one stub carrying `max-md:hidden`,
  `min-[420px]:grid-cols-2`, `md:flex` and `sm-rem:grid-cols-2`:
  
  - as `theme.extend.screens` — `max-md:hidden` **0 rules**, `min-[420px]:grid-cols-2` **0 rules**
    (`md:flex` survives; plain responsive variants are unaffected)
  - as variants — all four emitted
  
  This had already cost something before the preset carried the breakpoints: the website's own config
  had them, and `min-[420px]:grid-cols-2` on the blocks gallery emitted **no `min-width: 420px` rule
  in the built site**, so that grid never took its two-column step. It does now. `check:breakpoints`
  is a new CI gate that compiles both halves against the published preset and carries its own
  negative control.

### Patch Changes

- f54476f: `Rating` is a radio group of real radios, which is what a rating is.
  
  It declared `role="radiogroup"` and rendered five independent `<button aria-pressed>` stars inside
  it: a group claiming one choice, holding five toggles, with nothing ever checked and no position for
  a screen reader to announce. It was also five tab stops with no arrow-key movement, where a radio
  group is one stop the arrows move within.
  
  The stars are now `<input type="radio">`s in one group per instance, named "1 star" … "5 stars", so
  the roving tab stop, arrow movement, RTL mirroring and the "3 of 5" announcement come from the
  browser rather than from code. Home and End are implemented here, because the browser does not
  provide them. `readOnly` is unchanged in appearance and honest underneath: no control, the stars
  hidden behind the group's own "Rated 3 out of 5", no tab stop.
  
  This is `kx-rating`'s contract, which Angular already stated, asserted in its unit tests, and
  recorded this component as disagreeing with. The arrow-key behaviour itself is the browser's; the
  tests here exercise it through `user-event`'s emulation of radio-group navigation, not a real
  engine, which is stated in the docs rather than claimed as browser evidence.
  
  **No API change** — `value`, `defaultValue`, `max`, `readOnly`, `size`, `onChange` and your own
  `aria-label` all behave as before, and every star keeps the classes it had, so nothing moves
  visually. **What a consumer may notice:** the markup inside the group changed from a `<button>` per
  star to a `<label>` with an `sr-only` radio, so a stylesheet or test that targeted
  `.rating button` has to target the label or the star instead. That is the reason this could be
  argued as a minor; it is released as a patch because it is a defect fix with no API change, which is
  how the equivalent Angular keyboard fix was released.
- @kinetixui/tokens@0.27.0

## 0.26.1

### Patch Changes

- c5a9554: `DatePicker`'s visible label now names the field.
  
  `label` was rendered as a bare `<label>` with no `htmlFor`, beside a trigger that carried no naming
  attribute, so the label was associated with nothing: the field's accessible name was "Select date",
  or the formatted date, and a screen reader never said which field it was. `helperText` had the same
  shape — visible, referenced by nothing — so a hint and an error message were sighted-only.
  
  The trigger's accessible name is now the label followed by the shown date, and `helperText` is its
  accessible description. `DateRangeInput` and `GuestPicker` already state this contract; this is their
  pattern rather than a new one. The open calendar is named by the same label.
  
  The label renders as a `<span>` the trigger references rather than as a `<label for>`: a `<button>`
  is labelable, so a `<label>` would work, but the name computation prefers a label element over the
  contents, which would drop the chosen date out of the name, and clicking the label would open the
  calendar. Nothing is added for a field with no label and no helper text — no attribute, and no
  reference to an element that does not exist.
  
  No API change: the same props, read correctly. `check:label-association` is a new gate — no
  component may render a `<label>` that labels nothing, and every component rendering a visible
  `label` prop must be proven by a test to put it in its control's accessible name.
- @kinetixui/tokens@0.26.1

## 0.26.0

### Minor Changes

- 5cfbb84: Status notices no longer fail AA when they sit on a muted surface.
  
  `Banner`, `Inform` and `ResultState` drew their success, warning and error text in the status colour
  itself, on that colour's own tint (`bg-success/15`, `bg-warning/15`, `bg-destructive/10`). Measured with
  `check:contrast`'s own arithmetic, a notice inside a muted panel — the tightest surface these ship on —
  was **4.20:1 for success in light**, **4.4982:1 for success in dark** and **4.28:1 for error in dark**.
  All three are below WCAG AA for body text. `information` was already correct, because it was given a
  dedicated `--on-info-container` role for exactly this reason; the other three were simply never measured
  there, and `check:contrast` gated the info pair on a muted surface while gating none of the other three.
  
  **New roles**, theme-aware in light and dark, tuned against `--muted` as the worst case:
  `--on-success-container`, `--on-warning-container`, `--on-destructive-container`. Web exposes them as
  `text-success-on-container`, `text-warning-on-container` and `text-destructive-on-container`; SwiftUI,
  Compose and Flutter as `onSuccessContainer`, `onWarningContainer` and `onDestructiveContainer`. Light
  success and dark success/error move one step along their ramp (6.26:1, 6.03:1 and 6.38:1 at the same worst
  case); warning in both modes and error in light keep the value they had, which already cleared AA, and now
  have a role of their own so a theme that moves `--warning` cannot silently take the notice text with it.
  
  Nothing else changes: the tints, borders, icons, layout and API are untouched, and the three components'
  `information` and `action` variants are byte-identical. A colour set built before these roles existed
  falls back to the plain status role on every native platform, which is what those views drew before.
  
  `check:contrast` now measures all four statuses on both the page and a muted surface, so the asymmetry
  that hid these cannot return. Because that gate reads token pairs and cannot see which utility a
  component writes, `semantic-consumption.test.ts` asserts the consumer side per status per platform.
  
  The Figma `color.semantic.*-container` tokens were measured as an alternative and rejected: they exist
  only in `color.light.json`, so in dark mode they land at 1.51–4.13:1.

### Patch Changes

- Updated dependencies [5cfbb84]
  - @kinetixui/tokens@0.26.0

## 0.25.0

### Minor Changes

- 8d50098: Add seven business components (beta, React): `AmountDisplay` (a formatted amount with a spoken sign, tone independent of sign, tabular figures and its own bidi run), `GuestPicker` (several counts in a popover of NumberInput steppers with per-type and total limits), `CountrySelect` (a searchable country combobox over a list you supply), `PhoneInput` (a calling-code select and a tel field in one left-to-right control, with a raw value and no bundled numbering data or validation), `DateRangeInput` (a start and end calendar date as ISO strings, so no time zone can move them), `TimeSlotPicker` (a radio group of time slots with unavailable and limited states and a stated time zone) and `AddressFields` (the fields of a postal address in the order and wording you supply, with autofill tokens). `Timeline` gains an optional per-item `status` with a distinct marker shape and spoken word for each, `aria-current="step"` and an optional action. `NumberInput` gains localisable stepper labels, keeps focus on a stepper at its bound (`aria-disabled` instead of `disabled`) and announces stepper changes. `Calendar` now mirrors its navigation chevrons inside `KinetixDirectionProvider` and uses logical classes. Native platforms get composition guidance; Angular is planned.
- 55176e5: Add four transactional foundations (beta, React): `ResultState` (success, error, warning, pending, info and partial outcome screens with a named status mark, reference, details and actions), `ReferenceCode` (a selectable, copyable code that announces whether the copy worked and never reports a copy that did not happen), `PriceBreakdown` (subtotal, taxes, fees, discounts, credits and total as a description list, amounts supplied formatted and mirrored under RTL) and `PassCard` (passes, tickets, permits and vouchers, rendering a supplied barcode or QR code without encoding it). Native platforms get composition guidance; Angular is planned.
- f586c12: Restyle SegmentedControl and give Tabs a travelling indicator. The segmented track is now a soft grey well with a subtle edge, and the chosen segment is filled with `foreground` (near-black in light, near-white in dark) with `background` text; under forced colours it uses the system `SelectedItem` pair, so it stays marked. Tabs draw one 2px indicator per list that travels to the chosen tab: its leading edge moves first and its trailing edge follows, so it stretches across and settles. It follows the list's direction and orientation, snaps on resize or text-size changes, and jumps straight to the new tab under reduced motion; before hydration and under forced colours each chosen tab draws its own edge as before. No API changes.

### Patch Changes

- 4980c21: `Checkbox` and `RadioGroup`: an uncontrolled `<Checkbox defaultChecked="indeterminate" />` now draws the dash. It used to draw a tick while announcing "mixed", because the glyph was chosen from the `checked` prop, which is undefined when uncontrolled; it now follows Radix's own state. Selection also runs on the motion tokens: checking, unchecking and mixed move the box's fill and border (a radio's border) over `--duration-fast` (200ms), and the tick, dash or dot fades in over the same 200ms. The hover and press halo moves on `--duration-instant` (100ms), where all of it used to run on 100ms. A checkbox's glyph leaves at once, so a box going from mixed to unchecked never shows a tick on the way out; a radio's dot fades out as the next one fades in. Semantics change at once, reduced motion lands on the same end state without moving, and the API is unchanged.
- b166fd2: Make Tabs text-first line navigation with a base rail, active underline and locally scrolling focus. Keep SegmentedControl's enclosed mode treatment, allow reflow and suppress transitions under reduced motion. Add a pill Toggle variant and decorative leadingIcon slot for filter chips.
- fe4221d: `CodeBlock` and `DiffViewer` scroll regions are now keyboard reachable while they overflow. At a phone width a long line made each one a scrollable region no keyboard could reach (axe `scrollable-region-focusable`, WCAG 2.1.1). Each now takes a tab stop only while it can actually scroll, with a visible focus ring, following the contract `Table` already holds; a `CodeBlock` showing a file is named by that file. No new props or exports. The README's minimal usage now loads all four token sheets, including `css/extras` (the focus ring) and `css/extras/dark`; the `@kinetixui/tokens` README makes the same correction.
- 010d3bf: Every text-entry field now has one shape. GuestPicker, CountrySelect, DateRangeInput, NumberInput, PhoneInput and InputOTP's end slots were rounded at `--radius-md` (8px) while Input, Textarea and Select were at 4px; they all take `--radius-field` now, and Input, Textarea, Select, NativeSelect, InputGroup and MultiSelect read the role token too, so a theme that overrides `--radius-field` reshapes every field. The picker triggers (GuestPicker, CountrySelect, DateRangeInput) are 46px like Input instead of 44px. DatePicker's trigger is a field rather than an Outline button: a 3:1 `muted-foreground` edge where the button's was 2.2:1, the `action` focus edge, and `aria-invalid` when `error` is set. MarkdownEditor's shell takes the field edge and draws the focus ring while its textarea has focus; before, it had no focus indicator. Angular: `kx-input` focuses with the `action` edge its contract names (it used `ring`), is 46px like the other fields, and `kx-input-otp`'s end slots take `--radius-field`.
- acfe95a: Day buttons and tree items now say what they show (WCAG 2.5.3, Label in Name). A `Calendar` day button's accessible name starts with the number on it, then the full date: "1, Sunday, March 1st, 2026" rather than "Sunday, March 1st, 2026", which never contained the visible "1", so a speech-input user could not name it. The number comes from the same `formatDay` that renders the button, so the two agree in every locale and numbering system; "Today" and "selected" are kept, and a `labels.labelDayButton` you pass is used unchanged. `DateRangeInput` inherits this. A `TreeItem`'s element now holds only its own row, and an expanded item owns its children's `role="group"` through `aria-owns` as the next sibling (the APG navigation tree structure), so an expanded item's visible text is its label alone. Keyboard behaviour is unchanged, and clicking a nested item now selects that item rather than also selecting its parent. Your `className` and the disabled styling sit on the item's new `role="none"` wrapper, so a styled or disabled item still lays out and dims its subtree as before; a `ref` still points at the `treeitem`.
- b2b97ea: Sheet: add `side="start"` and `side="end"`, which follow the reading direction, scroll side panels whose content is taller than the viewport, and add `closeLabel` to name the built-in close button. CommandDialog: add a `title` (the dialog was unnamed), an optional `description`, a `trigger` so focus returns to the opener on close, and `commandProps` for the inner Command; anchor it near the top so filtering no longer moves the search field. Export the `CommandProps` type.
- 04237e3: Slider draws one thumb per value. A range such as `defaultValue={[20, 80]}` used to render a single thumb, so every value after the first had no handle to drag, focus or read. With more than one value, `aria-label`/`aria-labelledby` now name the root as a `role="group"` and each thumb keeps its position's name ("Minimum"/"Maximum", or "Value 1 of 3"); `aria-valuetext` applies to a single-thumb Slider only. Single-value Sliders are unchanged. An uncontrolled Slider keeps the thumb count of its first `defaultValue`, as Radix does; a controlled one follows `value` as it grows or shrinks.
- 5391485: Slider: a disabled Slider is now announced and drawn as disabled. The thumb (the element with `role="slider"`) carries `aria-disabled`, which Radix put only on the role-less root, and the disabled look keys on `data-disabled` (dimmed root, not-allowed cursor) instead of `disabled:` utilities that never matched a span. `aria-valuetext` passed to the Slider now reaches the thumb, so a caller can give a value its spoken form.
- 984792b: Switch: carry its own reduced-motion form (`motion-reduce:transition-none`) so a registry install, which has no preset floor, no longer slides the thumb for a reduced-motion reader; and draw the thumb in `CanvasText` (`GrayText` when disabled) under forced colours, where it used to vanish into its track so on and off looked the same. Timing is unchanged: the thumb, track and halo stay on `instant` (100ms, `selection-control`).
- dcda82a: `Toggle` and `ToggleGroup`: selection and pointer feedback now run on the motion tokens. Choosing or releasing an item moves its background, text and border colour over `--duration-fast` (200ms), where it used to run on Tailwind's untokenised 150ms. Hover and press are a separate state layer (the same 8% and 14% `foreground` as Checkbox, Radio and Switch) on `--duration-instant` (100ms), so hover no longer changes the background colour. Hover only applies on devices that can hover, so a tap on a touch screen no longer leaves it stuck. Under forced colours (Windows contrast themes) the chosen item now uses the system's `Highlight` / `HighlightText`; before, on and off looked the same in every variant. `ToggleGroup` wraps its items instead of overflowing a narrow screen. Semantics change at once, reduced motion lands on the same colours without moving, and the API is unchanged.
- Updated dependencies [847d3a5]
  - @kinetixui/tokens@0.25.0

## 0.24.0

### Minor Changes

- 882b78c: Colour and theming correctness. One theme now means one thing in the preview, the CSS and every native export.
  
  - **`primary` pins cascade.** Pinning `primary`, `primary-foreground` or `ring` in Create's Advanced panel moves `action`, `action-foreground`, `link` and `focus` with it, in light and dark, as the token source's own aliases already said. Previously the web CSS followed, the preview did not, and the SwiftUI, Compose and Flutter exports kept the shipped blue. A role pinned on its own still wins; hover and pressed are regenerated.
  - **New role `scrim`** (black 40% light, 60% dark): the backdrop behind Dialog, Alert dialog, Sheet, Drawer, the command menu, Tour and Angular `<dialog>` (`bg-scrim`, `--scrim`), and Sheet, Dialog and Sidebar on SwiftUI and Flutter, Sheet and Sidebar on Compose. React previously used `foreground` at 40%, which lightened the page in dark mode.
  - **New role `on-info-container`**: text on a tinted info container. Web `text-info-on-container` already existed; Banner and Inform now read it on SwiftUI, Compose and Flutter (4.19:1 -> 6.47:1 in light).
  - **Status focus rings follow their roles.** `shadow-focus-destructive`, `-success` and `-warning` read `--destructive`, `--success` and `--warning`. The light destructive ring changes from `#ec5047` to the role `#c60a0a` (3.62:1 -> 6.09:1 on the page).
  - **NavigationMenu trigger** draws a `ring-ring` focus ring (its only cue was a 1.08:1 background change).
  - `modal.tsx` uses `shadow-xl` instead of an equal literal.
  
  Native integrators: `KinetixColors` gains `onInfoContainer` and `scrim`.
  
  - **SwiftUI and Flutter**: optional parameters with defaults, so every existing theme compiles unchanged. Swift lets a defaulted parameter be omitted and Dart's are named, so neither platform's call sites move.
  - **Compose**: two defaulted parameters on the `KinetixColors` data class, before `chart`, which stays last because the Create exporter emits the chart list last and `compose.test.ts` reads the data class to hold the two in step. Named-argument callers are unaffected, which is every call site in and out of this repository — a 35-field colour set is not written positionally. Positional callers, `componentN()` destructuring and JVM **binary** compatibility are not preserved: the primary constructor and the generated `copy` gain parameters, so anything compiled against an earlier build needs recompiling. No placement could have kept binary compatibility; this one is taken deliberately rather than worked around.
  - **Semver consequence in this repository**: none for the versioned packages. Changesets version the npm packages, and this change does not alter the public surface of `@kinetixui/tokens`, `@kinetixui/ui` or `@kinetixui/angular` beyond the two new roles already described. `com.kinetixui:ui-compose` has never been released (`platform-parity.json`: `published: false`; `publish-compose.yml` is manual-dispatch and defaults to a dry run), so no consumer is compiled against the old signature and there is no version to break. The fields are present from its first publication, with no migration step.
  - `pnpm check:compose-api` now snapshots that parameter list to `packages/ui-compose/colors-api.json` and holds `chart` last, so the next role cannot arrive without the diff saying so and without this consequence being restated.
- de94621: Give Collapsible the disclosure motion it shipped without, and put Accordion's timing back under the tokens.
  
  `Collapsible` was three Radix primitives re-exported untouched. Its content appeared and vanished in
  a single frame while `Accordion` — the same disclosure gesture on a sibling primitive — animated its
  height. Measured in a browser before this change, the content went 0px to 84px with no animation at
  all, against the accordion's 0px → 24.64px → 36px over 200ms. Disclosure is the case where motion
  carries meaning rather than decorating it: content growing out of the trigger is what says it belongs
  to the control you just pressed and where it will go when you press it again.
  
  `CollapsibleContent` is now wrapped rather than re-exported, so it carries `overflow-hidden` and the
  open/closed animation and merges a caller's `className` the way every other component here does. The
  props, the ref and the data attributes are still the primitive's own.
  
  **Accordion's timing was hard-coded.** `0.2s ease-out` happened to equal `--duration-fast` and to be
  the same curve as `--easing-enter`, so the values were right and the provenance was not: changing the
  token would have moved every other transition in the system and left disclosure behind. Both
  disclosure animations now read the tokens, and use the directional pair those easings exist for —
  opening decelerates, closing accelerates. Nothing moves at a different speed than before.
  
  The preset gains `animate-collapsible-down` / `animate-collapsible-up` and the keyframes behind them,
  which is additive and the reason this is a minor rather than a patch. `caret-blink` and `typing-dot`
  deliberately keep their literal timings: they are looping affordances rather than state transitions,
  and retiming them to the nearest token would change how they look to buy a consistency nobody asked
  for.
  
  **What a consumer sees.** A Collapsible that previously snapped now takes 200ms to open and close,
  and its content is clipped while it does. Under `prefers-reduced-motion` it lands instantly on the
  same end state, as it did before. Nothing else in the catalogue changes: Accordion renders
  identically, and no other component's timing moved.
- 6ef6f20: Icon contract: a replaceable dismiss icon and correct direction.
  
  `Banner` and `Inform` take a `dismissIcon` (any `ReactNode`). The button keeps its "Dismiss" name and sizes the icon to 14px, so your own icon needs neither. Leaving it out keeps lucide's `X`.
  
  Directional icons now turn around in right-to-left layouts: `NavigationBar`'s back chevron, `Pagination`'s previous and next, the `Breadcrumb` separator, and the collapsed `TreeView` and `JsonViewer` chevrons. An expanded disclosure only rotates, and close, check and accordion icons do not mirror.
  
  `@kinetixui/angular`: an icon projected into `[kxDismissIcon]` or `[kxCopyIcon]` is now sized by the slot. Before, a projected `<svg>` with no width rendered at the browser default of 300x150.
- 93f21e7: Wire the unreachable motion tokens, and give every component a reduced-motion floor.
  
  Four motion tokens were defined in `tokens/primitives/motion.json` and emitted into `globals.css`,
  but never mapped in the Tailwind preset, so no class could reach them: `--duration-instant` and the
  `--easing-enter` / `--easing-exit` / `--easing-emphasized` trio. The preset now exposes them as
  `duration-instant`, `ease-enter`, `ease-exit` and `ease-emphasized`, added alongside Tailwind's own
  scales rather than replacing them. Directional easing is the point of the enter/exit pair — a
  surface that opens should decelerate and one that closes should accelerate — and until now you
  could not say that in a utility.
  
  The preset also emits a `prefers-reduced-motion: reduce` base layer. This package ships no CSS of
  its own, so the preset is the only place a library-wide guarantee can live, and it was missing:
  `tailwindcss-animate` emits no reduced-motion rule, so every `animate-in` / `animate-out` on Dialog,
  Sheet, Popover, Dropdown, Tooltip and the rest ran at full motion in a consumer's app no matter what
  the operating system asked for. The rule shortens durations to `0.01ms` rather than removing motion,
  which is the safety property: the end state still arrives, so a Switch thumb is still translated and
  a checked box is still checked, and Radix still gets the `animationend` it unmounts overlays on.
  `animation: none` would strand those overlays in the tree.
  
  Twenty components were then moved off untokenised values onto the scale — overlays adopt a
  consistent open/close pairing (`duration-fast ease-enter` in, `duration-instant ease-exit` out), and
  press-feedback controls adopt `duration-instant`. Several `transition-all` declarations were
  narrowed to the properties that actually animate, so a transition no longer fires on layout and
  paint properties it was never meant to touch. `Tour` additionally checks the preference in
  JavaScript before calling `scrollIntoView`, because an explicit `behavior: "smooth"` overrides the
  CSS `scroll-behavior` the base layer sets.
  
  Consumers inherit the base layer by extending the preset; no configuration or migration is needed.
- 476f316: Establish the surface model, and give Card a finished resting state and an opt-in interactive contract.
  
  **New token: `surface-grouped`.** The grouped section raised content sits on — a settings group, a dashboard
  region. Light is the grey of `muted` (`#f6f6f6`); dark is `blue.850` (`#081219`), between the page and
  `card`. It is its own role because dark `muted` is lighter than `card`, so a card placed on a `muted`
  section read as recessed in dark mode. Emitted to every platform output (`--surface-grouped`,
  `KinetixColors.surfaceGrouped`, `color_surface_grouped`, `KinetixColorScheme.surfaceGrouped`) and mapped in
  the Tailwind preset as `bg-surface-grouped`. `muted-foreground` clears AA on it in both themes (4.79:1 / 8.48:1).
  
  **Card looks raised without a heavy stroke.** Its edge is now `--border` at half strength, so it no longer
  draws the same line as the inputs and buttons inside it, and it rests on the `md` step of the elevation
  ladder instead of `sm`, whose 5% shadow did not visibly render. Both stay on tokens, so Create's surface
  treatments still apply. Visual change only; no class a consumer passes is overridden. `.kx-card` in
  `@kinetixui/angular` takes the same resting treatment.
  
  **`Card` gains `asChild`.** A Card stays static by default — no hover, no pointer cursor. Rendered as an
  `<a href>` or `<button>` through `asChild`, it takes interactive states keyed on that element: hover (on
  pointers that can hover) strengthens the edge and lifts to `lg`; pressed drops to `sm` with a `muted` wash;
  `aria-pressed="true"` or `aria-current` draws a 2px `--primary` edge; keyboard focus shows the shared
  `shadow-focus` ring above every other state. The hover elevation transitions over `duration-fast` and is
  removed under `prefers-reduced-motion`. `CardProps` is exported. Additive; existing usage is unchanged in API.
- aff358a: Make the type scale follow the reader's text size, on every platform.
  
  A font size in `px` does not respond when someone raises their browser's default text size, so the
  KinetixUI type scale could not be made bigger. Measured across all 206 Storybook stories before this
  change: **1,357 rendered elements** carrying a type-scale class, across 115 stories and 13 of the 16
  steps, every one of them unchanged at 200% text. Components that mixed `text-body-md` with Tailwind's
  own `text-sm` showed the inconsistency directly — one half of a page doubled and the other did not.
  
  **The canonical tokens were never wrong.** `tokens/primitives/typography.json` stores plain unit-less
  numbers, which is the right thing for a source that feeds five platforms. `px` was added by a transform
  that appended it to every `$type: dimension` token, so a font size was treated exactly like a border
  width. The split now happens at the transform instead, and each platform says what scalable means in
  its own terms:
  
  - **Web** — `fontSize.*` and `lineHeight.*` are emitted in `rem`; every other dimension stays `px`.
    `--font-size-body-md: 14px` → `0.875rem`, `--text-body-md: 400 14px/20px …` → `400 0.875rem/1.25rem …`.
  - **Android resources** — unchanged, and deliberately so. `dp` looks like the Android spelling of the px
    problem and is not: the Compose code reads these as `dimensionResource(id).value.sp`, and
    `dimensionResource` already divides out density after `getDimension()` has applied the font scale to an
    `sp` resource — so emitting `sp` here would apply the scale twice and render 14sp at roughly 56px
    instead of 28 at a 2x font scale. With `dp` the scale is applied exactly once, by the `.sp` at the point
    of use. This was changed to `sp` during review and reverted when that was measured.
  - **SwiftUI** — `Font.custom(_:size:)` → `Font.custom(_:size:relativeTo:)`. The two-argument form is a
    fixed size that opts out of Dynamic Type entirely; the three-argument form keeps the designed size at
    the default setting and scales from there. The text style per step is chosen by nearest default point
    size, so it is derived from the scale rather than hand-assigned.
  - **Compose and Flutter** were already correct (`.sp`, and `TextStyle` under `TextScaler`) and their
    generated output is byte-identical after this change.
  
  **Default appearance is unchanged.** Every conversion is exact, because the scale is all sixteenths:
  14 → `0.875rem`, 11 → `0.6875rem`, 57 → `3.5625rem`. At the default 16px root every step computes to
  the pixel size it always did, and measured rendered dimensions are identical — delta 0.0px across the
  representative components. Letter-spacing deliberately stays in `px`: it is an optical constant rather
  than a size the reader asked to change, the primitive tokens are shared across steps so there is no one
  font size to make it relative to, and at 0.1–0.5px scaling it would not be legible.
  
  **Why minor, and what is observable.** No token is renamed or removed and nothing rendered moves at the
  default setting, but the *value representation* changes and that is visible to anyone reading tokens
  directly: `tokens.fontSize["body-md"]` is now `"0.875rem"` rather than `"14px"`, so code that does
  `parseInt(...)` on it gets `0.875`. The same applies to `--font-size-*` / `--line-height-*` in
  `globals.css`. The native artifacts are unchanged. `@kinetixui/tokens` is Beta
  and documents that pre-1.0 it carries no compatibility guarantee, and in `0.y.z` semver a change of this
  kind is expressed as a minor — the same call the reduced-motion base layer took for the same reason.
  If you consume the token values as strings, check any arithmetic you do on them.
  
  `Select`'s value also now wraps instead of being clamped to one line, and the value span gains `min-w-0`
  with `overflow-wrap: anywhere` so a value with no break opportunity — an identifier, a URL with no
  separators — breaks instead of overflowing the trigger and pushing the chevron out of it. `line-clamp-1` was invisible while
  the text could not grow; once it could, the span needed 80px and was given 40, with a computed
  `text-overflow` of `clip` rather than `ellipsis` — so "Select a fruit" rendered as "Select a" with
  nothing to say the rest existed. The trigger's `min-h` was always meant to absorb this.

### Patch Changes

- 7ea47f0: Composite fields get the text-entry state contract (TOKENS.md, "Composite fields"): InputGroup, NumberInput,
  MultiSelect and InputOTP in React, and `kx-number-input` and `kx-password-input` in Angular.
  
  **The edge.** Each wrapper is one field. Its edge was `--input`, measured at 2.21:1 (light) and 2.44:1 (dark) on
  a card, below the 3:1 SC 1.4.11 asks of the only thing marking where an empty field is. It is now
  `--muted-foreground` at 80%, as on Input: 3.41:1 and 5.40:1. Internal dividers (InputGroupButton, NumberInput's
  steppers) stay `--input`, deliberately quieter than the field's edge.
  
  **States.** Hover steps the edge to full `--muted-foreground`, never over focus, invalid, read-only or disabled.
  Focusing the input draws the field's focus ring on the wrapper; focusing a button inside the field (InputGroupButton,
  a NumberInput stepper, Angular's reveal toggle) draws only that button's inset ring, where before both lit at
  once. `aria-invalid="true"` now gives NumberInput, MultiSelect and InputOTP a destructive edge (they had no invalid
  state), kept under the pointer and focus. Read-only InputGroup and NumberInput get the inset `--muted` fill, and a
  read-only NumberInput's steppers are disabled: they used to change the value.
  
  **Shape.** MultiSelect takes the field radius (`rounded-sm`) and its placeholder the field's `body-md`. NumberInput
  is sized by its input's padding instead of a fixed `h-10`, so it matches Input and InputGroup (46px) in a row.
  InputOTP's slots drop `shadow-sm`.
  
  **Angular API.** `kx-number-input` and `kx-password-input` gain `aria-invalid` and `aria-describedby` inputs,
  forwarded to the inner input. Before, neither could be marked invalid or tied to its error text accessibly.
  
  Verified on rendered pixels by the new `check:composite-visual` (React + Angular, light and dark): 64 contract
  failures on main before this change, 0 after. Angular remains Preview.
- 74688da: Fix the form family under RTL, and give MultiSelect the arrow key that opens it.
  
  **InputOTP was broken in every RTL locale.** The slots are a flex row, so `dir="rtl"` reverses them and the
  first slot moves to the right-hand end — but their divider, their outer border and their two rounded corners
  were physical. Measured in Chromium at `dir="rtl"`, with six slots: both rounded corners sat on the group's
  *inner* edges, the divider after the first slot doubled to 2px, and the outer edge at the far end had no
  border at all. The slot now uses `border-e`, `first:border-s`, `first:rounded-s-md` and `last:rounded-e-md`,
  and measures as the exact mirror of LTR in either direction.
  
  **MultiSelect, and the Command and Tag it composes.** The "Create …" row was `text-left`, `CommandInput`'s
  magnifier was `mr-2` — a gap on the far side of the icon and none between it and the field — and `Tag`'s
  remove control was nudged with `-mr-0.5 ml-0.5`, toward the right-hand edge of a chip whose end is on the
  left. All four are now logical. `CommandShortcut` moves from `ml-auto` to `ms-auto` at the same time, so a
  shortcut in a Command list sits at the inline end.
  
  **MultiSelect did not open on Down Arrow.** WAI-ARIA's combobox pattern lists it as a way to open the popup
  and it is the first thing a keyboard user tries; the handler recognised only Enter and Space, so both
  vertical arrows did nothing at all. They now open the list, which Enter and Space already did.
  
  Patch rather than minor: no API is added, removed or renamed, nothing new is available to adopt, and each
  change corrects behaviour that was already wrong. Upgrading changes how these controls render in an RTL
  locale and adds a key that should always have worked, and changes nothing in an LTR app.
  
  One packaging note: the build now writes `dist/kx-src-hash.json`, a hash of the source the artifact was
  built from. It is inert at runtime — nothing imports it — and exists so the repository's browser checks can
  refuse to measure a `dist` that no longer matches its source.
- ded4054: Fix five accessibility defects on IoT surfaces: contrast on tinted cards, and duplicate landmark names.
  
  A real-browser axe pass over the IoT stories found nine colour-contrast failures and two duplicated
  navigation landmarks. Both are genuine WCAG failures, not false positives, and both predate the pull
  request that surfaced them.
  
  **Contrast.** `--muted-foreground` is tuned against `--background` and `--muted`, where it clears AA
  at 5.17:1. IoT device, group and activity cards tint their surface to carry state, and a 10% tint
  spends the whole margin: secondary text landed at 4.43:1 on `bg-primary/10` and 4.33:1 on
  `bg-destructive/10`, under the 4.5:1 that WCAG 1.4.3 requires. The token itself is not wrong —
  `neutral.600` is a published Figma value — so the fix is a new semantic token for the surfaces that
  tint, `--semantic-muted-on-container`, exposed as `text-muted-on-container`. This follows
  `--semantic-on-info-container`, which exists for the same reason on `bg-info/10`. It clears AA on
  every tint those cards use, worst case 4.79:1, and stays visibly lighter than `--foreground` so the
  type hierarchy is unchanged. Dark mode needed no new value and reuses `--muted-foreground`: a tint
  lightens a dark surface away from its text rather than toward it, so dark was already at 6.9–8.4:1.
  
  `DeviceControlCard`, `DeviceGroupCard`, `DeviceIdentity` and `ActivityTimeline` now use it for the
  text that sits on those surfaces. Nothing is restyled beyond the colour of that text.
  
  **Landmarks.** `SpaceBreadcrumb` named its `<nav>` "Location" for every instance, so a screen
  listing several places produced several identically-named navigation landmarks — which is no more
  useful than none when picking one from a landmark list. The accessible name now defaults to
  `Location: <current place>`, taken from the last item in `path`, and remains overridable with
  `label`. A breadcrumb rendered without a path still falls back to "Location".
  
  Patch rather than minor: the new token and utility exist only to carry the correction. Nothing is
  removed or renamed, no consumer has to adopt anything, and upgrading changes what was already wrong
  rather than adding capability to take up.
- 8ecbad9: Update lucide-react to ^1.48.0.
- 6b1be4e: Motion correctness. `Spinner` and the `FileUpload` loader now rest as a static ring under `prefers-reduced-motion` instead of carrying a "slow to three seconds" class the reduced-motion floor made dead; the ring keeps its `role="status"` name and survives forced colours (the open side is `Canvas`, since forced colours closes a transparent border). `InputOTP`'s caret states its reduced form explicitly. `@kinetixui/iot` swaps CSS-default `ease-out` for the `ease-enter` token (the identical curve) and `pairing-method-picker`'s `transition-all` for the three properties that change.
- 3eaf2c3: Overlays now open with the direction of the section that opened them.
  
  `KinetixDirectionProvider` used to direct only what rendered inside it. Overlays portal to `<body>`, so a
  Dialog, Sheet, Popover or Tooltip opened from an RTL section inherited `<html dir>` instead and rendered LTR
  (Select, DropdownMenu and Menubar were already right, because Radix stamps `dir` on them). The provider now
  also owns a `<div dir>` under `<body>`, and every overlay in the library portals into it: Dialog, AlertDialog,
  Modal, Sheet, Drawer, Popover, Tooltip, DatePicker, MultiSelect, Select, DropdownMenu, ContextMenu, Menubar
  and Tour. Nothing changes without a provider, or when direction is set only on `<html>`: overlays still portal
  to `<body>` and inherit it. Nested providers work, the nearest one wins, and an explicit `container` on a
  portal still wins over both.
  
  New: `useKinetixPortalContainer()` returns the host, for a custom portal that should follow the same rule.
  
  The documentation site's preview direction control relied on a workaround for this: it wrote `<html dir>`,
  mirroring the whole site from one demo. It is now scoped to the preview.
- 6aadc97: Fix three overlay defects found by scanning and measuring the surfaces while they were open.
  
  **Popover shipped an unnamed dialog.** Radix gives `PopoverContent` `role="dialog"`, and nothing named it,
  so a screen reader announced the single word "dialog" — WCAG 4.1.2, on every Popover in the library. There
  is now a fallback accessible name. It is only a fallback: an `aria-label` you pass wins, and
  `aria-labelledby` suppresses it entirely so a heading you point at is not shadowed. Naming your own
  popover is still better than the fallback, which says what kind of thing opened and nothing about what is
  in it.
  
  **Drawer left focus on its trigger.** Measured in Chromium with the drawer open: focus was still on the
  button, which by then sits inside a subtree the drawer marks `aria-hidden` — so a screen-reader user was
  left on an element their software had just been told does not exist. The panel now takes focus on open.
  The panel itself, not the first control inside it: `vaul` suppresses auto-focus deliberately so that a
  drawer containing a text field does not summon a mobile keyboard, and a container opens no keyboard while
  still giving the screen reader the drawer's heading to announce.
  
  **Popover, the three menus and Tooltip could grow wider than the window.** At 390px with the reader's
  default font size doubled the popover measured 576px — `w-72` is `rem`, so it doubles with the text — and
  the context menu 416px, pushing the page 186px sideways. Each surface is now capped with
  `max-w-[var(--radix-popper-available-width)]`, which is Radix's own measurement of the space it has rather
  than a viewport guess, and binds only when the surface would otherwise overflow.
  
  The cap alone was not enough, which is worth knowing if you have written one yourself: `min-width` beats
  `max-width` in CSS, and the menus carried a `rem` minimum. At 2x text `min-w-[8rem]` is 256px, so the
  context menu stayed 256px wide against a cap that had correctly resolved to 193px, with its right edge
  63px past the window and those items unreachable. The three menus' minimums now yield —
  `min-w-[min(8rem,var(--radix-popper-available-width))]` — keeping the comfortable width wherever there is
  room for it.
  
  **Both fixes compose with your own props.** The Popover name and the Drawer's focus entry were each set
  *before* the trailing `{...props}` spread, which meant the most ordinary call site undid them. Passing an
  optional name the usual way, `aria-label={maybe}` with `maybe` undefined, spread that undefined back over
  the fallback and deleted the attribute, so the unnamed dialog returned. Passing any `onOpenAutoFocus` to
  `DrawerContent` — even one that only logs — replaced the handler that moves focus, and since `vaul`
  suppresses auto-focus otherwise, focus was left on the hidden trigger again. Both props are now handled
  explicitly instead of being read back off the spread: your `aria-label` and `aria-labelledby` still win,
  your `onOpenAutoFocus` is still called, and calling `preventDefault` in it is how you take focus
  placement over yourself.
  
  Patch rather than minor: no API is added, removed or renamed, and nothing new is available to adopt. Each
  change corrects behaviour that was already wrong — an upgrade names a dialog that had no name, moves focus
  somewhere reachable, and keeps a surface inside the window at large text; in a desktop LTR app at the
  default font size it changes nothing.
  
  The `ContextMenu` example in the component registry also gets a responsive trigger (`w-full max-w-64`
  instead of `w-64`), so copying it into an app does not produce a box wider than a phone at 200% text.
- e367937: Update react-resizable-panels to ^4.13.3.
- 7de2a49: Mirror the rest of the overlay family under `dir="rtl"`.
  
  Slice 1 of the RTL conversion took Dialog, Sheet, Drawer, DropdownMenu and Select onto logical
  properties and stopped there, which left an app in Arabic or Hebrew with half a mirrored overlay set:
  open a Dialog and it reads correctly, open the ContextMenu behind it and the inset indent, the
  check gutter and the keyboard shortcut all sit on the wrong side.
  
  `ContextMenu` and `Menubar` now indent inset items with `ps-8`, place the check and radio gutter at
  `start-2`, push shortcuts with `ms-auto`, and mirror the submenu chevron with `rtl:-scale-x-100`.
  `AlertDialog` aligns its header with `sm:text-start`. `NavigationMenu` spaces its disclosure chevron
  with `ms-1` and anchors both panels at `start-0`.
  
  Two deliberate non-conversions, marked `// rtl-ok` with their reason rather than silently left:
  the `left-1/2` centring trick in `AlertDialog` and `Modal` is direction-agnostic by construction, and
  `Popover` and `Tooltip` keep their physical `data-[side=…]:slide-in-from-…` pairs because Radix has
  already resolved `data-side` to a physical side after flipping for direction and collisions — a
  logical class there would invert the animation under RTL and throw the surface the wrong way.
  
  `check-rtl.mjs` proves no physical class is left behind; it cannot prove the replacement is the right
  one or that the Radix primitive flips, which is the failure the first slice spent a pass discovering.
  `components-rtl.test.tsx` covers that half, asserting the rendered classes and the
  direction-dependent key handling. The conversion ratchet drops from 29 pending files to 22.
- f9ccf75: Selection controls get one state contract (TOKENS.md, "Selection controls"), in React and Angular.
  
  - **Checkbox and RadioGroup:** the unchecked edge is now `--muted-foreground`, so the control itself clears SC 1.4.11's 3:1 (it was `--input`, 2.2:1). The invalid state now renders in React: `aria-invalid:` is not a Tailwind 3 variant, so `aria-invalid="true"` used to change nothing on screen; it is now a `--destructive` edge (and fill when checked) that hover does not erase.
  - **Checkbox, RadioGroup, Switch:** hover draws a `--foreground` state layer (8%) around the control and press deepens it (14%); the focus ring can no longer be covered by either; disabled controls do not respond.
  - **SegmentedControl:** the track is `--surface-grouped` and the chosen segment is a small raised surface (`--card`, half-strength `--border` edge, `sm` depth). In dark mode the chosen segment used to sit below its track. An unchosen segment now answers hover and press.
  - **Angular:** the same contract in `styles.css` for `kx-checkbox`, `kx-radio`, `kx-switch` and `kx-segmented-control`, and the checkbox and switch transitions (including the thumb) now stop under `prefers-reduced-motion`. The README's component count, list and symbol count are corrected (43 components, 94 symbols).
  
  No props, exports or tokens were added or removed.
- 6d5c32e: Fix two defects in the selection controls: the Switch thumb under RTL, and controls that did not grow with the reader's text.
  
  **Switch, under `dir="rtl"`.** The thumb's travel used `translate-x`, which is physical. In an RTL locale the
  thumb correctly starts against the right edge — that is the start — and then moved further right: measured in
  Chromium, its left edge went from 26px to 50px on a 48px track. A switch turned on rendered as a filled pill
  with no thumb visible in it at all. It now mirrors with `rtl:data-[state=checked]:-translate-x-6`, travelling
  26px → 2px, the mirror image of the LTR 2px → 26px.
  
  **Checkbox and RadioGroupItem, at large text.** Both were sized `size-[18px]`. A reader who raises their
  browser's default font size scales `rem` and not `px`, so at 200% their labels doubled and the controls did
  not — 18×18 before and after, halving the control relative to its own text and taking its touch target with
  it, below the 24px WCAG 2.5.8 minimum. Both are now `size-[1.125rem]`: identical at the default font size,
  and scaling from there. Switch, Toggle and ToggleGroup were already rem-based and are unchanged.
  
  Patch rather than minor: no API is added, removed or renamed, and no consumer has to adopt anything. Both
  changes correct behaviour that was already wrong — an upgrade changes what a control does at a text size or
  in a direction where it was previously broken, and changes nothing otherwise.
- fca1e21: Make a table that scrolls reachable by keyboard.
  
  `Table` renders its own scroll container — `<div class="relative w-full overflow-auto">` — around the
  `<table>`. A container that scrolls and has no tab stop cannot be reached without a mouse, so a reader
  using a keyboard could see the first few columns of a wide table and had no way to get to the rest.
  That is WCAG 2.1.1, and axe reports it as `scrollable-region-focusable`.
  
  It was invisible for as long as it was, because these tables only start scrolling once something makes
  them wider than their column. The site's accessibility sweep gained a text-size axis in the previous
  change, and at 200% text the finding appeared immediately on the two pages that render this component:
  `/blocks` at 320px and `/create` at 1280px. The default-size sweep had never produced it.
  
  **It was not fixable from the call site.** `Table` forwards `className` and `ref` to the `<table>`, not
  to the wrapper, so no consumer could supply the attributes even knowing they were missing. The wrapper
  is the component's own, so the fix is too.
  
  **The contract is conditional, not blanket.** Adding `tabindex="0"` to every table wrapper would trade
  one defect for another: a tab stop on a container that cannot scroll is a stop that does nothing, and
  most tables in most layouts fit. The wrapper now measures itself — `scrollWidth > clientWidth`, with a
  1px tolerance so sub-pixel rounding does not mint a useless stop — and takes a tab stop only while that
  holds. A `ResizeObserver` watches the wrapper and the table, so a viewport change, a content change or
  the reader raising their text size all re-decide it, in both directions. This reuses the approach
  already proven in the docs site's own `useScrollable` rather than introducing a second way to answer the
  same question.
  
  **The accessible name comes from the table, or there is none.** When the table has a `<caption>`, the
  wrapper is `role="group"` labelled by it, so the focus stop is announced as the thing it actually
  contains. When there is no caption there is nothing truthful to call it, so it gets a tab stop and no
  name — a generic "Scrollable table" on every table in a page of tables tells a screen-reader user
  nothing they could act on. `role="group"` rather than `region`, because a landmark per table would
  clutter the landmark list. `TableCaption` now carries a generated id (`React.useId`, so it is stable
  across SSR and unique on a page with several tables) unless the caller supplies their own, which still
  wins.
  
  Measured in Chromium against the built site, on both pages, at 320px and 1440px, at 100% and 200% text,
  in light and dark, and with the document in LTR and RTL: the container is reached by Tab exactly when it
  scrolls, an arrow key scrolls it — negative `scrollLeft` where the element itself resolves to RTL — the
  focus ring is visible in both themes, and Tab moves on rather than trapping. The 20 views where the
  table fits its column correctly have no tab stop at all.
  
  The `scrollable-region-focusable` exception the previous change recorded against these two pages is
  removed, with no replacement: the rule is enforced everywhere again. The gate was run against the old
  component with the exception already gone, and it reported the finding on exactly those two pages; the
  same gate against the fixed component reports nothing.
  
  Patch rather than minor: no API is added, removed or renamed, nothing new is available to adopt, and the
  change corrects behaviour that was already wrong. The visible difference for a consumer is that a table
  too wide for its space now takes a focus ring when tabbed to, and that `TableCaption` renders an `id`
  when it was not given one.
- 7ffccd3: Text entry and tabs get one state contract (TOKENS.md, "Text entry and navigation"), and the Switch thumb
  follows its own direction.
  
  **Fields: Input, Textarea, Select's trigger, NativeSelect.** The resting edge was `--input`, measured at 2.21:1
  (light) and 2.44:1 (dark) on a card, which is below the 3:1 that SC 1.4.11 asks of the only thing marking where
  an empty field is. It is now `--muted-foreground` at 80%: 3.41:1 and 5.40:1. Hover used to change no pixel.
  Now a pointer that can hover steps the edge to full `--muted-foreground`. It never does so on a field that is
  focused, open, invalid, read-only or disabled, so hover cannot take over a stronger state. Read-only Input and
  Textarea get an inset `--muted` fill and no hover, so they no longer look editable. NativeSelect shows its
  empty-valued placeholder option in `--muted-foreground`, as the other fields show placeholders.
  
  **Tabs.** The list is now an inset `--surface-grouped` well and the selected tab is a small raised surface on
  it: `--card`, the Card's half-strength edge, and `sm` depth. Before, in dark mode the selected tab sat below
  its list (`--background` on `--muted`). An unselected tab answers hover with the same 8% `--foreground` layer
  as the selection controls. The focus ring is drawn above the selected surface. At 200% text, tabs wrap inside
  the list instead of running off a narrow page (`min-h-9 flex-wrap`, which is identical at the default size).
  
  **Switch.** A checked switch inside an LTR section of an RTL page drew its thumb 22px outside the track. This
  happened because Tailwind's `rtl:` variant matches any rtl ancestor. The thumb now travels with
  `inset-inline-start`, which the browser resolves against the switch's own direction.
  
  **Angular.** The same contract is in `styles.css` for `kxInput`, `kxTextarea`, `kxNativeSelect` and the tabs
  (Angular keeps its underlined tab strip). It also fixes four Angular defects:
  
  - A disabled tab changed colour on hover.
  - An invalid native select drew the default focus ring instead of the destructive one.
  - `kx-input` and `kx-tab` were missing from the reduced-motion list.
  - `kx-switch` had the same mixed-direction thumb defect as React.
  
  No API changed, and no token was added.
- Updated dependencies [882b78c]
- Updated dependencies [37eab66]
- Updated dependencies [ded4054]
- Updated dependencies [476f316]
- Updated dependencies [aff358a]
  - @kinetixui/tokens@0.24.0

## 0.23.3

### Patch Changes

- @kinetixui/tokens@0.23.3

## 0.23.2

### Patch Changes

- @kinetixui/tokens@0.23.2

## 0.23.1

### Patch Changes

- @kinetixui/tokens@0.23.1

## 0.23.0

### Minor Changes

- 714c4ae: Graduate eleven audited components to lifecycle Stable, and correct four Beta APIs.
  
  **Breaking, on Beta components only.** Pre-1.0 Beta is when a bad API gets
  corrected rather than carried to 1.0 behind an alias:
  
  - **ColorPicker** — `value` and `onChange` were both required, so the picker
    could only be used controlled, and `onChange` contradicted the convention
    every other KinetixUI value control follows. Now `value?` / `defaultValue?` /
    `onValueChange?`. Migration: rename `onChange` to `onValueChange`; a
    controlled picker is otherwise unchanged.
  - **MarkdownEditor** — same two faults, same fix. The preview still escapes HTML
    on every path; a test now pins that against the state change.
  - **TreeView** — expansion and checking supported `default*`; selection did not,
    and `select` only called back, so an uncontrolled tree could never show a
    selection at all. Adds `defaultSelected`.
  - **JsonViewer** — `hideCopy` was a negative boolean whose default could not be
    stated without inverting it. Now `copyable`, defaulting to true. Migration:
    `hideCopy` → `copyable={false}`.
  
  **Accessibility fix.** A `TreeView` item's accessible name was computed from its
  contents, so an expanded node announced its whole subtree — "src" as "src
  index.ts". Items are now named by their own label.
  
  **Lifecycle promotions.** `color-picker`, `data-grid`, `diff-viewer`,
  `json-viewer`, `kanban-board`, `markdown-editor`, `message-bubble`,
  `multi-select`, `tour`, `tree-view` and `virtual-list` move from `beta` to
  `stable`, each against a documented gate rather than against a release cycle.
  `notification-center` stays Beta: its read-state ownership and its
  component-versus-Block boundary are genuinely unresolved, and the manifest now
  records that.
  
  This changes lifecycle status only. No implementation's verification level
  changed, and no package maturity changed.

### Patch Changes

- 714c4ae: Document every component's React API on its docs page.
  
  Component pages ended at `import { DataGrid } from "@kinetixui/ui"` and a
  paragraph about tokens. For a Badge that is enough; for a 792-line grid with
  column pinning, range selection and edit-in-place it is not, and "lifecycle
  stable" is meant to mean a reader can use the component without opening its
  source.
  
  Each page now renders its props — name, type, required, and the description from
  the source — from `specs/components/*.json`, which is generated from the
  TypeScript, so the table cannot drift from the props the component accepts.
  
  The table is headed **React API** and says so in as many words. SwiftUI, Jetpack
  Compose, Flutter and Angular share the design contract — the same variants,
  sizes, states and tokens — but each exposes its own idiomatic interface; their
  real usage stays in the platform tabs on the example above.
- a5564c0: Name a Tag's dismiss control after the tag, on the four platforms that didn't.
  
  A row of dismissible filter chips announced "Remove, Remove, Remove" — the
  control told a screen-reader user which button they were on but never what it
  would remove. Angular already solved this; React and SwiftUI hard-coded
  "Remove", and Compose and Flutter gave the control no accessible name and no
  button role at all, so it was neither findable by role nor readable.
  
  All four now default to `Remove <tag text>`, with a `removeLabel` override for
  the cases where the tag's text is not the right name — the same contract Angular
  already had, so the five implementations now agree.
  
  Found by writing the new `filter-panel` block, which puts three of them in a row.
- 6f5cce9: Five-platform component guidance, Angular waves 1–2, and a Compose chart.
  
  **Every component page now represents all five platforms truthfully.**
  `components.manifest.json` gains `platformGuidance`: for every (component,
  platform) pair with no implementation, one of `native-equivalent`,
  `composition` or `planned` (with a delivery wave). `platforms` keeps its single
  meaning — a real KinetixUI implementation — so guidance never counts towards
  parity anywhere on the site. `pnpm check:manifest` fails if any pair is
  uncovered; `pnpm check:platform-code` fails if guidance promises a snippet and
  has none, or if a snippet sits under a `planned` gap.
  `platform-code-compositions.json` is folded into the manifest and deleted.
  
  **`@kinetixui/angular` (preview) gains 20 components**, taking it from 11 to
  31: `KxAspectRatio`, `KxAvatar`/`KxAvatarImage`/`KxAvatarFallback`/
  `KxAvatarGroup`, `KxKbd`/`KxKbdGroup`, `KxSkeleton`, `KxSpinner`, `KxTag`,
  `KxQuote`, `KxMetric`, the `KxEmpty` family, `KxTextarea`, `KxNativeSelect`,
  `KxRadioGroup`/`KxRadio`, `KxSlider`, `KxNumberInput`, `KxPasswordInput`, the
  `KxField` family, `KxToggle`, `KxToggleGroup`/`KxToggleGroupItem` and
  `KxSegmentedControl`/`KxSegment`. Radio groups, sliders, number inputs,
  segmented controls and single-select toggle groups are built on real native
  form controls, so arrow-key selection, roving focus, `aria-valuenow` and the
  form value come from the browser rather than from an ARIA re-implementation.
  
  **Breaking (preview package):** `kxInput` no longer matches `<textarea>`. A
  multi-line field is `<textarea kxTextarea>`, matching the React package's
  Input/Textarea split, which have different metrics.
  
  **Jetpack Compose gains `KinetixChart`** — Canvas-drawn bar and line charts
  over the generated `--chart-1…5` palette, the same decision the Flutter port
  made. This was the last partial platform gap: all four catalogue-complete
  platforms now carry 90 of 98 components.
  
  Angular remains **Preview**. `/docs/angular` now lists what is left by delivery
  wave, derived from the manifest, and states the package-level gates that
  Stable would require.
- eff98f6: Evidence-backed implementation verification, kept separate from package maturity.
  
  Three different things were being said with one word, and the word being
  printed was the one nothing backed up: `platformDefinitions` called SwiftUI
  stable, and the only thing behind that was a filename.
  
  They are now three fields that never derive from each other — **component
  lifecycle** (is the API settled?), **package maturity** (is the offering a
  product?) and **verification** (how much automated evidence stands behind this
  implementation, on this platform).
  
  Verification is derived from the tests themselves: a marked passage declares
  what kind of verification it performs, and the components it covers are read
  from the KinetixUI symbols that passage calls. Every positive result carries
  the file and line range behind it, so `pnpm platform:matrix --verification`
  can answer "why does this say RTL verified?".
  
  Package maturity is unchanged — React stable, Angular preview, SwiftUI,
  Compose and Flutter stable. What is new is that the site no longer lets that
  word stand in for evidence. `@kinetixui/ui` is a stable, published package
  whose catalogue is verified to beta; both are true, and the pages now say both.
  
  `pnpm check:stories` closes the hole that let `direction-provider` go
  unchecked: two accessibility suites take their subjects from the story
  directory, so a component with no story is a component nothing checks.
- @kinetixui/tokens@0.23.0

## 0.22.1

### Patch Changes

- @kinetixui/tokens@0.22.1

## 0.22.0

### Minor Changes

- c2f491f: Radius **role aliases**: `radius.field` (→ `sm`, 4), `radius.control` (→ `md`, 8), `radius.container` (→ `lg`, 12) and `radius.surface` (→ `xl`, 16). Sizes say how round; roles say what is round, so a theme can reshape every field or every card by overriding one token without disturbing the size steps. On the web each is a live reference (`--radius-control: var(--radius-md)`), the Tailwind preset gains `rounded-field`, `rounded-control`, `rounded-container` and `rounded-surface`, and the SwiftUI, Compose and Flutter `KinetixRadius` gain `field`, `control`, `container` and `surface`. The mapping is measured from how the components use radius today. Additive: no existing token, utility or component changed, and components move to the roles incrementally. See `/docs/foundations`.

### Patch Changes

- 901bfa2: `AlertTitle` now renders a `div` instead of a hardcoded `<h5>`. A component can't know where it sits in the page's outline, so the fixed level skipped heading levels under any `<h2>` (WCAG 1.3.1 / axe `heading-order`). The alert's `role="alert"` still carries the semantics; pass `role="heading"` and `aria-level={n}` to `AlertTitle` if you want a specific heading level. Its ref type is now `HTMLDivElement` (it was `HTMLParagraphElement`).
- Updated dependencies [cf25de2]
- Updated dependencies [c2f491f]
  - @kinetixui/tokens@0.22.0

## 0.21.0

### Minor Changes

- 15ca0fb: `DataGrid` with `selectable` now scrolls while you drag-select. Hold the button at or past the top, bottom, left or right edge of the grid and it scrolls toward the pointer (faster the further out you go) and keeps extending the range; releasing stops it, and the last cell reached becomes the active one so Shift+arrows continue from it. The growable area excludes the sticky header and pinned columns. Horizontal auto-scroll is skipped under RTL. Nothing changes for grids without `selectable`.
- f64516d: `DataGrid` `selectable` can now select whole columns and rows. Ctrl/Cmd+click a column header (or press Ctrl+Space on it) to select the column and keep any other ranges; Shift+click a second header to extend across columns. A plain header click still sorts. Shift+Space on a cell selects its row. Fully selected columns set `aria-selected` on their `columnheader` and pick up the accent fill. Nothing changes for grids without `selectable`; `onSelectionChange` reports these like any other range.

### Patch Changes

- @kinetixui/tokens@0.21.0

## 0.20.1

### Patch Changes

- Updated dependencies [174c1fe]
  - @kinetixui/tokens@0.20.1

## 0.20.0

### Minor Changes

- 4209268: `DataGrid` `selectable` now supports drag-select and separate ranges. Drag across cells to select a rectangle; Ctrl/Cmd+click (or Ctrl+Space from the keyboard) keeps the current range and starts another, Shift+click / Shift+arrows extend the newest one, and Ctrl/Cmd+C copies every range as tab-separated text with a blank line between them. `onSelectionChange` now also reports `ranges` (all of them; `rows` / `columns` still describe the newest). `DataGridSelection` and the new `DataGridRange` type are exported from the package.

### Patch Changes

- @kinetixui/tokens@0.20.0

## 0.19.0

### Minor Changes

- 2b3b984: `DataGrid` gains opt-in range selection: pass `selectable` (and optionally `onSelectionChange`) and Shift+arrows or Shift+click extend a rectangle of cells from the anchor, Ctrl/Cmd+A selects everything, Ctrl/Cmd+C copies the range as tab-separated text (each column's `value()`), and Esc clears it. The grid gets `aria-multiselectable` and every cell `aria-selected`, and the count is announced. Off by default, so existing grids are unchanged. Re-sorting or changing the row count clears the selection; disjoint (Ctrl+click) selection and drag-select are not included.

### Patch Changes

- @kinetixui/tokens@0.19.0

## 0.18.0

### Minor Changes

- cb33179: `DataGrid` now follows the ARIA grid keyboard pattern. The grid is a single tab stop with roving focus: arrow keys move between cells (the header row included, mirrored under RTL), `Home` / `End` go to the row ends and `Ctrl`+`Home` / `Ctrl`+`End` to the grid corners, `PageUp` / `PageDown` move by a page, and focus scrolls virtualized rows into view. Column reorder and resize now work from the keyboard (`Alt`+`←/→` and `Shift`+`←/→` on a header, announced in a live region), and rows and cells carry `aria-rowindex` / `aria-colindex` with `aria-rowcount` / `aria-colcount` so screen readers report the right position in a virtualized grid. Behaviour change: every editable cell and sortable header used to be its own tab stop; the grid is now one tab stop.
- 5d5fdcf: Add role tokens on top of `primary`: `action` (+ `action-foreground`), `link`, `focus` and `brand` (+ `brand-foreground`), plus explicit `action-hover` / `action-pressed` for the native ports. `action`, `link` and `focus` default to `primary` / `ring` as live `var()` references in both themes, so an existing theme that only sets `--primary` keeps working, while `--action` can now be overridden on its own to split the interactive colour from `primary`. Components now read the role tokens (`bg-action`, `text-link`) instead of `primary` — no visual change with the default theme — and `Fab` no longer uses a hard-coded blue hover that inverted in dark mode. `kinetixui theme create/build` and the web theme-builder accept the new tokens (optional overrides). SwiftUI, Compose and Flutter get `action`, `actionHover`, `actionPressed`, `brand`, `link` and `focus` colours in their compiled tokens. **Upgrade note:** components using `bg-action` / `text-link` need the matching `@kinetixui/ui/tailwind.config` preset, so update the package when re-adding components.

### Patch Changes

- 6f30f5c: Accessibility fixes found by the real-browser pass, closing its baseline: `Banner` no longer uses the `banner` landmark role; a pressable `ListItem` is now a `listitem` containing a `button` (was a `button` in place of the listitem); `DiffViewer` rows have cells and `JsonViewer` nested items sit in a `group`; `FileUpload`'s dropzone is a plain drop surface with the Browse button as the single control (was a nested-interactive `role="button"`); `ScrollArea` and `VirtualList` scroll regions are keyboard-focusable; `ColorPicker` labels its hex field and gives its 2D square `aria-valuenow`; `MarkdownEditor` names its textarea (via `aria-label`, default "Markdown"); `MultiSelect` removes the last chip on Backspace in an empty search field.
- 90f49dc: Forced-colors and reduced-motion fixes found by new real-browser checks: `InputOTP`'s active slot and the `Chart` SVG now keep a visible focus outline in forced-colors mode (box-shadow rings are stripped there); `Skeleton`, the chart loading placeholder and `MessageBubble`'s typing dots stop under `prefers-reduced-motion`, and `Spinner` / the `FileUpload` spinner slow to one turn per three seconds instead of spinning at full speed.
- Updated dependencies [5d5fdcf]
  - @kinetixui/tokens@0.18.0

## 0.17.0

### Patch Changes

- 01c0ab6: Fix Button pressed-state contrast: Primary `active` is now `bg-primary/85` (was `/80`, 4.11:1 → 4.54:1) and Secondary `active` is solid `bg-secondary-foreground`, same as hover (was `/90`, 3.97:1). Both now clear WCAG AA. `check:contrast` gained alpha-aware pairs so a dimmed state can't regress below AA unnoticed.
- 683e0f8: Components now consume the type-scale aliases (`text-label-*`, `text-body-md`, `text-title-dialog`) instead of re-deriving them from Tailwind literals — Button, Badge, Tag, Kbd, Input, Select, NativeSelect, Textarea and Modal render identically. `cn()` now knows the type scale, so a `text-label-*` class no longer swallows a text colour class in `tailwind-merge`. Adds a rendered axe-core pass over every story.
- 5b5b2d6: Fix low contrast on tinted info surfaces: Banner and Inform `information` text used `--info` (#57788e) on its own 10% tint, only 4.15:1. They now use a new `text-info-on-container` utility backed by `--semantic-on-info-container` (light #395a70; dark now defined too, matching `--info`). Adds the dark value for `semantic.on-info-container` to the token contract; SwiftUI, Compose and Flutter get `colorSemanticOnInfoContainer` in their compiled tokens. Found by the new real-browser axe pass.
- 7d9864d: Keyboard and screen-reader fixes found by a new keyboard/focus/RTL test suite: `Tour` now has an accessible name, moves focus into its card, traps Tab and restores focus on close; `MultiSelect` can be operated from the keyboard (focus goes to the search field on open and back to the combobox on close); `DataGrid` sortable headers and editable cells are reachable with Tab and operable with Enter / Space / F2 / Esc; `Slider` and `ColorPicker` put their accessible name on the thumb (the `role="slider"` element) instead of the root. `DataGrid` still has no arrow-key cell navigation.
- Updated dependencies [5b5b2d6]
  - @kinetixui/tokens@0.17.0

## 0.16.1

### Patch Changes

- @kinetixui/tokens@0.16.1

## 0.16.0

### Patch Changes

- @kinetixui/tokens@0.16.0

## 0.15.0

### Patch Changes

- @kinetixui/tokens@0.15.0

## 0.14.0

### Patch Changes

- @kinetixui/tokens@0.14.0

## 0.13.0

### Minor Changes

- f2dea24: Add an `interaction` token category — `target.minimum` (44px), `target.default` (40px), `focus.width` (1px), `focus.offset` (2px), `press.opacity` (0.8), `drag.threshold` (4) — behavioral values that sit alongside the existing theme-independent `motion`/`opacity` primitives rather than colors or spacing. Two are wired into real consumers in this slice: `focus.width` now backs the `spread` of every `shadow.focus*` entry (compiled CSS is unchanged — same `0 0 0 1px …`, now token-backed instead of a magic number), and `drag.threshold` drives `KanbanBoard`'s `PointerSensor` activation distance via `tokens.interaction.drag.threshold` from `@kinetixui/ui`'s new runtime dependency on `@kinetixui/tokens`. The rest (`target.*`, `focus.offset`, `press.opacity`) are defined but not yet wired to a component — see `/docs/tokens`'s "Interaction tokens" section for why each one is or isn't, and what a follow-up slice would need. Web/tokens only in this slice; the native ports don't consume `interaction.*` yet.
- ba595d1: Add RTL support, slice 1: `KinetixDirectionProvider` (a thin wrapper over `@radix-ui/react-direction`) plus logical-property CSS conversions in `InputGroup`, `Select`, `NativeSelect`, `Dialog`, `Sheet`, `Drawer`, `DropdownMenu`, `Alert`, and `AppBar`. See `RTL.md` for the full picture — the two things RTL support needs are CSS logical properties (`ps-`/`pe-`, `start-`/`end-`, …) *and* telling Radix's own direction context about it, since every Radix primitive this library builds on (`Select`, `DropdownMenu`, `Popover`, `Tooltip`, …) defaults its portaled content to `ltr` regardless of the ambient `dir` attribute unless wrapped in a direction provider. Converting classes alone silently left every Radix-portaled component mispositioned under `dir="rtl"` — `KinetixDirectionProvider` closes that gap:
  
  ```tsx
  <html dir={dir}>
    <body>
      <KinetixDirectionProvider dir={dir}>{children}</KinetixDirectionProvider>
    </body>
  </html>
  ```
  
  Most of the component library is not yet converted — `scripts/check-rtl.mjs` (now run in CI) tracks the remaining files explicitly and fails the build if a converted file regresses or a new component ships with physical-direction classes from the start.

### Patch Changes

- Updated dependencies [f2dea24]
  - @kinetixui/tokens@0.13.0

## 0.12.0

### Minor Changes

- d6939d5: Add `ColorPicker` — a saturation/value square, hue and (optional) alpha sliders, a hex field, swatches, and an eyedropper (where `window.EyeDropper` exists). The 2D square is hand-rolled (no Radix primitive for a 2D gesture); the hue and alpha rails reuse `@radix-ui/react-slider` directly, not the package's own `Slider` wrapper, whose track styling is fixed, for their keyboard and ARIA handling.
  
  Internal HSV state, not derived from the hex `value` prop on every render: saturation 0 or value 0 erase hue information (every hue produces the same RGB there), so re-deriving HSV from the emitted hex on every change would make the hue thumb jump to red the moment a drag crosses either edge. `value` only resyncs the internal state when it changes from something other than the component's own last emission — the standard fix for this class of controlled color-picker bug.
  
  Ships on all four platforms with the same feature set except the eyedropper, which is web-only: no native platform exposes a public "sample a pixel anywhere on screen" API. The HSV math is hand-rolled identically (formula-for-formula) across React/Compose/SwiftUI/Flutter, same rationale as `DiffViewer`'s LCS diff.
- 4460c33: Add `DataGrid` — the "product on its own" the `COMPONENT-ADDITIONS.md` Tier 3 entry called for: a row-virtualized grid (the same fixed-row-height windowing `VirtualList` uses) with column resize, drag-to-reorder, left/right pin, single-column sort, and double-click-to-edit cells. `DataTable` stays the `@tanstack/react-table`-backed option for a plain sortable/paginated table; reach for `DataGrid` once the row count or column-manipulation needs outgrow it. Rendered as ARIA `grid`/`row`/`columnheader`/`gridcell` divs rather than a real `<table>`, since sticky pinned columns and a sticky header row need that flexibility. Deliberately out of scope: column *virtualization* (rare enough at typical column counts not to be worth it) and multi-column sort.
  
  Ships on all four platforms. Column resize, drag-to-reorder, and column pin are web-only — none of Compose, SwiftUI, or Flutter have a touch-friendly drag-a-column-border gesture convention, and a sticky column needs a custom layout none of their scroll containers give for free. Native ports carry the three features that map directly onto each platform's own primitives instead: row virtualization (`LazyColumn`, a `LazyVStack` pinned-header `ScrollView`, `ListView.builder`), tap-to-sort headers, and tap-to-edit cells that commit on the keyboard's submit action rather than the web's blur-also-commits.
- 40b45ac: Add `DiffViewer` — a side-by-side (`split`) or inline (`unified`) text diff with gutter line numbers, over a hand-rolled LCS line diff. Fifth pick from the `COMPONENT-ADDITIONS.md` Tier 3 backlog, closing it out. Not built on a diff package: the algorithm needs to behave identically across all four platforms, and a ~30-line DP table is easier to keep in lockstep across React/Compose/SwiftUI/Flutter than four bindings to (or ports of) someone else's diff library. `split` mode doesn't pair adjacent remove/add runs onto the same row the way GitHub's split view does — each op renders in its own column, blank on the other side, a documented simplification over that extra alignment heuristic.
  
  Ships on all four platforms with the same feature set and the same LCS algorithm.
- 2f93583: Add `JsonViewer` — a collapsible, syntax-colored tree for arbitrary JSON data (API responses, registry payloads, token diffs), with a copy-to-clipboard button. Fourth pick from the `COMPONENT-ADDITIONS.md` Tier 3 backlog. Distinct from `TreeView`: this renders a *data structure* (object/array/primitive), not a caller-composed hierarchy of `TreeItem`s, so expand state is per-node uncontrolled rather than a lifted `expanded` prop. Value colors reuse the existing `--success`/`--info`/`--warning` semantic tokens rather than introducing a separate syntax-highlighting palette.
  
  Ships on all four platforms with the same feature set — unlike `DataGrid`, a recursive expand/collapse tree needs no gesture or layout primitive any platform lacks. SwiftUI's port introduces a small `KinetixJSONValue` recursive enum (Swift has no equivalent to TypeScript's `unknown` for this) with an ordered `.object([(String, KinetixJSONValue)])` case, since Swift dictionaries don't preserve key order; Compose and Flutter accept the ad-hoc `Map`/`List` shape their own JSON deserialization already produces.
- e3195a6: Add `KanbanBoard` — draggable cards across columns with keyboard DnD, built on `@dnd-kit`'s "multiple containers" sortable pattern. No DnD primitive existed in this package at all; hand-rolling accessible pointer/touch/keyboard drag-and-drop with collision detection and live reordering from scratch would take far longer than this component's own logic and likely be worse than a battle-tested library, so `@dnd-kit` is a new dependency.
  
  Uses a custom collision detection strategy (`pointerWithin` → `rectIntersection` fallback, re-scoped to `closestCenter` against just the hovered column's cards when the initial hit is the column itself) — this is dnd-kit's own documented fix for a specific multi-container gotcha: each column is both a `useDroppable` (so an empty column, or the space below its last card, is still a valid drop target) and wraps a `SortableContext`, and a column's rect is a strict superset of its cards' rects, so plain `closestCorners`/`closestCenter` alone almost always reports the column itself as the collision and item-level reordering never fires.
  
  A **seventh standing non-port** (documented at `/docs/contributing`): no equivalent dependency exists in the native packages, and hand-rolling accessible drag-and-drop from scratch on three more platforms is a far bigger lift than porting the component's own logic. Each platform reaches for its own idiomatic drag primitive instead (Compose drag gestures, SwiftUI `.draggable`/`.dropDestination`, Flutter `Draggable`/`DragTarget`).
- df37573: Add `MarkdownEditor` — a formatting toolbar over a plain text field (never `contenteditable`) with an optional rendered preview pane. Closes out the last item in the `COMPONENT-ADDITIONS.md` Tier 3 backlog. Shipped as "Markdown-mode" rather than a `contenteditable`-based WYSIWYG (Tiptap/Lexical): `contenteditable` has no native-platform analogue, which would have made this an eighth standing non-port. A markdown textarea is just a text buffer the toolbar inserts syntax into, so it ports cleanly to all four platforms instead.
  
  Includes a small hand-rolled Markdown → HTML/native-view renderer covering exactly the syntax the toolbar produces (headings, bold, italic, links, inline/block code, bullet/numbered lists, blockquotes, paragraphs) — not a full CommonMark implementation, kept dependency-free and ported identically across platforms rather than pulling in a markdown parser, the same reasoning as `DiffViewer`'s hand-rolled LCS diff.
  
  Ships on all four platforms. React, Compose, and Flutter insert/wrap syntax at the real cursor position (`selectionStart`/`TextFieldValue`/`TextEditingController.selection`); SwiftUI's `TextEditor` has no selection API before iOS 17, so its toolbar appends the snippet at the end of the text instead — a documented scope-down, not a silent one.
- bfa8d01: Add `MessageBubble`/`TypingIndicator` — a sent/received chat bubble with grouping, timestamp, and a status tick, plus an animated typing indicator. Last pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog — just the bubble primitive, not the broader "AI-chat kit" (Attachment/Bubble/Message Scroller/Questionnaire), which stays a separate roadmap decision. `grouped` reduces the outer top corner's radius as a lightweight consecutive-run cue — the caller already knows which messages are consecutive, so it stays a single boolean rather than the component inferring group position itself.
  
  Ships on all four platforms per the four-platform rule: `KinetixMessageBubble`/`KinetixTypingIndicator` on Jetpack Compose, SwiftUI, and Flutter too. Compose and Flutter reproduce the web's precise single-corner rounding for `grouped`; SwiftUI falls back to a uniform radius reduction instead, since `UnevenRoundedRectangle`'s exact OS-version floor couldn't be verified against this package's iOS 16.0 floor without a local toolchain — a documented, deliberate simplification.
- 34e6cd5: Add `MultiSelect` — a `Combobox` that keeps multiple `Tag` chips, with a `creatable` free-entry mode. Sixth pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog. Built directly on `Popover` + `Command` + `Tag` rather than staying a doc-only recipe like `Combobox`. The trigger is `role="combobox"` on a plain `div`, not a `<button>` — `Tag`'s own remove control is a real `<button>`, and a `<button>` can't nest inside a `<button>` (invalid HTML); using `PopoverAnchor` + manual open-state instead of `PopoverTrigger` avoids that while keeping the whole thing keyboard-operable.
  
  Ships on all four platforms per the four-platform rule: `KinetixMultiSelect` on Jetpack Compose, SwiftUI, and Flutter too, each built directly on that platform's own anchored-popover primitive with its own `Input`/`Tag` components — no new text-entry or chip mechanism. Filtering is a plain substring check on every native platform (the web version's search is driven by `cmdk`'s own filtering, which has no native equivalent to lean on). SwiftUI's chip row scrolls horizontally rather than wrapping to multiple lines — SwiftUI has no built-in flow layout the way Compose's `FlowRow` or Flutter's `Wrap` are, a documented simplification, not a silent one.
- 22bd801: Add `NotificationCenter`/`NotificationCenterTrigger`/`NotificationCenterContent`/`NotificationItem` — a bell trigger opening a popover list of read/unread items with a "mark all read" action. Fourth pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog. Built directly on `Popover` (re-exported as the root) rather than a new open-state mechanism; `NotificationItem` follows `ListItem`'s interactive-row convention. Read-state (`unread`/`unreadCount`/`onMarkAllRead`) stays the caller's, the same as every other controlled component in this library.
  
  Ships on all four platforms per the four-platform rule: `KinetixNotificationCenter` family on Jetpack Compose, SwiftUI, and Flutter too, each built on that platform's own anchored-popover primitive (`KinetixDropdownMenu`, `.popover`, `KinetixPopover`/`MenuAnchor`) rather than a hand-rolled overlay.
- 6bd3e7d: Add `Tour` — sequenced spotlight popovers over real elements (onboarding walkthroughs), with dismiss/skip/next. First pick from the `COMPONENT-ADDITIONS.md` Tier 3 backlog. `target` is a CSS selector resolved against the live DOM on every step change (and on resize/scroll, so the spotlight tracks a target that moves or resizes) rather than a ref, since steps are authored as plain data ahead of the elements existing. The spotlight itself is a single positioned `div` with a `box-shadow: 0 0 0 9999px` — a well-known CSS-only cutout technique, no SVG mask or second overlay layer needed. No focus trap: a tour narrates the page rather than blocking interaction with it.
  
  This is a sixth standing non-port (documented at `/docs/contributing`, alongside `Combobox`/`NativeSelect`): targeting an arbitrary already-rendered element by CSS selector has no native-platform equivalent — every native platform only offers opt-in position *reporting* (a target must wrap itself in a registry ahead of time via `Modifier.onGloballyPositioned`, a `PreferenceKey`, or a `GlobalKey`), a materially different API shape than "point a selector at any element." Reach for a sequence of `KinetixPopover`/`KinetixDropdownMenu` steps on native platforms instead, each anchored to the element it explains.
- 2e9f289: Add `TreeView`/`TreeItem` — nested expand/collapse rows with keyboard roving tabindex and optional checkboxes. Fifth pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog. Hand-rolled (Radix has no tree primitive to build on): `role="treeitem"` sits on each item's own container rather than a separate "row" element, so a nested item's `closest('[role="treeitem"]')` correctly walks up to its real ancestor; visible items are queried live from the DOM on every arrow-key press, since collapsed subtrees simply don't render — no separate registration bookkeeping needed to stay in sync with expand/collapse state. `checkable` checkboxes are independent per item — no automatic parent-selects-all-children / indeterminate propagation, a documented simplification, not a silent one.
  
  Ships on all four platforms per the four-platform rule: `KinetixTreeView`/`KinetixTreeNode` on Jetpack Compose, SwiftUI, and Flutter too — data-driven (a plain tree of nodes) rather than the React composition API, since recursion over a data structure is far simpler than threading state through arbitrarily-nested children on those platforms. The native ports are tap-to-expand/select only; the web version's keyboard roving-tabindex arrow-key navigation isn't ported, a documented scope-down since touch is the primary interaction model there.
- 3fd4b7a: Add `VirtualList` — a windowed-rendering primitive: only the rows visible in the scroll viewport (plus `overscan`) actually mount, so a list of thousands of items costs the same as rendering a couple dozen. Second pick from the `COMPONENT-ADDITIONS.md` Tier 3 backlog, and a prerequisite for a future `DataGrid` or any `Command`/`Combobox`/`Select` with a large option list. Web is fixed-row-height only — variable-height virtualization needs a per-row measurement pass, out of scope for this primitive (that's `@tanstack/react-virtual`'s job).
  
  Ships on all four platforms with no fixed-height limitation on native: Compose's `LazyColumn`, SwiftUI's `List`, and Flutter's `ListView.builder` each already only build the rows near the viewport, so these ports just wrap the platform's own windowing rather than porting the web's scrollTop/ResizeObserver math.

## 0.11.0

### Minor Changes

- 17062c4: Add `ComparisonSlider` — a drag handle wiping between two stacked layers (before/after image, a redesign preview). Second pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog. Built on Radix's `Slider` for the drag/keyboard/ARIA behavior (a plain 0–100 value), but fully custom-drawn — Radix's own `Range` fill can't be reused as the divider line since it's Radix's own inline `width` style, which would win over any Tailwind width class, so the line is a separate element positioned from the same value instead.
  
  Ships on all four platforms per the four-platform rule: `KinetixComparisonSlider` on Jetpack Compose, SwiftUI, and Flutter too, each using the same "duplicate the layers, clip one of them from the handle position" technique the web's CSS `clip-path` uses. The Compose and SwiftUI ports only support dragging the handle itself, not clicking anywhere on the track to jump (the web's Radix `Slider` supports both) — a documented scope-down, not a silent gap; Flutter's plain `GestureDetector` gets both for free.
- f591419: Add `Marquee` — an auto-scrolling horizontal ticker (logo strip, testimonials), pausing on hover and respecting `prefers-reduced-motion`. First pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog. Lifted out of the marketing site's `reveal.tsx` (which leaned on a hand-written `.kx-marquee-track`/`@keyframes marquee` in its own `globals.css` — not something a CLI-installed app would have) onto the shared Tailwind preset (`animate-marquee`, `motion-reduce:animate-none`) instead, so it's portable. Also fixes an accessibility bug found in the site version: both content copies were marked `aria-hidden`, hiding the whole marquee from screen readers — only the duplicate copy needed for the seamless loop is hidden here.
  
  Ships on all four platforms per the four-platform rule: `KinetixMarquee` on Jetpack Compose, SwiftUI, and Flutter too, each using the same "duplicate the content, measure it, translate by exactly one content-width in an infinite loop" technique (no CSS keyframe to lean on natively). `pauseOnHover` is web-only — hover isn't a primary mobile interaction, so the native ports don't carry it.
- 612b21c: Add `PageHeader` — title + optional breadcrumb + description + action cluster + optional tabs row, closed off with a bottom border. Third pick from the `COMPONENT-ADDITIONS.md` Tier 2 backlog, and the last S-effort item on it. `breadcrumb`/`actions`/`tabs` are plain slots — `PageHeader` doesn't re-implement `Breadcrumb`, `Button`, or `Tabs`, callers compose their own into it.
  
  Ships on all four platforms per the four-platform rule: `KinetixPageHeader` on Jetpack Compose, SwiftUI, and Flutter too, each with the same plain-slot shape and closed off with the platform's own `Separator`.

## 0.10.0

### Minor Changes

- 9db6327: Add `Banner` — a full-bleed, page-level notice (info/promo/maintenance), optionally dismissible with an optional action. Fourth pick from the `COMPONENT-ADDITIONS.md` Tier 1 backlog. Distinct from `Alert` (in-flow, static) and `Sonner` (transient toast): persistent and edge-to-edge. Distinct from `Inform` (contained, rounded inline card): `Banner` has no rounded corners or own width — it spans whatever it's placed in, typically the full viewport. Reuses `Inform`'s intent taxonomy and icon set for a consistent look.
  
  Ships on all four platforms per the four-platform rule: `KinetixBanner` on Jetpack Compose, SwiftUI, and Flutter too. The web version's `sticky` prop has no component-level native equivalent — the native ports document pinning by placement instead (a `Scaffold`'s top bar, `.safeAreaInset(edge: .top)`, or the first child of a non-scrolling container), the same convention already established for `AppBar`.
- 17e6930: Add `DescriptionList`/`DescriptionListItem` — `<dl>` term/detail rows with the site's own spec-sheet skin (mono, uppercase, tracked term labels; a divided rounded shell). Third pick from the `COMPONENT-ADDITIONS.md` Tier 1 backlog — lifted out of two hand-rolled call sites (`ComponentMeta`'s doc-page spec strip and the homepage's "spec" card) into a reusable component; those two call sites were left as-is rather than migrated, which is out of scope here.
  
  `layout="row"` (default, term and value side by side) or `layout="stacked"` (value below a full-width term, for longer values); `showDivider` on each item. Ships on all four platforms per the four-platform rule: `KinetixDescriptionList`/`KinetixDescriptionListItem` on Jetpack Compose, SwiftUI, and Flutter too — each draws its own bottom divider per item rather than a shared `divide-y`, the same documented simplification already established for `List`/`ListItem`.
- 70a6d44: Add `SegmentedControl`/`SegmentedControlItem` — an iOS-style single-select strip. Fifth pick from the `COMPONENT-ADDITIONS.md` Tier 1 backlog. Functionally `ToggleGroup type="single"`: a thin, documented preset over the same Radix primitive (`type="single"` is fixed, not exposed) with `Tabs`' visual treatment — a filled `bg-muted` track and a raised, shadowed active segment — instead of `Toggle`'s individually-outlined-button look.
  
  Ships on all four platforms per the four-platform rule: `KinetixSegmentedControl`/`KinetixSegmentedControlItem` on Jetpack Compose, SwiftUI, and Flutter too, reusing each platform's existing `Tabs` visual treatment and its stateless, caller-owns-the-selected-value shape (no context to thread a shared value through the way Radix's `ToggleGroup` does).
- 89ca728: Add `Timeline` — ordered events down a rail (dot, connector, time, content). Sixth pick from the `COMPONENT-ADDITIONS.md` Tier 1 backlog, the first of the two remaining M-effort items. `alternating` lays content left/right of a centered rail (desktop); the default is a single left-aligned rail. Same rail/dot/connector technique as `Stepper`, but for a history/activity log rather than a progress indicator — an array of arbitrary events instead of complete/current/upcoming states.
  
  Ships on all four platforms per the four-platform rule: `KinetixTimeline` on Jetpack Compose, SwiftUI, and Flutter too. Compose/SwiftUI reuse `Stepper`'s documented connector simplification (a fixed minimum height instead of React's dynamic `flex-1` stretch — neither platform has a cheap equivalent without a custom layout); Flutter's `IntrinsicHeight` + `Expanded` gets a genuine dynamic-stretch connector, matching the web exactly.

## 0.9.0

### Minor Changes

- 3eb8edc: Add `ButtonGroup`/`ButtonGroupSeparator`/`ButtonGroupText` and `NativeSelect`/`NativeSelectOption`/`NativeSelectOptGroup` — the third and fourth picks from the "missing components" gap flagged in the infra/design-system audit against shadcn/ui's current matrix.
  
  `ButtonGroup` visually joins a row or column of independent `Button`s into a connected, segmented-control-style cluster. Ships on all four platforms per the four-platform rule: `KinetixButtonGroup` family on Jetpack Compose, SwiftUI, and Flutter too (each with a documented simplification — no cross-child border/radius override mechanism on those platforms, so only the group's outer corners are squared).
  
  `NativeSelect` is a styled wrapper around the browser's own `<select>`, for callers who want the OS-native picker instead of `Select`'s custom popover. This is a **standing non-port** (React/HTML only, alongside `Form`/`NavigationMenu`/`Combobox`): `Select` already wraps each native platform's own picker mechanism (Material3 `DropdownMenu`, SwiftUI `Menu`, Flutter `MenuAnchor`), so there's no further "more native" fallback to build there — see `/docs/contributing`.
  
  `Item` (a fifth candidate from the same gap list) was evaluated and deliberately skipped: its API is functionally near-identical to the existing `List`/`ListItem` (leading/title/description/trailing/disabled/onSelect), and shipping both would just create API confusion.

## 0.8.0

### Minor Changes

- 419ae12: Add `Empty`/`EmptyHeader`/`EmptyMedia`/`EmptyTitle`/`EmptyDescription`/`EmptyContent` — a composable placeholder for zero-results states (an empty table, an empty search, a fresh workspace). Second pick from the "missing components" gap flagged in the infra/design-system audit against shadcn/ui's current matrix. Ships on all four platforms per the four-platform rule: `KinetixEmpty` family on Jetpack Compose, SwiftUI, and Flutter too.
- 83830b2: Add `Kbd` and `KbdGroup` — a single keyboard key glyph, plus a wrapper for shortcut combos (`⌘` `K`). Fills the "missing components" gap flagged in the infra/design-system audit against shadcn/ui's current matrix. Ships on all four platforms per the four-platform rule: `KinetixKbd`/`KinetixKbdGroup` on Jetpack Compose, SwiftUI, and Flutter too.

## 0.7.0

### Minor Changes

- 7f19c38: Add `asChild` support to `Badge` and `Tag`, so both can render as a single wrapped element (e.g. `<Badge asChild><a href="/new">New</a></Badge>`) instead of always forcing a `<div>`/`<span>`. `Toggle` and `ToggleGroup` already supported `asChild` transparently via their underlying Radix primitives — no change needed there, just confirming for the record.
  
  `Tag`'s `onRemove` dismiss button still works with `asChild`: it nests inside the slotted element (Radix `Slot` can only render one root node). Avoid pairing `asChild` + `onRemove` with an `<a>` child specifically, since a nested `<button>` inside an anchor is invalid HTML.
- 7d1ef8f: Add three new DTCG token primitives — `duration`/`easing` (motion), `opacity`, and `z-index` — grounded in the values already hardcoded across the component library (`duration-200/300/500/1000`, `ease-linear`/`ease-in-out`, `opacity-0/50/70/100`, `z-[1]/z-10/z-20/z-40/z-50`), rather than invented from scratch. Compiled to `--duration-*`/`--easing-*`/`--opacity-*`/`--z-index-*` CSS custom properties, `KinetixMotion.swift`/`.kt`/`.dart` on the three native platforms, and new `packages/ui`'s `tailwind.config.ts` utilities (`duration-fast`, `ease-standard`, `opacity-disabled`, `z-overlay`, etc.) that every component that previously hardcoded these values now uses directly.
  
  A handful of pre-existing values that don't cleanly match a token step (`disabled:opacity-40` in `AudioPlayer`, `opacity-60` in `DropdownMenu`/`Select`, the `Calendar` nav buttons' resting `opacity-50`) are left as literals with a comment rather than silently normalized to the nearest token — that's a design call for later, not a rename.

## 0.6.5

No changes in this release.

## 0.6.4

### Patch Changes

- ea63e52: Upgrade the React platform to its latest supported toolchain: React 19, all Radix UI primitives, and the component library's other dependencies (recharts, react-day-picker, @tanstack/react-table, react-resizable-panels, zod, etc.) bumped to their current major releases.
  
  `Calendar`, `Chart`, `DataTable`, and `ResizablePanelGroup`/`ResizablePanel`/`ResizableHandle` were ported to the new APIs of `react-day-picker` v10, `recharts` v3, `@tanstack/react-table` v9, and `react-resizable-panels` v4 respectively — their own public props are unchanged, but anything reaching past them into the underlying library's DOM structure, class names, or data attributes (e.g. `.day-range-start`, `data-panel-group-direction`) should double check against the new libraries' output.

## 0.6.3

### Patch Changes

- ff37bef: Release plumbing: publish via npm **trusted publishing** (OIDC) instead of a long-lived `NPM_TOKEN`. Each package has a trusted publisher (this repo + `release.yml`) configured on npmjs.com; `pnpm publish` exchanges the GitHub Actions OIDC token for a short-lived registry token. No package contents change.

## 0.6.2

### Patch Changes

- ce4184f: The release now publishes via `pnpm -r publish --provenance` (a directory publish) instead of `changeset publish` (which packs to a tarball first — that path drops provenance). Git tags are created with `changeset git-tag`. This is the release that should finally carry an npm provenance attestation.

## 0.6.1

### Patch Changes

- 7f749b9: Publishes now carry an npm **provenance** attestation.
  
  `changeset publish` in this pnpm workspace shells out to `pnpm publish`, which didn't pick up the `NPM_CONFIG_PROVENANCE` workflow env var — so 0.5.1 / 0.6.0 shipped without attestations. `publishConfig.provenance: true` in each package's `package.json` is the tool-agnostic switch; it only fires in CI (OIDC), which is the only place these publish.

## 0.6.0

### Minor Changes

- fa72913: Add **AppBar** — a web application top bar.
  
  `AppBar` + `AppBarBrand` / `AppBarNav` / `AppBarLink` / `AppBarActions`: a sticky bordered header with a brand slot, a row of primary nav links (`active` marks the current one, `asChild` forwards to a framework `<Link>`), and a trailing actions slot. Below the `md` breakpoint the nav collapses behind a menu toggle into a panel under the bar. `useAppBar()` exposes the menu open state.
  
  `NavigationBar` remains the mobile back-button bar; `AppBar` is the desktop app shell. Registry / Storybook / docs entry included; native ports (SwiftUI / Compose / Flutter) to follow.

## 0.5.1

### Patch Changes

- bec7a0c: Security hardening.
  
  - **`@kinetixui/cli`** — validates the registry base URL (http/https only), every component / registry-dependency name, and every npm dependency spec before it reaches a fetch URL or the package manager, and refuses to write a file outside the project root. A hostile registry or a checked-in `kinetixui.json` can no longer steer where files land or what gets installed.
  - **`@kinetixui/ui`** — `chart.tsx` sanitises the identifiers and colour values it interpolates into its inline `<style>` (strips everything but `[\w-]` from identifiers; drops colour values carrying characters that could close the declaration, the rule, or the element).
  
  Published with npm provenance for the first time.

## 0.5.0

### Minor Changes

- 3e0dc4b: **New `azure` primitive ramp + `--primary` is an action blue, set independently
  per theme.** The desaturated navy (`Primay` from Figma) read as near-black once
  pushed for contrast, so `--primary` is now a real blue that pops as a button/link
  colour. A new `color.azure` ramp (15 steps, Tailwind-blue-derived) backs it;
  light and dark map to different steps — two palettes, not one flipped:
  
  - light `--primary` / `--ring` / `--accent-foreground` / `--sidebar-primary` /
    `--sidebar-accent-foreground` / `--sidebar-ring` → `azure.700` `#1d4ed8`
    (6.7:1 on the background, 6.2:1 under `--primary-foreground`).
  - dark `--primary` / `--ring` / `--sidebar-primary` / `--sidebar-ring` →
    `azure.400` `#60a5fa` (`#1d4ed8` would be ~2.9:1 on the near-black dark
    surface; `#60a5fa` clears 7.7:1).
  - `shadow.focus` re-baked per theme (`#1d4ed8` light, `#60a5fa` dark).
  
  **`--secondary` deepened** `green.50` → `green.200` (`#f1f3f1` → `#c7cfc7`) so a
  secondary button/chip actually stands off the white page; `--secondary-foreground`
  `green.600` → `green.700` (`#465245`), 5.2:1 on the new surface.
  
  `--chart-1` stays navy (`blue.500`) — the data-viz ramp is tuned for categorical
  separation, not brand. `check:contrast` passes AA in both themes. Native token
  sets (SwiftUI / Compose / Flutter) and the CLI registry `tokens` style are
  regenerated.

## 0.4.3

### Patch Changes

- 196d4b0: **`--chart-6`, `--chart-7`, `--chart-8`** added to the token contract (light +
  dark, plus the `chart.6/7/8` Tailwind colours) so stacked / categorical charts
  with more than five series stay distinguishable.
  
  **`ChartContainer`** gains `state` (`"loading" | "empty" | "error"` — renders a
  shimmer / message / alert placeholder), `stateMessage`, and `srTable` (a
  visually-hidden `<table>` of the underlying numbers for screen readers).

## 0.4.2

### Patch Changes

- 7ad6a21: **Chart text alternative.** `ChartContainer` now renders `role="img"` with an
  `aria-label` — pass `label` with a one-line summary of what the chart shows
  (WCAG 1.1.1); it falls back to `"Chart"`. Cartesian recipes already pass
  `accessibilityLayer` for keyboard data-point navigation.
- 32779bc: `ChartContainer` now scrubs two redundant Recharts a11y artefacts from its
  rendered output: the `role="img"` (no `<title>`) that Recharts stamps on every
  sector / dot `<path>` — noise, since the container already carries the text
  alternative — and the unnamed `<svg role="application">` its
  `accessibilityLayer` leaves behind, which now gets the container's label. Clears
  axe `svg-img-alt` on chart pages.
- f44e7a2: **Dark-mode focus ring.** The `--shadow-focus{,-destructive,-success,-warning}`
  composites now carry a real dark set built from the dark `--ring` / semantic
  primitives (`tokens/semantic/shadow.dark.json`). Previously they baked a
  light-theme navy that measured ~1.7:1 against the dark surface — below WCAG 2.2
  SC 1.4.11 (3:1); it now clears 8.8:1. New export
  `@kinetixui/tokens/css/extras/dark` (also bundled into
  `registry/kinetixui/globals.css`); add its `@import` after
  `@kinetixui/tokens/css/extras`.
  
  **NumberInput** — the −/+ stepper buttons now draw a `--ring` inset outline on
  `:focus-visible` so keyboard users can tell which control is focused (they
  previously showed only a container-level ring).
- 183abbf: Light-mode `--warning` moved from the Figma `onWarningContainer` orange
  (`#f97907`) to `amber.800` (`#7f5b21`). The orange was **2.7:1** as `text-warning`
  on the page and **2.6:1** in the `Tag` warning variant — both fail WCAG AA; the
  dark-amber clears 5.8–6.1:1. Dark-mode `--warning` is unchanged (bright
  `amber.400`). `check:contrast` now enforces every warning pair with no
  allow-list.

## 0.4.1

### Patch Changes

- 1fc0e08: Light-mode `--destructive` now resolves to `red.500` (`#c60a0a`) instead of the
  Figma `error` value (`#ec5047`), which failed WCAG AA — 3.33:1 as destructive-
  button text and 3.62:1 as `text-destructive` on the page. It now clears
  5.6–6.1:1. Dark mode is unchanged.
  
  Repository metadata (`repository` / `homepage` URLs) updated for the `zedalleys`
  GitHub org.

## 0.4.0

## 0.3.1

### Patch Changes

- 0c2b89c: Put `@kinetixui/cli`, `@kinetixui/tokens` and `@kinetixui/ui` on one shared version line (changesets `fixed` group). `@kinetixui/tokens` and `@kinetixui/ui` were realigned from 0.1.0 to match `@kinetixui/cli`; from here they always version and publish together.

## 0.1.0

### Minor Changes

- 07db4b3: Add 4 more components on the existing token contract:
  
  - **`AudioPlayer`** — native `<audio>` playback with a scrubber, `mm:ss` time
    labels, ±10s skip and prev/next callbacks. `variant="full" | "mini"`.
  - **`CircularProgress`** — ring progress indicator with an optional centre value.
  - **`Image`** — ratio-locked image (`1:1` / `3:2` / `4:3` / `3:4` / `3:1` /
    `16:9` presets or a number), muted loading placeholder, error fallback.
  - **`Inform`** — persistent, dismissible, intent-tinted inline notice with an
    optional CTA. `variant="information" | "warning" | "success" | "error" | "action"`.
- 3d87f1c: Add 10 more mobile-pattern components on the existing token contract:
  
  - **`Rating`** — star rating input / display, controlled or uncontrolled.
  - **`Spinner`** — lightweight loading indicator (`size`, `variant`).
  - **`List` / `ListItem`** — leading icon/avatar, title, description, trailing
    content; for mobile menus, settings screens, search results.
  - **`Stepper`** — numbered multi-step progress, `orientation="horizontal" |
    "vertical"`.
  - **`Fab`** / `fabVariants` — floating action button, circular or `extended`.
  - **`TabBar` / `TabBarItem`** — mobile bottom navigation, with an optional
    badge.
  - **`NavigationBar`** — mobile top app bar (back button, title, info text,
    actions).
  - **`FileUpload` / `FileUploadItem`** — drag-and-drop zone plus a file list
    (loading / uploaded / error states); upload logic stays the consumer's.
  - **`AvatarGroup`** — stacked avatars with a "+N" overflow marker.
  - **`DatePicker`** — promoted from a Popover+Calendar doc recipe to a real
    component, with `label` / `helperText` / `error` states.
- 3d87f1c: Add 6 more components on the existing token contract:
  
  - **`CodeBlock`** — code display with a copy button and, for more than one
    file, a tab strip.
  - **`Metric`** — stat / KPI display (label, value, trend indicator, optional
    chart or icon slot).
  - **`NumberInput`** — numeric field with increment / decrement controls.
  - **`Quote`** — blockquote with an optional attributed author.
  - **`Footer`** / `FooterColumn` / `FooterLink` / `FooterBottom` — page footer
    shell, columns of nav links plus a bottom bar.
  - **`TableOfContents`** — anchor-link nav list with indent levels and an
    active-item state.
- 1a727a7: First public release.
  
  - **@kinetixui/tokens** — the KinetixUI token contract: `--*` CSS variables
    (light + dark), `--shadow-*` / `--text-*` composites, a typed `tokens` object,
    and native text styles (`KinetixType.swift`, `KinetixType.kt`, `app_text.dart`).
  - **@kinetixui/ui** — 56 React components on the token contract (CVA + Radix +
    Tailwind), plus the `tailwind.config` preset. Also installable via the shadcn
    registry at `kinetixui.com/r/*.json`.
