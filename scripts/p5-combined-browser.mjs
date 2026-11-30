import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve,join } from 'node:path';
import { serveStatic } from './visual-harness.mjs';
const arg=n=>process.argv.find(x=>x.startsWith('--'+n+'='))?.slice(n.length+3);
const server=await serveStatic(resolve(arg('dir'))), browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1024,height:900},reducedMotion:'reduce'}), page=await context.newPage();
let assertions=0;const cases=[],errors=[];const ensure=(v,name)=>{assertions++;if(!v)throw Error('ASSERTION '+name);};page.on('pageerror',e=>errors.push(String(e)));
try{
 await page.addInitScript(()=>{window.syntheticCopies=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:value=>{window.syntheticCopies.push(value);return Promise.resolve();}}});});
 await page.goto(server.base);const reference=page.locator('kx-reference-code'), upload=page.locator('kx-file-upload');await reference.waitFor();await upload.waitFor();
 ensure(await reference.locator('[translate=no]').textContent()==='SYN-P5-001','combined-reference-exact');ensure(await upload.getByLabel('Supporting files').getAttribute('multiple')!==null,'combined-native-multiple');
 ensure((await upload.locator('[data-file-id="synthetic-zero"]').textContent()).includes('0 B'),'combined-zero-size');
 const ids=await page.locator('[id]').evaluateAll(es=>es.map(e=>e.id));ensure(ids.length===new Set(ids).size,'shared-id-allocation-unique');
 await reference.getByRole('button',{name:'Copy Service reference'}).click();await page.getByRole('status').filter({hasText:'Copied'}).waitFor();ensure((await page.evaluate(()=>window.syntheticCopies))[0]==='SYN-P5-001','combined-exact-copy-adapter');
 await upload.getByLabel('Supporting files').setInputFiles([{name:'synthetic-note.txt',mimeType:'text/plain',buffer:Buffer.from('synthetic only')},{name:'synthetic-empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)}]);
 await upload.locator('[data-file-id="synthetic-2"]').waitFor();ensure(await upload.locator('[data-file-id]').count()===3,'combined-parent-accepts-selection');
 ensure((await upload.locator('[data-file-id="synthetic-2"]').textContent()).includes('0 B'),'combined-native-zero-selection');
 await upload.locator('[data-file-id="synthetic-1"]').getByRole('button',{name:/Remove/}).click();await page.waitForFunction(()=>document.querySelectorAll('kx-file-upload [data-file-id]').length===2);ensure(await upload.locator('[data-file-id="synthetic-zero"]').count()===1,'combined-exact-removal-preserves-other');
 ensure(await reference.evaluate(e=>getComputedStyle(e).display)!=='inline','combined-reference-styles');ensure(await upload.locator('.kx-file-upload__list').evaluate(e=>getComputedStyle(e).display)!=='none','combined-upload-styles');cases.push({id:'two-component-interactions',result:'PASS'});
 const req=createRequire(import.meta.url);await page.addScriptTag({content:readFileSync(req.resolve('axe-core/axe.min.js'),'utf8')});const axe=await page.evaluate(()=>window.axe.run(document.querySelector('main'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));ensure(axe.violations.length===0,'combined-scoped-axe');cases.push({id:'shared-semantics',result:'PASS'});
 await page.setViewportSize({width:320,height:900});await page.evaluate(()=>{document.documentElement.dir='rtl';document.documentElement.classList.add('dark');document.documentElement.style.fontSize='200%';});ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'combined-narrow-rtl-text');ensure(await reference.getByRole('button',{name:'Copy Service reference'}).isVisible(),'combined-action-visible');
 if(arg('screenshots')){mkdirSync(arg('screenshots'),{recursive:true});await page.screenshot({path:join(arg('screenshots'),'combined-dark-rtl-text.png'),fullPage:true});}cases.push({id:'combined-responsive',result:'PASS'});ensure(errors.length===0,'no-browser-errors');
}catch(e){cases.push({id:'failure',result:'FAIL',error:String(e)});process.exitCode=1;}
finally{const result={result:process.exitCode?'FAIL':'PASS',source:arg('source'),cases,assertions,skipped:0,errors,environment:browser.version(),limitations:['Actual same-page packed Angular AOT; synthetic clipboard adapter, no user clipboard read','Synthetic files only; no network upload, OS file-picker automation, AT speech or device acceptance']};if(arg('out'))writeFileSync(arg('out'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));await context.close();await browser.close();await server.close();}
