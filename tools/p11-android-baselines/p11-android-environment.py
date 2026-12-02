from pathlib import Path
import subprocess,json,time,os
O=Path(os.environ.get('KINETIX_P11_ACCESSIBILITY_EVIDENCE','/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility'));d=O/'receipts/environment-initial';d.mkdir()
commands={'resources':['sh','-c','sysctl hw.memsize hw.ncpu; vm_stat; memory_pressure -Q'],'adb':['/Users/ziadfteha/Library/Android/sdk/platform-tools/adb','devices','-l'],'adb-version':['/Users/ziadfteha/Library/Android/sdk/platform-tools/adb','version'],'emulator-version':['/Users/ziadfteha/Library/Android/sdk/emulator/emulator','-version'],'avds':['/Users/ziadfteha/Library/Android/sdk/emulator/emulator','-list-avds'],'processes':['ps','-axo','pid,ppid,%cpu,%mem,rss,command']}
for name,args in commands.items():
 t=time.monotonic()
 try:r=subprocess.run(args,capture_output=True,text=True,timeout=20);out={'command':args,'exit':r.returncode,'seconds':time.monotonic()-t,'stdout':r.stdout,'stderr':r.stderr}
 except subprocess.TimeoutExpired as e:out={'command':args,'exit':'TIMEOUT','seconds':time.monotonic()-t,'stdout':str(e.stdout),'stderr':str(e.stderr)}
 (d/(name+'.json')).write_text(json.dumps(out,indent=2)+'\n')
 if name not in ['processes','resources']:print(name,out['exit'],out['stdout'][:1500])
sdk=Path('/Users/ziadfteha/Library/Android/sdk');(d/'installed-paths.json').write_text(json.dumps({'platforms':[p.name for p in(sdk/'platforms').iterdir()],'buildTools':[p.name for p in(sdk/'build-tools').iterdir()],'systemImages':[str(p)for p in(sdk/'system-images').glob('**/source.properties')],'AVDconfigs':[str(p)for p in Path('/Users/ziadfteha/.android/avd').glob('*/config.ini')]},indent=2)+'\n')
P=O.parent/'M6.14-P10-native';print('nativepreviousAPKs',[str(p)for p in P.rglob('*.apk')if'node_modules'not in str(p)][:20])
