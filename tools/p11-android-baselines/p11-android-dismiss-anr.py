from pathlib import Path
import subprocess,json,uuid,xml.etree.ElementTree as ET,re,time,sys
O=Path('/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility');D=O/'receipts'/('dismiss-owned-anr-'+uuid.uuid4().hex[:12]);D.mkdir();adb='/Users/ziadfteha/Library/Android/sdk/platform-tools/adb';serial='emulator-5594';assert json.loads((O/'receipts/owned-emulator.json').read_text())['serial']==serial
rows=[]
def call(args,timeout=25):
 start=time.monotonic();r=subprocess.run([adb,'-s',serial,*args],capture_output=True,timeout=timeout);rows.append({'command':[adb,'-s',serial,*args],'exit':r.returncode,'seconds':time.monotonic()-start,'stdout':r.stdout.decode(errors='replace'),'stderr':r.stderr.decode(errors='replace')});return r.stdout
xml=call(['exec-out','uiautomator','dump','/dev/tty']).decode(errors='replace');(D/'before.xml.log').write_text(xml);assert'<?xml'in xml and '</hierarchy>'in xml
root=ET.fromstring(xml[xml.index('<?xml'):xml.index('</hierarchy>')+12]);nodes=list(root.iter('node'));assert any("System UI isn't responding"==n.get('text')for n in nodes),'Refuse unrecognized window'
n=next(n for n in nodes if n.get('resource-id')=='android:id/aerr_close'and n.get('text')=='Close app');xy=list(map(int,re.findall(r'\d+',n.get('bounds'))));assert len(xy)==4
call(['shell','input','tap',str((xy[0]+xy[2])//2),str((xy[1]+xy[3])//2)]);call(['shell','am','start','-W','-n','com.kinetixui.p11baseline/.MainActivity']);after=call(['exec-out','uiautomator','dump','/dev/tty']).decode(errors='replace');(D/'after.xml.log').write_text(after);(D/'commands.json').write_text(json.dumps(rows,indent=2)+'\n');print(json.dumps({'ownedSerial':serial,'coordinateSource':'actualAndroidXML android:id/aerr_close bounds','before':'System UI ANR','afterContainsNativeApp':'P11 minimal native baseline'in after,'afterContainsANR':"isn't responding"in after,'directory':str(D)}));assert 'P11 minimal native baseline'in after,'ASSERTION recovery did not expose minimal nativeapp'
