from pathlib import Path
import subprocess,json,time,uuid,os
O=Path(os.environ.get('KINETIX_P11_ACCESSIBILITY_EVIDENCE','/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility'));D=O/'receipts'/('owned-cleanup-'+uuid.uuid4().hex[:12]);D.mkdir();identity=json.loads((O/'receipts/owned-emulator.json').read_text());serial=identity['serial'];assert serial.startswith('emulator-'),'Physical devices not authorized';adb=os.environ.get('KINETIX_P11_ADB','/Users/ziadfteha/Library/Android/sdk/platform-tools/adb');before=subprocess.run([adb,'-s',serial,'emu','avd','name'],capture_output=True,text=True,timeout=15);assert before.returncode==0 and 'Medium_Phone_API_37.0'in before.stdout,'Refuse unexpected or missing owned AVD'
r=subprocess.run([adb,'-s',serial,'emu','kill'],capture_output=True,text=True,timeout=15);assert r.returncode==0,r.stderr;poll=[]
for i in range(15):
 q=subprocess.run([adb,'devices'],capture_output=True,text=True,timeout=8);poll.append({'seconds':i,'exit':q.returncode,'stdout':q.stdout,'stderr':q.stderr})
 if serial not in q.stdout:break
 time.sleep(1)
result={'ownedSerial':serial,'launchPID':identity['pid'],'AVDNameBefore':before.stdout,'killExit':r.returncode,'killStdout':r.stdout,'killStderr':r.stderr,'polls':poll,'result':'PASS'if serial not in poll[-1]['stdout']else'BLOCKED','scope':'Only owned instance; no AVD reset/wipe, SDK/settings/hostprivacy change, or other device operation'};(D/'receipt.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'result':result['result'],'ownedSerial':serial,'receipt':str(D/'receipt.json')}));assert result['result']=='PASS','Owned emulator still listed'
