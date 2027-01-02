/**
 * The browser half of the onboarding fixture's evidence: the two claims its own copy makes that only a
 * real layout can settle.
 *
 *   THE TOKEN STYLESHEETS RESOLVE. The page now tells a newcomer to import four `@kinetixui/tokens/css*`
 *   files before the first component. The check is not that the four lines are printed — a vitest case
 *   does that — but that the variables they define have computed values in a browser, and that the
 *   Button rendered beside the snippet actually paints with them.
 *
 *   THE RTL DEMONSTRATION DEPENDS ON DIRECTION. `SheetContent` defaults to `side="right"`, which
 *   `sheet.tsx` keeps physical on purpose, so the demonstration used to open on the same edge in both
 *   directions while claiming the provider chose it. With `side="end"` the panel must sit at the
 *   viewport's right in LTR and its left in RTL — measured from the panel's own bounding box, because
 *   a class name is not a position.
 *
 * The negative control is in the run, not beside it: the same page is measured with a `side="right"`
 * panel injected, and the run FAILS if that one changes edge. A harness that cannot tell the physical
 * default from the logical pair proves nothing about either.
 *
 * Usage: node scripts/fixtures/verify-onboarding-setup.mjs <outDir>
 *   BASE (default http://127.0.0.1:3100) · PLAYWRIGHT_CHROMIUM_PATH
 */
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const git = (args) => execSync(`git ${args}`, { cwd: REPO }).toString().trim();

const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const outDir = process.argv[2];
if (!outDir) {
  console.error(
    "verify-onboarding-setup: an output directory is required.\n" +
      "  usage: node scripts/fixtures/verify-onboarding-setup.mjs <output-directory>\n" +
      `  measuring repository: ${REPO}`,
  );
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const results = {
  head: git("rev-parse HEAD"),
  tree: git("rev-parse HEAD^{tree}"),
  dirty: git("status --porcelain").split("\n").filter(Boolean).length,
  base: BASE,
  cases: [],
};
const record = (name, pass, detail) => {
  results.cases.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${JSON.stringify(detail)}`);
};

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
await page.goto(`${BASE}/fixtures/onboarding`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("[data-kx-onboarding-sheet]");

/**
 * Open the panel, retrying the click until it takes.
 *
 * There is no reliable readiness signal here: Radix server-renders `data-state="closed"` on the
 * trigger, so waiting for that attribute reports a trigger that is still inert and the click opens
 * nothing. Rather than sleep a guessed interval, the click is repeated until the dialog appears and
 * the case FAILS if it never does — which is the same outcome a broken trigger would produce, and
 * that is the outcome this harness should report.
 */
async function open() {
  const panel = page.getByRole("dialog");
  for (let attempt = 1; attempt <= 15; attempt += 1) {
    await page.locator("[data-kx-onboarding-sheet]").click({ timeout: 5000 }).catch(() => {});
    try {
      await panel.waitFor({ state: "visible", timeout: 1000 });
      return attempt;
    } catch {
      /* not interactive yet */
    }
  }
  throw new Error("the onboarding Sheet trigger never opened a dialog");
}

/** The panel's placement, as geometry: which viewport edge its own box is against. */
async function openAndMeasure(direction) {
  if (direction === "rtl") await page.getByRole("radio", { name: "RTL" }).click();
  const attempts = await open();
  const panel = page.getByRole("dialog");
  // Measure the SETTLED box. The first reading taken here was `left: 1280` on a 1280px viewport — the
  // panel's off-screen start, because the open transition is a transform and `visible` fires as it
  // begins. It happened to satisfy the edge assertion, which is exactly why a mid-animation rect is
  // not evidence: it reports where the panel came FROM. The poll waits for two readings that agree.
  let box = await panel.boundingBox();
  for (let frame = 0; frame < 60; frame += 1) {
    await page.waitForTimeout(50);
    const next = await panel.boundingBox();
    const settled = next && box && Math.abs(next.x - box.x) < 0.5 && Math.abs(next.width - box.width) < 0.5;
    box = next;
    if (settled) break;
  }
  const width = page.viewportSize().width;
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  return { direction, attempts, left: Math.round(box.x), right: Math.round(box.x + box.width), viewport: width };
}

// 1 — the token variables the preset references have computed values.
const tokens = await page.evaluate(() => {
  const style = getComputedStyle(document.documentElement);
  const names = ["--primary", "--background", "--foreground", "--border"];
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name).trim()]));
});
record(
  "token variables resolve",
  Object.values(tokens).every((value) => value.length > 0),
  tokens,
);

// 2 — and the rendered Button beside the snippet paints with them rather than with a browser default.
const painted = await page.evaluate(() => {
  const button = [...document.querySelectorAll("button")].find((node) => node.textContent?.trim() === "Get started");
  if (!button) return null;
  const style = getComputedStyle(button);
  return { background: style.backgroundColor, color: style.color, radius: style.borderTopLeftRadius };
});
record(
  "the first-component Button paints with the token theme",
  Boolean(painted) &&
    painted.background !== "rgba(0, 0, 0, 0)" &&
    painted.background !== "transparent" &&
    painted.radius !== "0px",
  painted,
);

// 3 — the four import lines the page tells the reader to paste.
const imports = await page.evaluate(() =>
  [...document.querySelectorAll("pre, code")]
    .map((node) => node.textContent ?? "")
    .filter((text) => text.includes("@import \"@kinetixui/tokens/css\""))
    .join("\n"),
);
const wanted = [
  '@import "@kinetixui/tokens/css";',
  '@import "@kinetixui/tokens/css/dark";',
  '@import "@kinetixui/tokens/css/extras";',
  '@import "@kinetixui/tokens/css/extras/dark";',
];
record(
  "the setup prints all four token stylesheet imports",
  wanted.every((line) => imports.includes(line)),
  { missing: wanted.filter((line) => !imports.includes(line)) },
);

// 4 — the opening edge, in both directions.
const ltr = await openAndMeasure("ltr");
record("LTR: the demonstrated Sheet opens against the right edge", ltr.right >= ltr.viewport - 2 && ltr.left > ltr.viewport / 2, ltr);
const rtl = await openAndMeasure("rtl");
record("RTL: the same Sheet opens against the left edge", rtl.left <= 2 && rtl.right < rtl.viewport / 2, rtl);
record("the edge actually changed with the direction", ltr.left !== rtl.left, { ltr: ltr.left, rtl: rtl.left });

// 5 — negative control. The physical default must NOT move, or cases 4 prove nothing about `end`.
const control = await page.evaluate(async () => {
  const measure = (dir) => {
    const probe = document.createElement("div");
    probe.setAttribute("dir", dir);
    // The exact classes `sheetVariants({ side: "right" })` paints, which is what the demo used before.
    probe.innerHTML =
      '<div class="fixed inset-y-0 right-0 h-full w-3/4 sm:max-w-sm" data-kx-control="1"></div>';
    document.body.append(probe);
    const box = probe.firstElementChild.getBoundingClientRect();
    const out = { dir, left: Math.round(box.x), right: Math.round(box.x + box.width) };
    probe.remove();
    return out;
  };
  return { ltr: measure("ltr"), rtl: measure("rtl"), viewport: window.innerWidth };
});
record(
  "negative control: the physical `right` side stays on the right in both directions",
  control.ltr.left === control.rtl.left && control.ltr.right >= control.viewport - 2,
  control,
);

// 6 — captures, light and dark, for the record.
for (const theme of ["light", "dark"]) {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((t) => document.documentElement.classList.toggle("dark", t === "dark"), theme);
  await page.screenshot({ path: join(outDir, `onboarding-${theme}.png`), fullPage: true });
}
record("no uncaught page error", errors.length === 0, { errors });

await browser.close();
results.passed = results.cases.filter((c) => c.pass).length;
results.failed = results.cases.filter((c) => !c.pass).length;
writeFileSync(join(outDir, "onboarding-setup.json"), `${JSON.stringify(results, null, 2)}\n`);
console.log(`\n${results.passed} passed, ${results.failed} failed  ·  head ${results.head}  ·  dirty ${results.dirty}`);
process.exit(results.failed ? 1 : 0);
