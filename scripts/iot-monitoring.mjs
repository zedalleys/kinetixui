/**
 * iot-monitoring.mjs — the M3 monitoring and feedback components, read in a real browser.
 *
 *   pnpm build-storybook && node scripts/iot-monitoring.mjs [--only=battery-stale,connection-unknown,...]
 *
 * The unit tests prove what the six components render for given data. This proves what a person gets:
 * every `IoT/Monitoring` scenario (a `[data-scenario]` block on a fixed clock) is opened in each of
 *
 *   light       1280px, light theme
 *   dark        1280px, the `dark` theme class
 *   keyboard    actions (Retry, the feedback script, activity buttons) by Tab/Enter only; passive
 *               components must offer no tab stop at all
 *   reduced     prefers-reduced-motion: nothing may loop (the retrying glyph must stop)
 *   forced      forced-colors: active — every state glyph and state word is still drawn
 *   rtl         dir="rtl" — markers sit at the inline start, numbers with units stay one LTR run
 *   large       390px wide at 200% text (CDP Page.setFontSizes) — no horizontal overflow, nothing clipped
 *
 * and checked for: the accessible tree (Playwright's ARIA snapshot — the one sentence a screen reader
 * gets, and that the short visual forms are NOT also read), the visible words and glyph shapes that
 * carry each state, the truth rules (unknown is not 0 or offline, stale is marked, requested and
 * acknowledged are not confirmed, a missing origin is "Source unknown"), and axe-core. This is an
 * automated accessibility-tree check, not a manual screen-reader test, and it does not claim to be one.
 * Chromium only.
 *
 * Env: PLAYWRIGHT_CHROMIUM_PATH points at an existing Chromium (local runs); CI uses `playwright install chromium`.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const staticDir = join(root, "apps/docs/storybook-static");
if (!existsSync(join(staticDir, "index.json"))) {
  console.error("apps/docs/storybook-static not found — run `pnpm build-storybook` first.");
  process.exit(2);
}
const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(staticDir, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(staticDir) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const failures = [];
let checks = 0;
const expectThat = (tag, ok, msg) => {
  checks++;
  if (!ok) failures.push(`${tag}: ${msg}`);
};

const CONDITIONS = [
  { name: "light", width: 1280 },
  { name: "dark", width: 1280, theme: "dark", scheme: "dark" },
  { name: "keyboard", width: 1280, keyboard: true },
  { name: "reduced", width: 1280, reducedMotion: "reduce" },
  { name: "forced", width: 1280, forcedColors: "active" },
  { name: "rtl", width: 1280, rtl: true },
  { name: "large", width: 390, scale: 2 },
];

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });

async function open(story, cond) {
  const context = await browser.newContext({
    viewport: { width: cond.width, height: 900 },
    colorScheme: cond.scheme ?? "light",
    reducedMotion: cond.reducedMotion ?? "no-preference",
    forcedColors: cond.forcedColors ?? "none",
  });
  const page = await context.newPage();
  if (cond.scale) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Page.enable");
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 16 * cond.scale, fixed: 13 * cond.scale } });
  }
  await page.goto(`${base}/iframe.html?id=iot-monitoring--${story}&viewMode=story&globals=theme:${cond.theme ?? "light"}`, { waitUntil: "load" });
  await page.waitForFunction(() => document.body.classList.contains("sb-show-main") || document.body.classList.contains("sb-show-errordisplay"), null, { timeout: 20000 });
  if (await page.evaluate(() => document.body.classList.contains("sb-show-errordisplay"))) throw new Error(`${story} threw while rendering`);
  // `sb-show-main` can be set a frame before the story's first commit; wait for the content itself.
  await page.locator("[data-scenario]").first().waitFor({ timeout: 20000 });
  if (cond.rtl) await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
  if (cond.scale) {
    const rootPx = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    if (Math.abs(rootPx - 16 * cond.scale) > 0.5) throw new Error(`root font-size ${rootPx}px, expected ${16 * cond.scale}px`);
  }
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** Press a button the way this condition's user would: by Tab focus and Enter, or by click. */
async function press(page, cond, locator) {
  if (cond.keyboard) {
    await locator.focus();
    const focused = await locator.evaluate((el) => document.activeElement === el);
    if (!focused) throw new Error("could not focus the button by keyboard");
    await page.keyboard.press("Enter");
  } else {
    await locator.click();
  }
  await page.waitForTimeout(60);
}

async function axe(page, tag, cond) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: axeSource });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
  const violations = await page.evaluate(async (forced) => {
    for (let i = 0; i < 20; i++) {
      try {
        const r = await window.axe.run(document.querySelector("#storybook-root"), {
          rules: { region: { enabled: false }, "landmark-one-main": { enabled: false }, "page-has-heading-one": { enabled: false }, "color-contrast": { enabled: !forced } },
        });
        return r.violations.map((v) => `${v.id} (${v.nodes.length}: ${v.nodes[0]?.target?.join(" ")})`);
      } catch (e) {
        if (!String(e).includes("already running")) throw e;
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    return ["axe never ran"];
  }, cond.forcedColors === "active");
  expectThat(tag, violations.length === 0, `axe: ${violations.join(", ")}`);
}

/** Condition checks for one scenario block. `expect` is the case's own `READOUT` declaration. */
async function blockChecks(page, block, tag, cond, expect) {
  if (cond.scale) {
    const clipped = await block.evaluate((el) =>
      [el, ...el.querySelectorAll("*")]
        // Visually hidden text (the one-pixel, clipped `sr-only` box) is not drawn, so it cannot be clipped.
        .filter((n) => n.clientWidth > 1 && getComputedStyle(n).clip === "auto" && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== "visible")
        .map((n) => n.textContent.slice(0, 40)),
    );
    expectThat(tag, clipped.length === 0, `clipped at 200% text: ${clipped.join(" | ")}`);
    const box = await block.boundingBox();
    expectThat(tag, !!box && box.x >= 0 && box.x + box.width <= cond.width + 1, `block leaves the 390px viewport (${JSON.stringify(box)})`);
  }
  if (cond.forcedColors === "active") {
    // Every state glyph is still drawn: a box, and a stroke or fill that is not transparent.
    const { drawn, lost } = await block.evaluate((el) => {
      const all = [...el.querySelectorAll("svg[data-glyph]")];
      return {
        drawn: all.length,
        lost: all
          .filter((svg) => {
            const r = svg.getBoundingClientRect();
            const color = getComputedStyle(svg).color;
            return r.width === 0 || r.height === 0 || color === "rgba(0, 0, 0, 0)" || color === "transparent";
          })
          .map((svg) => svg.getAttribute("data-glyph")),
      };
    });
    expectThat(tag, lost.length === 0, `forced colours lost glyphs: ${lost.join(", ")}`);
    // Without this, the sweep above passes over a block that drew no glyph at all — the Phase 9
    // fail-open. Asserted only where the case declares a glyph, so a status-only block that correctly
    // carries its state in a word is not reddened for it.
    expectThat(tag, !expect.glyph || drawn > 0, "declares a state glyph but drew none, so the forced-colours sweep measured nothing");
  }
  if (cond.rtl) {
    // A number and its unit are one left-to-right run inside an RTL page — asserted on what the browser
    // PAINTED, not on `getComputedStyle(...).direction`. The style says what was asked for; the x-centre
    // of each character, taken from a Range, says what a person sees. The two came apart in review: a run
    // can carry `direction: ltr` and still paint its unit first if its isolation is reversed.
    const runs = await block.evaluate((el) =>
      [...el.querySelectorAll("bdi")].map((b) => {
        const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        const centres = [];
        let node;
        while ((node = walker.nextNode())) {
          for (let i = 0; i < node.nodeValue.length; i++) {
            if (/\s/.test(node.nodeValue[i])) continue;
            const range = document.createRange();
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const r = range.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            centres.push({ ch: node.nodeValue[i], x: r.left + r.width / 2 });
          }
        }
        return {
          text: b.textContent,
          direction: getComputedStyle(b).direction,
          glyphs: centres.length,
          // The painted string: the same characters, read off the screen left to right.
          painted: [...centres].sort((a, c) => a.x - c.x).map((g) => g.ch).join(""),
          source: centres.map((g) => g.ch).join(""),
        };
      }),
    );
    // A single character has no internal order, so it can neither pass nor fail an ordering claim. A `—`
    // placeholder is exactly that, and the four status-only cases that isolate one used to collect an
    // order pass from `[].every(…)` being vacuously true. Measured runs are the ones with something to
    // order; placeholders are counted and deliberately credited with nothing.
    const measured = runs.filter((r) => r.glyphs > 1);
    for (const run of measured) {
      expectThat(
        tag,
        run.painted === run.source,
        `a value run paints out of order under RTL: ${JSON.stringify(run.text)} paints as ${JSON.stringify(run.painted)}`,
      );
      expectThat(tag, run.direction === "ltr", `a value run is not LTR under RTL (${run.direction})`);
    }
    // Without this, the sweep above passes over a block with no isolated run at all — the other half of
    // the Phase 9 fail-open. An unisolated reading really does reorder: measured in Chromium, 124 value
    // runs across 32 IoT stories drew their unit before their digits ("18 °C" as "°C 18"). It counts
    // MEASURED runs, so a case that declares a number and isolates only a dash no longer satisfies it.
    expectThat(
      tag,
      !expect.numeric || measured.length > 0,
      `declares a numeric readout but drew no measurable isolated value run, so the RTL sweep measured nothing (${runs.length} run(s), ${runs.length - measured.length} of them single-character placeholders)`,
    );
  }
}

async function pageChecks(page, tag, cond) {
  if (cond.scale) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expectThat(tag, overflow <= 1, `horizontal overflow ${overflow}px at 200% text`);
  }
  if (cond.reducedMotion === "reduce") {
    const loops = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations === Infinity && a.playState === "running")
        .map((a) => a.effect?.target?.getAttribute?.("data-glyph") ?? "?"),
    );
    expectThat(tag, loops.length === 0, `looping animation under reduced motion: ${loops.join(", ")}`);
  }
}

/** The text of the ARIA snapshot: what the accessibility tree exposes, roles stripped. */
const aria = async (locator) => (await locator.ariaSnapshot()).replace(/\s+/g, " ");
const visible = (locator) => locator.evaluate((el) => el.innerText.replace(/\s+/g, " ").trim());
const glyphs = (locator) => locator.evaluate((el) => [...el.querySelectorAll("svg[data-glyph]")].map((g) => g.getAttribute("data-glyph")));

/* ------------------------------------------------------------------ what each case declares */

/**
 * Which cases carry a NUMERIC READOUT, and which are STATUS-ONLY.
 *
 * Two assertions below pass over an empty collection — the forced-colours glyph sweep and the RTL
 * value-run sweep — which M5.5 Phase 9 recorded as a real, open fail-open. It could not be closed with
 * a blanket count guard: status-only blocks legitimately draw no value run, and guarding them on #595
 * reddened 16 of them. The missing piece was the component's own call on which cases show a measured
 * number, which is a product decision rather than something the gate may infer. "Has a digit in it" is
 * not that decision: `connection-offline` ("last seen 7 minutes ago") and `feedback-timed-out` ("last
 * reported 20%") both contain digits inside a sentence, and neither is a readout.
 *
 * **Owner decision (M5.6 Phase G).** A *measurable* value — temperature, humidity, battery percentage,
 * signal, voltage, current, power, energy — is shown as a numeric readout. A *categorical* state —
 * connected, pairing, syncing, firmware, availability, alert severity — is shown as a status indicator,
 * and never as a number standing in for a state. A case with nothing measured (`unknown`,
 * `unavailable`, `unsupported`) is status-only by the same rule: the number does not exist, and
 * inventing a 0 for it is the defect this whole story set exists to prevent.
 *
 * `numeric` therefore means "a measured number is on screen here", and the gate requires an isolated
 * value run for it. The converse is deliberately NOT asserted: a status-only case may still isolate its
 * `—` placeholder (`battery-unknown`, `telemetry-unknown` and `energy-unknown` each draw one), and
 * forbidding that would put a false alarm where a silent pass was.
 *
 * `glyph` means "at least one state glyph must be drawn", which closes the forced-colours sweep.
 * Measured from the built Storybook; the two `false` entries are the cases that legitimately draw
 * none — a normal battery raises no alarm, and `telemetry-range` is rendered `quietWhenNormal`.
 * `battery-unknown` used to be a third: it drew no glyph while every other unknown reading in the
 * family drew `dash`, which was an omission in `DeviceBattery` rather than a property of the case.
 * The component now draws the dash and this entry is `true`, so the exception is gone rather than
 * carried.
 */
const READOUT = {
  // Battery percentage: a measurable value.
  "battery-normal": { numeric: true, glyph: false },
  "battery-low": { numeric: true, glyph: true },
  "battery-critical": { numeric: true, glyph: true },
  "battery-charging": { numeric: true, glyph: true },
  "battery-stale": { numeric: true, glyph: true },
  // Nothing measured: status-only. Never a 0.
  "battery-unknown": { numeric: false, glyph: true },
  "battery-unsupported": { numeric: false, glyph: true },
  // Connectivity: categorical, every one of them.
  "connection-online": { numeric: false, glyph: true },
  "connection-offline": { numeric: false, glyph: true },
  "connection-unreachable": { numeric: false, glyph: true },
  "connection-stale": { numeric: false, glyph: true },
  "connection-connecting": { numeric: false, glyph: true },
  "connection-unknown": { numeric: false, glyph: true },
  // Telemetry: a measurement wherever there is one.
  "telemetry-live": { numeric: true, glyph: true },
  "telemetry-formatted": { numeric: true, glyph: true },
  "telemetry-delta": { numeric: true, glyph: true },
  "telemetry-stale": { numeric: true, glyph: true },
  "telemetry-range": { numeric: true, glyph: false },
  "telemetry-unknown": { numeric: false, glyph: true },
  "telemetry-unavailable": { numeric: false, glyph: true },
  // Command lifecycle: categorical. A value inside a sentence is not a readout.
  "feedback-requested": { numeric: false, glyph: true },
  "feedback-acknowledged": { numeric: false, glyph: true },
  "feedback-retrying": { numeric: false, glyph: true },
  "feedback-confirmed": { numeric: false, glyph: true },
  "feedback-failed": { numeric: false, glyph: true },
  "feedback-timed-out": { numeric: false, glyph: true },
  "feedback-unreachable": { numeric: false, glyph: true },
  "feedback-cancelled": { numeric: false, glyph: true },
  "feedback-script": { numeric: false, glyph: true },
  // An event log: categorical per row.
  activity: { numeric: false, glyph: true },
  "activity-oldest": { numeric: false, glyph: true },
  // Energy: power and energy are measurable values.
  "energy-simple": { numeric: true, glyph: true },
  "energy-stale": { numeric: true, glyph: true },
  "energy-partial": { numeric: true, glyph: true },
  "energy-custom": { numeric: true, glyph: true },
  "energy-unknown": { numeric: false, glyph: true },
  // Loading. A pending case has nothing measured, so by the rule above it is status-only — and its
  // value slot holds a placeholder rather than an isolated run, which is the same statement from the
  // other side. Each pending case is paired with the settled one it is measured against, and those do
  // carry a readout.
  "loading-telemetry": { numeric: false, glyph: true },
  "loading-telemetry-settled": { numeric: true, glyph: true },
  "loading-telemetry-refreshing": { numeric: true, glyph: true },
  "loading-telemetry-announced": { numeric: false, glyph: true },
  "loading-zero": { numeric: true, glyph: true },
  "loading-battery": { numeric: false, glyph: true },
  // A battery at 72% raises no alarm, so it draws no glyph — as `battery-normal` does not.
  "loading-battery-settled": { numeric: true, glyph: false },
  // `SensorReading` and `SignalStrength` draw no state glyphs at all; their words and their bar counts
  // carry the state.
  "loading-sensor": { numeric: false, glyph: false },
  "loading-sensor-settled": { numeric: true, glyph: false },
  "loading-signal": { numeric: false, glyph: false },
  "loading-signal-settled": { numeric: false, glyph: false },
};

/** The declaration for a scenario. A scenario with none fails, rather than skipping both checks. */
function readoutFor(id) {
  if (!Object.prototype.hasOwnProperty.call(READOUT, id)) {
    throw new Error(`no READOUT declaration for "${id}" — say whether it carries a numeric readout`);
  }
  return READOUT[id];
}

/* ------------------------------------------------------------------ expectations */

const BATTERY = {
  "battery-normal": { sentence: "Battery 72 percent", shows: ["72%"], level: "high" },
  "battery-low": { sentence: "Battery 21 percent, low", shows: ["21%", "Low"], glyph: "triangle", level: "low" },
  "battery-critical": { sentence: "Battery 6 percent, critical, not charging", shows: ["6%", "Critical", "Not charging"], glyph: "octagon", level: "critical" },
  "battery-charging": { sentence: "Battery 42 percent, charging", shows: ["42%", "Charging"], glyph: "bolt", level: "medium" },
  "battery-unknown": { sentence: "Battery level unknown, charging state unknown", shows: ["—", "Unknown", "Charging unknown"], level: "unknown", noZero: true },
  "battery-stale": { sentence: "Battery 18 percent, low, stale reading, reported 9 hours ago", shows: ["18%", "Stale", "9h ago"], glyph: "clock", level: "low", notOffline: true },
  "battery-unsupported": { sentence: "Battery not supported by this device", shows: ["No battery"], glyph: "slash", level: "unsupported" },
};

const CONNECTION = {
  online: { sentence: "Online, Wi-Fi via Barn gateway", glyph: "record" },
  offline: { sentence: "Offline, last seen 7 minutes ago", glyph: "circle" },
  unreachable: { sentence: "Unreachable, last seen 7 minutes ago", glyph: "circle-x" },
  stale: { sentence: "Data is out of date, last seen 3 hours ago", glyph: "clock" },
  connecting: { sentence: "Connecting, last seen 7 minutes ago", glyph: "circle-half" },
  unknown: { sentence: "Connection unknown", glyph: "dash" },
};

const TELEMETRY = {
  "telemetry-live": { sentence: "Line pressure 2.4 bar, normal, measured 1 minute ago", shows: ["2.4 bar", "Normal"], state: "known" },
  "telemetry-formatted": { sentence: "Spindle speed 12,480 RPM, normal, measured 1 minute ago", shows: ["12,480 RPM"], state: "known" },
  "telemetry-delta": {
    sentence: "Heart rate 72 beats per minute, normal, up 4 beats per minute from previous reading, measured 1 minute ago",
    shows: ["72 bpm", "+4 bpm vs previous reading"],
    state: "known",
    delta: true,
  },
  "telemetry-stale": { sentence: "Soil moisture 31 %, stale reading, last known value, measured 3 hours ago", shows: ["31 %", "Last known value", "Stale"], state: "known", stale: true, noDelta: true },
  "telemetry-unknown": { sentence: "Weight unknown, no reading", shows: ["—", "Unknown"], state: "unknown", noDigits: true },
  "telemetry-unavailable": { sentence: "Air quality unavailable, no reading", shows: ["—", "Unavailable"], state: "unavailable", noDigits: true },
  "telemetry-range": { sentence: "Glucose 5.8 millimoles per litre, reference 4.0 to 7.0, measured 2 minutes ago", shows: ["5.8 mmol/L", "Reference 4.0–7.0 mmol/L"], state: "known" },
};

const FEEDBACK = {
  "feedback-requested": { headline: "Infusion rate: Requested, not yet confirmed", glyph: "circle-dot", tone: "pending" },
  "feedback-acknowledged": { headline: "Infusion rate: Acknowledged, not yet confirmed", glyph: "circle-half", tone: "pending" },
  "feedback-retrying": { headline: "Infusion rate: Retrying, not yet confirmed", glyph: "retry", tone: "pending" },
  "feedback-confirmed": { headline: "Infusion rate: Confirmed", glyph: "check", tone: "success" },
  "feedback-failed": { headline: "Infusion rate: Failed", glyph: "circle-x", tone: "attention", retry: true },
  "feedback-timed-out": { headline: "Infusion rate: Timed out, may still apply", glyph: "clock", tone: "attention", retry: true, sentence: /last reported 20%\. It may still apply\./ },
  "feedback-unreachable": { headline: "Infusion rate: Device unreachable", glyph: "dash", tone: "attention", retry: true },
  "feedback-cancelled": { headline: "Infusion rate: Cancelled", glyph: "slash", tone: "neutral", noRollback: true },
};

const ENERGY = {
  "energy-simple": async (block, tag) => {
    const text = await visible(block);
    expectThat(tag, text.includes("This week") && text.includes("85 kWh") && text.includes("3.2 kW"), `simple: "${text}"`);
    expectThat(tag, !/Today/.test(text), "simple: assumed 'Today'");
  },
  "energy-stale": async (block, tag) => {
    expectThat(tag, (await block.locator('[data-energy-slot="power"] [data-last-known]').count()) === 1, "stale: not marked last known");
    expectThat(tag, (await aria(block)).includes("stale reading, last known value"), "stale: not stale in the accessibility tree");
  },
  "energy-partial": async (block, tag) => {
    const power = block.locator('[data-energy-slot="power"]');
    const powerText = await visible(power);
    expectThat(tag, powerText.includes("Unknown") && !/\d/.test(powerText), `partial: unknown power drawn as "${powerText}"`);
    expectThat(tag, (await visible(block.locator('[data-energy-slot="cost"]'))).includes("Not supported by this device"), "partial: unsupported cost not said");
    expectThat(tag, (await visible(block.locator('[data-energy-slot="energy"]'))).includes("14.2 kWh"), "partial: known energy lost");
  },
  "energy-unknown": async (block, tag) => {
    const slot = block.locator('[data-energy-slot="energy"]');
    expectThat(tag, (await slot.locator("[data-value-state=unknown]").count()) === 1, "unknown: not unknown");
    expectThat(tag, !/\d/.test(await visible(slot)), "unknown: a number was drawn");
  },
  "energy-custom": async (block, tag) => {
    const text = await visible(block);
    expectThat(tag, text.includes("€31.20") && text.includes("+32.5 MJ vs Shift A") && text.includes("Power factor"), `custom: "${text}"`);
    expectThat(tag, !text.includes("kWh"), "custom: assumed kWh");
  },
};

/* ------------------------------------------------------------------ stories */

/**
 * The loading scenarios, and what each one must show.
 *
 * `pairedWith` is the point of the story. A placeholder's job is to hold the slot its value will take,
 * and a bar pinned in pixels looks right at 100% text and wrong at 200% — so each pending case names
 * the settled case it is measured against, and the gate requires the two value slots to be the same
 * height **in every condition**, including the 390px/200%-text one.
 *
 * `forbids` is the conflation guard: a pending reading must not draw "Unknown" (which says the device
 * answered with nothing) or "—" (this package's mark for the same thing). Those send a person to
 * inspect hardware that is fine, which is the whole reason this state exists.
 */
const LOADING = {
  "loading-telemetry": {
    busy: true,
    loading: "pending",
    placeholder: true,
    slot: "[data-reading-value]",
    pairedWith: "loading-telemetry-settled",
    sentence: "Line pressure loading, no reading yet",
    shows: ["Loading"],
    forbids: ["Unknown", "—", "Unavailable"],
    glyph: "circle-dot",
  },
  "loading-telemetry-settled": { busy: false, placeholder: false, slot: "[data-reading-value]", sentence: "Line pressure 2.4 bar, normal", shows: ["2.4 bar"], forbids: ["Loading"] },
  "loading-telemetry-refreshing": {
    busy: true,
    loading: "refreshing",
    placeholder: false,
    sentence: "Soil moisture 31 %, normal",
    shows: ["31 %"],
    // A refresh keeps the number it already has. Blanking it to describe a request destroys a fact.
    forbids: ["Loading", "Unknown", "—"],
  },
  "loading-telemetry-announced": { busy: true, loading: "pending", placeholder: true, sentence: "Vat temperature loading, no reading yet", shows: ["Loading"], live: "polite" },
  // The case the vocabulary exists for: 0 is a measurement and survives an open request.
  "loading-zero": { busy: true, loading: "refreshing", placeholder: false, sentence: "Flow 0 L/min, normal", shows: ["0 L/min"], forbids: ["Loading", "Unknown", "—"] },
  "loading-battery": {
    busy: true,
    loading: "pending",
    placeholder: true,
    slot: "[data-battery-value]",
    pairedWith: "loading-battery-settled",
    sentence: "Battery loading, no reading yet",
    shows: ["Loading"],
    forbids: ["Unknown", "—"],
    glyph: "circle-dot",
    // No fill while pending: a bar drawn to any width is a level, and there is no level.
    noFill: true,
  },
  "loading-battery-settled": { busy: false, placeholder: false, slot: "[data-battery-value]", sentence: "Battery 72 percent", shows: ["72%"], forbids: ["Loading"] },
  "loading-sensor": { busy: true, loading: "pending", placeholder: true, slot: "[data-reading-value]", pairedWith: "loading-sensor-settled", shows: ["Loading", "Temperature"], forbids: ["Unknown", "—"] },
  "loading-sensor-settled": { busy: false, placeholder: false, slot: "[data-reading-value]", shows: ["23.4 °C"], forbids: ["Loading"] },
  "loading-signal": { busy: true, loading: "pending", placeholder: true, slot: "[data-signal-value]", pairedWith: "loading-signal-settled", sentence: "Signal loading, no reading yet", forbids: ["—"], noFill: true },
  "loading-signal-settled": { busy: false, placeholder: false, slot: "[data-signal-value]", sentence: "Signal 84%, excellent", forbids: ["Loading"] },
};

/**
 * The placeholder's width as a multiple of the font size it stands in, per scenario, from the first
 * condition that measured it.
 *
 * This is the assertion that the slot **scales with the type**, and it exists because the obvious test
 * does not. Comparing the pending slot's height to the settled slot's height was tried first and
 * measured: a placeholder pinned at `14px` passed it at 200% text, because a line box is established by
 * its parent's own font strut and a bar only moves it by being *taller* than that. The height
 * comparison is kept below — it caught the same injection on the battery and signal slots, whose text
 * is small enough for 14px to exceed — but it is not evidence about scaling, so this is measured too.
 *
 * `width / fontSize` is scale-invariant for a bar sized in `ch`: double the text and both double. For a
 * bar sized in pixels it halves, so the `large` condition (390px at 200% text) catches it against the
 * reference taken at 100%.
 */
const PLACEHOLDER_SCALE = new Map();

const STORIES = {
  loading: {
    scenarios: Object.keys(LOADING),
    passive: true,
    // Exactly one: `loading-telemetry-announced`. Every other tile here must stay silent, which the
    // per-scenario check below asserts from the other direction.
    liveRegions: 1,
    check: async (page, block, id, tag, cond) => {
      const want = LOADING[id];
      // `aria-busy` is the non-interrupting signal that content is in flux, and it is the one thing
      // every waiting state here must carry.
      const busy = await block.locator("[aria-busy]").count();
      expectThat(tag, want.busy === busy > 0, `aria-busy ${busy > 0}, expected ${want.busy}`);
      if (want.loading) {
        const got = await block.locator("[data-loading]").first().getAttribute("data-loading");
        expectThat(tag, got === want.loading, `data-loading "${got}", expected "${want.loading}"`);
      }

      const bars = block.locator("[data-reading-placeholder]");
      const count = await bars.count();
      expectThat(tag, want.placeholder === count > 0, `${count} placeholders, expected ${want.placeholder ? "one" : "none"}`);
      if (want.placeholder) {
        // Drawn, not merely present. A zero-size or transparent bar is an empty slot, which reads as a
        // reading that is simply missing — and under forced colours a background-only bar is exactly
        // that, which is why the border is asserted there.
        const box = await bars.first().evaluate((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          // `borderTopWidth` is 0 when `border-style` is `none`, whatever the width says, so this is the
          // drawn border rather than the declared one.
          const border = cs.borderTopStyle === "none" ? 0 : parseFloat(cs.borderTopWidth) || 0;
          // The background's ALPHA, not its string. `rgba(255, 255, 255, 0)` is as invisible as
          // `rgba(0, 0, 0, 0)` and a string comparison against the latter misses it — which is exactly
          // how a bar with `forced-colors:bg-transparent` and no border passed this check.
          const bg = cs.backgroundColor;
          const parts = /^rgba?\(/.test(bg) ? bg.replace(/^rgba?\(|\)$/g, "").split(",").map((n) => parseFloat(n)) : [];
          const alpha = bg === "transparent" ? 0 : parts.length >= 4 ? parts[3] : 1;
          return { w: r.width, h: r.height, border, bg, alpha, visibility: cs.visibility, opacity: cs.opacity };
        });
        expectThat(tag, box.w > 1 && box.h > 1, `placeholder is ${box.w}×${box.h}, so the slot is empty`);
        expectThat(tag, box.visibility !== "hidden" && Number(box.opacity) > 0, `placeholder is not visible (${box.visibility}, opacity ${box.opacity})`);
        const painted = box.border > 0 || box.alpha > 0;
        expectThat(tag, painted, `placeholder has neither a border nor a visible background, so nothing is drawn (${box.bg})`);
        if (cond.forcedColors === "active") {
          // The border, specifically, and not `painted` above. Forced-colors mode *substitutes* the
          // background rather than removing it, so `getComputedStyle` reports an opaque Canvas colour
          // and `painted` can never be false here — a bar with no border passed this check while being
          // the same colour as the page behind it. Measured: dropping `forced-colors:border` left the
          // gate green until this line existed.
          expectThat(
            tag,
            box.border > 0,
            `no border under forced colours, where the bar's background resolves to Canvas — the page's own colour — so there is nothing to see (background ${box.bg})`,
          );
          const pageBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          expectThat(tag, box.border > 0 || box.bg !== pageBg, `the bar is the page's own colour under forced colours (${box.bg})`);
        }
        const ratio = await bars.first().evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.width / parseFloat(getComputedStyle(el.parentElement ?? el).fontSize);
        });
        const reference = PLACEHOLDER_SCALE.get(id);
        if (reference === undefined) PLACEHOLDER_SCALE.set(id, ratio);
        else
          expectThat(
            tag,
            Math.abs(ratio - reference) <= 0.05 * Math.max(ratio, reference),
            `the placeholder does not scale with the text: ${ratio.toFixed(2)}× the font size here against ${reference.toFixed(2)}× at the reference size, so the slot is pinned rather than typographic`,
          );
        if (cond.reducedMotion === "reduce") {
          // The reduced-motion claim in full: the pulse is gone (asserted globally by `pageChecks`) and
          // what remains is the correct final state rather than a frame that never arrives.
          expectThat(tag, box.w > 1 && box.h > 1 && painted, "placeholder is not drawn under reduced motion");
        }
      }

      // The pending slot does not grow the line: its height matches the settled slot's, in this
      // condition's text size and width. Note what this does and does not prove — a line box comes from
      // its parent's font strut, so this catches a placeholder that is too *tall* for its line and says
      // nothing about one that fails to scale. `PLACEHOLDER_SCALE` above is the scaling assertion.
      if (want.pairedWith) {
        const settled = LOADING[want.pairedWith];
        const heightOf = (scenario, selector) =>
          page.locator(`[data-scenario="${scenario}"] ${selector}`).first().evaluate((el) => el.getBoundingClientRect().height);
        const pending = await heightOf(id, want.slot);
        const landed = await heightOf(want.pairedWith, settled.slot);
        expectThat(tag, pending > 0 && landed > 0, `a paired slot has no height (${pending} / ${landed})`);
        expectThat(
          tag,
          Math.abs(pending - landed) <= 1,
          `the slot moves when the value lands: ${pending.toFixed(1)}px pending vs ${landed.toFixed(1)}px loaded`,
        );
      }

      const text = await visible(block);
      for (const word of want.shows ?? []) expectThat(tag, text.includes(word), `"${word}" not drawn ("${text}")`);
      for (const word of want.forbids ?? []) expectThat(tag, !text.includes(word), `"${word}" is drawn, which says something the state does not ("${text}")`);
      if (want.sentence) {
        const tree = await aria(block);
        expectThat(tag, tree.includes(want.sentence), `accessible text "${tree}", expected "${want.sentence}"`);
      }
      if (want.glyph) expectThat(tag, (await glyphs(block)).includes(want.glyph), `no ${want.glyph} glyph (${(await glyphs(block)).join(",")})`);
      if (want.noFill) {
        expectThat(tag, (await block.locator("[data-battery-fill]").count()) === 0, "a level is drawn for a reading that has not arrived");
        const lit = await block.evaluate((el) => [...el.querySelectorAll("span")].filter((b) => b.className.includes("bg-secondary-foreground")).length);
        expectThat(tag, lit === 0, `${lit} signal bars are filled for a reading that has not arrived`);
      }
      if (want.live) {
        const region = block.locator("[data-reading-sentence]");
        expectThat(tag, (await region.getAttribute("aria-live")) === want.live, `aria-live "${await region.getAttribute("aria-live")}", expected "${want.live}"`);
      } else if (want.placeholder) {
        // Opt-in: a dashboard whose every tile announces is a dashboard nobody can use.
        const region = block.locator("[data-reading-sentence]");
        if ((await region.count()) > 0) expectThat(tag, (await region.getAttribute("aria-live")) === null, "a tile announces without being asked to");
      }
    },
  },
  battery: {
    scenarios: Object.keys(BATTERY),
    passive: true,
    check: async (page, block, id, tag) => {
      const want = BATTERY[id];
      const root = block.locator("[data-battery-level]");
      expectThat(tag, (await root.getAttribute("data-battery-level")) === want.level, `level ${await root.getAttribute("data-battery-level")}, expected ${want.level}`);
      const tree = await aria(root);
      expectThat(tag, tree.includes(want.sentence), `accessible text "${tree}", expected "${want.sentence}"`);
      expectThat(tag, !/\d+%/.test(tree), `the percentage is read twice: "${tree}"`);
      const text = await visible(root);
      for (const word of want.shows) expectThat(tag, text.includes(word), `"${word}" not drawn ("${text}")`);
      if (want.glyph) expectThat(tag, (await glyphs(root)).includes(want.glyph), `no ${want.glyph} glyph`);
      if (want.noZero) expectThat(tag, !/\b0\s?%/.test(text), "unknown drawn as 0%");
      if (want.notOffline) expectThat(tag, !/offline/i.test(text + tree), "stale battery says offline");
    },
  },
  connection: {
    scenarios: Object.keys(CONNECTION).map((s) => `connection-${s}`),
    passive: true,
    check: async (page, block, id, tag, cond) => {
      const state = id.slice("connection-".length);
      const want = CONNECTION[state];
      const root = block.locator("[data-connectivity]");
      expectThat(tag, (await root.getAttribute("data-connectivity")) === state, `state ${await root.getAttribute("data-connectivity")}`);
      const tree = await aria(root);
      expectThat(tag, tree.includes(want.sentence), `accessible text "${tree}", expected "${want.sentence}"`);
      expectThat(tag, !/\dm ago|\dh ago/.test(tree), `the short last-seen form is read: "${tree}"`);
      expectThat(tag, (await glyphs(root))[0] === want.glyph, `marker ${(await glyphs(root))[0]}, expected ${want.glyph}`);
      const text = await visible(root);
      if (state !== "offline") expectThat(tag, !/offline/i.test(text + tree), `${state} says offline`);
      if (state !== "online") expectThat(tag, !/online/i.test(text + tree), `${state} says online`);
      if (cond.rtl) {
        // The marker leads the word at the inline start: to its right under RTL.
        const order = await root.evaluate((el) => {
          const marker = el.querySelector("svg[data-glyph]").getBoundingClientRect();
          const word = el.querySelector("svg[data-glyph]").nextElementSibling.getBoundingClientRect();
          return marker.left > word.left;
        });
        expectThat(tag, order, "RTL: marker is not at the inline start");
      }
    },
  },
  telemetry: {
    scenarios: Object.keys(TELEMETRY),
    passive: true,
    check: async (page, block, id, tag) => {
      const want = TELEMETRY[id];
      const root = block.locator("[data-value-state]");
      expectThat(tag, (await root.getAttribute("data-value-state")) === want.state, `value state ${await root.getAttribute("data-value-state")}`);
      const tree = await aria(root);
      expectThat(tag, tree.includes(want.sentence), `accessible text "${tree}", expected "${want.sentence}"`);
      const text = await visible(root);
      for (const word of want.shows) expectThat(tag, text.includes(word), `"${word}" not drawn ("${text}")`);
      if (want.stale) expectThat(tag, (await root.getAttribute("data-reading-state")) === "stale" && (await glyphs(root)).includes("clock"), "stale: not marked with the clock");
      if (want.noDelta) expectThat(tag, (await root.locator("[data-delta]").count()) === 0, "a delta was drawn for a stale value");
      if (want.delta) expectThat(tag, (await root.locator("[data-delta=up]").count()) === 1, "no delta drawn");
      if (want.noDigits) expectThat(tag, !/\d/.test(text) && !/\d/.test(tree), `a number was drawn for no value: "${text}"`);
    },
  },
  feedback: {
    scenarios: Object.keys(FEEDBACK),
    check: async (page, block, id, tag, cond) => {
      const want = FEEDBACK[id];
      const root = block.locator("[data-feedback-stage]");
      const headline = await visible(root.locator("[data-feedback-headline]"));
      expectThat(tag, headline === want.headline, `headline "${headline}"`);
      expectThat(tag, (await glyphs(root.locator("[data-feedback-headline]")))[0] === want.glyph, `glyph ${(await glyphs(root.locator("[data-feedback-headline]")))[0]}`);
      expectThat(tag, (await root.getAttribute("data-feedback-tone")) === want.tone, `tone ${await root.getAttribute("data-feedback-tone")}`);
      expectThat(tag, (await root.locator('[role="status"]').count()) === 0, "announces without being asked");
      const sentence = await visible(root.locator("[data-feedback-sentence]"));
      if (want.sentence) expectThat(tag, want.sentence.test(sentence), `sentence "${sentence}"`);
      if (want.noRollback) expectThat(tag, !/roll|revert|restor/i.test(sentence), `cancel claims a rollback: "${sentence}"`);
      if (want.tone !== "success") expectThat(tag, !/^Confirmed/.test(sentence), `reads as confirmed: "${sentence}"`);
      const retry = root.getByRole("button", { name: "Retry" });
      expectThat(tag, (await retry.count()) === (want.retry ? 1 : 0), `Retry offered: ${await retry.count()}`);
      if (want.retry && id === "feedback-timed-out") {
        const before = Number(await page.locator("[data-retries]").getAttribute("data-retries"));
        await press(page, cond, retry);
        const after = Number(await page.locator("[data-retries]").getAttribute("data-retries"));
        expectThat(tag, after === before + 1, `Retry did not reach the product (${before} → ${after})`);
      }
    },
  },
  "feedback-script": {
    scenarios: ["feedback-script"],
    check: async (page, block, id, tag, cond) => {
      const status = block.locator('[role="status"]');
      const say = async () => (await status.textContent()).trim();
      expectThat(tag, (await status.count()) === 1, "no single status region");
      expectThat(tag, (await say()) === "", `idle announced "${await say()}"`);
      const step = async (name, stage, headline) => {
        await press(page, cond, block.getByRole("button", { name, exact: true }));
        expectThat(tag, (await block.locator("[data-script-stage]").getAttribute("data-script-stage")) === stage, `after ${name}: stage ${await block.locator("[data-script-stage]").getAttribute("data-script-stage")}`);
        const words = await say();
        expectThat(tag, words.startsWith(`Zone 3 valve: ${headline}.`), `after ${name}: announced "${words}"`);
        return words;
      };
      await press(page, cond, block.getByRole("button", { name: "Request open", exact: true }));
      const requested = await step("Send", "requested", "Requested, not yet confirmed");
      expectThat(tag, !/^Zone 3 valve: Confirmed/.test(requested), "requested announced as confirmed");
      await step("Acknowledge", "acknowledged", "Acknowledged, not yet confirmed");
      await step("Time out", "timed-out", "Timed out, may still apply");
      await press(page, cond, block.getByRole("button", { name: "Retry", exact: true }));
      expectThat(tag, (await block.locator("[data-script-stage]").getAttribute("data-script-stage")) === "retrying", "Retry did not retry");
      const done = await step("Confirm", "confirmed", "Confirmed");
      expectThat(tag, done.includes("the device reports open"), `confirmed: "${done}"`);
    },
  },
  activity: {
    scenarios: ["activity"],
    check: async (page, block, id, tag, cond) => {
      const list = block.getByRole("list", { name: "Zone valve activity" });
      const items = list.getByRole("listitem");
      expectThat(tag, (await items.count()) === 5, `items: ${await items.count()}`);
      const rows = await items.evaluateAll((lis) => lis.map((li) => [li.getAttribute("data-event-id"), li.getAttribute("data-origin"), li.querySelector("[data-origin-label]").innerText.trim()]));
      expectThat(
        tag,
        JSON.stringify(rows) ===
          JSON.stringify([
            ["e5", "user", "User"],
            ["e4", "unknown", "Source unknown"],
            ["e3", "automation", "Automation"],
            ["e2", "user", "User"],
            ["e1", "device", "Device"],
          ]),
        `order/origins: ${JSON.stringify(rows)}`,
      );
      const failed = items.nth(0).locator("[data-status-label=failed]");
      expectThat(tag, (await failed.innerText()).trim() === "Failed" && (await glyphs(failed)).includes("circle-x"), "failed event not drawn with word and shape");
      // Only the real buttons take focus; rows do not.
      const stops = await block.evaluate((el) => [...el.querySelectorAll("a[href],button,input,select,textarea,[tabindex]")].filter((n) => n.tabIndex >= 0).map((n) => n.textContent.trim()));
      expectThat(tag, JSON.stringify(stops) === JSON.stringify(["View command cmd-18", "View command cmd-17"]), `tab stops: ${JSON.stringify(stops)}`);
      await press(page, cond, block.getByRole("button", { name: "View command cmd-18" }));
      expectThat(tag, (await block.locator("[data-viewed]").getAttribute("data-viewed")) === "cmd-18", "the action did not reach the product");
    },
  },
  "activity-oldest-first": {
    scenarios: ["activity-oldest"],
    passive: true,
    check: async (page, block, id, tag) => {
      const ids = await block.locator("li").evaluateAll((lis) => lis.map((li) => li.getAttribute("data-event-id")));
      expectThat(tag, JSON.stringify(ids) === JSON.stringify(["e1", "e2", "e3", "e4", "e5"]), `oldest-first order: ${ids.join(",")}`);
    },
  },
  energy: {
    scenarios: Object.keys(ENERGY),
    passive: true,
    check: async (page, block, id, tag) => ENERGY[id](block, tag),
  },
};

const results = [];
for (const [story, def] of Object.entries(STORIES)) {
  const scenarios = def.scenarios.filter((s) => !ONLY || ONLY.includes(s));
  if (scenarios.length === 0) continue;
  for (const cond of CONDITIONS) {
    const { context, page } = await open(story, cond);
    try {
      if (def.passive && cond.keyboard) {
        const stops = await page.evaluate(() => [...document.querySelectorAll("#storybook-root a[href],#storybook-root button,#storybook-root [tabindex]")].filter((n) => n.tabIndex >= 0).length);
        expectThat(`${story} [keyboard]`, stops === 0, `passive story has ${stops} tab stops`);
        // Declared, not blanket. A monitoring surface is not a live region by default, and that is the
        // rule worth keeping — so a story that legitimately has one says how many, and an undeclared
        // region still fails. Only the `loading` story declares any (one `announce` tile), which is a
        // narrower allowance than dropping the check would be.
        const live = await page.locator('#storybook-root [role="status"], #storybook-root [aria-live], #storybook-root [role="alert"]').count();
        const allowed = def.liveRegions ?? 0;
        expectThat(`${story} [keyboard]`, live === allowed, `passive story has ${live} live regions, expected ${allowed}`);
      }
      for (const id of scenarios) {
        const tag = `${id} [${cond.name}]`;
        const before = failures.length;
        try {
          const block = page.locator(`[data-scenario="${id}"]`);
          if ((await block.count()) !== 1) throw new Error(`scenario block not found`);
          const expect = readoutFor(id);
          await def.check(page, block, id, tag, cond);
          await blockChecks(page, block, tag, cond, expect);
        } catch (error) {
          failures.push(`${tag}: ${error.message.split("\n")[0]}`);
        }
        results.push(`${failures.length === before ? "ok  " : "FAIL"} ${tag}`);
      }
      await pageChecks(page, `${story} [${cond.name}]`, cond);
      await axe(page, `${story} [${cond.name}]`, cond);
    } catch (error) {
      failures.push(`${story} [${cond.name}]: ${error.message.split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
}

await browser.close();
server.close();
console.log(results.join("\n"));
if (failures.length) {
  console.error(`\n${failures.map((f) => `  x ${f}`).join("\n")}\n\ncheck:iot-monitoring failed (${failures.length} failures, ${checks} checks).`);
  process.exit(1);
}
console.log(`\ncheck:iot-monitoring ok — ${results.length} scenario runs, ${checks} checks.`);
