/**
 * Generate the hero's poster: a still of the real jellyfish, for the two cases
 * where the drawing cannot happen.
 *
 * Scripting off, or a browser that will not give a 2D context, used to leave a
 * CSS radial wash where the artwork should be. A wash is better than a hole,
 * but it is not the illustration — the page's one piece of visual identity goes
 * missing for exactly the readers least able to get it back. So the poster is
 * rendered FROM the shipped renderer rather than drawn separately: it cannot
 * drift from the animation, because it is a frame of it.
 *
 * The frame is t = 0 — R04's rest pose, bell relaxed and drift at origin —
 * reached by loading the page under `prefers-reduced-motion: reduce`, which is
 * the component's own "draw once, stand still" path. Nothing here reaches into
 * the renderer or reimplements it.
 *
 * Run against a server for the build you want the poster to match:
 *
 *   KX_BIO_BASE=http://127.0.0.1:3211 node scripts/gen-bio-poster.mjs
 *
 * This is a hand-run generator, not a CI step. A byte-exact guard would be
 * false precision: canvas antialiasing differs between platforms, so the same
 * frame rendered on a Mac and on a CI runner is not the same file. What CI
 * does check is that the posters exist and that the no-JS path shows one —
 * `check:bio-hero` asserts it.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.KX_BIO_BASE ?? 'http://127.0.0.1:3000';
const OUT = path.resolve('apps/web/public/hero');

/**
 * The poster is drawn at the hero's widest common box and CSS scales it down.
 * 1.5x and quality 0.72 are deliberate: this image is only ever shown to a
 * reader whose browser is not running the animation, often because scripting
 * is off, and a 270 KB decoration is the wrong thing to send them. The scene
 * is soft gradients, so the loss is not visible at the size it renders.
 */
const WIDTH = 760;
const HEIGHT = 520;
const SCALE = 1.5;

const browser = await chromium.launch();

for (const theme of ['dark', 'light']) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 940 },
    colorScheme: theme,
    // The component's suppressed-but-visible path: one frame at t = 0, then stop.
    reducedMotion: 'reduce',
    deviceScaleFactor: SCALE,
  });
  await context.addInitScript(
    (theme) => {
      localStorage.setItem('kx-consent', 'denied');
      localStorage.setItem('theme', theme);
    },
    theme,
  );
  const page = await context.newPage();
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(BASE).origin ? route.continue() : route.abort(),
  );
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForTimeout(600);

  const data = await page.evaluate(
    ({ w, h, scale }) => {
      const source = document.querySelector('.kx-bio-stage canvas');
      if (!source) throw new Error('no hero canvas to read');
      // Re-draw into a poster-shaped canvas rather than cropping the live one:
      // the hero's box follows the viewport, and the poster must not.
      const out = document.createElement('canvas');
      out.width = w * scale;
      out.height = h * scale;
      const ctx = out.getContext('2d');
      ctx.drawImage(source, 0, 0, out.width, out.height);
      return out.toDataURL('image/webp', 0.72);
    },
    { w: WIDTH, h: HEIGHT, scale: SCALE },
  );

  await mkdir(OUT, { recursive: true });
  const file = path.join(OUT, `bioluminescent-poster-${theme}.webp`);
  await writeFile(file, Buffer.from(data.split(',')[1], 'base64'));
  console.log(`${path.relative(process.cwd(), file)} — ${WIDTH}x${HEIGHT} @${SCALE}x`);
  await context.close();
}

await browser.close();
