"""Run gated YOLO first, then an independent all-frame comparison on the same clips."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image

project=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--model',type=Path,default=project/'models/yolov10n.onnx')
args=parser.parse_args()
digest=hashlib.sha256(args.model.read_bytes()).hexdigest()
if digest!='a77dd863933f184a19e84361c64b788228a7c7dacc2c78939239a96ad3efca3b':
    raise ValueError('Model hash differs from the tested YOLOv10n export.')
session=ort.InferenceSession(str(args.model),providers=['CPUExecutionProvider'])
names={0:'person',1:'bicycle',2:'car',3:'motorcycle',5:'bus',7:'truck'}
def detect(path):
    with Image.open(path) as img:
        img=img.convert('RGB')
        scale=640/max(img.size)
        resized=img.resize(tuple(round(n*scale) for n in img.size),Image.Resampling.BILINEAR)
    w,h=resized.size
    left,top=(640-w)//2,(640-h)//2
    canvas=Image.new('RGB',(640,640),(114,114,114))
    canvas.paste(resized,(left,top))
    pixels=np.array(canvas,dtype=np.float32).transpose(2,0,1)[None]/255.0
    predictions=session.run(None,{'images':pixels})[0][0]
    output=[]
    for x1,y1,x2,y2,score,category in predictions:
        label=names.get(int(category))
        if score<0.35 or label is None:continue
        xy=np.clip([(x1-left)/w,(y1-top)/h,(x2-left)/w,(y2-top)/h],0,1)
        if xy[0]<xy[2] and xy[1]<xy[3]:
            output.append(dict(label=label,score=round(float(score),3),box=xy.round(5).tolist()))
    return output

result={'model':'YOLOv10n','minScore':0.35,'sha256':digest,'clips':{}}
for clip in json.loads((project/'src/field-data.json').read_text())['clips']:
    slug=clip['id']
    paths=sorted((project/'dataset/clips'/slug).glob('*.jpg'))
    assert len(paths)==len(clip['frames'])==15
    last=-5
    selected={}
    for i,(frame,path) in enumerate(zip(clip['frames'],paths)):
        if frame['change'] is None or frame['change']>=10 or i-last>=5:
            selected[i]=detect(path)
            last=i
    baseline=[detect(p) for p in paths]
    assert all(selected[i]==baseline[i] for i in selected)
    skippedPositive=[i for i,rows in enumerate(baseline) if i not in selected and rows]
    result['clips'][slug]={'baseline':baseline,'selected':list(selected),'skippedPositive':skippedPositive}
    print(slug,'calls',len(selected),'of',len(paths),'skipped positive samples',skippedPositive)
(project/'src/yolo-results.json').write_text(json.dumps(result,separators=(',',':')))
