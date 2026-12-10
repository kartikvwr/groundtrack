"""Package real samples and generate the sparse, 24-hour simulator input."""
import base64
import json
from datetime import datetime, timedelta
from pathlib import Path
from PIL import Image
import numpy as np

project = Path(__file__).resolve().parent.parent
dataset = project / 'dataset'
credits = [
    dict(id='cars', title='Cars Passing by at Night', author='Maximilian Schönherr',
         license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
         source='https://commons.wikimedia.org/wiki/File:Cars_Passing_by_at_Night.webm',
         sha1='5d72933f921bcd3dda2a16ba73405deaead8a2fe', duration=15.508,
         context='Night road traffic in Cologne. Headlights and camera movement both affect the motion score.'),
    dict(id='people', title='People waiting to cross the street', author='Amada44',
         license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
         source='https://commons.wikimedia.org/wiki/File:People_waiting_to_cross_the_street.webm',
         sha1='635373fdb0ccb21b9bd716666893faee18598669', duration=15.467,
         context='Daylight street crossing. A group waits at the kerb as traffic and pedestrians move through the scene.')
]
(dataset/'sources.json').write_text(json.dumps(credits,indent=2,ensure_ascii=False))
clips=[]
for meta in credits:
    frames=[]
    previous=None
    for t in range(15):
        path=dataset/'clips'/meta['id']/f'{t:02}.jpg'
        with Image.open(path) as im:
            thumb=np.asarray(im.convert('L').resize((64,36),Image.Resampling.BICUBIC),dtype=float)
        score=round(float(np.abs(thumb-previous).mean()),3) if previous is not None else None
        previous=thumb
        frames.append(dict(second=t,change=score,src='data:image/jpeg;base64,'+base64.b64encode(path.read_bytes()).decode()))
    clips.append(dict(**meta,frames=frames))
start=datetime.fromisoformat('2026-12-09T00:00:00+05:30')
seconds=set(range(0,86401,3600)) | set(range(0,71,10))
truck_positions={}
for entry in [9*3600,14*3600]:
    for off,x in [(-5,-2),(0,1),(5,4),(55,2),(60,-1)]:
        seconds.add(entry+off)
        truck_positions[entry+off]=x
frames=[]
for i,t in enumerate(sorted(seconds)):
    zone='Main gate' if t<=70 or t in truck_positions or t//3600%2==0 else 'Loading bay'
    pose=-1 if zone=='Main gate' else 12
    objects=[]
    if t<=60:
        objects.append(dict(kind='person',track='P04',offset_m=1))
    if t in truck_positions:
        objects.append(dict(kind='truck',track='T17',description='Blue Ford F-150',offset_m=truck_positions[t]-pose))
    frames.append(dict(frame=f'D{i+1:03}',second=t,time=(start+timedelta(seconds=t)).isoformat(),zone=zone,
                       camera_x_m=pose,altitude_m=20,objects=objects))
(dataset/'day.json').write_text(json.dumps(frames,indent=2))
(project/'src/field-data.json').write_text(json.dumps(dict(clips=clips,day=frames),separators=(',',':'),ensure_ascii=False))
print('Day samples:',len(frames),'clip samples:',sum(len(c['frames']) for c in clips))
