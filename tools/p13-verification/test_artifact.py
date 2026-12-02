import unittest,json,os,tempfile
from pathlib import Path
from artifact_integrity import verify
class Artifact(unittest.TestCase):
 def input(self):
  x=json.loads((Path(os.environ['P13_OUTPUT'])/'planning/baseline.json').read_text());return Path(x['frozenPnpmTar']),'735e75fcb44da64a0123ccf3118364aa9235893bf8f3c3090bc845f1e96c2285'
 def test_exact_frozen_tar(self):p,h=self.input();self.assertEqual(verify(p,h),h)
 def test_corrupted_frozen_tar_copy_refused(self):
  p,h=self.input()
  with tempfile.TemporaryDirectory()as d:
   q=Path(d,'mutated.tgz');b=bytearray(p.read_bytes());b[len(b)//2]^=1;q.write_bytes(b)
   with self.assertRaisesRegex(ValueError,'integrity mismatch'):verify(q,h)
 def test_missing_required_artifact_refused(self):
  with tempfile.TemporaryDirectory()as d:
   with self.assertRaisesRegex(ValueError,'artifact missing'):verify(Path(d,'absent.tgz'),self.input()[1])
if __name__=='__main__':unittest.main()
