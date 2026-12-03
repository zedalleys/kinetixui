#!/usr/bin/env python3
"""Local append-only run directories; no shared CI changes. Standard library only."""
import argparse,datetime,hashlib,json,os,pathlib,platform,subprocess,sys,uuid,re

def digest(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1048576),b''):h.update(b)
 return h.hexdigest()
def create(args):
 root=pathlib.Path(args.root).resolve();root.mkdir(parents=True,exist_ok=True)
 rid=args.id or datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ')+'-'+uuid.uuid4().hex[:12]
 if pathlib.Path(rid).name!=rid or rid in ['.','..']:raise ValueError('invalid run ID')
 d=root/rid;d.mkdir(exist_ok=False)
 cwd=pathlib.Path(args.cwd).resolve();source_cwd=pathlib.Path(args.source_cwd or args.cwd).resolve()
 def git(q):return subprocess.check_output(['git','-C',str(source_cwd),*q],text=True).strip()
 identity_error=None
 try:identity={'candidate':git(['rev-parse','HEAD']),'tree':git(['rev-parse','HEAD^{tree}']),'dirtyStatus':git(['status','--porcelain'])}
 except (subprocess.CalledProcessError,FileNotFoundError)as e:identity={'candidate':None,'tree':None,'dirtyStatus':None};identity_error=repr(e)
 meta={'schema':'p10-local-run/v1','runId':rid,'timestampUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'classification':args.classification,**identity,'sourceCwd':str(source_cwd),'identityError':identity_error,'command':args.command,'cwd':str(cwd),'environment':{'platform':platform.platform(),'python':sys.version,'PATH':os.environ.get('PATH','')},'testCounts':None,'state':'RUNNING'}
 (d/'start.json').write_text(json.dumps(meta,indent=2)+'\n')
 with (d/'stdout.log').open('xb') as out,(d/'stderr.log').open('xb') as err:
  try:
   if identity_error:err.write(('SETUP REFUSED: '+identity_error+'\n').encode());code=126
   else:result=subprocess.run(args.command,cwd=cwd,stdout=out,stderr=err);code=result.returncode
  except Exception as e:err.write((repr(e)+'\n').encode());code=125
 with (d/'exit.json').open('x') as f:json.dump({'exitCode':code,'candidate':meta['candidate'],'tree':meta['tree']},f)
 finish={**meta,'state':'FINISHED','finishedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':code,'outcome':'PASS' if code==0 else 'FAIL','historicalExecution':False,'artifacts':{}}
 for name in ['start.json','stdout.log','stderr.log','exit.json']:finish['artifacts'][name]=digest(d/name)
 counts=[]
 for stream in ['stdout.log','stderr.log']:
  txt=(d/stream).read_text(errors='replace')
  for line in txt.splitlines():
   if re.search(r'(?:Test Files|Tests|passed|failed|skipped|All tests passed)',line,re.I):counts.append(line[-500:])
 finish['testCounts']={'basis':'uninterpreted output count/status lines; suite-specific validated counts in accompanying track receipts','lines':counts[-50:]}
 with (d/'receipt.json').open('x')as f:json.dump(finish,f,indent=2);f.write('\n')
 print(json.dumps({'runDirectory':str(d),'exitCode':code,'outcome':finish['outcome']}));return code

def verify(path):
 d=pathlib.Path(path);v=json.loads((d/'receipt.json').read_text());assert v['state']=='FINISHED','incomplete run'
 assert set(v['artifacts'])=={'start.json','stdout.log','stderr.log','exit.json'},'required artifacts missing'
 actual=json.loads((d/'exit.json').read_text());assert actual['exitCode']==v['exitCode'],'exit promotion'
 initial=json.loads((d/'start.json').read_text());assert all(v[k]==initial[k]for k in ['runId','candidate','tree','command','timestampUTC','classification']),'execution identity changed'
 assert v['historicalExecution'] is False,'historical cannot be new execution'
 assert v['outcome']==('PASS' if v['exitCode']==0 else 'FAIL'),'outcome promotion'
 assert v['classification'] not in ['skipped','historical'] or v['outcome']!='PASS','unsupported passing classification'
 for n,h in v['artifacts'].items():
  p=d/n;assert p.resolve().is_relative_to(d.resolve()),'unsafe path';assert p.is_file(),'missing artifact: '+n;assert digest(p)==h,'checksum mismatch: '+n
 print('PASS verified '+str(d))

if __name__=='__main__':
 p=argparse.ArgumentParser();sp=p.add_subparsers(dest='action',required=True);a=sp.add_parser('run');a.add_argument('--root',required=True);a.add_argument('--id');a.add_argument('--cwd',required=True);a.add_argument('--source-cwd');a.add_argument('--classification',default='engineering');a.add_argument('command',nargs=argparse.REMAINDER);b=sp.add_parser('verify');b.add_argument('path');args=p.parse_args()
 try:
  if args.action=='run':
   if args.command[:1]==['--']:args.command=args.command[1:]
   assert args.command,'missing command';sys.exit(create(args))
  verify(args.path)
 except (AssertionError,ValueError,FileExistsError,FileNotFoundError)as e:print(type(e).__name__+': '+str(e),file=sys.stderr);sys.exit(64)
