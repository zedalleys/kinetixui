import os
from pathlib import Path
import subprocess,json,time,uuid,sys
O=Path(os.environ.get('KINETIX_P11_ACCESSIBILITY_EVIDENCE','/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility'));D=O/'receipts'/('boot-original-'+uuid.uuid4().hex[:12]);D.mkdir();adb=os.environ.get('KINETIX_P11_ADB','/Users/ziadfteha/Library/Android/sdk/platform-tools/adb');em='/Users/ziadfteha/Library/Android/sdk/emulator/emulator';serial=os.environ.get('KINETIX_P11_ANDROID_SERIAL','emulator-5594');assert serial.startswith('emulator-'),'Physical devices not authorized by this fixture';assert serial not in subprocess.check_output([adb,'devices'],text=True),'Refuse existing device'
args=[em,'-avd','Medium_Phone_API_37.0','-port',serial.split('-',1)[1],'-read-only','-no-window','-no-audio','-no-boot-anim','-no-snapshot-save','-gpu','swiftshader'];f=(D/'emulator.private.log').open('xb');p=subprocess.Popen(args,stdout=f,stderr=subprocess.STDOUT,start_new_session=True);f.close();identity={'pid':p.pid,'serial':serial,'args':args,'log':str(D/'emulator.private.log'),'classification':'owned read-only original-P10 launch flags; no userAVD reset/configwrites','startedUTC':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())};(D/'identity.json').write_text(json.dumps(identity,indent=2));(O/'receipts/owned-emulator.json').write_text(json.dumps(identity,indent=2));events=[];start=time.monotonic()
while time.monotonic()-start<180:
 if p.poll()is not None:break
 r=subprocess.run([adb,'-s',serial,'shell','getprop','sys.boot_completed'],capture_output=True,text=True,timeout=8);events.append({'seconds':time.monotonic()-start,'exit':r.returncode,'stdout':r.stdout,'stderr':r.stderr})
 if r.returncode==0 and r.stdout.strip()=='1':
  (D/'boot-poll.json').write_text(json.dumps(events,indent=2));print(json.dumps({'result':'BOOT_COMPLETED','seconds':time.monotonic()-start,'identity':identity}));sys.exit(0)
 time.sleep(1)
(D/'boot-poll.json').write_text(json.dumps(events,indent=2));print('BOOT FAILED or TIMEOUT',p.poll());sys.exit(1)
