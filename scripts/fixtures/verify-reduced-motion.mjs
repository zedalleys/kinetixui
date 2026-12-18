/**
 * Reduced motion on the development-only fixture routes.
 *
 * Two things have to be true, and neither is implied by the CSS being present:
 *
 *  1. A reduced-motion reader reaches the SAME final state. So each route is loaded twice, once with
 *     `prefers-reduced-motion: reduce` and once without, both left to settle, and the geometry of
 *     every element is compared — position, size, opacity, transform and visibility. An element left
 *     at `opacity: 0` or mid-transform under reduce shows up here as a difference, which a check that
 *     only reads durations cannot see. Screenshots are deliberately NOT compared: this site paints a
 *     cursor glow, so two identical states produce different pixels.
 *  2. Nothing is still animating. Under reduce, `document.getAnimations()` must hold no animation
 *     whose active duration is above a frame; a decorative animation that merely runs faster is still
 *     motion.
 *
 * Usage: verify-reduced-motion.mjs OUTDIR ROUTE...   (BASE, default http://127.0.0.1:3100)
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const [outDir, ...routes] = process.argv.slice(2);
if (!outDir || !routes.length) { console.error("usage: verify-reduced-motion.mjs OUTDIR ROUTE..."); process.exit(2); }
const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const SETTLE = 1500;
mkdirSync(outDir, { recursive: true });

const sh = (c) => execSync(c, { encoding: "utf8" }).trim();
const meta = {
  head: sh("git rev-parse HEAD"),
  tree: sh("git rev-parse HEAD^{tree}"),
  dirtyTrackedPaths: sh("git status --porcelain | grep -v '^??' | wc -l"),
  base: BASE,
  negativeControl: process.env.REDUCED_MOTION_NEGATIVE_CONTROL === "1",
  settleMs: SETTLE,
  at: new Date().toISOString(),
};

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
meta.browser = browser.version();

const probe = async (route, reducedMotion) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + route, { waitUntil: "load", timeout: 120_000 });
  // The negative control: under reduced motion ONLY, leave one visible element displaced and one
  // animation running. Both of this probe's assertions must then fail — an instrument that cannot
  // fail is not evidence. It mutates nothing on disk and only the reduced-motion context.
  if (process.env.REDUCED_MOTION_NEGATIVE_CONTROL === "1" && reducedMotion === "reduce") {
    await page.addStyleTag({ content: "main h1 { transform: translateX(40px); }" });
    // Driven through the Web Animations API, not CSS. The site's reduced-motion handling is a global
    // `animation-duration: .01ms !important` reset, which neutralises an injected @keyframes rule and
    // would leave this arm passing — the control would then be measuring the reset, not the probe.
    await page.evaluate(() => {
      const el = document.querySelector("main h1") ?? document.body;
      el.animate([{ opacity: 1 }, { opacity: 0.4 }], { duration: 9000, iterations: Infinity });
    });
  }
  await page.waitForTimeout(SETTLE);
  const out = await page.evaluate(() => {
    // Keyed by a stable path rather than document order: Next's dev overlay and its scripts appear in
    // one run and not the other, and an index-aligned comparison then reports every later element as
    // different. Non-visual nodes are excluded for the same reason.
    const SKIP = new Set(["SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT", "NEXTJS-PORTAL", "TEMPLATE"]);
    const path = (el) => {
      const parts = [];
      for (let n = el; n && n.tagName && n.tagName !== "BODY"; n = n.parentElement) {
        const tag = n.tagName;
        let i = 1;
        for (let sib = n.previousElementSibling; sib; sib = sib.previousElementSibling) if (sib.tagName === tag) i++;
        parts.unshift(`${tag}:${i}`);
      }
      return parts.join(">");
    };
    const state = {};
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      if (SKIP.has(el.tagName)) continue;
      const r = el.getBoundingClientRect(), st = getComputedStyle(el);
      state[path(el)] = {
        geometry: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height),
                   st.opacity, st.transform, st.visibility].join("|"),
        // Text is compared separately: a page is allowed — and this one is designed — to SAY which
        // motion preference it read, and that sentence changes the element's width.
        text: (el.children.length ? "" : (el.textContent ?? "")).trim().slice(0, 60),
        visible: r.width > 0 && r.height > 0 && st.visibility !== "hidden" && parseFloat(st.opacity) > 0,
      };
    }
    return {
      matches: matchMedia("(prefers-reduced-motion: reduce)").matches,
      state,
      running: document.getAnimations()
        .map((a) => ({ dur: a.effect?.getComputedTiming?.().activeDuration ?? 0, state: a.playState }))
        .filter((a) => a.state === "running" && a.dur > 16).length,
    };
  });
  await ctx.close();
  return { ...out, errors };
};

const cases = [];
const add = (name, pass, detail) => { cases.push({ name, pass, detail }); console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${JSON.stringify(detail)}`); };

for (const route of routes) {
  const reduced = await probe(route, "reduce");
  const normal = await probe(route, "no-preference");

  add(`${route} — the browser reports reduced motion when asked for it`, reduced.matches === true && normal.matches === false,
      { reduced: reduced.matches, normal: normal.matches });

  // A difference only counts where the element is visible in at least one run and says the same thing
  // in both. Everything else is reported, not asserted.
  const geometry = [], wording = [], onlyOne = [];
  for (const key of new Set([...Object.keys(reduced.state), ...Object.keys(normal.state)])) {
    const a = reduced.state[key], b = normal.state[key];
    if (!a || !b) { onlyOne.push({ key, in: a ? "reduced" : "normal" }); continue; }
    if (!a.visible && !b.visible) continue;
    if (a.text !== b.text) { wording.push({ key, reduced: a.text, normal: b.text }); continue; }
    if (a.geometry !== b.geometry) geometry.push({ key, reduced: a.geometry, normal: b.geometry });
  }
  add(`${route} — reduced motion reaches the same final state`, geometry.length === 0,
      { compared: Object.keys(reduced.state).length, differing: geometry.length, first: geometry.slice(0, 3),
        wordingDiffers: wording.length, wording: wording.slice(0, 3), presentInOneRunOnly: onlyOne.length });

  add(`${route} — nothing is still animating under reduced motion`, reduced.running === 0, { running: reduced.running });
  add(`${route} — no uncaught page error under reduced motion`, reduced.errors.length === 0, { errors: reduced.errors });
}

await browser.close();
const summary = { total: cases.length, passed: cases.filter((c) => c.pass).length, failed: cases.filter((c) => !c.pass).length };
writeFileSync(`${outDir}/results.json`, JSON.stringify({ meta, summary, cases }, null, 2));
console.log(JSON.stringify(summary));
process.exit(summary.failed ? 1 : 0);
