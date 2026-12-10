import base64, json, pathlib
from PIL import Image
from collections import Counter
root=pathlib.Path(__file__).resolve().parent
data=root.parent/'patrol-preflight'
# Observed crossing times, held out from the inference function and used for scoring only.
truth={'p01':[], 'p02':[7], 'p03':[], 'p04':[9], 'p05':[2,10], 'p06':[7], 'p07':[7]}
patrols=[]
tests=[]
for case in json.loads((data/'answer-key.json').read_text()):
    run=case['run']
    frames=json.loads((data/'inputs'/run/'telemetry.json').read_text())
    tests_run=[]
    for frame in frames:
        path=data/'inputs'/run/frame['frame']
        frame['src']='data:image/png;base64,'+base64.b64encode(path.read_bytes()).decode()
        img=Image.open(path).convert('RGBA')
        tests_run.append({**{k:v for k,v in frame.items() if k!='src'},'raw':base64.b64encode(img.tobytes()).decode()})
    patrols.append({'id':run,'name':case['description'],'frames':frames})
    tests.append({'id':run,'frames':tests_run})
(root/'patrols.json').write_text(json.dumps(patrols,separators=(',',':')))
(root/'truth.json').write_text(json.dumps(truth))
(root/'pixel-tests.json').write_text(json.dumps(tests,separators=(',',':')))
