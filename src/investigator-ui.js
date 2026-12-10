function initInvestigator(){
  const {clips,day}=JSON.parse($("fieldInputs").textContent),detections=JSON.parse($("yoloResults").textContent).clips;
  const route=Investigator.languageModel(JSON.parse($("languageModel").textContent));
  const sources=$("ivSource"), query=$("ivQuery");
  const uploadSource="uploaded-video", uploadOption=new Option("",uploadSource);
  let uploaded;
  const frameTime=f=>f.time+(f.relative||f.time.startsWith("+")?"":" IST");
  function group(name,choices){
    const group=document.createElement("optgroup");group.label=name;
    choices.forEach(([id,title])=>group.append(new Option(title,id)));sources.append(group);
  }
  group("24-hour gate records",[["linked","Day patrol · persistent IDs"],["unlinked","Day patrol · visit-only IDs"],["different","Day patrol · distinct IDs"]]);
  group("Street recordings",clips.map(c=>[c.id,c.title]));
  group("Archived patrols · on-time telemetry",patrols.map(p=>[p.id,p.name]));
  function database(){
    const key=sources.value,p=patrols.find(p=>p.id===key),c=clips.find(c=>c.id===key);
    if(key===uploadSource)return uploaded;
    if(p)return Investigator.benchmark(p,Engine.run(p.frames,0));
    if(c)return Investigator.realClip(c,detections[key]);
    return Investigator.dayCase(day,key);
  }
  function el(tag,text,cls){
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function visual(f,detail=false){
    if(!f.src)return drawYard(f,detail);
    const media=el("div",undefined,"capturedMedia");
    const img=el("img");img.src=f.src;img.alt=f.id+" at "+f.time;media.append(img);
    for(const obj of f.objects){
      if(!obj.box)continue;
      const [x,y,x2,y2]=obj.box,box=el("span",undefined,"recordBox");
      Object.assign(box.style,{left:x*100+"%",top:y*100+"%",width:(x2-x)*100+"%",height:(y2-y)*100+"%"});
      box.title=obj.kind+" · "+Math.round(obj.score*100)+"%";media.append(box);
    }
    return media;
  }
  function medium(f){
    if(!f.src)return "Simulated observation";
    if(f.relative)return "Uploaded video frame";
    return f.zone==="Street recording"?"Recorded footage":"Simulated camera frame";
  }
  function inspect(f){
    const body=$("eBody");body.replaceChildren();
    $("eTitle").textContent=f.id+" · "+f.time;
    const media=el("div",undefined,"ivDialogMedia");media.append(visual(f));body.append(media);
    body.append(el("p",f.src?medium(f):"Reconstruction of a simulated observation"));
    body.append(el("p",f.zone+(f.camera_x_m!=null?" · camera x "+f.camera_x_m+" m · altitude "+f.altitude_m+" m":"")));
    body.append(el("p",f.objects.map(o=>(o.description||o.kind)+(o.track?" · "+o.track:"")+(o.x!=null?" · ground x "+o.x+" m":"")+(o.score?" · model score "+o.score.toFixed(2):"")+(o.stable===null?" · visit-local identity":"")).join(" / ")||"No object recorded."));
    $("evidence").showModal();
  }
  let result,expanded=false,ordered=[],focusIndex=0;
  function renderAtlas(){
    const f=ordered[focusIndex],media=$("atlasMedia");
    media.replaceChildren();
    $("atlasPrev").disabled=!f||focusIndex===0;
    $("atlasNext").disabled=!f||focusIndex===ordered.length-1;
    $("atlasInspect").disabled=!f;
    const visits=$("visitTimes");
    visits.replaceChildren();
    visits.hidden=!["Simulator identity","Identity unresolved"].includes(result.status);
    if(!visits.hidden){
      for(const [i,record] of ordered.entries()){
        const truck=record.objects.find(o=>o.kind==="truck"&&o.x>0);
        if(!truck)continue;
        const chip=el("button");chip.type="button";
        chip.setAttribute("aria-label","Show "+record.time+" crossing");
        chip.setAttribute("aria-pressed",i===focusIndex?"true":"false");
        chip.append(el("span",record.time.slice(0,5)),el("small",truck.track));
        chip.onclick=()=>{focusIndex=i;renderAtlas();visits.children[i]?.focus();};
        visits.append(chip);
      }
    }
    $("atlasPosition").textContent=f?(focusIndex+1)+" / "+ordered.length:"0 / 0";
    $("atlasTitle").textContent=f?.src?medium(f):"Site reconstruction";
    $("atlasZone").textContent=f?.zone||"";
    $("atlasTime").textContent=f?frameTime(f):"No cited frames";
    $("atlasFrame").textContent=f?f.id:"";
    if(!f){media.append(el("p","Ask about a recorded observation to open its frame.","atlasEmpty"));return;}
    media.append(visual(f));
    if(!f.src)media.append(el("span","Schematic site • recorded x positions","mapNote"));
    $("atlasInspect").onclick=()=>inspect(f);
  }
  $("atlasPrev").onclick=()=>{if(focusIndex>0){focusIndex--;renderAtlas();}};
  $("atlasNext").onclick=()=>{if(focusIndex<ordered.length-1){focusIndex++;renderAtlas();}};
  function renderEvidence(){
    const refs=result.refs,grid=$("ivFrames");grid.replaceChildren();
    $("ivCount").textContent=refs.length+" linked "+(refs.length===1?"frame":"frames");
    // Lead with the first frame inside the gate on each visit, then both approach frames.
    const isCrossing=r=>r.objects.some(o=>o.kind==="truck"&&o.x>0);
    ordered=result.status==="Simulator identity"||result.status==="Identity unresolved"?[...refs.filter(isCrossing),...refs.filter(r=>!isCrossing(r))]:refs;
    renderAtlas();
    for(const f of expanded?ordered:ordered.slice(0,2)){
      const button=el("button",undefined,"ivCard"),cap=el("div",undefined,"ivCaption");
      button.type="button";
      const thumb=el("div",undefined,"ivThumb");thumb.append(visual(f,true));
      cap.append(el("span",f.id,"stripId"),el("strong",frameTime(f)),el("span",f.relative?medium(f):medium(f)+" · "+f.zone));button.append(thumb,cap);
      button.onclick=()=>inspect(f);grid.append(button);
    }
    if(!refs.length)grid.append(el("p","No supporting frames to cite for this question.","empty"));
    $("ivMore").hidden=ordered.length<=2;$("ivMore").textContent=expanded?"Show two frames":"Show all "+ordered.length+" frames";
  }
  function run(){
    if(!query.value.trim()){query.focus();return;}
    const record = database();
    $("ivArchiveNote").hidden = record.kind !== "benchmark";
    result=Investigator.answer(query.value,record,route);expanded=false;focusIndex=0;
    $("ivStatus").textContent=result.status;$("ivTitle").textContent=result.title;$("ivBody").textContent=result.body;renderEvidence();
  }
  function suggestions(){
    const kind=database().kind;
    const checkingUpload=kind==="upload";
    const form=$("ivForm").parentElement;
    const panel=document.querySelector(".caseGrid");
    panel.parentElement.insertBefore(form,checkingUpload?panel:panel.nextElementSibling);
    $("investigate").toggleAttribute("data-uploaded",checkingUpload);
    query.placeholder=checkingUpload?"Ask about detections or a clip timestamp":"Ask about a sighting, crossing or alert";
    const examples=checkingUpload?["What did YOLO detect in this clip?","When did a person first appear?","When was a truck last seen?"]:kind==="day"?["Did the same blue truck enter twice?","Why did the dwell alert fire?","Where was the truck last seen before its second entry?"]:
      kind==="clip"?["Which objects did YOLO detect?","Which samples contain people?"]:["How many gate entries were recorded?","What alerts fired?"];
    const shortLabels=checkingUpload?["List detections","First person","Last truck"]:kind==="day"?["Compare truck visits","Explain dwell alert","Find last sighting"]:kind==="clip"?["List detections","Find people"]:["Count entries","Review alerts"];
    $("ivExamples").replaceChildren(...examples.map((label,index)=>{const b=el("button",shortLabels[index]);b.title=label;b.type="button";b.onclick=()=>{query.value=label;run();};return b;}));
    return examples[0];
  }
  let lastKind="day";
  sources.onchange=()=>{const first=suggestions(),kind=database().kind;if(kind!==lastKind)query.value=first;lastKind=kind;run();};
  $("ivForm").onsubmit=e=>{e.preventDefault();run();};
  $("ivMore").onclick=()=>{expanded=!expanded;renderEvidence();};
  sources.value="unlinked";query.value=suggestions();run();
  return {
    setClip(clip){
      if(clip){
        uploaded=Investigator.uploadedClip(clip);
        uploadOption.textContent="Upload · "+clip.filename;
        sources.prepend(uploadOption);
        return;
      }
      const wasSelected=sources.value===uploadSource;
      uploaded=undefined;
      uploadOption.remove();
      if(wasSelected){
        sources.value="unlinked";
        sources.onchange();
      }
    },
    openClip(){
      if(!uploaded)return;
      sources.value=uploadSource;
      sources.onchange();
      navigate("investigate");
      window.scrollTo(0,0);
      query.focus({preventScroll:true});
    }
  };
}
