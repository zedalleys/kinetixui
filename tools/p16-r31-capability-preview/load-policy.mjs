import {readFileSync}from'node:fs';import{resolve,isAbsolute}from'node:path';import{createHash}from'node:crypto';import{compilePolicy}from'./capability-preview.mjs';
export function loadPolicy(root, file=resolve(root,'tools/p16-r31-capability-preview/policy.proposal.json')){
 const raw=JSON.parse(readFileSync(file,'utf8')),canonical=new Map();const pkg=JSON.parse(readFileSync(resolve(root,'packages/ui/package.json')));
 for(const[f,bag,ns]of[['components.manifest.json','components','component'],['blocks.manifest.json','blocks','block']])for(const[id,r]of Object.entries(JSON.parse(readFileSync(resolve(root,f)))[bag]))canonical.set(ns+':'+id,{...r,platforms:r.platforms??Object.keys(r.sources??{}),version:ns==='component'?pkg.version:JSON.parse(readFileSync(resolve(root,'apps/web/package.json'))).version});
 const verified=new Set();for(const[id,e]of Object.entries(raw.evidence)){
  if(isAbsolute(e.path)||e.path.split('/').includes('..')||e.sourceCommit!==raw.sourceBaseline.commit||e.sourceTree!==raw.sourceBaseline.tree)throw Error('UNSAFE_OR_UNBOUND_EVIDENCE:'+id);
  const bytes=readFileSync(resolve(root,e.path)),actual=createHash('sha256').update(bytes).digest('hex');
  if(actual!==e.sha256||!e.anchors.length||e.anchors.some(a=>!bytes.toString('utf8').includes(a)))throw Error('EVIDENCE_SOURCE_MISMATCH:'+id);
  verified.add(id);
 }
 return compilePolicy(raw,canonical,verified);
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){const p=loadPolicy(resolve(process.argv[2]??'.'));console.log(JSON.stringify({status:'PASS',facts:p.facts.length,evidence:p.verifiedEvidence.size,contractStatus:'PROPOSAL_NOT_APPROVED'}));}
