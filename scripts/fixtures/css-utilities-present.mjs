// Asserts that the running dev server's CSS actually contains a rule for each utility class named on
// the command line. The integration environment needs this because Tailwind's content globs in
// apps/web/tailwind.config.ts point at `../../packages/ui/src`, a path that does NOT follow the
// workspace link: a patched component's markup can carry a new utility while no rule for it was ever
// generated. Nothing paints, every case fails, and the run looks like the fix not working.
import { chromium } from "playwright";

const [url, ...tokens] = process.argv.slice(2);
if (!url || !tokens.length) { console.error("usage: css-utilities-present.mjs URL CLASS..."); process.exit(2); }

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
const page = await browser.newPage();
await page.goto(url, { waitUntil: "load", timeout: 120_000 });
await page.waitForTimeout(1500);

const selectors = await page.evaluate(() => {
  const out = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }   // a cross-origin sheet throws, and says nothing
    const walk = (list) => {
      for (const r of Array.from(list ?? [])) {
        if (r.selectorText) out.push(r.selectorText);
        if (r.cssRules) walk(r.cssRules);                  // @media, @supports
      }
    };
    walk(rules);
  }
  return out;
});
await browser.close();

const flat = selectors.join("\n").replace(/\\/g, "");
let missing = 0;
for (const t of tokens) {
  const present = flat.includes(t);
  if (!present) missing++;
  console.log(`${present ? "present" : "MISSING"}  ${t}`);
}
console.log(`selectors scanned: ${selectors.length}`);
process.exit(missing ? 1 : 0);
