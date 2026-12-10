from pathlib import Path
import json
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from xml.sax.saxutils import escape

HERE=Path(__file__).resolve().parent
OUT=HERE.parent/'dist/Groundtrack-report.pdf'
DEMO='https://kartikvwr.github.io/groundtrack/'
PAGE_COUNT=9
for n,f in [('Body','Arial.ttf'),('Bold','Arial Bold.ttf')]:
    pdfmetrics.registerFont(TTFont(n,'/System/Library/Fonts/Supplemental/'+f))
W,H=A4; M=42; WIDTH=W-2*M
c=canvas.Canvas(str(OUT),pagesize=A4)
c.setTitle('Groundtrack | Moving-camera drone analyst');c.setAuthor('Kartik')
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
    c.bookmarkPage(f'page-{n}')
    c.addOutlineEntry(title,f'page-{n}',0,False)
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
para('At 8 pixels per metre, a +16 px offset puts the truck 2 m right of the camera. The two camera positions are −5 m and 0 m. Only the second observation places the truck inside the yard.',M,435,WIDTH,10.3,14,ink)
heading(486,'What the property owner gets')
y=518
for tit,body in [
 ('A vehicle entry count for the fixed yard','Record each outside-to-inside crossing once. Use two observed sides of the mapped gate. A pause on the line or a small position fluctuation should produce just one entry. Log exits separately.'),
 ('An alert the operator can verify','Flag entries between 20:00 and 06:00 IST and moving vehicles sharing the marked walkway with a person. Attach the prior observation, triggering frame and recommended check.'),
 ('Searchable evidence after the patrol','Index every original image by patrol, time and visible object. Allow the operator to open the image, inspect the pose decision, and replay from that moment.')]:
    y=block(y,tit,body)+19
txt(M,755,'Live demo', 'Bold',10,green)
txt(M+64,755,DEMO,size=10,col=green)
c.linkURL(DEMO,(M,H-771,M+290,H-751),relative=0)
c.showPage()
# All positions use the top left of the page as the origin.
def row_table(y, headings, rows, widths, size=10, leading=14, vertical_pad=5):
    """Lay out wrapped cells with one shared height per row."""
    for index, row in enumerate([headings, *rows]):
        cells = []
        for value, width in zip(row, widths, strict=True):
            style = ParagraphStyle(
                'table-cell', fontName='Bold' if index == 0 else 'Body',
                fontSize=size, leading=leading,
                textColor=HexColor('#ffffff' if index == 0 else ink)
            )
            cell = Paragraph(escape(str(value)), style)
            _, height = cell.wrap(width-14, H)
            cells.append((cell, height))
        row_height = max(height for _, height in cells) + 2*vertical_pad
        rect(M,y,sum(widths),row_height,'#183633' if index == 0 else soft if index%2 else '#ffffff')
        x = M
        for (cell, height), width in zip(cells, widths, strict=True):
            cell.drawOn(c,x+7,H-y-vertical_pad-height)
            x += width
        y += row_height
    return y


def finish(y):
    if y > H-55:
        raise ValueError(f'Page {c.getPageNumber()} content ends at {y:.1f}; footer starts at {H-48:.1f}')
    c.showPage()


def section(y, title, body):
    txt(M,y,title,'Bold',12.2)
    return para(body,M,y+18,WIDTH,10.5,14.3) + 12


def decision_row(y, title, body):
    """A short label and its rationale."""
    para(title,M,y,117,10.4,13,green)
    end = para(body,M+128,y,WIDTH-128,10.5,14)
    hr(end+6)
    return end+14


def arrow_down(x, y1, y2):
    c.setStrokeColor(HexColor(green))
    c.setLineWidth(1.2)
    c.line(x,H-y1,x,H-y2)
    c.line(x,H-y2,x-3,H-y2+4)
    c.line(x,H-y2,x+3,H-y2+4)


page(2,'ARCHITECTURE AND TOOL CHOICES','How a frame becomes evidence',
     'Each source supports a different type of conclusion. The dashboard exposes the source, capture time and frame references so an operator can inspect the evidence behind an answer.')
lanes = [
    ('Benchmark patrol','PNG + timestamped camera pose','Detect marker centres. Match pose by capture time, waiting up to 3 s. Project to the yard.','Gate and walkway rules'),
    ('Day simulation','Timed zone, position and track ID','Retain prior sides and person dwell. Check gaps and whether IDs persist across visits.','Visit history and alerts'),
    ('Real recording','Street sample or uploaded video','Bundled clips replay motion-gated or all-frame YOLO. Uploads run YOLO on each sampled second.','Labels, boxes and scores')
]
gap = 12
lane_width = (WIDTH-2*gap)/3
for j,(title,source,action,outcome) in enumerate(lanes):
    x = M+j*(lane_width+gap)
    centre = x+lane_width/2
    rect(x,186,lane_width,48,'#183633')
    txt(x+8,192,title,'Bold',11.2,'#ffffff')
    para(source,x+8,210,lane_width-16,9.2,11.5,'#e8f7eb')
    arrow_down(centre,235,245)
    rect(x,248,lane_width,92,soft)
    para(action,x+8,257,lane_width-16,10,13)
    para(outcome,x+8,317,lane_width-16,9.3,12,green)
    arrow_down(centre,341,351)
rect(M,354,WIDTH,48,'#deebe4')
txt(M+10,358,'Frame index and evidence records','Bold',11.6)
para('Python preflight writes a SQLite row per benchmark frame. The browser searches packaged records by patrol, time and object. Upload observations and images stay in session memory.',M+10,375,WIDTH-20,9.5,12)
arrow_down(W/2,403,412)
rect(M,415,WIDTH,34,'#183633')
para('Investigator retrieves matching records and citations. The dashboard shows the answer, event log, alerts, recommended checks and frames.',M+10,420,WIDTH-20,10,12.5,'#ffffff')
heading(466,'Why these tools fit the task')
y = 499
for title,body in [
    ('Marker geometry','Known colours isolate camera motion and packet timing. The simulator’s known 8 px/m scale maps pixels to metres in a flat yard with a fixed downward view. A real aerial camera needs calibration.'),
    ('YOLOv10n + ONNX','The operator needs classes, scores and a box to inspect. YOLOv10n returns all three. CLIP-style image matching gives similarity scores and a captioner such as BLIP gives text. ONNX Runtime Web runs YOLO on the reviewer’s device. A cloud captioner could add richer descriptions at the cost of an inference service.'),
    ('Local language encoder','MinishLab potion-base-2M routes paraphrases to supported searches. Code counts events, checks ID scope and attaches frames. Compared with asking a chat model to count from prose, the records can be recounted. Unfamiliar wording can still select the wrong search.'),
    ('Static deployment','GitHub Pages serves the app, model and runtime. No inference API key is needed. A server could share history across operators. Here each upload stays in one browser session.')
]:
    y = decision_row(y,title,body)
txt(M,y+3,'Model references','Bold',9,muted)
x = M+89
for caption, url in [
    ('YOLOv10n', 'https://huggingface.co/onnx-community/yolov10n'),
    ('potion-base-2M', 'https://huggingface.co/minishlab/potion-base-2M'),
    ('CLIP', 'https://github.com/openai/CLIP'),
    ('BLIP', 'https://github.com/salesforce/BLIP')
]:
    txt(x,y+3,caption,size=9.4,col=green)
    width = pdfmetrics.stringWidth(caption,'Body',9.4)
    c.linkURL(url,(x,H-y-16,x+width,H-y-2),relative=0)
    x += width+18
appendix_link = 'Component diagram (pp. 8–9)'
appendix_x = W-M-pdfmetrics.stringWidth(appendix_link,'Bold',9.4)
txt(appendix_x,y+3,appendix_link,'Bold',9.4,green)
c.linkRect('', 'page-8', (appendix_x,H-y-18,W-M,H-y), relative=0, thickness=0)
finish(y+20)

page(3,'EXPERIMENT 1  /  CAMERA MOTION AND TIMING','What a late packet costs',
     'Seven original patrols cover a parked truck, entry, exit, boundary pause, repeated entry, walkway overlap and a following camera. Each has 13 one-second samples, giving 91 frames, six labeled entries and one walkway hazard.')
rs = json.loads((HERE/'results.json').read_text())
names = {'screen':'Screen centre','latest':'Latest pose','aligned':'Capture-time match'}
rows = []
for result in rs:
    if result['policy']=='screen' and result['delay']!=0:
        continue
    counts = ' / '.join(str(result[key]) for key in ('patrolsCorrect','patrolsIncorrect','patrolsUnverified'))
    rows.append((f"{result['delay']} s",names[result['policy']],counts,f"{result['matched']} / 6",f"{result['confirmed']} / 91"))
y = row_table(200,['Delay','Position method','Patrols C / I / U','Exact entry times','Frames used'],rows,
              [47,132,118,113,WIDTH-410],9.7,13,4)
y = para('C / I / U = correct, incorrect, unverified. A correct count requires every scheduled second from 22:00:00 to 22:00:12 IST. An exact entry matches both patrol and capture second. Screen-centre coverage counts images only.',M,y+9,WIDTH,9.4,13,muted)+15
for title,body in [
    ('Control the pixels. Change the timing.','The 13 samples let the scripted vehicle approach, cross or pause, then clear the gate. Each run has one identifiable truck, synchronized capture clocks and constant packet delay. Reusing the same images and held-out labels isolates the position policy. The screen rule reached six entries overall by inventing one during a pan and missing one during camera following.'),
    ('Why compare 0, 1, 2 and 4 seconds?','Zero gives the on-time reference. One and two seconds put the pose one or two samples behind. Three seconds is the configured maximum wait and passes a boundary test. Four forces expiry. This deadline is a design choice that gives an explicit latency budget.'),
    ('The price of using the right pose','At two seconds, latest pose covers 77 frames and recovers four entry times. Capture-time matching covers all 91 and recovers all six, with alerts delivered two seconds later. At four seconds, the console raises a separate monitoring-health warning and retains the images for review.'),
    ('What qualifies as a crossing?','Interpolate adjacent truck positions at x = 0 and require y within ±2 m. A 0.125 m band equals one simulated pixel and suppresses side changes caused by jitter. The audit path from (−1, 5) to (+1, 0) hits y = 2.5 m, outside the opening. It produces zero entries.')
]:
    y = section(y,title,body)
finish(y)

page(4,'EXPERIMENT 2  /  FRAME SELECTION AND MEMORY','What gets lost when frames are skipped?',
     'Two short ground-level recordings test whether image change can reduce detector calls. A separate simulated day tests memory across hours. Only the seven benchmark patrols have the geometry used for the timing experiment.')
sources=json.loads((HERE.parent/'dataset/sources.json').read_text())
for j,meta in enumerate(sources):
    x=M+264*j
    cell_img(HERE.parent/'dataset/clips'/meta['id']/'08.jpg',x,191,246,90)
    txt(x,286,meta['title'],'Bold',10)
    txt(x,300,meta['author']+'  /  '+meta['license'],size=9,col=muted)
    c.linkURL(meta['source'],(x,H-300,x+246,H-284),relative=0)
    c.linkURL(meta['licenseUrl'],(x,H-315,x+246,H-299),relative=0)
y = section(325,'Compare three motion thresholds on the same 30 samples',
    'We used the first 15 seconds of each clip at 1 FPS to keep the comparison small enough to inspect. Stage one compares average brightness change on 64 × 36 thumbnails. It keeps the first frame and refreshes five seconds after the last selected sample, so a quiet scene is revisited. Stage two applies YOLOv10n.')
# Snapshot from retainSamples() compared with yolo-results.json baseline at each threshold.
y = row_table(y,['Change / 255','Traffic kept','Street crossing kept','Skipped / 30','Skipped with boxes'],
              [('5','15 / 15','14 / 15','1 / 30','1'),('10 (default)','8 / 15','12 / 15','10 / 30','6'),('15','4 / 15','5 / 15','21 / 30','16')],
              [84,85,128,87,WIDTH-384],9.3,12,4)+10
y = section(y,'What the negative result changed',
    'At the middle setting, the gate saved 10 of 30 detector calls (33.3%). Six skipped samples still had target boxes in the every-frame comparison. At threshold 15 that loss rose to 16 samples. The upload path therefore checks every sampled second. A fixed 0.35 model-score cutoff keeps the comparison consistent. Site-specific tuning would require more labeled scenes.')
y = section(y,'How accurately did YOLO flag person presence?',
    'Codex reviewed every even second before comparing predictions: 16 frames in total. Three dark frames had uncertain labels. On the other 13 frames YOLO matched 8 positive and 5 negative labels, with 0 false positives and 0 false negatives. These are AI-reviewed frame-level labels from two short recordings. Aerial performance and box accuracy need independent testing.')
y = section(y,'Why 40 observations can exercise a whole day',
    'Sparse records span 24 hours, with closer sampling around visits. Seven gate observations 10 s apart cover 60 s of dwell, producing one alert at 00:01 IST. Removing the 00:00:30 observation breaks the chain. An hourly gap cannot support a claim of continuous presence.')
finish(y)

page(5,'INVESTIGATOR  /  OUTPUT AND RECOMMENDED ACTION','Did the same blue truck return?',
     'The simulator describes a blue Ford F-150 entering at 09:00 and 14:00 IST. Both crossings stay fixed. We change only the identity evidence and ask the same question in the Investigator.')
y = row_table(190,['Identity evidence','What the Investigator can conclude'],[
    ('T17 on both visits','One simulated truck made two visits. The persistent ID links the morning and afternoon observations.'),
    ('visit-A, then visit-B','Two entries. Identity unresolved. Each ID is valid for one visit only.'),
    ('T17, then T42','Two simulated trucks entered. Their colour and model descriptions are identical.')
], [151,WIDTH-151],10.5,14,7)+12
y = para('The answer links the approach and crossing frames for each visit (D017/D018 and D026/D027). Day cards reconstruct text observations. Controlled patrols use the completed on-time archive. Real footage supplies class sightings and has no validated cross-visit identity.',M,y,WIDTH,10.4,14,muted)+21
heading(y,'What the operator actually sees')
y+=34
for title,body in [
    ('Indexed frame  /  P06 · F011','22:00:10 IST · Blue truck and person. The truck is at (4, 0) m and the person at (5, 1) m. The walkway spans x = 4–8 m and y = ±2 m. The rule requires truck movement over 0.25 m between consecutive samples, a two-pixel cutoff at the simulated scale. Filtering the 91-frame benchmark index to Person returns the 13 frames from this patrol.'),
    ('Safety alert  /  Occupied pedestrian walkway','Prior frame F010 and trigger F011 show a moving truck sharing the walkway with a person. The app recommends “Check the marked walkway before vehicle movement continues.” With 2 s telemetry delay, the alert is captured at 22:00:10 and issued at 22:00:12.'),
    ('Security alert  /  After-hours gate entry','P06 crosses the gate at 22:00:07 IST. The overnight rule covers 20:00 up to 06:00. The app recommends “Review the after-hours arrival at the yard gate.” Entries and exits remain separately searchable in the patrol record.')
]:
    y = section(y,title,body)
rect(M,y,WIDTH,59,'#183633')
txt(M+11,y+7,'One-sentence video summary  /  Night traffic, threshold 10','Bold',10.4,'#ffffff')
para('“YOLO recorded car in 5 of 8 checked samples, from second 6 through second 10.” This is the app’s summary of the selected real frames.',M+11,y+26,WIDTH-22,10.3,13,'#eef7f0')
finish(y+59)

page(6,'BROWSER UPLOAD  /  VALIDATION','Can a reviewer check an unfamiliar clip?',
     'Choose an MP4 or WebM, select Analyze clip, then Ask the Investigator. The browser samples 1 frame per second for up to 60 seconds. The cap bounds inference work and session memory. Brief activity between samples can be missed.')
rect(M,190,WIDTH,43,'#183633')
para('“Was a person visible at 00:00:07?”   The pedestrian upload returned one cited sample, Upload · F008. The first sample is numbered F001 at zero seconds.',M+11,197,WIDTH-22,10.8,14,'#ffffff')
cell_img(HERE/'report-evidence-upload.png',M,240,WIDTH,157)
para('Cited frame at 00:00:07. YOLO boxes on footage by Amada44, CC BY-SA 3.0.',M,402,WIDTH,9.3,12,muted)
pedestrian=next(meta for meta in sources if meta['id']=='people')
c.linkURL(pedestrian['licenseUrl'],(M,H-417,M+WIDTH,H-399),relative=0)
y = section(430,'How a question reaches these boxes',
    'A worker runs ONNX inference on each sampled image. The Investigator filters records by class and clip-relative time. “From 2s to 5s” includes both endpoints. A fractional timestamp prompts clarification. “No person” selects samples without a recorded person box. These answers describe what the detector recorded.')
y = row_table(y,['Test group','Input and observed outcome'],[
    ('Dynamic inputs','Drop five leading or trailing frames, or keep only one. The patrol total becomes Unverified. A time gap also breaks the movement evidence required for a walkway alert.'),
    ('Safety and health','A moving truck and pedestrian in the walkway produce one alert per continuous overlap. When pose misses the 3 s deadline the console announces degraded monitoring separately.'),
    ('Unseen upload','MDN flower clip, six samples. Five questions checked ranges, negation, fractional times and citations. Two single Chrome runs on one Mac took 1.86 s locally and 2.37 s on the public site, including model startup.')
], [109,WIDTH-109],10.2,13.6,5)+10
y = section(y,'Verification tally',
    'All eight suites passed. Four cover preflight, timing, real/day fixtures and 75 Investigator questions. Four browser suites cover the dashboard, field views, pedestrian upload and unseen upload, including evidence clicks, model loading and mobile layout.')
finish(y)

page(7,'CANDIDATE PROCESS  /  LIMITS AND NEXT STEPS','How I directed and checked the work',
     'I began by asking Codex to explain the assignment and compare ideas. I kept Groundtrack’s moving-camera experiment and asked to run it on my Mac. The following requests shaped the public prototype.')
y = row_table(191,['My direction','What changed in the build'],[
    ('Test delayed telemetry','My instruction was “test it with delayed telemetry too.” The benchmark now compares three position policies on identical frames and exposes missed verification deadlines.'),
    ('Challenge the truck identity','I asked whether two blue trucks might be different. Three day records hold the crossings fixed and vary the IDs. The visit-only case leaves identity unresolved.'),
    ('Use evidence from my own clip','I asked to upload my own clip and “show the frames behind each answer.” Codex connected browser inference to the Investigator and added end-to-end upload checks.'),
    ('Act on independent reviews','I asked for the gate, “no person” and partial-patrol issues to be fixed and tested. The reviews led to regressions for diagonal paths, missing recording endpoints and unsupported time expressions.')
], [146,WIDTH-146],10.1,13.7,5)+12
y = section(y,'How I used Codex',
    'I used Codex to compare designs, generate the simulated inputs, implement the rules, dashboard and tests, and draft the report from the outputs. My prompts set the comparisons and evidence I wanted to see. Independent reviews supplied failure cases. Codex turned them into repeatable checks, including a negative query that must cite seconds 0 and 2 when detections exist at seconds 1 and 3.')
y = section(y,'Learning the tools through concrete failures',
    'The capture-time index made the two clocks tangible. A 22:00:07 crossing can be reported at 22:00:09. ONNX Runtime Web made the upload test possible without an API key. Looking at the skipped pedestrian sample at second seven showed why low image change is weak evidence that a scene is empty.')
y = section(y,'What I would validate next, in order',
    'First, annotate real aerial footage and synchronized pose to measure detection, tracking and gate events separately. Next, calibrate the mapping for gimbal angle and altitude and test similar vehicles across visits. Then inject jitter, loss and reordering and measure coverage and time to warning.')
y = section(y,'Scaling beyond a single browser',
    'For continuous RTSP feeds, partition ingestion and bounded pose joins by drone and patrol. Index capture time, class and event ID. Keep recent frames immediately available and move older media to object storage. Deduplicate retried alerts and monitor queue lag and coverage loss. Fleet throughput still requires load testing.')
finish(y)
with Image.open(HERE/'report-component-diagram.png') as diagram:
    # Both crops include the vertical connectors around the split.
    diagram_parts = (
        (8, 'Dashboard, patrol and upload',
         'The dashboard starts patrol replay, opens the yard map and runs browser-side YOLO for uploaded clips.',
         (0, 0, diagram.width, 3950),
         'Follow the vertical connectors onto page 9 for the field views and Investigator.'),
        (9, 'Investigator and field views',
         'The Investigator searches analyzed records for timestamped evidence. The field views replay saved clip detections and simulated day events.',
         (int(diagram.width*.30), 3760, diagram.width, diagram.height),
         'Diagram generated with GitDiagram from the Groundtrack repository.'),
    )
    for number, title, deck, crop, caption in diagram_parts:
        page(number, f'APPENDIX  /  COMPONENT DIAGRAM  /  {number-7} OF 2', title, deck)
        panel = diagram.crop(crop)
        scale = min(WIDTH/panel.width, 565/panel.height)
        image_width, image_height = panel.width*scale, panel.height*scale
        c.drawImage(ImageReader(panel), (W-image_width)/2, H-181-image_height,
                    width=image_width, height=image_height, mask='auto')
        y = para(caption,M,181+image_height+9,WIDTH,9.4,12,muted)
        if number == 8:
            c.linkRect('', 'page-9', (M,H-y,W-M,H-y+12), relative=0, thickness=0)
        finish(y)
c.save()
