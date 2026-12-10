const assert=require("node:assert/strict");
const I=require("./investigator.js");
global.dayEvents=require("./field.js").dayEvents;
const day=require("../dataset/day.json"),model=I.languageModel(require("./language.json"));
const source=variant=>I.dayCase(day,variant);
let checks=0;
function check(question,db,pattern,ids){
  const a=I.answer(question,db,model);
  assert.match(a.title+" "+a.body,pattern,question);
  assert.ok(a.refs.every(f=>db.frames.includes(f)));
  if(ids)assert.deepEqual(a.refs.map(f=>f.id),ids,question);
  checks++;return a;
}
const pairs=["D017","D018","D026","D027"];
for(const q of ["Did the same blue truck enter twice?","Could the afternoon pickup have been the one from the morning?","Are these two different vehicles?","How many blue trucks were there?"]){
  check(q,source("linked"),/same truck/,pairs);check(q,source("unlinked"),/Identity unresolved/,pairs);check(q,source("different"),/different trucks/,pairs);
}
const d=source("linked");
check("Where was the truck last seen before its second entry?",d,/13:59:55/,["D026"]);
check("What did the truck do at 14:00?",d,/gate entry at 14:00/,["D026","D027"]);
check("How many entered before 10 am?",d,/1 recorded entry/,["D017","D018"]);
check("What happened between 9 am and 11 am?",d,/2 recorded events/);
check("Why was the midnight dwell alert raised?",d,/One minute/,day.slice(0,7).map(f=>f.frame));
check("When did vehicles leave?",d,/2 recorded exits/);
check("Which objects are visible in D027?",d,/Blue Ford/,["D027"]);
check("Who owns the truck?",d,/unverified/);
check("How many people entered?",d,/unverified/);
check("What happened to the red pickup?",d,/unverified/);
check("Who won the football match?",d,/unverified/);
const uncertain=source("unlinked");for(const f of uncertain.frames)for(const o of f.objects)o.description="Identical blue Ford F-150";
check("Is it the same vehicle?",uncertain,/Identity unresolved/);
const field=require("./field-data.json"),det=require("./yolo-results.json").clips;
const real=I.realClip(field.clips[1],det.people);
check("What did YOLO detect at second 7?",real,/person/,["people·07"]);
check("Was that blue Ford in this street clip?",real,/unverified/);
const upload=I.uploadedClip({samples:[
  {second:0,detections:[]},
  {second:1,detections:[{label:"person",score:.95,box:[.1,.2,.3,.7]}]},
  {second:2,detections:[{label:"truck",score:.8,box:[.2,.4,.5,.7]}]},
  {second:3,detections:[{label:"truck",score:.85,box:[.2,.4,.5,.7]},{label:"person",score:.85,box:[.3,.2,.4,.6]}]}
].map(sample=>({...sample,image:"frame-"+sample.second})),stopped:true,limited:false});
assert.equal(upload.frames[1].src,"frame-1");
assert.deepEqual(upload.frames[1].objects[0].box,[.1,.2,.3,.7]);
check("When did a person or a truck appear?",upload,/Person detected in 2 frames[\s\S]+Truck detected in 2 frames/,["Upload · F002","Upload · F003","Upload · F004"]);
check("When did a person first appear?",upload,/first detected at 00:00:01/,["Upload · F002"]);
check("When was a truck last seen?",upload,/last detected at 00:00:03/,["Upload · F004"]);
check("When did a person and a truck appear in the same frame?",upload,/Detected together/,["Upload · F004"]);
check("Did a truck appear at 00:02?",upload,/detected in 1 frame/,["Upload · F003"]);
check("What was detected at 00:00:02?",upload,/Truck detected in 1 frame/,["Upload · F003"]);
check("Did a truck appear before 2 seconds?",upload,/No matching detections/,["Upload · F001","Upload · F002"]);
check("Did any person appear between 2 and 3 seconds?",upload,/detected in 1 frame/,["Upload · F004"]);
check("Did any person appear in the first 2 seconds?",upload,/detected in 1 frame/,["Upload · F002"]);
check("What did YOLO detect at second 18?",upload,/before analysis stopped/,[]);
check("Was it the same truck?",upload,/unverified/,[]);
for(const query of ["Which frames contain no person?", "Show frames without any pedestrians", "When was a person not detected?", "Which frames don't show people?", "When did the camera not see a person?", "Which frames were missing a person?", "Where was there not a person?"]){
  check(query,upload,/No person detection/i,["Upload · F001","Upload · F003"]);
}
check("No person at 00:02?",upload,/00:00:02/,["Upload · F003"]);
check("No person at 00:01?",upload,/every checked frame/i,[]);
check("Which frames contain no person after 8 seconds?",upload,/No samples/,[]);
check("Which frames show a truck but no person?",upload,/rephrase/i,[]);
check("When did the person not enter the gate?",upload,/unverified/i,[]);
check("Show frames without a person at second 7",real,/every checked frame/i,[]);
check("Which frames contain no person at 00:00:00?",d,/every checked frame/i,[]);
const seconds = Array.from({length:10},(_,second)=>({second,image:"fixture",detections:[{label:"person",score:.9,box:[0,0,1,1]}]}));
const ten = I.uploadedClip({samples:seconds,duration:9.6});
const frameIds = (...times) => times.map(second=>ten.frames[second].id);
for (const query of ["What happened during the last 5 seconds?", "Which people appeared in the final 5s?"]) {
  check(query,ten,/5 matching frames/i,frameIds(5,6,7,8,9));
}
for (const query of ["What was detected from 2s to 5s?", "Which objects appeared in seconds 2-5?",
                     "Show people between 00:02 and 00:05", "Show people from second 2 through second 5"]) {
  check(query,ten,/4 matching frames/i,frameIds(2,3,4,5));
}
check("When was a person last seen in the first 5s?",ten,/last detected/,frameIds(4));
check("Was a person visible at 00:00:07?",ten,/1 frame/,frameIds(7));
check("Which frames contain no person during the last 3 seconds?",{...upload,duration:4},/no person detection/i,["Upload · F003"]);
check("Who was visible during the last 2 seconds?",{...ten,duration:70,limited:true},/no samples/i,[]);
check("What did YOLO detect during the last 2 seconds?",upload,/end of the source clip is unknown/i,[]);
for(const time of ["at 00:00:07.5","at 2.5s","from 5s to 2s","at 00:65","at 1:02:99","before two minutes",
                   "from 2s to 5s or at 9s","during the last few seconds","at -3s","at noon","around 7 seconds","after 2s and before 5s"]) {
  check("What did YOLO detect "+time+"?",ten,/clarify the time window/i,[]);
}
check("What was detected at 00:07.5?",real,/clarify the time window/i,[]);
console.log(checks+" investigator checks passed.");
