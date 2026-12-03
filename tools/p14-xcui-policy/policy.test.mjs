import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNTIME_ENVIRONMENTS, HEADLESS_ENVIRONMENTS, levelFrom } from '../../scripts/evidence-levels.mjs';
const observed={implemented:true,build:true,interaction:['xcuitest-host'],accessibility:['xcuitest-host']};
test('launched XCUI has its own runtime identifier',()=>{assert(RUNTIME_ENVIRONMENTS.includes('xcuitest-host'));assert.equal(levelFrom(observed),'runtime');});
test('old in-process xctest remains headless',()=>{assert(HEADLESS_ENVIRONMENTS.includes('xctest'));assert(!RUNTIME_ENVIRONMENTS.includes('xctest'));assert.equal(levelFrom({...observed,interaction:['xctest'],accessibility:['xctest']}),'headless');});
test('both observed kinds are required',()=>{assert.equal(levelFrom({...observed,accessibility:['xctest']}),'headless');assert.equal(levelFrom({...observed,accessibility:[]}),'build');});
test('source and build requirements still hold',()=>{assert.equal(levelFrom({...observed,build:false}),'source');assert.equal(levelFrom({...observed,source:false}),'source');assert.equal(levelFrom({...observed,implemented:false}),'not-implemented');});
test('unclassified native-looking names cannot earn runtime',()=>{assert.equal(levelFrom({...observed,interaction:['simulator'],accessibility:['simulator']}),'headless');});
