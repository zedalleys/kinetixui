/**
 * KinetixUI product analytics — the ONE interface UI code uses.
 *
 * Components call `analytics.track(...)`; nothing outside `analytics-posthog.ts` knows PostHog exists, so the
 * vendor can change without touching a component. See `apps/web/ANALYTICS.md` for the rules.
 *
 * This file is deliberately small and has no runtime dependency: it holds the event contract, the config gate,
 * a property allowlist, and a tiny dispatcher that queues calls until a client is attached.
 */
import { initAttribution, resetAttributionForTests } from "./analytics-attribution";
import { SAFE_VALUE, cleanPath } from "./analytics-safe";
import { siteLinks } from "./site-links";

export { cleanPath };

/* ------------------------------------------------------------------ event contract */

/** The implementation platforms the site can attribute an event to. Not package managers — those are not platforms. */
export const ANALYTICS_PLATFORMS = ["react", "angular", "swiftui", "compose", "flutter"] as const;
export type AnalyticsPlatform = (typeof ANALYTICS_PLATFORMS)[number];

/**
 * Where on the site something happened. A closed union on purpose: a free-text `source` is how a label, a
 * search string or a name ends up in analytics. Add a member here when a real new surface is instrumented.
 */
export const ANALYTICS_SOURCES = [
  "header",
  "footer",
  "homepage_hero",
  "homepage",
  "homepage_flagship",
  "docs_sidebar",
  "docs_page",
  "component_page",
  "components_gallery",
  "installation_page",
  "changelog_page",
  "create_workspace",
  "iot_page",
  "not_found",
  // Phase 2 conversion sections. Separate sources rather than one "homepage" bucket, because the whole
  // question they exist to answer is *which* part of the narrative moves someone on — a click counted
  // against the page as a whole cannot distinguish the proof section from the adoption ladder.
  "homepage_verification",
  "homepage_adoption",
  // Phase 3. /blocks had no source at all, so Phase 2's `adopt_blocks` CTA pointed at a page whose only
  // signal was `$pageview` — the rung of the adoption ladder we could see people reach for and then not
  // see them use.
  "blocks_gallery",
  // The simulated Building Operations console. Its own source so a link followed from it (GitHub, docs) is
  // attributed to the demo rather than dropped as an unlisted page.
  "building_operations_demo",
  // Business discovery (BD-W3b): the Use Cases hub (/capabilities) and the /use-cases/<domain> pages. Before these,
  // a link or CTA followed from either page had no source, so it was dropped rather than attributed.
  "use_cases_hub",
  "use_case_page",
] as const;
export type AnalyticsSource = (typeof ANALYTICS_SOURCES)[number];

/** The position inside a surface. Stable identifiers, never visible text. */
export const ANALYTICS_LOCATIONS = [
  "hero", "primary_nav", "sidebar", "installation", "code_example", "platform_tabs", "code_tab", "component_header", "footer", "content", "command_menu",
  // What `verification_inspected` opened or followed (BD-W5 F-09).
  "verification_details", "workflow_evidence", "evidence_link",
  // IA-5.21. Which control on a surface a `cta_clicked` came from, where `source` alone cannot say: a component
  // page carries TWO paths to installation (the preview's setup link and the install strip's), and both are
  // `source: component_page`. `not_found` is the 404 page's own control. See `CTA_LOCATIONS`.
  "not_found", "component_preview", "component_onboarding",
] as const;
export type AnalyticsLocation = (typeof ANALYTICS_LOCATIONS)[number];

/*
 * The ONLY values `cta_clicked.location` may carry (IA-5.21 §3.1). A closed subset of `ANALYTICS_LOCATIONS`, so a
 * location is one of four compile-time constants and can never be a route, a DOM id, a query parameter or anything
 * a visitor typed. `component_preview` and `component_onboarding` are the two installation paths on a component
 * page, which `source: component_page` alone cannot tell apart.
 */
export const CTA_LOCATIONS = ["footer", "not_found", "component_preview", "component_onboarding"] as const;
export type CtaLocation = (typeof CTA_LOCATIONS)[number];

/** What a product call-to-action is FOR — never its visible label and never its destination URL. */
export const ANALYTICS_CTA_TARGETS = [
  "get_started",
  "browse_components",
  "read_docs",
  "installation",
  "view_changelog",
  // The hero's "what ships where" link. Worth measuring on its own: it answers the question the hero used to
  // leave open — which of the five platforms you can actually install — so how often it is followed says
  // whether the distinction landed or just added a line.
  "platform_availability",
  /*
   * Phase 2. Each answers one funnel question from `marketing/STRATEGY.md` §7:
   *
   * `platform_coverage`   — Comprehension → Credibility. Distinct from `platform_availability`, which is the
   *                         hero's inline "what ships where" link: both land on /docs/platforms, and merging
   *                         them would hide whether the coverage *button* pulls its weight.
   * `view_verification`   — Credibility. Does the verification argument get followed, or only read?
   * `adopt_tokens` /      — First value. Which rung of the adoption ladder a visitor reaches for is the
   * `adopt_components` /    clearest signal available of whether incremental adoption reads as legitimate,
   * `adopt_blocks`          and which ICP is in front of us: tokens skew P2, components skew P1.
   */
  "platform_coverage",
  "view_verification",
  "adopt_tokens",
  "adopt_components",
  "adopt_blocks",
  /*
   * The /iot link to the full-page Building Operations demo. Not a Qualified Evaluation or Adoption Intent
   * signal (analytics-measurement.ts lists those); it answers only whether the demo is found from /iot.
   */
  "building_operations_demo",
  /*
   * The homepage's "Explore IoT" link to the /iot module page. It was tagged `read_docs`, so a visit to a
   * module showcase was counted as a docs CTA. Not a Qualified Evaluation or Adoption Intent signal: it
   * answers only whether the homepage's module section sends anyone to the module.
   */
  "explore_iot",
] as const;
export type AnalyticsCtaTarget = (typeof ANALYTICS_CTA_TARGETS)[number];

/**
 * The kind of destination a command-menu (⌘K) result is — never the query, the result's title or its URL. Eight
 * values, so a breakdown by it stays readable: `component` is a component docs page, `docs` any other docs page,
 * `link` a main-navigation page, `theme` a theme command.
 */
export const SEARCH_RESULT_TYPES = ["component", "docs", "link", "block", "use_case", "workflow", "capability", "theme"] as const;
export type SearchResultType = (typeof SEARCH_RESULT_TYPES)[number];

/**
 * Properties an event may carry. Every value is a short identifier — a slug, a package name, a hostname, a
 * version — never user text. Anything that is not (see `sanitizeProps`) is dropped before it leaves the browser.
 */
interface EventProps {
  /** which surface produced the event */
  source?: AnalyticsSource;
  /** finer position inside the surface */
  location?: AnalyticsLocation;
  /** a site path WITHOUT query string or hash: "/docs/installation" */
  page?: string;
  /** a component slug: "button", "data-grid" */
  component?: string;
  /**
   * A block slug from `blocks.manifest.json`: "pricing-tier", "profile-form".
   *
   * Deliberately its own property rather than reusing `component`. A block is a composition of catalogue
   * components, so folding the two together would inflate `component_*` metrics with a different kind of
   * thing — the same reasoning that kept IoT examples out of `component_code_copied`.
   */
  block?: string;
  platform?: AnalyticsPlatform;
  /** an npm package name: "@kinetixui/cli" */
  package?: string;
  /** what was targeted: a destination name ("get_started") or a hostname ("github.com") — never a full URL */
  target?: string;
  /** a release version: "0.22.0" */
  version?: string;
}

/** Pick which properties an event takes, and which of them are required. */
type Shape<Required extends keyof EventProps, Optional extends keyof EventProps = never> = {
  [K in Required]-?: NonNullable<EventProps[K]>;
} & { [K in Optional]?: EventProps[K] };

/**
 * The funnel, as a contract. Only events Step 2 will actually fire are declared, and each names exactly the
 * properties it may carry. Adding an event is one line here; a call with an unknown event or property is a
 * compile error.
 */
export interface AnalyticsEvents {
  /*
   * `location` is OPTIONAL and additive (IA-5.21): an event without it is as valid as it ever was, so every
   * `cta_clicked` recorded before this exists stays comparable and no historical analytics is invalidated. It is
   * drawn from the closed `CTA_LOCATIONS` list in `analytics-surfaces.ts` and never from a route, a DOM id, a
   * query parameter or anything a visitor typed. It answers only the question `source` cannot: WHICH control on
   * a surface, where one surface holds two.
   */
  cta_clicked: { source: AnalyticsSource; target: AnalyticsCtaTarget; location?: CtaLocation };
  docs_viewed: Shape<"page", "source" | "platform">;
  installation_viewed: Shape<never, "source" | "platform">;
  cli_command_copied: Shape<"source", "package">;
  install_command_copied: Shape<"source", "package" | "platform">;
  component_viewed: Shape<"component", "platform" | "source">;
  component_code_copied: Shape<"component" | "platform", "source">;
  platform_selected: Shape<"platform", "location" | "component" | "block" | "source">;
  /*
   * Someone looked at a component's source: opened the Code tab (`location: "code_tab"`) or, with it open,
   * switched to another platform's code (`location: "platform_tabs"`). `platform` is the platform whose code is
   * now on screen. Fired only from those two clicks — never on mount, and never because a remembered platform
   * was restored — so "landed on the page" and "inspected the code" can be told apart. Separate from
   * `component_code_copied` on purpose: looking is not wanting the source. In neither Qualified Evaluation nor
   * Adoption Intent (analytics.md §3/§4); a component page already qualifies through `component_viewed`.
   */
  component_code_viewed: Shape<"component" | "platform" | "location", "source">;
  github_clicked: Shape<"source", "location">;
  npm_clicked: Shape<"source", "package">;
  changelog_viewed: Shape<never, "version" | "source">;
  external_link_clicked: Shape<"target", "source" | "location">;
  // Create. Each carries a surface and nothing else: the preset code, the share URL and the generated
  // CSS are all user-authored content, and none of them is any of analytics' business.
  preset_shared: Shape<never, "source">;
  preset_code_copied: Shape<never, "source">;
  preset_loaded: Shape<never, "source">;
  preset_randomized: Shape<never, "source">;
  // Export. `target` is one of the four stable exporter ids — "web-css", "swiftui", "compose",
  // "flutter" — and nothing else travels: not the preset, not the generated code, not the symbol
  // name the author typed. Deliberately separate from `component_code_copied`, which is about
  // copying a catalogue component's code and would stop meaning anything if theme exports were folded into it.
  create_export_target_selected: Shape<"target", "source">;
  create_export_copied: Shape<"target", "source">;
  // IoT. One event, carrying only a surface and a position — never the example's slug as free text,
  // never the snippet. Deliberately NOT `component_code_copied`: that event means a component from
  // the catalogue was copied and is a Qualified Evaluation signal, while an IoT example
  // is a composition from a separate Experimental module. Folding the two together would inflate the
  // metric with a different kind of thing and make the trend unreadable in both directions.
  // The alternative considered was adding an `example` property to `component_code_copied`; rejected
  // for the same reason — a metric that needs a filter to mean what it used to mean has changed.
  iot_example_copied: Shape<"source", "location">;
  /*
   * Blocks. `block` and `platform` are both required: a copy with neither answers no question, and the
   * whole point of the event is which composition, on which platform. Separate from
   * `component_code_copied` for the reason above — a block is not a catalogue component.
   */
  block_code_copied: Shape<"block" | "platform", "source">;
  /*
   * A result was chosen in the command menu (⌘K), by Enter or by pointer. `target` is the kind of destination only
   * (SEARCH_RESULT_TYPES); the search text, the result's title and its URL are never sent — what someone types into
   * a search box is theirs. Fired once per selection, before the navigation that produces the next `$pageview`.
   * Opening the menu is not an event: on its own it answers no decision. Neither Qualified Evaluation nor Adoption
   * Intent (analytics.md §3/§4); a component chosen here still qualifies through the `component_viewed` it leads to.
   */
  search_result_selected: { target: SearchResultType; source: "header"; location: "command_menu" };
  /*
   * The visitor physically interacted with the page: the first trusted pointer press, key press, touch or wheel
   * turn after a page view. At most once per page view, and never on render, a timer or a programmatic scroll, so a
   * page that was only loaded never sends it. `source` is the page's surface when it has one; the input itself
   * (which key, where) is never sent. It is evidence of a person, not a funnel step: in neither Qualified Evaluation
   * nor Adoption Intent (analytics.md §3/§4), and it changes neither. Reporting uses it to tell evaluations that
   * involved any interaction apart from render-only page loads (analytics.md §11 "Traffic cohorts").
   */
  page_engaged: Shape<never, "source">;
  /*
   * Someone looked at the evidence behind a verification claim: opened a component page's "Verification details"
   * (`location: "verification_details"`, with `component`) or a use-case workflow's "Evidence for each part"
   * (`location: "workflow_evidence"`, with `page`), or followed the link that explains how a level is earned
   * (`location: "evidence_link"`). At most once per disclosure or link per page view; closing, re-opening and a
   * disclosure that is merely on screen send nothing. Which parts or platforms were read is not sent. In neither
   * Qualified Evaluation nor Adoption Intent (analytics.md §3/§4): the homepage `view_verification` CTA is the QE
   * signal, and counting this one too would widen QE, which is the owner's call.
   */
  verification_inspected: Shape<"source" | "location", "component" | "page">;
}

export type AnalyticsEventName = keyof AnalyticsEvents;

/** `track(name)` alone is fine when every property is optional; otherwise the props argument is required. */
type TrackArgs<E extends AnalyticsEventName> = Record<never, never> extends AnalyticsEvents[E]
  ? [props?: AnalyticsEvents[E]]
  : [props: AnalyticsEvents[E]];

/* ------------------------------------------------------------------ what may leave the browser */

const ALLOWED_KEYS: ReadonlySet<string> = new Set([
  "source",
  "location",
  "page",
  "component",
  "block",
  "platform",
  "package",
  "target",
  "version",
]);

/** Keep only allowlisted keys with identifier-shaped string values. Everything else is dropped, never sent. */
export function sanitizeProps(props: object | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!props) return out;
  for (const [key, value] of Object.entries(props)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    if (typeof value === "string" && SAFE_VALUE.test(value)) out[key] = value;
    else if (process.env.NODE_ENV !== "production") console.warn(`[analytics] dropped property "${key}": not an identifier-shaped string`);
  }
  return out;
}


/* ------------------------------------------------------------------ the config gate */

export interface AnalyticsConfig {
  key: string;
  /** an https origin with no path: "https://us.i.posthog.com" */
  host: string;
}

export interface AnalyticsEnv {
  key?: string;
  host?: string;
  nodeEnv?: string;
  /** `window.location.hostname` — absent on the server, which therefore never starts analytics */
  hostname?: string;
  /** local verification of the pipeline only: skip the production-hostname check */
  anyHost?: boolean;
}

/**
 * Whether analytics runs, and with what. Returns null (analytics off) unless ALL of these hold:
 *  - a project key and an https host are configured (a missing or malformed value disables it, never throws);
 *  - this is a production build (`next dev` and the test runner never send);
 *  - we are running in a browser on the real site's hostname — so Vercel preview deployments, which are
 *    production builds that may inherit the same env vars, don't pollute production data. This is a runtime
 *    check on the hostname, not an environment guess.
 */
export function resolveAnalyticsConfig(env: AnalyticsEnv): AnalyticsConfig | null {
  const key = env.key?.trim();
  if (!key || !/^phc_[A-Za-z0-9]+$/.test(key)) return null;

  let host: URL;
  try {
    host = new URL(env.host?.trim() ?? "");
  } catch {
    return null;
  }
  if (host.protocol !== "https:") return null;

  if (env.nodeEnv !== "production") return null;
  if (!env.hostname) return null;
  if (!env.anyHost && env.hostname !== new URL(siteLinks.url).hostname) return null;

  return { key, host: host.origin };
}

/**
 * Reads the public env vars. Next inlines `process.env.NEXT_PUBLIC_*` only when written out literally, so
 * these accesses must stay spelled out — do not turn them into a lookup by name.
 */
export function readAnalyticsEnv(hostname: string | undefined): AnalyticsEnv {
  return {
    key: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    nodeEnv: process.env.NODE_ENV,
    hostname,
    anyHost: process.env.NEXT_PUBLIC_ANALYTICS_ANY_HOST === "true",
  };
}

/* ------------------------------------------------------------------ the dispatcher */

/** What a vendor adapter must provide. `analytics-posthog.ts` is the only implementation. */
export interface AnalyticsClient {
  capture(event: string, props: Record<string, string>): void;
  pageview(path: string): void;
}

type Call = (client: AnalyticsClient) => void;

const MAX_QUEUE = 50;
let client: AnalyticsClient | null = null;
let state: "pending" | "ready" | "off" = "pending";
let queue: Call[] = [];
let starting: Promise<void> | null = null;

function dispatch(call: Call) {
  // Never on the server: this module is shared across requests there, so nothing may accumulate in it.
  if (typeof window === "undefined") return;
  if (state === "off") return;
  if (state === "ready" && client) return call(client);
  if (queue.length < MAX_QUEUE) queue.push(call);
}

/** Attach a vendor client and flush anything queued while it loaded. "Off" is terminal for the page load. */
export function attachAnalytics(next: AnalyticsClient) {
  if (state === "off") return;
  client = next;
  state = "ready";
  const pending = queue;
  queue = [];
  for (const call of pending) call(next);
}

/** Analytics is off for this page load: drop the queue and ignore every later call. */
export function disableAnalytics() {
  client = null;
  state = "off";
  queue = [];
}

type AdapterLoader = () => Promise<{ createPostHogClient(config: AnalyticsConfig): AnalyticsClient | Promise<AnalyticsClient> }>;

/**
 * Start analytics once per page load. Safe to call repeatedly and from React StrictMode's double effect: the
 * second call returns the first call's promise. The vendor SDK is imported only when analytics is enabled, so a
 * disabled build (dev, CI, previews, no env) never downloads it.
 */
export function startAnalytics(
  loadAdapter: AdapterLoader = () => import("./analytics-posthog"),
  env: AnalyticsEnv | null = typeof window === "undefined" ? null : readAnalyticsEnv(window.location.hostname),
): Promise<void> {
  if (starting) return starting;
  const config = env && resolveAnalyticsConfig(env);
  if (!config) {
    disableAnalytics();
    return (starting = Promise.resolve());
  }
  // Attribution is derived HERE, synchronously, while location still is the landing page (a fast client-side
  // navigation must not beat the lazy SDK import to it), and only now that the gate says analytics is on.
  try {
    initAttribution();
  } catch {
    /* attribution is best-effort and must never stop product analytics */
  }
  starting = loadAdapter()
    .then((adapter) => adapter.createPostHogClient(config))
    .then(attachAnalytics)
    // A blocked script (ad blocker) or network error must never surface to the visitor.
    .catch(disableAnalytics);
  return starting;
}

/** Test-only: forget all module state. */
export function resetAnalyticsForTests() {
  resetAttributionForTests();
  client = null;
  state = "pending";
  queue = [];
  starting = null;
}

export const analytics = {
  /** Record a funnel event. Properties are checked at compile time and allowlisted again at runtime. */
  track<E extends AnalyticsEventName>(event: E, ...args: TrackArgs<E>): void {
    const props = sanitizeProps(args[0]);
    dispatch((c) => c.capture(event, props));
  },

  /** Record a page view for a site path. Called by `AnalyticsProvider` on every route change — not by pages. */
  pageview(path: string): void {
    const clean = cleanPath(path);
    if (clean) dispatch((c) => c.pageview(clean));
  },
};
