/**
 * home-systems-negative-controls.mjs — proof that the homepage hero checks in
 * `scripts/home-systems-browser.mjs` can actually fail.
 *
 * `worstTextContrast` hides the text before screenshotting what is behind it. If the
 * hide has not been painted when the shot is taken, the glyphs are in the shot and the
 * measurement reports the text against its own antialiasing: a reading near 1:1 that
 * looks exactly like a real defect. This reproduces that by skipping the hide, so the
 * signature is on record. It exits 1 if either reading stops being what it should be.
 *
 * Two more tables stood here until 2027-01-01, for the polygon hero's glow band and its
 * first view. Their subject left the homepage with the polygon, so every planted defect
 * read the same as the baseline. The gate carries its own planted defects for the R04
 * hero and must fail with each: KX_FIRSTVIEW_NC set to `artwork-to-the-end`,
 * `artwork-to-the-start` or `artwork-cut-by-fold`, and KX_HOME_NC set to `unlit-canvas`,
 * `light-on-the-copy` or `artwork-in-the-type`.
 *
 * Read-only: every mutation is a style tag in one throwaway browser context.
 * Nothing here is committed to the page.
 *
 * Usage: node scripts/home-systems-negative-controls.mjs --base http://127.0.0.1:3000
 */
import { chromium } from "playwright";

const base =
  (process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : null) ?? "http://127.0.0.1:3000";
const LEDE = "h1.kx-hero-title + p";

const luminance = (r, g, b) => {
  const f = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });

async function open(width, extraCss) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("kx-consent", "denied");
    } catch {}
  });
  const page = await context.newPage();
  await page.goto(`${base}/`, { waitUntil: "load" });
  if (extraCss) await page.addStyleTag({ content: extraCss });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { page, context };
}

/** The gate's own measurement, with the hide optionally skipped. */
async function worstLedeContrast(page, { hide }) {
  const info = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const range = document.createRange();
    range.selectNodeContents(el);
    return {
      lines: [...range.getClientRects()].map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height })),
      color: getComputedStyle(el).color,
    };
  }, LEDE);
  if (hide) {
    await page.addStyleTag({ content: `${LEDE} { visibility: hidden !important }` });
    await page.waitForFunction((sel) => getComputedStyle(document.querySelector(sel)).visibility === "hidden", LEDE);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const [r, g, b] = info.color.match(/[\d.]+/g).map(Number);
  const text = luminance(r, g, b);
  let worst = Infinity;
  for (const line of info.lines) {
    const clip = {
      x: Math.round(line.x + scroll.x) + 1,
      y: Math.round(line.y + scroll.y) + 1,
      width: Math.round(line.w) - 2,
      height: Math.round(line.h) - 2,
    };
    if (clip.width < 1 || clip.height < 1 || clip.y < 0) continue;
    const shot = (await page.screenshot({ clip, fullPage: true })).toString("base64");
    const seen = await page.evaluate(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const f = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      let min = 2;
      let max = -1;
      for (let i = 0; i < px.length; i += 4) {
        const l = 0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2]);
        if (l < min) min = l;
        if (l > max) max = l;
      }
      return { min, max };
    }, shot);
    worst = Math.min(worst, contrast(text, seen.min), contrast(text, seen.max));
  }
  return worst;
}

const rows = [];

for (const hide of [true, false]) {
  const { page, context } = await open(1440);
  const worst = await worstLedeContrast(page, { hide });
  if (worst >= 4.5 !== hide) process.exitCode = 1;
  rows.push({
    control: hide ? "baseline — the text is hidden before the shot" : "the hide is skipped (the flake)",
    measured: `${worst.toFixed(2)}:1`,
    verdict: worst >= 4.5 ? "passes the 4.5:1 assertion" : "FAILS the 4.5:1 assertion",
  });
  await context.close();
}

await browser.close();
console.table(rows);
