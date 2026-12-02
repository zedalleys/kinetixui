/** Additive canonical purpose projection. No search/ranking, runtime verification or publication inference. */
import {readFileSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const DEFAULT_ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const exactKeys=(o,keys,at,errors)=>{
 if(!o||typeof o!=='object'||Array.isArray(o)){errors.push(`${at}: object required`);return false;}
 for(const k of Object.keys(o))if(!keys.includes(k))errors.push(`${at}: unsupported field ${k}`);
 return true;
};
const text=(s)=>typeof s==='string'&&s.trim().length>0;
const strings=(v)=>Array.isArray(v)&&v.every(text)&&new Set(v).size===v.length;
export function buildBusinessPurpose(data,manifest,blocks,{root=DEFAULT_ROOT}={}){
 const input=data.discovery?.businessPurpose,errors=[];
 if(input===undefined)return {projection:undefined,errors}; // Legacy canonical inputs remain compatible.
 if(!exactKeys(input,['version','coveragePolicy','industryMeaning','entities','entries'],'businessPurpose',errors))return{errors};
 if(input.version!==1)errors.push('businessPurpose: unsupported version');
 if(input.coveragePolicy!=='catalogue-blocks-and-existing-iot-evidence')errors.push('businessPurpose: unsupported coverage policy');
 if(!text(input.industryMeaning))errors.push('businessPurpose: industry meaning required');
 const entries=Array.isArray(input.entries)?input.entries:[],entities=Array.isArray(input.entities)?input.entities:[];
 if(!Array.isArray(input.entries)||!Array.isArray(input.entities))errors.push('businessPurpose: entries and entities arrays required');
 const caps=new Set(data.discovery.capabilities.map(c=>c.id)),domains=new Set(data.discovery.domains.map(d=>d.id));
 const sourceManifest=JSON.parse(readFileSync(resolve(root,'components.manifest.json'),'utf8'));
 const iotIndex=readFileSync(resolve(root,'packages/iot/src/react/index.ts'),'utf8');
 const iotExports=new Set([...iotIndex.matchAll(/export\s*\{([^}]*)\}\s*from/g)].flatMap(m=>m[1].split(',').map(x=>x.trim()).filter(x=>x&&!x.startsWith('type '))));
 const canonicalIot=[...new Set(data.families.flatMap(f=>f.capabilities).filter(r=>['existing','partial'].includes(r.status)).flatMap(r=>r.evidence).filter(r=>r.startsWith('iot:')))];
 const required=[...Object.keys(manifest).map(x=>'ui:'+x),...Object.keys(blocks).map(x=>'block:'+x),...canonicalIot];
 const requiredSet=new Set(required),seen=new Set(),entityIds=new Set();
 const checkEvidence=(evidence,at)=>{
  if(!Array.isArray(evidence)||!evidence.length){errors.push(`${at}: evidence required`);return;}
  for(const e of evidence){
   if(!exactKeys(e,['path','sha256','startLine','endLine','method'],at+' evidence',errors))continue;
   if(typeof e.path!=='string'||e.path.startsWith('/')||e.path.split(/[\\/]/).includes('..')){errors.push(`${at}: invalid evidence path`);continue;}
   try{
    const path=realpathSync(resolve(root,e.path));if(!path.startsWith(realpathSync(root)+sep)){errors.push(`${at}: evidence escapes root`);continue;}
    const bytes=readFileSync(path),lines=bytes.toString('utf8').split(/\r?\n/);if(lines.at(-1)==='')lines.pop();
    if(!Number.isInteger(e.startLine)||!Number.isInteger(e.endLine)||e.startLine<1||e.endLine<e.startLine||e.endLine>lines.length)errors.push(`${at}: citation bounds invalid`);
    if(e.method!=='source-inspection')errors.push(`${at}: unsupported evidence method`);
    if(createHash('sha256').update(bytes).digest('hex')!==e.sha256)errors.push(`${at}: stale source evidence`);
   }catch{errors.push(`${at}: evidence source missing`);}
  }
 };
 const entityProjection={};
 for(const entity of entities){
  const at='businessPurpose entity '+entity?.id;
  if(!exactKeys(entity,['id','title','definition','presentationRefs','evidence'],at,errors))continue;
  if(!/^[a-z][a-z0-9-]*$/.test(entity.id??''))errors.push(`${at}: invalid entity id`);
  if(entityIds.has(entity.id))errors.push(`${at}: duplicate entity id`);entityIds.add(entity.id);
  if(!text(entity.title)||!text(entity.definition))errors.push(`${at}: title and definition required`);
  if(!strings(entity.presentationRefs)||!entity.presentationRefs.length)errors.push(`${at}: presentation refs required`);
  else for(const ref of entity.presentationRefs)if(!canonicalIot.includes(ref))errors.push(`${at}: invalid entity presentation ref ${ref}`);
  checkEvidence(entity.evidence,at);
  entityProjection[entity.id]={...entity,kind:'domain-concept',implementation:'definition-only',publicationStatus:'not-established'};
 }
 const projectionEntries={};
 for(const entry of entries){
  const at='businessPurpose '+entry?.ref;
  if(!exactKeys(entry,['ref','purpose','typicalUserIntent','workflowRole','synonyms','industryRelevance','relatedCapabilities','entities','evidence'],at,errors))continue;
  if(seen.has(entry.ref))errors.push(`${at}: duplicate reference`);seen.add(entry.ref);
  if(!requiredSet.has(entry.ref))errors.push(`${at}: invalid canonical reference`);
  if(!text(entry.purpose)||!text(entry.workflowRole))errors.push(`${at}: purpose and workflow role required`);
  for(const key of ['typicalUserIntent','synonyms','industryRelevance','relatedCapabilities','entities'])if(!strings(entry[key]))errors.push(`${at}: invalid ${key}`);
  if(!entry.typicalUserIntent?.length)errors.push(`${at}: user intent required`);
  for(const id of Array.isArray(entry.industryRelevance)?entry.industryRelevance:[])if(!domains.has(id))errors.push(`${at}: invalid domain ${id}`);
  for(const id of Array.isArray(entry.relatedCapabilities)?entry.relatedCapabilities:[])if(!caps.has(id))errors.push(`${at}: invalid capability ${id}`);
  for(const id of Array.isArray(entry.entities)?entry.entities:[])if(!entityIds.has(id))errors.push(`${at}: invalid entity reference ${id}`);
  const ref=typeof entry.ref==='string'?entry.ref:'',pos=ref.indexOf(':'),kind=ref.slice(0,pos),id=ref.slice(pos+1);
  let platforms=[],implementationKind;
  if(kind==='ui'&&manifest[id]){platforms=manifest[id].platforms;implementationKind=manifest[id].kind;}
  else if(kind==='block'&&blocks[id]){platforms=Object.keys(blocks[id].sources);implementationKind='block-source-composition';}
  else if(kind==='iot'&&canonicalIot.includes(ref)){platforms=['React'];implementationKind='iot-ui-export';if(!iotExports.has(id))errors.push(`${at}: missing IoT export`);}
  for(const platform of platforms)if(!own(sourceManifest.platformDefinitions,platform))errors.push(`${at}: invalid platform declaration ${platform}`);
  checkEvidence(entry.evidence,at);
  projectionEntries[ref]={...entry,kind:implementationKind,implementationStatus:'source-declared',sourceDeclaredPlatforms:[...platforms],publicationStatus:'not-established',limitations:['Purpose metadata does not verify runtime, distribution, specialist suitability or a complete workflow.']};
 }
 for(const ref of required)if(!seen.has(ref))errors.push(`businessPurpose ${ref}: required purpose metadata missing`);
 for(const entity of entities)for(const ref of Array.isArray(entity.presentationRefs)?entity.presentationRefs:[]){const e=projectionEntries[ref];if(e&&(!Array.isArray(e.entities)||!e.entities.includes(entity.id)))errors.push(`businessPurpose entity ${entity.id}: non-reciprocal presentation ref ${ref}`);}
 return{projection:{version:1,coveragePolicy:input.coveragePolicy,industryMeaning:input.industryMeaning,entries:projectionEntries,entities:entityProjection},errors};
}
