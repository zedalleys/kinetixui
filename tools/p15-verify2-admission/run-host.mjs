// Local proposal: dry-run by default; not wired to a hosted workflow.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { assessFiles } from './gate.mjs';
const fail = message => { throw new Error(message); };
const call = (command,args,options={}) => { const r=spawnSync(command,args,{encoding:'utf8',...options});if(r.error||r.status!==0)fail(command+' failed: '+(r.error?.message??r.stderr??r.stdout));return r.stdout; };
const root=process.cwd();
const output=path.resolve(process.env.VERIFY2_OUTPUT ?? path.join(root,'.verify2-output')); 
const project='native-tests/p14-accessibility/BusinessHost.xcodeproj';
const scheme='BusinessHost';
const requirements=path.join(root,'tools/p15-verify2-admission/required-native-tests.json');
const plan={classification:'proposal, not executed',project,scheme,requirements,platform:'iOS Simulator',requiredXcode:'Xcode 27.2',existingDeviceOnly:true,noSDKDownload:true,noDeletion:true,hostedAdmission:'owner controlled, not established'};
if(!process.argv.includes('--execute')){console.log(JSON.stringify(plan,null,2));process.exit(0);}
let ownedBoot=false,device;
try {
 if(output===root||output.startsWith(root+path.sep))fail('SETUP REFUSED: VERIFY2_OUTPUT must be a fresh directory outside the source checkout');
 if(fs.existsSync(output))fail('output exists; choose fresh checkout/run; never overwrite receipts');fs.mkdirSync(output);
 fs.writeFileSync(path.join(output,'plan.json'),JSON.stringify(plan,null,2));
 const version=call('xcodebuild',['-version']);fs.writeFileSync(path.join(output,'xcode-version.txt'),version);
 if(!version.startsWith('Xcode 27.2\n'))fail('SETUP REFUSED: compatible installed Xcode27.2 required, no substitution or download');
 if(!process.env.VERIFY2_RUNTIME||!process.env.VERIFY2_DEVICE)fail('SETUP REFUSED: owner-confirmed installed runtime/device required');
 const list=JSON.parse(call('xcrun',['simctl','list','devices','available','--json']));fs.writeFileSync(path.join(output,'available-devices.json'),JSON.stringify(list,null,2));
 const choices=(list.devices[process.env.VERIFY2_RUNTIME]??[]).filter(x=>x.isAvailable&&x.name===process.env.VERIFY2_DEVICE);
 if(choices.length!==1)fail('SETUP REFUSED: exact existing simulator not uniquely available');device=choices[0].udid;
 if(choices[0].state!=='Booted'){call('xcrun',['simctl','boot',device]);ownedBoot=true;}call('xcrun',['simctl','bootstatus',device,'-b']);
 const candidate=call('git',['rev-parse','HEAD']).trim(),tree=call('git',['rev-parse','HEAD^{tree}']).trim();
 if(call('git',['status','--porcelain']).trim())fail('SETUP REFUSED: source dirty');
 const recorder=path.join(root,'tools/p15-verify2-admission/p10-evidence-recorder.py');
 const recorderHash=crypto.createHash('sha256').update(fs.readFileSync(recorder)).digest('hex');
 if(recorderHash!=='7d51db74c674283a772e4f6a71e89a7e8b9fe950713295b5e1fcd00a769ded18')fail('unchanged P10 recorder prerequisite missing');
 const result=path.join(output,'native.xcresult');
 const args=['test','-project',project,'-scheme',scheme,'-destination','id='+device,'-destination-timeout','60','-derivedDataPath',path.join(output,'derived'),'-resultBundlePath',result,'-parallel-testing-enabled','NO','-test-timeouts-enabled','YES','-default-test-execution-time-allowance','60','-maximum-test-execution-time-allowance','120','CODE_SIGNING_ALLOWED=NO'];
 const response=spawnSync('python3',[recorder,'run','--root',path.join(output,'runs'),'--cwd',root,'--source-cwd',root,'--classification','xcuitest-host','--','xcodebuild',...args],{encoding:'utf8'});
 fs.writeFileSync(path.join(output,'recorder-response.txt'),response.stdout??'');fs.writeFileSync(path.join(output,'recorder-stderr.txt'),response.stderr??'');
 if(response.error||response.status!==0)fail('native execution failed; preserve result/output, no retry');
 const run=JSON.parse(response.stdout.trim());
 for(const kind of ['summary','tests'])fs.writeFileSync(path.join(output,kind+'.json'),call('xcrun',['xcresulttool','get','test-results',kind,'--path',result,'--format','json']));
 const admission=assessFiles({runDir:run.runDirectory,summaryPath:path.join(output,'summary.json'),testsPath:path.join(output,'tests.json'),requirementsPath:requirements,expected:{candidate,tree,deviceId:device,platform:'iOS Simulator'}});
 fs.writeFileSync(path.join(output,'admission.json'),JSON.stringify(admission,null,2));console.log(JSON.stringify(admission,null,2));
} catch(e) {
 if(fs.existsSync(output))fs.writeFileSync(path.join(output,'failure.txt'),String(e.stack));console.error(e.message);process.exitCode=1;
} finally {
 if(ownedBoot&&device){try{call('xcrun',['simctl','shutdown',device]);}catch(e){console.error('owned shutdown failed: '+e.message);process.exitCode=1;}}
}
