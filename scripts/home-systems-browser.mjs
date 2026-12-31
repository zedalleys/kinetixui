/**
 * The homepage's Systems in Motion visuals, in a real browser against `next start`.
 *
 *   node scripts/home-systems-browser.mjs --base http://127.0.0.1:3000
 *
 * The unit tests (apps/web/src/components/systems/systems-in-motion.test.tsx) hold the data and the markup to the
 * repository. This holds what only a laid-out page can show:
 *
 *   - tabs: both platform tablists (hero map, implementation explorer) move with the arrow keys in reading order,
 *     and follow a runtime change of `<html dir>` without a reload; the hero list turns vertical on a phone and
 *     then takes Up/Down, not Left/Right; Home and End reach the ends; and the list already says so before the
 *     page hydrates
 *   - type: no text inside the Systems in Motion visuals renders under 12px (the site's compact-text floor)
 *   - headline: the hero headline never splits a word across lines, at phone to wide widths and at 200% text
 *   - map, phone: the generated-output layer, the token boundary and the written layer are all on screen; the
 *     written branches are dashed and the generated ones solid
 *   - map, first frame: where the map's box waits a frame, it holds the exact height the map then has
 *   - map, desktop: four outputs over five platforms, every output card the same width, and no trace runs
 *     through an output it does not belong to
 *   - map, phone at 200% text: the token's name and the platform labels never break inside a word, and each output sits above the
 *     platforms that read it, in the order the arrow keys move
 *   - no horizontal overflow at any of those widths, in either direction
 *   - height: the page settles at a bounded height and stays there, with the stylesheet and without it — the
 *     trace overlays must never write a measured size into a layout property inside the subtree they observe
 *   - overlays: a decorative trace overlay never takes part in layout or in hit testing, with the stylesheet and
 *     without it — a sampled grid over every overlay's box lands on the page behind it, never on the overlay
 *   - hero tour: the platforms advance on their own, hold under the pointer, pause from a keyboard-operable
 *     button (aria-pressed), stop once the reader chooses one, and do not run at all under reduced motion
 *   - hero decoration: the glow never lands on the hero's copy column at the widths where the system map sits
 *     below it and stays a bounded share of it where the map sits beside it; the lede paragraph — the site's
 *     `muted-foreground` role at its smallest, with the least headroom over WCAG AA — keeps 4.5:1 against the
 *     most adverse background pixel under its own glyphs; and the gradient itself stays a wash, measured as
 *     what it adds to the pixels underneath rather than read from the stylesheet
 *   - chapter address: `/#flagship` leaves that chapter under the header, opened fresh or followed inside the page,
 *     on a phone and on a desktop, with and without reduced motion
 *   - structure (a performance guard, not a timing threshold): the HTML carries the open explorer panel and the
 *     height reserve and nothing else, and the payload no second copy of the open one; the hero map's client
 *     props stay under a byte budget; the hero map, its outputs and its tabs exist once at phone and desktop
 *     widths (no duplicate mobile tree); every excerpt, on every tab, stays inside the 7-line window
 *   - explorer height: the card is exactly the same height on all five tabs, at every width `check:a11y-site`
 *     sweeps and at 200% text, with a negative control that takes the reserve out and proves the measurement
 *     sees the difference it is there to catch
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const arg = (key, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`${key}=`));
  if (hit) return hit.slice(key.length + 1);
  return process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : fallback;
};
const base = arg('--base', 'http://127.0.0.1:3000');
const FLOOR = 12;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
const failures = [];
// a check that hangs (a page that never settles) fails after this long instead of stalling the whole gate
const CHECK_TIMEOUT = 180_000;
/*
 * Contexts opened by the check that is running, so a failing check cannot leak one.
 *
 * Every check body closes its own context as its last statement, which means a check that fails
 * an assertion never reaches the close. With the ten first-view cells failing on every run — the
 * open owner decision — ten contexts were left open per run, each holding a page whose hero keeps
 * painting at 20 frames a second in the background. They accumulated through the run.
 *
 * This was written as the cause of the navigation stalls — `page.goto` with `networkidle` timing
 * out after 30s on an arbitrary cell per run — and it is NOT. Closing them changed nothing: the
 * stalls continued at the same rate on the next two runs, two and three of them, every one the
 * same timeout. The hypothesis is recorded as refuted rather than removed, because the leak was
 * real and worth closing on its own terms: a check that failed an assertion never reached the
 * close that was its last statement, so it left behind a page whose hero paints at 20 frames a
 * second for the rest of the run.
 */
const live = new Set();
let leaked = 0;

const check = async (name, fn) => {
  let timer;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${CHECK_TIMEOUT / 1000}s`)), CHECK_TIMEOUT);
      }),
    ]);
    console.log(`ok   ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 6).join('\n     ')}`);
  } finally {
    clearTimeout(timer);
    leaked += live.size;
    for (const context of live) await context.close().catch(() => {});
    live.clear();
  }
};

async function open({ width, height = 900, scale = 1, reducedMotion = 'reduce', blockStyles = false, blockScripts = false, cpu = 1, recordOrientation = false, hash = '' }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion });
  live.add(context);
  // Removed when it closes, however it closes, so `live` holds only contexts still open and the
  // count below is leaks rather than everything this gate ever opened. It counted the latter at
  // first and reported 71 a run, which is simply the number of checks.
  context.on('close', () => live.delete(context));
  await context.addInitScript(() => {
    try {
      localStorage.setItem('kx-consent', 'denied');
    } catch {}
  });
  if (recordOrientation) {
    // Read in a task after each frame, not in its rAF: rAF runs before the frame's layout and ResizeObserver
    // callbacks, so it would report a value the reader never sees. And only if the frame shows the list: the
    // page's sections arrive in a hidden element and are moved into place, and nobody is told anything before then.
    await context.addInitScript((selector) => {
      const seen = (window.__orientations = { frames: 0, values: [] });
      const { port1, port2 } = new MessageChannel();
      const onFrame = () => port2.postMessage(document.querySelector(selector)?.checkVisibility() ?? false);
      port1.onmessage = ({ data: shown }) => {
        if (shown) {
          const value = document.querySelector(selector).getAttribute('aria-orientation');
          seen.frames += 1;
          if (seen.values.at(-1) !== value) seen.values.push(value);
        }
        requestAnimationFrame(onFrame);
      };
      requestAnimationFrame(onFrame);
    }, HERO);
  }
  const page = await context.newPage();
  if (blockScripts) await page.route('**/_next/static/**/*.js', (route) => route.abort());
  if (cpu !== 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (blockStyles) await page.route('**/*.css', (route) => route.abort());
  if (scale !== 1) {
    // 200% text the way a reader sets it, as check:a11y-site does
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16 * scale, fixed: 13 * scale } });
  }
  /*
   * `load`, then the two things `networkidle` was standing in for.
   *
   * `networkidle` resolves when the page has had no more than two connections in flight for 500ms,
   * and it does not always resolve at all. Measured against this server, alone, with nothing else
   * running: 1 stall in 80 navigations with `networkidle` and 0 in 160 with `load`, medians 818ms
   * and 103ms. At roughly 73 navigations a run that 1.25% predicts about one stalled cell per run,
   * which is what this gate showed — five times in this session, on a different arbitrary check
   * each time, and it is what an earlier checkpoint recorded as three navigation-blocked fault
   * cells. The page settles; the wait condition does not.
   *
   * What it was relied on for is laid out and waited for instead: webfonts, because several checks
   * measure text geometry and a fallback face measures differently, and two animation frames, so
   * the first layout after hydration has happened. Neither can hang the way the old condition did.
   */
  await page.goto(`${base}/${hash}`, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  return { page, context };
}

const setDir = (page, dir) =>
  page.evaluate(async (d) => {
    document.documentElement.setAttribute('dir', d);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, dir);

/** Focus a tab in `list`, press keys, and return the selected tab's data-platform after each. */
async function walk(page, list, startPlatform, keys) {
  const tab = page.locator(`${list} [role="tab"][data-platform="${startPlatform}"]`);
  await tab.click();
  await page.waitForTimeout(100);
  const seen = [];
  for (const k of keys) {
    await page.keyboard.press(k);
    await page.waitForTimeout(50);
    seen.push(await page.locator(`${list} [role="tab"][aria-selected="true"]`).getAttribute('data-platform'));
  }
  return seen;
}

const HERO = '[data-hero-system-map] [role="tablist"]';
/** Wait for the map to be on screen: its section arrives hidden, and what it says before then reaches nobody. */
const heroShown = async (page) => {
  await page.locator(HERO).waitFor();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const EXPLORER = '[data-implementation-explorer] [role="tablist"]';

// ── tabs ───────────────────────────────────────────────────────────────────────────────────────────────────────
await check('hero tabs, desktop: horizontal, Left/Right follow reading order, live dir change', async () => {
  const { page, context } = await open({ width: 1440 });
  const list = page.locator(HERO);
  assert.equal(await list.getAttribute('aria-orientation'), 'horizontal');
  const platforms = await page.locator(`${HERO} [role="tab"]`).evaluateAll((t) => t.map((n) => n.dataset.platform));
  const [first, second] = platforms;
  assert.deepEqual(await walk(page, HERO, first, ['ArrowRight', 'ArrowLeft']), [second, first], 'LTR: Right moves forward');
  await setDir(page, 'rtl');
  assert.deepEqual(await walk(page, HERO, first, ['ArrowLeft', 'ArrowRight']), [second, first], 'RTL: Left moves forward');
  assert.deepEqual(await walk(page, HERO, first, ['End', 'Home']), [platforms.at(-1), first], 'Home/End reach the ends');
  await setDir(page, 'ltr');
  assert.deepEqual(await walk(page, HERO, first, ['ArrowRight']), [second], 'back to LTR without a reload');
  await context.close();
});

await check('hero tabs, phone: vertical, Up/Down move, Left/Right do not', async () => {
  const { page, context } = await open({ width: 390, height: 844 });
  const list = page.locator(HERO);
  await heroShown(page);
  assert.equal(await list.getAttribute('aria-orientation'), 'vertical');
  const platforms = await page.locator(`${HERO} [role="tab"]`).evaluateAll((t) => t.map((n) => n.dataset.platform));
  const [first, second] = platforms;
  assert.deepEqual(await walk(page, HERO, first, ['ArrowDown', 'ArrowUp']), [second, first], 'Down/Up move');
  assert.deepEqual(await walk(page, HERO, first, ['ArrowRight', 'ArrowLeft']), [first, first], 'Left/Right do nothing on a vertical list');
  await setDir(page, 'rtl');
  assert.deepEqual(await walk(page, HERO, first, ['ArrowDown', 'End', 'Home']), [second, platforms.at(-1), first], 'RTL: Down, End, Home');
  await context.close();
});

/*
 * The orientation on the painted page before React is there. The check above reads it after `load`, so it passes
 * or fails on how fast the runner hydrates. This one takes the race away: with every script file refused the map
 * never hydrates, which is the longest a slow phone can take.
 */
for (const [width, expected] of [[390, 'vertical'], [1440, 'horizontal']]) {
  await check(`hero tabs at ${width}px: ${expected} before hydration`, async () => {
    const { page, context } = await open({ width, blockScripts: true });
    await heroShown(page);
    assert.equal(await page.locator('[data-hero-tour]').count(), 0, 'the map hydrated, so this did not test the page before hydration');
    assert.equal(await page.locator(HERO).getAttribute('aria-orientation'), expected);
    await context.close();
  });
}

/*
 * On upright phones the map's box holds only its height for the page's first frame (`kx-next-frame`). A held height
 * that is not the real one moves everything below it, so any change to the map's height at these widths fails here.
 * The mark is gone once the page has loaded, so it is recorded as it is set.
 */
for (const [width, height, waits] of [[355, 740, true], [364, 740, true], [368, 740, true], [390, 844, true], [448, 900, true], [366, 740, false], [390, 1400, false], [1280, 800, false]]) {
  await check(`map at ${width}x${height}: ${waits ? 'the first frame holds its exact height' : 'nothing waits'}`, async () => {
    const { page, context } = await open({ width, height, blockScripts: true });
    await heroShown(page);
    assert.equal(await page.locator('html[data-kx-fresh]').count(), 0, 'the mark stayed after the page had loaded');
    const f = await page.locator('.kx-next-frame').evaluate((box) => {
      document.documentElement.dataset.kxFresh = '';
      const real = box.getBoundingClientRect().height;
      const waits = getComputedStyle(box).getPropertyValue('--kx-first-frame').trim() === 'hidden';
      box.style.contentVisibility = 'hidden';
      return { real, waits, held: box.getBoundingClientRect().height };
    });
    assert.equal(f.waits, waits);
    if (waits) assert.ok(Math.abs(f.held - f.real) < 0.5, `held ${f.held}px, really ${f.real}px`);
    if (waits) {
      await context.addInitScript(() => {
        window.__fresh = false;
        new MutationObserver(() => (window.__fresh ||= 'kxFresh' in document.documentElement.dataset)).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-kx-fresh'] });
      });
      const marks = async (go) => {
        await go();
        await heroShown(page);
        return page.evaluate(() => window.__fresh);
      };
      assert.equal(await marks(() => page.goto(`${base}/?fresh`)), true, 'a page opened fresh was not marked');
      assert.equal(await marks(() => page.reload()), false, 'a reload may start with the map on screen, so it must not wait');
      assert.equal(await marks(async () => { await page.goto('about:blank'); await page.goto(`${base}/#flagship`); }), false, 'a link to a place in the page must not wait');
    }
    await context.close();
  });
}

/*
 * That height is known for the default text size only. With any other size in the browser's settings the map is taller
 * or shorter, at widths that can still match the rule, so nothing may wait.
 */
for (const [width, height, font] of [[414, 844, 16], [390, 844, 14], [414, 844, 15], [414, 844, 17], [414, 844, 18], [448, 900, 19], [448, 900, 20], [448, 900, 32]]) {
  await check(`map at ${width}x${height}, default text ${font}px: ${font === 16 ? 'the first frame waits' : 'nothing waits'}`, async () => {
    const { page, context } = await open({ width, height, blockScripts: true });
    await (await context.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: font, fixed: 13 } });
    await context.addInitScript(() => {
      window.__marked = false;
      new MutationObserver(() => (window.__marked ||= 'kxFresh' in document.documentElement.dataset)).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-kx-fresh'] });
    });
    await page.goto(`${base}/?text=${font}`);
    await heroShown(page);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), `${font}px`, 'the text size was not applied');
    const waited = await page.locator('.kx-next-frame').evaluate((box) => {
      document.documentElement.dataset.kxFresh = '';
      return window.__marked && getComputedStyle(box).getPropertyValue('--kx-first-frame').trim() === 'hidden';
    });
    assert.equal(waited, font === 16);
    await context.close();
  });
}

// And across hydration: every value on a painted frame, with the CPU slowed so the two states are far apart.
await check('hero tabs, phone: never horizontal on a painted frame while the page hydrates', async () => {
  const { page, context } = await open({ width: 390, height: 844, cpu: 4, recordOrientation: true, reducedMotion: 'no-preference' });
  await page.locator('[data-hero-tour]').waitFor({ timeout: 30_000 }); // drawn only once the map has hydrated
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const seen = await page.evaluate(() => window.__orientations);
  assert.ok(seen.frames > 0, 'no painted frame was recorded');
  assert.deepEqual(seen.values, ['vertical'], `over ${seen.frames} frames`);
  await context.close();
});

await check('explorer tabs: Left/Right follow reading order, live dir change', async () => {
  const { page, context } = await open({ width: 1280 });
  await page.locator(EXPLORER).scrollIntoViewIfNeeded();
  const platforms = await page.locator(`${EXPLORER} [role="tab"]`).evaluateAll((t) => t.map((n) => n.dataset.platform));
  const [first, second] = platforms;
  assert.deepEqual(await walk(page, EXPLORER, first, ['ArrowRight', 'ArrowLeft']), [second, first], 'LTR: Right moves forward');
  await setDir(page, 'rtl');
  assert.deepEqual(await walk(page, EXPLORER, first, ['ArrowLeft', 'ArrowRight']), [second, first], 'RTL: Left moves forward');
  assert.deepEqual(await walk(page, EXPLORER, first, ['End', 'Home']), [platforms.at(-1), first], 'Home/End reach the ends');
  await context.close();
});

// ── scripting off ──────────────────────────────────────────────────────────────────────────────────────────────
for (const path of ['/', '/components', '/docs']) {
  await check(`without scripting, ${path} shows every heading and the footer`, async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, javaScriptEnabled: false });
    live.add(context);
    context.on('close', () => live.delete(context));
    const page = await context.newPage();
    await page.goto(`${base}${path}`, { waitUntil: 'load' });
    const { total, unseen } = await page.evaluate(() => {
      const all = [...document.querySelectorAll('h1, h2, footer')];
      const name = (n) => (n.matches('footer') ? 'footer' : n.textContent.trim().slice(0, 40));
      return {
        total: { headings: all.filter((n) => !n.matches('footer')).length, footers: all.filter((n) => n.matches('footer')).length },
        unseen: all.filter((n) => !n.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(name),
      };
    });
    assert.ok(total.headings > 0 && total.footers === 1, `nothing to look at: ${JSON.stringify(total)}`);
    assert.deepEqual(unseen, []);
    await context.close();
  });
}

// ── type floor ─────────────────────────────────────────────────────────────────────────────────────────────────
const SYSTEMS = '[data-hero-system-map], [data-implementation-explorer], [data-token-pipeline], [data-evidence-columns], [data-spotlight]';
for (const width of [390, 1440]) {
  await check(`type floor ${FLOOR}px in the Systems in Motion visuals at ${width}px`, async () => {
    const { page, context } = await open({ width });
    // render every chapter (content-visibility skips offscreen ones) and every tab panel of the explorer
    await page.evaluate(async () => {
      for (let y = 0; y < Math.min(document.body.scrollHeight, 100_000); y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
    });
    const small = [];
    const tabs = await page.locator(`${EXPLORER} [role="tab"]`).all();
    for (const t of [null, ...tabs]) {
      if (t) await t.click();
      small.push(
        ...(await page.evaluate(
          ({ sel, floor }) => {
            const out = [];
            for (const root of document.querySelectorAll(sel)) {
              const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
              for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                if (!n.textContent.trim()) continue;
                const el = n.parentElement;
                if (el.closest('[aria-hidden="true"]') && !el.closest('.kx-map-outputs')) continue;
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                if (el.closest('.sr-only')) continue;
                const px = parseFloat(cs.fontSize);
                if (px < floor - 0.01) out.push(`${px}px "${n.textContent.trim().slice(0, 40)}" in <${el.tagName.toLowerCase()} class="${el.className}">`);
              }
            }
            return out;
          },
          { sel: SYSTEMS, floor: FLOOR },
        )),
      );
    }
    assert.deepEqual([...new Set(small)], [], 'text under the floor');
    await context.close();
  });
}

// ── headline ───────────────────────────────────────────────────────────────────────────────────────────────────
for (const [width, scale] of [
  [320, 1], [375, 1], [390, 1], [768, 1], [1024, 1], [1280, 1], [1440, 1], [1920, 1],
  [320, 2], [768, 2], [1280, 2],
]) {
  await check(`headline keeps every word whole at ${width}px, ${scale * 100}% text`, async () => {
    const { page, context } = await open({ width, scale });
    const split = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const out = [];
      const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        for (const m of n.textContent.matchAll(/\S+/g)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const lines = new Set([...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)));
          if (lines.size > 1) out.push(m[0]);
        }
      }
      return { out, hyphens: getComputedStyle(h1).hyphens };
    });
    assert.notEqual(split.hyphens, 'auto', 'automatic hyphenation is on');
    assert.deepEqual(split.out, [], 'a word breaks across lines');
    await context.close();
  });
}

// ── the map ────────────────────────────────────────────────────────────────────────────────────────────────────
const mapFacts = (page) =>
  page.evaluate(() => {
    const map = document.querySelector('[data-hero-system-map]');
    const visible = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    const chips = [...map.querySelectorAll('[data-output]')];
    const tabs = [...map.querySelectorAll('[role="tab"]')];
    const traces = [...map.querySelectorAll('svg path.kx-trace')];
    // dashed = a visible dash pattern; a generated trace drawn with pathLength=1 and a dash of 1 is solid
    const dashed = (p) => {
      const d = getComputedStyle(p).strokeDasharray;
      if (d === 'none') return false;
      return !(p.getAttribute('pathLength') === '1' && parseFloat(d) >= 1);
    };
    const boundary = [...map.querySelectorAll('p')].find((p) => /Tokens generated/.test(p.textContent));
    // sample each trace, and report any point that falls inside an output it does not start or end at
    const box = map.getBoundingClientRect();
    const through = [];
    for (const p of traces) {
      const len = p.getTotalLength();
      const own = new Set();
      const ends = [p.getPointAtLength(0), p.getPointAtLength(len)];
      for (const c of chips) {
        const r = c.getBoundingClientRect();
        for (const e of ends) if (e.x + box.left >= r.left - 2 && e.x + box.left <= r.right + 2 && e.y + box.top >= r.top - 2 && e.y + box.top <= r.bottom + 2) own.add(c);
      }
      for (let i = 1; i < 40; i++) {
        const q = p.getPointAtLength((len * i) / 40);
        for (const c of chips) {
          if (own.has(c)) continue;
          const r = c.getBoundingClientRect();
          if (q.x + box.left > r.left + 1 && q.x + box.left < r.right - 1 && q.y + box.top > r.top + 1 && q.y + box.top < r.bottom - 1) {
            through.push(`${p.dataset.kind} trace crosses the ${c.dataset.output} output`);
          }
        }
      }
    }
    return {
      layout: map.dataset.mapLayout,
      mapWidth: Math.round(box.width),
      rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      chipsVisible: chips.filter(visible).length,
      chips: chips.length,
      chipWidths: chips.map((c) => Math.round(c.getBoundingClientRect().width)),
      tabsVisible: tabs.filter(visible).length,
      boundaryVisible: visible(boundary),
      generated: traces.filter((p) => p.dataset.kind === 'generated').map(dashed),
      written: traces.filter((p) => p.dataset.kind === 'written').map(dashed),
      through: [...new Set(through)],
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

for (const [width, dir] of [[320, 'ltr'], [390, 'ltr'], [390, 'rtl'], [768, 'ltr'], [1024, 'ltr'], [1280, 'ltr'], [1440, 'ltr'], [1440, 'rtl'], [1920, 'ltr']]) {
  await check(`map at ${width}px ${dir.toUpperCase()}: generated layer, boundary, equal-width outputs, dashed written layer, no trace through another output`, async () => {
    const { page, context } = await open({ width, height: width < 600 ? 844 : 900 });
    await setDir(page, dir);
    await page.waitForTimeout(200);
    await page.locator('[data-hero-system-map]').scrollIntoViewIfNeeded();
    const f = await mapFacts(page);
    // the map switches from rows to columns at a container width of 34rem
    assert.equal(f.layout, f.mapWidth >= 34 * f.rem ? 'columns' : 'rows', `layout at a ${f.mapWidth}px map`);
    assert.ok(f.chips >= 1 && f.chipsVisible === f.chips, `generated outputs on screen: ${f.chipsVisible}/${f.chips}`);
    assert.ok(f.chips < f.tabsVisible, `${f.chips} outputs feed ${f.tabsVisible} platforms`);
    assert.ok(f.boundaryVisible, 'the token boundary is on screen');
    assert.equal(f.generated.length, f.chips, 'one generated trace per output');
    assert.equal(f.written.length, f.tabsVisible, 'one written trace per platform');
    assert.ok(f.generated.every((d) => !d), 'generated traces are solid');
    assert.ok(f.written.every((d) => d), 'written traces are dashed');
    assert.deepEqual(f.through, [], 'a trace runs through an output it does not belong to');
    // every generated output is one card of the same size: fan-out is shown by the traces, not by a wider card
    assert.equal(
      Math.max(...f.chipWidths) - Math.min(...f.chipWidths) <= 1,
      true,
      `the outputs are not equal width: ${f.chipWidths.join(', ')}`,
    );
    assert.ok(f.overflow <= 0, `horizontal overflow ${f.overflow}px`);
    await context.close();
  });
}

// 200% text on a phone: beside each other the two columns leave a platform's name about 29px, one or two letters a
// line. There the map is one column, each generated file directly above the platforms that read it.
for (const [width, dir] of [[320, 'ltr'], [390, 'ltr'], [390, 'rtl']]) {
  await check(`map at ${width}px ${dir.toUpperCase()}, 200% text: words stay whole, each output sits above its platforms`, async () => {
    const { page, context } = await open({ width, height: 844, scale: 2 });
    await setDir(page, dir);
    await page.locator('[data-hero-system-map]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const f = await page.evaluate(() => {
      const map = document.querySelector('[data-hero-system-map]');
      const split = [];
      const words = [...map.querySelectorAll('.kx-map-source p:first-child, .kx-map-tab-text > span')].flatMap((el) => [...el.childNodes]).filter((n) => n.nodeType === 3);
      for (const n of words) {
        for (const m of n.data.matchAll(/[A-Za-z]+/g)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) split.push(m[0]);
        }
      }
      const cards = [...map.querySelectorAll('[data-output], [role="tab"]')]
        .map((el) => ({ id: el.dataset.output ?? el.dataset.platform, output: el.hasAttribute('data-output'), r: el.getBoundingClientRect() }))
        .sort((a, b) => a.r.top - b.r.top);
      return {
        split,
        words: words.length,
        order: cards.map((c) => (c.output ? `[${c.id}]` : c.id)).join(' '),
        overlap: cards.some((c, i) => i > 0 && c.r.top < cards[i - 1].r.bottom - 1),
        tabs: [...map.querySelectorAll('[role="tab"]')].map((t) => t.dataset.platform).join(' '),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert.ok(f.words >= 5, `only ${f.words} labels were read`);
    assert.deepEqual(f.split, [], 'the token name or a platform label breaks inside a word');
    assert.equal(f.overlap, false, `cards overlap: ${f.order}`);
    assert.match(f.order, /^(\[\S+\]( [^[\s]+)+ ?)+$/, `an output has no platform under it: ${f.order}`);
    assert.equal(f.order.replace(/\[\S+\] /g, ''), f.tabs, 'the platforms read in the order the arrow keys move');
    assert.ok(f.overflow <= 0, `horizontal overflow ${f.overflow}px`);
    await context.close();
  });
}

// ---- page height: the drawings never feed their own measurement back -----------------------------------------------
/*
 * The hero map and the trace layers measure their host and draw into an overlay inside it, so a measured size in
 * any layout property of that overlay is a feedback loop: the host grows, the ResizeObserver fires, it measures
 * again. It ran at tens of thousands of pixels a second when the overlay took its height from the measurement.
 *
 * The overlay therefore takes its size from its own `inset` and only its `viewBox` from the measurement, and it
 * is positioned inline so it stays out of flow even when the stylesheet never arrives. Both halves are checked
 * here: with the page's CSS, and with it blocked, which is the condition that put the overlay back in flow.
 *
 * `pointer-events` is inline for the same reason. With no stylesheet the overlay has no positioned ancestor, so
 * its `inset: 0` resolves against the viewport and it covers the page; a hit-test grid over each overlay proves
 * the page behind it is still reachable. Scrolled first, because the sections are `content-visibility: auto` and
 * an overlay in a skipped subtree has no geometry to test.
 */
const TRACES = '[data-trace-layer], [data-map-traces]';
for (const blockStyles of [false, true]) {
  await check(`overlays: page height settles, nothing grabs a click${blockStyles ? ', with the stylesheet blocked' : ''}`, async () => {
    const { page, context } = await open({ width: 1440, blockStyles });
    const height = () => page.evaluate(() => document.documentElement.scrollHeight);
    await page.waitForTimeout(1000);
    const settled = await height();
    await page.waitForTimeout(3000);
    const later = await height();
    // the loop grew the page by tens of thousands of px a second, so this tolerance still separates it from a
    // late font or a lazily decoded image
    assert.ok(later - settled < 500, `page grew from ${settled}px to ${later}px over 3s while idle`);
    assert.ok(later < 60_000, `page is ${later}px tall`);
    const measured = await page
      .locator(TRACES)
      .evaluateAll((svgs) => svgs.filter((s) => s.hasAttribute('width') || s.hasAttribute('height')).length);
    assert.equal(measured, 0, 'a trace overlay carries a width/height attribute, which its measurement can reach');
    const inFlow = await page.locator(TRACES).evaluateAll((svgs) => svgs.filter((s) => getComputedStyle(s).position !== 'absolute').length);
    assert.equal(inFlow, 0, 'a trace overlay is in flow, so its drawing takes part in the layout it measures');

    // hit testing: walk the page first so no overlay is inside a skipped `content-visibility: auto` subtree
    for (let i = 0; i < 20; i += 1) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(80);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    const grabbed = await page.evaluate((sel) => {
      let tested = 0;
      let onOverlay = 0;
      for (const svg of document.querySelectorAll(sel)) {
        svg.scrollIntoView({ block: 'center' });
        const box = svg.getBoundingClientRect();
        for (let fx = 0.05; fx < 1; fx += 0.05) {
          for (let fy = 0.05; fy < 1; fy += 0.05) {
            const x = box.left + box.width * fx;
            const y = box.top + box.height * fy;
            if (x < 1 || y < 1 || x > window.innerWidth - 1 || y > window.innerHeight - 1) continue;
            tested += 1;
            const top = document.elementFromPoint(x, y);
            if (top && (top === svg || svg.contains(top))) onOverlay += 1;
          }
        }
      }
      return { tested, onOverlay };
    }, TRACES);
    assert.ok(grabbed.tested > 100, `only ${grabbed.tested} hit-test points landed inside an overlay's box`);
    assert.equal(grabbed.onOverlay, 0, `${grabbed.onOverlay} of ${grabbed.tested} points hit a decorative overlay instead of the page`);
    await context.close();
  });
}

// ---- the hero tour: platforms change on their own, and WCAG 2.2.2 holds ---------------------------------------------
const heroSelected = (page) => page.locator(`${HERO} [role="tab"][aria-selected="true"]`).getAttribute('data-platform');

await check('hero tour: advances on its own, holds under the pointer, pauses from its button, stops on a choice', async () => {
  const { page, context } = await open({ width: 1440, reducedMotion: 'no-preference' });
  await page.locator('[data-hero-system-map]').scrollIntoViewIfNeeded();
  await page.mouse.move(0, 890); // keep the pointer off the map
  await page.locator('[data-hero-system-map]').scrollIntoViewIfNeeded();
  const first = await heroSelected(page);
  await page.waitForTimeout(5500);
  const second = await heroSelected(page);
  assert.notEqual(second, first, 'the tour did not advance');
  // the pointer on the map holds it
  await page.locator('[data-hero-system-map]').hover();
  await page.waitForTimeout(5500);
  assert.equal(await heroSelected(page), second, 'the tour advanced under the pointer');
  await page.mouse.move(0, 890);
  // the button pauses it, by keyboard, and says so
  const button = page.locator('[data-hero-tour]');
  await button.focus();
  await page.keyboard.press('Enter');
  assert.equal(await button.getAttribute('aria-pressed'), 'true', 'pause is not reflected in aria-pressed');
  await button.evaluate((b) => b.blur());
  const held = await heroSelected(page);
  await page.waitForTimeout(5500);
  assert.equal(await heroSelected(page), held, 'the tour advanced while paused');
  // play resumes it; choosing a platform stops it again
  await button.click();
  await page.mouse.move(0, 890);
  await page.waitForTimeout(5500);
  assert.notEqual(await heroSelected(page), held, 'play did not resume the tour');
  await page.evaluate(() => localStorage.removeItem('kx-hero-tour'));
  const tabs = page.locator(`${HERO} [role="tab"]`);
  await tabs.last().click();
  const chosen = await heroSelected(page);
  await page.mouse.move(0, 890);
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(5500);
  assert.equal(await heroSelected(page), chosen, "the tour overrode the reader's choice");
  await context.close();
});

await check('hero tour: none under reduced motion, and no pause button', async () => {
  const { page, context } = await open({ width: 1440 });
  await page.mouse.move(0, 890);
  await page.locator('[data-hero-system-map]').scrollIntoViewIfNeeded();
  const first = await heroSelected(page);
  await page.waitForTimeout(5500);
  assert.equal(await heroSelected(page), first, 'the tour ran under reduced motion');
  assert.equal(await page.locator('[data-hero-tour]').count(), 0, 'a pause button with nothing to pause');
  await context.close();
});

// ── chapter address ────────────────────────────────────────────────────────────────────────────────────────────
// The chapters above it are placeholders until they render, so this is only true once the page has stopped moving.
// A fresh load in normal motion may end lower by the hero tour's 48px pause row, which arrives while the page glides.
for (const width of [390, 1280]) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    for (const opened of ['opened fresh', 'followed inside the page']) {
      await check(`#flagship at ${width}px, ${reducedMotion === 'reduce' ? 'reduced' : 'normal'} motion, ${opened}: the chapter lands under the header`, async () => {
        const fresh = opened === 'opened fresh';
        const { page, context } = await open({ width, height: 844, reducedMotion, hash: fresh ? '#flagship' : '' });
        if (!fresh) {
          if (reducedMotion === 'no-preference') await page.locator('[data-hero-system-map] button[aria-pressed]').waitFor();
          await page.evaluate(() => { location.hash = 'flagship'; });
        }
        const { top, want } = await page.evaluate(async () => {
          const target = document.getElementById('flagship');
          for (let still = 0, last = NaN; still < 10; still = scrollY === last ? still + 1 : 0) {
            last = scrollY;
            await new Promise((r) => setTimeout(r, 100));
          }
          return {
            top: target.getBoundingClientRect().top,
            want: parseFloat(getComputedStyle(target).scrollMarginTop) + parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
          };
        });
        const lower = fresh && reducedMotion === 'no-preference' ? 50 : 2;
        assert.ok(top >= want - 2 && top <= want + lower, `the chapter stopped at ${Math.round(top)}px, not ${want}px`);
        await context.close();
      });
    }
  }
}

// ---- structure: what the page sends before anyone interacts with it ----------------------------------------------

/** The page's raw HTML and the decoded React payload that rides with it (in which elements are JSON, never `<pre`). */
async function rawPage() {
  const html = await (await fetch(`${base}/`)).text();
  let flight = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) flight += JSON.parse(m[1]);
  return { html, flight };
}

/** The JSON object that starts at `start` in `text`, by brace matching (strings respected). */
function objectAt(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  throw new Error('unterminated object');
}

const EXCERPT_LINES = 7; // lib/systems-in-motion.ts cuts every excerpt to a 7-line window
const HERO_PROPS_BUDGET = 4096; // the hero map's serialized props: token, outputs, platforms, theme facts

/*
 * The open panel and ONE more: the height reserve.
 *
 * The explorer's panels are not the same height, and only one is mounted, so the card used to resize under the
 * reader on every tab change. The tallest panel is therefore also rendered, inert and invisible, in the same
 * grid cell as the open one, which holds the card at that height whatever is open (`explorer-tabs.tsx`). That
 * is a deliberate loosening of this guard from one panel to two, and no further: the three panels that are
 * neither open nor the reserve must still reach the page as data only.
 */
const EXPLORER_PANELS_IN_HTML = 2;

await check('structure: the explorer sends the open panel and the reserve as HTML, the rest as data only', async () => {
  const { html, flight } = await rawPage();
  const panels = (html.match(/class="kx-code-facts"/g) ?? []).length; // one facts list per rendered panel
  assert.equal(panels, EXPLORER_PANELS_IN_HTML, `${panels} explorer panels in the HTML; the open one and the reserve belong there`);
  // the copy control and the keyboard-reachable scroller belong to the OPEN panel; the reserve renders neither
  const at = html.indexOf('data-explorer-reserve=""');
  assert.ok(at > -1, 'no height reserve in the explorer markup');
  const opening = html.slice(at, html.indexOf('>', at));
  assert.ok(opening.includes('aria-hidden="true"'), 'the reserve is in the accessibility tree');
  assert.ok(opening.includes('inert'), 'the reserve is not inert');
  const end = html.indexOf('kx-code-facts', at);
  const inside = html.slice(at, end > -1 ? end : html.length);
  assert.ok(opening.includes('invisible'), 'the reserve is not hidden from paint');
  assert.ok(!inside.includes('Copy the '), 'the reserve renders a copy control');
  assert.ok(!inside.includes('role="region"'), 'the reserve renders a focusable code region');
  // the open panel's code blocks ride once in the payload for hydration; the reserve's ride once beside them,
  // and nothing else does — the count is per FILE, since the reserve is the panel that shows two
  const pres = (html.match(/<pre\b[^>]*class="kx-code /g) ?? []).length;
  const trees = flight.split('kx-code font-mono').length - 1;
  assert.ok(trees <= pres, `${trees} explorer code trees in the React payload for ${pres} in the HTML`);
});

await check(`structure: hero map props stay under ${HERO_PROPS_BUDGET} bytes (static evidence stays on the server)`, async () => {
  const { flight } = await rawPage();
  const at = flight.indexOf('{"token":');
  assert.ok(at >= 0, 'hero map props not found in the payload');
  const size = Buffer.byteLength(objectAt(flight, at));
  assert.ok(size <= HERO_PROPS_BUDGET, `hero map props are ${size} bytes`);
});

for (const width of [390, 1440]) {
  await check(`structure at ${width}px: one hero map, one explorer, open panel + reserve, at most ${EXCERPT_LINES} lines per file`, async () => {
    const { page, context } = await open({ width });
    const f = await page.evaluate(() => {
      const count = (sel) => document.querySelectorAll(sel).length;
      return {
        maps: count('[data-hero-system-map]'),
        heroTabs: count('[data-hero-system-map] [role="tab"]'),
        outputs: count('[data-hero-system-map] .kx-map-outputs'),
        tablists: count('[data-hero-system-map] .kx-map-tabs'),
        explorers: count('[data-implementation-explorer]'),
        explorerTabs: count('[data-implementation-explorer] [role="tab"]'),
        pres: count('[data-implementation-explorer] pre.kx-code'),
        // the reserve is one panel's worth of markup, and it is the only hidden one
        reserves: count('[data-explorer-reserve]'),
        lines: [...document.querySelectorAll('[data-implementation-explorer] pre.kx-code')].map(
          (p) => p.querySelectorAll('.kx-ln').length,
        ),
      };
    });
    // one adaptive structure: a phone gets the same tree laid out as rows, never a second copy
    assert.equal(f.maps, 1, `${f.maps} hero maps`);
    assert.equal(f.heroTabs, 5, `${f.heroTabs} hero platform tabs`);
    assert.equal(f.outputs, 1, `${f.outputs} output layers`);
    assert.equal(f.tablists, 1, `${f.tablists} hero tab lists`);
    assert.equal(f.explorers, 1, `${f.explorers} explorers`);
    assert.equal(f.explorerTabs, 5, `${f.explorerTabs} explorer tabs`);
    assert.ok(f.reserves <= 1, `${f.reserves} inert reserves; the card reserves one panel's height, not more`);
    assert.ok(f.lines.every((n) => n >= 1 && n <= EXCERPT_LINES), `excerpt line counts ${f.lines}`);
    // switching tabs mounts that panel and only that one, still inside the line window
    const platforms = await page.locator(`${EXPLORER} [role="tab"]`).evaluateAll((t) => t.map((n) => n.dataset.platform));
    for (const platform of platforms.slice(1)) {
      await page.locator(`${EXPLORER} [role="tab"][data-platform="${platform}"]`).click();
      const g = await page.evaluate(() => [...document.querySelectorAll('[data-implementation-explorer] pre.kx-code')].map((p) => p.querySelectorAll('.kx-ln').length));
      assert.ok(g.length >= 1 && g.every((n) => n >= 1 && n <= EXCERPT_LINES), `${platform}: excerpt line counts ${g}`);
      const shown = await page.locator('[data-implementation-explorer] [role="tabpanel"]:not([hidden])').count();
      assert.equal(shown, 1, `${platform}: ${shown} panels mounted`);
      const hidden = await page.evaluate(() => document.querySelectorAll('[data-explorer-reserve]').length);
      assert.ok(hidden <= 1, `${platform}: ${hidden} inert reserves`);
    }
    await context.close();
  });
}

/*
 * The explorer's height, on every tab.
 *
 * The defect: the explorer mounts one panel at a time and the panels are not the same height — Angular's shows
 * two files where the others show one, and the file paths and the evidence line wrap to different numbers of
 * lines at different widths and text sizes. Changing tabs therefore changed the height of the card and moved
 * everything below it. Measured on the commit before the fix: 217px of movement at 1280px and 714px at 320px /
 * 200% text, in every one of the ten views below.
 *
 * The contract: the card is EXACTLY the same height on all five tabs, in every view. Exactly, not within a
 * tolerance — the reserve is the tallest panel itself laid out under the open one, so an equal height is what
 * the layout produces rather than what a number approximates. A tolerance here would hide the first few pixels
 * of any future drift, which is the whole quantity worth watching.
 *
 * The negative control: the same measurement is taken again with the reserve removed from the document. That is
 * the broken layout this gate exists to catch, and the run fails if the measurement does NOT see it move. A
 * height check that cannot tell a reserved card from an unreserved one measures nothing.
 */
const EXPLORER_CARD = '[data-implementation-explorer]';

/** The card's height on each tab, in order, at the current viewport. */
async function cardHeights(page) {
  const platforms = await page.locator(`${EXPLORER} [role="tab"]`).evaluateAll((t) => t.map((n) => n.dataset.platform));
  const out = [];
  for (const platform of platforms) {
    await page.locator(`${EXPLORER} [role="tab"][data-platform="${platform}"]`).click();
    await page.waitForTimeout(100); // the panel swap is synchronous; this settles the layout around it
    const h = await page.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().height, EXPLORER_CARD);
    out.push([platform, Math.round(h)]);
  }
  return out;
}

const shown = (rows) => rows.map(([p, h]) => `${p} ${h}px`).join(', ');

/*
 * Three widths rather than five, at both text sizes: a phone at the narrowest width the site supports, a
 * tablet, and a desktop. Each view is a page load and ten tab changes, and the defect is a property of the
 * layout rather than of a breakpoint — it was the same 217px at 768, 1024 and 1280 before the fix. 320 and
 * 200% text are in because that is where it was largest (714px) and where a reserved height most easily runs
 * short.
 */
for (const [name, width, scale] of [
  ['small-phone', 320, 1],
  ['tablet', 768, 1],
  ['desktop', 1280, 1],
  ['small-phone', 320, 2],
  ['tablet', 768, 2],
  ['desktop', 1280, 2],
]) {
  await check(`explorer height at ${name}/${width}px/text${scale * 100}%: the same on every tab, and the control proves it`, async () => {
    const { page, context } = await open({ width, scale });
    try {
      await page.locator(EXPLORER).scrollIntoViewIfNeeded();
      const held = await cardHeights(page);
      const heights = held.map(([, h]) => h);
      const spread = Math.max(...heights) - Math.min(...heights);
      assert.equal(spread, 0, `the card changes height between tabs: ${shown(held)}`);

      // Negative control: with the reserve out of the layout the card is content-sized again, and these numbers
      // must move. `display:none` rather than removing the node — the reserve is React's to own, and tearing it
      // out of the DOM makes the next tab change fail to reconcile and takes the whole explorer with it, which
      // would read as a spectacular pass.
      const hid = await page.evaluate(() => {
        const el = document.querySelector('[data-explorer-reserve]');
        if (!el) return false;
        el.style.display = 'none';
        return true;
      });
      assert.ok(hid, 'control: no reserve to take out of the layout');
      const unheld = await cardHeights(page);
      const bare = unheld.map(([, h]) => h);
      const bareSpread = Math.max(...bare) - Math.min(...bare);
      assert.ok(
        bareSpread > 0,
        `control: the card did not change height with the reserve removed (${shown(unheld)}) — ` +
          'this measurement cannot see the defect it is here to catch',
      );
      console.log(`     ${name}/${width}px/text${scale * 100}%: held ${heights[0]}px on every tab; control spread ${bareSpread}px`);
    } finally {
      await context.close();
    }
  });
}

/*
 * The hero's decorative glow, and what it is allowed to touch.
 *
 * The glow is placed from a corner rather than centred, so one offset means different things at different
 * widths: anchored to the top it sits under the system map while the map is beside the copy, but below
 * `lg-rem` the map moves under the copy and the same offset puts the gradient over the headline and the
 * lede instead. Which case a width is in is read from the hero grid's own resolved columns rather than from
 * a breakpoint this file holds a second copy of. That is not only a composition question. The lede is `muted-foreground` at 16px, which
 * clears WCAG AA by 0.60 in light theme, and a gradient over it spent 0.82 of that: measured at 390px it
 * took the most adverse background pixel under the paragraph's glyphs to 4.28:1 against the 4.5 floor,
 * with 39% of those glyph pixels below it, across roughly 320px to 740px.
 *
 * axe cannot catch this. It will not resolve a background behind a gradient, so `color-contrast` reports
 * "incomplete" rather than a violation — the hero passes `check:a11y-site` either way. This is the check
 * that does not, which is why it samples rendered pixels instead of asking axe.
 *
 * These were written against the defect rather than against the fix: with the old placement restored in
 * the same build, the placement checks fail at 320, 390 and 768 and the contrast checks fail there at
 * 4.28:1, 4.28:1 and 4.47:1. They are not equivalent to each other, and an independent review measured
 * where each stops. Placement is the strict one: a different offset moves the box and fails it while the
 * lede still reads 4.98:1 and passes. Contrast is the backstop, for a regression that leaves the box where
 * it is. Neither sees the gradient itself, which is why the tint check below exists.
 */
const AA = 4.5; // WCAG 1.4.3 for text under 18.66px, which the lede is at every width
const COPY = '[data-hero-copy]'; // the hero's copy column, hooked for this check rather than matched on a utility class
const LEDE = 'h1.kx-hero-title + p';
// What the glow may add to the page underneath it, as a per-channel 0-255 delta, measured by hiding it.
//
// The owner asked for a clearly visible circular light spot confined to the art, so this is a band rather
// than a ceiling: a floor says the light is actually there, a ceiling says it is still light and not a
// wash. The band was widened from a bare `<= 40` when the hero became the OH38WC1 mesh, whose aura is the
// atmosphere the facets float in rather than a faint tint behind a solid, and the pair of numbers is what
// the old single ceiling documented about itself.
//
// What each bound excludes, measured on this build: the glow renders at a 75 delta. The floor of 55 fails
// the aura at `opacity: 0.45`, where the light spot stops reading as a light spot (measured 34). The
// ceiling of 110 fails it when the radial gradient is replaced by a flat saturated circle (measured 215
// for `#28c7d9`, 232 for navy) — a disc of colour sitting on the page instead of atmosphere behind the
// facets. Changing the blur alone does NOT reach the ceiling: `blur(6px)` instead of 22px measures 75,
// the same as shipped, because the gradient's own centre is already its brightest pixel and sharpening
// the falloff does not raise the peak. Both bounds are exercised in
// scripts/home-systems-negative-controls.mjs. The independent copy-overlap and rendered-AA checks above
// protect readable text whatever this band allows.
const MIN_TINT = 55;
const MAX_TINT = 110;

/** WCAG relative luminance of one sRGB triple. */
const luminance = (r, g, b) => {
  const f = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * The worst contrast any part of `selector`'s text has against what is actually rendered behind it.
 *
 * WCAG assumes one flat background and a gradient has none, so this takes the conservative reading: hide
 * the text, screenshot each line box of it, and compare the element's own colour against the most adverse
 * background pixel under that line. The mean would be the generous reading — at 390px it gave 4.59:1 for a
 * paragraph whose worst point was 4.28:1, which is the difference between reporting this defect and
 * missing it.
 */
async function worstTextContrast(page, selector) {
  const info = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    return {
      lines: [...range.getClientRects()].map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height })),
      color: getComputedStyle(el).color,
    };
  }, selector);
  assert.ok(info, `${selector} is not on the page`);
  assert.ok(info.lines.length, `${selector} renders no text`);

  // Wait for the hide to be *painted*, not merely parsed. A fixed 100ms wait here was enough almost always
  // and not always: at 1440px this check reported the lede's worst point as 1.29:1, which is the signature of
  // the glyphs still being in the shot — the text's own colour against its antialiased edge. The negative
  // control in scripts/home-systems-negative-controls.mjs reproduces that number by skipping the hide, so a
  // reading near 1:1 means the instrument, not the page. Two frames after the computed style has actually
  // changed is the guarantee the timeout was standing in for.
  await page.addStyleTag({ content: `${selector} { visibility: hidden !important }` });
  await page.waitForFunction(
    (sel) => getComputedStyle(document.querySelector(sel)).visibility === 'hidden',
    selector,
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const [r, g, b] = info.color.match(/[\d.]+/g).map(Number);
  const text = luminance(r, g, b);
  let worst = Infinity;
  for (const line of info.lines) {
    // inset by a pixel: the glyph box's own edge carries the antialiasing of whatever sits beside it
    // `fullPage` so the clip is document-relative: a viewport-bounded shot throws on a line below the fold,
    // and that reads as a contrast failure rather than as the tooling problem it is
    const clip = {
      x: Math.round(line.x + scroll.x) + 1,
      y: Math.round(line.y + scroll.y) + 1,
      width: Math.round(line.w) - 2,
      height: Math.round(line.h) - 2,
    };
    if (clip.width < 1 || clip.height < 1 || clip.y < 0) continue;
    const shot = (await page.screenshot({ clip, fullPage: true })).toString('base64');
    const seen = await page.evaluate(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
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
  assert.ok(Number.isFinite(worst), `${selector}: no line box could be sampled`);
  return worst;
}

/*
 * RETIRED 2026-12-23, and replaced below: the polygon hero's glow checks.
 *
 * They asked, at 320/390/768/1024/1440: is the glow mostly over the artwork (>25%), mostly off
 * the copy column (0% at one column, <10% at two), and anchored to the top of the artwork rather
 * than the bottom? Recorded measurements from that era, kept because they are the composition the
 * owner approved: the copy column's edge sat inside the glow's box at 2.6% at 1024 and 0% at 1440.
 *
 * They were written against `.kx-polygon-aura` and `.kx-hero-polygon`. R04 has neither: the light
 * is painted inside the canvas, so there is no element whose box can be read. The checks did not
 * weaken, they lost their subject — they failed with "hero, glow, copy column and system map are
 * all on the page" at all five widths, in a gate CI runs at a11y-site.yml:281.
 *
 * The question they protected is the one that still matters, and it is the product rule that
 * decoration must not compete with the primary call to action. So it is asked again below, of R04,
 * and asked harder: where the polygon version read a DOM box and trusted it to be where the light
 * was, this one samples the canvas's own pixels and finds where the light actually is.
 */
for (const width of [320, 390, 768, 1024, 1440]) {
  await check(`hero light at ${width}px: on the artwork, off the copy`, async () => {
    const { page, context } = await open({ width });
    await page.locator('.kx-bio-stage').scrollIntoViewIfNeeded();
    /*
     * Wait for the canvas to carry light, not for `data-running`.
     *
     * This gate opens every context with `reducedMotion: 'reduce'`, where R04 draws the scene once
     * and stands still on purpose: `data-running` is false and stays false, so waiting on it timed
     * out at all five widths and accused a page that was drawing correctly. Reduced motion is also
     * the right setting to ask this question under — decoration must stay off the type whether or
     * not it animates.
     *
     * Lit pixels are the precondition the sampling actually needs, and an unpainted canvas is
     * uniformly transparent, so it would otherwise satisfy "no light on the copy" by having no
     * light at all.
     */
    await page.waitForFunction(
      () => {
        const c = document.querySelector('.kx-bio-stage canvas');
        if (!c?.width) return false;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 20) return true;
        return false;
      },
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(200);
    /*
     * Planted defects, so the instrument is shown to fail. Each is the failure the assertions
     * below exist to catch, and each is applied after the scene has painted, so the plant is the
     * only thing that changes.
     *
     *   light-on-the-copy   the stage is moved over the copy column, which is the composition
     *                       rule inverted: decoration competing with the primary call to action.
     *   unlit-canvas        the canvas is cleared, which is how a sampling check passes for the
     *                       wrong reason — no light on the type because there is no light.
     *   artwork-in-the-type the stage is pulled up past the copy's end at one column.
     */
    const plant = process.env.KX_HOME_NC;
    if (plant) {
      await page.evaluate((which) => {
        const stage = document.querySelector('.kx-bio-stage');
        const copy = document.querySelector('[data-hero-copy]');
        if (which === 'unlit-canvas') {
          const c = stage.querySelector('canvas');
          c.getContext('2d').clearRect(0, 0, c.width, c.height);
        } else if (which === 'light-on-the-copy') {
          const c = copy.getBoundingClientRect();
          Object.assign(stage.style, {
            position: 'fixed', left: `${c.left}px`, top: `${c.top}px`,
            width: `${c.width}px`, height: `${c.height}px`, zIndex: '99',
          });
        } else if (which === 'artwork-in-the-type') {
          Object.assign(stage.style, { position: 'fixed', top: '0px', left: '0px' });
        }
      }, plant);
      await page.waitForTimeout(150);
    }
    const f = await page.evaluate(
      ({ copySel }) => {
        const stage = document.querySelector('.kx-bio-stage');
        const canvas = stage?.querySelector('canvas');
        const copy = document.querySelector(copySel);
        if (!stage || !canvas || !copy) return null;
        const box = (el) => el.getBoundingClientRect();
        const share = (a, b) => {
          const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          return (100 * w * h) / (b.width * b.height);
        };
        const ctx = canvas.getContext('2d');
        const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        // Weight by alpha as well as luminance: the scene is drawn on transparency, so a bright
        // pixel at alpha 8 is not light the reader sees, and a centroid that ignored alpha would
        // drift toward the faintest plankton rather than the bell.
        let sum = 0, sx = 0, sy = 0, peak = 0, lit = 0;
        for (let i = 0; i < px.length; i += 4) {
          const a = px[i + 3] / 255;
          if (a < 0.08) continue;
          const l = a * (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
          if (l < 0.06) continue;
          const p = (i / 4) | 0;
          sum += l; sx += (p % canvas.width) * l; sy += ((p / canvas.width) | 0) * l;
          if (l > peak) peak = l;
          lit++;
        }
        if (!sum) return { unlit: true, stage: box(stage), copy: box(copy) };
        // Canvas pixels are device pixels; map the centroid back to CSS space before comparing
        // it with boxes that are in CSS pixels.
        const b = box(canvas);
        const cx = b.left + (sx / sum) * (b.width / canvas.width);
        const cy = b.top + (sy / sum) * (b.height / canvas.height);
        const grid = copy.parentElement;
        const columns = getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(Boolean).length;
        const c = box(copy), st = box(stage);
        return {
          columns, cx, cy, peak, litShare: (100 * lit) / (canvas.width * canvas.height),
          inStage: cx >= st.left && cx <= st.right && cy >= st.top && cy <= st.bottom,
          inCopy: cx >= c.left && cx <= c.right && cy >= c.top && cy <= c.bottom,
          stageOnCopy: share(st, c),
          stageTop: st.top, copyBottom: c.bottom,
        };
      },
      { copySel: COPY },
    );
    assert.ok(f, 'hero stage, canvas and copy column are all on the page');
    // Instrument first: a conclusion drawn from an unpainted canvas is worth nothing.
    assert.ok(!f.unlit, 'the canvas carries no lit pixels at all — the scene did not paint');
    assert.ok(f.peak > 0.15, `the brightest pixel is only ${f.peak.toFixed(3)} — the scene is barely drawn`);
    /*
     * Visible, and bounded. Measured 2026-12-23 across 320/390/768/1024/1440 in both themes:
     * lit share 10.4%–17.1%, peak 0.777–0.933, and light tracks dark within 0.6 points. The lower
     * bound catches a scene that has faded to nothing; the upper bound is what carries over from
     * the retired `hero glow: the circular light spot is visible and bounded` — decoration that
     * washed half the stage would satisfy an unqualified test and still fail a reader.
     */
    assert.ok(f.litShare > 5, `only ${f.litShare.toFixed(1)}% of the canvas is lit`);
    assert.ok(f.litShare < 45, `${f.litShare.toFixed(1)}% of the canvas is lit — the decoration washes the stage`);
    assert.ok(f.columns === 1 || f.columns === 2, `the hero grid resolved to ${f.columns} columns`);
    // Where the light is: inside the artwork, never on the type.
    assert.ok(f.inStage, 'the centre of the light falls outside the artwork stage');
    assert.ok(!f.inCopy, 'the centre of the light falls inside the copy column');
    if (f.columns === 1) {
      // One column: the artwork is below the copy and must not reach back up into the type.
      assert.ok(
        f.stageTop >= f.copyBottom,
        `the artwork starts at ${Math.round(f.stageTop)}px, above the copy's end at ${Math.round(f.copyBottom)}px`,
      );
    } else {
      // Two columns: the artwork sits beside the copy. A bound, not nothing — artwork spread across
      // the whole hero would satisfy an unqualified test and fail a reader.
      assert.ok(f.stageOnCopy < 10, `the artwork covers ${f.stageOnCopy.toFixed(1)}% of the copy column`);
    }
    await context.close();
  });
}

for (const width of [320, 390, 768, 1024, 1440]) {
  await check(`hero lede at ${width}px: AA against whatever is rendered behind it`, async () => {
    const { page, context } = await open({ width });
    const worst = await worstTextContrast(page, LEDE);
    assert.ok(worst >= AA, `the lede's worst point is ${worst.toFixed(2)}:1, under ${AA}:1`);
    await context.close();
  });
}

/*
 * The hero's first view. Two separate claims, measured rather than asserted:
 *
 *   1. The artwork is ended by its own fade, not by the frame. The mesh is decoration that bleeds
 *      to the page's edges, so it is allowed to run out of the hero — but a reader must see it
 *      dissolve, not meet a straight cut. Before the first-view fix the supplied artwork's portrait
 *      viewBox drove the hero's height (the polygon column stood 1279px against a 670px copy column
 *      at 1920x1030) and the viewport sliced it flat: 841 of 1030 right-edge pixels carried mesh
 *      ink, and the hero's closing ticker band sat 423px below the fold.
 *
 *   2. The install command and the beta line that qualifies it land inside the first view, at the
 *      widths where the copy column physically fits one. Below roughly 800px of viewport height the
 *      column is taller than the viewport whatever the layout does, so those cases are not claimed.
 *
 * The ink is measured as the artwork's own contribution — the same pixels with the polygon and
 * without it — so it does not depend on what the artwork happens to be sitting on.
 */
const FIRST_VIEW = [
  { width: 1920, height: 1030, fold: true },
  { width: 1920, height: 1080, fold: true },
  { width: 1536, height: 864, fold: true },
  { width: 1440, height: 900, fold: true },
  { width: 1366, height: 768, fold: true },
  // the copy column alone is taller than these viewports: edges are still checked, the fold is not
  { width: 1280, height: 720, fold: false },
  { width: 1024, height: 768, fold: false },
];
const EDGE_INK = 12;
/*
 * The artwork's own ink, isolated by hiding it and differencing the two frames.
 *
 * The selector was `.kx-hero-polygon` until M5.71. That class survives in `brand-hero.css` but no
 * element on the homepage carries it any more, so the stylesheet hid nothing, the two frames were
 * identical, and every count below was zero: the check asserted `0 === 0` at five viewports in both
 * directions and could not fail. Measured on the frozen candidate, `.kx-hero-polygon` matched 0
 * elements and sampled 0 lit pixels; `.kx-bio-canvas` matches 2 and samples 4,842 at 1366x768 and
 * 8,290 at 1440x900. The contract itself held — start, end and fold are still 0 once the instrument
 * can see — so this is a blind gate corrected, not a defect in the page.
 */
const edgeInkProfile = async (page, width, height) => {
  const shoot = async () => (await page.screenshot()).toString('base64');
  const lit = await shoot();
  await page.addStyleTag({ content: '.kx-bio-canvas { visibility: hidden !important }' });
  await page.waitForTimeout(150);
  const unlit = await shoot();
  return page.evaluate(
    async ([a, b, W, H, T]) => {
      const load = (d) =>
        new Promise((r) => {
          const i = new Image();
          i.onload = () => r(i);
          i.src = `data:image/png;base64,${d}`;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const pixels = (img) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, W, H).data;
      };
      const A = pixels(ia);
      const B = pixels(ib);
      const ink = (x, y) => {
        const i = (y * W + x) * 4;
        return Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
      };
      let start = 0;
      let end = 0;
      let fold = 0;
      for (let y = 0; y < H; y += 1) {
        if (ink(0, y) > T) start += 1;
        if (ink(W - 1, y) > T) end += 1;
      }
      for (let x = 0; x < W; x += 1) if (ink(x, H - 1) > T) fold += 1;
      return { start, end, fold };
    },
    [lit, unlit, width, height, EDGE_INK],
  );
};

for (const { width, height, fold } of FIRST_VIEW) {
  for (const rtl of [false, true]) {
    const where = `${width}x${height}${rtl ? ' RTL' : ''}`;
    await check(`hero first view at ${where}: the artwork fades out, it is not cut off`, async () => {
      const { page, context } = await open({ width, height });
      if (rtl) {
        await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
        await page.waitForTimeout(150);
      }
      /*
       * Planted defects for the three assertions below, one each, applied after the scene has
       * painted. The stage is placed so its brightest middle sits on the edge the assertion
       * guards, because the artwork fades at its own boundary and a thin slice of it carries no
       * ink at all.
       *
       *   artwork-to-the-end   the artwork runs off the trailing edge instead of fading out.
       *   artwork-to-the-start the same at the leading edge.
       *   artwork-cut-by-fold  the artwork is severed by the fold rather than ending above it.
       */
      const plant = process.env.KX_FIRSTVIEW_NC;
      if (plant) {
        await page.evaluate((which) => {
          const stage = document.querySelector('.kx-bio-stage');
          // `inset: auto` first: the stage carries an inline-end offset, and an over-constrained
          // absolutely positioned box ignores `left` when the direction is RTL, so without this the
          // two edge plants land back where the stage already was and report a passing gate.
          const place = (css) =>
            Object.assign(stage.style, { position: 'fixed', inset: 'auto', zIndex: '99', ...css });
          if (which === 'artwork-to-the-end') {
            place({ left: `${innerWidth - 200}px`, top: '25%', width: '400px', height: '320px' });
          } else if (which === 'artwork-to-the-start') {
            place({ left: '-200px', top: '25%', width: '400px', height: '320px' });
          } else if (which === 'artwork-cut-by-fold') {
            place({ left: '20%', top: `${innerHeight - 160}px`, width: '400px', height: '320px' });
          }
        }, plant);
        await page.waitForTimeout(200);
      }
      const edges = await edgeInkProfile(page, width, height);
      assert.equal(edges.end, 0, `${edges.end} pixels of mesh ink reach the viewport's trailing edge`);
      assert.equal(edges.start, 0, `${edges.start} pixels of mesh ink reach the viewport's leading edge`);
      assert.equal(edges.fold, 0, `${edges.fold} pixels of mesh ink are cut by the fold`);
      await context.close();
    });

    if (!fold) continue;
    await check(`hero first view at ${where}: the install command and the beta line are above the fold`, async () => {
      const { page, context } = await open({ width, height });
      if (rtl) {
        await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
        await page.waitForTimeout(150);
      }
      const seen = await page.evaluate(() => {
        const copy = document.querySelector('[data-hero-copy]');
        const command = copy.querySelector('pre, code')?.closest('div');
        const beta = [...copy.querySelectorAll('a')].pop();
        const bottom = (el) => (el ? Math.round(el.getBoundingClientRect().bottom) : null);
        return { command: bottom(command), beta: bottom(beta), fold: window.innerHeight };
      });
      assert.ok(seen.command !== null && seen.beta !== null, 'the install command and the beta line are on the page');
      assert.ok(
        seen.command <= seen.fold,
        `the install command ends ${seen.command - seen.fold}px below the fold (${seen.command} > ${seen.fold})`,
      );
      assert.ok(
        seen.beta <= seen.fold,
        `the beta line ends ${seen.beta - seen.fold}px below the fold (${seen.beta} > ${seen.fold})`,
      );
      await context.close();
    });
  }
}

/*
 * RETIRED 2026-12-23: `hero glow: the circular light spot is visible and bounded`.
 *
 * It read `.kx-polygon-aura`'s box at 1440, screenshotted those pixels with the gradient and
 * without it, and asked that the difference be visible but not overwhelming — the decoration's
 * whole contribution, whatever it sat on.
 *
 * R04 paints its light inside the canvas, so there is no aura element and no box to clip to: the
 * check failed on "the glow has a box inside the viewport at 1440px" at every run. It lost its
 * subject rather than its value.
 *
 * Its question is carried into `hero light at Npx` above, as the pair of bounds on lit share:
 * visible (>5%) and bounded (<45%), against a measured 10.4%–17.1%. That asks it of the pixels
 * the scene actually draws, at five widths instead of one, rather than of a wrapper's rectangle.
 */

await browser.close();
// Zero means no check ended with a context still open. Any other number is this gate leaking
// animating pages into the run that follows, which is what stalled navigation.
console.log(`\ncontexts recovered from failed checks: ${leaked}`);
if (failures.length) {
  console.error(`\nhome-systems: ${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nhome-systems ok — tabs (LTR/RTL/live, horizontal/vertical), type floor, headline, map layers and routing, overlays (height and hit testing), tour, chapter address, hero decoration (placement, lede contrast and gradient strength), structure');
