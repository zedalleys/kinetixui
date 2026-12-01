import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { serveStatic } from './visual-harness.mjs';
const arg = n => process.argv.find(a => a.startsWith('--' + n + '='))?.slice(n.length + 3);
const dir = resolve(arg('dir')), only = arg('only'), results = [], errors = []; let assertions = 0;
const server = await serveStatic(dir), browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
let page = await context.newPage(); page.setDefaultTimeout(4500); page.on('pageerror', e => errors.push(String(e)));
const ensure = (v, id) => { assertions++; if (!v) throw Error('ASSERTION ' + id); };
const main = () => page.locator('[data-main-calendar]'), day = date => main().locator(`[data-date="${date}"]`), grid = () => main().getByRole('grid');
const set = async patch => { await page.evaluate(p => window.p4.set(p), patch); await page.waitForTimeout(60); };
const snapshot = () => page.evaluate(() => window.p4.snapshot());
const focused = async date => day(date).evaluate(e => e === document.activeElement);
const clear = () => page.evaluate(() => window.p4.clearIntents());
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const screen = async name => { if (arg('screenshots')) await page.screenshot({ path: join(arg('screenshots'), name + '.png'), fullPage: true }); };
async function test(id, fn) { if (only && only !== id) return; await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(server.base); await page.waitForFunction(() => !!window.p4); await fn(); results.push({ id, result: 'PASS' }); }
try {
 await test('grid-semantics', async () => {
  ensure(await grid().count() === 1, 'named-calendar-grid'); ensure((await grid().getAttribute('aria-label')).includes('November 2026'), 'month-context'); ensure(await main().getByRole('columnheader').count() === 7, 'weekday-headings');
  ensure((await day('2026-11-18').getAttribute('aria-label')).startsWith('18, '), 'date-name-visible-number'); ensure((await day('2026-11-18').getAttribute('aria-label')).includes('November'), 'date-name-full-context');
  ensure(await day('2026-11-18').locator('..').getAttribute('aria-selected') === 'true', 'selected-cell-semantics'); ensure(await day('2026-11-19').getAttribute('aria-disabled') === 'true', 'disabled-date-semantics'); ensure(await day('2026-11-29').getAttribute('aria-current') === 'date', 'today-not-selection');
  ensure(await main().locator('[data-date][tabindex="0"]').count() === 1, 'one-roving-date'); await screen('light-wide');
 });
 await test('civil-grid-boundaries', async () => {
  await set({ month: '2024-02', outside: false, selected: '2024-02-29' }); ensure(await day('2024-02-29').count() === 1, 'leap-day-rendered');
  await set({ month: '1900-02', selected: null }); ensure(await day('1900-02-29').count() === 0 && await day('1900-02-28').count() === 1, 'century-not-leap-grid');
  await set({ month: '2000-02' }); ensure(await day('2000-02-29').count() === 1, 'century-leap-grid');
  await set({ month: '0001-01' }); ensure(await day('0001-01-01').count() === 1, 'minimum-year-grid'); ensure(await main().locator('[data-calendar-nav=previous]').getAttribute('aria-disabled') === 'true', 'minimum-month-boundary');
  await set({ month: '9999-12' }); ensure(await day('9999-12-31').count() === 1, 'maximum-year-grid'); ensure(await main().locator('[data-calendar-nav=next]').getAttribute('aria-disabled') === 'true', 'maximum-month-boundary');
 });
 await test('controlled-selection', async () => {
  await set({ selectionMode: 'reject' }); await day('2026-11-20').click(); await settle(); ensure((await snapshot()).selected === '2026-11-18', 'rejected-selection-authority'); ensure(await day('2026-11-20').locator('..').getAttribute('aria-selected') === 'false', 'rejected-selection-not-optimistic'); ensure((await snapshot()).selections.length === 1, 'single-selection-intent');
  await set({ selectionMode: 'delay' }); await day('2026-11-21').click(); ensure((await snapshot()).selected === '2026-11-18', 'delayed-selection-not-accepted'); await set({ selected: '2026-11-21' }); ensure(await day('2026-11-21').locator('..').getAttribute('aria-selected') === 'true', 'parent-delayed-acceptance');
  await clear(); await set({ selected: '2026-11-23' }); ensure((await snapshot()).selections.length === 0, 'external-update-no-intent'); await set({ selectionMode: 'accept' }); await day('2026-11-23').click(); ensure((await snapshot()).selections.length === 1, 'repeated-selection-single-intent'); await set({ selected: null }); ensure(await main().locator('[aria-selected="true"]').count() === 0, 'parent-clear-no-fabrication');
 });
 await test('disabled-bounds', async () => {
  await day('2026-11-19').click({ force: true }); ensure((await snapshot()).selections.length === 0, 'disabled-pointer-no-intent'); await day('2026-11-19').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Space'); ensure((await snapshot()).selections.length === 0, 'disabled-keyboard-no-intent');
  await set({ min: '2026-11-18', max: '2026-11-20' }); await day('2026-11-17').click({ force: true }); await day('2026-11-21').click({ force: true }); ensure((await snapshot()).selections.length === 0, 'exclusive-outside-bounds'); ensure(await day('2026-11-18').getAttribute('aria-disabled') !== 'true' && await day('2026-11-20').getAttribute('aria-disabled') !== 'true', 'inclusive-min-max'); await day('2026-11-18').click(); await day('2026-11-20').click(); ensure((await snapshot()).selections.join(',') === '2026-11-18,2026-11-20', 'inclusive-min-max');
  await set({ disabledDates: ['2026-11-20'] }); ensure(await day('2026-11-20').locator('..').getAttribute('aria-selected') === 'true', 'selected-later-disabled-retained'); ensure(await day('2026-11-20').getAttribute('aria-disabled') === 'true', 'dynamic-disabled-state'); await set({ min: '2026-11-18', max: '2026-11-18', disabledDates: [] }); await day('2026-11-18').click(); ensure((await snapshot()).selected === '2026-11-18', 'same-day-bounds');
 });
 await test('controlled-month', async () => {
  await set({ monthMode: 'reject' }); await main().locator('[data-calendar-nav=next]').click(); await settle(); ensure((await snapshot()).months.join(',') === '2026-12', 'month-intent'); ensure((await grid().getAttribute('aria-label')).includes('November'), 'rejected-month-stable');
  await set({ monthMode: 'delay' }); await main().locator('[data-calendar-nav=next]').click(); ensure((await snapshot()).month === '2026-11', 'delayed-month-stable'); await set({ month: '2026-12' }); ensure((await grid().getAttribute('aria-label')).includes('December'), 'external-month-accepted'); await clear(); await set({ monthMode: 'accept' }); await main().locator('[data-calendar-nav=next]').click(); ensure((await snapshot()).month === '2027-01', 'year-navigation'); ensure((await snapshot()).months.length === 1, 'single-month-intent');
  await set({ min: '2027-03-01', max: '2027-05-01' }); await main().locator('[data-calendar-nav=next]').click(); ensure((await snapshot()).month === '2027-02', 'navigate-toward-new-boundary');
 });
 await test('keyboard-grid', async () => {
  await day('2026-11-18').focus(); await page.keyboard.press('ArrowRight'); ensure(await focused('2026-11-19'), 'arrow-day-focus'); ensure((await snapshot()).selected === '2026-11-18', 'focus-is-not-selection'); await page.keyboard.press('ArrowDown'); ensure(await focused('2026-11-26'), 'arrow-week-focus'); await page.keyboard.press('Home'); ensure(await focused('2026-11-23'), 'home-week-start'); await page.keyboard.press('End'); ensure(await focused('2026-11-29'), 'end-week-end'); await page.keyboard.press('ArrowUp'); ensure(await focused('2026-11-22'), 'arrow-previous-week'); await page.keyboard.press('Enter'); ensure((await snapshot()).selected === '2026-11-22', 'enter-native-selection'); await page.keyboard.press('Space'); ensure((await snapshot()).selections.length === 2, 'space-native-selection');
  await page.locator('#before').focus(); await page.keyboard.press('Tab'); ensure(await main().locator('[data-calendar-nav=previous]').evaluate(e => e === document.activeElement), 'tab-navigation-controls'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); ensure(await focused('2026-11-22'), 'tab-one-active-date'); await page.keyboard.press('Tab'); ensure(await page.locator('#after').evaluate(e => e === document.activeElement), 'tab-exits-grid'); await page.keyboard.press('Shift+Tab'); ensure(await focused('2026-11-22'), 'shift-tab-date-return');
 });
 await test('month-focus', async () => {
  await day('2026-11-30').focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(90); ensure((await snapshot()).month === '2026-12', 'keyboard-month-crossing'); ensure(await focused('2026-12-01'), 'month-focus-continuity'); ensure((await snapshot()).selected === '2026-11-18', 'month-focus-not-selection');
  await set({ month: '2026-01', selected: '2026-01-31' }); await day('2026-01-31').focus(); await page.keyboard.press('PageDown'); await page.waitForTimeout(80); ensure(await focused('2026-02-28'), 'page-month-clamp'); await page.keyboard.press('PageUp'); await page.waitForTimeout(80); ensure(await focused('2026-01-28'), 'page-previous-month');
 });
 await test('focus-ownership', async () => {
  await set({ monthMode: 'delay' }); await day('2026-11-30').focus(); await page.keyboard.press('ArrowRight'); ensure((await snapshot()).month === '2026-11', 'rejected-keyboard-month-stable'); ensure(await focused('2026-11-30'), 'rejected-keyboard-focus-stable'); await page.locator('#after').focus(); await set({ month: '2026-12' }); ensure(await page.locator('#after').evaluate(e => e === document.activeElement), 'external-focus-not-stolen');
  await set({ monthMode: 'accept', month: '2026-11' }); await day('2026-11-18').focus(); await set({ month: '2027-02' }); ensure(await main().locator('[data-date]').evaluateAll(es => es.some(e => e === document.activeElement)), 'removed-date-focus-fallback'); await page.locator('#after').focus(); await set({ selected: '2027-02-20', disabledDates: ['2027-02-20'] }); ensure(await page.locator('#after').evaluate(e => e === document.activeElement), 'unrelated-update-no-focus-theft'); await day('2027-02-20').focus(); await page.locator('h1').click(); await set({ locale: 'de-DE' }); ensure(!(await main().evaluate(e => e.contains(document.activeElement))), 'outside-pointer-no-focus-theft');
 });
 await test('stale-pending-focus', async () => {
  await set({ monthMode: 'delay', selected: null, today: null }); await day('2026-11-28').focus(); await page.keyboard.press('PageDown');
  await set({ month: '2027-02' }); ensure(await focused('2027-02-01'), 'replaced-month-focus-fallback');
  await set({ month: '2026-12' }); ensure(await focused('2026-12-01'), 'stale-month-request-no-focus-overwrite');
 });
 await test('unavailable-and-outside', async () => {
  ensure((await day('2026-10-26').getAttribute('aria-label')).includes('October'), 'outside-full-context'); await day('2026-10-26').click(); ensure((await snapshot()).selected === '2026-10-26', 'outside-selection-intent'); ensure((await snapshot()).month === '2026-11', 'outside-no-implicit-navigation'); await set({ outside: false }); ensure(await day('2026-10-26').count() === 0, 'hidden-outside-not-labelled-date'); ensure(await main().locator('[data-date][tabindex="0"]').count() === 1, 'hidden-outside-roving-recovery');
  await day('2026-11-18').focus(); await set({ disabled: true }); ensure(await focused('2026-11-18'), 'unavailable-retains-discoverable-focus'); ensure(await main().locator('[data-date]:not([aria-disabled=true])').count() === 0, 'all-dates-unavailable'); await clear(); await page.keyboard.press('Enter'); ensure((await snapshot()).selections.length === 0, 'all-unavailable-no-intent');
 });
 await test('locale-rtl', async () => {
  await set({ locale: 'ar-SA', dir: 'rtl', week: 6 }); ensure((await grid().getAttribute('aria-label')).includes('٢٠٢٦'), 'gregorian-arabic-year'); ensure((await day('2026-11-18').getAttribute('aria-label')).startsWith('١٨, '), 'arabic-visible-number-label'); ensure((await main().locator('th').first().getAttribute('aria-label')) === 'السبت', 'explicit-saturday-week-start');
  await day('2026-11-18').focus(); await page.keyboard.press('ArrowLeft'); ensure(await focused('2026-11-19'), 'rtl-horizontal-direction'); await page.keyboard.press('ArrowRight'); ensure(await focused('2026-11-18'), 'rtl-reverse-direction'); ensure((await main().locator('[data-calendar-nav=previous]').textContent()).includes('›'), 'rtl-navigation-icon');
  await set({ locale: 'de-DE', dir: 'ltr', month: '2026-03', week: 0 }); ensure((await grid().getAttribute('aria-label')).includes('März'), 'german-month'); ensure((await main().locator('th').first().getAttribute('aria-label')) === 'Sonntag', 'explicit-sunday-week-start'); await screen('localized');
 });
 await test('rapid-external-updates', async () => {
  await page.evaluate(() => { window.p4.set({ selected: '2026-11-20' }); window.p4.set({ selected: '2026-11-21' }); window.p4.set({ selected: '2026-11-23' }); }); await page.waitForTimeout(80); ensure((await snapshot()).selections.length === 0, 'external-update-no-callback'); ensure(await day('2026-11-23').locator('..').getAttribute('aria-selected') === 'true', 'latest-parent-state'); ensure(await main().locator('[aria-selected=true]').count() === 1, 'no-stale-selected-state'); ensure((await snapshot()).selections.length === 0, 'external-update-no-callback');
  await main().locator('[data-calendar-nav=next]').click(); await main().locator('[data-calendar-nav=next]').click(); await main().locator('[data-calendar-nav=previous]').click(); ensure((await snapshot()).month === '2026-12', 'rapid-month-continuity'); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); ensure((await grid().getAttribute('aria-label')).includes('December'), 'no-stale-month-heading');
 });
 await test('responsive-themes', async () => {
  await page.setViewportSize({ width: 320, height: 900 }); await set({ locale: 'de-DE', month: '2026-09', selected: '2026-09-18' }); await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  const dimensions = await main().evaluate(e => ({ width: e.getBoundingClientRect().width, scroll: document.documentElement.scrollWidth, viewport: innerWidth })); ensure(dimensions.scroll <= dimensions.viewport + 1, 'no-calendar-page-overflow');
  for (const control of ['previous', 'next']) { const box = await main().locator(`[data-calendar-nav=${control}]`).boundingBox(); ensure(box?.width >= 40 && box.height >= 40, 'navigation-touch-target-' + control); }
  const heading = await main().locator('.kx-calendar__month').evaluate(e => ({ scroll: e.scrollWidth, width: e.clientWidth, height: e.getBoundingClientRect().height })); ensure(heading.scroll <= heading.width + 1 && heading.height > 0, 'localized-month-visible'); const spacing = await main().locator('tbody tr').evaluateAll(rows => rows.every(row => { const boxes = [...row.querySelectorAll('button[data-date] > span:first-child')].map(e => e.getBoundingClientRect()).sort((a,b) => a.left-b.left); return boxes.every((box,i) => i===0 || box.left >= boxes[i-1].right+2); })); ensure(spacing, 'scaled-day-number-separation'); await screen('narrow-200-text');
  await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '100%'; document.documentElement.style.zoom = '1.25'; }); await set({ locale: 'ar-SA', dir: 'rtl' }); await screen('dark-rtl-scaled');
  const selectedStyle = await main().locator('[data-selected=true]').evaluate(e => ({ background: getComputedStyle(e).backgroundColor, color: getComputedStyle(e).color, border: getComputedStyle(e).borderTopStyle, weight: getComputedStyle(e).fontWeight })); ensure(selectedStyle.background !== selectedStyle.color && selectedStyle.border === 'solid' && +selectedStyle.weight >= 600, 'selected-noncolor-and-theme'); ensure(await main().locator('.kx-calendar__check').isVisible(), 'selected-check-visible');
 });
 await test('focus-and-motion', async () => {
  await page.locator('#before').focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }; }); ensure(ring.style !== 'none' && ring.width >= 2, 'keyboard-focus-indicator');
  const motion = await day('2026-11-18').evaluate(e => ({ duration: getComputedStyle(e).transitionDuration, animation: getComputedStyle(e).animationName })); ensure(motion.duration.split(',').every(x => parseFloat(x) === 0) && motion.animation === 'none', 'static-reduced-motion');
  await page.emulateMedia({ forcedColors: 'active' }); ensure(await main().locator('[data-selected=true]').evaluate(e => parseFloat(getComputedStyle(e).borderTopWidth) >= 3), 'forced-colors-selected-border'); await page.emulateMedia({ forcedColors: 'none' });
 });
 await test('synthetic-industries', async () => { for (const industry of ['Healthcare administration', 'Government', 'Education', 'Enterprise operations', 'Commerce and travel']) ensure(await page.locator(`[data-industry="${industry}"]`).getByRole('grid').count() === 1, 'shared-calendar-' + industry); });
 await test('automated-accessibility', async () => { const req = createRequire(join(resolve(arg('consumer')), 'package.json')); await page.addScriptTag({ path: req.resolve('axe-core/axe.min.js') }); const r = await page.evaluate(async () => (await window.axe.run('[data-main-calendar]', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations); ensure(r.length === 0, 'axe-calendar-' + r.map(x => x.id).join(',')); });
 if (!only || only === 'timezone-invariance') {
  for (const timezoneId of ['America/Los_Angeles', 'Pacific/Kiritimati', 'Europe/Berlin']) {
   const tz = await browser.newContext({ timezoneId }), p = await tz.newPage(); await p.goto(server.base); await p.waitForFunction(() => !!window.p4); await p.evaluate(() => window.p4.set({ month: '2026-03', selected: '2026-03-08', today: null })); await p.waitForTimeout(70);
   ensure(await p.locator('[data-main-calendar] [data-date="2026-03-08"]').locator('..').getAttribute('aria-selected') === 'true', 'timezone-civil-identity-' + timezoneId); ensure((await p.locator('[data-main-calendar] [data-date="2026-03-08"]').getAttribute('aria-label')).startsWith('8, '), 'timezone-visible-day-' + timezoneId); await tz.close();
  }
  results.push({ id: 'timezone-invariance', result: 'PASS' });
 }
 ensure(errors.length === 0, 'no-runtime-errors-' + errors.join(';'));
 const report = { result: 'PASS', sourceSHA: arg('source') ?? 'UNCOMMITTED exploratory source', environment: 'Actual content-addressed packed Angular AOT Chromium', browser: browser.version(), cases: results, assertions, skipped: 0, limitations: ['No AT speech, native or physical-device acceptance', 'Root text200% and CSS layout zoom; no host/browser chrome zoom changes', 'Gregorian calendar only; no business eligibility, booking or complete industry workflows'] };
 if (arg('output')) writeFileSync(arg('output'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify(report));
} catch (error) { console.error(String(error)); process.exitCode = 1; } finally { await browser.close(); await server.close(); }
