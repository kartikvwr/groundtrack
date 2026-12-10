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
require('fs').writeFileSync(__dirname+'/results.json',JSON.stringify(records,null,2));
console.table(records.map(({delay,policy,patrolsCorrect,matched,confirmed,entryTotal,walkwayTotal,decisions})=>({delay,policy,patrolsCorrect,matched,confirmed,entryTotal,walkwayTotal,decisions:decisions.join(',')})));
