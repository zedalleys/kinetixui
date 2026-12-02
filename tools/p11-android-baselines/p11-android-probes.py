import os
from pathlib import Path
import subprocess,json,time,uuid,sys,xml.etree.ElementTree as ET,hashlib
O=Path(os.environ.get('KINETIX_P11_ACCESSIBILITY_EVIDENCE','/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility'));mode=sys.argv[1];D=O/'receipts'/('probe-'+mode+'-'+uuid.uuid4().hex[:12]);D.mkdir();adb=os.environ.get('KINETIX_P11_ADB','/Users/ziadfteha/Library/Android/sdk/platform-tools/adb');serial=os.environ.get('KINETIX_P11_ANDROID_SERIAL','emulator-5594');assert serial.startswith('emulator-'),'Physical devices not authorized by this fixture';assert json.loads((O/'receipts/owned-emulator.json').read_text())['serial']==serial
rows=[]
def call(name,args,timeout=15,binary=False):
 t=time.monotonic()
 try:
  r=subprocess.run([adb,'-s',serial,*args],capture_output=True,timeout=timeout);v={'command':[adb,'-s',serial,*args],'exit':r.returncode,'seconds':time.monotonic()-t};out=r.stdout;err=r.stderr
 except subprocess.TimeoutExpired as e:v={'command':[adb,'-s',serial,*args],'exit':'TIMEOUT','seconds':time.monotonic()-t};out=e.stdout or b'';err=e.stderr or b''
 (D/(name+('.png'if binary else'.stdout.log'))).write_bytes(out);(D/(name+'.stderr.log')).write_bytes(err);rows.append({'id':name,**v});return out
call('sdk',['shell','getprop','ro.build.version.sdk']);call('guestcpu',['shell','cat','/proc/cpuinfo']);call('guestmem',['shell','cat','/proc/meminfo']);call('process',['shell','dumpsys','cpuinfo']);call('activity-before',['shell','dumpsys','activity','activities']);call('window-before',['shell','dumpsys','window','windows']);call('accessibility-before',['shell','dumpsys','accessibility'])
if mode=='native':
 apk=O/'receipts/native-baseline-build/p11-minimal-native.apk';call('install',['install','-r',str(apk)],30);call('launch',['shell','am','start','-W','-n','com.kinetixui.p11baseline/.MainActivity'],25)
 for i in range(12):
  s=call('ready-'+str(i),['shell','dumpsys','window','windows'])
  focus=[l for l in s.decode(errors='replace').splitlines()if'mCurrentFocus'in l]
  if any('com.kinetixui.p11baseline'in l for l in focus):break
  time.sleep(.5)
xml=call('hierarchy',['exec-out','uiautomator','dump','/dev/tty'],25);call('screen',['exec-out','screencap','-p'],20,True);call('activity-after',['shell','dumpsys','activity','activities']);call('window-after',['shell','dumpsys','window','windows']);call('logcat',['logcat','-d','-t','800'],20)
text=xml.decode(errors='replace');nodes=[]
if '<?xml'in text and '</hierarchy>'in text:
 raw=text[text.index('<?xml'):text.index('</hierarchy>')+len('</hierarchy>')];(D/'hierarchy.xml').write_text(raw);nodes=[n.attrib for n in ET.fromstring(raw).iter('node')]
summary={'phase':mode,'directory':str(D),'serial':serial,'commands':rows,'nodeCount':len(nodes),'packages':sorted(set(n.get('package','')for n in nodes)),'ANRDialog':any('isn’t responding'in n.get('text','')or"isn't responding"in n.get('text','')for n in nodes),'textsAndDescriptions':[{k:n.get(k)for k in ['text','content-desc','class','checked','enabled','focused','clickable','bounds']}for n in nodes],'rawXMLSHA256':hashlib.sha256(xml).hexdigest()};(D/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps({k:v for k,v in summary.items()if k not in ['commands','textsAndDescriptions']}));
assert not summary['ANRDialog'],'ASSERTION Android system ANR dialog blocks expected baseline'
if mode=='native':assert any('P11 minimal native baseline'==n.get('text')for n in nodes),'ASSERTION expected minimal native app not system/ANR hierarchy';assert any(n.get('content-desc')=='P11 synthetic native action'for n in nodes),'ASSERTION native accessible name missing'
else:assert len(nodes)>0,'ASSERTION no hierarchy nodes'
