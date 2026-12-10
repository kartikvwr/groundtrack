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
console.log(checks+" investigator checks passed.");
