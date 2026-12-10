"use strict";
// The day scenario supplies simulated track IDs and relative positions in its observations.
function dayEvents(frames) {
  const events=[],visits=new Map(),sides=new Map();
  let dwell=null;
  for(const f of frames){
    const person=f.zone==="Main gate" && f.objects.find(o=>o.kind==="person");
    if(person){
      if(!dwell || dwell.track!==person.track || f.second-dwell.last>10){
        dwell={track:person.track,start:f.second,last:f.second,sent:false};
      }
      dwell.last=f.second;
      if(!dwell.sent && f.second-dwell.start>=60 && Number(f.time.slice(11,13))<6){
        events.push({frame:f.frame,type:"Dwell alert",note:"Person "+person.track+" observed at the gate for 60 seconds across seven samples. Review the gate view."});
        dwell.sent=true;
      }
    } else dwell=null;
    for(const obj of f.objects.filter(o=>o.kind==="truck")){
      const side=Math.sign(f.camera_x_m+obj.offset_m);
      const previous=sides.get(obj.track);
      if(f.zone==="Main gate" && side && previous && f.second-previous.t<=10 && previous.side!==side){
        if(side>0){
          const n=(visits.get(obj.track)||0)+1;
          visits.set(obj.track,n);
          events.push({frame:f.frame,type:n>1?"Return visit":"Vehicle entry",note:obj.description+" · simulator ID "+obj.track+" · observed entry "+n+"."});
        } else events.push({frame:f.frame,type:"Vehicle exit",note:obj.description+" moved outside the gate."});
      }
      if(side)sides.set(obj.track,{side,t:f.second});
    }
  }
  return events;
}
function retainSamples(frames,threshold){
  let kept=-Infinity;
  return frames.map(f=>{
    const reason=f.change===null?"First frame":f.change>=threshold?"Motion threshold":f.second-kept>=5?"5 s refresh":"Below threshold";
    const selected=reason!=="Below threshold";
    if(selected)kept=f.second;
    return {selected,reason};
  });
}
function clipSummary(samples) {
  const hits = samples.filter(sample => sample.detections.length);
  if (!hits.length) return "YOLO recorded no supported detections across "+samples.length+" checked samples.";
  const labels = [...new Set(hits.flatMap(sample=>sample.detections.map(box=>box.label)))].sort();
  const range = hits.length === 1 ? "at second "+hits[0].second :
    "from second "+hits[0].second+" through second "+hits.at(-1).second;
  return "YOLO recorded "+labels.join(", ")+" in "+hits.length+" of "+samples.length+" checked samples, "+range+".";
}
if(typeof module!=="undefined" && module.exports)module.exports={dayEvents,retainSamples,clipSummary};
