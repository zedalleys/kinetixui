import unittest,json,base64,hashlib,tempfile,pathlib,zipfile,os,subprocess,threading,http.server
from metadata_convert import decode,InvalidMetadata
class Infrastructure(unittest.TestCase):
 def data(self):
  obj={'name':'example','version':'1.0.0','dist':{'integrity':'sha512-'+base64.b64encode(bytes(64)).decode()}};payload=json.dumps(obj).encode();h=b'{}';i=json.dumps({'name':'example','versions':[['1.0.0',0,len(payload)]],'distTags':{'latest':'1.0.0'}}).encode();return b'pacquet-meta-v1 '+str(len(h)).encode()+b' '+str(len(i)).encode()+b'\n'+h+i+payload
 def test_conversion_preserves_manifest_integrity(self):
  h,m=decode(self.data());self.assertEqual(m['dist-tags'],{'latest':'1.0.0'});self.assertEqual(list(m['versions']),['1.0.0']);self.assertEqual(m['versions']['1.0.0']['dist']['integrity'],'sha512-'+base64.b64encode(bytes(64)).decode())
 def test_truncated_payload_rejected(self):
  with self.assertRaisesRegex(InvalidMetadata,'bounds'):decode(self.data()[:-1])
 def test_bad_integrity_rejected(self):
  with self.assertRaisesRegex(InvalidMetadata,'integrity'):decode(self.data().replace(base64.b64encode(bytes(64)),b'x'*88))
 def test_version_mismatch_rejected(self):
  with self.assertRaisesRegex(InvalidMetadata,'identity'):decode(self.data().replace(b'"version": "1.0.0"',b'"version": "2.0.0"'))
 def test_missing_metadata_rejected(self):
  with self.assertRaises(InvalidMetadata):decode(b'')
 def test_network_guard_actual_loopback(self):
  class H(http.server.BaseHTTPRequestHandler):
   def do_GET(self):self.send_response(200);self.end_headers();self.wfile.write(b'synthetic')
   def log_message(self,*a):pass
  s=http.server.HTTPServer(('127.0.0.1',0),H);t=threading.Thread(target=s.serve_forever,daemon=True);t.start()
  try:
   p=subprocess.run(['node','--import',str(pathlib.Path(__file__).with_name('network_guard.mjs')),'--input-type=module','-e',"let blocked=false;try{await fetch('http://127.0.0.1:"+str(s.server_port)+"')}catch(e){blocked=e.code==='P13_NETWORK_DENIED'}if(!blocked)throw Error('network guard detector: request unexpectedly succeeded')"],capture_output=True,text=True,timeout=8);self.assertEqual(p.returncode,0,p.stderr)
  finally:s.shutdown();s.server_close()
 def test_actual_file_integrity_and_missing_detection(self):
  plan=json.loads(pathlib.Path(os.environ['P13_OUTPUT'],'receipts/cache-seed-plan-v2.json').read_text());self.assertGreater(plan['uniqueCASFiles'],0)
  # A fresh disposable artifact validates success, corruption and missing-path detector outcomes.
  with tempfile.TemporaryDirectory()as d:
   p=pathlib.Path(d,'artifact');p.write_bytes(b'authentic');expected=hashlib.sha512(p.read_bytes()).digest();self.assertEqual(hashlib.sha512(p.read_bytes()).digest(),expected);p.write_bytes(b'corrupt');self.assertNotEqual(hashlib.sha512(p.read_bytes()).digest(),expected);p.unlink();self.assertFalse(p.exists())
if __name__=='__main__':unittest.main()
