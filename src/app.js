"use strict";
const $ = id => document.getElementById(id);
const {patrols,truth} = JSON.parse($("inputs").textContent);
const names={entry:"After-hours gate entry",exit:"Vehicle exited",walkway:"Occupied pedestrian walkway"};
const advice={entry:"Review the after-hours arrival at the yard gate.",exit:"Outbound movement logged.",walkway:"Check the marked walkway before vehicle movement continues."};
const eventTitle=e=>e.type==="entry"&&!e.alert?"Daytime gate entry":names[e.type];
const num=n=>String(n).padStart(2,"0");
const time=t=>"22:00:"+num(t);
const fid=i=>"F"+String(i+1).padStart(3,"0");
const list=arr=>arr.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join("");
let patrol, analysis, delay=0, clock=0, timer=null, view="patrol";
function navigate(dest){
  stop();view=dest;
  for(const s of ["investigate","patrol","archive","experiment","clips","day","upload"]) $(s).hidden=s!==dest;
  document.querySelectorAll("nav button").forEach(b=>{b.classList.toggle("active",b.dataset.view===dest);b.setAttribute("aria-current",b.dataset.view===dest?"page":"false");});
  if(dest==="archive") renderArchive();
  if(dest==="experiment") renderLab();
}
function selectPatrol(id,t=0){
  stop();patrol=patrols.find(p=>p.id===id);$("mission").value=id;
  analysis=Engine.run(patrol.frames,delay);clock=Math.min(t,analysis.end);render();
}
function stop(){clearInterval(timer);timer=null;$("play").textContent="Play";}
function play(){
  if(timer){stop();return;}
  if(clock>=analysis.end) clock=0;
  render();$("play").textContent="Pause";
  timer=setInterval(()=>{clock=Math.min(clock+1,analysis.end);render();if(clock===analysis.end)stop();},1000);
}
function summaryObjects(f){return [f.obs.truck?"Blue truck":"",f.obs.person?"Person":""].filter(Boolean).join(" · ")||"No marker detected";}
function mapDraw(row, confirmed, now){
  const c=$("map"),g=c.getContext("2d"),w=c.width,h=c.height;
  const X=x=>320+x*24,Y=y=>171+y*24;
  const line=(x,y,ex,ey,color,lw=1)=>{g.beginPath();g.strokeStyle=color;g.lineWidth=lw;g.moveTo(x,y);g.lineTo(ex,ey);g.stroke();};
  const txt=(s,x,y,color="#bcdbce")=>{g.font="15px Menlo,monospace";g.fillStyle=color;g.fillText(s,x,y);};
  g.fillStyle="#183634";g.fillRect(0,0,w,h);g.fillStyle="#21433c";g.fillRect(X(0),0,w-X(0),h);
  for(let x=-14;x<=14;x++)line(X(x),0,X(x),h,"#345049");
  for(let y=-8;y<=8;y++)line(0,Y(y),w,Y(y),"#345049");
  g.fillStyle="#344d49";g.fillRect(0,Y(-2),w,96);
  g.fillStyle="#6a8276";for(let x=4;x<8;x++)g.fillRect(X(x),Y(-2),8.4,96);
  line(X(0),0,X(0),Y(-2),"#a2b9a9",3);line(X(0),Y(2),X(0),h,"#a2b9a9",3);
  g.setLineDash([5,5]);line(X(0),Y(-2),X(0),Y(2),"#bed1bc",2);g.setLineDash([]);
  txt("ACCESS ROAD",18,30);txt("SERVICE YARD",X(1),30);txt("GATE",X(0)-49,Y(-2)-7);
  txt("WALKWAY",X(4)-4,Y(2)+22);
  if(confirmed){
    const pts=analysis.rows.filter(r=>r.ready<=now && r.i<=row.i && r.vehicle);
    g.setLineDash([3,5]);for(let i=1;i<pts.length;i++)line(X(pts[i-1].vehicle[0]),Y(pts[i-1].vehicle[1]),X(pts[i].vehicle[0]),Y(pts[i].vehicle[1]),"#9ad3ff",3);g.setLineDash([]);
    if(row.vehicle){const [x,y]=row.vehicle;g.fillStyle="#68bbff";g.fillRect(X(x)-13,Y(y)-8,26,16);g.fillStyle="#d9efff";g.fillRect(X(x)+3,Y(y)-5,4,10);}
    if(row.pedestrian){const [x,y]=row.pedestrian;g.fillStyle="#ffa176";g.beginPath();g.arc(X(x),Y(y),6,0,2*Math.PI);g.fill();}
    const px=X(row.pose.camera_x_m),py=Y(row.pose.camera_y_m);
    g.strokeStyle="#c5f578";g.lineWidth=2.5;g.beginPath();g.arc(px,py,18,0,2*Math.PI);g.stroke();line(px-24,py,px-15,py,"#c5f578",2);line(px,py-24,px,py-15,"#c5f578",2);
  }
  txt("0",X(0)-4,h-12);txt("+5 m",X(5)-8,h-12);txt("−5 m",X(-5)-14,h-12);
}
function render(){
  const last=Math.min(clock,patrol.frames.length-1), f=patrol.frames[last],row=analysis.rows[last];
  const published=analysis.rows.filter(r=>r.ready<=clock), verified=published.filter(r=>r.verified);
  const confirmed=row.verified && row.ready<=clock;
  const events=analysis.events.filter(e=>e.ready<=clock);
  const entries=events.filter(e=>e.type==="entry"), exits=events.filter(e=>e.type==="exit");
  const warnings=events.filter(e=>e.alert),expired=published.length-verified.length;
  $("healthWarning").hidden = expired === 0;
  $("clock").max=analysis.end;$("clock").value=clock;$("clockText").textContent=time(clock);
  $("frame").src=f.src;$("frameNo").textContent=fid(last)+" / "+time(row.t);
  $("objects").textContent=summaryObjects(f)+" · "+f.timestamp.slice(11,19)+" IST";
  // A delayed replay may show a newer camera image than the latest verified map.
  const mapRow=verified.at(-1);
  $("mapStatus").textContent=mapRow?fid(mapRow.i)+" · VERIFIED":expired?"UNVERIFIED":"AWAITING POSE";
  mapDraw(mapRow||row,!!mapRow,clock);
  $("entries").textContent=verified.length?entries.length:"—";$("exits").textContent=verified.length?exits.length:"—";$("alertCount").textContent=warnings.length;$("received").textContent=(last+1)+" / 13";
  $("events").innerHTML=events.length?[...events].reverse().map(e=>'<button class="event" data-event="'+e.i+'" data-type="'+e.type+'"><time>'+time(e.t)+'</time><span><strong>'+eventTitle(e)+'</strong><small>'+advice[e.type]+'</small></span><span>↗</span></button>').join(""):'<p class="empty">'+(expired?'Unverified frames have no ground-position decision.':"No confirmed event at this replay time.")+'</p>';
  $("events").querySelectorAll("button").forEach(b=>b.onclick=()=>showFrame(patrol,Number(b.dataset.event),events.find(e=>e.i===Number(b.dataset.event)&&e.type===b.dataset.type)));
  const np=(last+1)-published.length;
  $("brief").textContent=entries.length+" confirmed "+(entries.length===1?"entry":"entries")+", "+exits.length+" exits and "+events.filter(e=>e.type==="walkway").length+" walkway alerts through "+time(clock)+" IST. "+(expired?expired+" frames exceeded the verification deadline.":np?np+" recent "+(np===1?"frame awaits":"frames await")+" matching telemetry.":"All received frames have matching telemetry.");
  switch($("question").value){
    case "count":$("answer").textContent=entries.length?"Crossing evidence: "+entries.map(e=>fid(e.prior)+" → "+fid(e.i)+" at "+time(e.t)).join("; ")+". Each pair moves from outside to inside the gate.":verified.length?"No outside-to-inside transition is confirmed in the verified observations.":"The agent needs verified positions on both sides of the gate.";break;
    case "objects":{const seen=patrol.frames.slice(0,last+1);$("answer").textContent=["truck","person"].map(o=>{const hits=seen.map((x,i)=>x.obs[o]?fid(i):null).filter(Boolean);return (o==="truck"?"Blue truck":"Person")+": "+(hits.length?hits.length+" sightings, first at "+hits[0]:"no sightings");}).join(". ")+ ".";break;}
    default:$("answer").textContent=delay>3?"The "+delay+" s packet delay exceeds the 3 s wait limit. Frames remain searchable by object.":"The analyst waits "+delay+" s for a pose with the same capture time. Each verified event retains its original frame timestamp.";
  }
}
function showFrame(p,i,e){
  const f=p.frames[i],aligned=Engine.run(p.frames,delay).rows[i];
  const where=aligned.verified && aligned.vehicle?"Truck at x = "+aligned.vehicle[0]+" m, y = "+aligned.vehicle[1]+" m relative to the gate.":"Ground position unverified.";
  $("eTitle").textContent=(e?eventTitle(e)+" · ":"")+fid(i);
  $("eBody").innerHTML='<img alt="Original captured frame" src="'+f.src+'"><p><strong>'+p.name+'</strong> · '+time(i)+' IST</p><p>'+summaryObjects(f)+'. '+where+'</p><p>'+(aligned.pose?'Matched camera pose x = '+aligned.pose.camera_x_m+' m, altitude '+aligned.pose.altitude_m+' m. Decision available at '+time(aligned.ready)+' IST.':'No matching pose by the 3 s deadline.')+'</p>'+(e?'<p>'+advice[e.type]+' Captured '+time(e.t)+', issued '+time(e.ready)+' IST.</p><button class="eBtn" id="previousEvidence">Inspect preceding '+fid(e.prior)+'</button>':'')+'<button class="eBtn" id="openReplay">Replay from this frame</button>';
  if(e)$("previousEvidence").onclick=()=>showFrame(p,e.prior,null);
  $("openReplay").onclick=()=>{$("evidence").close();navigate("patrol");selectPatrol(p.id,i);window.scrollTo(0,0);};
  stop();if(!$("evidence").open)$("evidence").showModal();
}
function renderArchive(){
  const rows=[],a=$("archiveRun").value,o=$("object").value;
  const parse=s=>{if(!s)return null;const [h,m,ss="0"]=s.split(":");return +h*3600+ +m*60+Number(ss);};
  const low=parse($("from").value)??0,high=parse($("to").value)??86399;
  for(const p of patrols){if(a!=="all"&&a!==p.id)continue;p.frames.forEach((f,i)=>{const t=parse(f.timestamp.slice(11,19));if(t>=low&&t<=high&&(o==="all"||f.obs[o])) rows.push([p,f,i]);});}
  $("matches").textContent=rows.length+" / 91";
  $("framesTable").innerHTML=rows.length?'<table><thead><tr><th>Frame</th><th>Patrol</th><th>Capture (IST)</th><th>Detected objects</th></tr></thead><tbody>'+rows.map(([p,f,i])=>'<tr><td><button class="rowBtn" data-id="'+p.id+'" data-i="'+i+'">'+fid(i)+' ↗</button></td><td>'+p.name+'</td><td class="mono">'+f.timestamp.slice(11,19)+'</td><td>'+summaryObjects(f)+'</td></tr>').join("")+'</tbody></table>':'<p class="empty">'+(low>high?"Start time is later than end time.":"No frames match these filters.")+'</p>';
  $("framesTable").querySelectorAll("button").forEach(b=>b.onclick=()=>showFrame(patrols.find(p=>p.id===b.dataset.id),Number(b.dataset.i)));
}
const titles={screen:"Screen centre",latest:"Latest available pose",aligned:"Matched capture time"};
function renderLab(){
  const results=Object.keys(titles).map(policy=>[policy,Engine.metrics(patrols,truth,delay,policy)]);
  $("lab").innerHTML='<table><thead><tr><th>Method</th><th>Correct</th><th>Incorrect</th><th>Unverified patrols</th><th>Exact entry times</th><th>Frames evaluated</th><th>Entries reported</th></tr></thead><tbody>'+results.map(([k,r])=>'<tr><td><strong>'+titles[k]+'</strong></td><td>'+r.patrolsCorrect+'</td><td>'+r.patrolsIncorrect+'</td><td>'+r.patrolsUnverified+'</td><td>'+r.matched+' / 6</td><td>'+r.confirmed+' / 91</td><td>'+r.entryTotal+'</td></tr>').join("")+'</tbody></table>';
  const aligned=results[2][1], latest=results[1][1];
  $("finding").textContent=delay>3?"At 4 s, every exact match misses the 3 s deadline. All 91 images remain indexed. No verified entry count is available.":delay===0?"Both pose-based methods recover all six entry times. Screen-centre counting reaches the same total by inventing one entry and missing another.":"Matching capture times recovers "+aligned.matched+" of six entry times with a "+delay+" s reporting delay. Using the latest packet recovers "+latest.matched+" exact times.";
  $("breakdown").innerHTML='<table><thead><tr><th>Patrol</th><th>Labeled entries</th><th>Latest pose</th><th>Matched pose</th></tr></thead><tbody>'+patrols.map(p=>{const nums=k=>{
    const r=Engine.run(p.frames,delay,k);
    const entries=r.events.filter(e=>e.type==="entry");
    const score=Engine.scorePatrol(r.rows,entries.length,truth[p.id].length,p.schedule);
    const observed=entries.map(e=>"+"+e.t+" s").join(", ")||"none";
    return score.outcome+" · "+score.covered+"/"+r.rows.length+" frames · observed entries: "+observed;
  };return '<tr><td><button class="rowBtn" data-id="'+p.id+'">'+p.name+' ↗</button></td><td>'+(truth[p.id].map(t=>"+"+t+" s").join(", ")||"None")+'</td><td>'+nums("latest")+'</td><td>'+nums("aligned")+'</td></tr>';}).join("")+'</tbody></table>';
  $("breakdown").querySelectorAll("button").forEach(b=>b.onclick=()=>{navigate("patrol");selectPatrol(b.dataset.id,0);window.scrollTo(0,0);});
}
async function start(){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=144;
  const g=canvas.getContext("2d",{willReadFrequently:true}), cache=new Map();
  for(const p of patrols)for(const f of p.frames){
    if(!cache.has(f.src)){
      const img=new Image();img.src=f.src;await img.decode();
      g.drawImage(img,0,0);cache.set(f.src,Engine.detect(g.getImageData(0,0,256,144).data,256,144));
    }
    f.obs=cache.get(f.src);
  }
  const opts=patrols.map(p=>[p.id,p.name]);$("mission").innerHTML=list(opts);$("archiveRun").innerHTML=list([["all","All patrols"],...opts]);
  document.querySelectorAll(".lag").forEach(el=>{el.innerHTML=list(Engine.delays.map(n=>[n,n===0?"On time":n+" seconds late"]));el.onchange=()=>{delay=Number(el.value);document.querySelectorAll(".lag").forEach(e=>e.value=delay);selectPatrol(patrol.id,clock);if(view==="experiment")renderLab();};});
  $("mission").onchange=e=>selectPatrol(e.target.value);$("clock").oninput=e=>{stop();clock=Number(e.target.value);render();};
  $("restart").onclick=()=>selectPatrol(patrol.id,0);$("play").onclick=play;$("question").onchange=render;
  for(const id of ["archiveRun","object","from","to"])$(id).oninput=renderArchive;
  $("close").onclick=()=>$("evidence").close();
  document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  initFieldStudy();selectPatrol("p06",0);initUploadStudy(initInvestigator());navigate("investigate");$("loading").hidden=true;$("workspace").hidden=false;
}
start().catch(e=>{$("loading").textContent="Could not decode the patrol images. Reload in a browser with Canvas support.";console.error(e);});
