const assert = require('node:assert/strict');
const Engine=require('./engine.js'), patrols=require('./pixel-tests.json'), truth=require('./truth.json');
for(const p of patrols) for(const f of p.frames) f.obs=Engine.detect(Buffer.from(f.raw,'base64'),256,144);
const records=[];
for(const delay of Engine.delays){
  for(const policy of ['screen','latest','aligned']){
    const r=Engine.metrics(patrols,truth,delay,policy);
    records.push({delay,policy,...r});
    if(policy==='aligned'){
      assert.equal(r.confirmed,delay<=3?91:0);
      assert.equal(r.matched,delay<=3?6:0);
      assert.equal(r.walkwayTotal,delay<=3?1:0);
      if(delay<=3) assert.ok(r.decisions.every(x=>x===delay));
    }
  }
}
for(const p of patrols){
  const r=Engine.run(p.frames,0);
  assert.deepEqual(r.events.filter(e=>e.type==='entry').map(e=>e.t),truth[p.id]);
  assert.equal(r.events.filter(e=>e.type==='walkway').length,p.id==='p06'?1:0);
  assert.equal(r.events.filter(e=>e.type==='exit').length,['p03','p05'].includes(p.id)?1:0);
  assert.equal(r.rows.length,13);
}
for (const [hour,expectedAlert] of [['05',true],['06',false],['19',false],['20',true]]) {
  const frames=patrols[1].frames.map(f=>({...f,timestamp:f.timestamp.replace('T22:','T'+hour+':')}));
  assert.equal(Engine.run(frames,0).events.find(e=>e.type==='entry').alert,expectedAlert);
}
assert.equal(Engine.run(patrols[1].frames,3).rows.filter(r=>r.verified).length,13);
assert.equal(records[0].patrolsCorrect,5);
// Two-dimensional positions in metres. The fixture camera is fixed over the origin.
const probe = points => points.map((point,i)=>({
  timestamp:new Date(Date.UTC(2026,11,9,16,30,i)).toISOString(),
  camera_x_m:0, camera_y_m:0, pixels_per_metre:8,
  obs:{truck:point && point.map(m=>m*8)}
}));
function crossings(points){
  return Engine.run(probe(points),0).events.map(event=>event.type);
}
assert.deepEqual(crossings([[-1,5],[1,0]]),[],"diagonal cuts the fence outside the gate");
assert.deepEqual(crossings([[1,0],[-1,5]]),[]);
assert.deepEqual(crossings([[-3,-2],[1,3]]),["entry"],"intersection inside even though endpoint is outside");
assert.deepEqual(crossings([[1,3],[-3,-2]]),["exit"]);
assert.deepEqual(crossings([[-1,2],[1,2]]),["entry"],"edge of opening is included");
assert.deepEqual(crossings([[-1,0],[0,0],[0,0],[1,0]]),["entry"]);
assert.deepEqual(crossings([[-1,0],[0,3],[1,0]]),[]);
assert.deepEqual(crossings([[-1,0],[0,0],[-1,0]]),[]);
assert.deepEqual(crossings([[-1,0],[.08,0],[-.05,0],[.1,0],[1,0]]),["entry"]);
assert.deepEqual(crossings([[-1,0],null,[1,0]]),[]);
const gap=probe([[-1,0],null,[1,0]]).filter(f=>f.obs.truck);
assert.equal(Engine.run(gap,0).events.length,0);
function score(points,labels,delay,policy){
  const measured=Engine.metrics([{id:"probe",frames:probe(points),schedule:{start:"2026-12-09T16:30:00Z",end:"2026-12-09T16:30:01Z",intervalSeconds:1}}],{probe:labels},delay,policy);
  return [measured.patrolsCorrect,measured.patrolsIncorrect,measured.patrolsUnverified];
}
assert.deepEqual(score([[-2,0],[-2,0]],[],1,"latest"),[0,0,1],"partial zero-count cannot pass");
assert.deepEqual(score([[-2,0],[-2,0]],[],0,"aligned"),[1,0,0]);
assert.deepEqual(score([[-2,0],[-2,0]],[1],0,"aligned"),[0,1,0]);
assert.deepEqual(score([[-2,0],[-2,0]],[],4,"aligned"),[0,0,1]);
assert.deepEqual(score([],[],0,"aligned"),[0,0,1]);
assert.equal(Engine.scorePatrol(Engine.run(gap,0).rows,0,0).outcome,"Unverified");
const parked = patrols[0];
for (const frames of [parked.frames.slice(5), parked.frames.slice(0,-5), parked.frames.slice(6,7),
                       parked.frames.filter((_,i)=>i!==6), [...parked.frames.slice(0,12),parked.frames[11]]]) {
  const metric = Engine.metrics([{...parked,frames}],truth,0,"aligned");
  assert.equal(metric.patrolsUnverified,1,"every planned capture must be present exactly once");
}
const trimmed = {...patrols[1],frames:patrols[1].frames.slice(2)};
assert.equal(Engine.metrics([trimmed],truth,0,"aligned").matched,1,"use the scheduled origin for entry timing");
const walkwayFrames = probe([[4,0],[4,1],[5,1]]);
for(const f of walkwayFrames) f.obs.person=[40,8];
assert.equal(Engine.run(walkwayFrames,0).events.filter(e=>e.type==="walkway").length,1);
assert.equal(Engine.run([walkwayFrames[0],walkwayFrames[2]],0).events.length,0,"no movement inferred across a gap");
for(const record of records){
  assert.equal(record.patrolsCorrect+record.patrolsIncorrect+record.patrolsUnverified,patrols.length);
}
require('fs').writeFileSync(__dirname+'/results.json',JSON.stringify(records,null,2));
console.table(records.map(({delay,policy,patrolsCorrect,patrolsIncorrect,patrolsUnverified,matched,confirmed,entryTotal,walkwayTotal,decisions})=>({delay,policy,patrolsCorrect,patrolsIncorrect,patrolsUnverified,matched,confirmed,entryTotal,walkwayTotal,decisions:decisions.join(',')})));
