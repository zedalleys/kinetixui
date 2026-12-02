"""Read existing pacquet cache as data; derive standard pnpm JSONL without filtering."""
import json,hashlib,base64,re
from pathlib import Path
class InvalidMetadata(ValueError): pass
def validate_standard(headers,meta):
 if not isinstance(headers,dict)or not isinstance(meta,dict)or not isinstance(meta.get('versions'),dict):raise InvalidMetadata('invalid standard metadata schema')
 for version,obj in meta['versions'].items():
  if not isinstance(obj,dict)or obj.get('version')!=version or obj.get('name',meta.get('name'))!=meta.get('name'):raise InvalidMetadata('package or version identity mismatch')
 return headers,meta

def decode(data):
 if data.startswith(b'{'):
  try:head,body=data.split(b'\n',1);return validate_standard(json.loads(head),json.loads(body))
  except InvalidMetadata:raise
  except Exception as exc:raise InvalidMetadata('invalid standard pnpm JSONL')from exc
 try:head,body=data.split(b'\n',1);magic,a,b=head.decode('ascii').split();a,b=int(a),int(b)
 except Exception as exc:raise InvalidMetadata('invalid pacquet header')from exc
 if magic!='pacquet-meta-v1'or a<2 or b<2 or a+b>len(body):raise InvalidMetadata('invalid metadata length or format')
 try:headers=json.loads(body[:a]);index=json.loads(body[a:a+b])
 except Exception as exc:raise InvalidMetadata('invalid header/index JSON')from exc
 if not isinstance(headers,dict)or not isinstance(index,dict)or not isinstance(index.get('versions'),list):raise InvalidMetadata('invalid index schema')
 versions={};intervals=[];start=a+b
 for row in index['versions']:
  if not isinstance(row,list)or len(row)!=3:raise InvalidMetadata('invalid version index row')
  version,off,size=row
  if not isinstance(version,str)or type(off)is not int or type(size)is not int or off<0 or size<2 or start+off+size>len(body):raise InvalidMetadata('version bounds invalid')
  if version in versions:raise InvalidMetadata('duplicate version identity')
  try:obj=json.loads(body[start+off:start+off+size])
  except Exception as exc:raise InvalidMetadata('invalid version JSON')from exc
  if obj.get('version')!=version or obj.get('name')!=index.get('name'):raise InvalidMetadata('package or version identity mismatch')
  sri=obj.get('dist',{}).get('integrity')
  if sri:
   for part in sri.split():
    try:algo,digest=part.split('-',1);raw=base64.b64decode(digest,validate=True)
    except Exception as exc:raise InvalidMetadata('invalid cached integrity')from exc
    if algo not in ['sha512','sha384','sha256','sha1']or len(raw)!={'sha512':64,'sha384':48,'sha256':32,'sha1':20}[algo]:raise InvalidMetadata('invalid cached integrity size/algorithm')
  versions[version]=obj;intervals.append((off,off+size))
 cursor=0
 for lo,hi in sorted(intervals):
  if lo!=cursor:raise InvalidMetadata('overlapping/gapped version payload')
  cursor=hi
 if start+cursor!=len(body):raise InvalidMetadata('unindexed trailing bytes')
 meta={k:v for k,v in index.items()if k not in ['versions','distTags']};meta['dist-tags']=index.get('distTags',{});meta['versions']=versions
 if 'modified'not in meta and 'modified'in headers:meta['modified']=headers['modified']
 return headers,meta
def convert(source,dest):
 raw=Path(source).read_bytes();headers,meta=decode(raw);out=(json.dumps(headers,ensure_ascii=False,separators=(',',':'))+'\n'+json.dumps(meta,ensure_ascii=False,separators=(',',':'))).encode()
 Path(dest).parent.mkdir(parents=True,exist_ok=True)
 with Path(dest).open('xb')as f:f.write(out)
 return {'source':str(source),'sourceSHA256':hashlib.sha256(raw).hexdigest(),'derived':str(dest),'derivedSHA256':hashlib.sha256(out).hexdigest(),'name':meta['name'],'versionsPreserved':len(meta['versions']),'sourceVersionsFiltered':False}
if __name__=='__main__':
 import sys
 O=Path(sys.argv[1]);tag=sys.argv[3]if len(sys.argv)>3 else'initial';
 if not re.fullmatch('[a-z0-9-]+',tag):raise InvalidMetadata('invalid output tag')
 plan=json.loads(Path(sys.argv[2]).read_text());root=Path('/Users/ziadfteha/Library/Caches/pnpm');dest=O/('experiments/offline-cache/metadata-'+tag);results=[];missing=[]
 for name in sorted(r['name']for r in plan['requirements']):
  if not re.fullmatch(r'(?:@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*',name):raise InvalidMetadata('invalid dependency name/path')
  for folder in ['v11/metadata','v11/metadata-full']:
   src=root/folder/'registry.npmjs.org'/(name+'.jsonl');out=dest/folder/'registry.npmjs.org'/(name+'.jsonl')
   if src.exists():results.append(convert(src,out))
   else:missing.append({'name':name,'cacheVariant':folder,'sourceExpected':str(src)})
 (O/('receipts/metadata-conversion-'+tag+'.json')).write_text(json.dumps({'converted':results,'missingVariants':missing,'originalCacheModified':False,'policy':'All existing versions preserved; no cached-version filtering, no new manifests/integrities'},indent=2)+'\n');print(json.dumps({'converted':len(results),'missingVariants':len(missing)}))
