/**
 * The hero's paint cadence, measured rather than configured.
 *
 * `FRAME_MS` in `bioluminescent-canvas.tsx` is 40, and the loop paints when
 * `now - drawn >= 40`. On a 60Hz display that does NOT produce a 40ms cadence:
 * two display frames are 33.4ms, which is below the threshold and so skipped,
 * and three are 50.1ms, which is above it. The scene therefore paints every
 * third frame — 50ms, 20 paints a second — and the configured number names a
 * budget the quantum never lands on.
 *
 * That was measured here on 2026-12-23 and it had not been verified before:
 * M5.67's record reported "60/60 distinct sampled recording frames", which is a
 * statement about the sampled frames being distinct from one another, and reads
 * like a statement about the frame rate. The rAF chain genuinely does run at
 * 60Hz — time advances every frame, which is why the animation's timing is
 * unaffected — but the canvas is painted on one frame in three, and nothing
 * distinguished those two facts.
 *
 * The cadence is kept, on measurement rather than on preference:
 *
 *   - motion is continuous at it. Forty consecutive 50ms samples of the canvas
 *     produced 39 non-zero differences and no frozen step; the median change was
 *     about 0.5% of channel range over 6.4% of sampled pixels.
 *   - the fastest thing in the drawing moves ~2.6px per painted frame in the
 *     worst case. The quickest temporal terms are a filament tip at
 *     amp(<=44) * 0.78 = 34.3px/s and the body's drift at 18.6px/s, and they
 *     peak together only rarely because their periods are incommensurate. Those
 *     are soft, alpha-blended strokes, where 2.6px blends rather than steps.
 *   - it costs 469ms of main-thread task time per 6s against ~1420ms painting
 *     every frame. Raising it to every second frame (30 paints/s) would spend
 *     about half that saving again for a displacement improvement of 0.9px on
 *     one soft-edged feature, which is not a demonstrated visual gain.
 *
 * So this gate exists to hold the claim to the behaviour. It pins paints per
 * second, the gap distribution and the frame multiple, and it fails if the scene
 * starts painting every frame or stops painting on time — which is the check
 * that would have caught the discrepancy above when it was introduced.
 *
 * A paint is observed, not inferred: `renderHero` begins with exactly one
 * `clearRect` on the hero's own context, so that call is hooked before the
 * page's script runs. rAF registrations are counted separately, as the display
 * reference, so the two can never again be reported as one number.
 *
 * Usage: pnpm check:bio-hero-cadence   (expects a server at KX_BIO_BASE or :3000)
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.KX_BIO_BASE || 'http://127.0.0.1:3000';
const output = 'artifacts/bio-hero-cadence';
await mkdir(output, { recursive: true });

const SECONDS = 6;
/** Measured 20.0/s on the production build; the band allows scheduling noise, not a different cadence. */
const PAINTS_PER_SECOND = [17, 23];
/** Three frames of a 60Hz display. */
const GAP_MS = [44, 57];
/** Nothing in the drawing may stall: a gap this long is a dropped chain, not a cadence. */
const MAX_GAP_MS = 120;

const NEGATIVE_CONTROLS = {
  /*
   * The throttle is gone and the scene paints every frame — the state the
   * 40ms interval was introduced to leave, and the one a cadence gate exists to
   * notice if it ever returns. Planted as an independent chain so the
   * component's own throttle cannot suppress it.
   */
  'paints-every-frame': () => {
    const canvas = document.querySelector('.kx-bio-stage canvas');
    const ctx = canvas.getContext('2d');
    const tick = () => {
      // The same single clearRect a real paint begins with, so this is
      // indistinguishable from the scene having stopped throttling.
      ctx.clearRect(0, 0, 1, 1);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },

  /*
   * The main thread is contended and paints arrive late. A decoration that
   * stalls is worse than one that is slow: the reader sees the animal freeze and
   * jump. This is the failure a paints-per-second average alone would hide,
   * because the average survives a few long gaps.
   */
  'paints-stall': () => {
    const block = () => {
      const until = performance.now() + 140;
      while (performance.now() < until) {
        /* hold the thread, the way a badly scheduled hydration would */
      }
      setTimeout(block, 0);
    };
    setTimeout(block, 0);
  },
};

/** Hook the one `clearRect` that begins a hero paint, plus a display reference. */
const probe = () => {
  const paints = [];
  const frames = [];
  window.__kxCadence = { paints, frames };
  const realClear = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...rest) {
    // The hero only. The footer's field is event-rendered and has no cadence.
    if (this.canvas?.closest?.('.kx-bio-stage')) paints.push(performance.now());
    return realClear.apply(this, rest);
  };
  const realRaf = window.requestAnimationFrame.bind(window);
  const beat = (t) => {
    frames.push(t);
    realRaf(beat);
  };
  realRaf(beat);
};

const quantile = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : NaN);

const browser = await chromium.launch();
const results = [];

try {
  for (const [name, width, dark] of [
    ['desktop-dark', 1440, true],
    ['mobile-dark', 390, true],
  ]) {
    const context = await browser.newContext({ viewport: { width, height: 940 }, colorScheme: dark ? 'dark' : 'light' });
    await context.addInitScript(
      ({ dark }) => {
        localStorage.setItem('kx-consent', 'denied');
        localStorage.setItem('theme', dark ? 'dark' : 'light');
      },
      { dark },
    );
    await context.addInitScript(probe);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort(),
    );
    await page.goto(base, { waitUntil: 'networkidle' });
    /*
     * Bring the hero into view before measuring, because the cadence contract is about how OFTEN the
     * scene paints while it is running, not about whether it happens to be on screen when the page
     * loads. At 390, 430 and 768 it is not: the homepage stacks to one column there and the hero sits
     * below the copy, measured at top=1105 in a 940px viewport at 390. The scene then correctly
     * suspends, `data-running` is false and there are no paints to count — which this gate read as
     * "the probe is not attached", because an offscreen hero and a broken probe produce the same
     * zero.
     *
     * Scrolling is the right instrument rather than a narrower assertion: it measures the cadence in
     * the state the contract is about, at every width, and leaves whether the hero is in the first
     * view to the gate that is actually about first views.
     */
    await page.locator('.kx-bio-stage').scrollIntoViewIfNeeded();
    const plant = NEGATIVE_CONTROLS[process.env.KX_BIO_NC ?? ''];
    if (plant) await page.evaluate(plant);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    // The scroll must have actually produced a running scene, or the zero below is still ambiguous.
    assert.equal(
      await page.locator('.kx-bio-stage').getAttribute('data-running'),
      'true',
      'the hero is not running after being scrolled into view — a paint count of zero would not be attributable',
    );
    await page.evaluate(() => {
      window.__kxCadence.paints.length = 0;
      window.__kxCadence.frames.length = 0;
    });
    await page.waitForTimeout(SECONDS * 1000);
    const { paints, frames } = await page.evaluate(() => ({
      paints: [...window.__kxCadence.paints],
      frames: [...window.__kxCadence.frames],
    }));

    // ── Instrument checks, before anything is concluded from the numbers ────
    assert.ok(paints.length > 0, 'no hero paint was observed at all — the probe is not attached to the scene');
    const frameGaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
    const refresh = quantile(frameGaps, 0.5);
    assert.ok(
      refresh > 15 && refresh < 18,
      `the host presents frames every ${refresh.toFixed(2)}ms, not ~16.7ms — the frame-multiple result below would not mean what it says`,
    );

    const gaps = paints.slice(1).map((t, i) => t - paints[i]).sort((a, b) => a - b);
    const perSecond = paints.length / SECONDS;
    const median = quantile(gaps, 0.5);
    const multiple = median / refresh;
    const atThree = gaps.filter((g) => Math.round(g / refresh) === 3).length;

    assert.ok(
      perSecond >= PAINTS_PER_SECOND[0] && perSecond <= PAINTS_PER_SECOND[1],
      `the hero painted ${perSecond.toFixed(1)} times a second, outside ${PAINTS_PER_SECOND.join('–')} — the cadence has changed`,
    );
    assert.ok(
      median >= GAP_MS[0] && median <= GAP_MS[1],
      `the median paint gap is ${median.toFixed(1)}ms, outside ${GAP_MS.join('–')}ms`,
    );
    assert.ok(
      Math.round(multiple) === 3,
      `the hero paints every ${multiple.toFixed(2)} display frames, not every third`,
    );
    assert.ok(
      atThree / gaps.length >= 0.9,
      `only ${((100 * atThree) / gaps.length).toFixed(0)}% of gaps are three frames — the cadence is irregular`,
    );
    assert.ok(
      gaps.at(-1) <= MAX_GAP_MS,
      `the longest gap between paints was ${gaps.at(-1).toFixed(0)}ms (ceiling ${MAX_GAP_MS}ms) — the scene stalled`,
    );
    assert.deepEqual(errors, [], `the page threw: ${errors.join(' | ')}`);

    const row = {
      case: name,
      width,
      refreshMs: Number(refresh.toFixed(2)),
      paints: paints.length,
      paintsPerSecond: Number(perSecond.toFixed(1)),
      gapMedianMs: Number(median.toFixed(1)),
      gapP95Ms: Number(quantile(gaps, 0.95).toFixed(1)),
      gapMaxMs: Number(gaps.at(-1).toFixed(1)),
      displayFrameMultiple: Number(multiple.toFixed(2)),
      gapsAtThreeFramesPct: Number(((100 * atThree) / gaps.length).toFixed(1)),
    };
    results.push(row);
    console.log(
      `✓ ${name}: ${row.paintsPerSecond}/s, gap median ${row.gapMedianMs}ms p95 ${row.gapP95Ms}ms max ${row.gapMaxMs}ms, every ${row.displayFrameMultiple} frames (${row.gapsAtThreeFramesPct}% at three)`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}

await writeFile(`${output}/results.json`, `${JSON.stringify({ base, seconds: SECONDS, results }, null, 2)}\n`);
console.log(`\nbio-hero cadence ok — the hero paints every third display frame across ${results.length} cases, as measured and as documented`);
