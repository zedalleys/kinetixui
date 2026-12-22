const { chromium } = require('playwright');

const pct = (a, p) => a.length ? a.slice().sort((x,y)=>x-y)[Math.min(a.length-1, Math.floor(a.length*p))] : null;

async function measure(base, label, opts = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport:{width:1440,height:940}, colorScheme:'dark', ...opts });
  await ctx.addInitScript(()=>{ localStorage.setItem('kx-consent','denied'); localStorage.setItem('theme','dark'); });
  const page = await ctx.newPage();
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort());
  const errors = []; page.on('pageerror', e => errors.push(String(e)));

  await page.addInitScript(() => {
    window.__long = [];
    window.__cls = 0;
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type:'longtask', buffered:true }); } catch {}
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type:'layout-shift', buffered:true }); } catch {}
    try { new PerformanceObserver(l => { window.__lcp = l.getEntries().at(-1).startTime; }).observe({ type:'largest-contentful-paint', buffered:true }); } catch {}
  });

  const t0 = Date.now();
  await page.goto(base, { waitUntil: 'load' });
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(500);

  // 6 seconds of frame intervals, sampled in page.
  const frames = await page.evaluate(() => new Promise(resolve => {
    const out = []; let last = 0; const end = performance.now() + 6000;
    const step = now => { if (last) out.push(now - last); last = now; if (now < end) requestAnimationFrame(step); else resolve(out); };
    requestAnimationFrame(step);
  }));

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
    dpr: after.dpr, canvases: after.canvases,
    heapMB: after.heap ? +(after.heap/1048576).toFixed(1) : null,
    heapAfter6NavMB: heapAfter ? +(heapAfter/1048576).toFixed(1) : null,
    heroNodesAfterNav: stillOne,
    pageErrors: errors,
  }, null, 2));
  await b.close();
}
const extra = process.argv[4] ? JSON.parse(process.argv[4]) : {};
measure(process.argv[2], process.argv[3], extra);
