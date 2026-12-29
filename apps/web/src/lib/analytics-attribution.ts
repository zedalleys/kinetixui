/**
 * Privacy-safe acquisition attribution: WHERE a visit came from, in a small closed vocabulary.
 *
 * It is directional evidence, not causal truth: a simple, inspectable model with no multi-touch and no
 * probabilistic logic. Two views of the same normalised record:
 *  - SESSION ENTRY — how this browsing session (a tab's sessionStorage) began. Derived on the first page of the
 *    session and kept through later navigation; only a new arrival carrying a different `kx_` campaign tag replaces it.
 *  - FIRST TOUCH — how this anonymous browser was first acquired. localStorage, write-once.
 *
 * NOTHING RAW EVER LEAVES THIS MODULE. The query string is read here and nowhere else in analytics; each value
 * is normalised the moment it is read (closed taxonomy, strict patterns) and the raw text is discarded. The
 * referrer is classified to a category, never kept. Click ids (gclid, fbclid, …) are never read at all. What is
 * exposed is a flat object of `kx_*` properties, and `sanitizeAttributionProps` re-validates every one on its way
 * out (defence in depth: storage is user-editable and so untrusted).
 *
 * PRECEDENCE (documented in ANALYTICS.md):
 *  source   1. a utm_source that maps to a known source
 *           2. a recognised external referrer
 *           3. "other" if something was tagged or referred but is unrecognised (never the raw value)
 *           4. "direct"
 *  medium   1. a utm_medium that maps to a known medium
 *           2. inferred from the source (google → organic, linkedin → social, …)
 *  campaign only a utm_campaign matching `kx_[a-z0-9][a-z0-9_-]{0,62}`; otherwise omitted, never inferred
 *  content  only a strict slug, and only alongside a valid campaign
 *
 * DIAGNOSTIC TRAFFIC is marked here too, because it is the same kind of fact: what this tab's visit IS, decided
 * once from the landing URL. `?kx_traffic=diagnostic` marks the tab (sessionStorage) and every event it sends
 * then carries `kx_traffic_type: "diagnostic"`; `?kx_traffic=clear` removes the mark. Reporting drops any
 * session holding a marked event (marketing/analytics.md §11 "Diagnostic traffic"); PostHog keeps the raw events.
 *
 * INTERNAL TRAFFIC is the same idea at SESSION scope: `?kx_traffic=internal` marks THIS SESSION
 * (`sessionStorage`, key `kx_analytics_internal_v2`), so the owner's and contributors' own visits carry
 * `kx_traffic_type: "internal"`. Marking is always explicit — nothing is marked without the parameter. The mark
 * survives client-side navigation and a reload in the same tab; a new independent browser session starts unmarked
 * and must opt in again, and `?kx_traffic=clear` removes it. It exists because a person-based "internal users"
 * cohort can never have members on this site: with `person_profiles: "identified_only"` and no login, no visitor
 * ever becomes a person. A diagnostic tab in an internal session is reported as diagnostic, the narrower fact.
 * Reporting drops diagnostic sessions; internal ones stay in the canonical QER as their own cohort
 * (analytics.md §11 "Traffic cohorts").
 *
 * No cookies, no server, no dependency: only URLSearchParams and Web Storage. Storage that is blocked or full
 * degrades to "attribution missing" and never throws.
 */
import { SAFE_VALUE, cleanPath } from "./analytics-safe";
import { siteLinks } from "./site-links";

/* ------------------------------------------------------------------ taxonomy */

export const ATTRIBUTION_SOURCES = [
  "direct",
  "google",
  "bing",
  "duckduckgo",
  "github",
  "linkedin",
  "x",
  "reddit",
  "devto",
  "hashnode",
  "producthunt",
  "youtube",
  "newsletter",
  "other",
] as const;
export type AttributionSource = (typeof ATTRIBUTION_SOURCES)[number];

export const ATTRIBUTION_MEDIUMS = ["organic", "social", "community", "referral", "email", "launch", "video", "direct", "other"] as const;
export type AttributionMedium = (typeof ATTRIBUTION_MEDIUMS)[number];

/** A referrer is a website, so a newsletter is not one. */
export const ATTRIBUTION_REFERRERS = ATTRIBUTION_SOURCES.filter((s) => s !== "newsletter");
export type AttributionReferrer = Exclude<AttributionSource, "newsletter">;

/** Campaigns are ours: `kx_` + a slug. Anything else is omitted rather than "cleaned" into something misleading. */
const CAMPAIGN = /^kx_[a-z0-9][a-z0-9_-]{0,62}$/;
const CONTENT = /^[a-z0-9][a-z0-9_-]{0,63}$/;

// Maps, not objects: `utm_source=constructor` must not find Object.prototype members.
const SOURCE_ALIASES = new Map<string, AttributionSource>([
  ["google", "google"],
  ["google.com", "google"],
  ["google_search", "google"],
  ["google-search", "google"],
  ["googlesearch", "google"],
  ["bing", "bing"],
  ["bing.com", "bing"],
  ["duckduckgo", "duckduckgo"],
  ["duckduckgo.com", "duckduckgo"],
  ["ddg", "duckduckgo"],
  ["github", "github"],
  ["github.com", "github"],
  ["linkedin", "linkedin"],
  ["linkedin.com", "linkedin"],
  ["lnkd.in", "linkedin"],
  ["x", "x"],
  ["x.com", "x"],
  ["twitter", "x"],
  ["twitter.com", "x"],
  ["t.co", "x"],
  ["reddit", "reddit"],
  ["reddit.com", "reddit"],
  ["devto", "devto"],
  ["dev.to", "devto"],
  ["dev_to", "devto"],
  ["dev-to", "devto"],
  ["hashnode", "hashnode"],
  ["hashnode.com", "hashnode"],
  ["hashnode.dev", "hashnode"],
  ["producthunt", "producthunt"],
  ["product_hunt", "producthunt"],
  ["product-hunt", "producthunt"],
  ["producthunt.com", "producthunt"],
  ["youtube", "youtube"],
  ["youtube.com", "youtube"],
  ["youtu.be", "youtube"],
  ["newsletter", "newsletter"],
]);

const MEDIUM_ALIASES = new Map<string, AttributionMedium>([
  ["organic", "organic"],
  ["social", "social"],
  ["social-media", "social"],
  ["social_media", "social"],
  ["community", "community"],
  ["referral", "referral"],
  ["email", "email"],
  ["e-mail", "email"],
  ["launch", "launch"],
  ["video", "video"],
  ["direct", "direct"],
]);

const DEFAULT_MEDIUM: Record<AttributionSource, AttributionMedium> = {
  direct: "direct",
  google: "organic",
  bing: "organic",
  duckduckgo: "organic",
  github: "referral",
  linkedin: "social",
  x: "social",
  reddit: "community",
  devto: "community",
  hashnode: "community",
  producthunt: "launch",
  youtube: "video",
  newsletter: "email",
  other: "other",
};

/** Hostname suffixes per referrer category (`host === d` or `host` ends with `.d`). Google has country domains. */
const REFERRER_DOMAINS: ReadonlyArray<readonly [AttributionReferrer, readonly string[]]> = [
  ["bing", ["bing.com"]],
  ["duckduckgo", ["duckduckgo.com"]],
  ["github", ["github.com"]],
  ["linkedin", ["linkedin.com", "lnkd.in"]],
  ["x", ["x.com", "twitter.com", "t.co"]],
  ["reddit", ["reddit.com", "redd.it"]],
  ["devto", ["dev.to"]],
  ["hashnode", ["hashnode.com", "hashnode.dev"]],
  ["producthunt", ["producthunt.com"]],
  ["youtube", ["youtube.com", "youtu.be"]],
];
const GOOGLE_HOST = /^(?:[a-z0-9-]+\.)*google\.[a-z]{2,3}(?:\.[a-z]{2})?$/;

/* ------------------------------------------------------------------ normalisers (pure) */

const MAX_RAW = 100;
const clean = (raw: string | null | undefined) => (raw ? raw.trim().toLowerCase().replace(/^www\./, "") : "");

/** A tagged source → a taxonomy member, or "other". Absent/empty → undefined. The raw value is never returned. */
export function normalizeSource(raw: string | null | undefined): AttributionSource | undefined {
  const v = clean(raw);
  if (!v || v.length > MAX_RAW) return v ? "other" : undefined;
  return SOURCE_ALIASES.get(v) ?? "other";
}

/** A tagged medium → a KNOWN medium, or undefined (an unknown medium is not forwarded as "other"; inference decides). */
export function normalizeMedium(raw: string | null | undefined): AttributionMedium | undefined {
  const v = clean(raw);
  return v && v.length <= MAX_RAW ? MEDIUM_ALIASES.get(v) : undefined;
}

/** Exactly `kx_[a-z0-9][a-z0-9_-]{0,62}` (case-sensitive), else undefined. Never sanitised into another value. */
export function normalizeCampaign(raw: string | null | undefined): string | undefined {
  return raw && CAMPAIGN.test(raw) ? raw : undefined;
}

/** A strict slug, and only when there is a valid campaign for it to belong to. */
export function normalizeContent(raw: string | null | undefined, campaign: string | undefined): string | undefined {
  return campaign && raw && CONTENT.test(raw) ? raw : undefined;
}

export interface ReferrerClass {
  category: AttributionReferrer;
  /** a website other than ours referred the visit */
  external: boolean;
}

/**
 * document.referrer → a category. Only the hostname is ever examined, and only to choose a category: no path, query,
 * hash, credentials or port survive, and an unknown hostname becomes "other" without being kept. No referrer, a
 * non-web referrer or one of our own pages is "direct" (an internal referrer never overwrites acquisition).
 */
export function classifyReferrer(referrer: string | null | undefined, ownHostname: string): ReferrerClass {
  const direct: ReferrerClass = { category: "direct", external: false };
  if (!referrer) return direct;
  let host: string;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return direct;
    host = url.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return direct;
  }
  if (!host) return direct;
  const own = ownHostname.toLowerCase().replace(/^www\./, "");
  if (host === own || host.endsWith(`.${own}`)) return direct;
  if (GOOGLE_HOST.test(host)) return { category: "google", external: true };
  for (const [category, domains] of REFERRER_DOMAINS) {
    if (domains.some((d) => host === d || host.endsWith(`.${d}`))) return { category, external: true };
  }
  return { category: "other", external: true };
}

/* ------------------------------------------------------------------ the record */

export interface Attribution {
  source: AttributionSource;
  medium: AttributionMedium;
  campaign?: string;
  content?: string;
  referrer: AttributionReferrer;
  /** a clean pathname, no query or hash */
  landing?: string;
}

export interface AttributionInput {
  /** `location.search` — read here and only here */
  search: string;
  referrer: string;
  pathname: string;
  ownHostname: string;
}

/** The four tagged values a URL can carry, each already normalised. */
type AcquisitionParams = ReturnType<typeof readAcquisitionParams>;

/** Only the four allowed keys are read; each is normalised at once and the raw values go out of scope. */
function readAcquisitionParams(search: string) {
  const params = new URLSearchParams(search);
  const source = normalizeSource(params.get("utm_source"));
  const medium = normalizeMedium(params.get("utm_medium"));
  const campaign = normalizeCampaign(params.get("utm_campaign"));
  const content = normalizeContent(params.get("utm_content"), campaign);
  return { source, medium, campaign, content };
}

/** The exact precedence in the header comment. Pure: the same input always gives the same record. */
export function deriveAttribution(input: AttributionInput): Attribution {
  const tagged = readAcquisitionParams(input.search);
  const ref = classifyReferrer(input.referrer, input.ownHostname);

  let source: AttributionSource;
  if (tagged.source && tagged.source !== "other") source = tagged.source;
  else if (ref.category !== "direct" && ref.category !== "other") source = ref.category;
  else if (tagged.source === "other" || ref.category === "other") source = "other";
  else source = "direct";

  // an unrecognised external site still tells us it was a referral
  const inferred = source === "other" && ref.external ? "referral" : DEFAULT_MEDIUM[source];
  const landing = cleanPath(input.pathname) ?? undefined;

  const result: Attribution = { source, medium: tagged.medium ?? inferred, referrer: ref.category };
  if (tagged.campaign) result.campaign = tagged.campaign;
  if (tagged.content) result.content = tagged.content;
  if (landing) result.landing = landing;
  return result;
}

/* ------------------------------------------------------------------ flat, validated properties */

type Field = "source" | "medium" | "campaign" | "content" | "referrer" | "landing_page";

const isMember = (list: readonly string[], v: unknown): v is string => typeof v === "string" && list.includes(v);

const FIELD_VALID: Record<Field, (v: unknown) => boolean> = {
  source: (v) => isMember(ATTRIBUTION_SOURCES, v),
  medium: (v) => isMember(ATTRIBUTION_MEDIUMS, v),
  campaign: (v) => typeof v === "string" && CAMPAIGN.test(v),
  content: (v) => typeof v === "string" && CONTENT.test(v),
  referrer: (v) => isMember(ATTRIBUTION_REFERRERS, v),
  landing_page: (v) => typeof v === "string" && cleanPath(v) === v && SAFE_VALUE.test(v),
};

const KX_KEY = /^kx_(first_)?(source|medium|campaign|content|referrer|landing_page)$/;

/** Values `kx_traffic_type` may take. Genuine audience traffic carries no `kx_traffic_type` at all. */
export const DIAGNOSTIC_TRAFFIC_TYPE = "diagnostic";
export const INTERNAL_TRAFFIC_TYPE = "internal";
const TRAFFIC_TYPES: ReadonlySet<unknown> = new Set([DIAGNOSTIC_TRAFFIC_TYPE, INTERNAL_TRAFFIC_TYPE]);
const TRAFFIC_TYPE_KEY = "kx_traffic_type";

/** A record → `kx_source`, … or `kx_first_source`, …; only the fields that are present. */
export function toProps(a: Attribution, prefix: "kx_" | "kx_first_"): Record<string, string> {
  const out: Record<string, string> = { [`${prefix}source`]: a.source, [`${prefix}medium`]: a.medium, [`${prefix}referrer`]: a.referrer };
  if (a.campaign) out[`${prefix}campaign`] = a.campaign;
  if (a.content) out[`${prefix}content`] = a.content;
  if (a.landing) out[`${prefix}landing_page`] = a.landing;
  return out;
}

/**
 * Remove every `kx_*` property that is not a valid attribution value, and every unknown `kx_*` key. Runs in the
 * PostHog `before_send`, so nothing can carry attribution out that this module would not have produced. Content is
 * dropped unless a valid campaign travels with it.
 */
export function sanitizeAttributionProps(bag: Record<string, unknown>): void {
  for (const key of Object.keys(bag)) {
    if (key === TRAFFIC_TYPE_KEY) {
      if (!TRAFFIC_TYPES.has(bag[key])) delete bag[key];
      continue;
    }
    const m = KX_KEY.exec(key);
    if (key.startsWith("kx_") && !m) {
      delete bag[key];
      continue;
    }
    if (!m) continue;
    const field = m[2] as Field;
    if (!FIELD_VALID[field](bag[key])) delete bag[key];
    else if (field === "content" && !FIELD_VALID.campaign(bag[`kx_${m[1] ?? ""}campaign`])) delete bag[key];
  }
}

/* ------------------------------------------------------------------ storage (untrusted, may be blocked) */

const SESSION_KEY = "kx_analytics_session_v1";
const FIRST_TOUCH_KEY = "kx_analytics_first_touch_v1";
const TRAFFIC_KEY = "kx_analytics_traffic_v1";
const INTERNAL_KEY = "kx_analytics_internal_v2";
/*
 * `internal` used to be DEVICE-scoped, in `localStorage` under `kx_analytics_internal_v1`, so a new browser session
 * inherited the classification. IA-5.21 §4.1 settles it as SESSION-scoped instead, so the mark now lives in
 * `sessionStorage` under a new key. The old key is actively deleted the first time this module runs in a browser
 * that still carries it: leaving it would be a persistent marker nothing reads any more, and the marker is meant to
 * be reversible and to hold no durable identifier.
 */
const LEGACY_INTERNAL_DEVICE_KEY = "kx_analytics_internal_v1";

type Where = "session" | "local";

function store(where: Where): Storage | null {
  try {
    return where === "session" ? window.sessionStorage : window.localStorage; // the getter itself can throw
  } catch {
    return null;
  }
}

/** Re-validates everything read back: storage is editable by the visitor, so it is never trusted as-is. */
function parseStored(value: unknown): Attribution | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!FIELD_VALID.source(v.source) || !FIELD_VALID.medium(v.medium) || !FIELD_VALID.referrer(v.referrer)) return null;
  const out: Attribution = { source: v.source as AttributionSource, medium: v.medium as AttributionMedium, referrer: v.referrer as AttributionReferrer };
  if (FIELD_VALID.campaign(v.campaign)) {
    out.campaign = v.campaign as string;
    if (FIELD_VALID.content(v.content)) out.content = v.content as string;
  }
  if (FIELD_VALID.landing_page(v.landing)) out.landing = v.landing as string;
  return out;
}

function read(where: Where, key: string): Attribution | null {
  try {
    const raw = store(where)?.getItem(key);
    return raw ? parseStored(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function write(where: Where, key: string, a: Attribution): boolean {
  try {
    const s = store(where);
    if (!s) return false;
    s.setItem(key, JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

/** The mark for this page load when `sessionStorage` is blocked; a full reload forgets it. */
let memoryMark = false;

/**
 * `?kx_traffic=diagnostic` marks this tab, `?kx_traffic=clear` unmarks it, anything else leaves the stored mark
 * as it is. Returns whether the tab is marked. Blocked storage keeps the mark in memory for this page load, so it
 * survives client-side navigation.
 */
function diagnosticMark(search: string): boolean {
  const requested = new URLSearchParams(search).get("kx_traffic");
  if (requested === DIAGNOSTIC_TRAFFIC_TYPE) memoryMark = true;
  else if (requested === "clear") memoryMark = false;
  try {
    const s = store("session");
    if (requested === DIAGNOSTIC_TRAFFIC_TYPE) s?.setItem(TRAFFIC_KEY, DIAGNOSTIC_TRAFFIC_TYPE);
    else if (requested === "clear") s?.removeItem(TRAFFIC_KEY);
    if (s) return s.getItem(TRAFFIC_KEY) === DIAGNOSTIC_TRAFFIC_TYPE;
  } catch {
    // fall through: storage is unavailable, so the in-memory mark is all there is
  }
  return memoryMark;
}

/** The session mark for this page load when `sessionStorage` is blocked; a full reload forgets it. */
let memoryInternal = false;

/**
 * Delete the device-scoped key the marker used before IA-5.21 §4.1. Nothing reads it any more, so a browser that
 * still carries it would be holding a durable marker for no purpose. Best effort: storage may be blocked or throw.
 */
function dropLegacyInternalDeviceMark(): void {
  try {
    store("local")?.removeItem(LEGACY_INTERNAL_DEVICE_KEY);
  } catch {
    // nothing to do: the stale key is unreachable, and it is not read on any path
  }
}

/**
 * `?kx_traffic=internal` marks THIS SESSION, `?kx_traffic=clear` unmarks it (and the tab's diagnostic mark, in
 * `diagnosticMark`), anything else leaves it as it is. Returns whether the session is marked.
 *
 * Session-scoped, per IA-5.21 §4.1: the mark lives in `sessionStorage`, so it survives client-side navigation and
 * a reload within the tab, and a new independent browser session does NOT inherit it (§4.2.5). It is an exclusion
 * HINT, never proof of identity — anyone can append the parameter, and nothing here authenticates or identifies
 * anyone. Marking is explicit and opt-in, and `?kx_traffic=clear` reverses it.
 */
function internalMark(search: string): boolean {
  const requested = new URLSearchParams(search).get("kx_traffic");
  if (requested === INTERNAL_TRAFFIC_TYPE) memoryInternal = true;
  else if (requested === "clear") memoryInternal = false;
  dropLegacyInternalDeviceMark();
  try {
    const s = store("session");
    if (requested === INTERNAL_TRAFFIC_TYPE) s?.setItem(INTERNAL_KEY, INTERNAL_TRAFFIC_TYPE);
    else if (requested === "clear") s?.removeItem(INTERNAL_KEY);
    if (s) return s.getItem(INTERNAL_KEY) === INTERNAL_TRAFFIC_TYPE;
  } catch {
    // fall through: storage is unavailable, so the in-memory mark is all there is
  }
  return memoryInternal;
}

/** This page load's traffic type: diagnostic (tab) wins over internal (session); genuine traffic has none. */
function trafficType(search: string): typeof DIAGNOSTIC_TRAFFIC_TYPE | typeof INTERNAL_TRAFFIC_TYPE | null {
  // both marks are applied first, so `?kx_traffic=clear` clears both in one visit
  const diagnostic = diagnosticMark(search);
  const internal = internalMark(search);
  return diagnostic ? DIAGNOSTIC_TRAFFIC_TYPE : internal ? INTERNAL_TRAFFIC_TYPE : null;
}

/**
 * Whether this SESSION is marked as internal, applying `?kx_traffic=` from the current URL first. For
 * analytics-vercel.ts, which drops such traffic for the same reason it drops a diagnostic tab.
 */
export function isInternalSession(search: string = typeof window === "undefined" ? "" : window.location.search): boolean {
  return internalMark(search);
}

/**
 * Whether this tab is marked as diagnostic, applying `?kx_traffic=` from the current URL first. For a second
 * analytics tool (analytics-vercel.ts) that cannot carry a property and therefore drops marked traffic instead. It
 * goes through the same writer as PostHog, so the mark holds even when PostHog is off (no config) and never ran
 * `initAttribution`.
 */
export function isDiagnosticTab(search: string = typeof window === "undefined" ? "" : window.location.search): boolean {
  return diagnosticMark(search);
}

/* ------------------------------------------------------------------ lifecycle */

/** Mirrors PostHog's own `respect_dnt`: with Do Not Track on, nothing is persisted either. */
export function doNotTrack(): boolean {
  try {
    const w = window as unknown as { doNotTrack?: unknown };
    const n = navigator as unknown as { doNotTrack?: unknown; msDoNotTrack?: unknown };
    const v = n.doNotTrack ?? w.doNotTrack ?? n.msDoNotTrack;
    return v === "1" || v === "yes" || v === true;
  } catch {
    return false;
  }
}

function browserInput(): AttributionInput | null {
  if (typeof window === "undefined") return null;
  return {
    search: window.location.search,
    referrer: document.referrer,
    pathname: window.location.pathname,
    ownHostname: new URL(siteLinks.url).hostname,
  };
}

let context: Readonly<Record<string, string>> = Object.freeze({});

/**
 * A page that carries one of OUR campaign tags (a valid `kx_` campaign) whose tagged values differ from the tab's
 * stored record is a new tagged arrival, and it starts a new session entry. Untagged pages, referrers and a reload
 * of the same tagged URL never do, so internal navigation keeps the campaign.
 *
 * Only values the QUERY STRING carries are compared, never a derived one. A derived source depends on the
 * referrer: the same tagged URL reached from LinkedIn and then reloaded (an internal referrer, so `direct`)
 * derives two different sources, and comparing those would treat a reload as a new arrival and lose the channel.
 * `campaign` and `content` come from the query only; a tagged `medium` is always used as given; a tagged source
 * decides the record only when it is a recognised alias, which is why `other` does not count here.
 */
function isNewTaggedArrival(here: Attribution, stored: Attribution, tagged: AcquisitionParams): boolean {
  if (!here.campaign) return false;
  if (here.campaign !== stored.campaign || here.content !== stored.content) return true;
  if (tagged.source && tagged.source !== "other" && tagged.source !== stored.source) return true;
  return Boolean(tagged.medium) && tagged.medium !== stored.medium;
}

/**
 * Establish this page load's attribution. Called ONCE, by `startAnalytics`, only after the config gate has said
 * analytics is on — so dev, tests, previews, missing config and Do Not Track never persist anything.
 *
 *  - session: reuse the session's stored record; otherwise derive from THIS page (the first of the session) and store it.
 *    Later navigation, untagged pages and referrers never replace it; a new tagged arrival (`isNewTaggedArrival`) does.
 *  - first touch: reuse the stored record; otherwise write this session's record. Write-once. If it cannot be
 *    persisted it is omitted rather than claimed, because it would then just be "this session" again.
 *  - blocked storage: the session record is kept in memory for the life of the page, first touch is omitted.
 */
export function initAttribution(input: AttributionInput | null = browserInput(), dnt: boolean = doNotTrack()): void {
  context = Object.freeze({});
  if (!input || dnt) return;

  let session = read("session", SESSION_KEY);
  const here = deriveAttribution(input);
  if (!session || isNewTaggedArrival(here, session, readAcquisitionParams(input.search))) {
    session = here;
    write("session", SESSION_KEY, session);
  }

  let first = read("local", FIRST_TOUCH_KEY);
  if (!first) {
    first = write("local", FIRST_TOUCH_KEY, session) ? session : null;
  }

  context = Object.freeze({
    ...toProps(session, "kx_"),
    ...(first ? toProps(first, "kx_first_") : {}),
  });
  const type = trafficType(input.search);
  if (type) context = Object.freeze({ ...context, [TRAFFIC_TYPE_KEY]: type });
}

/** The attribution properties for every outgoing event. Empty until (and unless) `initAttribution` ran. */
export function getAttributionContext(): Readonly<Record<string, string>> {
  return context;
}

/** Test-only. */
export function resetAttributionForTests() {
  context = Object.freeze({});
  memoryMark = false;
  memoryInternal = false;
}
