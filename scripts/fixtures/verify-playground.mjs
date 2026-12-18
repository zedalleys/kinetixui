import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

/**
 * The repository this run is measuring, resolved from THIS FILE's own location.
 *
 * It used to be the absolute path of the container the script was written in. That was not merely
 * unportable: run from a restored checkout at any other path, the three git commands below reported
 * the ORIGINAL checkout's HEAD, so the receipt named a tree the run had not measured — and it did so
 * silently, because a wrong SHA looks exactly like a right one. Resolving from `import.meta.url`
 * keeps the receipt bound to the files actually under test, wherever they sit, and adds no
 * dependency and no second absolute path.
 */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const git = (args) => execSync(`git ${args}`, { cwd: REPO }).toString().trim();

const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const OUT = process.argv[2];
if (!OUT) {
  console.error(
    "verify-playground: an output directory is required.\n" +
      "  usage: node scripts/fixtures/verify-playground.mjs <output-directory>\n" +
      `  optional: BASE (default http://127.0.0.1:3100), PLAYWRIGHT_CHROMIUM_PATH\n` +
      `  measuring repository: ${REPO}`,
  );
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });

const head = git("rev-parse HEAD");
const tree = git("rev-parse HEAD^{tree}");
const dirty = git("status --porcelain").split("\n").filter(Boolean).length;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
});
const results = {
  meta: {
    head,
    tree,
    dirtyTrackedPaths: dirty,
    browser: browser.version(),
    browserPinned: false,
    base: BASE,
    at: new Date().toISOString(),
  },
  cases: [],
};
const record = (name, pass, detail) => {
  results.cases.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${JSON.stringify(detail)}`);
};

const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
const page = await ctx.newPage();
const refusals = [];
const pageErrors = [];
page.on("console", (m) => {
  if (
    /violates the following Content Security Policy|refused to connect/i.test(
      m.text(),
    )
  )
    refusals.push(m.text().slice(0, 160));
});
page.on("pageerror", (e) => pageErrors.push(e.message.slice(0, 200)));

/**
 * Wait for the stage to be present rather than for the network to go quiet. `networkidle` never arrives
 * against a dev server: the HMR websocket is an open connection by design, so a harness that waits for
 * it reports a timeout and tells you nothing about the page.
 */
/**
 * Press a control by sending a real mouse click at its centre, after scrolling it into view.
 *
 * Not `locator.click()`, and the reason is a harness lesson rather than a product finding, so it is
 * recorded here: on this page `locator.click()` on a SegmentedControlItem left `data-state="off"` and
 * the panel's state unchanged, while `page.mouse.click()` at the SAME coordinates flipped it to `on`.
 * Keyboard activation worked throughout. Before concluding anything about the component, the same probe
 * was run against /create and /docs/components/button, where `document.elementFromPoint` at the control's
 * centre returned the radio itself and a mouse click moved it — so SegmentedControl is fine and the
 * finding was mine. A harness that had stopped at the first failure would have filed a defect against a
 * working component.
 */
async function tap(locator) {
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(120);
  const box = await locator.boundingBox();
  if (!box) throw new Error("tap: no box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(350);
}

/**
 * Same as `tap`, for a locator inside the stage.
 *
 * No offset is added, and that is the correction: `boundingBox()` on a locator inside a frame already
 * returns MAIN-FRAME coordinates. Adding the iframe element's own position to it double-counted the
 * offset and clicked a few hundred pixels away from the button, which reported "a Dialog opened in the
 * stage is visible" as a 30-second timeout — a measurement failure dressed as a product failure.
 */
async function tapInFrame(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("tapInFrame: no box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(450);
}

async function stageReady(expect = {}) {
  // The panel marker FIRST: it is the only one that cannot be satisfied by server-rendered HTML, so it
  // is what proves the page is interactive before anything is clicked.
  await page.locator("[data-kx-panel-ready]").waitFor({ timeout: 120000 });
  await page
    .locator('iframe[title$="specimen"]')
    .waitFor({ state: "attached", timeout: 120000 });
  const selector = ["[data-kx-stage-root]", "[data-kx-stage-applied]"]
    .concat(expect.theme ? [`[data-kx-stage-theme="${expect.theme}"]`] : [])
    .concat(expect.dir ? [`[data-kx-stage-dir="${expect.dir}"]`] : [])
    .concat(expect.slug ? [`[data-kx-stage-slug="${expect.slug}"]`] : [])
    .join("");
  await page
    .frameLocator('iframe[title$="specimen"]')
    .locator(selector)
    .waitFor({ timeout: 120000 });
  await page.waitForTimeout(250);
}

// ─── 1. the stage's own theme, measured against the PARENT's opposite theme ───
// The claim the inline preview cannot make: a stage can be light on a dark page and dark on a light one.
async function stageBackground({ parentTheme, stageTheme }) {
  await page.goto(`${BASE}/fixtures/playground`, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  await stageReady();
  await page.evaluate((t) => {
    document.documentElement.classList.toggle("dark", t === "dark");
    try {
      localStorage.setItem("theme", t);
    } catch {}
  }, parentTheme);
  const frame = page.frameLocator('iframe[title$="specimen"]');
  // drive the panel's own control rather than the URL, so what is measured is what a reader does
  const chosenRadio = page.getByRole("radio", {
    name: stageTheme === "dark" ? "Dark" : "Light",
  });
  await tap(chosenRadio);
  if ((await chosenRadio.getAttribute("data-state")) !== "on")
    throw new Error(`theme control did not move to ${stageTheme}`);
  await stageReady({ theme: stageTheme });
  const stage = await frame.locator("[data-kx-stage-root]").evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    htmlHasDark: el.ownerDocument.documentElement.classList.contains("dark"),
    colorScheme: el.ownerDocument.documentElement.style.colorScheme,
  }));
  const parent = await page.evaluate(() => ({
    htmlHasDark: document.documentElement.classList.contains("dark"),
    background: getComputedStyle(document.body).backgroundColor,
  }));
  return { stage, parent };
}

const lightOnDark = await stageBackground({
  parentTheme: "dark",
  stageTheme: "light",
});
record(
  "stage is LIGHT inside a DARK page",
  !lightOnDark.stage.htmlHasDark &&
    lightOnDark.parent.htmlHasDark &&
    lightOnDark.stage.background !== lightOnDark.parent.background,
  lightOnDark,
);

const darkOnLight = await stageBackground({
  parentTheme: "light",
  stageTheme: "dark",
});
record(
  "stage is DARK inside a LIGHT page",
  darkOnLight.stage.htmlHasDark &&
    !darkOnLight.parent.htmlHasDark &&
    darkOnLight.stage.background !== darkOnLight.parent.background,
  darkOnLight,
);

// ─── 2. viewport: the iframe's width IS the viewport the media queries read ───
async function stageViewport(label) {
  await page.getByLabel("Viewport width").selectOption({ label });
  await page.waitForTimeout(700);
  const frame = page.frameLocator('iframe[title$="specimen"]');
  const inside = await frame.locator("[data-kx-stage-root]").evaluate((el) => ({
    innerWidth: el.ownerDocument.defaultView.innerWidth,
    md: el.ownerDocument.defaultView.matchMedia("(min-width: 768px)").matches,
    sm: el.ownerDocument.defaultView.matchMedia("(min-width: 640px)").matches,
  }));
  const box = await page.locator('iframe[title$="specimen"]').boundingBox();
  // The stage sits inside a 1px-bordered wrapper, so a 320px wrapper gives a 318px frame. The claim is
  // that the frame's VIEWPORT follows its element, not that it equals the number in the label.
  return { ...inside, elementWidth: Math.round(box.width) };
}
await page.goto(`${BASE}/fixtures/playground`, {
  waitUntil: "domcontentloaded",
  timeout: 120000,
});
await stageReady();
const narrow = await stageViewport(
  "320px — the narrowest width the site supports",
);
const wide = await stageViewport("1024px — small desktop");
record(
  "at the 320px setting the stage viewport follows its element, with sm: and md: OFF",
  Math.abs(narrow.innerWidth - narrow.elementWidth) <= 1 &&
    narrow.innerWidth <= 320 &&
    narrow.innerWidth >= 310 &&
    !narrow.sm &&
    !narrow.md,
  narrow,
);
record(
  "at the 1024px setting the stage viewport follows its element, with sm: and md: ON",
  Math.abs(wide.innerWidth - wide.elementWidth) <= 1 &&
    wide.innerWidth <= 1024 &&
    wide.innerWidth >= 1014 &&
    wide.sm &&
    wide.md,
  wide,
);
record(
  "the two settings produce genuinely different media-query results",
  narrow.md !== wide.md && narrow.innerWidth !== wide.innerWidth,
  {
    narrow: narrow.innerWidth,
    wide: wide.innerWidth,
    narrowMd: narrow.md,
    wideMd: wide.md,
  },
);
const outer = await page.evaluate(() => window.innerWidth);
record(
  "the parent window stayed wide while the stage was narrow",
  outer >= 1400,
  { parentInnerWidth: outer },
);

// ─── 3. site chrome is hidden in the stage, and the overlay portal is NOT ───
await page.goto(`${BASE}/fixtures/playground`, {
  waitUntil: "domcontentloaded",
  timeout: 120000,
});
await stageReady();
await page.getByLabel("Component").selectOption("dialog");
await stageReady({ slug: "dialog" });
const frame = page.frameLocator('iframe[title$="specimen"]');
const chrome = await frame.locator("[data-kx-stage-root]").evaluate((el) => {
  const d = el.ownerDocument;
  const vis = (sel) =>
    [...d.querySelectorAll(sel)].filter(
      (n) => getComputedStyle(n).display !== "none",
    ).length;
  return {
    headers: vis("header"),
    footers: vis("footer"),
    glow: vis(".kx-cursor-glow"),
  };
});
record(
  "stage shows no site header, footer or cursor glow",
  chrome.headers === 0 && chrome.footers === 0 && chrome.glow === 0,
  chrome,
);

await tapInFrame(frame.getByRole("button", { name: "Open dialog" }));
const dialog = await frame
  .locator('[role="dialog"]')
  .first()
  .evaluate((el) => {
    const r = el.getBoundingClientRect();
    return {
      width: Math.round(r.width),
      height: Math.round(r.height),
      display: getComputedStyle(el).display,
      visible: r.width > 0 && r.height > 0,
    };
  });
record(
  "a Dialog opened in the stage is visible (portal not hidden by the chrome rule)",
  dialog.visible && dialog.display !== "none",
  dialog,
);
// focus trap: the dialog holds focus
const trapped = await frame
  .locator('[role="dialog"]')
  .first()
  .evaluate((el) => el.contains(el.ownerDocument.activeElement));
record("focus is inside the dialog after it opens", trapped, { trapped });
await frame.locator('[role="dialog"]').first().press("Escape");
await page.waitForTimeout(300);
record(
  "Escape closes the dialog",
  (await frame.locator('[role="dialog"]').count()) === 0,
  { remaining: await frame.locator('[role="dialog"]').count() },
);

// ─── 4. RTL reaches a portalled overlay ───
await page.goto(`${BASE}/fixtures/playground`, {
  waitUntil: "domcontentloaded",
  timeout: 120000,
});
await stageReady();
await page.getByLabel("Component").selectOption("sheet");
await stageReady({ slug: "sheet" });
await tap(page.getByRole("radio", { name: "RTL" }));
await stageReady({ slug: "sheet", dir: "rtl" });
const f2 = page.frameLocator('iframe[title$="specimen"]');
await tapInFrame(f2.getByRole("button", { name: "Open sheet" }));
await page.waitForTimeout(500);
const sheet = await f2
  .locator('[role="dialog"]')
  .first()
  .evaluate((el) => {
    const r = el.getBoundingClientRect();
    const w = el.ownerDocument.defaultView.innerWidth;
    return {
      left: Math.round(r.left),
      right: Math.round(r.right),
      viewport: w,
      dir: getComputedStyle(el).direction,
      docDir: el.ownerDocument.documentElement.dir,
    };
  });
// side defaults to "right"; in RTL the document direction must reach the portalled content
record(
  "RTL reaches the portalled Sheet content",
  sheet.dir === "rtl" && sheet.docDir === "rtl",
  sheet,
);

// ─── 5. the printed example tracks the controls ───
await page.goto(`${BASE}/fixtures/playground`, {
  waitUntil: "domcontentloaded",
  timeout: 120000,
});
await stageReady();
const before = (await page.locator("pre").first().innerText())
  .replace(/\s+/g, " ")
  .trim();
await page.getByLabel("variant", { exact: true }).selectOption("Destructive");
await page.getByLabel("size", { exact: true }).selectOption("lg");
await tap(page.getByLabel("Disabled"));
await page.waitForTimeout(400);
const after = (await page.locator("pre").first().innerText())
  .replace(/\s+/g, " ")
  .trim();
const stageButton = await page
  .frameLocator('iframe[title$="specimen"]')
  .getByRole("button", { name: "Save changes" })
  .evaluate((el) => ({
    disabled: el.disabled,
    height: Math.round(el.getBoundingClientRect().height),
  }));
record(
  "the example names the three props that were changed",
  after.includes('variant="Destructive"') &&
    after.includes('size="lg"') &&
    /\bdisabled\b/.test(after) &&
    after !== before,
  { before, after },
);
record(
  "the specimen is actually disabled, not only described as disabled",
  stageButton.disabled === true,
  stageButton,
);

// ─── 6. reset returns the controls to the component's own defaults ───
await tap(page.getByRole("button", { name: /^Reset / }));
await page.waitForTimeout(400);
const reset = (await page.locator("pre").first().innerText())
  .replace(/\s+/g, " ")
  .trim();
record("Reset restores the source defaults", reset === before, {
  reset,
  expected: before,
});

// ─── 7. keyboard: every panel control is reachable, in order ───
await page.goto(`${BASE}/fixtures/playground`, {
  waitUntil: "domcontentloaded",
  timeout: 120000,
});
await stageReady();
await page.locator("body").press("Tab");
const order = [];
for (let i = 0; i < 24; i += 1) {
  order.push(
    await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return null;
      return {
        tag: el.tagName.toLowerCase(),
        label:
          el.getAttribute("aria-label") ||
          el.id ||
          el.textContent?.trim().slice(0, 24) ||
          "",
      };
    }),
  );
  await page.keyboard.press("Tab");
}
const reached = order.filter(Boolean).map((e) => e.label);
record(
  "the component select and the reset button are both keyboard-reachable",
  reached.includes("pg-component") && reached.some((l) => /Reset/.test(l)),
  { reached: reached.slice(0, 24) },
);

// ─── 8. no visible focus is invisible: every focused panel control has an outline or ring ───
await page.goto(`${BASE}/fixtures/playground`, {
  waitUntil: "domcontentloaded",
  timeout: 120000,
});
await stageReady();
// Two corrections this probe needed, both of which made it report things that were not true:
//
//   1. It used to call `el.focus()` on a selector's matches. `:focus-visible` under a scripted
//      focus resolves by the browser's sticky input-modality heuristic, not by how the element
//      was reached, and the selector also reached controls no keyboard user can land on (Radix's
//      `tabindex="-1"` form proxies, inputs inside a `hidden` tabpanel). Real `Tab` presses are
//      the only authority on the tab order, so the walk below presses them.
//   2. It counted any `box-shadow` string as a ring. Tailwind emits a fully transparent
//      placeholder layer — `rgba(0, 0, 0, 0) 0px 0px 0px 0px` — so a stop with no visible
//      indicator at all passed. A layer now has to be non-transparent to count.
await page.evaluate(() => {
  document.body.setAttribute("tabindex", "-1");
  document.body.focus();
});
const invisibleFocus = [];
let focusStops = 0;
let frameStops = 0;
let lastFocusKey = null;
for (let i = 0; i < 200; i += 1) {
  await page.keyboard.press("Tab");
  // A focus ring is a TRANSITIONED property on several of this library's controls, so the style has
  // to settle before it is read. Read immediately after the key press, the probe catches the ring
  // at an early interpolation point — a transparent layer — and reports a control that paints
  // nothing. A pixel diff of one such control with 400ms of settle showed 426 changed pixels, so
  // that finding was the instrument's. 250ms is longer than any duration in the token set.
  await page.waitForTimeout(250);
  const stop = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body || el === document.documentElement)
      return null;
    if (el.tagName === "NEXTJS-PORTAL")
      return { devOverlay: true, key: "overlay" };
    // Tabbing to the stage `iframe` moves the focus into the frame's document: measured here, the
    // element matches neither `:focus` nor `:focus-visible`, so no rule on it can paint and reading
    // its style measures nothing. The indicator a reader sees belongs to the first control inside.
    if (el.tagName === "IFRAME") return { frame: true, key: "frame" };
    const s = getComputedStyle(el);
    const colours = (s.boxShadow ?? "").match(/rgba?\([^)]*\)/g) ?? [];
    return {
      key:
        (el.id || "") +
        "|" +
        el.tagName +
        "|" +
        (el.textContent || "").trim().slice(0, 24),
      name:
        el.id || el.tagName + ":" + (el.textContent || "").trim().slice(0, 20),
      ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0,
      shadow:
        s.boxShadow && s.boxShadow !== "none"
          ? colours.length === 0 ||
            colours.some((colour) => {
              const parts = colour
                .replace(/rgba?\(|\)/g, "")
                .split(/[\s,/]+/)
                .filter(Boolean);
              return parts.length < 4 || parseFloat(parts[3]) > 0;
            })
          : false,
      border: parseFloat(s.borderTopWidth) > 0,
    };
  });
  if (!stop) break;
  if (stop.key === lastFocusKey) break;
  lastFocusKey = stop.key;
  if (stop.devOverlay) continue;
  if (stop.frame) {
    frameStops += 1;
    continue;
  }
  focusStops += 1;
  if (!stop.ring && !stop.shadow && !stop.border)
    invisibleFocus.push(stop.name);
}
// Zero stops is a broken probe, not a pass.
record(
  "every focused panel control paints a focus indicator",
  focusStops > 0 && invisibleFocus.length === 0,
  {
    stops: focusStops,
    frameStops,
    withoutIndicator: invisibleFocus,
  },
);

// ─── screenshots ───
for (const [name, theme, dir, vp] of [
  ["light-ltr", "Light", "LTR", "Fill the panel"],
  ["dark-ltr", "Dark", "LTR", "Fill the panel"],
  ["dark-rtl", "Dark", "RTL", "390px — a common phone"],
]) {
  await page.goto(`${BASE}/fixtures/playground`, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  await tap(page.getByRole("radio", { name: theme }));
  await tap(page.getByRole("radio", { name: dir }));
  await stageReady();
  await tap(page.getByRole("radio", { name: theme }));
  await tap(page.getByRole("radio", { name: dir }));
  await stageReady({ theme: theme.toLowerCase(), dir: dir.toLowerCase() });
  await page.getByLabel("Viewport width").selectOption({ label: vp });
  await page.waitForTimeout(600);
  await page.screenshot({
    path: `${OUT}/playground-${name}.png`,
    fullPage: true,
  });
}

// 320px layout stability: no horizontal page scroll
for (const width of [320, 390, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${BASE}/fixtures/playground`, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  await page.waitForTimeout(300);
  await stageReady();
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  record(
    `no horizontal page scroll at ${width}px`,
    overflow.scrollWidth <= overflow.clientWidth + 1,
    overflow,
  );
  await page.screenshot({
    path: `${OUT}/playground-${width}px.png`,
    fullPage: true,
  });
}

await browser.close();
record(
  "the browser reported no CSP refusal or refused connection anywhere in the run",
  refusals.length === 0,
  { refusals },
);
record("no uncaught page error during the run", pageErrors.length === 0, {
  pageErrors,
});
results.summary = {
  total: results.cases.length,
  passed: results.cases.filter((c) => c.pass).length,
  failed: results.cases.filter((c) => !c.pass).length,
};
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
console.log("\n" + JSON.stringify(results.summary));
