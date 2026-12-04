/** Development-only, deterministic assessment over an injected semantic result. No retrieval engine or consumer integration. */
export const VERSION = 'p16-r31-capability-preview/v0';
const STATES=new Set(['direct','consumer','composition','preview','unsupported','unknown']);
const norm=s=>String(s??'').normalize('NFC').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي');
export function interpretCapabilities(text, aliases){
 const q=norm(text),found=[];for(const [capability,langs]of Object.entries(aliases))for(const [language,terms]of Object.entries(langs))for(const term of terms){
  const needle=norm(term);const at=q.indexOf(needle);if(at<0)continue;const before=q[at-1]??' ',after=q[at+needle.length]??' ';const joinedConjunction=before==='و'&&!/[\p{L}\p{N}]/u.test(q[at-2]??' ')&&/[\u0600-\u06ff]/.test(needle);if((/[\p{L}\p{N}]/u.test(before)&&!joinedConjunction)||/[\p{L}\p{N}]/u.test(after))continue;
  found.push({capability,language,matchedTerm:term});break;
 }
 const capabilities=[...new Set(found.map(x=>x.capability))];
 return {capabilities,matches:found,confirmationRequired:true,classification:capabilities.length?'suggested-requirements':'unknown-requirement',note:'Bounded bilingual alias recognition is not complete intent understanding. Confirm requirements; do not infer support from a match.'};
}
export function compilePolicy(raw, canonical, verifiedEvidence){
 const errors=[],seen=new Set(),rows=[];
 if(raw.schemaVersion!==VERSION||raw.status!=='PROPOSAL_NOT_APPROVED'||raw.adoptionApproved!==false)errors.push('UNAPPROVED_CONTRACT_STATE');
 for(const fact of raw.facts??[]){
  if(seen.has(fact.id))errors.push('DUPLICATE_FACT:'+fact.id);seen.add(fact.id);
  if(!canonical.has(fact.component))errors.push('INVALID_CANONICAL_REFERENCE:'+fact.component);
  if(!STATES.has(fact.status)||!fact.capability?.trim())errors.push('INVALID_CAPABILITY_FACT:'+fact.id);
  if(!fact.platforms?.length||fact.platforms.some(p=>!canonical.get(fact.component)?.platforms?.includes(p)))errors.push('INVALID_PLATFORM_CLAIM:'+fact.id);
  if(!fact.evidence?.length||fact.evidence.some(e=>!verifiedEvidence.has(e)))errors.push('EVIDENCE_REQUIRED:'+fact.id);
  if(['consumer','composition','preview'].includes(fact.status)&&!fact.requires?.length)errors.push('REQUIREMENTS_MISSING:'+fact.id);
  if(fact.status==='composition'&&(!fact.compositionRefs?.length||fact.compositionRefs.some(k=>!canonical.has(k))))errors.push('COMPOSITION_REQUIREMENTS_MISSING:'+fact.id);
  if(fact.evidence?.some(e=>!fact.platforms.every(p=>raw.evidence[e]?.platforms?.includes(p))))errors.push('EVIDENCE_PLATFORM_MISMATCH:'+fact.id);
  rows.push(structuredClone(fact));
 }
 if(errors.length)throw new Error(errors.join('\n'));
 return {version:VERSION,sourceBaseline:raw.sourceBaseline,canonical,facts:rows,aliases:raw.aliases,conflicts:raw.conflicts,verifiedEvidence:new Set(verifiedEvidence),adoptionApproved:false};
}
function factFor(policy,key,capability,platform){
 const matching=policy.facts.filter(f=>f.component===key&&f.capability===capability);
 return matching.find(f=>f.platforms.includes(platform))??null; // platform guard is essential
}
function assess(entity,requirements,platform,policy,version){
 const base={key:entity.key,eligible:false,direct:false,requires:[],compositionRefs:[],capabilities:[],evidenceLevel:'source-inspected-only',publicationVerified:false};
 if(!platform)return {...base,classification:'clarification',reason:'platform-required'};
 if(!entity.platforms.includes(platform))return {...base,classification:'related-unsatisfied',reason:'unavailable-platform'};
 if(version&&policy.facts.some(f=>f.component===entity.key&&f.evidence.some(e=>policy.canonical.get(entity.key)?.version!==version)))return {...base,classification:'clarification',reason:'version-out-of-scope'};
 if(entity.availability!=='implemented')return {...base,classification:'related-unsatisfied',reason:'not-implemented'};
 const results=requirements.map(capability=>{const f=factFor(policy,entity.key,capability,platform);return f?{capability,status:f.status,requires:f.requires,compositionRefs:f.compositionRefs,evidence:f.evidence,notes:f.notes}:{capability,status:'unknown',requires:[],compositionRefs:[],evidence:[]};});
 const unsupported=results.some(r=>r.status==='unsupported'),unknown=results.some(r=>r.status==='unknown'),conditional=results.some(r=>['consumer','composition','preview'].includes(r.status));
 const requires=[...new Set(results.flatMap(x=>x.requires))],compositionRefs=[...new Set(results.flatMap(x=>x.compositionRefs))];
 if(unsupported)return {...base,classification:'related-unsatisfied',reason:'unsupported-capability',capabilities:results,requires,compositionRefs};
 if(unknown)return {...base,classification:'clarification',reason:'support-unknown-or-unverified',capabilities:results,requires,compositionRefs};
 if(conditional)return {...base,classification:'conditional',reason:'additional-implementation-required',capabilities:results,requires,compositionRefs};
 if(entity.installable!==true)return {...base,classification:'clarification',reason:'standalone-package-not-established',capabilities:results};
 return {...base,classification:'supported-directly',eligible:true,direct:true,reason:'all-requested-capabilities-source-inspected',capabilities:results};
}
export function recommend(semanticResult,request,policy){
 const related=semanticResult.results; // preserve exploratory candidates and their order
 const interpretation=interpretCapabilities(request.q,policy.aliases);
 const explicit=Array.isArray(request.requirements)?request.requirements:null;
 const requirements=explicit??[]; // suggestions or a boolean cannot establish a complete capability request
 let refusal=null;
 if(request.contractVersion&&request.contractVersion!==VERSION)refusal='unknown-contract-version';
 if(!requirements.length)refusal='requirements-require-clarification';
 if(requirements.some(x=>typeof x!=='string'||!x.trim()))refusal='invalid-requirements';
 if(policy.conflicts.some(pair=>pair.every(c=>requirements.includes(c))))refusal='conflicting-requirements';
 const unique=[...new Set(requirements)];
 const assessments=refusal?related.map(e=>({key:e.key,classification:'clarification',eligible:false,direct:false,reason:refusal,requires:[],compositionRefs:[],capabilities:[]})):related.map(e=>assess(e,unique,request.platform,policy,request.version));
 const eligible=assessments.filter(a=>a.eligible===true&&a.direct===true);
 const conditional=assessments.filter(a=>a.classification==='conditional');
 return {contractVersion:VERSION,contractStatus:'PROPOSAL_NOT_APPROVED',productionAdoptionAuthorized:false,mode:request.mode??'explore',interpretation,requirements:unique,related,assessments,eligible,conditional,summary:eligible.length?'verified-source-solution':conditional.length?'conditional-solution':refusal?'clarification-required':'no-verified-supported-solution',diagnostics:[...(semanticResult.diagnostics??[]),...(refusal?[{code:refusal}]:[])],semanticTotal:semanticResult.total};
}
