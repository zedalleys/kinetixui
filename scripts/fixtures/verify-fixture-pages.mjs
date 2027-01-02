/**
 * The shared browser gate for the /fixtures pages.
 *
 * One harness for every fixture rather than one per page, because the questions are the same ones each
 * time and a second copy of them is a second place they can drift: axe on both themes, reflow at 320 and
 * 390, 200% text, a visible focus indicator on every control, heading order, and no uncaught error.
 *
 * Three rules this file follows, each of them learned the hard way in this repository:
 *
 *   1. NEVER `waitUntil: "networkidle"` against a dev server. The HMR websocket is an open connection by
 *      design, so the wait times out and reports nothing about the page.
 *   2. 200% text is set with CDP `Page.setFontSizes`, not an `html { font-size }` override, which only
 *      scales `rem` and so measures a different thing than a reader's browser setting does.
 *   3. A case that matches nothing must FAIL, not pass. A selector that finds zero controls is a broken
 *      probe, and a harness that reports `n=0` as success is worse than no harness.
 *
 * Usage: node scripts/fixtures/verify-fixture-pages.mjs <outDir> <path> [<path> ...]
 */
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const NEGATIVE_CONTROL = process.env.FIXTURE_NEGATIVE_CONTROL === "1";
const [outDir, ...paths] = process.argv.slice(2);
if (!outDir || !paths.length) {
  console.error("usage: verify-fixture-pages.mjs <outDir> <path> [...]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const git = (command) =>
  execSync(command, { cwd: path.resolve(import.meta.dirname, "../..") })
    .toString()
    .trim();

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
});
const results = {
  meta: {
    head: git("git rev-parse HEAD"),
    tree: git("git rev-parse HEAD^{tree}"),
    dirtyTrackedPaths: git("git status --porcelain").split("\n").filter(Boolean)
      .length,
    // Recorded because nothing else in this repository's evidence trail records it, and a local build
    // is NOT the pinned one: hosted CI installs the pin, this container ships whatever it ships.
    browser: browser.version(),
    browserPinned: false,
    axeVersion: null,
    base: BASE,
    negativeControl: NEGATIVE_CONTROL,
    at: new Date().toISOString(),
  },
  cases: [],
};
const record = (name, pass, detail) => {
  results.cases.push({ name, pass, detail });
  console.log(
    `${pass ? "PASS" : "FAIL"}  ${name}  ${JSON.stringify(detail).slice(0, 220)}`,
  );
};

const open = async (page, route) => {
  await page.goto(`${BASE}${route}`, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });
  await page.locator("h1").first().waitFor({ timeout: 180000 });
  // Hydration and the web fonts, both of which move what a probe reads.
  //
  // `CodeBlock` puts a scrolling `pre` in the tab order from an effect, so before hydration the same
  // page genuinely fails axe's `scrollable-region-focusable` and passes it a moment later. That was
  // recorded as a library defect once and it was not one: measured at DOMContentLoaded the `pre` was
  // already overflowing (918 > 846) with no `tabindex`, and the attribute appeared on its own. The
  // font wait matters for the same reason in reverse: a monospace line measured in the fallback face
  // is a different width from the same line in JetBrains Mono.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
};

async function axeOn(page, route, theme) {
  await page.addScriptTag({ content: AXE });
  const report = await page.evaluate(async () => {
    // @ts-expect-error injected
    const run = await window.axe.run(document, {
      resultTypes: ["violations"],
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
    // @ts-expect-error injected
    return {
      version: window.axe.version,
      violations: run.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        target: v.nodes[0]?.target?.[0],
      })),
    };
  });
  results.meta.axeVersion = report.version;
  record(
    `axe ${theme} — ${route}`,
    report.violations.length === 0,
    report.violations,
  );
}

for (const route of paths) {
  const slug =
    route.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "root";
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));

  await open(page, route);

  // ── one h1, headings in order ─────────────────────────────────────────
  const headings = await page.evaluate(() =>
    [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((node) =>
      Number(node.tagName[1]),
    ),
  );
  record(
    `${route} — exactly one h1`,
    headings.filter((level) => level === 1).length === 1,
    {
      h1: headings.filter((level) => level === 1).length,
      headings: headings.length,
    },
  );
  let skipped = null;
  for (let i = 1; i < headings.length; i += 1) {
    if (headings[i] - headings[i - 1] > 1)
      skipped = `h${headings[i - 1]} → h${headings[i]} at index ${i}`;
  }
  record(
    `${route} — no heading level is skipped`,
    skipped === null && headings.length > 1,
    {
      skipped,
      count: headings.length,
    },
  );

  // ── reflow and 200% text ──────────────────────────────────────────────
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await open(page, route);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    record(
      `${route} — no horizontal page scroll at ${width}px`,
      overflow.scrollWidth <= overflow.clientWidth + 1,
      overflow,
    );
    await page.screenshot({
      path: `${outDir}/${slug}-${width}px.png`,
      fullPage: width <= 390,
    });
  }

  // 200% text, via the browser's own font-size setting
  await page.setViewportSize({ width: 1280, height: 1000 });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  await cdp.send("Page.setFontSizes", {
    fontSizes: { standard: 32, fixed: 26 },
  });
  await open(page, route);
  const scaled = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  record(
    `${route} — no horizontal page scroll at 200% text`,
    scaled.scrollWidth <= scaled.clientWidth + 1,
    scaled,
  );
  await page.screenshot({
    path: `${outDir}/${slug}-200text.png`,
    fullPage: false,
  });
  await cdp.send("Page.setFontSizes", {
    fontSizes: { standard: 16, fixed: 13 },
  });

  // ── focus indicator on every interactive control ──────────────────────
  await page.setViewportSize({ width: 1440, height: 1100 });
  await open(page, route);
  // The tab order is walked with real `Tab` presses rather than `element.focus()` over a selector.
  // The selector version reported three false findings on /fixtures/motion and they were all the
  // probe's: a Radix Checkbox's form proxy (`tabindex="-1"`, `aria-hidden`, `opacity: 0`,
  // `pointer-events: none`), a Slider's 0x0 proxy input, and the two `hidden` tabpanels of the
  // unselected tabs. None of the three is reachable by keyboard, so none of them can show a reader
  // anything. Chromium's own sequential navigation is the only authority on what is a tab stop, and
  // it also makes `:focus-visible` resolve the way a keyboard user resolves it — a programmatic
  // `.focus()` only matches it by a sticky heuristic inherited from the previously focused element.
  const walk = {
    stops: 0,
    frameStops: 0,
    without: [],
    unchanged: [],
    unmeasured: [],
    focused: [],
    wrapped: false,
    devOverlayStops: 0,
    negativeControl: NEGATIVE_CONTROL,
  };
  if (NEGATIVE_CONTROL) {
    // Opt-in only, and never committed as the default: it strips every focus indicator so a run can
    // demonstrate that this probe detects a page that paints none. A gate nobody has seen fail is
    // not evidence. `FIXTURE_NEGATIVE_CONTROL=1 node scripts/fixtures/verify-fixture-pages.mjs ...`
    await page.addStyleTag({
      content:
        "*:focus, *:focus-visible { outline: none !important; box-shadow: none !important; border-width: 0 !important; }",
    });
  }
  await page.evaluate(() => {
    document.body.setAttribute("tabindex", "-1");
    document.body.focus();
  });
  let lastKey = null;
  for (let i = 0; i < 400; i += 1) {
    await page.keyboard.press("Tab");
    // A focus ring is a TRANSITIONED property on several of this library's controls, so the style
    // has to settle before it is read. Reading immediately after the key press catches the ring at
    // an early interpolation point — a transparent layer — and reports a control that paints
    // nothing. That is how this probe first "found" a SegmentedControl with no focus indicator; a
    // pixel diff of the same control with 400ms of settle showed 426 changed pixels, so the finding
    // was the instrument's. 250ms is longer than any transition duration in the token set.
    await page.waitForTimeout(250);
    const stop = await page.evaluate((index) => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement)
        return null;
      const style = getComputedStyle(el);
      // Marked so the same element can be read again with focus moved away. The signature is what
      // the second pass compares: an indicator has to APPEAR on focus to be one.
      //
      // The signature covers the focused element AND its subtree, because a component is entitled
      // to paint the indicator on a row inside the focusable element rather than on the element
      // itself — TreeView is built that way. An element-only signature cannot see that, and would
      // report a correctly indicated control as unindicated. Capped at 40 descendants so a stop
      // containing a large subtree cannot make the walk quadratic.
      const visual = (el) => {
        const s = getComputedStyle(el);
        return [
          s.outlineStyle,
          s.outlineWidth,
          s.outlineColor,
          s.boxShadow,
          s.borderTopWidth,
          s.borderTopColor,
        ].join(" | ");
      };
      const subtree = (el) =>
        [el, ...Array.from(el.querySelectorAll("*")).slice(0, 40)]
          .map(visual)
          .join(" || ");
      const signature = subtree(el);
      if (el.tagName !== "NEXTJS-PORTAL")
        el.setAttribute("data-kx-focus-probe", String(index));
      return {
        index,
        signature,
        // `nextjs-portal` is Next's development error/indicator overlay, injected into every dev
        // page and present in no build. Named exactly, not pattern-matched, so it cannot grow into
        // an allowlist for the page's own controls.
        devOverlay: el.tagName === "NEXTJS-PORTAL",
        // Tabbing to an `iframe` moves the focus into the frame's DOCUMENT: the element matches
        // neither `:focus` nor `:focus-visible` in this document, so no rule on it can paint and
        // reading its style measures nothing. Measured on /fixtures/playground, tab stop 24:
        // `{fv: false, f: false}` while `document.activeElement` is the iframe. What the reader
        // sees is the indicator of the first control INSIDE the frame, which that frame's own
        // route verifies. Counted, never silently dropped.
        frame: el.tagName === "IFRAME",
        key:
          (el.id || "") +
          "|" +
          el.tagName +
          "|" +
          (el.textContent || "").trim().slice(0, 24),
        name:
          (el.id || el.tagName) +
          ":" +
          (el.textContent || "").trim().slice(0, 18),
        outline:
          style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0,
        // A box-shadow string is NOT evidence of a painted indicator. Tailwind's ring utilities
        // emit a placeholder layer — `rgba(0, 0, 0, 0) 0px 0px 0px 0px` — on every element that
        // could carry a ring, focused or not, so `boxShadow !== "none"` counts a fully transparent
        // shadow as a visible ring. The negative control is what exposed this: with every indicator
        // stripped, three stops still reported `shadow: true` on a transparent layer. So require at
        // least one layer whose colour is not fully transparent.
        shadow: (() => {
          if (style.boxShadow === "none" || !style.boxShadow) return false;
          const colours = style.boxShadow.match(/rgba?\([^)]*\)/g) ?? [];
          if (!colours.length) return true; // a shadow with no colour function uses currentColor
          return colours.some((colour) => {
            const parts = colour
              .replace(/rgba?\(|\)/g, "")
              .split(/[\s,/]+/)
              .filter(Boolean);
            return parts.length < 4 || parseFloat(parts[3]) > 0;
          });
        })(),
        border: parseFloat(style.borderTopWidth) > 0,
      };
    }, i);
    // Focus left the document (the browser chrome) — the walk has gone all the way round.
    if (!stop) {
      walk.wrapped = true;
      break;
    }
    if (stop.key === lastKey) {
      walk.wrapped = true;
      break;
    }
    lastKey = stop.key;
    if (stop.devOverlay) {
      walk.devOverlayStops += 1;
      continue;
    }
    if (stop.frame) {
      walk.frameStops += 1;
      continue;
    }
    walk.stops += 1;
    walk.focused.push({
      index: String(stop.index),
      name: stop.name,
      signature: stop.signature,
    });
    if (!stop.outline && !stop.shadow && !stop.border)
      walk.without.push(stop.name);
  }
  // An indicator has to APPEAR on focus. A permanent border is not a focus indicator, and counting
  // one as an indicator is how the workspace preview `iframe` — which paints nothing at all when a
  // keyboard user tabs into it — satisfied the first version of this check: it carries a static
  // `border` the whole time. So every stop's focused signature is now compared against the SAME
  // element read with focus moved away, and a signature that did not move is a finding.
  await page.evaluate(() => {
    document.body.focus();
  });
  const unfocused = await page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("[data-kx-focus-probe]")].map((el) => {
        const visual = (node) => {
          const s = getComputedStyle(node);
          return [
            s.outlineStyle,
            s.outlineWidth,
            s.outlineColor,
            s.boxShadow,
            s.borderTopWidth,
            s.borderTopColor,
          ].join(" | ");
        };
        return [
          el.getAttribute("data-kx-focus-probe"),
          [el, ...Array.from(el.querySelectorAll("*")).slice(0, 40)]
            .map(visual)
            .join(" || "),
        ];
      }),
    ),
  );
  for (const stop of walk.focused) {
    // An element that is no longer in the document (a portal that closed) cannot be compared. It is
    // reported as unmeasured rather than counted as a pass or a failure.
    if (unfocused[stop.index] === undefined) walk.unmeasured.push(stop.name);
    else if (unfocused[stop.index] === stop.signature)
      walk.unchanged.push(stop.name);
  }
  delete walk.focused;
  // Zero tab stops is a broken probe, not a pass, and so is a walk that never reached the end.
  record(
    `${route} — every keyboard tab stop paints a focus indicator`,
    walk.stops > 0 &&
      walk.wrapped &&
      walk.without.length === 0 &&
      walk.unchanged.length === 0,
    walk,
  );

  // ── axe, both themes ──────────────────────────────────────────────────
  for (const theme of ["light", "dark"]) {
    await open(page, route);
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      try {
        localStorage.setItem("theme", value);
      } catch {}
    }, theme);
    await page.waitForTimeout(500);
    await axeOn(page, route, theme);
    await page.screenshot({
      path: `${outDir}/${slug}-${theme}.png`,
      fullPage: false,
    });
  }

  // ── RTL ───────────────────────────────────────────────────────────────
  await open(page, route);
  await page.evaluate(() =>
    document.documentElement.setAttribute("dir", "rtl"),
  );
  await page.waitForTimeout(400);
  const rtl = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    dir: getComputedStyle(document.body).direction,
  }));
  record(
    `${route} — RTL mirrors without horizontal overflow`,
    rtl.dir === "rtl" && rtl.scrollWidth <= rtl.clientWidth + 1,
    rtl,
  );
  await page.screenshot({ path: `${outDir}/${slug}-rtl.png`, fullPage: false });

  record(`${route} — no uncaught page error`, errors.length === 0, { errors });
  await context.close();
}

await browser.close();
results.summary = {
  total: results.cases.length,
  passed: results.cases.filter((entry) => entry.pass).length,
  failed: results.cases.filter((entry) => !entry.pass).length,
};
writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2));
console.log("\n" + JSON.stringify(results.summary));
process.exit(results.summary.failed ? 1 : 0);
