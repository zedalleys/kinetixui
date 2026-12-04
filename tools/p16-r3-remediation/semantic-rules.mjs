import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
export function validateSemanticBoundaries(root) {
 const c=JSON.parse(readFileSync(resolve(root,'components.manifest.json'))).components;
 const b=JSON.parse(readFileSync(resolve(root,'blocks.manifest.json'))).blocks;
 const errors=[];
 const text=r=>JSON.stringify({purpose:r.purpose,terms:r.terms}).toLowerCase();
 const reject=(id,pattern)=>{const r=id.startsWith('block:')?b[id.slice(6)]:c[id.slice(10)];if(pattern.test(text(r)))errors.push(id+':misleading-capability');};
 reject('component:data-table',/export data|filters,|pages and exports|يصدرها|ويصفيها|تصدير البيانات/);
 reject('component:markdown-editor',/wysiwyg|rich text editor|تحرير مرئي/);
 reject('component:file-upload',/a size limit|حد الحجم|automatic upload|رفع تلقائي/);
 reject('component:virtual-list',/infinite scroll|تمرير لا نهائي|automatic fetching|variable.height/);
 reject('component:password-input',/password strength|قوة كلمة المرور|readout of what is still missing/);
 reject('block:table-toolbar',/export button|bulk actions|زر التصدير|إجراءات جماعية/);
 const required=[['data-table',/sorting/,'en'],['data-table',/React/,'en'],['file-upload',/application owns/,'en'],['file-upload',/يتولى التطبيق/,'ar'],['virtual-list',/fixed.height/,'en'],['virtual-list',/ثابتة الارتفاع/,'ar'],['markdown-editor',/Markdown/,'en'],['markdown-editor',/ماركداون/,'ar']];
 for(const [id,re,l] of required)if(!re.test(c[id].purpose[l]))errors.push('component:'+id+':capability-distinction-missing:'+l);
 for(const [id,r]of [...Object.entries(c).map(([k,v])=>['component:'+k,v]),...Object.entries(b).map(([k,v])=>['block:'+k,v])])for(const l of ['en','ar']){
  if(!r.purpose?.[l]?.trim())errors.push(id+':purpose-missing:'+l);
  if(!Array.isArray(r.terms?.[l])||!r.terms[l].length)errors.push(id+':synonyms-empty:'+l);
 }
 return errors;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){const errors=validateSemanticBoundaries(resolve(process.argv[2]??'.'));console.log(JSON.stringify({status:errors.length?'FAIL':'PASS',errors}));process.exitCode=errors.length?1:0;}
