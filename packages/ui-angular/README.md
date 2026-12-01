# @kinetixui/angular

KinetixUI for Angular — standalone directives and components built on the same generated design token
contract as the other KinetixUI implementations.

> **Preview.** This package is published so it can be used and reported on, and publication is
> distribution, not maturity. It carries **80 of the 109 entries in the KinetixUI catalogue** and is
> rolling out in waves. Expect gaps, and expect APIs to move within `0.x`. If you need the full
> catalogue today, that is the React implementation (`@kinetixui/ui`).

```bash
npm install @kinetixui/angular @kinetixui/tokens
```

## What it currently provides

80 catalogue entries, as **260 exported symbols**: 79 components and one recipe, the combobox — a popover
holding a command, which adds no symbol of its own (a component plus its parts and variant types count
separately). Present today:

`accordion` · `alert` · `alert-dialog` · `app-bar` · `aspect-ratio` · `avatar` · `avatar-group` · `badge` ·
`banner` · `breadcrumb` · `button` · `button-group` · `card` · `carousel` · `checkbox` · `circular-progress` ·
`code-block` · `collapsible` · `combobox` (recipe) · `command` · `comparison-slider` · `context-menu` ·
`description-list` · `dialog` ·
`drawer` · `dropdown-menu` ·
`empty` · `fab` · `field` · `footer` · `hover-card` · `image` · `inform` · `input` · `input-group` ·
`input-otp` · `kbd` · `label` · `list` · `marquee` · `menubar` · `metric` · `modal` · `multi-select` ·
`native-select` ·
`navigation-bar` · `navigation-menu` · `notification-center` · `number-input` ·
`page-header` · `pagination` · `password-input` · `popover` · `progress` · `quote` · `radio-group` ·
`rating` · `resizable` · `scroll-area` · `segmented-control` · `select` · `separator` · `sheet` · `sidebar` ·
`skeleton` · `slider` ·
`sonner` (`kx-toaster` and `KxToasterService`) · `spinner` · `stepper` ·
`switch` · `tab-bar` · `table-of-contents` · `tabs` · `tag` · `textarea` · `timeline` · `toggle` ·
`toggle-group` · `tooltip` · `tour`

Not present: data display (table, data grid, data table, virtual list, tree view, chart and the viewers),
the date and colour pickers, file upload, the media and editor components, and the rest of the catalogue. The authoritative, always-current list — and the reason each absent component is absent — is
at [kinetixui.com/docs/platforms](https://kinetixui.com/docs/platforms), generated from the same manifest
this package is built against.

## Minimal usage

Load the stylesheets once, then import the standalone symbols you need. All four token sheets are
needed: `css/extras` defines the focus ring the components draw in place of the browser outline, and
the two `/dark` sheets are what the `.dark` class switches to.

```css
/* your global stylesheet */
@import "@kinetixui/tokens/css";
@import "@kinetixui/tokens/css/dark";
@import "@kinetixui/tokens/css/extras";
@import "@kinetixui/tokens/css/extras/dark";
@import "@kinetixui/angular/styles.css";
```

```ts
import { Component } from '@angular/core';
import { KxButton, KxCard, KxCardContent } from '@kinetixui/angular';

@Component({
  selector: 'app-example',
  imports: [KxButton, KxCard, KxCardContent],
  template: `
    <kx-card>
      <kx-card-content>
        <button kxButton variant="Primary">Save</button>
        <button kxButton variant="Outline" size="lg">Cancel</button>
      </kx-card-content>
    </kx-card>
  `,
})
export class ExampleComponent {}
```

## Design choice worth knowing: directives on real elements

The package uses two shapes, and which one you get follows the semantics rather than a house style.

**Where a native element already carries the semantics, it is a directive on that element.**
`<button kxButton>` is a real `<button>`, so it keeps its own role, `type`, `disabled`, form submission,
focus order and the browser's activation behaviour — none of which has to be re-created with ARIA. There
is no `<kx-button>`.

**Where there is no native equivalent, it is a component.** A card is a composed surface with no HTML
element behind it, so it is `<kx-card>` / `<kx-card-content>`.

So you apply an attribute to semantic elements and nest a tag for composed ones. Check the import's name
in your editor if you are unsure: `KxButton` is a directive, `KxCard` is a component.

## Environment

- **Angular 21** — `@angular/core` and `@angular/forms` are peers at `^21.0.0`
- **`@kinetixui/tokens`** is a peer at `>=0.24.0 <0.27.0`; install it alongside this package. It reads
  `--surface-grouped` and `--on-info-container`, which tokens 0.23.x does not define, and
  `--on-success-container`, `--on-warning-container` and `--on-destructive-container` (the text of a
  `kx-banner` / `kx-inform` success, warning or error), which arrive in tokens 0.26.0. The stylesheet
  gives each of those three a CSS fallback to the plain status role, so on tokens 0.24.x and 0.25.x the
  notices keep the colour they had before the contrast fix instead of inheriting an arbitrary ancestor
  colour; the lower bound therefore stays where it was
- Standalone APIs only — no NgModules are exported
- Built with ng-packagr; ships `fesm2022` plus types, and is compiled and strict-template-typechecked in
  CI on every change

## Accessibility

What is verified is published rather than asserted. For this package: **80 of 80 implementations have
interaction and accessibility verification** — from unit suites in jsdom, and from `check:angular-browser`,
which runs the package as a live Angular application in Chromium: every usage example and state fixture
under axe in light and dark, forced colours and reduced motion, and every interactive component driven by a
real keyboard; and from `check:angular-overlays`, which opens every overlay, alone, nested and composed, and
measures stacking, dismissal, scroll locking, focus restoration and placement; and from
`check:angular-collections`, which drives the three menus by keyboard and pointer — submenus, typeahead,
context menus at the pointer and from the keyboard, the menubar's moves between menus — and the listboxes
(select, command, multi-select, the combobox recipe): the active descendant after every key, filtering,
disabled options, chips, focus return, nested overlays and duplicate ids — and the navigation menu, which
is site navigation (links and disclosure buttons, never menu roles). `check:angular-overlays` also drives the
toaster on real timers (pause on hover and focus with the elapsed time kept, separate toasters, no focus
stolen), the notification center, the tour (a modal dialog with missing, removed and scrolled-to targets) and
the sidebar (a persistent panel on desktop, the family's sheet on a phone, across the breakpoint). And from
`check:angular-layout`, which drives the scroll area, resizable panels, carousel and comparison slider by
keyboard, mouse, pen and touch — releases outside, a group resized or a handle disabled mid-drag, lost capture,
touch cancel, content and containers that resize — with the page instrumented so a pointer listener exists
only while a drag runs and no ResizeObserver outlives its component.
47 components have RTL verification (measured in an LTR page, an RTL page, and each nested in the other); 53 have large-text verification at 200% text, at desktop and phone width; the switch, accordion,
collapsible, app bar, all eight overlays, the three menus, select, multi-select, the navigation menu, the
toaster, the notification center, the tour, the sidebar and the carousel have reduced-motion verification (motion runs at normal settings, and is
suppressed with the same end state under reduced motion). Visual states are measured on rendered pixels by `check:selection-visual`
(checkbox, radio group, switch, segmented control), `check:entry-visual` (input, textarea, select, native
select, tabs), `check:composite-visual` (input group, number input, multi-select, one-time code, password
input),
`check:navigation-visual` (breadcrumb, pagination, table of contents, tab bar, app bar, footer, accordion,
navigation menu, sidebar),
`check:overlay-visual` (dialog, alert dialog, modal, sheet, drawer, popover, tooltip, hover card, toast,
notification center, tour),
`check:menu-visual` (dropdown menu, context menu, menubar, and the select's and multi-select's options),
`check:layout-visual` (scroll area, resizable, carousel, comparison slider) and
`check:card-visual` (the card at rest, and as a link or button). This is evidence for the behaviours
listed, not an accessibility certification. There is no snapshot visual-regression suite, here or anywhere
in KinetixUI.

The per-component, per-kind evidence table is at
[kinetixui.com/docs/platforms](https://kinetixui.com/docs/platforms).

## Limitations

- **Preview, and 80 of 109 entries.** Do not plan around a component that is not in the list above.
- Versioned independently of `@kinetixui/{ui,tokens,cli}` — its version number does not track theirs.
- The token peer range is a deliberate compatibility claim, widened only after the package is verified
  against a new token version. It will not silently follow the token package.
- Pre-1.0: APIs can move in a minor.

## Links

- Angular documentation — <https://kinetixui.com/docs/angular>
- Platform coverage and evidence — <https://kinetixui.com/docs/platforms>
- Components — <https://kinetixui.com/components>
- Source — <https://github.com/zedalleys/kinetixui>

## License

MIT

### ReferenceCode

`KxReferenceCode` presents supplied `label` and exact string `value`, including whitespace and Unicode, without generating or validating business references. Import it from `@kinetixui/angular`; copy is a native Button action using the browser Clipboard API. `copied` emits only after confirmed success for the current value and operation. Copy failure remains visible with manual text selection; success feedback expires after two seconds. Value/copyable/disabled replacement invalidates pending feedback. An unrelated label update preserves a failure. The button name remains its visible `copyLabel` plus supplied context. Consumer callback errors go through Angular ErrorHandler and do not turn clipboard success into failure. Actual clipboard writes and storage policies remain product/browser concerns. No OS clipboard, native runtime, public distribution or hosted acceptance is implied by a local source candidate.
### Generic FileUpload (local candidate)

`KxFileUpload` preserves a native labelled file input. `files` is a readonly product-owned `KxUploadFile[]`; IDs must be unique nonempty strings. `filesSelected` emits exact `File[]` selection intent and resets only the native input to allow reselection. `remove` and optional `retry` emit the stable record ID, without editing the authoritative collection. No transport, content validation, preview, storage or business document lifecycle is included. `accept` is browser selection guidance, not a security policy.

Known zero size displays `0 B`; omitted/null is `Size unknown`; negative, nonfinite, fractional or unsafe integers are `Invalid size`. Binary unit labels match existing Core conventions. Product status/progress/errors are independent supplied facts; reaching100% never becomes uploaded. Errors persist until the parent changes them. Optional supplied `context` disambiguates action names, otherwise stable ID provides context. Filenames wrap fully and use direction isolation.

Native file selection is the bounded first wave. React drag/drop is not ported; no dropzone imitation or inaccessible custom picker. Native browser picker wording follows the browser locale; supplied component labels and actions use `label`/`labels`. Focus remains with surviving keyed controls; a removed focused action moves to the nearest remaining remove action or native input only while this component owns focus. Deliberate external focus/pointer/window departure is respected. Async business ordering belongs to the parent.
### ResultState supplied outcomes

`KxResultState` ports the existing `result-state` identity. Required `status` is one of `success`, `error`, `warning`, `pending`, `info`, `partial`; required `title` states the supplied outcome. `title` and optional `description` accept strings or `TemplateRef<unknown>` for rich inline content. Optional template inputs `icon`, `media`, `reference`, `details`, `primaryAction` and `secondaryAction` preserve caller content and native controls. Default projected content is the details fallback. `statusLabel` localizes the named status mark; `headingLevel` defaults to2 and supports1–6; `align` is center/start. `announce` is opt-in for in-place updates. Routers/products own navigation and focus, and status never implicitly disables an action.

This is presentation of caller-supplied facts, not confirmation, booking/payment execution, validation or workflow authority. No ReferenceCode/FileUpload/Calendar dependency is introduced. There is no independent internal business-state copy or controlled/uncontrolled outcome engine. Pending uses the existing visual Spinner with duplicate semantics hidden and a component-scoped static reduced-motion presentation; shared Spinner/Button source is unchanged. Native/AT/device/hosted/publication acceptance remain separate from this local Angular candidate.
### PassCard: supplied pass presentation

Use `article[kxPassCard]`, `h2`–`h6[kxPassCardTitle]`, header/description/fields/divider/footer parts and the native `div[kxPassCardField]` and `figure[kxPassCardCode]` components. One existing catalogue identity covers these composition helpers. A real heading determines the document outline (the usual equivalent of the React default is `h3`). The first title owned by that article names it; an explicit `aria-label` overrides the title. Nested articles do not borrow each other's titles. Supply a title or explicit name.

Fields use native `dl > div > dt/dd`. Project exact text, `time`, links and native buttons; no business state is copied internally. A code is a caller-supplied visual marked `kxPassCardVisual`, with a required `label` and optional string/number `value`, including zero. For rich readable content, project a native `figcaption` instead of using `value`; do not supply both. Code media keeps its supplied colors/quiet zone in dark themes. This component does not encode/decode codes, determine expiry/validity, authorize admission or establish security/compliance. Static presentation adds no animation or network/storage dependency.
### Calendar: controlled Gregorian civil dates

`KxCalendar` is a single-date foundation under the existing Calendar identity. Supply `[month]="'2026-11'"`, `[selectedDate]="date"`, `(selectedDateChange)="date = $event"` and `(monthChange)="month = $event"`. Strings must be strict `YYYY-MM-DD` / `YYYY-MM`, supported years0001–9999; invalid dates/bounds throw without normalization. Both minimum and maximum are inclusive. Null means no selection. Selection and month are always parent-owned, never optimistic. Repeated activation emits once per event, including an already selected date. Outside-day selection emits a date without implicitly changing the supplied month.

`today` is supplied explicitly or absent; no wall-clock default. `locale` (default en-US) localizes Gregorian names/numerals through Intl in UTC, including Arabic; no Hijri conversion. `weekStartsOn` is explicit Sunday0–Saturday6 (default Monday1), and `dir` is explicit ltr/rtl. Supply localized `labels` and `aria-label`, and set the document or component boundary `lang` to match the displayed language. `disabledDates`, inclusive `minDate`/`maxDate`, and `disabled` communicate supplied facts, not business eligibility.

The labelled grid has full date names starting with the visible day number, selected cell semantics, today's current-date marker and unavailable states. One date is in the tab sequence; unavailable dates stay discoverable but cannot activate. Arrow keys move focus by day/week, Home/End within the explicit week, PageUp/PageDown by month with end-of-month clamping. In RTL, horizontal keys follow visual direction. Enter/Space use guarded native button activation. There are no undocumented modifier shortcuts, selection-on-focus, automatic scrolling or focus trapping. Keyboard crossing into another month requests parent navigation; focus moves only after acceptance while this Calendar still owns focus. External updates never emit intent or steal deliberate external focus.

No ranges, multiple dates, DatePicker overlay, recurrence, booking authority or neutral contracts dependency. Static styling uses existing tokens; selected check/border, today underline and unavailable strike distinguish states without relying on color alone. See `reference/calendar` for synthetic controlled examples and packed browser acceptance.
## MessageBubble (local candidate)

Import `KxMessageBubble` and the existing family helper `KxTypingIndicator`. The parent supplies `variant` (`received` default or `sent`), `grouped`, `status` (`sent`, `delivered`, `read`, or null), `timestamp` (exact string or template), optional avatar template and projected body/actions. Avatar and delivery status belong only to the applicable received/sent side. The parent owns message identity, consecutive-run detection and actual transport/delivery facts. There is no internal message buffer, sending operation or optimistic acknowledgement.

`statusLabels` supplies all three localized visible status words; decorative ticks are hidden from AT. The message is not an automatic live region. Give projected controls their own names, disabled/busy/error state; status/body changes do not restore focus or simulate submission. `KxTypingIndicator` is a separately named status; its three dots are decorative. Its canonical1.2s/150ms loop stops dynamically under reduced motion. No timer or animation dependency is introduced. Layout uses logical grouping corners and preserves mixed-direction text with automatic content direction; timestamps are isolated. Long text wraps without hidden truncation. Existing Button theme-transient limitations remain separate.
### VirtualList (local parity candidate)

`KxVirtualList<T>` presents supplied readonly `items` through a required `TemplateRef<KxVirtualItemContext<T>>` (`$implicit`, absolute `index`), fixed positive `itemHeight`, and pixel-number or CSS `height`. Optional `overscan` defaults to4; `getItemKey(item,index)` preserves caller keys (index fallback follows React). Keys must be unique strings or finite numbers. Supply `label` to name the native list. The component validates invalid geometry rather than fabricating rows, scrolls natively, observes viewport resizing and exposes full-set positions for mounted list items. It never fetches, sorts or mutates supplied data.

Set a row height that accommodates localized content and text scaling. This primitive does not estimate variable heights or become a DataGrid. Off-window focused rows remain mounted (one maximum); deleting an owned focused row returns focus to the list unless the user deliberately moved elsewhere. Parent replacement of content inside a surviving row remains a product focus concern. No global keyboard shortcuts, row selection model, loading engine or decorative row motion. Existing product controls and supplied empty/loading/error messages compose around it. Source availability and exact execution evidence are separately coordinated before integration/publication.
## Local Table candidate (not released)

This candidate adds the existing Table identity on Angular. Import `KxTable`, `KxTableContainer`,
`KxTableCaption`, `KxTableHeader`, `KxTableBody`, `KxTableFooter`, `KxTableRow`, `KxTableHead`,
and `KxTableCell` from `@kinetixui/angular`. These are one component family, not nine catalogue identities.

```html
<kx-table-container label="Supplied records">
  <table kxTable>
    <caption kxTableCaption>Supplied records</caption>
    <thead kxTableHeader><tr kxTableRow><th kxTableHead>Reference</th><th kxTableHead>Status</th></tr></thead>
    <tbody kxTableBody>
      @for (row of rows(); track row.id) {
        <tr kxTableRow><th kxTableHead scope="row">{{row.reference}}</th><td kxTableCell>{{row.status}}</td></tr>
      }
    </tbody>
  </table>
</kx-table-container>
```

Rows and columns are caller-owned. Track stable supplied IDs, not labels, values or positions.
Native `id`, `headers`, `scope`, `colspan`, `rowspan` and ARIA attributes remain available.
`KxTableHead` defaults to `scope="col"`; supply `row`, `rowgroup`, `colgroup` or null explicitly as appropriate.
For multi-level headers the product supplies explicit `id`/`headers` associations; no header graph is inferred.
Use native links/buttons within cells; cells are not focus stops. The optional container requires a meaningful
label and adds a named group/Tab stop only for horizontal overflow. It preserves focus for surviving controls
moved inside the same table; removing/replacing the focused record requires a product-owned destination.
Unrelated updates, deliberate focus departures and static tables receive no automatic focus movement.

Table is static semantic presentation. There is no sorting/filtering/selection/virtualization, data copy or
fetching engine. Empty/loading/error/stale content is supplied composition, as shown in `reference/table`.
Use both documented token sheets (including extras) and styles.css. Layout is logical in RTL and permits
horizontal table scrolling without hiding data. No motion is added.

Canonical Angular availability/evidence integration is held separately: the generator's generic publication
claim cannot be assigned to this unpublished port. Existing public catalogue counts are not advanced here.
No DataTable/DataGrid, Calendar, FileUpload, neutral contracts or new public identity accompanies this port.
