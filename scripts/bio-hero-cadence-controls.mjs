/**
 * bio-hero-cadence-controls.mjs — proof that `check:bio-hero-cadence` can fail.
 *
 * A cadence gate states a band, and a band passes on anything inside it,
 * including a reading the instrument produced by accident. This runs the gate
 * once unmutated, requiring a pass, and once per planted defect, requiring a
 * non-zero exit.
 *
 *   paints-every-frame  the throttle is gone and the scene paints on every
 *                       frame — the state the 40ms interval was introduced to
 *                       leave, planted where the component's own throttle
 *                       cannot suppress it.
 *   paints-stall        the main thread is contended and paints arrive late.
 *                       The failure a per-second average hides, because an
 *                       average survives a few long gaps.
 *
 * Usage: pnpm check:bio-hero-cadence-controls
 */
import { spawnSync } from 'node:child_process';

const CONTROLS = ['paints-every-frame', 'paints-stall'];
const run = (env) =>
  spawnSync(process.execPath, ['scripts/bio-hero-cadence.mjs'], { env: { ...process.env, ...env }, encoding: 'utf8' });

let failures = 0;
const baseline = run({});
if (baseline.status === 0) console.log('✓ baseline: the gate passes on the unmutated tree');
else {
  failures++;
  console.error('✗ baseline: the gate does not pass unmutated — nothing below means anything');
  console.error((baseline.stdout ?? '') + (baseline.stderr ?? ''));
}
for (const control of CONTROLS) {
  const result = run({ KX_BIO_NC: control });
  if (result.status !== 0) {
    const caught =
      ((result.stderr ?? '') + (result.stdout ?? '')).split('\n').find((l) => /AssertionError|assert/i.test(l))?.trim().slice(0, 180) ??
      '(no assertion line captured)';
    console.log(`✓ ${control}: the gate fails, as it must — ${caught}`);
  } else {
    failures++;
    console.error(`✗ ${control}: the gate PASSED with the defect planted — that assertion proves nothing`);
  }
}
if (failures) {
  console.error(`\n✗ bio-hero cadence controls: ${failures} control(s) did not behave as required`);
  process.exit(1);
}
console.log(`\nbio-hero cadence controls ok — the gate passes clean and fails on each of ${CONTROLS.length} planted defects`);
