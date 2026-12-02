import os
from pathlib import Path
import subprocess,json,time,uuid,sys,xml.etree.ElementTree as ET,hashlib,shutil
O=Path(os.environ.get('KINETIX_P11_ACCESSIBILITY_EVIDENCE','/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility'));kind=sys.argv[1];D=O/'receipts'/('application-'+kind+'-'+uuid.uuid4().hex[:12]);D.mkdir();adb=os.environ.get('KINETIX_P11_ADB','/Users/ziadfteha/Library/Android/sdk/platform-tools/adb');serial=os.environ.get('KINETIX_P11_ANDROID_SERIAL','emulator-5594');assert serial.startswith('emulator-'),'Physical devices not authorized by this fixture';assert json.loads((O/'receipts/owned-emulator.json').read_text())['serial']==serial
P=O.parent;targets={'native':{'apk':str(O/'receipts/native-baseline-build/p11-minimal-native.apk'),'package':'com.kinetixui.p11baseline','title':'P11 minimal native baseline','expected':['P11 synthetic native action','Synthetic selected state','SYNTHETIC-11']},'flutter':{'apk':str(P/'M6.14-P11-flutter/experiments/apks/p11-minimal-flutter-33d5437c4d0dfee3.apk'),'package':'com.example.kinetix_p11_minimal','title':'P11 minimal Flutter baseline','expected':['Activate baseline 0','Baseline selected state','Baseline progress']},'kui-file':{'apk':str(P/'M6.14-P10-native/receipts/native-artifacts/p10-file-owner-57701e19440a2781.apk'),'package':'com.example.kinetix_p10_file','title':'P10 synthetic file','expected':['Choose synthetic files','Remove synthetic-LATIN-مرفق.txt','synthetic-LATIN-مرفق.txt','Supplied error remains']},'kui-virtual':{'apk':str(P/'M6.14-P10-native/receipts/native-artifacts/p10-virtual-owner-f8a4939b13257bd2.apk'),'package':'com.example.kinetix_p10_virtual','title':'P10 synthetic virtual','expected':['إجراء LATIN-000','Long synthetic supplied content','Record 0']}}
if kind=='compose':targets['compose']=json.loads((O/'planning/minimal-compose-target.json').read_text())
if (O/'planning/portable-baseline-targets.json').exists():targets.update(json.loads((O/'planning/portable-baseline-targets.json').read_text()))
t=targets[kind];originalAPK=Path(t['apk']);originalAPK=originalAPK if originalAPK.is_absolute() else O/originalAPK;payload=originalAPK.read_bytes();apkHash=hashlib.sha256(payload).hexdigest();assert not t.get('expectedSHA256')or apkHash==t['expectedSHA256'],'ASSERTION consumer artifact changed before execution';store=O/'receipts/apks';store.mkdir(exist_ok=True);copy=store/(apkHash+'.apk')
if copy.exists():assert hashlib.sha256(copy.read_bytes()).hexdigest()==apkHash
else:copy.write_bytes(payload)
t['originalAPK']=str(originalAPK);t['apk']=str(copy);rows=[]
def call(name,args,timeout=25):
 start=time.monotonic()
 try:r=subprocess.run([adb,'-s',serial,*args],capture_output=True,timeout=timeout);out=r.stdout;err=r.stderr;code=r.returncode
 except subprocess.TimeoutExpired as e:out=e.stdout or b'';err=e.stderr or b'';code='TIMEOUT'
 (D/(name+'.stdout.log')).write_bytes(out);(D/(name+'.stderr.log')).write_bytes(err);rows.append({'id':name,'command':[adb,'-s',serial,*args],'exit':code,'seconds':time.monotonic()-start});return out.decode(errors='replace')
call('cpu-before',['shell','dumpsys','cpuinfo']);call('mem-before',['shell','cat','/proc/meminfo']);call('logcat-before',['logcat','-d','-t','400']);call('install',['install','-r',t['apk']],45);call('fresh-owned-activity',['shell','am','force-stop',t['package']]);call('launch',['shell','am','start','-W','-n',t['package']+'/'+t.get('activity','.MainActivity'),*t.get('launchArgs',[])],30)
for i in range(12):
 s=call('ready-'+str(i),['shell','dumpsys','window','windows']);focus=[l for l in s.splitlines()if'mCurrentFocus'in l]
 if any(t['package']in l for l in focus):break
 time.sleep(.5)
xml=call('hierarchy',['exec-out','uiautomator','dump','/dev/tty'],25);nodes=[]
if'<?xml'in xml and '</hierarchy>'in xml:nodes=[n.attrib for n in ET.fromstring(xml[xml.index('<?xml'):xml.index('</hierarchy>')+12]).iter('node')]
labels='\n'.join(n.get('text','')+' '+n.get('content-desc','')for n in nodes);checks={'expectedPackage':any(n.get('package')==t['package']for n in nodes),'title':t['title']in labels,'noANR':not("isn't responding"in labels or'isn’t responding'in labels),**{e:e in labels for e in t['expected']}}
if kind=='kui-file':
 checks['supplied-visible-prompt-is-accessible-button']=any(n.get('class')=='android.widget.Button'and n.get('content-desc')=='Choose synthetic files'and n.get('clickable')=='true'for n in nodes)
if kind=='native':
 checks['button-role-action']=any(n.get('class')=='android.widget.Button'and n.get('content-desc')=='P11 synthetic native action'and n.get('clickable')=='true'for n in nodes)
 checks['selected-checkbox']=any(n.get('text')=='Synthetic selected state'and n.get('checked')=='true'for n in nodes)
 checks['disabled-state']=any(n.get('text')=='UNAVAILABLE SYNTHETIC ACTION'and n.get('enabled')=='false'for n in nodes)
 checks['editable-value']=any(n.get('class')=='android.widget.EditText'and n.get('text')=='SYNTHETIC-11'for n in nodes)

# Actual keyboard traversal; text field editing or OS chooser is never invoked.
focus=[]
for i in range(2):
 call('tab-'+str(i),['shell','input','keyevent','61']);s=call('tab-hierarchy-'+str(i),['exec-out','uiautomator','dump','/dev/tty']);
 if '<?xml'in s and '</hierarchy>'in s:
  ns=[n.attrib for n in ET.fromstring(s[s.index('<?xml'):s.index('</hierarchy>')+12]).iter('node')];focus.append([n for n in ns if n.get('focused')=='true'])
r=subprocess.run([adb,'-s',serial,'exec-out','screencap','-p'],capture_output=True,timeout=20);(D/'screen.png').write_bytes(r.stdout);call('lastanr',['shell','dumpsys','activity','lastanr']);call('anr-events',['logcat','-d','-b','events','-s','am_anr']);call('process-after',['shell','dumpsys','cpuinfo']);summary={'kind':kind,'target':t,'APK_SHA256':hashlib.sha256(Path(t['apk']).read_bytes()).hexdigest(),'serial':serial,'checks':checks,'nodes':nodes,'keyboardFocusedNodes':focus,'commands':rows,'result':'PASS'if all(checks.values())else'FAIL','boundaries':'OSuiautomator hierarchy and actual keyboardeventinjection; noATspeech, physicaldevice, realfiles/chooser orhostsettings'};(D/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps({'directory':str(D),'kind':kind,'result':summary['result'],'checks':checks}));assert all(checks.values()),'ASSERTION expected application native hierarchy/labels, not systemANR or wrongwindow'
