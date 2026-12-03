import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const requireThat = (condition, reason) => { if (!condition) throw new Error(reason); };
const shaPattern = /^[a-f0-9]{40}$/;
const initialRequired = ["BusinessUITests/testButtonLabelRoleActionAndDisabled()", "BusinessUITests/testCheckboxBothDirections()", "BusinessUITests/testCompactDatePickerValueAndNativePresentation()", "BusinessUITests/testGraphicalDatePickerNativeSelectionAndParentReplacement()", "BusinessUITests/testGraphicalDatePickerRTLDarkLargeContext()", "BusinessUITests/testMixedCheckboxIsNeitherCheckedNorSelected()", "BusinessUITests/testSwitchBothDirections()", "BusinessUITests/testTabsSelectedAndUnselectedRemainOperable()", "BusinessUITests/testToggleBothDirections()"];
export function assess({ receipt, summary, tests, requirements, expected, artifactBytes }) {
  requireThat(shaPattern.test(expected.candidate) && shaPattern.test(expected.tree), 'expected source identity missing');
  requireThat(receipt.schema === 'p10-local-run/v1' && receipt.state === 'FINISHED', 'execution is not finalized');
  requireThat(receipt.exitCode === 0 && receipt.outcome === 'PASS', 'native command failed');
  requireThat(receipt.historicalExecution === false && receipt.identityError === null, 'execution identity unavailable');
  requireThat(receipt.candidate === expected.candidate && receipt.tree === expected.tree && receipt.dirtyStatus === '', 'native source identity mismatch');
  requireThat(Array.isArray(receipt.command) && /(?:^|\/)xcodebuild$/.test(receipt.command[0]) && receipt.command.includes('test') && receipt.command.includes('-resultBundlePath'), 'not a launched xcodebuild test command');
  const names = ['start.json', 'stdout.log', 'stderr.log', 'exit.json'];
  requireThat(Object.keys(receipt.artifacts).sort().join() === [...names].sort().join(), 'required recorder artifacts missing');
  for (const n of names) requireThat(artifactBytes[n] && hash(artifactBytes[n]) === receipt.artifacts[n], 'recorder artifact integrity: ' + n);
  const start = JSON.parse(artifactBytes['start.json']);
  const exit = JSON.parse(artifactBytes['exit.json']);
  for (const k of ['runId','candidate','tree','command','timestampUTC','classification']) requireThat(JSON.stringify(start[k]) === JSON.stringify(receipt[k]), 'recorder start identity mismatch: ' + k);
  requireThat(exit.exitCode === 0 && exit.candidate === expected.candidate && exit.tree === expected.tree, 'recorder exit identity mismatch');
  requireThat(requirements.version === 1 && Array.isArray(requirements.tests) && requirements.tests.length >= 9, 'required test manifest empty or unsupported');
  requireThat(new Set(requirements.tests).size === requirements.tests.length && requirements.tests.every(x => typeof x === 'string' && x.startsWith('BusinessUITests/test')), 'invalid required test identities');
  requireThat(initialRequired.every(id => requirements.tests.includes(id)), 'initial native fixture omitted');
  requireThat(summary.result === 'Passed' && Number.isInteger(summary.totalTestCount) && summary.totalTestCount > 0, 'zero or unsuccessful native tests');
  requireThat(summary.failedTests === 0 && summary.skippedTests === 0 && summary.expectedFailures === 0, 'failed skipped or expected-failure cases');
  requireThat(summary.passedTests === summary.totalTestCount && summary.passedTests >= requirements.tests.length, 'native summary count mismatch');
  requireThat(Array.isArray(summary.testFailures) && summary.testFailures.length === 0, 'native failure payload present');
  requireThat(Number.isFinite(summary.startTime) && Number.isFinite(summary.finishTime) && summary.finishTime > summary.startTime, 'empty native measurement interval');
  const lo = Date.parse(receipt.timestampUTC)/1000, hi = Date.parse(receipt.finishedUTC)/1000;
  requireThat(Number.isFinite(lo) && Number.isFinite(hi) && summary.startTime >= lo - 2 && summary.finishTime <= hi + 2, 'xcresult outside recorded execution');
  const leaves = [];
  const walk = nodes => { for (const n of nodes ?? []) { if (n.nodeType === 'Test Case') leaves.push(n); else walk(n.children); } };
  requireThat(Array.isArray(tests.testNodes), 'native test tree missing'); walk(tests.testNodes);
  requireThat(leaves.length === summary.totalTestCount && leaves.length > 0, 'native test tree count mismatch');
  const ids = leaves.map(n => n.nodeIdentifier);
  requireThat(ids.every(x => typeof x === 'string') && new Set(ids).size === ids.length, 'duplicate or missing native test identifier');
  for (const id of requirements.tests) requireThat(ids.includes(id), 'required native test missing: ' + id);
  requireThat(leaves.every(n => n.result === 'Passed'), 'native leaf did not pass');
  requireThat(leaves.some(n => Number.isFinite(n.durationInSeconds) && n.durationInSeconds > 0), 'zero native case duration payload');
  const devices = summary.devicesAndConfigurations?.map(x => x.device);
  requireThat(devices?.length === 1 && tests.devices?.length === 1, 'unexpected device population');
  for (const d of [...devices, ...tests.devices]) requireThat(d.deviceId === expected.deviceId && d.platform === expected.platform, 'native device/platform mismatch');
  requireThat(expected.platform === 'iOS Simulator', 'unsupported admission platform; physical acceptance not authorized');
  return { outcome:'PASS', environment:'xcuitest-host', candidate:expected.candidate, tree:expected.tree, nativeRunId:receipt.runId, actualNativeCases:leaves.length, requiredNativeCases:requirements.tests.length, platform:expected.platform, deviceId:expected.deviceId, limitations:['structural source-bound local admission, not unforgeable attestation','host fixture assertions and production controls establish behavior; counts alone do not','hosted CI/trust/cost, AT speech, physical devices, certification and publication not established'] };
}
export function assessFiles({ runDir, summaryPath, testsPath, requirementsPath, expected }) {
  const read = p => JSON.parse(fs.readFileSync(p));
  const receipt = read(path.join(runDir,'receipt.json'));
  const artifactBytes = Object.fromEntries(['start.json','stdout.log','stderr.log','exit.json'].map(n => [n,fs.readFileSync(path.join(runDir,n))]));
  return assess({ receipt, summary:read(summaryPath), tests:read(testsPath), requirements:read(requirementsPath), expected, artifactBytes });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const a = process.argv.slice(2); requireThat(a.length === 7,'usage: gate RUN_DIR SUMMARY_JSON TESTS_JSON REQUIREMENTS_JSON EXPECTED_HEAD EXPECTED_TREE DEVICE_ID');
    console.log(JSON.stringify(assessFiles({runDir:a[0],summaryPath:a[1],testsPath:a[2],requirementsPath:a[3],expected:{candidate:a[4],tree:a[5],deviceId:a[6],platform:'iOS Simulator'}}),null,2));
  } catch(e) { console.error('VERIFY-2 ADMISSION REJECTED: ' + e.message); process.exitCode = 64; }
}
