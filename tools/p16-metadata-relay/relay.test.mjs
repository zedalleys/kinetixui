import {createHash} from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {resolve,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {scopes,structural,leakage,assess} from './check.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const baseline=JSON.parse(readFileSync(new URL('./baseline.json',import.meta.url),'utf8'));
const delivered=Object.fromEntries(scopes.map(([f])=>[f,JSON.parse(readFileSync(resolve(root,f),'utf8'))]));
const source=readFileSync(resolve(root,'docs/business-capabilities.json'),'utf8');const entries=JSON.parse(source).discovery.businessPurpose.entries;
const clone=x=>structuredClone(x);const allPass=x=>Object.values(x).every(c=>c.status==='PASS');
test('all131 canonical records retain exact prior content under A0–A4',()=>assert.ok(allPass(structural(baseline,delivered))));
test('all167 P12 entries remain exact while131 canonical records gain verified bilingual purpose and synonyms',()=>{
 const provenance=JSON.parse(readFileSync(new URL('./BILINGUAL-PROVENANCE.json',import.meta.url),'utf8'));
 const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
 assert.equal(entries.length,167);
 assert.equal(hash(entries),provenance.preservedP12EntriesSHA256,'P12 records must not be rewritten by canonical enrichment');
 const canonical=new Map();let count=0;
 for(const[file,bag]of scopes)for(const[id,r]of Object.entries(delivered[file][bag])){
  const ref=(bag==='components'?'component:':'block:')+id;
  assert.deepEqual(Object.keys(r.purpose),['en','ar']);assert.deepEqual(Object.keys(r.terms),['en','ar']);
  for(const lang of ['en','ar']){
   assert.equal(typeof r.purpose[lang],'string');assert.ok(r.purpose[lang].trim().length>0);
   assert.ok(Array.isArray(r.terms[lang])&&r.terms[lang].length>0);
   assert.ok(r.terms[lang].every(t=>typeof t==='string'&&t.trim().length>0));
   assert.equal(new Set(r.terms[lang]).size,r.terms[lang].length);
  }
  assert.match(r.purpose.ar,/[\u0600-\u06ff]/);
  canonical.set(ref,{purpose:r.purpose,terms:r.terms});count++;
 }
 assert.equal(count,131);assert.equal(new Set(provenance.referenceRecordOrder).size,131);
 assert.deepEqual(new Set(canonical.keys()),new Set(provenance.referenceRecordOrder));
 const projection=Object.fromEntries(provenance.referenceRecordOrder.map(id=>[id,canonical.get(id)]));
 assert.equal(hash(projection),provenance.remediationProjectionSHA256 ?? provenance.referenceProjectionSHA256,'canonical bilingual text and synonym lists must match the explicitly pinned delivery projection; original reference identity is retained');
});
test('stable record ordering and each dependency/status/platform value are preserved',()=>{for(const[f,bag]of scopes){assert.deepEqual(Object.keys(delivered[f][bag]),Object.keys(baseline[f][bag]));for(const[id,r]of Object.entries(baseline[f][bag])){const n=delivered[f][bag][id];for(const k of Object.keys(r))assert.deepEqual(n[k],r[k]);}}});
test('A0 refuses a zero-record matching baseline rather than vacuously passing',()=>{let b=clone(baseline);b['components.manifest.json'].components={};assert.equal(structural(b,delivered).A0.status,'FAIL');});
test('A0 refuses swapped file bags independently of filenames',()=>{let d=clone(delivered);d['components.manifest.json']=d['blocks.manifest.json'];assert.equal(structural(baseline,d).A0.status,'FAIL');});
test('A1 detects an actually deleted canonical record',()=>{let d=clone(delivered);delete d['components.manifest.json'].components.accordion;assert.equal(structural(baseline,d).A1.status,'FAIL');});
test('A2 detects changed original source facts',()=>{let d=clone(delivered);assert.ok(Object.hasOwn(baseline['blocks.manifest.json'].blocks['sign-in'],'description'));d['blocks.manifest.json'].blocks['sign-in'].description='Wrong original description';assert.equal(structural(baseline,d).A2.status,'FAIL');});
test('A3 rejects unrequested businessPurpose even while purpose is present',()=>{let d=clone(delivered);d['components.manifest.json'].components.accordion.businessPurpose='unrequested';assert.equal(structural(baseline,d).A3.status,'FAIL');});
test('A4 rejects an extra top-level metadataVersion',()=>{let d=clone(delivered);d['components.manifest.json'].metadataVersion=1;assert.equal(structural(baseline,d).A4.status,'FAIL');});
test('synthetic-only leakage detector catches exact synthetic query; absence is BLOCKED',()=>{let d=clone(delivered);d['components.manifest.json'].components.accordion.terms.en=['synthetic verification phrase'];assert.equal(leakage(d,['synthetic verification phrase']).status,'FAIL');assert.equal(leakage(d,undefined).status,'BLOCKED');});
test('structural-only assessor cannot fabricate recall without an explicit engine invocation',()=>{let r=assess(root);assert.equal(r.conditions.A5.status,'BLOCKED');assert.equal(r.conditions.A6.status,'BLOCKED');assert.equal(r.conditions.A6.newRecallMeasurement,null);});

// Bounded shape checks complement the original A0–A4 preservation invariants.
import {validateCanonicalPurpose} from '../../scripts/canonical-purpose-metadata.mjs';
test('optional metadata keeps legacy records valid and accepts the bilingual delivery',()=>{assert.deepEqual(validateCanonicalPurpose({},'legacy'),[]);for(const[f,bag]of scopes)for(const[id,r]of Object.entries(delivered[f][bag]))assert.deepEqual(validateCanonicalPurpose(r,id),[]);});
test('canonical shape rejects malformed purpose, terms, locales and missing paired fields',()=>{
 const good={purpose:{en:'Present supplied data'},terms:{en:['data']}};
 for(const mutate of [r=>r.purpose.en=0,r=>r.terms.en='data',r=>r.terms.en=['data','data'],r=>r.terms.en=[''],r=>r.purpose.published='yes',r=>delete r.terms,r=>r.terms.ar=[]]){const r=clone(good);mutate(r);assert.ok(validateCanonicalPurpose(r,'synthetic').length);}
});
