import json
from shutil import copyfile
from pathlib import Path
a=Path(__file__).resolve().parent
data={k:json.loads((a/f'{k}.json').read_text()) for k in ['patrols','truth']}
html=(a/'layout.html').read_text()
for key,filename in [('STYLE','style.css'),('ENGINE','engine.js'),('APP','app.js'),('FIELD_VIEWS','field-views.html'),('FIELD_DATA','field-data.json'),('FIELD_RULES','field.js'),('FIELD_UI','field-ui.js'),('YOLO_RESULTS','yolo-results.json'),('INVESTIGATOR_VIEW','investigator-view.html'),('INVESTIGATOR','investigator.js'),('ATLAS','atlas.js'),('INVESTIGATOR_UI','investigator-ui.js'),('INVESTIGATOR_CSS','investigator.css'),('LANGUAGE','language.json'),('POTION_NOTICE','potion-LICENSE.txt'),('UPLOAD_VIEW','upload-view.html'),('UPLOAD_CSS','upload.css'),('UPLOAD_UI','upload-ui.js')]:
    html=html.replace('/*'+key+'*/',(a/filename).read_text())
html=html.replace('/*DATA*/', json.dumps(data,separators=(',',':')))
(a.parent/'dist/index.html').write_text(html)

dist=a.parent/'dist'
(dist/'models').mkdir(exist_ok=True)
copyfile(a.parent/'models/yolov10n.onnx',dist/'models/yolov10n.onnx')
copyfile(a/'upload-worker.js',dist/'upload-worker.js')
