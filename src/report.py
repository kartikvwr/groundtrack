from pathlib import Path
import json
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from xml.sax.saxutils import escape

HERE=Path(__file__).resolve().parent
OUT=HERE.parent/'dist/Groundtrack-report.pdf'
DEMO='https://kartikvwr.github.io/groundtrack/'
PAGE_COUNT=7
for n,f in [('Body','Arial.ttf'),('Bold','Arial Bold.ttf')]:
    pdfmetrics.registerFont(TTFont(n,'/System/Library/Fonts/Supplemental/'+f))
W,H=A4; M=42; WIDTH=W-2*M
c=canvas.Canvas(str(OUT),pagesize=A4)
c.setTitle('Groundtrack | Moving-camera drone analyst');c.setAuthor('Kartik · AI assistance disclosed in report')
ink='#152e2a'; muted='#47645a'; green='#16644e'; soft='#eaf1ea'; line='#cbd9ce'
def fill(col):c.setFillColor(HexColor(col))
def rect(x,y,w,h,col):fill(col);c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def txt(x,y,s,font='Body',size=11,col=ink):fill(col);c.setFont(font,size);c.drawString(x,H-y-size,s)
def hr(y):rect(M,y,WIDTH,0.7,line)
def para(s,x,y,w=WIDTH,sz=11.1,lead=16,col=ink):
    style=ParagraphStyle('body',fontName='Body',fontSize=sz,leading=lead,textColor=HexColor(col),alignment=TA_LEFT)
    ob=Paragraph(escape(s),style);_,h=ob.wrap(w,800);ob.drawOn(c,x,H-y-h);return y+h
def label(x,y,s):txt(x,y,s,'Bold',9,green)
def heading(y,s):txt(M,y,s,'Bold',17)
def page(n,tag,title,deck):
    rect(0,0,W,8,green);txt(M,25,'GROUNDTRACK', 'Bold',11);txt(M+100,26,'/   ENGINEERING REPORT',size=9,col=muted)
    hr(54);label(M,72,tag);txt(M,92,title,'Bold',26);para(deck,M,137,WIDTH,12,17,muted)
    hr(H-48);txt(M,H-37,'Kartik  /  FlytBase Agentic AI Engineer assignment',size=9,col=muted)
    txt(W-M-36,H-37,f'{n}  /  {PAGE_COUNT}',size=9,col=muted)
def block(y,head,body):
    txt(M,y,head,'Bold',13);return para(body,M,y+21,WIDTH,11,15.5)
def cell_img(path,x,y,w,h): c.drawImage(str(path),x,H-y-h,width=w,height=h,mask='auto',preserveAspectRatio=True,anchor='c')
data=HERE.parent/'patrol-preflight/inputs'
page(1,'PRODUCT AND FEATURE SPEC','Did the truck cross the gate?',
     'Groundtrack combines drone frames with camera position to distinguish a vehicle entering a campus yard from a drone flying past a parked vehicle.')
y=198
for x,run,title,cap in [(M,'p01','Parked vehicle','Drone moves past a truck parked 3 m outside.'),(M+264,'p02','Moving vehicle','Drone stays still as the truck enters the yard.')]:
    w=247;rect(x,y,w,24,'#183633');txt(x+9,y+5,title,'Bold',11,'#ffffff')
    cell_img(data/run/'008.png',x,y+24,w,129)
    para(cap,x,y+162,w,10,14,muted)
para('Frame F009 from two original patrols. Both truck centres project 16 pixels to the right of image centre. Their ground positions are −3 m and +2 m, respectively.',M,398,WIDTH,10.3,15,muted)
heading(458,'What the property owner gets')
y=494
for tit,body in [
 ('A reliable vehicle entry count','Record each outside-to-inside crossing once. Preserve the previous side while a truck pauses on the boundary. Log exits separately.'),
 ('An alert the operator can verify','Flag entries between 20:00 and 06:00 IST and moving vehicles sharing the marked walkway with a person. Attach the prior observation, triggering frame and recommended check.'),
 ('Searchable evidence after the patrol','Index every original image by patrol, time and visible object. Allow the operator to open the image, inspect the pose decision, and replay from that moment.')]:
    y=block(y,tit,body)+19
txt(M,755,'Live demo', 'Bold',10,green)
txt(M+64,755,DEMO,size=10,col=green)
c.linkURL(DEMO,(M,H-771,M+290,H-751),relative=0)
c.showPage()
page(2,'SYSTEM DESIGN','From pixels to a yard event',
     'Each of the seven patrols contains 13 frames, captured once per second from 22:00:00 through 22:00:12 IST. The patrol identifier keeps recordings with the same timestamps separate.')
# Visual flow
labels=[('Frame','image + time'),('Detection','marker centres'),('Pose join','capture time'),('Yard rules','event + evidence')]
for j,(title,desc) in enumerate(labels):
    x=M+j*130;rect(x,201,120,50,soft);txt(x+8,209,title,'Bold',12);txt(x+8,229,desc,size=9,col=muted)
    if j<3:txt(x+121,215,'›','Bold',14,green)
y=275
for title,b in [
 ('1. Observe the scene','The browser decodes the original PNGs and finds the bounding-box centres of blue truck markers and orange pedestrian markers. The time and object index is built from these observations. Expected event labels are available only to the experiment scorer.'),
 ('2. Recover ground position','In this fixed-heading, downward-looking simulation, ground x = camera x + horizontal pixel offset / pixels per metre. The same projection gives ground y. The gate lies at x = 0 m with an opening spanning y = −2 to +2 m.'),
 ('3. Match the clocks','The replay simulates packet arrival independently of capture time. The analyst waits up to three seconds for the pose with the same capture timestamp. A late match preserves the event time and delays the alert. A missed deadline leaves the frame indexed and its ground position unverified.'),
 ('4. Accumulate events','Interpolate adjacent positions at the fence (x = 0). Count a crossing only within the opening, including its edges, after the truck clears a 0.125 m boundary band. Missing observations break continuity. For the walkway, require both a person and a moving truck inside the marked area; issue one alert per continuous overlap.')]:
    y=block(y,title,b)+16
rect(M,672,WIDTH,80,'#183633');txt(M+12,683,'Evidence from the walkway patrol','Bold',12,'#ffffff')
para('Gate entry at 22:00:07 IST (F008). Walkway alert at 22:00:10 (F011). With a two-second packet delay the alerts arrive at 22:00:09 and 22:00:12. The dashboard links each to its supporting frames.',M+12,704,WIDTH-24,10.2,14,'#e8f7eb')
c.showPage()
page(3,'EXPERIMENT AND RESULTS','What a late packet costs',
     'Three policies saw identical pixels. Only the camera-position policy and packet arrival time changed. Ground truth comprised six entries across seven patrols and one walkway hazard.')
rs=json.loads((HERE/'results.json').read_text())
table=[('Delay','Policy','Patrols C / I / U¹','Exact times²','Frames used')]
for r in rs:
    if r['policy']=='screen' and r['delay']!=0:continue
    table.append((str(r['delay'])+' s',{'screen':'Screen centre','latest':'Latest pose','aligned':'Time-matched'}[r['policy']],f"{r['patrolsCorrect']} / {r['patrolsIncorrect']} / {r['patrolsUnverified']}",str(r['matched'])+' / 6',str(r['confirmed'])+' / 91'))
cx=[M+8,M+65,M+205,M+326,M+425];y=199
for i,row in enumerate(table):
    rect(M,y,WIDTH,22,'#183633' if i==0 else soft if i%2==0 else '#ffffff')
    for a,b in zip(cx,row):txt(a,y+5,b,'Bold' if i==0 else 'Body',9.5,'#ffffff' if i==0 else ink)
    y+=22
para('¹ Correct / incorrect / unverified counts. A patrol requires one verified capture at every scheduled second from 22:00:00 to 22:00:12.  ² Exact matches use the labeled patrol and capture second. Screen-centre coverage counts images only.',M,y+7,WIDTH,9.4,13,muted)
y=474
for title,body in [
 ('A correct grand total can hide two errors','The screen-only rule produced six entries. It invented an entry for a parked vehicle during a camera pan and missed a moving vehicle while the camera followed it. Only five of seven patrol totals were correct.'),
 ('Two-second delay exposes incomplete patrols','Latest pose used 77 of 91 frames and matched four of six entry times. All seven patrol counts remained unverified. Capture-time matching covered all 91 frames, scored seven correct patrols and recovered all six times.'),
 ('At four seconds, coverage collapses','The three-second deadline expires for all 91 frames. The agent issues no verified crossing or walkway alert. The images remain searchable. The console displays a separate monitoring-health warning when the first verification deadline expires. Security-event counts stay separate.')]:
    y=block(y,title,body)+13
c.showPage()
page(4,'PROCESS, LIMITS AND NEXT STEPS','What the evidence supports',
     'These controlled tests isolate camera motion and packet timing. The results measure event logic under known simulation conditions.')
y=203
for title,body in [
 ('How the prototype was directed','I asked to keep Groundtrack, test delayed telemetry on my Mac, and add an Investigator that could show the frames behind each answer. I specifically requested a test where the two blue trucks might be different. After reviewing the audit, I asked for the gate, negative-query and partial-patrol fixes to be tested and deployed.'),
 ('How AI was used','OpenAI Codex proposed the simulation, wrote the generator, event rules, dashboard and regression tests, and drafted this report from measured outputs. I requested browser-side upload analysis and timestamped evidence for questions about my own clip.'),
 ('What was checked','A diagonal crossing at y = 2.5 m falls outside the gate and produces zero entries. Removing five leading or trailing frames, or retaining only one verified frame, leaves the patrol total unverified. A missing second breaks walkway movement evidence. The labeled timing benchmark covers seven synthetic patrols.'),
 ('Limits and scaling','The simulated detector recognizes an exact marker palette. The benchmark assumes one identifiable truck, a flat yard, known pixel scale, steady altitude and heading, and synchronized capture clocks. Delay is constant within a replay. Next tests would vary jitter and packet loss, then use annotated real clips to evaluate detection, calibration and multi-object tracking separately.'),
 ('Scalability','For 24/7 RTSP and multi-drone fleets, ingest per drone, partition by patrol and index by capture time and object. Use hot storage for recent frames and tier older media into object storage. Expire unmatched frames after a bounded wait. A production service would forward coverage warnings to operators and deduplicate retried alerts using stable event IDs. The browser benchmark covers seven small recordings.')]:
    y=block(y,title,body)+14
if y>780: print('Review last page depth',y)
c.showPage()
page(5,'DATASET AND ADDITIONAL TESTS','Real scenes and a full day',
     'The real recordings test frame selection. A separate day-long simulation tests memory across visits. The seven short patrols on pages 1–3 retain their original labels and timing tests.')
sources=json.loads((HERE.parent/'dataset/sources.json').read_text())
for j,meta in enumerate(sources):
    x=M+264*j;w=246
    cell_img(HERE.parent/'dataset/clips'/meta['id']/'08.jpg',x,190,w,132)
    txt(x,327,meta['title'],'Bold',10)
    txt(x,343,meta['author']+'  /  '+meta['license'],size=9,col=muted)
    c.linkURL(meta['source'],(x,H-341,x+w,H-324),relative=0)
    c.linkURL(meta['licenseUrl'],(x,H-358,x+w,H-342),relative=0)
y=379
for title,body in [
 ('Two real clips, 30 observations','We sampled the first 15 seconds at 1 FPS as 384 × 216 JPEGs. These street recordings supply no aircraft telemetry. The replay shows saved YOLOv10n predictions. Source licenses appear above.'),
 ('How much review work was skipped?','At a mean absolute brightness-change threshold of 10/255, with a five-second refresh, 8/15 traffic and 12/15 pedestrian samples qualified for review. The filter skipped 10/30 samples (33.3%). An independent YOLOv10n run on every sample (score ≥ 0.35) found target boxes in six skipped samples. '),
 ('Frame-level person check','Codex visually labeled every even second in both clips before comparing boxes. Of 16 frames, 3 night views were unclear. Against the 13 scored labels, every-frame YOLO gave 8 true positives, 5 true negatives and zero errors. This small, AI-reviewed check measures person presence; box accuracy, aerial generalization and fleet throughput remain unmeasured.'),
 ('Forty synthetic frames over exactly 24 hours','Sparse text observations include the zone, camera pose and explicit simulated track identity. The same blue Ford F-150 enters at 09:00, exits at 09:01, returns at 14:00 and exits at 14:01 IST. These identity and model details come from the simulator.'),
 ('Evidence continuity','Seven gate observations at ten-second intervals trigger a dwell alert at 00:01. Removing the 00:00:30 observation breaks the chain and suppresses the alert.')]:
    y=block(y,title,body)+8
if y>H-52:raise ValueError("Dataset page reaches the footer")
c.showPage()
page(6,'INVESTIGATOR / IDENTITY TEST','Can two visits be linked?',
     'The operator asks a question in their own words and selects a record. A small pretrained language encoder routes the request to searches for identity, gate crossings, alerts, objects, location and time.')
y=206
for title,body in [
 ('One question, three evidence conditions','Ask whether the same blue truck entered twice. Hold the simulated observations at 09:00 and 14:00 fixed. Vary only the scope and value of the track identifier.'),
 ('Persistent ID at both visits','Both crossings carry T17. The answer confirms a repeat visit within the simulator. The two entry frames and their preceding approach frames are linked.'),
 ('Identifiers only valid within a visit','The records contain visit-A and visit-B. These identifiers support crossings within each visit. They cannot link a vehicle across the five-hour gap. The answer confirms two entries and leaves identity unresolved.'),
 ('Different persistent IDs','The first visit carries T17 and the second T42. The simulator supplies evidence of two distinct trucks, even though both have the same colour and model description.'),
 ('Implementation and evaluation','MinishLab potion-base-2M (MIT) runs locally with quantized token embeddings. The model selects a query intent. Code applies time filters and constructs answers from records, preserving frame references. Controlled identity variants, paraphrases, time windows, unsupported attributes and YOLO observations are exercised in automated tests.'),
 ('Scope','Day evidence cards reconstruct synthetic text observations. Benchmark and real-clip cards display the original sampled images. Controlled-patrol answers use a labeled on-time archive. The console delay applies to replay. The Investigator supports a bounded set of questions. These identity tests do not establish real-video vehicle re-identification performance.')]:
    y=block(y,title,body)+12
c.showPage()

page(7,'UPLOAD AND EVIDENCE','Ask about your own video',
     'An operator can review a short recording and jump directly from an answer to the frame that supports it.')
for j,(title,desc) in enumerate([
    ('Local clip','MP4 or WebM'),('Sample','1 frame per second'),
    ('YOLOv10n','Class, box and score'),('Investigator','Answer + cited frames')
]):
    x=M+j*130
    rect(x,195,120,46,soft)
    txt(x+8,202,title,'Bold',11)
    txt(x+8,220,desc,size=9,col=muted)
    if j<3:txt(x+121,207,'›','Bold',14,green)

rect(M,254,WIDTH,63,'#183633')
txt(M+12,264,'“Was a person visible at 00:00:07?”','Bold',13,'#ffffff')
para('The live app reported a person detection in one frame at 00:00:07 and cited Upload · F008.',M+12,285,WIDTH-24,10.5,14,'#e8f7eb')

cell_img(HERE/'report-evidence-upload.png',M,326,WIDTH,204)
cap='Evidence from the live Investigator at 00:00:07. Boxes show YOLO detections. Source clip by Amada44, CC BY-SA 3.0.'
para(cap,M,539,WIDTH,9.5,12.5,muted)
pedestrian=next(meta for meta in sources if meta['id']=='people')
c.linkURL(pedestrian['licenseUrl'],(M,H-565,M+WIDTH,H-537),relative=0)

y=575
for title,body in [
    ('How the answer is grounded','Choose Upload video, analyze the clip, then select Ask the Investigator. The browser runs YOLOv10n through ONNX Runtime Web. The Investigator filters detections by object class and clip-relative time, then links the matched frames. Whole-second ranges are inclusive. Fractional timestamps prompt clarification. The last N seconds are relative to the source duration.'),
    ('What the tests established','The pedestrian video yielded 16 samples. The question at 00:00:07 cited one frame. In a four-frame fixture with person detections at seconds 1 and 3, a negative query cited seconds 0 and 2. Five additional questions on an independent MDN flower clip checked range boundaries and evidence. One local Chrome run analyzed its six samples in 1.86 s including model startup.'),
]:
    y=block(y,title,body)+12
if y>H-48:raise ValueError('Upload evidence content reaches the footer')
c.showPage()
c.save()
