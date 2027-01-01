/**
 * The bioluminescent scene's failed-Canvas contract.
 *
 * `check:bio-hero` proves what the scene does when the browser gives it a 2D
 * context. This proves what it does when the browser refuses one — a blocked
 * canvas, an exhausted GPU process, a fingerprinting countermeasure, a privacy
 * extension — which is a different page state entirely: there is no canvas to
 * read pixels off, so every assertion there is inapplicable here, and the thing
 * under test is the lifecycle rather than the drawing.
 *
 * It exists because of M635-R04-001, found by independent acceptance at
 * 3a9ad364. Refusing the context left the component reporting `data-running=false`
 * while one rAF callback stayed pending and the hero asked for a context 42
 * times per 700ms, and the `hidden` attribute it set on the canvas was overridden
 * by `display: block`, so the withdrawn element stayed laid out over the poster
 * that was meant to replace it. Both halves were invisible to a gate that reads
 * the component's own claim: the claim was correct. What was wrong was
 * everything the claim was supposed to describe.
 *
 * So this gate never reads `data-running` as evidence of anything. It counts the
 * two things the defect actually consisted of:
 *
 *   - `getContext` calls, instrumented before the page loads, counted during an
 *     idle window AFTER the scene has settled. The contract is zero: one refusal
 *     per mount is discovery, a second is a loop.
 *   - `requestAnimationFrame` registrations in the same window. A sustained
 *     chain registers about sixty a second; a quiet page registers a handful.
 *     The threshold sits in the gap, and `idle-raf-loop` below proves it is on
 *     the right side of it.
 *
 * and the three things the reader is left with:
 *
 *   - the canvas is actually gone: computed `display` is `none`, not merely
 *     `hidden` set
 *   - the poster stands in, is visible, carries a real image, and that image
 *     loads over the network
 *   - the layout keeps its height, so the withdrawal shifts nothing
 *
 * It then navigates away and back and measures the window again, because a
 * latch that survives a route change is a latch that leaked.
 *
 * Usage: pnpm check:bio-hero-lifecycle   (expects a server at KX_BIO_BASE or :3000)
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.KX_BIO_BASE || 'http://127.0.0.1:3000';
const output = 'artifacts/bio-hero-lifecycle';
await mkdir(output, { recursive: true });

/** How long the page is left alone while scheduling is counted. */
const IDLE_MS = 1000;
/*
 * A quiet page registers a few frames — a transition settling, an observer
 * callback. A live chain registers one per displayed frame, so about 60 in this
 * window and never fewer than 30 on a throttled host. Twelve is inside the gap
 * by a factor of two in each direction; `idle-raf-loop` demonstrates that a
 * chain crosses it.
 */
const IDLE_RAF_CEILING = 12;

/**
 * Injected defects, each one a reproduction of what was actually found at
 * 3a9ad364 rather than an invented failure.
 *
 * None of them can be planted in the component, because the component is
 * compiled into the build under test and the repository is never committed in a
 * mutated state. Each is instead the symptom, put back into the running page by
 * the same mechanism that measures it — which is the honest form of the control:
 * it asks whether THIS instrument, on THIS build, rejects THAT reading.
 */
const NEGATIVE_CONTROLS = {
  /*
   * The loop that was not stopped. One rAF chain that re-asks for the context
   * every frame — which is, within a constant, exactly the 42-per-700ms the
   * original head produced, and it is planted independently so the component's
   * own cancellation cannot reach it.
   *
   * This is the control for both counters at once, and deliberately so: on the
   * original head they were one defect, and a control that split them would be
   * testing a failure that never happened.
   */
  'idle-raf-loop': () => {
    const canvas = document.querySelector('.kx-bio-stage canvas');
    const tick = () => {
      canvas?.getContext('2d');
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },

  /*
   * `display: block` wins over `hidden` again — the second half of the original
   * finding, restored at the same specificity the defect had. The attribute is
   * still set, and still means nothing, which is the point.
   */
  'hidden-overridden': () => {
    const style = document.createElement('style');
    style.textContent = '.kx-bio-canvas[hidden] { display: block; }';
    document.head.appendChild(style);
  },

  /*
   * The poster goes back to being a wash. The gradient alone was what 3a9ad364
   * shipped, and acceptance called it FAIL for the fallback contract: it works
   * as implemented and it is not a recognizable illustration. An assertion that
   * the stand-in is "present" passes on a wash, so this is what tells the two
   * apart.
   */
  'poster-is-only-a-wash': () => {
    const style = document.createElement('style');
    style.textContent =
      '.kx-bio-stage .kx-bio-fallback, .dark .kx-bio-stage .kx-bio-fallback { background-image: none; }';
    document.head.appendChild(style);
  },

  /*
   * The withdrawn canvas takes the box with it and the hero collapses. Hiding
   * the element and leaving a hole is not a fallback; it is the same absence
   * with tidier markup.
   */
  'fallback-has-no-box': () => {
    const style = document.createElement('style');
    style.textContent = '.kx-hero-figure { block-size: 0 !important; min-block-size: 0 !important; }';
    document.head.appendChild(style);
  },
};

/**
 * Instrument `getContext` and `requestAnimationFrame` before any of the page's
 * own script runs, so the counts include the very first frame. Counting from
 * inside the page is the only place these are observable at all: neither leaves
 * a trace in the DOM, which is precisely why the original defect was invisible.
 */
const instrument = ({ refuse, throws }) => {
  const counters = { getContext: 0, refused: 0, raf: 0 };
  // @ts-expect-error — the probe's own channel, read back by the gate.
  window.__kxBioProbe = counters;

  const realGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    if (kind === '2d') {
      counters.getContext++;
      if (refuse) {
        counters.refused++;
        if (throws) {
          // The acquisition that THROWS rather than returning null. A try/catch
          // placed around the renderer protects nothing here: with no guard at
          // the acquisition itself the throw escapes paint() -> measure() -> the
          // effect, and React unmounts the subtree the poster lives in. Until
          // this arm existed every planted control exercised the path that
          // already worked.
          throw new DOMException('operation is insecure', 'SecurityError');
        }
        return null;
      }
    }
    return realGetContext.call(this, kind, ...rest);
  };

  const realRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    counters.raf++;
    return realRaf(cb);
  };
};

/** Zero the counters, leave the page alone, and report what it did unprompted. */
const idleWindow = async (page, ms = IDLE_MS) => {
  await page.evaluate(() => {
    const c = window.__kxBioProbe;
    c.getContext = 0;
    c.refused = 0;
    c.raf = 0;
  });
  await page.waitForTimeout(ms);
  return page.evaluate(() => ({ ...window.__kxBioProbe }));
};

const browser = await chromium.launch();
const results = [];

try {
  for (const [name, width, dark, throws] of [
    ['refused-desktop-dark', 1440, true, false],
    ['refused-mobile-light', 390, false, false],
    ['throwing-desktop-dark', 1440, true, true],
    ['throwing-mobile-light', 390, false, true],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 940 },
      colorScheme: dark ? 'dark' : 'light',
    });
    await context.addInitScript(
      ({ dark }) => {
        localStorage.setItem('kx-consent', 'denied');
        localStorage.setItem('theme', dark ? 'dark' : 'light');
      },
      { dark },
    );
    // The refusal and the counters are installed in one script, before the
    // page's own, so there is no window in which the scene could have obtained
    // a context the gate did not see it obtain.
    await context.addInitScript(instrument, { refuse: true, throws });

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // Same off-origin refusal the main gate uses, for the same reason: this
    // gate measures this site and must not depend on anyone else's uptime.
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) return route.continue();
      return route.abort();
    });

    await page.goto(base, { waitUntil: 'networkidle' });
    const plant = NEGATIVE_CONTROLS[process.env.KX_BIO_NC ?? ''];
    if (plant) await page.evaluate(plant);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(700);

    const heroCanvas = page.locator('.kx-bio-stage canvas');
    const fallback = page.locator('.kx-bio-stage .kx-bio-fallback');

    // ── The refusal was actually delivered ──────────────────────────────────
    // Without this the whole run is vacuous: every assertion below passes
    // trivially on a page that was never refused anything.
    const total = await page.evaluate(() => ({ ...window.__kxBioProbe }));
    assert.ok(total.refused > 0, 'the probe never refused a context — the gate measured nothing');

    // ── The refusal did not destroy the page ───────────────────────────────
    // This is the assertion the throwing arm exists for. Unguarded, a throwing
    // acquisition escapes the effect and React tears the subtree down: the host
    // element and the poster both leave the document and the error surfaces
    // here. With the acquisition guarded it reads exactly like a null refusal.
    assert.equal(
      errors.length,
      0,
      `the page raised ${errors.length} error(s) under a ${throws ? 'throwing' : 'null'} acquisition: ${errors.join(' | ')}`,
    );

    // ── The scene stopped, measured as scheduling rather than as a claim ────
    const idle = await idleWindow(page);
    assert.equal(
      idle.getContext,
      0,
      `the scene asked for a 2D context ${idle.getContext} more times while idle — a refusal is discovered once, not polled`,
    );
    assert.ok(
      idle.raf <= IDLE_RAF_CEILING,
      `${idle.raf} animation frames were registered in ${IDLE_MS}ms with no context to draw into (ceiling ${IDLE_RAF_CEILING}) — the loop is still running`,
    );

    // ── The canvas is gone, in the only sense a reader can perceive ─────────
    assert.equal(await heroCanvas.getAttribute('hidden'), '', 'the refused canvas does not carry hidden');
    assert.equal(
      await heroCanvas.evaluate((el) => getComputedStyle(el).display),
      'none',
      'the refused canvas is still laid out: hidden is set and overridden, which is how the original defect read',
    );
    assert.equal(await heroCanvas.isVisible(), false, 'the refused canvas is still visible');

    // ── The poster stands in, and is an illustration rather than a wash ─────
    assert.equal(await fallback.count(), 1, 'no stand-in is rendered for a refused context');
    assert.equal(await fallback.isVisible(), true, 'the stand-in is not visible');
    const backgroundImage = await fallback.evaluate((el) => getComputedStyle(el).backgroundImage);
    const poster = `bioluminescent-poster-${dark ? 'dark' : 'light'}.webp`;
    assert.ok(
      backgroundImage.includes(poster),
      `the stand-in carries no ${dark ? 'dark' : 'light'} poster — it is ${backgroundImage.slice(0, 120)}`,
    );
    // Declared is not loaded. A 404 here would leave the reader with the wash
    // and the gate satisfied, so the bytes are fetched and decoded.
    const loaded = await page.evaluate(
      (url) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ ok: true, w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => resolve({ ok: false, w: 0, h: 0 });
          img.src = url;
        }),
      `/hero/${poster}`,
    );
    assert.ok(loaded.ok, `/hero/${poster} did not load`);
    assert.ok(loaded.w > 320 && loaded.h > 180, `the poster decodes at ${loaded.w}x${loaded.h}, too small to be the artwork`);

    // ── The withdrawal shifts nothing ───────────────────────────────────────
    const figureHeight = await page.locator('.kx-hero-figure').evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(
      figureHeight > 240,
      `the hero's box collapsed to ${Math.round(figureHeight)}px once the canvas was withdrawn`,
    );
    // The poster fills the box the drawing had, rather than sitting in a corner of it. That box is
    // the stage, which stands taller than the figure at two columns and never shorter.
    const stageHeight = await page.locator('.kx-bio-stage').evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(
      stageHeight > figureHeight - 2,
      `the stage is ${Math.round(stageHeight)}px, shorter than the ${Math.round(figureHeight)}px figure that reserves its room`,
    );
    const fallbackBox = await fallback.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    });
    assert.ok(
      Math.abs(fallbackBox.h - stageHeight) < 2,
      `the stand-in is ${Math.round(fallbackBox.h)}px in a ${Math.round(stageHeight)}px box`,
    );

    // ── No pause is offered for motion that cannot run ──────────────────────
    assert.equal(
      await page.locator('[data-scene-motion-control]').count(),
      0,
      'a pause is offered although there is no scene to pause',
    );

    // ── The latch does not survive navigation, and does not leak ────────────
    // A route change remounts the scene: it is entitled to ask for a context
    // once more, and entitled to nothing after that.
    await page.goto(`${base}/docs`, { waitUntil: 'networkidle' });
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const afterNav = await idleWindow(page);
    assert.equal(afterNav.getContext, 0, `after returning to the page the scene polled for a context ${afterNav.getContext} times`);
    assert.ok(
      afterNav.raf <= IDLE_RAF_CEILING,
      `${afterNav.raf} animation frames were registered after a round trip — a loop was left behind`,
    );

    assert.deepEqual(errors, [], `the page threw: ${errors.join(' | ')}`);

    await page.screenshot({ path: `${output}/${name}.png`, fullPage: false });
    results.push({ case: name, width, theme: dark ? 'dark' : 'light', refused: total.refused, idle, afterNav, figureHeight: Math.round(figureHeight), poster, posterPixels: `${loaded.w}x${loaded.h}` });
    console.log(
      `✓ ${name}: ${total.refused} refusal(s), then ${idle.getContext} context calls and ${idle.raf} frames in ${IDLE_MS}ms idle; poster ${loaded.w}x${loaded.h} in a ${Math.round(figureHeight)}px box`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}

await writeFile(`${output}/results.json`, `${JSON.stringify({ base, idleMs: IDLE_MS, idleRafCeiling: IDLE_RAF_CEILING, results }, null, 2)}\n`);
console.log(`\nbio-hero failed-Canvas lifecycle ok — the scene stops, withdraws and stands in correctly across ${results.length} refused-context cases`);
