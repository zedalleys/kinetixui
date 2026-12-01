import {chromium} from 'playwright';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {serveStatic} from './visual-harness.mjs';
const arg=n=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3);
const results=[],errors=[];let assertions=0;const ensure=(v,id)=>{assertions++;if(!v)throw Error('ASSERTION '+id);};
const server=await serveStatic(resolve(arg('dir'))),browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1024,height:900},reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(4000);page.on('pageerror',e=>errors.push(String(e)));
const card=()=>page.locator('#main article'),code=()=>card().locator('figure'),caption=()=>code().locator('figcaption'),details=()=>card().getByRole('button',{name:'Details'}),settle=()=>page.waitForTimeout(60);
const set=async patch=>{await page.evaluate(p=>window.passTest.set(p),patch);await settle();};
async function screen(name){if(arg('screenshots')){mkdirSync(arg('screenshots'),{recursive:true});await page.screenshot({path:join(arg('screenshots'),name+'.png'),fullPage:true});}}
async function test(id,fn){if(arg('only')&&arg('only')!==id)return;await page.setViewportSize({width:1024,height:900});await page.goto(server.base);await page.waitForFunction(()=>!!window.passTest);await fn();results.push({id,result:'PASS'});}
try{
 await test('native-semantics',async()=>{
  ensure(await page.getByRole('article',{name:'Synthetic event pass'}).count()===1,'article-named-by-title');
  const id=await card().getAttribute('aria-labelledby');ensure(await card().locator('#'+id).count()===1,'title-id-target');
  ensure(await card().getByRole('heading',{name:'Synthetic event pass',level:3}).count()===1,'native-heading-level');
  ensure(await card().locator('dl').count()===1&&await card().locator('dt').count()===2&&await card().locator('dd').count()===2,'native-dl-fields');
  ensure(await card().getByRole('separator').count()===1,'native-divider');
  ensure(await code().getByRole('img',{name:'Supplied synthetic code'}).count()===1,'supplied-code-name');
  ensure(await card().locator('time').getAttribute('datetime')==='2026-12-31','supplied-time-unchanged');
  ensure(await card().locator('dd').first().textContent()==='0','zero-field-preserved');
 });
 await test('controlled-naming',async()=>{
  await set({titleId:'replaced-title',title:'Replacement title'});ensure(await card().getAttribute('aria-labelledby')==='replaced-title','changed-title-association');
  ensure(await page.getByRole('article',{name:'Replacement title'}).count()===1,'changed-title-name');
  await set({name:'Explicit pass context'});ensure(await card().getAttribute('aria-label')==='Explicit pass context'&&await card().getAttribute('aria-labelledby')===null,'explicit-name-precedence');
  await set({name:null,showTitle:false});ensure(await card().getAttribute('aria-labelledby')===null,'removed-title-no-stale-reference');
  await set({showTitle:true});ensure(await card().getAttribute('aria-labelledby')==='replaced-title','restored-title-association');
 });
 await test('code-value',async()=>{
  ensure(await caption().textContent()===' SYN-0001 ','exact-readable-reference');
  await set({value:0});ensure(await caption().count()===1&&await caption().textContent()==='0','zero-readable-caption');
  ensure(await caption().isVisible(),'readable-caption-visible');
  await set({value:null});ensure(await caption().count()===0,'missing-caption-not-fabricated');
  await set({value:''});ensure(await caption().count()===1,'empty-supplied-caption-not-missing');
  await set({value:'طلب-ABC / ٠١ ☀️'});ensure(await caption().textContent()==='طلب-ABC / ٠١ ☀️','unicode-reference-preserved');
  ensure(await caption().locator('bdi').getAttribute('dir')==='auto','reference-direction-isolation');
 });
 await test('projection-and-ownership',async()=>{ensure(await page.locator('#rich figcaption strong').textContent()==='provided','rich-caption-projected');ensure(await page.locator('#owner').getAttribute('aria-labelledby')==='outer-title','outer-owned-title');ensure(await page.locator('#nested').getAttribute('aria-labelledby')==='inner-title','inner-owned-title');await set({showOuter:false});ensure(await page.locator('#owner').getAttribute('aria-labelledby')===null,'nested-title-not-borrowed');ensure(await page.locator('#nested').getAttribute('aria-labelledby')==='inner-title','nested-label-preserved');});
 await test('supplied-code-visual',async()=>{
  ensure(await code().locator('.kx-pass-card__visual').evaluate(e=>getComputedStyle(e).filter)==='none','code-not-inverted');
  const original=await code().locator('svg').getAttribute('viewBox');
  await page.evaluate(()=>document.documentElement.classList.add('dark'));await page.waitForTimeout(350);
  ensure(await code().locator('.kx-pass-card__visual').evaluate(e=>getComputedStyle(e).filter)==='none','dark-code-not-inverted');
  ensure(await code().locator('svg').getAttribute('viewBox')===original,'supplied-media-not-replaced');
  ensure(await code().locator('svg').evaluate(e=>getComputedStyle(e).backgroundColor)==='rgb(255, 255, 255)','supplied-quiet-zone-preserved');
  await screen('english-dark');
 });
 await test('native-actions-focus',async()=>{
  await page.locator('#before').focus();await page.keyboard.press('Tab');ensure(await details().count()===1&&await details().evaluate(e=>document.activeElement===e),'keyboard-reaches-action');
  await page.keyboard.press('Enter');await page.keyboard.press('Space');ensure(await page.evaluate(()=>window.passTest.clicks())===2,'native-action-activation');
  await set({field:'B-22',description:'Updated unrelated facts'});ensure(await details().evaluate(e=>document.activeElement===e),'parent-update-focus-stable');
  await page.keyboard.press('Tab');ensure(await card().getByRole('link',{name:'Terms'}).evaluate(e=>document.activeElement===e),'native-link-reachable');
  await page.keyboard.press('Tab');ensure(await page.locator('#after').evaluate(e=>document.activeElement===e),'no-focus-trap');
  await page.keyboard.press('Shift+Tab');ensure(await card().getByRole('link',{name:'Terms'}).evaluate(e=>document.activeElement===e),'shift-tab-native');
  await set({disabled:true});ensure(await details().isDisabled(),'caller-disabled-action');
 });
 await test('error-and-context',async()=>{
  await set({error:'This supplied pass is unavailable. Contact the issuer.'});ensure(await card().getByRole('alert').textContent()==='This supplied pass is unavailable. Contact the issuer.','supplied-error-visible');
  await set({field:'Changed'});ensure(await card().getByRole('alert').count()===1,'unrelated-update-retains-error');
  ensure(await page.locator('#reuse article').count()===5,'five-reuse-contexts');
  ensure(await page.getByRole('article',{name:'Parking permit'}).count()===1,'shared-family-context');
  await screen('error-light');
 });
 await test('rtl-and-long-data',async()=>{
  await set({dir:'rtl',title:'تصريح دخول تجريبي',fieldLabel:'المقعد',field:'ABC-١٢٣ / صفر',value:'PASS-طلب-٠١'});
  const a=await card().locator('.kx-pass-card__field').nth(0).boundingBox(),b=await card().locator('.kx-pass-card__field').nth(1).boundingBox();ensure(a.x>b.x,'rtl-field-order');
  ensure(await caption().textContent()==='PASS-طلب-٠١','rtl-code-not-reversed');
  await page.setViewportSize({width:320,height:900});await set({field:'FIELD-'.repeat(50),value:'طلب-LONG-'.repeat(50)});
  ensure(await card().locator('dd').first().evaluate(e=>e.scrollWidth<=e.clientWidth+1),'long-field-not-clipped');
  ensure(await caption().evaluate(e=>e.scrollWidth<=e.clientWidth+1),'long-caption-not-clipped');
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'narrow-no-page-overflow');
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';document.documentElement.classList.add('dark');});await page.waitForTimeout(350);
  ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'large-text-no-page-overflow');
  ensure(await details().isVisible(),'large-text-action-visible');
  ensure(await code().locator('svg').evaluate(e=>e.getBoundingClientRect().width<=e.parentElement.getBoundingClientRect().width+1),'code-media-fits');
  await screen('arabic-dark-200-text');
 });
 await test('scoped-accessibility',async()=>{
  const req=createRequire(import.meta.url);await page.addScriptTag({content:readFileSync(req.resolve('axe-core/axe.min.js'),'utf8')});const axe=await page.evaluate(()=>window.axe.run(document.querySelector('#main'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));ensure(axe.violations.length===0,'scoped-axe-clear');
  ensure(await card().evaluate(e=>getComputedStyle(e).animationName)==='none','static-reduced-motion');
  await screen('english-light');
 });
 ensure(errors.length===0,'no-unhandled-browser-errors');
}catch(e){results.push({result:'FAIL',error:String(e)});process.exitCode=1;}
finally{const report={result:process.exitCode?'FAIL':'PASS',sourceSHA:arg('source'),cases:results,assertions,skipped:0,errors,environment:{browser:browser.version(),method:'Actual content-addressed packed Angular strict AOT Chromium; supplied synthetic facts/media only'},limitations:['No barcode/QR generation, decoding, admission or expiry authority','No AT speech, native/device acceptance, hosted CI, publication or independent certification']};if(arg('report'))writeFileSync(arg('report'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));await browser.close();await server.close();}
