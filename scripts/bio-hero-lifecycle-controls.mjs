/**
 * bio-hero-lifecycle-controls.mjs — proof that `check:bio-hero-lifecycle` can fail.
 *
 * The failed-Canvas gate asserts two counts and three absences, and each of
 * those is the shape of assertion that passes when the instrument is pointed at
 * nothing. This runs the gate once unmutated, requiring a pass, and then once
 * per planted defect, requiring a non-zero exit each time.
 *
 * Every plant is a reproduction of what independent acceptance actually found
 * at 3a9ad364, not an invented failure:
 *
 *   idle-raf-loop          a frame chain that re-asks for the refused context
 *                          every frame — the original 42-per-700ms, planted
 *                          where the component's cancellation cannot reach it.
 *   hidden-overridden      `display: block` beats `hidden` again, so the
 *                          withdrawn canvas stays laid out over the poster.
 *   poster-is-only-a-wash  the stand-in goes back to the gradient the original
 *                          head shipped, which acceptance called FAIL.
 *   fallback-has-no-box    the hero collapses once the canvas is withdrawn.
 *
 * Nothing is committed mutated: each plant is injected into the running page by
 * the gate itself under KX_BIO_NC.
 *
 * Usage: pnpm check:bio-hero-lifecycle-controls   (expects the same server the gate needs)
 */
import { spawnSync } from 'node:child_process';

const CONTROLS = ['idle-raf-loop', 'hidden-overridden', 'poster-is-only-a-wash', 'fallback-has-no-box'];

const run = (env) =>
  spawnSync(process.execPath, ['scripts/bio-hero-lifecycle.mjs'], {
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
    const caught =
      ((result.stderr ?? '') + (result.stdout ?? ''))
        .split('\n')
        .find((line) => /AssertionError|assert/i.test(line))
        ?.trim()
        .slice(0, 180) ?? '(no assertion line captured)';
    console.log(`✓ ${control}: the gate fails, as it must — ${caught}`);
  } else {
    failures++;
    console.error(`✗ ${control}: the gate PASSED with the defect planted — that assertion proves nothing`);
  }
}

if (failures) {
  console.error(`\n✗ bio-hero lifecycle controls: ${failures} control(s) did not behave as required`);
  process.exit(1);
}
console.log(
  `\nbio-hero lifecycle controls ok — the gate passes clean and fails on each of ${CONTROLS.length} planted defects`,
);
