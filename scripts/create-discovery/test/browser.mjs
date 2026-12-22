/**
 * browser.mjs — the harness's rendered gate. Builds the harness, serves it from a throwaway static server
 * and drives it in Chromium.
 *
 *   node scripts/create-discovery/test/browser.mjs [--evidence <dir>]
 *
 * It records the browser it actually ran, because an unpinned local browser is otherwise indistinguishable
 * from a run at the repository's pin once it is in an evidence file. Nothing here claims a pinned verdict.
 *
 * Every assertion is a measurement of the rendered page: a chip's number against the grid it produces, the
 * page's scroll width at three viewports and at 200% text, the computed focus ring, the dark background, the
 * resolved writing direction, and the reduced-motion transition. A class being present is never the proof.
 */
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildAllowlist, selectEntry } from "./harness-allowlist.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const DIR = `${ROOT}.create-discovery-harness`;
const i = process.argv.indexOf("--evidence");
const EVIDENCE = i > -1 ? process.argv[i + 1] : `${ROOT}.create-discovery-harness/evidence`;
mkdirSync(EVIDENCE, { recursive: true });

execFileSync(process.execPath, [`${ROOT}scripts/create-discovery/harness/build.mjs`], { stdio: "inherit" });

/**
 * The number of entities the harness must render, read from the fixture it is built from rather than
 * typed in. A literal here was pinned at 226 and went stale the moment the 36 IoT module exports
 * arrived; derived, the assertion still says "every entity is on the page" and cannot rot.
 */
const CORPUS_SIZE = JSON.parse(readFileSync(`${ROOT}scripts/create-discovery/fixtures/corpus.fixture.json`, "utf8")).entities.length;

// The server reads only files named by an allowlist enumerated from the built harness, so no request
// value ever reaches a path expression. See `harness-allowlist.mjs` for why checking the old
// concatenated path would not have been a repair, and `server-containment.mjs` for the controls.
const ALLOW = buildAllowlist(DIR);
const server = createServer((req, res) => {
  const entry = selectEntry(ALLOW, req.url);
  if (!entry) {
    // The harness ships no favicon; Chromium asks for one anyway, and a 404 would read as a page error.
    if ((req.url || "").split("?")[0] === "/favicon.ico") res.writeHead(204).end();
    else res.writeHead(404).end("not found");
    return;
  }
  try {
    const body = readFileSync(entry.file);
    res.writeHead(200, { "content-type": entry.type });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

// ESM `import` does not honour NODE_PATH, and this container keeps playwright outside the repo tree, so
// resolve it the way CommonJS would and import the resolved file. The version is recorded below either way.
const require_ = (await import("node:module")).createRequire(import.meta.url);
const playwrightEntry = require_.resolve("playwright");
const playwrightPkg = require_("playwright/package.json");
const playwrightMod = await import(new URL(`file://${playwrightEntry}`));
const chromium = playwrightMod.chromium ?? playwrightMod.default?.chromium;
const results = [];
let failed = 0;
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === undefined ? "" : `  — ${detail}`}`);
};

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH ?? "/opt/pw-browsers/chromium";
const browser = await chromium.launch({ executablePath, args: ["--headless", "--no-sandbox"] });
const runtime = {
  playwright: playwrightPkg.version,
  browserVersion: browser.version(),
  executablePath,
  pinned: false,
  note: "Locally available browser, NOT the repository's playwright pin. Take a pinned verdict from hosted CI only.",
};
console.log(`runtime: playwright ${runtime.playwright}, browser ${runtime.browserVersion} (unpinned)`);

const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
// CLOSES NEGATIVE-CONTROL HOLE C24, before the page is ever opened.
//
// The suite and the harness are documented as using the same `engine.mjs`. That is a claim about the
// build step, and when the build stopped copying it, this gate failed with a Playwright
// `TimeoutError` waiting for readiness: exit 1, no named failure, so the runner reported a hole. A
// crash cannot say WHICH defect occurred, which is the whole reason the runner wants named failures.
//
// So the claim is a precondition with a name of its own. Comparing the bytes also catches a stale
// copy, which a mere existence check would not.
const engineHash = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const servedEngine = `${DIR}/engine.mjs`;
const sameEngine = existsSync(servedEngine) && engineHash(servedEngine) === engineHash(`${ROOT}scripts/create-discovery/engine.mjs`);
check("the harness serves the exact engine these assertions import", sameEngine, sameEngine ? `sha256 ${engineHash(servedEngine).slice(0, 12)}, identical` : existsSync(servedEngine) ? "served copy DIFFERS from the source" : "no engine.mjs was copied into the harness at all");

await page.goto(base);
await page.waitForSelector("body[data-ready='true']");

const total = () => page.evaluate(() => Number(document.body.dataset.total));
const shownCount = () => page.textContent("#result-count");
const cards = () => page.locator("#result-list > li").count();

check("the harness renders with no page or console error", errors.length === 0, errors.join(" | ") || "none");
check("the unfiltered view shows no empty explanation line", (await page.locator("#result-list .why").count()) === 0, `${await page.locator("#result-list .why").count()} explanation lines with nothing to explain`);
check("the whole corpus is the default view", (await total()) === CORPUS_SIZE && (await cards()) === CORPUS_SIZE, `${await total()} / ${await cards()} cards, fixture has ${CORPUS_SIZE}`);

/* ---- the defect this harness exists to not repeat: a chip's number must be the grid it produces ---- */
const chipProbe = async (facet, label) => {
  const box = page.locator(`fieldset[data-facet="${facet}"] .facet-option`, { hasText: label }).first();
  const badge = await box.locator(".kx-badge").first().textContent();
  await box.locator("input").check();
  const after = await cards();
  const got = Number(badge);
  await box.locator("input").uncheck();
  return { got, after };
};
await page.locator('fieldset[data-facet="industry"] .facet-option', { hasText: "Commerce" }).first().locator("input").check();
check("a filtered result explains itself", (await page.locator("#result-list > li").first().locator(".why").textContent()).includes("Commerce"));
await page.locator("#clear-all").click();
for (const [facet, label] of [["industry", "Commerce"], ["industry", "IoT"], ["kind", "Block"], ["platform", "Angular"]]) {
  const { got, after } = await chipProbe(facet, label);
  check(`chip ${facet}/${label} promises exactly what it delivers`, got === after, `chip ${got}, grid ${after}`);
}
// And from a narrowed state, where a corpus-total count and a correct count disagree.
await page.locator('fieldset[data-facet="kind"] .facet-option', { hasText: "Block" }).first().locator("input").check();
{
  const { got, after } = await chipProbe("industry", "Commerce");
  check("a chip's number stays correct with another filter already applied", got === after, `chip ${got}, grid ${after}`);
}
await page.locator("#clear-all").click();
check("clear all restores the full corpus", (await total()) === CORPUS_SIZE, await shownCount());

/* ---- honest zero result, and recovery that works ----
   A facet-only empty view is UNREACHABLE by clicking, on purpose: a chip whose count is 0 is disabled, and
   that is asserted below. So the zero state is reached the way a reader actually reaches it — a keyword over
   a narrowed view — which is also the combination the engine's relaxation list was written for. */
await page.locator('fieldset[data-facet="industry"] .facet-option', { hasText: "Healthcare" }).first().locator("input").check();
check("a zero-count chip cannot be clicked into an empty view", await page.locator('fieldset[data-facet="platform"] input:disabled').count() === 5, `${await page.locator('fieldset[data-facet="platform"] input:disabled').count()} of 5 platform chips disabled under Healthcare`);
await page.locator("#q").fill("carousel");
check("a keyword that matches nothing in the narrowed view reports no results", (await total()) === 0, await shownCount());
const recovery = await page.locator("#recovery button").allTextContents();
check("zero results offer a recovery per droppable constraint", recovery.length >= 2, recovery.join(" | "));
const promised = Number(recovery[0].match(/(\d+) result/)?.[1]);
await page.locator("#recovery button").first().click();
check("taking the first recovery delivers the number it promised", (await total()) === promised, `promised ${promised}, got ${await total()}`);
await page.locator("#clear-all").click();
check("clear all also clears the search field", (await total()) === CORPUS_SIZE && (await page.inputValue("#q")) === "", `${await total()} results, q="${await page.inputValue("#q")}"`);

/* ---- a platform a result does not carry is an explicit absence ---- */
await page.locator("#q").fill("appointment");
// Select the proposal card by what makes it one, not by its rank. Taking `.first()` worked only while
// no implemented entry matched "appointment"; with the purpose vocabulary the top result is
// time-slot-picker, which is the correct answer and is not a proposal. The assertion below is about how
// a proposal renders, so it has to find a proposal.
const proposedCard = page.locator("#result-list > li").filter({ hasText: "A roadmap proposal" }).first();
check("the search still surfaces a proposal alongside what is built", (await page.locator("#result-list > li").filter({ hasText: "A roadmap proposal" }).count()) > 0, `${await page.locator("#result-list > li").filter({ hasText: "A roadmap proposal" }).count()} proposal cards`);
check("a proposal says it is a proposal and names every platform as unavailable", (await proposedCard.locator(".platforms li.absent").count()) === 5, `${await proposedCard.locator(".platforms li.absent").count()} of 5 marked absent`);
check("a proposal spells out that nothing is built or published for it", (await proposedCard.textContent()).includes("Nothing is implemented, built, published or verified"));
await page.locator("#clear-all").click();

/* ---- keyboard. Reload first: tab order is a property of the page, not of where the last click left focus. ---- */
await page.reload();
await page.waitForSelector("body[data-ready='true']");
await page.keyboard.press("Tab");
const first = await page.evaluate(() => document.activeElement?.className ?? "");
check("the first tab stop is the skip link", first.includes("skip"), first);
// The skip link slides in over 150ms, so reading its computed style immediately reads the start of the
// transition and reports it as still hidden. Wait for the animation to settle, then measure the final state.
await page.waitForFunction(() => !getComputedStyle(document.querySelector(".skip")).insetBlockStart.startsWith("-"), null, { timeout: 2000 }).catch(() => {});
const skip = await page.evaluate(() => {
  const a = document.querySelector(".skip");
  const probe = document.createElement("div");
  probe.style.boxShadow = "var(--shadow-focus)";
  document.body.append(probe);
  const tokenRing = getComputedStyle(probe).boxShadow;
  probe.remove();
  return { top: getComputedStyle(a).insetBlockStart, ring: getComputedStyle(a).outlineWidth, shadow: getComputedStyle(a).boxShadow, tokenRing };
});
check("the skip link becomes visible when focused", !skip.top.startsWith("-"), JSON.stringify(skip.top));
// A user-agent outline would also be "visible"; the ring asserted here is the product's own --shadow-focus.
check("the focused control paints the product's focus ring, not a user-agent outline", skip.shadow !== "none" && skip.shadow === skip.tokenRing, JSON.stringify(skip));

await page.locator('fieldset[data-facet="industry"] .facet-option input').first().focus();
const focusedId = await page.evaluate(() => document.activeElement.id);
await page.keyboard.press("Space");
check("space toggles a facet", (await total()) < CORPUS_SIZE, `${await total()} results`);
check("focus survives the re-render that follows", (await page.evaluate(() => document.activeElement.id)) === focusedId, await page.evaluate(() => document.activeElement.id));
await page.locator("#clear-all").click();

/* ---- a chip that would empty the view is disabled rather than offered ---- */
await page.locator('fieldset[data-facet="kind"] .facet-option', { hasText: "Block" }).first().locator("input").check();
const disabled = await page.locator('fieldset[data-facet="componentCategory"] input:disabled').count();
check("the facet control carries the harness's own class, never the component's", await page.locator("fieldset.facet input.kx-checkbox").count() === 0 && await page.locator("fieldset.facet input.chip-box").count() > 0);
check("options that cannot match are disabled, not silently dead", disabled > 0, `${disabled} disabled`);
await page.locator("#clear-all").click();

/* ---- dark, RTL, reduced motion, viewports, 200% text ---- */
const bg = async () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const light = await bg();
await page.locator("#toggle-theme").click();
const dark = await bg();
check("dark mode repaints from the token sheet", light !== dark, `${light} → ${dark}`);
await page.screenshot({ path: `${EVIDENCE}/dark-1280.png`, fullPage: false });
await page.locator("#toggle-theme").click();

await page.locator("#toggle-dir").click();
const rtl = await page.evaluate(() => {
  const a = document.querySelector(".skip");
  return { dir: getComputedStyle(document.body).direction, left: a.getBoundingClientRect().left, width: innerWidth };
});
check("RTL resolves to a right-to-left writing mode", rtl.dir === "rtl", rtl.dir);
check("the skip link follows the writing direction rather than a physical edge", rtl.left > rtl.width / 2, `left ${Math.round(rtl.left)} of ${rtl.width}`);

/* ---- an Arabic purpose query, in the RTL view it belongs in ---- */
// The point of the Arabic half of the vocabulary, rendered. This query ("sensor readings in the field")
// returned the ENTIRE corpus before Arabic tokenised at all, so a result set that is both non-empty and
// smaller than the corpus is the measurement that matters.
await page.locator("#q").fill("قراءات المستشعرات في الحقل");
const arTotal = await total();
// Tolerant read: in strict mode this query returns nothing and `textContent()` on an absent node
// times out and throws, which exits the gate with no named FAIL at all. A control that puts the
// harness back into strict mode then reports a hole rather than the failure it actually caused.
const arTop = (await page.locator("#result-list > li").first().textContent({ timeout: 2000 }).catch(() => "")) ?? "";
check("an Arabic purpose query returns a narrowed, relevant result set", arTotal > 0 && arTotal < CORPUS_SIZE && /Telemetry/.test(arTop), `${arTotal} results, top mentions ${/Telemetry/.test(arTop) ? "Telemetry" : "something else"}`);
const arScroll = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
check("Arabic results do not overflow the page in the RTL view", arScroll <= 0, `${Math.max(0, arScroll)}px overflow`);
await page.screenshot({ path: `${EVIDENCE}/rtl-arabic-1280.png` });
// A module export is implemented and shipped and is NOT a catalogue entry. The badge said "in the
// catalogue" over an @kinetixui/iot export until the rendered screenshot was read — no assertion
// caught it, because none of them read that badge.
const iotBadges = await page.locator("#result-list > li").first().locator(".kx-badge").allTextContents();
check("a module export says where it actually ships, not that it is in the catalogue", iotBadges.includes("in @kinetixui/iot") && !iotBadges.includes("in the catalogue"), iotBadges.join(" | "));

/* ---- the loosening a purpose query buys is shown, not hidden ---- */
await page.locator("#q").fill("turn an irrigation valve on remotely");
// The FIRST result here matched all four words, so it correctly shows no such line: the assertion is
// that the line appears exactly where the loosening was used, not on every card. Taking `.first()`
// measured the one card that has nothing to disclose.
const topUnmatched = await page.locator("#result-list > li").first().locator(".unmatched").count();
const partialLine = (await page.locator("#result-list > li .unmatched").first().textContent().catch(() => "")) ?? "";
check("a half-matched result names the reader's words it did not match", /Did not match: \S/.test(partialLine), partialLine.trim() || "no .unmatched line anywhere");
check("a result that matched every word discloses nothing", topUnmatched === 0, `${topUnmatched} lines on the full match`);
/* ---- M5.54: the two engine repairs are visible in the rendered surface, not only in node ---- */
// The harness serves the same engine.mjs the suites import, but "the same module" is a claim about the
// build, not about what a reader sees. These assert the behaviour through the page.
await page.locator("#q").fill("alerts");
// The claim is that `Alert` is REACHABLE from the plural, not that it leads: `Notification Center`
// carries the exact term "unread alerts" and an exact match is designed to beat a folded one. An
// earlier draft of this check asserted the lead and failed, which is the guarantee working.
const alertsCards = await page.locator("#result-list > li").allTextContents();
const reachesAlert = alertsCards.some((t) => /^Alert\b/.test(t.trim()));
const topIsExact = /Notification Center/.test(alertsCards[0] ?? "");
check("a plural query reaches the entity named after its singular", reachesAlert, `${alertsCards.length} results, Alert ${reachesAlert ? "present" : "ABSENT"}`);
check("and an exact match still outranks the folded one", topIsExact, (alertsCards[0] ?? "no results").split("\n")[0]);
await page.locator("#q").fill("سجل النشاط الأخير للتدقيق");
const auditTop = (await page.locator("#result-list > li").first().textContent({ timeout: 2000 }).catch(() => "")) ?? "";
check("a generic audit query is led by the catalogue entry, not the device module", /Timeline/.test(auditTop) && !/Device Activity/.test(auditTop.split("\n")[0] ?? ""), auditTop.split("\n")[0]?.trim() || "no results");
await page.locator("#clear-all").click();

await page.locator("#clear-all").click();

await page.screenshot({ path: `${EVIDENCE}/rtl-1280.png` });
await page.locator("#toggle-dir").click();

for (const w of [320, 390, 768, 1280]) {
  await page.setViewportSize({ width: w, height: 900 });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`no horizontal page scroll at ${w}px`, over <= 0, `${over}px overflow`);
  if (w === 390 || w === 1280) await page.screenshot({ path: `${EVIDENCE}/light-${w}.png`, fullPage: false });
}

await page.setViewportSize({ width: 390, height: 900 });
await page.evaluate(() => (document.documentElement.style.fontSize = "32px"));
const over200 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("no horizontal page scroll at 390px with 200% text", over200 <= 0, `${over200}px overflow`);
await page.screenshot({ path: `${EVIDENCE}/large-text-390.png`, fullPage: false });
await page.evaluate(() => (document.documentElement.style.fontSize = ""));

const rm = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });
const rmPage = await rm.newPage();
await rmPage.goto(base);
await rmPage.waitForSelector("body[data-ready='true']");
const trans = await rmPage.evaluate(() => getComputedStyle(document.querySelector(".skip")).transitionDuration);
check("reduced motion removes the only transition on the page", trans === "0s", trans);
await rmPage.keyboard.press("Tab");
const rmTop = await rmPage.evaluate(() => getComputedStyle(document.querySelector(".skip")).insetBlockStart);
check("reduced motion still reaches the correct final state", !rmTop.startsWith("-"), rmTop);

await page.setViewportSize({ width: 1280, height: 900 });
await browser.close();
server.close();

writeFileSync(`${EVIDENCE}/browser-gate.json`, JSON.stringify({ runtime, results, failed, total: results.length }, null, 2) + "\n");
console.log(`\n${results.length - failed}/${results.length} rendered checks passed  (evidence: ${EVIDENCE})`);
process.exit(failed ? 1 : 0);
