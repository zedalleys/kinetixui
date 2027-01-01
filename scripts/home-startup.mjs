/**
 * home-startup.mjs — the homepage's longest startup task on a phone, against the 50 ms requirement.
 *
 *   node scripts/home-startup.mjs --base http://127.0.0.1:3000 --calibration <ms>   judges every question below
 *   node scripts/home-startup.mjs --base http://127.0.0.1:3000 --regression-only    judges 1 and 3, on any machine
 *   node scripts/home-startup.mjs ... --judge joined                                failure control: must exit 1
 *   node scripts/home-startup.mjs ... --judge moved                                 failure control: must exit 1
 *   also: [--runs 7] [--rate 4] [--motion reduce] [--json out.json] [--against <url of another build>]
 *
 * Every page load runs in one of three arms, taking turns, so a change in the machine's load reaches all of them:
 *
 *   shipped   the page as served
 *   joined    the same page without the inline script that makes Next hydrate in a task of its own (layout.tsx).
 *             This is the regression a Next update could cause without any change here.
 *   planted   the page with a 60 ms busy loop added to startup. The instrument has to see it in every run.
 *
 * 1. Regression: the shipped page's median longest task must stay at or under 60% of the joined page's. Both arms
 *    slow down together, so this holds on a fast desktop and on a slow hosted runner.
 * 2. The 50 ms requirement: the shipped page's median longest task must be under 50 ms. That number belongs to one
 *    machine speed. `calibration` is a fixed piece of work timed before each load under the same CPU rate; pass the
 *    value measured on the acceptance machine. A machine more than a quarter away from it is not judged.
 *
 * 3. Layout shift while the page loads, at three window sizes: under 0.1, the published limit for a good page. It is
 *    Cumulative Layout Shift by its definition: the largest session window (gaps under 1 s, at most 5 s), without shifts
 *    that follow input. Nobody touches the page here, so a shift marked as following input is a mark the browser set
 *    for another reason, and the size cannot be judged. Playwright's `isMobile` does exactly that: applying the phone
 *    viewport resizes the page during startup, Chromium marks every shift of the next 500 ms, and a sum without them
 *    reads 0 for a page that moves by 1.0. The windows here are therefore plain ones, not emulated phones.
 *    `moved` is the page with a 600 px block put above its content. The instrument has to see it at every size.
 *
 * Exit 0: everything asked was judged and passed. Exit 1: a failure. Exit 2: it could not judge, which is not a
 * pass. Task lengths come from a trace, because the page's own `longtask` entries say nothing below 50 ms.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (key, fallback) => (process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : fallback);
const base = arg('--base', 'http://127.0.0.1:3000');
const runs = Number(arg('--runs', 7));
const rate = Number(arg('--rate', 4));
/** A second build to measure in the same turns, reported but not judged: --against http://127.0.0.1:3200 */
const against = arg('--against');
const arms = ['shipped', 'joined', 'planted', ...(against ? ['other'] : [])];
const LIMIT = 50;
/** The arm the verdict is about. Anything but `shipped` is a failure control. */
const judged = arg('--judge', 'shipped') === 'moved' ? 'shipped' : arg('--judge', 'shipped');
const judgedShift = arg('--judge') === 'moved' ? 'moved' : 'shipped';
const SHIFT_LIMIT = 0.1;
const SIZES = [[390, 844], [1280, 800], [1440, 2560]];
/** The shipped page's longest task as a share of the joined page's: above this, the split is not doing its work. */
const SPLIT_SHARE = 0.6;
const regressionOnly = process.argv.includes('--regression-only');
const expected = arg('--calibration') === undefined ? undefined : Number(arg('--calibration'));
const SPLIT = /<script>\(self\.__next_s=self\.__next_s\|\|\[\]\)\.push\(\[0,\{[^<]*"id":"kx-hydrate-in-own-task"\}\]\)<\/script>/;
const PLANT = '<script>addEventListener("DOMContentLoaded",()=>setTimeout(function kxPlanted(){const t=performance.now();while(performance.now()-t<60);}))</script>';

const MOVE = '<script>addEventListener("load",()=>setTimeout(()=>{const d=document.createElement("div");d.style.height="600px";document.body.prepend(d)},200))</script>';

const median = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];
const ms = (n) => Math.round(n * 10) / 10;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });

async function load(arm) {
  const origin = arm === 'other' ? against : base;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: arg('--motion', 'no-preference') });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('kx-consent', 'denied');
    } catch {}
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const calibration = await page.evaluate(() => {
    const time = () => {
      const t = performance.now();
      let x = 0;
      for (let i = 0; i < 4e6; i++) x = (x * 31 + i) | 0;
      return performance.now() - t + (x === 1 ? 1 : 0);
    };
    time();
    return Math.min(time(), time(), time());
  });
  if (arm === 'joined' || arm === 'planted') {
    await page.route(`${origin}/`, async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const body = arm === 'joined' ? html.replace(SPLIT, '') : html.replace('</head>', `${PLANT}</head>`);
      if (body === html) throw new Error(`the ${arm} arm changed nothing in the page`);
      await route.fulfill({ response, body });
    });
  }
  await browser.startTracing(page, { categories: ['toplevel', 'blink.user_timing', 'loading', 'devtools.timeline', 'disabled-by-default-devtools.timeline'] });
  await page.goto(`${origin}/`, { waitUntil: 'load' });
  await page.locator('[data-hero-tour], [data-hero-system-map]').first().waitFor();
  await page.waitForTimeout(1500);
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString());
  await context.close();

  // The page is found by the document it parses, and startup counts from the task that starts parsing it: a trace can
  // hold the navigation without its address, or stamped later than the parsing.
  const start = traceEvents.filter((e) => e.name === 'ParseHTML' && e.args?.beginData?.url === `${origin}/`).toSorted((a, b) => a.ts - b.ts)[0];
  if (!start) throw new Error(`the trace of the ${arm} page has no document`);
  const main = traceEvents.filter((e) => e.pid === start.pid && e.tid === start.tid && e.ph === 'X' && e.ts + e.dur >= start.ts);
  const tasks = main.filter((e) => /RunTask$/.test(e.name)).toSorted((a, b) => b.dur - a.dur);
  if (!tasks.length) throw new Error('the trace has no main-thread tasks');
  const inside = (task) => main.filter((e) => e !== task && e.ts >= task.ts && e.ts + e.dur <= task.ts + task.dur);
  // what a task was mostly doing, by its longest event of each kind
  const describe = (task) => {
    const parts = new Map();
    for (const e of inside(task)) {
      if (['EvaluateScript', 'v8.compile', 'FunctionCall', 'Layout', 'UpdateLayoutTree', 'ParseHTML', 'Paint', 'PrePaint', 'TimerFire', 'FireAnimationFrame'].includes(e.name))
        parts.set(e.name, (parts.get(e.name) ?? 0) + e.dur / 1000);
    }
    return [...parts].toSorted((a, b) => b[1] - a[1]).slice(0, 3).map(([name, t]) => `${name} ${ms(t)}`).join(', ');
  };
  return {
    arm,
    planted: ms(Math.max(0, ...main.filter((e) => e.name === 'FunctionCall' && e.args?.data?.functionName === 'kxPlanted').map((e) => e.dur / 1000))),
    calibration: ms(calibration),
    longest: ms(tasks[0].dur / 1000),
    top: tasks.slice(0, 4).map((t) => ({ at: ms((t.ts - start.ts) / 1000), ms: ms(t.dur / 1000), what: describe(t) })),
  };
}

/** Every layout shift of one page load, as the browser reported it, and what it adds up to. */
async function shifts(arm, [width, height]) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: arg('--motion', 'no-preference') });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('kx-consent', 'denied');
    } catch {}
    window.kxShifts = PerformanceObserver.supportedEntryTypes?.includes('layout-shift') ? [] : null;
    if (!window.kxShifts) return;
    const name = (node) => (node ? `${node.nodeName.toLowerCase()} ${node.getAttribute?.('aria-label') ?? node.className ?? ''}`.trim().slice(0, 60) : 'removed');
    const box = ({ x, y, width, height }) => [x, y, width, height].map(Math.round).join(' ');
    window.kxObserver = new PerformanceObserver((list) => window.kxTake(list.getEntries()));
    window.kxTake = (entries) => {
      for (const e of entries) window.kxShifts.push({ value: e.value, at: e.startTime, marked: e.hadRecentInput, sources: e.sources.map((s) => `${name(s.node)}: ${box(s.previousRect)} > ${box(s.currentRect)}`) });
    };
    window.kxObserver.observe({ type: 'layout-shift', buffered: true });
  });
  const page = await context.newPage();
  if (arm === 'moved') {
    await page.route(`${base}/`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace('</head>', `${MOVE}</head>`) });
    });
  }
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.locator('[data-hero-tour], [data-hero-system-map]').first().waitFor();
  await page.waitForTimeout(1500);
  const { entries, visible } = await page.evaluate(() => {
    if (window.kxShifts) window.kxTake(window.kxObserver.takeRecords());
    return { entries: window.kxShifts, visible: document.visibilityState === 'visible' };
  });
  await context.close();
  const blind = !entries ? 'this browser does not report layout shifts' : !visible ? 'the page was hidden' : entries.some((e) => e.marked) ? 'the browser marked shifts as following input that nobody gave' : undefined;
  let cls = 0;
  let open;
  for (const e of (entries ?? []).filter((e) => !e.marked).toSorted((a, b) => a.at - b.at)) {
    if (open && e.at - open.last < 1000 && e.at - open.first < 5000) Object.assign(open, { last: e.at, sum: open.sum + e.value });
    else open = { first: e.at, last: e.at, sum: e.value };
    cls = Math.max(cls, open.sum);
  }
  return { arm, size: `${width}x${height}`, blind, cls, summed: (entries ?? []).reduce((sum, e) => sum + e.value, 0), entries };
}

const results = [];
await load('shipped'); // warms the server and the browser; not counted
for (let i = 0; i < runs; i++) for (const arm of i % 2 ? arms.toReversed() : arms) results.push(await load(arm));
const moves = [];
for (const size of SIZES) for (const arm of ['shipped', 'moved', 'shipped']) moves.push(await shifts(arm, size));
await browser.close();

const of = (arm) => results.filter((r) => r.arm === arm);
const summary = Object.fromEntries(
  arms.map((arm) => {
    const longest = of(arm).map((r) => r.longest);
    return [arm, { median: median(longest), max: Math.max(...longest), over: longest.filter((n) => n >= LIMIT).length, runs: longest.length }];
  }),
);
const calibration = median(results.map((r) => r.calibration));
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify({ base, runs, rate, LIMIT, calibration, summary, results, moves }, null, 2));
for (const [arm, s] of Object.entries(summary)) console.log(`${arm.padEnd(8)} median ${s.median} ms, longest ${s.max} ms, ${s.over} of ${s.runs} runs at ${LIMIT} ms or more`);
console.log(`calibration ${calibration} ms${expected === undefined ? '' : `, expected ${expected} ms`}`);
for (const r of of('shipped')) console.log(`  shipped ${r.longest} ms: ${r.top[0].what}`);

/** What moved in the largest shift, from where to where (x y width height). */
const largest = (m) => (m.entries ?? []).toSorted((a, b) => b.value - a.value)[0]?.sources[0] ?? '';
for (const m of moves) console.log(`  shift ${m.arm.padEnd(7)} ${m.size.padEnd(9)} ${m.blind ? 'not judged' : m.cls.toFixed(3)}, every entry added up ${m.summed.toFixed(3)} ${largest(m)}`);

const unseen = of('planted').filter((r) => r.planted < 58 || r.longest < r.planted).length;
if (unseen) {
  console.error(`NOT JUDGED: the planted 60 ms loop was missing from ${unseen} of ${runs} runs, so this trace cannot be trusted.`);
  process.exit(2);
}
const blind = moves.find((m) => m.blind);
const missed = moves.find((m) => m.arm === 'moved' && m.cls < SHIFT_LIMIT);
if (blind || missed) {
  console.error(`NOT JUDGED: layout shift at ${(blind ?? missed).size}: ${blind ? blind.blind : 'the planted 600 px move was not seen'}. A zero here would mean nothing.`);
  process.exit(2);
}
const { median: longest } = summary[judged];
const share = longest / summary.joined.median;
const failures = [];
if (share > SPLIT_SHARE) failures.push(`hydration no longer runs apart from the framework start: the ${judged} page's longest task is ${Math.round(share * 100)}% of the joined page's, over ${SPLIT_SHARE * 100}%`);
else console.log(`ok: the ${judged} page's longest task is ${Math.round(share * 100)}% of the joined page's`);

for (const size of SIZES.map((s) => s.join('x'))) {
  const worst = moves.filter((m) => m.arm === judgedShift && m.size === size).toSorted((a, b) => b.cls - a.cls)[0];
  if (worst.cls >= SHIFT_LIMIT) failures.push(`the page moves while it loads: layout shift ${worst.cls.toFixed(3)} at ${size}, the limit is under ${SHIFT_LIMIT}. ${largest(worst)}`);
  else console.log(`ok: layout shift ${worst.cls.toFixed(3)} at ${size}, under ${SHIFT_LIMIT}`);
}

const comparable = expected !== undefined && Math.abs(calibration - expected) <= expected * 0.25;
if (comparable && longest >= LIMIT) failures.push(`the ${judged} page's median longest startup task is ${longest} ms; the limit is under ${LIMIT} ms`);
else if (comparable) console.log(`ok: the ${judged} page's median longest startup task is ${longest} ms, under ${LIMIT} ms`);
else console.log(`NOT JUDGED: the ${LIMIT} ms requirement. ${expected === undefined ? 'No --calibration was given' : 'This machine runs at another speed than the acceptance machine'}, so ${longest} ms says nothing about it.`);

for (const f of failures) console.error(`FAIL: ${f}`);
process.exit(failures.length ? 1 : comparable || regressionOnly ? 0 : 2);
