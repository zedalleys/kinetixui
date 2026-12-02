import zipfile,sys,json,hashlib
from pathlib import Path
def validate(apk,declared):
 with zipfile.ZipFile(apk)as z:names=z.namelist();kernel=any(n.endswith('kernel_blob.bin')for n in names);aot=any(n.endswith('/libapp.so')for n in names)
 if declared=='profile'and(kernel or not aot):raise ValueError('debug or non-AOT APK cannot establish profile measurement')
 if declared=='debug'and not kernel:raise ValueError('debug kernel evidence absent')
 return {'declared':declared,'kernelBlob':kernel,'aotLibApp':aot,'apkSHA256':hashlib.sha256(Path(apk).read_bytes()).hexdigest()}
if __name__=='__main__':print(json.dumps(validate(sys.argv[1],sys.argv[2])))
