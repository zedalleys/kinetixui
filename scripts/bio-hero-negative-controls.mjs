/**
 * bio-hero-negative-controls.mjs — proof that `check:bio-hero` can fail.
 *
 * A gate that has never failed is not evidence. This runs `check:bio-hero`
 * once unmutated, requiring a pass, and then once per planted defect in
 * `scripts/bio-hero-browser.mjs`'s NEGATIVE_CONTROLS, requiring a non-zero exit
 * each time — so each assertion is shown to catch the mistake it exists for
 * rather than merely passing beside it.
 *
 * The defects are each a real failure mode of a decorative canvas:
 *
 *   paints-while-suspended   the canvas carries on although the component
 *                            reports it suspended. The one defect no attribute
 *                            check can see, and the reason the gate reads
 *                            pixels rather than `data-running`.
 *   suspension-blanks        reduced motion clears the canvas instead of
 *                            leaving a still frame: the preference respected
 *                            by removing the illustration.
 *   pause-does-not-announce  the pause works but `aria-pressed` stays false,
 *                            so a screen-reader user is told motion is running
 *                            when it is not. Invisible to any pixel gate.
 *   canvas-takes-focus       a tab stop returns to decoration.
 *   stage-takes-focus        the same, on the box around the canvas, where only pressing Tab finds it.
 *   canvas-is-announced      the drawing is described to AT, duplicating the
 *                            headline beside it.
 *   two-controls             a second pause appears, and the reader has two
 *                            controls claiming to govern the same motion.
 *   dead-pause-with-no-js    the <noscript> rule is stripped from the HTML, so the pause
 *                            returns as a live-looking button for a reader who has no
 *                            scripting to press it with — a tab stop announcing a state
 *                            nothing can change. Planted in the response, like the poster
 *                            control below, because that path has no scripting to plant with.
 *   no-stand-in-when-renderer-fails
 *                            the stand-in element is stripped from the markup, which is what the
 *                            design before M5.71 produced when the renderer's chunk failed to load
 *                            with scripting on: not a blank poster but no poster at all, beside an
 *                            unsized canvas. Planted in the response for the same reason as the two
 *                            below.
 *   poster-not-shown         with scripting off the stand-in is present,
 *                            positioned and aria-hidden, and shows nothing:
 *                            the hero is an empty column for the readers least
 *                            able to get it back. Planted in the response
 *                            rather than the page, because that path has no
 *                            scripting to plant anything with.
 *
 * Nothing is committed in a mutated state: every plant is injected into the
 * running page by the gate itself, at run time, under KX_BIO_NC. The repository
 * is never sabotaged, not even transiently.
 *
 * Usage: pnpm check:bio-hero-negative-controls   (expects the same server the gate needs)
 */
import { spawnSync } from 'node:child_process';

const CONTROLS = [
  'paints-while-suspended',
  'suspension-blanks',
  'pause-does-not-announce',
  'canvas-takes-focus',
  'stage-takes-focus',
  'canvas-is-announced',
  'two-controls',
  'poster-not-shown',
  'dead-pause-with-no-js',
  'no-stand-in-when-renderer-fails',
];

const run = (env) =>
  spawnSync(process.execPath, ['scripts/bio-hero-browser.mjs'], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });

let failures = 0;

const baseline = run({});
if (baseline.status === 0) {
  console.log('✓ baseline: the gate passes on the unmutated tree');
} else {
  failures++;
  console.error('✗ baseline: the gate does not pass unmutated — nothing below means anything');
  console.error((baseline.stdout ?? '') + (baseline.stderr ?? ''));
}

for (const control of CONTROLS) {
  const result = run({ KX_BIO_NC: control });
  if (result.status !== 0) {
    // The first assertion message, so the record says WHICH assertion caught it
    // rather than only that something did.
    const caught =
      ((result.stderr ?? '') + (result.stdout ?? ''))
        .split('\n')
        .find((line) => /AssertionError|assert/i.test(line))
        ?.trim()
        .slice(0, 160) ?? '(no assertion line captured)';
    console.log(`✓ ${control}: the gate fails, as it must — ${caught}`);
  } else {
    failures++;
    console.error(`✗ ${control}: the gate PASSED with the defect planted — that assertion proves nothing`);
  }
}

if (failures) {
  console.error(`\n✗ bio-hero negative controls: ${failures} control(s) did not behave as required`);
  process.exit(1);
}
console.log(
  `\nbio-hero negative controls ok — the gate passes clean and fails on each of ${CONTROLS.length} planted defects`,
);
