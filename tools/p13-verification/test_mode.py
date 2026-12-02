import unittest,os
from mode_probe import validate
class Mode(unittest.TestCase):
 def test_actual_debug_positive(self):self.assertTrue(validate(os.environ['P13_DEBUG_APK'],'debug')['kernelBlob'])
 def test_actual_debug_profile_claim_rejected(self):
  with self.assertRaisesRegex(ValueError,'cannot establish profile'):validate(os.environ['P13_DEBUG_APK'],'profile')
if __name__=='__main__':unittest.main()
