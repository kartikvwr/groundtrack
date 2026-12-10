function initFieldStudy() {
  const {clips,day}=JSON.parse($("fieldInputs").textContent);
  const detections=JSON.parse($("yoloResults").textContent).clips;
  let clip=clips[0],second=0,clipTimer=null;
  function stopClip(){clearInterval(clipTimer);clipTimer=null;$("clipPlay").textContent="Play samples";}
  function renderClip(){
    const threshold=Number($("sensitivity").value);
    const choices=retainSamples(clip.frames,threshold);
    const kept=choices.filter(c=>c.selected).length;
    const frame=clip.frames[second];
    const baseline=detections[clip.id].baseline;
    const ran=choices[second].selected || $("detView").value==="all";
    const predictions=ran?baseline[second]:[];
    $("boxes").replaceChildren();
    for(const p of predictions){
      const [x,y,right,bottom]=p.box, box=document.createElement("div");
      box.className="detBox";
      Object.assign(box.style,{left:x*100+"%",top:y*100+"%",width:(right-x)*100+"%",height:(bottom-y)*100+"%"});
      $("boxes").append(box);
    }
    const counts={};
    for(const p of predictions) counts[p.label]=(counts[p.label]||0)+1;
    $("predictions").textContent=ran ? (predictions.length?"YOLO predictions · "+Object.entries(counts).map(([label,n])=>label+" × "+n).join(", "):"No target above the confidence threshold."):"Stage 2 skipped this frame. Switch to the every-frame comparison to inspect its predictions.";
    $("clipImage").src=frame.src;
    $("clipImage").alt=clip.title+", source time "+second+" seconds";
    $("clipSecond").value=second;
    $("clipClock").textContent=second+" s / 14 s";
    $("sampleStatus").textContent=(choices[second].selected?"Selected":"Skipped")+" · "+choices[second].reason;
    const checked = baseline.map((detections,second)=>({second,detections})).filter(sample=>
      $("detView").value==="all" || choices[sample.second].selected);
    $("clipContext").textContent=clip.context+" "+clipSummary(checked);
    $("clipCount").textContent=kept+" / 15";
    $("sampleScore").textContent=frame.change===null?"First sample":frame.change.toFixed(1)+" / 255";
    $("savedFrames").textContent=(15-kept)+" skipped · "+baseline.filter((boxes,i)=>boxes.length&&!choices[i].selected).length+" skipped samples had target predictions in the comparison.";
    $("sourceLink").href=clip.source;$("sourceLink").textContent=clip.title+" · "+clip.author;
    $("licenseLink").href=clip.licenseUrl;$("licenseLink").textContent=clip.license;
    $("motionRows").innerHTML=clip.frames.map((f,i)=>'<tr><td><button class="rowBtn" data-sample="'+i+'">'+i+' s</button></td><td>'+(f.change===null?'—':f.change.toFixed(1))+'</td><td>'+choices[i].reason+'</td></tr>').join("");
    $("motionRows").querySelectorAll("button").forEach(b=>b.onclick=()=>{stopClip();second=Number(b.dataset.sample);renderClip();});
  }
  $("clipChoice").innerHTML=list(clips.map(c=>[c.id,c.title]));
  $("clipChoice").onchange=e=>{stopClip();clip=clips.find(c=>c.id===e.target.value);second=0;renderClip();};
  $("clipSecond").oninput=e=>{stopClip();second=Number(e.target.value);renderClip();};
  $("sensitivity").onchange=renderClip;
  $("detView").onchange=renderClip;
  $("clipPlay").onclick=()=>{
    if(clipTimer){stopClip();return;}
    if(second===14)second=0;
    renderClip();$("clipPlay").textContent="Pause";
    clipTimer=setInterval(()=>{second++;renderClip();if(second===14)stopClip();},1000);
  };
  document.querySelectorAll("nav button").forEach(b=>b.addEventListener("click",stopClip));
  const events=dayEvents(day);
  function selectDay(i){
    const f=day[i],known=new Set(day.slice(0,i+1).map(d=>d.frame));
    const history=events.filter(e=>known.has(e.frame));
    $("dayIndex").value=i;
    $("dayTime").textContent=f.time.slice(0,10)+" · "+f.time.slice(11,19)+" IST";
    $("dayFrame").textContent=f.frame+" / "+day.at(-1).frame;
    $("dayObservation").textContent=f.zone+" · Camera x "+f.camera_x_m+" m · Altitude "+f.altitude_m+" m. "+
      (f.objects.map(o=>(o.description||"Person")+" ("+o.track+")").join(", ")||"No simulated object in this sample")+".";
    const entries=history.filter(e=>e.type==="Vehicle entry"||e.type==="Return visit");
    $("daySummary").textContent=entries.length+" confirmed truck "+(entries.length===1?"entry":"entries")+
      (entries.length?" at "+entries.map(e=>day.find(f=>f.frame===e.frame).time.slice(11,16)).join(" and "):"")+
      ". "+history.filter(e=>e.type==="Dwell alert").length+" gate dwell alerts through this observation.";
    $("dayHistory").innerHTML=history.length?history.map(e=>{
      const index=day.findIndex(f=>f.frame===e.frame);return '<tr><td><button class="rowBtn" data-day="'+index+'">'+day[index].time.slice(11,19)+'</button></td><td>'+e.type+'</td><td>'+e.note+'</td></tr>';
    }).join(""):'<tr><td colspan="3">No event confirmed yet.</td></tr>';
    $("dayHistory").querySelectorAll("button").forEach(b=>b.onclick=()=>selectDay(Number(b.dataset.day)));
  }
  $("dayIndex").max=day.length-1;$("dayIndex").oninput=e=>selectDay(Number(e.target.value));
  $("dayEnd").onclick=()=>selectDay(day.length-1);
  renderClip();selectDay(day.length-1);
}
