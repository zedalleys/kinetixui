import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export const scopes=[['components.manifest.json','components',109],['blocks.manifest.json','blocks',22]];
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const sameKeys=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k));
export function structural(baselines,delivery){
 const failures=Object.fromEntries(['A0','A1','A2','A3','A4'].map(k=>[k,[]]));
 for(const[file,bag,count]of scopes){
  const a=baselines?.[file],b=delivery?.[file];
  if(!obj(a)||!obj(a[bag])||Object.keys(a[bag]).length!==count||!obj(b)||!obj(b[bag])){failures.A0.push(`${file}: exact ${count}-record baseline/delivery bag required`);continue;}
  if(!sameKeys(a,b))failures.A4.push(`${file}: top-level key set changed`);
  for(const key of Object.keys(a))if(key!==bag&&!isDeepStrictEqual(a[key],b[key]))failures.A2.push(`${file}: existing top-level ${key} changed`);
  for(const[id,old]of Object.entries(a[bag])){
   const next=b[bag][id];if(!obj(next)){failures.A1.push(`${file}: record ${id} removed`);continue;}
   for(const key of Object.keys(old))if(!Object.hasOwn(next,key)||!isDeepStrictEqual(old[key],next[key]))failures.A2.push(`${file}:${id}: existing ${key} changed or removed`);
   for(const key of Object.keys(next))if(!Object.hasOwn(old,key)&&!['purpose','terms'].includes(key))failures.A3.push(`${file}:${id}: unrequested ${key}`);
  }
 }
 return Object.fromEntries(Object.entries(failures).map(([id,errors])=>[id,{status:errors.length?'FAIL':'PASS',errors}]));
}
export function leakage(delivery,frozenQueries){
 if(!Array.isArray(frozenQueries)||!frozenQueries.length)return {status:'BLOCKED',reason:'Exact original frozen queries are unavailable; no no-leakage certification'};
 const terms=[];
 for(const[file,bag]of scopes)for(const r of Object.values(delivery[file][bag]))for(const values of Object.values(r.terms??{})){if(Array.isArray(values))terms.push(...values);}
 const leaks=terms.filter(t=>frozenQueries.includes(t));return {status:leaks.length?'FAIL':'PASS',leaks};
}
export function assess(root){
 const baseline=JSON.parse(readFileSync(new URL('./baseline.json',import.meta.url),'utf8'));
 const delivery=Object.fromEntries(scopes.map(([file])=>[file,JSON.parse(readFileSync(resolve(root,file),'utf8'))]));
 return {classification:'P16 independent structural check; not Claude executable checker',conditions:{...structural(baseline,delivery),A5:leakage(delivery,undefined),A6:{status:'BLOCKED',reason:'Original engine/frozen queries/pinned answers/positive vocabulary unavailable',historicalReportedThreshold:'>=36/40',historicalReportedCeiling:'37/40',newRecallMeasurement:null}}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');const r=assess(root);console.log(JSON.stringify(r,null,2));process.exit(Object.values(r.conditions).every(x=>x.status==='PASS')?0:2);
}
