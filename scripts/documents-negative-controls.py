"""Actual production-source controls. Isolated archives; no mutation of final candidate."""
from pathlib import Path
import subprocess, tempfile, tarfile, io, json, sys, hashlib
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
fn='packages/ui/src/lib/documents.ts';view='packages/ui/src/lib/documents-react.tsx'
controls=[
 ('NC-upload-approved',fn,'does not infer uploaded review approval',[('upload: upload ? "uploaded" : document.upload, availability:', 'upload: upload ? "uploaded" : document.upload, review: upload ? "approved" : document.review, availability:')]),
 ('NC-old-version',fn,'old version response never changes selected version',[('response.versionId !== document.versionId','false')]),
 ('NC-denied-action',view,'denied action never emits intent',[('canPresentDocumentAction(document, name)','true')]),
 ('NC-unknown-progress',fn,'unknown total never becomes completion',[('if (progress.totalBytes === undefined)\n        return { state: "unknown", percent: null };','if (progress.totalBytes === undefined)\n        return { state: "unknown", percent: 100 };')]),
 ('NC-zero-missing','packages/ui/src/components/file-upload.tsx','legacy zero bytes differs from missing size',[('if (bytes == null) return "";','if (!bytes) return "";')]),
 ('NC-cancel-completed',fn,'cancel request is not cancellation acknowledgement',[('upload: "cancellation-requested", operation:','upload: "cancelled", operation:')]),
 ('NC-error-suppressed',view,'error remains exposed',[('const failure = document.error ?? (document.upload === "failed" ? state("failed") : undefined);','const failure = undefined;')]),
 ('NC-focus-removal',view,'delayed accepted removal restores peer focus',[('(target ?? element.querySelector<HTMLElement>("[data-slot=button]:not(:disabled)") ?? element).focus();','void target;')]),
 ('NC-rejected-parent',view,'parent rejected removal never hides record',[
  ('const records = normalizeDocuments(options.records).filter(document => canPresentDocumentAction(document, "viewMetadata"));','const [hidden,setHidden] = React.useState<string[]>([]);\n    const records = normalizeDocuments(options.records).filter(document => canPresentDocumentAction(document, "viewMetadata") && !hidden.includes(documentKey(document)));'),
  ('const intent = documentIntent(selected, action, current.options.createIntentId?.(selected, action));','if(action === "remove")setHidden(old=>[...old,documentKey(document)]);\n        const intent = documentIntent(selected, action, current.options.createIntentId?.(selected, action));')]),
 ('NC-old-retry',fn,'old retry response cannot overwrite active operation',[('response.operationId !== op.id','false')]),
 ('NC-invented-metadata',fn,'missing metadata is never invented',[('source: input.source,','source: input.source ?? "Inferred source",')]),
 ('NC-operation-context',view,'accessible operation context retains filename and version',[('name: document.fileName + " — " + (document.versionLabel ?? document.versionId) + " (" + document.documentId + ")"','name: "Document"')]),
]
controls += [
 ('NC-denied-intent',fn,'withholds consequential action',[('return canPresentDocumentAction(document, action) ?','return true ?')]),
 ('NC-missing-size-zero',fn,'zero and absent size remain distinct',[('sizeBytes: input.sizeBytes,','sizeBytes: input.sizeBytes ?? 0,')]),
 ('NC-version-cycle',fn,'rejects supplied cyclic parent relationships',[('if (path.has(key))\n                throw new TypeError("Cyclic version relationship");','if (path.has(key)) break;')]),
 ('NC-state-revision',fn,'rejects stale or missing opted-in response revisions',[('(document.stateRevision !== undefined && response.stateRevision !== document.stateRevision)','false')]),
 ('NC-withdrawn-announcement',view,'withdrawn metadata cannot remain in a previous live announcement',[
  ('announcedKeys.current.every(key => records.some(document => documentKey(document) === key)) ? announcement : ""','announcement'),
  ('else if ([...previous.keys()].some(key => !signatures.has(key)))','else if (false)')]),
 ('NC-progress-announcement',view,'raw progress increments do not churn the live announcement',[('document.permissions, document.operation?.phase])]','document.permissions, document.operation?.phase, document.progress])]')]),
 ('NC-unrelated-error',fn,'starting review cannot erase an unrelated upload error',[('error: ["upload", "retry", "replace"].includes(kind) ? undefined : document.error','error: undefined')]),
]

controls += [("NC-unrelated-review-success",fn,"successful review cannot clear an unrecovered upload error",[('error: document.upload === "failed" ? document.error : undefined','error: undefined')])]

def digest():
 return hashlib.sha256(subprocess.check_output(['git','diff','HEAD','--binary'],cwd=root)+subprocess.check_output(['git','rev-parse','HEAD'],cwd=root)).hexdigest()
def deps(src,dst):
 dst.mkdir(parents=True,exist_ok=True)
 for p in src.iterdir():
  if p.name not in ['.vite','.vite-temp','.cache']:(dst/p.name).symlink_to(p.resolve(),target_is_directory=p.is_dir())
before=digest();rows=[]
for name,file,test,changes in controls:
 with tempfile.TemporaryDirectory(prefix='kx-document-control-') as d:
  copy=Path(d).resolve()
  with tarfile.open(fileobj=io.BytesIO(subprocess.check_output(['git','archive',head],cwd=root))) as archive:archive.extractall(copy,filter='data')
  for rel in ['node_modules','packages/ui/node_modules']:deps(root/rel,copy/rel)
  cfg=copy/'packages/ui/vitest.config.ts';cfg.write_text(cfg.read_text().replace('defineConfig({','defineConfig({cacheDir:'+json.dumps(str(copy/'.vite'))+','))
  suite='src/lib/documents.test.ts' if file==fn else 'src/file-upload-zero.test.tsx' if name=='NC-zero-missing' else 'src/lib/documents-react.test.tsx'
  if name in ['NC-version-cycle','NC-state-revision']:suite='src/lib/documents-expanded.test.ts'
  if name in ['NC-withdrawn-announcement','NC-progress-announcement']:suite='src/lib/documents-expanded-react.test.tsx'
  if name in ['NC-unrelated-error','NC-unrelated-review-success']:suite='src/lib/documents-error-regression.test.ts'
  cmd=['node',str(root/'packages/ui/node_modules/vitest/vitest.mjs'),'run',suite,'-t',test]
  def execute(which):
   with (out/(name+'-'+which+'.log')).open('w') as f:return subprocess.run(cmd,cwd=copy/'packages/ui',stdout=f,stderr=subprocess.STDOUT).returncode
  positive=execute('positive');assert positive==0,(name,'baseline failed')
  p=copy/file;s=p.read_text();originalSHA=hashlib.sha256(p.read_bytes()).hexdigest()
  for old,new in changes:
   expected=1
   assert s.count(old)==expected,(name,'ambiguous mutation',s.count(old));s=s.replace(old,new,1)
  p.write_text(s);assert p.read_text()==s;mutatedSHA=hashlib.sha256(p.read_bytes()).hexdigest();assert originalSHA!=mutatedSHA;negative=execute('negative');log=(out/(name+'-negative.log')).read_text()
  assert negative!=0 and any(marker in log for marker in ['AssertionError','Error: expect','TestingLibraryElementError']) and test in log and ('FAIL  '+suite) in log,(name,'intended assertion did not reject',log[-1600:])
  rows.append({'id':name,'sourceSHA':head,'file':file,'mutation':changes,'originalTargetSHA256':originalSHA,'mutatedTargetSHA256':mutatedSHA,'mutationAppliedAndReadBack':True,'detector':test,'suite':suite,'command':cmd,'environment':'Vitest pure production helper or React/jsdom','positiveExit':positive,'negativeExit':negative,'result':'PASS','restoration':'Private archive discarded; source candidate never patched'})
assert before==digest(),'candidate changed'
(out/'negative-controls.json').write_text(json.dumps({'sourceSHA':head,'result':'PASS','candidateUnchanged':True,'controls':rows,'motionControl':'NOT APPLICABLE for decorative animation: none added. Existing Progress and spinner reduced-motion runtime checked.'},indent=2)+'\n')
print('PASS:',len(controls),'document production mutations rejected by intended assertions')
