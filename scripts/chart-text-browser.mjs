/**
 * chart-text-browser.mjs — is every text a chart paints readable, on the Recharts we lock and the one a new install gets?
 *
 *   pnpm build:tokens
 *   node scripts/chart-text-browser.mjs --recharts 3.10.1=<folder> --recharts 3.11.3=<folder> [--out <file.json>]
 *
 * Recharts colours its own text, and what it writes changed between those two versions. A check on the locked version
 * alone cannot see that. Both are required, each folder must hold exactly the version named for it, and nothing is
 * installed or downloaded here. `scripts/fixtures/ui-size-graphs` or any folder with an npm install can supply them.
 *
 * For every text in `fixtures/chart-text/page.jsx`, in light and dark:
 *   ink         the computed fill or colour, blended with its opacity; a pixel that colour must really be there
 *   background  the pixels behind the text, read with the text made transparent
 *   d- scenes   4.5:1 at least, whatever colour Recharts or the theme chose
 *   a- scenes   the colour the app asked for, unchanged
 *   s- scenes   text Recharts paints in the series' colour or on it, and its own white tooltip. No text colour of ours is right for every series
 *               colour, so these are listed as KNOWN and do not fail. One that is readable everywhere fails, so that it
 *               is moved to d-. ChartLegendContent, ChartTooltipContent, or a `fill` on `label`, is readable today
 * A scene with no text, a missing scene or a page error is a failure, so an empty page cannot pass.
 *
 * Limits: an app that asks for exactly Recharts' own default colour is indistinguishable from no choice. Treemap,
 * Funnel and Sankey text is not measured. This does not run in CI, which has only the locked version.
 *
 * Env: BROWSERS=chromium,webkit (default). `--chart <file>` measures another chart.tsx, for a control.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as playwright from "playwright";
import { contrast, decode } from "./visual-harness.mjs";

const REQUIRED = ["3.10.1", "3.11.3"];
const APP_INK = [122, 31, 162];
const MINIMUM = 4.5;

const root = fileURLToPath(new URL("..", import.meta.url));
const ui = join(root, "packages/ui");
const page = join(root, "scripts/fixtures/chart-text/page.jsx");
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const stop = (message) => {
  console.error(`chart-text: ${message}`);
  process.exit(2);
};

const folders = new Map(args.flatMap((a, i) => (args[i - 1] === "--recharts" ? [a.split(/=(.*)/s).slice(0, 2)] : [])));
for (const version of REQUIRED) {
  const folder = folders.get(version);
  if (!folder) stop(`pass --recharts ${version}=<folder>. Both ${REQUIRED.join(" and ")} are required.`);
  let found;
  try {
    found = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  } catch {
    stop(`no package at ${folder}`);
  }
  if (found.name !== "recharts" || found.version !== version) stop(`${folder} holds ${found.name} ${found.version}, not recharts ${version}`);
}
const expected = [...readFileSync(page, "utf8").matchAll(/<Scene id="([^"]+)"/g)].map((m) => m[1]);
if (!expected.some((id) => id.startsWith("d-")) || !expected.some((id) => id.startsWith("a-"))) stop("the fixture has no scenes");

const chart = resolve(option("--chart") ?? join(ui, "src/components/chart.tsx"));
const fromUi = createRequire(join(ui, "package.json"));
const { build } = createRequire(fromUi.resolve("tsup"))("esbuild");
const tailwindcss = fromUi("tailwindcss");
const postcss = createRequire(fromUi.resolve("tailwindcss"))("postcss");
const preset = fromUi("tailwindcss/loadConfig")(join(ui, "tailwind.config.ts"));
const dir = mkdtempSync(join(tmpdir(), "chart-text-"));

async function bundle(version) {
  const modules = join(ui, "node_modules");
  const js = await build({
    entryPoints: [page], bundle: true, write: false, format: "iife", target: "es2022", jsx: "automatic", logLevel: "error",
    nodePaths: [modules], define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@chart": chart, recharts: join(resolve(folders.get(version)), "es6/index.js"), react: join(modules, "react"), "react-dom": join(modules, "react-dom") },
  });
  const { css } = await postcss([tailwindcss({ presets: [preset], content: [chart, page] })]).process("@tailwind base;@tailwind components;@tailwind utilities;", { from: undefined });
  const tokens = ["globals", "extras", "globals.dark"].map((f) => readFileSync(join(root, `packages/tokens/dist/web/${f}.css`), "utf8")).join("\n");
  const file = join(dir, `${version}.html`);
  writeFileSync(file, `<!doctype html><html lang="en"><meta charset="utf-8"><style>${tokens}\n${css}</style><body class="bg-background text-foreground"><div id="root"></div><script>${js.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`);
  return pathToFileURL(file).href;
}

/** Every visible element that holds text of its own. Runs in the page. */
function collect() {
  const seen = [];
  for (const scene of document.querySelectorAll("[data-scene]")) {
    for (const el of scene.querySelectorAll("*")) {
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim();
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!text || el.closest("style, title, desc, .sr-only") || style.visibility === "hidden" || box.width < 1) continue;
      const svg = el instanceof SVGElement;
      let alpha = svg ? Number(style.fillOpacity) : 1;
      for (let at = el; at && at !== scene; at = at.parentElement) alpha *= Number(getComputedStyle(at).opacity);
      seen.push({ scene: scene.id, text, ink: svg ? style.fill : style.color, alpha, box: [box.left + scrollX, box.top + scrollY, box.right + scrollX, box.bottom + scrollY], el });
    }
  }
  window.__texts = seen.map((s) => s.el);
  return seen.map(({ el, ...rest }) => rest);
}
function hideText() {
  for (const el of window.__texts) {
    for (const property of ["fill", "color", "stroke"]) el.style.setProperty(property, "transparent", "important");
    el.style.setProperty("transition", "none", "important");
  }
}

const SCALE = 3;
/** The pixels of one box, as [colour, share], most common first. */
function colours({ w: width, h: height, data }, [left, top, right, bottom]) {
  const count = new Map();
  let total = 0;
  for (let y = Math.max(0, Math.floor(top * SCALE)); y < Math.min(height, Math.ceil(bottom * SCALE)); y++) {
    for (let x = Math.max(0, Math.floor(left * SCALE)); x < Math.min(width, Math.ceil(right * SCALE)); x++) {
      const i = (y * width + x) * 4;
      const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      count.set(key, (count.get(key) ?? 0) + 1);
      total++;
    }
  }
  return [...count].map(([key, n]) => [[key >> 16, (key >> 8) & 255, key & 255], n / total]).sort((a, b) => b[1] - a[1]);
}
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

const rows = [];
for (const engine of (process.env.BROWSERS ?? "chromium,webkit").split(",")) {
  const browser = await playwright[engine].launch(engine === "chromium" && process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  for (const version of REQUIRED) {
    const url = await bundle(version);
    for (const theme of ["light", "dark"]) {
      const tab = await browser.newPage({ viewport: { width: 460, height: 900 }, deviceScaleFactor: SCALE });
      const errors = [];
      tab.on("pageerror", (error) => errors.push(String(error)));
      await tab.goto(url);
      await tab.evaluate((t) => { document.documentElement.classList.toggle("dark", t === "dark"); document.documentElement.dataset.theme = t; }, theme);
      await tab.waitForTimeout(500);
      const texts = await tab.evaluate(collect);
      // scene by scene: one picture of the whole page is taller than WebKit paints
      const boxes = await tab.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-scene]")].map((s) => { const b = s.getBoundingClientRect(); return [s.id, [b.left + scrollX, b.top + scrollY]]; })));
      const shoot = async () => Object.fromEntries(await Promise.all(Object.keys(boxes).map(async (id) => [id, await tab.locator(`#${id}`).screenshot()])));
      const shown = await shoot();
      await tab.evaluate(hideText);
      const hidden = await shoot();
      await tab.close();
      for (const id of expected) {
        const at = { engine, recharts: version, theme, scene: id };
        const own = texts.filter((t) => t.scene === id);
        if (!own.length || errors.length) {
          rows.push({ ...at, labels: own.length, pass: false, why: errors[0] ?? "no text" });
          continue;
        }
        const [before, behind] = [decode(shown[id]), decode(hidden[id])];
        const measured = own.map((t) => {
          const box = t.box.map((v, i) => v - boxes[id][i % 2]);
          const ink = t.ink.match(/[\d.]+/g).map(Number);
          const alpha = t.alpha * (ink[3] ?? 1);
          const grounds = colours(behind, box).filter(([, share], i) => i === 0 || share >= 0.2).map(([c]) => c);
          const readings = grounds.map((ground) => {
            const painted = ink.slice(0, 3).map((v, i) => Math.round(v * alpha + ground[i] * (1 - alpha)));
            return { painted, ground, ratio: contrast(painted, ground) };
          });
          if (!readings.length) return { text: t.text, ink: ink.slice(0, 3), background: null, contrast: 0, seen: false };
          const worst = readings.sort((a, b) => a.ratio - b.ratio)[0];
          const seen = colours(before, box).some(([c]) => readings.some((r) => far(c, r.painted) <= 24));
          return { text: t.text, ink: worst.painted, background: worst.ground, contrast: +worst.ratio.toFixed(2), seen };
        });
        const bad = measured.filter((m) => !m.seen || (id.startsWith("a-") ? far(m.ink, APP_INK) > 1 : m.contrast < MINIMUM));
        rows.push({ ...at, labels: own.length, lowest: Math.min(...measured.map((m) => m.contrast)), pass: !bad.length, measured });
      }
    }
  }
  await browser.close();
}

if (option("--out")) writeFileSync(option("--out"), JSON.stringify(rows, null, 1) + "\n");
const series = (r) => r.scene.startsWith("s-") && r.measured?.every((m) => m.seen);
const failed = rows.filter((r) => !r.pass && !series(r));
const known = rows.filter((r) => !r.pass && series(r));
for (const id of expected.filter((id) => id.startsWith("s-"))) {
  if (!rows.some((r) => r.scene === id && !r.pass)) failed.push({ engine: "all", recharts: "both", theme: "both", scene: id, labels: 0, why: "readable everywhere now, so rename it to d-" });
  else console.log(`  KNOWN ${id}: lowest ${Math.min(...known.filter((r) => r.scene === id).map((r) => r.lowest))}:1`);
}
for (const r of failed) {
  const worst = r.measured?.filter((m) => !m.seen || r.scene.startsWith("a-") || m.contrast < MINIMUM).sort((a, b) => a.contrast - b.contrast)[0];
  console.log(`  ✗ ${r.engine} ${r.recharts} ${r.theme} ${r.scene} (${r.labels} texts): ${r.why ?? `"${worst.text}" ${worst.ink} on ${worst.background}, ${worst.contrast}:1${worst.seen ? "" : ", ink not found in the picture"}`}`);
}
console.log(`chart-text: ${rows.length} scenes, ${rows.reduce((n, r) => n + r.labels, 0)} texts, ${known.length} known, ${failed.length} failed`);
process.exitCode = failed.length ? 1 : 0;
