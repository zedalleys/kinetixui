import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { assess } from './gate.mjs';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const clone = x => structuredClone(x);
function fixture() {
 const summary = JSON.parse(fs.readFileSync(new URL('./fixtures/format-summary.json',import.meta.url)));
 const tests = JSON.parse(fs.readFileSync(new URL('./fixtures/format-tests.json',import.meta.url)));
 const leaves=[];const walk=nodes=>{for(const n of nodes??[]) n.nodeType==='Test Case'?leaves.push(n):walk(n.children);};walk(tests.testNodes);
 const expected={candidate:'1'.repeat(40),tree:'2'.repeat(40),deviceId:tests.devices[0].deviceId,platform:'iOS Simulator'};
 const receipt={schema:'p10-local-run/v1',state:'FINISHED',candidate:expected.candidate,tree:expected.tree,dirtyStatus:'',runId:'synthetic-format-fixture-only',timestampUTC:new Date((summary.startTime-1)*1000).toISOString(),finishedUTC:new Date((summary.finishTime+1)*1000).toISOString(),classification:'gate unit synthetic, not runtime acceptance',command:['xcodebuild','test','-resultBundlePath','synthetic.xcresult'],exitCode:0,outcome:'PASS',historicalExecution:false,identityError:null};
 const start={...receipt};delete start.state;
 const artifactBytes={'start.json':Buffer.from(JSON.stringify(start)),'stdout.log':Buffer.from('synthetic gate fixture, not native execution'),'stderr.log':Buffer.from(''),'exit.json':Buffer.from(JSON.stringify({exitCode:0,candidate:expected.candidate,tree:expected.tree}))};
 receipt.artifacts=Object.fromEntries(Object.entries(artifactBytes).map(([k,b])=>[k,sha(b)]));
 return {receipt,summary,tests,requirements:{version:1,tests:leaves.map(x=>x.nodeIdentifier)},expected,artifactBytes};
}
test('accepts coherent source-bound native-format fixture without claiming new execution',()=>{const r=assess(fixture());assert.equal(r.actualNativeCases,9);assert.equal(r.environment,'xcuitest-host');assert.match(r.limitations.join(),/not unforgeable/);});
const cases=[
 ['zero executed tests',x=>{x.summary.totalTestCount=0;x.summary.passedTests=0;},/zero or unsuccessful/],
 ['native setup failure',x=>{x.receipt.exitCode=65;x.receipt.outcome='FAIL';},/native command failed/],
 ['source drift',x=>{x.expected.tree='3'.repeat(40);},/source identity mismatch/],
 ['dirty source',x=>{x.receipt.dirtyStatus=' M package.swift';},/source identity mismatch/],
 ['artifact tamper',x=>{x.artifactBytes['stdout.log']=Buffer.from('otherbytes');},/artifact integrity/],
 ['skipped required case',x=>{x.summary.skippedTests=1;},/failed skipped/],
 ['expected failures',x=>{x.summary.expectedFailures=1;},/failed skipped/],
 ['missing fixture',x=>{let n=x.tests.testNodes[0];while(n.children)n=n.children[0];n.nodeIdentifier='BusinessUITests/testMissingFixture()';},/required native test missing/],
 ['initial fixture omitted',x=>{x.requirements.tests[0]='BusinessUITests/testUnregistered()';},/initial native fixture omitted/],
 ['empty required manifest',x=>{x.requirements.tests=[];},/required test manifest empty/],
 ['contradictory summary count',x=>{x.summary.passedTests--;},/summary count mismatch/],
 ['empty hierarchy payload',x=>{x.tests.testNodes=[];},/tree count mismatch/],
 ['wrong leaf value',x=>{let n=x.tests.testNodes[0];while(n.children)n=n.children[0];n.result='Failed';},/native leaf did not pass/],
 ['wrong device',x=>{x.expected.deviceId='different';},/device\/platform mismatch/],
 ['foreign execution time',x=>{x.summary.startTime-=10000;},/outside recorded execution/],
 ['missing final receipt',x=>{x.receipt.state='RUNNING';},/not finalized/]
];
for(const[name,mutate,pattern]of cases)test('rejects '+name,()=>{const x=fixture();mutate(x);assert.throws(()=>assess(x),pattern);});

test("required P15 fixture registration retains all thirteen method identities",()=>{const r=JSON.parse(fs.readFileSync(new URL("./required-native-tests.json",import.meta.url)));assert.equal(r.tests.length,13);assert.equal(new Set(r.tests).size,13);for(const id of ["BusinessUITests/testP15ProgressFiniteCallerUpdates()", "BusinessUITests/testP15DisclosureExpandedStateAndControlledInteraction()", "BusinessUITests/testP15ChartFiniteCallerUpdates()", "BusinessUITests/testP15PriorityRTLThemeDynamicTypeContext()"])assert.ok(r.tests.includes(id),id);});
