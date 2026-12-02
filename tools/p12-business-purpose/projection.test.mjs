import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildDiscovery} from '../../scripts/business-discovery.mjs';
const data=JSON.parse(readFileSync(new URL('../../docs/business-capabilities.json',import.meta.url)));
const manifest=JSON.parse(readFileSync(new URL('../../components.manifest.json',import.meta.url))).components;
const blocks=JSON.parse(readFileSync(new URL('../../blocks.manifest.json',import.meta.url))).blocks;
test('P12-purpose-projection exposes canonical purpose and IoT entities without changing legacy relationships',()=>{
 const {index,errors}=buildDiscovery(data,manifest,blocks);
 assert.deepEqual(errors,[]);
 assert.ok(index.businessPurpose,'P12-purpose-projection missing canonical business-purpose projection');
 assert.equal(Object.keys(index.businessPurpose.entries).length,167);
 assert.equal(Object.keys(index.businessPurpose.entities).length,8);
 assert.equal(index.businessPurpose.entries['iot:DeviceBattery'].sourceDeclaredPlatforms[0],'React');
});
