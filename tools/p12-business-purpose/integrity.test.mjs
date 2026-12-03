import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {buildDiscovery} from '../../scripts/business-discovery.mjs';
import {buildBusinessPurpose} from '../../scripts/business-purpose.mjs';
const read=n=>JSON.parse(readFileSync(new URL('../../'+n,import.meta.url)));
const data=read('docs/business-capabilities.json'),manifest=read('components.manifest.json').components,blocks=read('blocks.manifest.json').blocks;
const baseline=n=>JSON.parse(execFileSync('git',['show','6b1c990e82606edcbd0f782ed4cdc5d26abdaa72:'+n],{encoding:'utf8'}));
const clone=()=>structuredClone(data);
function rejects(label,mutate,expected){test(label,()=>{const d=clone();mutate(d.discovery.businessPurpose);const r=buildBusinessPurpose(d,manifest,blocks);assert.ok(r.errors.some(e=>e.includes(expected)),label+': intended validation error missing: '+r.errors.join(';'));});}
test('all historical canonical fields,109 catalogue IDs,22 blocks and169 capability rows preserved',()=>{
 const d=clone();delete d.discovery.businessPurpose;assert.deepEqual(d,baseline('docs/business-capabilities.json'));
 // P16 explicitly permits only purpose/terms additions; all old keys and values remain exact.
 for(const [current,prior]of [[manifest,baseline('components.manifest.json').components],[blocks,baseline('blocks.manifest.json').blocks]]){
  assert.deepEqual(Object.keys(current),Object.keys(prior));
  for(const [id,record]of Object.entries(current)){
   for(const key of Object.keys(record))assert.ok(Object.hasOwn(prior[id],key)||['purpose','terms'].includes(key),'unrequested canonical field '+key);
   assert.deepEqual(Object.fromEntries(Object.keys(prior[id]).map(key=>[key,record[key]])),prior[id]);
  }
 }
 assert.equal(Object.keys(manifest).length,109);assert.equal(Object.keys(blocks).length,22);assert.equal(data.families.flatMap(f=>f.capabilities).length,169);
});
test('legacy data projects exactly the original discovery index',()=>{const d=clone();delete d.discovery.businessPurpose;const {index,errors}=buildDiscovery(d,manifest,blocks);assert.deepEqual(errors,[]);assert.deepEqual(index,baseline('discovery-index.json'));});
test('enrichment does not alter old index fields or industry coverage',()=>{const {index,errors}=buildDiscovery(data,manifest,blocks);assert.deepEqual(errors,[]);delete index.businessPurpose;assert.deepEqual(index,baseline('discovery-index.json'));});
test('every projected platform equals canonical source declaration; no publication promotion',()=>{
 const {projection,errors}=buildBusinessPurpose(data,manifest,blocks);assert.deepEqual(errors,[]);
 for(const [ref,e]of Object.entries(projection.entries)){
  const [kind,id]=ref.split(':');const expected=kind==='ui'?manifest[id].platforms:kind==='block'?Object.keys(blocks[id].sources):['React'];
  assert.deepEqual(e.sourceDeclaredPlatforms,expected);assert.equal(e.publicationStatus,'not-established');assert.equal(e.implementationStatus,'source-declared');
 }
 for(const e of Object.values(projection.entities)){assert.equal(e.kind,'domain-concept');assert.equal(e.implementation,'definition-only');assert.ok(!('platforms'in e));}
});
rejects('NC-purpose-required',b=>delete b.entries[0].purpose,'purpose and workflow role required');
rejects('NC-missing-record',b=>b.entries.splice(0,1),'required purpose metadata missing');
rejects('NC-invalid-entity-reference',b=>b.entries[0].entities=['imaginary-transport'],'invalid entity reference');
rejects('NC-duplicate-reference',b=>b.entries.push(structuredClone(b.entries[0])),'duplicate reference');
rejects('NC-duplicate-entity-id',b=>b.entities.push(structuredClone(b.entities[0])),'duplicate entity id');
rejects('NC-platform-invention',b=>b.entries[0].platforms=['ImaginaryOS'],'unsupported field platforms');
rejects('NC-publication-invention',b=>b.entries[0].publicationStatus='published','unsupported field publicationStatus');
rejects('NC-missing-source',b=>b.entries[0].evidence[0].path='missing-p12-source.tsx','evidence source missing');
rejects('NC-stale-source',b=>b.entries[0].evidence[0].sha256='0'.repeat(64),'stale source evidence');
rejects('NC-invalid-citation',b=>b.entries[0].evidence[0].endLine=Number.MAX_SAFE_INTEGER,'citation bounds invalid');
rejects('NC-invalid-domain',b=>b.entries[0].industryRelevance=['new-unregistered-domain'],'invalid domain');
rejects('NC-invalid-capability',b=>b.entries[0].relatedCapabilities=['new-taxonomy'],'invalid capability');
rejects('NC-licensing-restriction',b=>b.entries[0].tier='pro','unsupported field tier');
rejects('NC-invalid-version',b=>b.version=2,'unsupported version');
rejects('NC-entity-platform-promotion',b=>b.entities[0].platforms=['Flutter'],'unsupported field platforms');
rejects('NC-reciprocal-entity-links',b=>b.entities[0].presentationRefs.push('iot:DeviceBattery'),'non-reciprocal presentation ref');
rejects('NC-malformed-reference-list',b=>b.entries[0].industryRelevance=42,'invalid industryRelevance');
