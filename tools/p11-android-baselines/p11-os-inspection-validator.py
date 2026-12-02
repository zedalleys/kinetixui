import os
"""Validate captured real OS hierarchy; does not simulate AT speech or new runtime."""
from pathlib import Path
import json,copy,xml.etree.ElementTree as ET,sys,uuid,hashlib
O=Path(os.environ.get('KINETIX_P11_ACCESSIBILITY_EVIDENCE','/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P11-accessibility'))
def validate(v):
 assert any(n.get('package')==v['target']['package']for n in v['nodes']),'wrong application'
 labels='\n'.join(n.get('text','')+' '+n.get('content-desc','')for n in v['nodes'])
 assert not ("isn't responding"in labels or'isn’t responding'in labels),'system ANR'
 assert v['target']['title']in'\n'.join(n.get('text','')+' '+n.get('content-desc','')for n in v['nodes']),'missing title'
 assert all(v['checks'].values()),'missing supplied label'
 ns=v['nodes']
 if v['kind']=='native':
  assert any(n.get('content-desc')=='P11 synthetic native action'and n.get('class')=='android.widget.Button'and n.get('clickable')=='true'for n in ns),'button name/role/action'
  assert any(n.get('text')=='Synthetic selected state'and n.get('class')=='android.widget.CheckBox'and n.get('checked')=='true'for n in ns),'checked value'
  assert any(n.get('text')=='UNAVAILABLE SYNTHETIC ACTION'and n.get('enabled')=='false'for n in ns),'disabled state'
  assert any(n.get('text')=='SYNTHETIC-11'and n.get('class')=='android.widget.EditText'for n in ns),'editable value'
  f=[[n for n in group if n.get('class')in ['android.widget.Button','android.widget.CheckBox']]for group in v['keyboardFocusedNodes']]
  assert f[0]and f[0][0].get('class')=='android.widget.Button'and f[1]and f[1][0].get('class')=='android.widget.CheckBox','keyboard order'
 if v['kind']=='flutter':
  assert any(n.get('class')=='android.widget.CheckBox'and n.get('content-desc')=='Baseline selected state'and n.get('checked')=='false'for n in ns),'Flutter checked semantics'
 if v['kind']=='compose':assert any(n.get('class')=='android.widget.CheckBox'and n.get('checked')=='true'for n in ns),'Compose checked semantics'
 return True

def main():
 accepted=[]
 for kind in ['native','flutter','compose','kui-file','kui-virtual']:
  paths=[p for p in O.glob('receipts/application-'+kind+'-*/summary.json')if json.loads(p.read_text())['result']=='PASS'];assert paths,kind+' no legitimate OS capture'
  p=paths[-1];v=json.loads(p.read_text());validate(v);accepted.append({'kind':kind,'capture':str(p.relative_to(O)),'captureSHA256':hashlib.sha256(p.read_bytes()).hexdigest(),'APK_SHA256':v['APK_SHA256'],'result':'PASS real OS hierarchy scoped labels/actions/states','ATspeech':'NOT EXECUTED'})
 p=next(O.glob('receipts/application-native-*/summary.json'));original=json.loads(p.read_text());controls=[]
 for name,mutate,reason in [('wrongapp',lambda v:[n.update({'package':'wrong.synthetic.package'})for n in v['nodes']],'wrong application'),('ANR',lambda v:v['nodes'].append({'text':"System UI isn't responding"}),'system ANR'),('name',lambda v:[n.update({'content-desc':''})for n in v['nodes']if n.get('content-desc')=='P11 synthetic native action'],'button name/role/action'),('checked',lambda v:[n.update({'checked':'false'})for n in v['nodes']if n.get('text')=='Synthetic selected state'],'checked value'),('disabled',lambda v:[n.update({'enabled':'true'})for n in v['nodes']if n.get('text')=='UNAVAILABLE SYNTHETIC ACTION'],'disabled state'),('focusorder',lambda v:v['keyboardFocusedNodes'].reverse(),'keyboard order')]:
  v=copy.deepcopy(original);mutate(v)
  try:validate(v)
  except AssertionError as e:assert reason in str(e),(name,e);controls.append({'id':name,'intendedFailure':str(e),'result':'PASS input defect detected'})
  else:raise AssertionError(name+' invalid hierarchy accepted')
 result={'result':'PASS WITH NOTES','source':'real recorded AndroidOS data not sourceinspection/framework-only','actualOSApplicationContexts':accepted,'inputControls':controls,'newLibraryProductionControls':0,'unmeasured':['ATspeech','physicaldevices','all offscreen itemsexposed','RangeInfo/stateDescription notserializedbyuiautomatorXML'],'limits':['Composeunmergedvirtualnodes requireancestorstate/nameassociation; do notflattenchildenabledflags','MinimalComposeCheckboxhasnosuppliedname; fixturelimitationnotKUIdefect','FirstKUIfileprobeinventedBrowseword; retainedexcluded andcorrectedagainstactualprompt']}
 dest=O/'receipts'/('OS-inspection-validation-'+uuid.uuid4().hex[:12]+'.json');dest.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'result':result['result'],'validatedActualOSContexts':len(accepted),'inputControls':len(controls),'receipt':str(dest)}))
if __name__=='__main__':main()
