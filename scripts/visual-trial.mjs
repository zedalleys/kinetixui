/**
 * visual-trial.mjs: a measurement, not a gate. It answers the two open questions in the VERIFY-1 definition of
 * `visual` evidence: what capturing React stories costs on a CI runner, and whether two runners draw the same pixels.
 *
 *   node scripts/visual-trial.mjs capture --out DIR    capture the cells, repeat them, run two controls
 *   node scripts/visual-trial.mjs compare A B          compare two capture folders
 *
 * It stores no reference image, writes nothing to verification.json and earns no level: `visual` stays 0. Capture
 * fails only when the harness itself is wrong (a story did not render, the theme did not apply, or a control
 * changed nothing or everything it should not). A pixel difference between repeats or runners is the finding, so it
 * is reported and does not fail.
 *
 * Pixels are compared after decoding. PNG bytes can differ while the picture is the same.
 */
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { decode, serveStatic } from "./visual-harness.mjs";

const STORIES = 40;
const THEMES = ["light", "dark"];
const REPEATS = 3;
const WORKERS = 4;
const VIEWPORT = { width: 390, height: 700 };
const CONTROLS = {
  "button radius": "button { border-radius: 3px !important; }",
  "letter spacing +0.2px": "* { letter-spacing: 0.2px !important; }",
};

const sha = (b) => createHash("sha256").update(b).digest("hex");
const say = (line) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
};

/** How many pixels differ, and by how much at most, between two PNGs of one cell. */
export function pixelDifference(a, b) {
  const [x, y] = [decode(a), decode(b)];
  if (x.w !== y.w || x.h !== y.h) return { pixels: Math.max(x.w * x.h, y.w * y.h), largest: 255, resized: true };
  let pixels = 0;
  let largest = 0;
  for (let i = 0; i < x.w * x.h; i++) {
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(x.data[i * 4 + c] - y.data[i * 4 + c]));
    if (d) pixels++;
    largest = Math.max(largest, d);
  }
  return { pixels, largest, resized: false };
}

const changed = (a, b) => Object.keys(a).filter((k) => a[k].pixels !== b[k].pixels);

async function capture(out) {
  const { chromium } = await import("playwright");
  const dir = fileURLToPath(new URL("../apps/docs/storybook-static", import.meta.url));
  const entries = Object.values(JSON.parse(readFileSync(join(dir, "index.json"), "utf8")).entries).filter((e) => e.type === "story");
  // the first story of each group, in index order, so both runners take the same cells
  const first = [...new Map([...entries].reverse().map((e) => [e.title, e])).values()].reverse().slice(0, STORIES);
  const { base, close } = await serveStatic(dir);
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
  const problems = [];
  mkdirSync(out, { recursive: true });

  async function pass({ css, save }) {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, reducedMotion: "reduce" });
    await context.route("**/*", (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
    const cells = {};
    await Promise.all(
      Array.from({ length: WORKERS }, async (_, w) => {
        const page = await context.newPage();
        for (let i = w; i < first.length; i += WORKERS) {
          for (const theme of THEMES) {
            const cell = `${first[i].id}|${theme}`;
            await page.goto(`${base}/iframe.html?id=${first[i].id}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
            await page
              .waitForFunction(() => document.querySelector("#storybook-root")?.childElementCount > 0 || document.querySelector("[role=dialog]"), null, { timeout: 10_000 })
              .catch(() => problems.push(`${cell}: did not render`));
            // Storybook applies the theme in an effect, so wait for it: a cell taken too early is a light picture named dark
            await page
              .waitForFunction((dark) => document.documentElement.classList.contains("dark") === dark, theme === "dark", { timeout: 10_000 })
              .catch(() => problems.push(`${cell}: the theme did not apply`));
            if (css) await page.addStyleTag({ content: css });
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(150);
            const png = await page.screenshot({ animations: "disabled", caret: "hide" });
            const { w: width, h, data } = decode(png);
            cells[cell] = { file: sha(png), pixels: sha(Buffer.concat([Buffer.from(`${width}x${h}:`), Buffer.from(data)])) };
            if (save) writeFileSync(join(out, `${cell.replaceAll("|", "--")}.png`), png);
          }
        }
        await page.close();
      }),
    );
    await context.close();
    return Object.fromEntries(Object.entries(cells).sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  const started = Date.now();
  const runs = [];
  for (let n = 0; n < REPEATS; n++) runs.push(await pass({ save: n === 0 }));
  const ms = Date.now() - started;
  const cells = Object.keys(runs[0]);
  const unstable = cells.filter((c) => new Set(runs.map((r) => r[c].pixels)).size > 1);
  const sameThemes = cells.filter((c) => c.endsWith("|dark") && runs[0][c].pixels === runs[0][c.replace("|dark", "|light")].pixels);
  const controls = {};
  for (const [name, css] of Object.entries(CONTROLS)) controls[name] = changed(runs[0], await pass({ css }));
  const version = browser.version();
  await browser.close();
  close();

  // The shape control must stay local and the text control must reach further, or the harness proves nothing.
  const [shape, text] = Object.values(controls).map((c) => c.length);
  if (cells.length !== STORIES * THEMES.length) problems.push(`captured ${cells.length} cells, expected ${STORIES * THEMES.length}`);
  if (shape === 0 || shape === cells.length) problems.push(`the button radius control changed ${shape} of ${cells.length} cells`);
  if (text <= shape) problems.push(`the letter spacing control changed ${text} cells, not more than the ${shape} of the button radius`);
  if (sameThemes.length > STORIES / 2) problems.push(`${sameThemes.length} stories look identical in light and dark`);

  const result = { chromium: version, runner: process.env.ImageVersion ?? null, storyGroups: new Set(entries.map((e) => e.title)).size, ms, msPerCell: Math.round(ms / (cells.length * REPEATS)), unstable, sameThemes, controls, problems, cells: runs[0] };
  writeFileSync(join(out, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
  say(`### Capture\n`);
  say(`| Measure | Result |\n| --- | --- |`);
  say(`| Chromium, runner image | ${version}, ${result.runner ?? "local"} |`);
  say(`| Cells | ${cells.length} of ${result.storyGroups * THEMES.length} possible (one story per group, ${THEMES.length} themes) |`);
  say(`| Changed across ${REPEATS} repeats | ${unstable.length} |`);
  for (const [name, c] of Object.entries(controls)) say(`| Changed by the ${name} control | ${c.length} |`);
  say(`| Identical in light and dark | ${sameThemes.length}${sameThemes.length ? `: ${sameThemes.map((c) => c.replace("|dark", "")).join(", ")}` : ""} |`);
  say(`| Capture time | ${(ms / 1000).toFixed(1)} s for ${REPEATS} repeats, ${result.msPerCell} ms a cell |`);
  if (unstable.length) say(`\nUnstable: ${unstable.join(", ")}`);
  if (problems.length) {
    say(`\nHarness problems:\n${problems.map((p) => `- ${p}`).join("\n")}`);
    process.exit(1);
  }
}

function compare(a, b) {
  const [x, y] = [a, b].map((d) => JSON.parse(readFileSync(join(d, "result.json"), "utf8")));
  const names = Object.keys(x.cells);
  if (!names.length || names.join() !== Object.keys(y.cells).join()) throw new Error("the two runners captured different cells");
  const moved = changed(x.cells, y.cells);
  const bytes = names.filter((c) => x.cells[c].file !== y.cells[c].file);
  say(`### Two runners\n`);
  say(`| Measure | Result |\n| --- | --- |`);
  say(`| Runner images | ${x.runner ?? "local"}, ${y.runner ?? "local"} |`);
  say(`| Cells with different pixels | ${moved.length} of ${names.length} |`);
  say(`| Cells with different file bytes | ${bytes.length} of ${names.length} |`);
  if (!moved.length) return;
  say(`\n| Cell | Pixels that differ | Largest channel difference |\n| --- | --- | --- |`);
  for (const c of moved) {
    const read = (d) => readFileSync(join(d, `${c.replaceAll("|", "--")}.png`));
    const d = pixelDifference(read(a), read(b));
    say(`| ${c.replaceAll("|", ", ")} | ${d.pixels}${d.resized ? " (size changed)" : ""} | ${d.largest} |`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === "capture" && rest[0] === "--out" && rest[1]) await capture(rest[1]);
  else if (mode === "compare" && rest.length === 2) compare(rest[0], rest[1]);
  else {
    console.error("usage: visual-trial.mjs capture --out DIR | compare DIR_A DIR_B");
    process.exit(2);
  }
}
