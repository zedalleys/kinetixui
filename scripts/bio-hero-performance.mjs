/**
 * bio-hero-performance.mjs — what the hero actually costs, measured.
 *
 * This is not a gate. It is the instrument behind the performance claims in
 * `design-assets/bioluminescent/REFERENCE.md`, kept in the repository so those
 * numbers can be reproduced or contradicted rather than taken on trust.
 *
 * It measures one running server, so a comparison means running it twice —
 * once against a build of the candidate and once against a matched build of
 * the baseline, on the same machine, in the same session. Numbers from
 * different machines are not comparable and should not be put side by side.
 *
 *   node scripts/bio-hero-performance.mjs http://127.0.0.1:3211/ candidate
 *   node scripts/bio-hero-performance.mjs http://127.0.0.1:3212/ baseline
 *
 * What it reports, and what each number can and cannot prove:
 *
 *   frames      Intervals between animation frames over six seconds. On a
 *               healthy 60Hz display these sit at 16.7ms whatever the page is
 *               doing, so this proves the absence of dropped frames and
 *               nothing about headroom.
 *   cpuOver6s   Main-thread task, script, layout and style time over the same
 *               window, from the CDP performance counters. THIS is the headroom
 *               number: it is what changes when the drawing changes.
 *   longTasks   Tasks over 50ms, which is what a reader feels as a stall.
 *   cls / lcpMs Layout stability and largest contentful paint, to show the
 *               artwork is not displacing content or delaying the headline.
 *   heap        Used JS heap before and after six round trips to another route
 *               and back, with a count of hero nodes at the end: a loop that
 *               survives unmount shows up as both numbers climbing.
 *   canvases    Backing-store size against CSS size, which is how the
 *               device-pixel-ratio cap is checked rather than assumed.
 *
 * Switches, for attribution rather than for reporting:
 *   KX_PAUSE=1        press the hero's pause first, to price the loop alone.
 *   KX_HIDE_FOOTER=1  remove the footer's field, to price it separately.
 *
 * `--record` writes a silent 12-second capture of the running hero at desktop
 * and mobile sizes, and samples the canvas every 200ms to assert the drawing
 * keeps changing — a video of a frozen canvas looks much like a video of a
 * working one.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, renameSync, rmdirSync } from 'node:fs';

const pct = (a, p) => a.length ? a.slice().sort((x,y)=>x-y)[Math.min(a.length-1, Math.floor(a.length*p))] : null;

async function measure(base, label, opts = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport:{width:1440,height:940}, colorScheme:'dark', ...opts });
  await ctx.addInitScript(()=>{ localStorage.setItem('kx-consent','denied'); localStorage.setItem('theme','dark'); });
  const page = await ctx.newPage();
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort());
  const errors = []; page.on('pageerror', e => errors.push(String(e)));

  if (process.env.KX_NO_BLOOM === '1') await page.addInitScript(() => { window.__KX_NO_BLOOM = true; });
  await page.addInitScript(() => {
    window.__long = [];
    window.__cls = 0;
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type:'longtask', buffered:true }); } catch {}
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type:'layout-shift', buffered:true }); } catch {}
    try { new PerformanceObserver(l => { window.__lcp = l.getEntries().at(-1).startTime; }).observe({ type:'largest-contentful-paint', buffered:true }); } catch {}
  });

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const t0 = Date.now();
  await page.goto(base, { waitUntil: 'load' });
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(500);

  if (process.env.KX_PAUSE === '1') {
    await page.click('[data-scene-motion-control]');
    await page.waitForTimeout(400);
  }
  if (process.env.KX_HIDE_FOOTER === '1') {
    await page.addStyleTag({ content: '.kx-bio-currents{display:none !important}' });
    await page.waitForTimeout(200);
  }
  const metric = (m, k) => (m.metrics.find(x => x.name === k) || {}).value || 0;
  const before = await cdp.send('Performance.getMetrics');
  // 6 seconds of frame intervals, sampled in page.
  const frames = await page.evaluate(() => new Promise(resolve => {
    const out = []; let last = 0; const end = performance.now() + 6000;
    const step = now => { if (last) out.push(now - last); last = now; if (now < end) requestAnimationFrame(step); else resolve(out); };
    requestAnimationFrame(step);
  }));

  const m1 = await cdp.send('Performance.getMetrics');
  const cpu = {
    taskMs: +((metric(m1,'TaskDuration') - metric(before,'TaskDuration')) * 1000).toFixed(1),
    scriptMs: +((metric(m1,'ScriptDuration') - metric(before,'ScriptDuration')) * 1000).toFixed(1),
    layoutMs: +((metric(m1,'LayoutDuration') - metric(before,'LayoutDuration')) * 1000).toFixed(1),
    recalcMs: +((metric(m1,'RecalcStyleDuration') - metric(before,'RecalcStyleDuration')) * 1000).toFixed(1),
  };
  const after = await page.evaluate(() => ({
    long: window.__long, cls: window.__cls, lcp: window.__lcp,
    heap: performance.memory ? performance.memory.usedJSHeapSize : null,
    canvases: [...document.querySelectorAll('canvas')].map(c => ({ cls: c.className, w: c.width, h: c.height, cw: Math.round(c.getBoundingClientRect().width) })),
    dpr: devicePixelRatio,
  }));

  // Repeated navigation: 6 round trips, then heap again.
  for (let i = 0; i < 6; i++) {
    await page.click('a[href="/components"]').catch(()=>page.goto(base + 'components'));
    await page.waitForLoadState('load'); await page.waitForTimeout(250);
    await page.goBack(); await page.waitForLoadState('load'); await page.waitForTimeout(250);
  }
  await page.evaluate(() => new Promise(r => setTimeout(r, 800)));
  const heapAfter = await page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : null);
  const stillOne = await page.evaluate(() => document.querySelectorAll('.kx-bio-stage canvas, .kx-hero-polygon svg').length);

  console.log(JSON.stringify({
    label, base, loadMs,
    frames: { n: frames.length, p50: +pct(frames,0.5).toFixed(2), p95: +pct(frames,0.95).toFixed(2), max: +Math.max(...frames).toFixed(2), over33: frames.filter(f=>f>33).length },
    longTasks: { n: after.long.length, total: after.long.reduce((a,c)=>a+c,0), max: after.long.length?Math.max(...after.long):0 },
    cls: +after.cls.toFixed(4), lcpMs: after.lcp ? Math.round(after.lcp) : null,
    cpuOver6s: cpu,
    dpr: after.dpr, canvases: after.canvases,
    heapMB: after.heap ? +(after.heap/1048576).toFixed(1) : null,
    heapAfter6NavMB: heapAfter ? +(heapAfter/1048576).toFixed(1) : null,
    heroNodesAfterNav: stillOne,
    pageErrors: errors,
  }, null, 2));
  await b.close();
}
const extra = process.argv[4] ? JSON.parse(process.argv[4]) : {};

async function record(base) {
  const out = process.env.KX_MEDIA_DIR ?? 'artifacts/bio-hero/media';
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [name, width, height] of [
    ['desktop-dark', 1440, 900],
    ['mobile-dark', 390, 844],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      colorScheme: 'dark',
      deviceScaleFactor: 2,
      recordVideo: { dir: `${out}/${name}`, size: { width, height } },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('kx-consent', 'denied');
      localStorage.setItem('theme', 'dark');
    });
    const page = await ctx.newPage();
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort(),
    );
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForTimeout(1000);
    // A recording of a frozen canvas looks much like a recording of a working
    // one, so the drawing is sampled while the video runs and every sample is
    // required to differ from the last.
    const samples = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const canvas = document.querySelector('.kx-bio-stage canvas');
          const ctx2 = canvas.getContext('2d');
          const out = [];
          const tick = () => {
            const data = ctx2.getImageData(0, 0, canvas.width, canvas.height).data;
            let hash = 0;
            let ink = 0;
            for (let i = 0; i < data.length; i += 4 * 97) {
              hash = (hash * 31 + data[i] + data[i + 3]) >>> 0;
              if (data[i + 3] > 8) ink++;
            }
            out.push([hash, ink]);
            if (out.length < 60) setTimeout(tick, 200);
            else resolve(out);
          };
          tick();
        }),
    );
    const distinct = new Set(samples.map((s) => s[0])).size;
    assert.equal(distinct, samples.length, `${name}: the hero repeated a frame during the recording`);
    const ink = samples.map((s) => s[1]);
    assert.ok(Math.min(...ink) > 0, `${name}: the hero blanked during the recording`);
    await ctx.close();
    const file = readdirSync(`${out}/${name}`)[0];
    renameSync(`${out}/${name}/${file}`, `${out}/kinetixui-hero-${name}.webm`);
    rmdirSync(`${out}/${name}`);
    console.log(`${out}/kinetixui-hero-${name}.webm — 12s, ${distinct} distinct frames sampled`);
  }
  await browser.close();
}

if (process.argv.includes('--record')) await record(process.argv[2]);
else await measure(process.argv[2], process.argv[3], extra);
