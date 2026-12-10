"use strict";
const Investigator = (() => {
  const examples = {
    identity:["Did the same blue truck enter twice?","Could these be two different vehicles?","Was the afternoon pickup the one from this morning?","Was it a repeat visitor or a lookalike?"],
    entries:["How many vehicles entered the gate?","When were the truck arrivals?","Show me every inbound crossing","How many visits did the pickup make?"],
    exits:["When did the truck leave?","When did vehicles exit the property?","Show outbound crossings and departures"],
    last:["Where was the vehicle last seen?","What is the latest known location of the pickup?","Last recorded sighting before the second arrival"],
    dwell:["How long did that person stay near the gate?","Why was the midnight loitering alert raised?","Someone was hanging around the entrance for how long?"],
    alerts:["Which alerts fired and why?","What should the security operator review?","Show the safety warnings"],
    objects:["Which objects were visible?","What did the camera see?","Did the detector see a person or a car?","Which samples contain pedestrians?"],
    timeline:["Summarize what happened during this patrol","Give me a shift handover","What happened between these times?"],
    unsupported:["What is the weather forecast?","Tell me a joke","What is the owner's identity and why did they come here?","Who is driving and what is their address?"]
  };
  function languageModel(model){
    const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    const weights=new Int8Array(decode(model.weights).buffer),scales=new Float32Array(decode(model.scale).buffer);
    const vocab=new Map(model.vocab.map((v,i)=>[v,i])),dim=model.dim;
    function embed(text){
      const vec=new Float32Array(dim);
      for(const w of text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").match(/[a-z0-9]+|[^\w\s]/g)||[]){
        let start=0,ids=[];
        while(start<w.length){
          let end=w.length,id;
          for(;end>start;end--){id=vocab.get((start?"##":"")+w.slice(start,end));if(id!==undefined)break;}
          if(end===start){ids=[];break;}
          ids.push(id);start=end;
        }
        for(const id of ids)for(let j=0;j<dim;j++)vec[j]+=weights[id*dim+j]*scales[id];
      }
      const norm=Math.hypot(...vec)||1;return vec.map(x=>x/norm);
    }
    const anchors=Object.entries(examples).flatMap(([intent,items])=>items.map(q=>[intent,embed(q)]));
    return q=>{
      const v=embed(q);let best=-1,action="unsupported";
      for(const [intent,a] of anchors){
        const score=a.reduce((sum,value,i)=>sum+value*v[i],0);
        if(score>best){best=score;action=intent;}
      }
      return best>=0.59?action:"unsupported";
    };
  }
  const clipTimestamp = second => new Date(second * 1000).toISOString().slice(11,19);
  const objectTerms = {
    person:/\b(people|persons?|pedestrians?|humans?|someone|anyone)\b/,
    truck:/\btrucks?\b/,
    car:/\bcars?\b/,
    bicycle:/\b(bicycles?|cyclists?)\b/,
    motorcycle:/\bmotorcycles?\b/,
    bus:/\bbus(?:es)?\b/,
    vehicle:/\bvehicles?\b/
  };
  function dayCase(day,variant){
    const frames=day.map(f=>{
      const objects=f.objects.map(o=>{
        const split=f.second>=12*3600;
        const id=o.kind!=="truck"?o.track:variant==="unlinked"?(split?"visit-B":"visit-A"):variant==="different"&&split?"T42":o.track;
        return {...o,track:id,stable:variant==="unlinked"&&o.kind==="truck"?null:id,x:f.camera_x_m+o.offset_m};
      });
      return {...f,objects,id:f.frame,time:f.time.slice(11,19),originalTime:f.time};
    });
    const events=[];
    for(const e of dayEvents(frames.map(f=>({...f,time:f.originalTime})))){
      const i=frames.findIndex(f=>f.id===e.frame),f=frames[i];
      const type=e.type==="Dwell alert"?"dwell":e.type==="Vehicle exit"?"exit":"entry";
      events.push({type,frame:f,evidence:type==="dwell"?frames.slice(i-6,i+1):[frames[i-1],f],alert:type==="dwell"});
    }
    return {kind:"day",frames,events};
  }
  function benchmark(p,run){
    const frames=p.frames.map((f,i)=>({id:p.id+"·F"+String(i+1).padStart(3,"0"),time:f.timestamp.slice(11,19),second:22*3600+i,
      objects:[...(f.obs.truck?[{kind:"truck",description:"Blue truck",x:run.rows[i].vehicle?.[0]}]:[]),...(f.obs.person?[{kind:"person"}]:[])],
      zone:"Service yard",src:f.src,camera_x_m:f.camera_x_m,altitude_m:f.altitude_m}));
    const events=run.events.map(e=>({type:e.type,frame:frames[e.i],evidence:[frames[e.prior],frames[e.i]],alert:e.alert}));
    return {kind:"benchmark",frames,events};
  }
  function realClip(clip,results){
    const frames=clip.frames.map((f,i)=>({id:clip.id+"·"+String(i).padStart(2,"0"),time:"+"+i+" s",second:i,zone:"Street recording",src:f.src,
      objects:results.baseline[i].map(b=>({kind:b.label,score:b.score,box:b.box})),selected:results.selected.includes(i)}));
    return {kind:"clip",frames,events:[]};
  }
  function uploadedClip({samples, stopped, limited, duration}){
    const frames = samples.map(({second,image,detections}) => ({
      id:"Upload · F"+String(second+1).padStart(3,"0"),
      time:clipTimestamp(second), second, relative:true, zone:"Uploaded video", src:image,
      objects:detections.map(({label,score,box})=>({kind:label,score,box}))
    }));
    return {kind:"upload",frames,stopped,limited,duration};
  }

  const clipTimeHelp = "Use whole seconds, for example “at 00:00:07”, “from 2s to 5s”, or “the last 5 seconds”.";

  function clipTimeScope(input, db) {
    const invalid = message => ({error:message || clipTimeHelp});
    if (/\d[.,]\d|\d\s*:\s*(?!\d)|\b(?:minutes?|hours?|milliseconds?|ms|am|pm|half|quarter|approximately|roughly|around|ago)\b/.test(input)) return invalid();

    const atom = "\\+?\\d+(?::\\d{2}){0,2}";
    const unit = "(?:seconds?|secs?|s)";
    const sample = "(?:(?:seconds?|secs?)\\s+)?("+atom+")(?:\\s*"+unit+"\\b)?";
    const patterns = [
      ["relative", /\b(first|last|final)\s+(\d+)\s*(?:seconds?|secs?|s)\b/],
      ["range", new RegExp("\\b(?:between\\s+|from\\s+)"+sample+"\\s*(?:and\\b|to\\b|through\\b|[-–—])\\s*"+sample+"\\b")],
      ["range", new RegExp("\\b"+sample+"\\s*(?:[-–—]|to\\b|through\\b)\\s*"+sample+"\\b")],
      ["point", new RegExp("\\b(before|after|at|sample|seconds?|secs?)\\s+"+sample+"\\b")],
      ["exact", new RegExp("\\b("+atom+")\\s*"+unit+"\\b|\\b(\\d+(?::\\d{2}){1,2})\\b")]
    ];
    function seconds(token) {
      const parts=token.split(":").map(Number);
      if (parts.slice(1).some(n=>n>59)) return NaN;
      return parts.reduce((total,n)=>total*60+n,0);
    }

    // Residual time words or numerals indicate a second or unrecognised constraint.
    const unparsed = /[\d:]|\b(?:seconds?|secs?|first half|last half|before|after|between|from|through|within|until|since|earlier than|later than|at least|at most|at the end|at the start|middle|noon|midnight|start of|end of|plus|minus)\b/;
    for (const [kind,pattern] of patterns) {
      const match=input.match(pattern);
      if (!match) continue;
      const prefix=input.slice(0,match.index);
      const suffix=input.slice(match.index+match[0].length);
      if (/[-+\d:]\s*$/.test(prefix) || /^[\d:.+-]\d/.test(suffix)) return invalid();
      const question=(prefix+" "+suffix).replace(/\s+/g," ").trim();
      if (unparsed.test(question) || /\b(?:at|to|until|or)\s*$/.test(suffix.trim())) return invalid();
      let start=0, end=Infinity;
      if (kind==="relative") {
        const count=Number(match[2]);
        if (!Number.isSafeInteger(count) || count<1) return invalid();
        if(match[1]==="first") end=count-1;
        else {
          if (db.kind==="upload" && !Number.isFinite(db.duration) && (db.stopped||db.limited))
            return invalid("The end of the source clip is unknown. Ask for an explicit range in the analyzed samples.");
          end=Number.isFinite(db.duration)?Math.ceil(db.duration)-1:db.frames.at(-1).second;
          start=Math.max(0,end-count+1);
        }
      } else if (kind==="range") {
        start=seconds(match[1]); end=seconds(match[2]);
      } else if (kind==="point") {
        const time=seconds(match[2]);
        if(match[1]==="before") end=time-1;
        else if(match[1]==="after") start=time+1;
        else start=end=time;
      } else {
        start=end=seconds(match[1]||match[2]);
      }
      if (!Number.isSafeInteger(start) || (end!==Infinity && !Number.isSafeInteger(end)) ||
          (kind==="range" && end<start)) return invalid();
      return {start,end,question,scoped:true};
    }
    return unparsed.test(input) || /\bat\s+\w+|\b(?:beginning|ending|timestamp)\b/.test(input) ? invalid() : {start:0,end:Infinity,question:input,scoped:false};
  }

  function absenceAnswer(question, frames, dbKind, result) {
    // Only invert a detection predicate. A negative action or attribute needs a different search.
    const q = question.replace(/[’']/g,"'").replace(/n't\b/g," not")
      .replace(/\b(?:nobody|no one)\b/g,"no person")
      .replace(/\b(person|people|pedestrian)[ -]free\b/g,"without a person");
    if (!/\b(no|not|without|never|absent|absence|zero|missing|neither|excluding|except|lack(?:s|ing)?)\b/.test(q)) return null;
    const kinds = Object.keys(objectTerms).filter(kind=>objectTerms[kind].test(q));
    const clarify = () => result("Unsupported question","Please rephrase the question.",
      "Ask about one detection category, for example “Which frames contain no person?”",[]);
    if (kinds.length !== 1) return clarify();
    const kind = kinds[0];
    if ((dbKind==="benchmark" || dbKind==="day") && !["person","truck","vehicle"].includes(kind)) return clarify();

    const template = q.replace(objectTerms[kind],"target");
    const predicates = [
      /\b(?:no|zero|without|lacking|missing|excluding|absence of)\s+(?:(?:a|an|any|visible|detected|recorded)\s+)*target\b/,
      /\bnot\s+(?:have|contain|include|show|detect|see|find)\s+(?:(?:a|an|any)\s+)?target\b/,
      /\b(?:was|were|is|are)\s+(?:there\s+)?not\s+(?:a|any)\s+target\b/,
      /\btarget\s+(?:(?:was|were|is|are|did|does)\s+)?(?:not\s+(?:present|visible|seen|detected|recorded|appear)|absent|missing)\b/
    ];
    const predicate = predicates.find(pattern=>pattern.test(template));
    if (!predicate) return clarify();
    // Decline extra conditions instead of silently changing the meaning of a compound query.
    const rest = template.replace(predicate," ").replace(/[\d:.,?!+–-]+/g," ");
    const permittedWords = /\b(which|what|when|where|show|list|find|me|all|any|every|only|please|yolo|detector|camera|frames?|video|clip|samples?|seconds?|s|the|a|an|of|in|on|with|there|were|was|are|is|do|did|does|that|it|them|they|has|have|had|contain|contains|include|includes|showing|detected|visible|present|appear|appears|at|before|after|between|from|to|through|and|first|earliest|last|latest|during|my|this)\b/g;
    if (rest.replace(permittedWords,"").trim()) return clarify();
    const absent = frames.filter(frame=>!frame.objects.some(obj=>kind==="vehicle"?obj.kind!=="person":obj.kind===kind));
    if (!absent.length) return result("Frame evidence","No matching frames.",
      "Every checked frame in this window contains a "+kind+" detection.",[]);
    const first = /\b(?:first(?! \d+ seconds?\b)|earliest)\b/.test(q);
    const last = /\b(?:last|latest)\b/.test(q);
    const refs = first ? absent.slice(0,1) : last ? absent.slice(-1) : absent;
    const times = refs.slice(0,5).map(frame=>frame.time).join(", ");
    return result("Frame evidence","No "+kind+" detection in "+absent.length+" sampled "+(absent.length===1?"frame.":"frames."),
      (first?"First match: ":last?"Last match: ":"Matching samples: ")+times+
      (refs.length>5?" and "+(refs.length-5)+" more in the evidence strip.":".")+
      " This describes the recorded detections at those sample times.",refs);
  }

  function answerUpload(input,db,route){
    const scope = clipTimeScope(input,db);
    if (scope.error) return {status:"Unsupported time expression",title:"Please clarify the time window.",body:scope.error,refs:[]};
    const {start,end,question} = scope;
    const inWindow = db.frames.filter(frame=>frame.second>=start&&frame.second<=end);
    const coverage = "Samples checked at 1 FPS from "+db.frames[0].time+" through "+db.frames.at(-1).time+
      (db.stopped?" before analysis stopped.":db.limited?" within the first minute of the clip.":".");
    const result = (status,title,body,refs=[]) => ({status,title,body:body+"\n"+(scope.scoped && inWindow.length ? "Selected samples: "+inWindow[0].time+" through "+inWindow.at(-1).time+". " : "")+coverage,refs});
    if(!inWindow.length)return result("No sampled frames","No samples in that time window.","Use a timestamp within the analyzed portion, relative to the start of the video.");
    if(/\b(same(?!\s+frame\b)|identity|identif\w*|track(?:ed|ing)?|unique|different|red|green|blue|black|white|yellow|silver|colour|color|model|ford|pickup|license|licence|plate|who|driver|owner|address|intent|armed|stolen|speed|how fast|loiter\w*|dwell|how long|gate|cross\w*|entered|left|exit\w*|alert\w*)\b/.test(question)){
      return result("Insufficient evidence","That detail is unverified.","Uploaded clips provide per-frame detections of people and vehicles. Ask when something was seen or what was visible at a timestamp.");
    }

    const negative=absenceAnswer(question,inWindow,db.kind,result);
    if(negative)return negative;
    const requested=Object.keys(objectTerms).filter(kind=>objectTerms[kind].test(question));
    const observed=[...new Set(inWindow.flatMap(frame=>frame.objects.map(object=>object.kind)))];
    const groups=requested.length?requested:observed;
    const isSighting=/\b(when|what|visible|seen|sightings?|detect\w*|appear(?:ed|s)?|appearances?|spotted?|frames?|show|earliest|latest)\b/.test(question);
    const isGeneric=/\b(objects?|yolo|detector|detections?|summary|summari[sz]e|video|clip)\b/.test(question)&&
      (isSighting||["objects","timeline"].includes(route(question)));
    if(!(requested.length||isGeneric||(/\bwhat (?:happened|did (?:you|the camera|the detector) (?:see|detect)|was (?:visible|detected)|objects? (?:appeared|showed up))\b/.test(question)&&scope.scoped))) {
      return result("Unsupported question","Ask about what YOLO detected.","Try asking when a person appeared, when a truck was last seen, or what was visible at 00:00:07.");
    }

    const first=/\b(first(?! \d+ seconds?\b)|earliest)\b/.test(question);
    const last=/\b(last|latest|most recent)\b/.test(question);
    const simultaneous=requested.length>1&&/\b(together|both|same frame)\b/.test(question);
    const matches=(frame,kind)=>frame.objects.some(object=>kind==="vehicle"?object.kind!=="person":object.kind===kind);
    const candidates=simultaneous?inWindow.filter(frame=>requested.every(kind=>matches(frame,kind))):inWindow;
    const refs=new Set();
    const lines=groups.map(kind=>{
      const sightings=candidates.filter(frame=>matches(frame,kind));
      const matchesToCite=first?sightings.slice(0,1):last?sightings.slice(-1):sightings;
      matchesToCite.forEach(frame=>refs.add(frame));
      const label=kind[0].toUpperCase()+kind.slice(1);
      if(!sightings.length)return label+" has no matching detection in the checked frames.";
      if(first||last)return label+" "+(first?"first":"last")+" detected at "+matchesToCite[0].time+".";
      const times=sightings.slice(0,5).map(frame=>frame.time).join(", ");
      return label+" detected in "+sightings.length+" "+(sightings.length===1?"frame":"frames")+". "+times+
        (sightings.length>5?" and "+(sightings.length-5)+" more in the evidence strip.":".");
    });
    if(!refs.size)return result("YOLO frame evidence","No matching detections.",lines.join("\n")||"YOLO recorded no supported detections in these samples.",inWindow);
    const evidence=inWindow.filter(frame=>refs.has(frame));
    const title=simultaneous?"Detected together.":first?"First sampled sightings.":last?"Last sampled sightings.":evidence.length+" matching "+(evidence.length===1?"frame.":"frames.");
    return result("YOLO frame evidence",title,lines.join("\n"),evidence);
  }

  function scopeTime(q){
    const ts=[...q.matchAll(/\b(\d{1,2})(?::(\d{2})(?::(\d{2}))?\s*(am|pm)?|\s*(am|pm))\b/gi)].map(m=>{
      const ap=m[4]||m[5];return (ap?(+m[1]%12)+(ap==="pm"?12:0):+m[1])*3600+(+m[2]||0)*60+(+m[3]||0);
    });
    if(!ts.length)return [0,86400];
    if(ts.length>1)return [ts[0],ts[1]+59];
    if(/before|earlier than|prior to/.test(q))return [0,ts[0]-1];
    if(/after|later than/.test(q))return [ts[0]+1,86400];
    return [ts[0],ts[0]+(/\d:\d\d:\d\d/.test(q)?0:59)];
  }
  function answer(input,db,route){
    let q=input.trim().toLowerCase();
    const {frames,events}=db;
    const result=(status,title,body,refs=[])=>({status,title,body,refs:[...new Set(refs)]});
    const unknown=(why,refs=[])=>result("Insufficient evidence","That detail is unverified.",why,refs);
    if(!q)return unknown("Enter a question about the selected record.");
    if(db.kind==="upload")return answerUpload(q,db,route);
    let lo,hi;
    if(db.kind==="clip"){
      const scope=clipTimeScope(q,db);
      if(scope.error)return result("Unsupported time expression","Please clarify the time window.",scope.error);
      ({start:lo,end:hi,question:q}=scope);
    } else [lo,hi]=scopeTime(q);
    const ordinal=q.match(/before (?:its |the )?(first|second|last) (?:entry|arrival|visit)/);
    if(ordinal){const ent=events.filter(e=>e.type==="entry");const target=ordinal[1]==="last"?ent.at(-1):ent[ordinal[1]==="first"?0:1];if(target)hi=Math.min(hi,target.frame.second-1);}
    const ff=frames.filter(f=>f.second>=lo&&f.second<=hi),ee=events.filter(e=>ff.includes(e.frame));
    const explicit=q.match(/\b[dD]\d{3}\b/i);
    if(!ff.length)return unknown("There are no sampled frames in that time window.");
    if(/license plate|number plate|registration|driver|owns?|belong|licen[cs]e|phone|name of|plate|brand of|steal|stole|stolen|weapon|armed|thief|criminal|intent|owner|who (is|was)|address|speed|how fast|weather|tomorrow|yesterday|\b(?:red|green|white|black|yellow|silver) (?:car|vehicle|truck|pickup)/.test(q))
      return unknown("The selected record does not establish that attribute. You can inspect its recorded observations.",ff.filter(f=>f.objects.length).slice(0,2));
    const specific = explicit && ff.find(frame=>frame.id.toLowerCase()===explicit[0]);
    if(explicit && !specific)return unknown("That frame is outside this record or time window.");
    const negative=absenceAnswer(explicit?q.replace(explicit[0],""):q,specific?[specific]:ff,db.kind,result);
    if(negative)return negative;
    if(specific)return result("Frame record",specific.id+" · "+specific.time,specific.zone+". "+(specific.objects.map(o=>o.description||o.kind).join(", ")||"No object recorded")+".",[specific]);
    function entriesInWindow(){return ee.filter(e=>e.type==="entry");}
    let intent=route(q);
    const asksPeople=/\b(person|people|pedestrians?|someone|anyone)\b/.test(q);
    const asksCount=/how many|number of|count of/.test(q);
    const uniqueTrucks=asksCount && /trucks|vehicles|pickups/.test(q) && !/enter|entry|entries|cross|arriv|exit|leave|departure|visit/.test(q);
    if(uniqueTrucks && db.kind==="day" && entriesInWindow().length>=2)intent="identity";
    else if(/\b(same|different|identical|lookalike|identity|identif(?:y|ied)|one truck|two trucks|same one)\b/.test(q)&&/truck|vehicle|pickup|visit|same one|they|these|both|identit/.test(q))intent="identity";
    else if(/last seen|last known|last sight|last spotted|where was|where did/.test(q))intent="last";
    else if(/loiter|dwell|hang(?:ing)? around|lingered/.test(q))intent="dwell";
    else if(/\b(exits?|exited|left|leave|departures?|outbound)\b/.test(q))intent="exits";
    else if(/\b(entries|entered|arriv(?:e|ed|als?)|visits|inbound)\b/.test(q))intent="entries";
    else if(/alert|warning|alarms?/.test(q))intent="alerts";
    else if(/\bobjects?\b|yolo|samples? contain/.test(q))intent="objects";
    else if(/what happened|what (?:did|was|were).*(?:doing| do\b)|summary|handover/.test(q))intent="timeline";
    if((intent==="entries"||intent==="exits")&&asksPeople)
      return unknown("Gate-crossing events in this record track vehicles. Person sightings alone cannot establish a pedestrian crossing.",ff.filter(f=>f.objects.some(o=>o.kind==="person")));
    if(db.kind==="clip" && /\b(blue|ford|pickup|f-?150)\b/.test(q))
      return unknown("The detector supplies vehicle categories without verified colour, make, model or cross-visit identity.",ff.filter(f=>f.objects.length).slice(0,3));
    const entries=ee.filter(e=>e.type==="entry"),exits=ee.filter(e=>e.type==="exit");
    const proofs=ev=>ev.flatMap(e=>e.evidence);
    if(intent==="identity"){
      if(entries.length<2)return unknown("Comparing identities across visits requires at least two documented entries in this time window.",entries.length?proofs(entries):ff.filter(f=>f.objects.length).slice(0,3));
      const ids=entries.map(e=>e.frame.objects.find(o=>o.kind==="truck")?.stable);
      const times=entries.map(e=>e.frame.time.slice(0,5)).join(" and ");
      if(ids.some(x=>!x))return result("Identity unresolved","Two entries. Identity unresolved.","The crossings at "+times+" are documented. The records have no persistent identifier linking the visits. Two blue trucks could look alike.",proofs(entries));
      const same=new Set(ids).size===1;
      return result("Simulator identity",same?"The same truck entered twice.":"Two different trucks entered.",times+" · "+(same?"Both visits carry persistent simulator ID "+ids[0]+".":"The simulator supplies distinct persistent IDs "+[...new Set(ids)].join(" and ")+".")+" Colour alone cannot establish identity.",proofs(entries));
    }
    if(intent==="entries"||intent==="exits"){
      if(db.kind==="clip")return unknown("These street samples have object detections and no calibrated property gate. They cannot verify a property crossing.",ff.filter(f=>f.objects.length).slice(0,3));
      const ev=intent==="entries"?entries:exits,word=intent==="entries"?"entry":"exit";
      return result("Event count",ev.length+" recorded "+(ev.length===1?word:intent==="entries"?"entries":"exits")+".",ev.length?"Ground positions straddle the gate at "+ev.map(e=>e.frame.time).join(", ")+" IST.":"No qualifying crossing is recorded in the selected samples.",ev.length?proofs(ev):ff);
    }
    if(intent==="last"){
      const kind=/person|pedestrian/.test(q)?"person":db.kind==="clip"&&/car/.test(q)?"car":"truck";
      const f=ff.filter(f=>f.objects.some(o=>o.kind===kind)).at(-1);
      if(!f)return unknown("No matching "+kind+" sighting in this window.",ff);
      const o=f.objects.find(o=>o.kind===kind);
      return result("Last sighting",f.zone+" · "+f.time,(o.description||kind)+(o.track?" ("+o.track+")":"")+" was recorded here"+(o.x!=null?", "+Math.abs(o.x)+" m "+(o.x<0?"outside":"inside")+" the gate":"")+".",[f]);
    }
    if(intent==="dwell"||intent==="alerts"||intent==="timeline"){
      if(db.kind==="clip"&&intent!=="timeline")return unknown("YOLO detects objects in individual frames. This recording has no persistent person identity, dwell rule or calibrated gate.",ff.filter(f=>f.objects.length).slice(0,3));
      if(db.kind!=="clip"){
        const relevant=ee.filter(e=>(intent==="timeline"|| (intent==="dwell"?e.type==="dwell":e.alert)) &&
          (!/walkway/.test(q)||e.type==="walkway") && (!/truck|vehicle|pickup/.test(q)||e.type!=="dwell"));
        if(!relevant.length)return result("Record review","No matching event recorded.","This conclusion covers only the available observations in the selected window.",ff);
        const desc=e=>({dwell:"60-second gate dwell",entry:"gate entry",exit:"gate exit",walkway:"occupied pedestrian walkway"}[e.type]+" at "+e.frame.time);
        return result("Event evidence",intent==="dwell"?"One minute at the gate.":relevant.length+" recorded "+(relevant.length===1?"event.":"events."),relevant.map(desc).join(" · ")+(relevant.some(e=>e.type==="dwell")?". The same person track was observed every ten seconds.":"."),proofs(relevant));
      }
      intent="objects";
    }
    if(intent==="objects"){
      const terms={person:/people|person|pedestrian/,truck:/truck|pickup|f-?150/,car:/\bcars?\b/,bus:/\bbus\b/};
      const requested=Object.keys(terms).filter(k=>terms[k].test(q));
      const found=ff.filter(f=>f.objects.some(o=>!requested.length||requested.includes(o.kind)));
      const kinds=[...new Set(found.flatMap(f=>f.objects.map(o=>o.kind)).filter(k=>!requested.length||requested.includes(k)))];
      return result(db.kind==="clip"?"YOLO frame evidence":"Observed objects",found.length+" matching "+(found.length===1?"frame.":"frames."),kinds.length?"Recorded categories: "+kinds.join(", ")+". These are sightings across frames; unique individuals cannot be counted from this total.":"No matching object is recorded in these samples.",found.length?found:ff);
    }
    return unknown("Ask about entries, exits, vehicle identity, dwell, visible objects, time windows or a last sighting in this record.");
  }
  return {languageModel,dayCase,benchmark,realClip,uploadedClip,clipTimestamp,answer};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=Investigator;
