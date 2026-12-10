const assert=require('node:assert/strict');
const {dayEvents,retainSamples,clipSummary}=require('./field.js');
const {clips,day}=require('./field-data.json');
assert.equal(day.length,40);
assert.equal(Date.parse(day.at(-1).time)-Date.parse(day[0].time),86400000);
assert.equal(new Set(day.map(f=>f.frame)).size,40);
assert.deepEqual(dayEvents(day).map(e=>[e.type,day.find(f=>f.frame===e.frame).time.slice(11,19)]),[
  ['Dwell alert','00:01:00'],['Vehicle entry','09:00:00'],['Vehicle exit','09:01:00'],
  ['Return visit','14:00:00'],['Vehicle exit','14:01:00']]);
assert.equal(dayEvents(day.filter(f=>f.second!==30)).some(e=>e.type==='Dwell alert'),false);
assert.equal(dayEvents(day.filter(f=>f.second<50400)).some(e=>e.type==='Return visit'),false);
for(const c of clips){
  assert.deepEqual(c.frames.map(f=>f.second),Array.from({length:15},(_,i)=>i));
  let last=0;
  const selected=retainSamples(c.frames,10);
  selected.forEach((item,i)=>{assert.ok(i-last<=5);if(item.selected)last=i;});
  assert.equal(selected.filter(f=>f.selected).length,c.id==='cars'?8:12);
}
console.log('Verified 30 real samples, refresh policy, two entries, two exits, dwell alert and gap rejection.');
const labels = require("../dataset/person-presence.json");
const predictions = require("./yolo-results.json").clips;
const presence = {tp:0,fp:0,tn:0,fn:0,unclear:0};
for (const [id,truth] of Object.entries(labels.clips)) {
  for (const [i,expected] of truth.entries()) {
    if (expected === null) { presence.unclear++; continue; }
    const boxes = predictions[id].baseline[labels.seconds[i]];
    const found = boxes.some(box=>box.label==="person");
    const outcome = expected ? (found?"tp":"fn") : (found?"fp":"tn");
    presence[outcome]++;
  }
}
console.log("Frame-level person presence against visual labels", presence);
assert.deepEqual(presence,{tp:8,fp:0,tn:5,fn:0,unclear:3});
assert.match(clipSummary([{second:0,detections:[]}]),/no supported detections/);
assert.match(clipSummary([{second:2,detections:[{label:"car"}]}]),/car in 1 of 1 checked samples, at second 2/);
