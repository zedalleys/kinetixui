/**
 * The three development-only routes the twelve-case page suite does not cover: the /fixtures index,
 * the Create Studio preview frame and the playground stage, which is a frame document rather than a
 * page. Served, renders content, no horizontal scroll at 320/390/1440, no uncaught error.
 */
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const OUT = process.argv[2];
const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
mkdirSync(OUT, { recursive: true });
const ROUTES = ["/fixtures", "/fixtures/create-studio/preview", "/fixtures/playground/stage?component=button"];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
const out = { meta: { head: execSync("git rev-parse HEAD", { cwd: process.cwd() }).toString().trim(),
  dirtyTrackedPaths: execSync("git status --porcelain", { cwd: process.cwd() }).toString().split("\n").filter((l) => l && !l.startsWith("??")).length,
  base: BASE, at: new Date().toISOString() }, cases: [] };
const record = (name, pass, detail) => { out.cases.push({ name, pass, detail }); console.log(pass ? "PASS" : "FAIL", name, JSON.stringify(detail)); };
for (const route of ROUTES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const res = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  record(`${route} — served`, res.status() === 200, { status: res.status() });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    record(`${route} — no horizontal page scroll at ${width}px`, o.scrollWidth <= o.clientWidth + 1, o);
  }
  const body = await page.evaluate(() => (document.body.innerText || "").trim().length);
  record(`${route} — renders content`, body > 0, { innerTextLength: body });
  record(`${route} — no uncaught page error`, errors.length === 0, { errors });
  await page.screenshot({ path: `${OUT}/${route.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "index"}.png`, fullPage: false });
  await page.close();
}
writeFileSync(`${OUT}/results.json`, JSON.stringify({ ...out, summary: { total: out.cases.length, passed: out.cases.filter((c) => c.pass).length, failed: out.cases.filter((c) => !c.pass).length } }, null, 2));
console.log(JSON.stringify({ total: out.cases.length, passed: out.cases.filter((c) => c.pass).length }));
await browser.close();
