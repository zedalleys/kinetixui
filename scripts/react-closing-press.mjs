/**
 * react-closing-press.mjs — a press on the page while a Sheet or Drawer is still leaving must land.
 *
 *   pnpm build:ui && pnpm build-storybook && node scripts/react-closing-press.mjs
 *   node scripts/react-closing-press.mjs --negative-controls
 *
 * An exit animation keeps a modal surface mounted after it has closed (the Drawer for 500ms). Three separate
 * things went wrong in that window, and each hid the next, so each has its own assertion:
 *
 *   scrim      the fading scrim still took the pointer, so the press reached nothing on the page
 *   dismissal  Radix's layer still dismissed on the click after an outside press, so a press on the trigger
 *              reopened the surface and closed it again
 *   focus      unmounting returned focus to the trigger, out of the control the reader had just pressed
 *
 * Hit-testing and focus are the browser's own answers; jsdom has no layout and cannot give the first one.
 * The exit is PAUSED rather than raced, so every press is known to land inside it, and each row checks that.
 * The two behaviours the fix must not disturb are asserted beside it: an open surface still shields the page,
 * and an undisturbed close still returns focus to the trigger.
 *
 * `--negative-controls` restores each of the three causes in the page, one at a time, and requires the gate to
 * fail on exactly the assertions that cause is responsible for. Nothing on disk is touched.
 *
 * Env: PLAYWRIGHT_CHROMIUM_PATH points at an existing Chromium binary for local runs.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { storyId } from "./story-id.mjs";
import { assertUiDistMatchesSource } from "./ui-dist-stamp.mjs";
import { serveStatic } from "./visual-harness.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const staticDir = join(root, "apps/docs/storybook-static");
if (!existsSync(join(staticDir, "index.json"))) {
  console.error("apps/docs/storybook-static not found — run `pnpm build-storybook` first.");
  process.exit(2);
}
assertUiDistMatchesSource("react-closing-press");

const CASES = [
  { slug: "sheet", trigger: "Open" },
  { slug: "drawer", trigger: "Open Drawer" },
];
const SURFACE = "[role=dialog]";
/** Longer than the slowest entrance or exit here, vaul's 500ms. */
const SETTLE = 700;

/**
 * Each control puts back ONE cause and names the rows that must then fail. The last two disarm a single
 * `preventDefault`: the component answers Radix's own cancellable events, so refusing the cancellation of one
 * event type restores Radix's default for that decision and leaves the other alone.
 */
const ignoreCancellationOf = (type) => (page) =>
  page.addInitScript((ignored) => {
    const prevent = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function () {
      if (this.type !== ignored) prevent.call(this);
    };
  }, type);
const CONTROLS = {
  "swallowed press (the scrim keeps the pointer)": {
    apply: (page) => page.addStyleTag({ content: "html body [data-state=closed].bg-scrim { pointer-events: auto !important; }" }),
    breaks: ["the press reaches the control", "and keeps its focus", "the trigger reopens it", "and it stays open", "with focus inside", "every interruption reopens it", "a press elsewhere, then on the trigger, reopens it"],
  },
  "second dismissal (the press still dismisses)": {
    before: ignoreCancellationOf("dismissableLayer.pointerDownOutside"),
    breaks: ["and it stays open", "with focus inside", "every interruption reopens it", "a press elsewhere, then on the trigger, reopens it"],
  },
  "stolen focus (unmounting returns it to the trigger)": {
    before: ignoreCancellationOf("focusScope.autoFocusOnUnmount"),
    breaks: ["and keeps its focus"],
  },
};

const storybook = await serveStatic(staticDir);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });

async function openSurface(c, { motion: reducedMotion, dir }, control) {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion });
  const page = await ctx.newPage();
  await page.route((url) => !url.href.startsWith(storybook.base) && !url.href.startsWith("data:"), (route) => route.abort());
  await control?.before?.(page);
  await page.goto(`${storybook.base}/iframe.html?id=${storyId(c.slug, "Default")}&viewMode=story`, { waitUntil: "load" });
  const trigger = page.locator("#storybook-root").getByRole("button", { name: c.trigger, exact: true });
  await trigger.waitFor({ state: "visible", timeout: 20000 });
  await trigger.evaluate((el, direction) => {
    document.documentElement.dir = direction;
    el.setAttribute("data-kx-trigger", "");
    // An unrelated control, clear of both panels: the top-left corner.
    const other = document.createElement("button");
    other.textContent = "Other control";
    other.setAttribute("data-kx-other", "");
    other.style.cssText = "position:fixed;left:8px;top:8px";
    other.addEventListener("click", () => (other.dataset.clicks = String(Number(other.dataset.clicks ?? 0) + 1)));
    document.querySelector("#storybook-root").append(other);
  }, dir);
  await control?.apply?.(page);
  // Measured while nothing covers them: a modal surface hides the page from role queries and from hit tests.
  const centre = async (sel) => {
    const b = await page.locator(sel).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const points = { trigger: await centre("[data-kx-trigger]"), other: await centre("[data-kx-other]") };
  await page.mouse.click(...points.trigger);
  await page.waitForTimeout(SETTLE);
  return { ctx, page, points };
}

const read = (page) =>
  page.evaluate((sel) => {
    const surface = document.querySelector(sel);
    const active = document.activeElement;
    return {
      state: surface?.dataset.state ?? "unmounted",
      clicks: Number(document.querySelector("[data-kx-other]").dataset.clicks ?? 0),
      inside: !!surface?.contains(active),
      focus: active.hasAttribute("data-kx-other") ? "other" : active.hasAttribute("data-kx-trigger") ? "trigger" : active.tagName,
    };
  }, SURFACE);

/** Close with Escape and hold the surface in its exit until `release`. */
async function holdExit(page) {
  const style = await page.addStyleTag({ content: "[data-state=closed] { animation-play-state: paused !important; }" });
  await page.keyboard.press("Escape");
  await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.state !== "open", SURFACE);
  return async () => {
    await style.evaluate((el) => el.remove());
    await page.waitForTimeout(SETTLE);
  };
}

async function measure(c, setting, control) {
  const rows = [];
  const row = (label, ok, detail) => rows.push({ label, ok, detail });
  const show = (r) => `${r.state}, focus on ${r.inside ? "the surface" : r.focus}, ${r.clicks} click(s)`;

  // An unrelated control, pressed mid-exit.
  {
    const { ctx, page, points } = await openSurface(c, setting, control);
    await page.mouse.click(...points.other);
    const shielded = await read(page);
    row("an open surface still shields the page", shielded.clicks === 0, show(shielded));
    await page.waitForTimeout(SETTLE);
    await page.mouse.click(...points.trigger);
    await page.waitForTimeout(SETTLE);
    const release = await holdExit(page);
    row("the other control is pressed during the exit", (await read(page)).state === "closed", (await read(page)).state);
    await page.mouse.click(...points.other);
    const pressed = await read(page);
    row("the press reaches the control", pressed.clicks === 1, show(pressed));
    await release();
    const after = await read(page);
    row("and keeps its focus", after.state === "unmounted" && after.focus === "other", show(after));
    await ctx.close();
  }

  // The surface's own trigger, pressed mid-exit.
  {
    const { ctx, page, points } = await openSurface(c, setting, control);
    const release = await holdExit(page);
    row("the trigger is pressed during the exit", (await read(page)).state === "closed", (await read(page)).state);
    await page.evaluate((sel) => {
      window.__states = [];
      const surface = document.querySelector(sel);
      new MutationObserver(() => window.__states.push(surface.dataset.state)).observe(surface, { attributes: true, attributeFilter: ["data-state"] });
    }, SURFACE);
    await page.mouse.click(...points.trigger);
    await release();
    const states = await page.evaluate(() => window.__states);
    const after = await read(page);
    row("the trigger reopens it", states[0] === "open", states.join(" → ") || "no change");
    row("and it stays open", after.state === "open" && states.length === 1, show(after));
    row("with focus inside", after.state === "open" && after.inside, show(after));
    await ctx.close();
  }

  // Interrupted again and again, each press inside its own held exit.
  {
    const { ctx, page, points } = await openSurface(c, setting, control);
    const seen = [];
    for (let i = 0; i < 4; i += 1) {
      const release = await holdExit(page);
      const closing = (await read(page)).state;
      await page.mouse.click(...points.trigger);
      await release();
      const r = await read(page);
      seen.push(`${closing} → ${r.state}${r.inside ? ", focus inside" : ""}`);
      if (r.state !== "open") break;
    }
    row("every interruption reopens it", seen.length === 4 && seen.every((s) => s === "closed → open, focus inside"), seen.join("; "));
    await ctx.close();
  }

  // Retargeted: the reader presses something else, then the trigger, within one exit. Then a plain Escape.
  {
    const { ctx, page, points } = await openSurface(c, setting, control);
    const release = await holdExit(page);
    await page.mouse.click(...points.other);
    await page.mouse.click(...points.trigger);
    await release();
    const reopened = await read(page);
    row("a press elsewhere, then on the trigger, reopens it", reopened.state === "open" && reopened.inside && reopened.clicks === 1, show(reopened));
    if (reopened.state === "open") await page.keyboard.press("Escape");
    await page.waitForTimeout(SETTLE);
    const after = await read(page);
    row("and Escape then closes it, back to the trigger", after.state === "unmounted" && after.focus === "trigger", show(after));
    await ctx.close();
  }

  // No press at all: Radix's own focus return is untouched.
  {
    const { ctx, page } = await openSurface(c, setting, control);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(SETTLE);
    const after = await read(page);
    row("an undisturbed close returns focus to the trigger", after.state === "unmounted" && after.focus === "trigger", show(after));
    await ctx.close();
  }
  return rows;
}

const failures = [];
const print = (ok, label, detail) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${label.padEnd(58)} ${detail}`);
  if (!ok) failures.push(`${label}: ${detail}`);
};
const SETTINGS = [
  { name: "motion", motion: "no-preference", dir: "ltr" },
  { name: "reduced motion", motion: "reduce", dir: "ltr" },
  { name: "right-to-left", motion: "no-preference", dir: "rtl" },
];
const arms = CASES.flatMap((c) => SETTINGS.map((setting) => ({ c, setting })));
const title = ({ c, setting }) => `${c.slug}, ${setting.name}`;

if (!process.argv.includes("--negative-controls")) {
  const results = await Promise.all(arms.map((a) => measure(a.c, a.setting)));
  results.forEach((rows, i) => {
    console.log(`\n${title(arms[i])}`);
    for (const r of rows) print(r.ok, `${arms[i].c.slug}: ${r.label}`, r.detail);
  });
} else {
  for (const [name, control] of Object.entries(CONTROLS)) {
    const results = await Promise.all(arms.map((a) => measure(a.c, a.setting, control)));
    console.log(`\n${name} — restored in the page`);
    results.forEach((rows, i) => {
      const failed = rows.filter((r) => !r.ok).map((r) => r.label);
      print(failed.join() === control.breaks.join(), `${title(arms[i])}: fails on exactly its own rows`, failed.join("; ") || "nothing failed");
    });
  }
}

await browser.close();
storybook.close();
if (failures.length) {
  console.error(`\n✗ react-closing-press: ${failures.length} failure(s)\n` + failures.map((f) => `  ${f}`).join("\n"));
  process.exit(1);
}
console.log("\nreact-closing-press ok");
