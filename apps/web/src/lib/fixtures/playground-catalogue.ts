/**
 * The bounded component set the playground drives, and the controls each one offers beyond its `cva`
 * variants.
 *
 * ── Why a bounded set and not all 109 ─────────────────────────────────────
 *
 * /components already lists every entry in the registry and every component has its own documentation
 * page. A second complete catalogue would be a competing catalogue, and the one thing it could offer
 * that those cannot — real theme and real viewport, see `playground-stage.tsx` — does not need 109
 * entries to be demonstrated. Sixteen entries, covering the six families an evaluator asks about
 * (actions, inputs, selection, navigation, feedback, overlays, data), is enough to answer "does this
 * design system hold together across its own surface" and small enough that every control in it was
 * read off the component.
 *
 * ── Where each control comes from ─────────────────────────────────────────
 *
 * VARIANTS are not declared here. They are parsed from the component's source at request time
 * (`variant-source.ts`), so this file cannot disagree with the library about what variants exist.
 *
 * FLAGS and NUMBERS are declared, because they are ordinary props rather than `cva` keys — `disabled`
 * on a Radix root, `value` on Progress, `indeterminate` on nothing (Checkbox's third state is
 * `checked="indeterminate"`, which is why it is a variant-shaped control here and not a flag).
 * `playground-catalogue.test.ts` asserts, for every declared prop, that the name occurs in the
 * component's own source — a declaration naming a prop the component does not take fails the suite.
 *
 * SYMBOLS and TARGETS are declared, because neither can be derived. `symbol` is the exported root the
 * specimen renders, and it is NOT the label with its spaces removed: "Number input" is `NumberInput`
 * and "Radio group" is `RadioGroup`, so a printer that de-spaced the label printed `<Numberinput />` —
 * a tag no import resolves. `target` names the exported symbol a prop is actually set on when that is
 * not the root: Tabs' `motion` belongs to `TabsList` and Sheet's `side` to `SheetContent`, and a
 * printer that put them on the root advertised an API the component does not have. The suite asserts
 * every symbol and target against the built library's own exports.
 *
 * OMITTED variant props are listed per entry with a reason. The only ones omitted are `cva` keys that
 * exist to paint a state the browser owns (`state: Hover | Focus | Active`) where a control would
 * teach the wrong model, and they are omitted from the *default* selection, not hidden: the stage
 * still honours them when asked, because documenting a pressed Button is a real need.
 */
export type PlaygroundGroup =
  | "Actions and controls"
  | "Forms and inputs"
  | "Selection controls"
  | "Navigation"
  | "Feedback and status"
  | "Overlays"
  | "Data presentation";

export const GROUP_ORDER: PlaygroundGroup[] = [
  "Actions and controls",
  "Forms and inputs",
  "Selection controls",
  "Navigation",
  "Feedback and status",
  "Overlays",
  "Data presentation",
];

/**
 * How a declared control's prop relates to the component, which decides how the test suite verifies it.
 *
 *   "own"         the component names the prop itself — the test requires the name in its source.
 *   "passthrough" the component spreads `...props` onto a native element or a vendor primitive, so the
 *                 prop is real and effective but never written in our file. The test requires the spread
 *                 instead, and the panel says where the prop is handled.
 *   "composition" NOT a prop. The stage composes something different — a deeper breadcrumb, a dialog
 *                 with or without a footer row. The test requires these to be absent from the component
 *                 source, which is the assertion that stops a composition control from quietly being
 *                 described as an API.
 */
export type PropOrigin = "own" | "passthrough" | "composition";

export type FlagControl = {
  /** The real prop this sets, or the stage's own name when `origin` is "composition". */
  prop: string;
  /**
   * The exported symbol this prop is set on, when that is not the entry's root `symbol`. Omitted means
   * the root. The printed example places the prop here, because this is where the specimen places it.
   */
  target?: string;
  label: string;
  origin: PropOrigin;
  initial?: boolean;
  /** Shown beside the control when the prop needs one sentence of truth. */
  note?: string;
};

export type NumberControl = {
  prop: string;
  /**
   * The exported symbol this prop is set on, when that is not the entry's root `symbol`. Omitted means
   * the root. The printed example places the prop here, because this is where the specimen places it.
   */
  target?: string;
  label: string;
  origin: PropOrigin;
  min: number;
  max: number;
  step: number;
  initial: number;
};

export type ChoiceControl = {
  prop: string;
  /**
   * The exported symbol this prop is set on, when that is not the entry's root `symbol`. Omitted means
   * the root. The printed example places the prop here, because this is where the specimen places it.
   */
  target?: string;
  label: string;
  origin: PropOrigin;
  options: string[];
  initial: string;
  note?: string;
};

export type PlaygroundEntry = {
  /** The registry slug. Verified against `components.manifest.json` by the test suite. */
  slug: string;
  label: string;
  /**
   * The exported symbol the specimen renders as its root, and the tag the printed example opens with.
   * Declared rather than derived from `label`; the suite asserts the library exports it.
   */
  symbol: string;
  group: PlaygroundGroup;
  /**
   * The source file whose first `cva` the variant controls come from, when the component has one.
   * Usually the slug; `sheet` is the example where the variants live on the Content, not the Root.
   */
  variantSource?: string;
  /** `cva` keys the control panel collapses behind "painted states", with the reason. */
  paintedStateProps?: string[];
  /**
   * The exported symbol the parsed variants are set on, when that is not `symbol`. `sheet`'s `cva`
   * lives on the Content, so `side` is a `SheetContent` prop and the example must print it there.
   */
  variantTarget?: string;
  flags?: FlagControl[];
  numbers?: NumberControl[];
  choices?: ChoiceControl[];
  /** What the reader is looking at, in the reader's terms — never the implementation's. */
  summary: string;
};

export const PLAYGROUND_ENTRIES: PlaygroundEntry[] = [
  {
    slug: "button",
    symbol: "Button",
    label: "Button",
    group: "Actions and controls",
    variantSource: "button",
    paintedStateProps: ["state"],
    flags: [{ prop: "disabled", label: "Disabled", origin: "passthrough" }],
    summary: "Six variants, four sizes and three corner treatments, with the painted states the docs use.",
  },
  {
    slug: "toggle",
    symbol: "Toggle",
    label: "Toggle",
    group: "Actions and controls",
    variantSource: "toggle",
    flags: [
      { prop: "disabled", label: "Disabled", origin: "passthrough" },
      {
        // Radix's Toggle Root owns `pressed`; our wrapper destructures only `variant`, `size` and
        // `leadingIcon` and spreads the rest. Declared `own` at first, and the suite passed — because
        // `\bpressed\b` matched the word inside `aria-pressed` in a comment. The assertion was
        // hardened (see the test) and this went back to what it is.
        prop: "pressed",
        label: "Pressed",
        origin: "passthrough",
        note: "Controlled: the stage holds the value, so the toggle stays where you put it.",
      },
    ],
    summary: "A two-state control that reports itself as pressed rather than checked.",
  },
  {
    slug: "input",
    symbol: "Input",
    label: "Input",
    group: "Forms and inputs",
    variantSource: "input",
    paintedStateProps: ["state"],
    flags: [
      { prop: "disabled", label: "Disabled", origin: "passthrough" },
      { prop: "readOnly", label: "Read only", origin: "passthrough" },
    ],
    summary: "Four painted states and four corner treatments over a real text field.",
  },
  {
    slug: "textarea",
    symbol: "Textarea",
    label: "Textarea",
    group: "Forms and inputs",
    variantSource: "textarea",
    paintedStateProps: ["state"],
    flags: [{ prop: "disabled", label: "Disabled", origin: "own" }],
    summary: "The multi-line field, sharing Input's painted-state vocabulary.",
  },
  {
    slug: "number-input",
    symbol: "NumberInput",
    label: "Number input",
    group: "Forms and inputs",
    flags: [{ prop: "disabled", label: "Disabled", origin: "own" }],
    numbers: [
      { prop: "step", label: "Step", origin: "own", min: 1, max: 25, step: 1, initial: 1 },
      { prop: "min", label: "Minimum", origin: "own", min: 0, max: 50, step: 1, initial: 0 },
      { prop: "max", label: "Maximum", origin: "own", min: 10, max: 200, step: 10, initial: 100 },
    ],
    summary: "Stepper buttons and keyboard increment over a bounded numeric value.",
  },
  {
    slug: "checkbox",
    symbol: "Checkbox",
    label: "Checkbox",
    group: "Selection controls",
    choices: [
      {
        prop: "checked",
        label: "Checked",
        origin: "own",
        options: ["false", "true", "indeterminate"],
        initial: "false",
        note: "A checkbox's third state is a value of `checked`, not a separate prop.",
      },
    ],
    flags: [{ prop: "disabled", label: "Disabled", origin: "passthrough" }],
    summary: "Three states, one prop — including the mixed state a parent row needs.",
  },
  {
    slug: "switch",
    symbol: "Switch",
    label: "Switch",
    group: "Selection controls",
    flags: [
      { prop: "checked", label: "On", origin: "own" },
      { prop: "disabled", label: "Disabled", origin: "passthrough" },
    ],
    summary: "An immediate-effect control, distinct from a checkbox that waits for a submit.",
  },
  {
    slug: "radio-group",
    symbol: "RadioGroup",
    label: "Radio group",
    group: "Selection controls",
    flags: [{ prop: "disabled", label: "Disabled", origin: "passthrough" }],
    // No orientation control. Radix's Root takes `orientation`, but our RadioGroup lays its items out
    // with `grid gap-3` unconditionally, so the control would change the keyboard model's declared axis
    // and leave the layout exactly where it was. A control that looks like it switches something and
    // does not is the failure `preview-environment.tsx` already refuses to ship; it is refused here too.
    summary: "One choice from a set, with arrow-key movement inside a single tab stop.",
  },
  {
    slug: "tabs",
    symbol: "Tabs",
    label: "Tabs",
    group: "Navigation",
    choices: [
      {
        prop: "orientation",
        label: "Orientation",
        origin: "passthrough",
        options: ["horizontal", "vertical"],
        initial: "horizontal",
      },
      {
        // The prop is `motion` on TabsList. The options are the library's own `TABS_MOTION`, and they
        // are written here rather than imported: importing the constant into this module threw
        // `TABS_MOTION is not iterable` at module scope, because the catalogue is pulled in on both
        // sides of a `"use client"` boundary and the binding is not initialised when the client chunk
        // evaluates. Drift protection moved to the suite instead, which imports the real constant and
        // asserts this list equals it — the same guarantee, enforced where the import works.
        prop: "motion",
        label: "Indicator motion",
        origin: "own",
        target: "TabsList",
        options: ["classic", "fluid", "none"],
        initial: "classic",
        note: "Set on TabsList. A reader who asks for less motion still lands on the right tab, without the travel.",
      },
    ],
    summary: "The selected-tab indicator, its three motion identities and both orientations.",
  },
  {
    slug: "breadcrumb",
    symbol: "Breadcrumb",
    label: "Breadcrumb",
    group: "Navigation",
    numbers: [{ prop: "depth", label: "Trail length", origin: "composition", min: 2, max: 6, step: 1, initial: 3 }],
    summary: "Where the reader is, with the last item marked as the current page rather than a link.",
  },
  {
    slug: "alert",
    symbol: "Alert",
    label: "Alert",
    group: "Feedback and status",
    variantSource: "alert",
    flags: [{ prop: "icon", label: "Leading icon", origin: "composition" }],
    summary: "Five intents, each pairing a colour with an icon so colour is not the only signal.",
  },
  {
    slug: "badge",
    symbol: "Badge",
    label: "Badge",
    group: "Feedback and status",
    variantSource: "badge",
    summary: "Five intents at label scale, for status inside a dense row.",
  },
  {
    slug: "progress",
    symbol: "Progress",
    label: "Progress",
    group: "Feedback and status",
    numbers: [{ prop: "value", label: "Value", origin: "own", min: 0, max: 100, step: 1, initial: 40 }],
    summary: "A determinate bar that announces the value it paints.",
  },
  {
    slug: "dialog",
    symbol: "Dialog",
    label: "Dialog",
    group: "Overlays",
    flags: [{ prop: "showFooter", label: "Footer actions", origin: "composition", initial: true }],
    summary: "A focus-trapping overlay; open it inside the stage to see the trap and the restore.",
  },
  {
    slug: "sheet",
    symbol: "Sheet",
    label: "Sheet",
    group: "Overlays",
    variantSource: "sheet",
    variantTarget: "SheetContent",
    summary: "An edge panel whose `start` and `end` sides follow the reading direction.",
  },
  {
    slug: "metric",
    symbol: "Metric",
    label: "Metric",
    group: "Data presentation",
    choices: [{ prop: "trend", label: "Trend", origin: "own", options: ["up", "down", "neutral"], initial: "up" }],
    summary: "One number with its label, change and direction, sized for a dashboard row.",
  },
];

export const ENTRY_BY_SLUG = new Map(PLAYGROUND_ENTRIES.map((entry) => [entry.slug, entry]));

/** The slug the playground opens on. Button, because its control surface is the widest. */
export const DEFAULT_SLUG = "button";
