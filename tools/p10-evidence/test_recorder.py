import unittest,tempfile,pathlib,subprocess,json,sys,shutil,hashlib,os
ROOT=pathlib.Path(__file__).resolve().parent
REC=ROOT/'recorder.py'
class EvidenceTests(unittest.TestCase):
 def setUp(self):
  store=pathlib.Path(os.environ['P10_EVIDENCE_CONTROL_ROOT']).resolve();store.mkdir(parents=True,exist_ok=True);self.tmp=pathlib.Path(tempfile.mkdtemp(prefix=self._testMethodName+'-',dir=store));self.root=self.tmp/'runs';self.cwd=ROOT.parents[1];self.sequence=0
 def tearDown(self):(self.tmp/'CONTROL-NOTE.txt').write_text('Intentional negative-control mutations retained alongside pristine run copies. Not unmodified passing execution receipts.\n')
 def execute(self,args):
  self.sequence+=1;d=self.tmp/('detector-%03d'%self.sequence);d.mkdir();r=subprocess.run(args,capture_output=True,text=True);(d/'stdout.log').write_text(r.stdout);(d/'stderr.log').write_text(r.stderr);(d/'result.json').write_text(json.dumps({'command':args,'exitCode':r.returncode}));return r
 def run_record(self,rid='first',code=0,kind='engineering'):
  r=self.execute([sys.executable,str(REC),'run','--root',str(self.root),'--id',rid,'--cwd',str(self.cwd),'--classification',kind,'--',sys.executable,'-c',f"import sys;print('Tests 3 passed' if {code}==0 else 'Tests 1 failed');print('stderr preserved',file=sys.stderr);sys.exit({code})"])
  if (self.root/rid).exists()and not (self.tmp/('pristine-'+rid)).exists():shutil.copytree(self.root/rid,self.tmp/('pristine-'+rid))
  return r
 def verify(self,rid='first'):return self.execute([sys.executable,str(REC),'verify',str(self.root/rid)])
 def edit(self,f):
  p=self.root/'first/receipt.json';v=json.loads(p.read_text());f(v);p.write_text(json.dumps(v))
 def test_legitimate_pass_and_failure_separate(self):
  self.assertEqual(self.run_record('first',1).returncode,1);h=hashlib.sha256((self.root/'first/stdout.log').read_bytes()).hexdigest();self.assertEqual(self.run_record('retry',0).returncode,0);self.assertEqual(self.verify('first').returncode,0);self.assertEqual(self.verify('retry').returncode,0);self.assertEqual(h,hashlib.sha256((self.root/'first/stdout.log').read_bytes()).hexdigest())
 def test_duplicate_refused_without_overwrite(self):
  self.run_record(code=1);p=self.root/'first';before={x.name:hashlib.sha256(x.read_bytes()).hexdigest()for x in p.iterdir()};r=self.run_record();self.assertEqual(r.returncode,64);self.assertIn('FileExistsError',r.stderr);self.assertEqual({x.name:hashlib.sha256(x.read_bytes()).hexdigest()for x in p.iterdir()},before)
 def test_missing_artifact(self):
  self.run_record();(self.root/'first/stderr.log').unlink();r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('missing artifact',r.stderr)
 def test_checksum_changed(self):
  self.run_record();(self.root/'first/stdout.log').write_text('replaced');r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('checksum mismatch',r.stderr)
 def test_failed_promoted(self):
  self.run_record(code=1);self.edit(lambda v:v.update(outcome='PASS'));r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('outcome promotion',r.stderr)
 def test_exit_and_outcome_promoted(self):
  self.run_record(code=1);self.edit(lambda v:v.update(outcome='PASS',exitCode=0));r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('exit promotion',r.stderr)
 def test_skip_cannot_pass(self):
  self.run_record(kind='skipped');r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('unsupported passing classification',r.stderr)
 def test_historical_cannot_pass(self):
  self.run_record(kind='historical');r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('unsupported passing classification',r.stderr)
 def test_historical_marker_rejected(self):
  self.run_record();self.edit(lambda v:v.update(historicalExecution=True));r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('historical cannot be new',r.stderr)
 def test_artifact_inventory_omitted(self):
  self.run_record();self.edit(lambda v:v['artifacts'].pop('stdout.log'));r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('required artifacts',r.stderr)
 def test_identity_tamper(self):
  self.run_record();self.edit(lambda v:v.update(candidate='0'*40));r=self.verify();self.assertEqual(r.returncode,64);self.assertIn('execution identity changed',r.stderr)
 def test_external_consumer_source_identity(self):
  r=self.execute([sys.executable,str(REC),'run','--root',str(self.root),'--id','external','--cwd',str(self.tmp),'--source-cwd',str(self.cwd),'--',sys.executable,'-c','print("consumer ran")']);self.assertEqual(r.returncode,0);self.assertEqual(self.verify('external').returncode,0);v=json.loads((self.root/'external/receipt.json').read_text());self.assertEqual(v['cwd'],str(self.tmp));self.assertEqual(v['sourceCwd'],str(self.cwd))
 def test_missing_git_preserves_setup_refusal(self):
  r=self.execute([sys.executable,str(REC),'run','--root',str(self.root),'--id','no-git','--cwd',str(self.tmp),'--',sys.executable,'-c','print("MUST NOT RUN")']);self.assertEqual(r.returncode,126);self.assertEqual(self.verify('no-git').returncode,0);v=json.loads((self.root/'no-git/receipt.json').read_text());self.assertEqual(v['outcome'],'FAIL');self.assertIn('SETUP REFUSED',(self.root/'no-git/stderr.log').read_text());self.assertNotIn('MUST NOT RUN',(self.root/'no-git/stdout.log').read_text())
 def test_testcounts_retained_raw(self):
  self.run_record();v=json.loads((self.root/'first/receipt.json').read_text());self.assertIn('Tests 3 passed',v['testCounts']['lines']);self.assertTrue((self.root/'first/start.json').exists());self.assertEqual(self.verify().returncode,0)
if __name__=='__main__':unittest.main(verbosity=2)
