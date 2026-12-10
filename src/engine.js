"use strict";
const Engine = (() => {
  const waitLimit = 3;
  const delays = [0, 1, 2, 4];
  // All seven labeled missions were scheduled independently of the received frames.
  const benchmarkWindow = Object.freeze({
    start: "2026-12-09T22:00:00+05:30",
    end: "2026-12-09T22:00:12+05:30",
    intervalSeconds: 1
  });
  function detect(rgba, width, height) {
    const boxes = {truck: null, person: null};
    for (let i = 0; i < rgba.length; i += 4) {
      let kind;
      if (rgba[i] === 35 && rgba[i+1] === 88 && rgba[i+2] === 174) kind = "truck";
      else if (rgba[i] === 191 && rgba[i+1] === 77 && rgba[i+2] === 32) kind = "person";
      else continue;
      const x = (i / 4) % width, y = Math.floor(i / 4 / width);
      const b = boxes[kind] ??= [x,y,x,y];
      b[0] = Math.min(b[0],x); b[1] = Math.min(b[1],y);
      b[2] = Math.max(b[2],x); b[3] = Math.max(b[3],y);
    }
    const point = b => b && [(b[0]+b[2])/2-width/2, (b[1]+b[3])/2-height/2];
    return {truck:point(boxes.truck), person:point(boxes.person)};
  }
  function project(point, packet) {
    return point && [packet.camera_x_m + point[0]/packet.pixels_per_metre,
                     packet.camera_y_m + point[1]/packet.pixels_per_metre];
  }
  const walkway = p => p && p[0] >= 4 && p[0] <= 8 && Math.abs(p[1]) <= 2;
  // The benchmark records one sample per second at eight pixels per metre.
  const sideTolerance = 0.125;
  function run(frames, delay, policy = "aligned") {
    if (!frames.length) return {rows:[],events:[],end:0};
    const start = Date.parse(frames[0].timestamp);
    const capture = f => (Date.parse(f.timestamp) - start)/1000;
    const queue = frames.map(f => ({packet:f, arrival:capture(f)+delay}));
    const byTime = new Map(queue.map(item => [item.packet.timestamp,item]));
    const events = [], rows = [];
    let previous = null, lastSide = null, crossedOpening = false, hazard = false, available = -1;
    for (const f of frames) {
      const t = capture(f);
      while (available+1 < queue.length && queue[available+1].arrival <= t) available++;
      const exact = byTime.get(f.timestamp);
      let pose = null, ready = t;
      if (policy === "aligned") {
        if (exact && exact.arrival <= t+waitLimit) {pose=exact.packet; ready=exact.arrival;}
        else ready=t+waitLimit;
      } else if (policy === "latest") pose = available >= 0 ? queue[available].packet : null;
      const onScreen = policy === "screen";
      const canLocate = !!pose || onScreen;
      const vehicle = onScreen ? f.obs.truck?.map(x=>x/f.pixels_per_metre) : pose && project(f.obs.truck,pose);
      const pedestrian = pose && project(f.obs.person,pose);
      const row = {i:rows.length,t,capturedAt:Date.parse(f.timestamp),ready,pose,vehicle,pedestrian,verified:canLocate,events:[]};
      function emit(type, prior) {
        const hourIST = new Date(Date.parse(f.timestamp) + 330*60000).getUTCHours();
        const alert = type === "walkway" || (type === "entry" && (hourIST >= 20 || hourIST < 6));
        const e = {type,t,ready,i:row.i,prior,alert};
        row.events.push(e); events.push(e);
      }
      if (vehicle) {
        const side = Math.sign(vehicle[0]);
        const contiguous = previous?.vehicle && t > previous.t && t - previous.t <= 1;
        if (!contiguous) {
          lastSide = null;
          crossedOpening = false;
        } else {
          const [x0,y0] = previous.vehicle, [x1,y1] = vehicle;
          if (x1 === 0) {
            // An on-line pause is usable only while every contact stays in the opening.
            crossedOpening = Math.abs(y1) <= 2 && (x0 !== 0 || crossedOpening);
          } else if (x0 * x1 < 0) {
            const yAtGate = y0 + (y1-y0) * (-x0 / (x1-x0));
            crossedOpening = Math.abs(yAtGate) <= 2;
          }
        }
        if (Math.abs(vehicle[0]) > sideTolerance) {
          if (lastSide && side !== lastSide.side && crossedOpening) {
            emit(side > 0 ? "entry" : "exit", lastSide.i);
          }
          lastSide = {side,i:row.i};
          crossedOpening = false;
        }
        const moving = contiguous && Math.hypot(vehicle[0]-previous.vehicle[0],vehicle[1]-previous.vehicle[1]) > 0.25;
        const now = Boolean(moving && walkway(vehicle) && walkway(pedestrian));
        if (now && !hazard) emit("walkway",previous.i);
        hazard = now;
      } else { lastSide=null; hazard=false; }
      rows.push(row); previous=row;
    }
    return {rows,events,end:Math.max(...rows.map(r=>r.ready))};
  }
  function scorePatrol(rows, entryCount, expectedCount, schedule = benchmarkWindow) {
    const start = Date.parse(schedule.start);
    const end = Date.parse(schedule.end);
    const step = schedule.intervalSeconds * 1000;
    const expected = (end - start) / step + 1;
    const covered = rows.filter(row => row.verified).length;
    const complete = Number.isSafeInteger(expected) && expected > 0 && step > 0 &&
      rows.length === expected && covered === expected &&
      rows.every((row, i) => row.capturedAt === start + i * step);
    if (!complete) return {covered, outcome:"Unverified"};
    return {covered, outcome:entryCount === expectedCount ? "Correct" : "Incorrect"};
  }
  function metrics(patrols, truth, delay, policy) {
    let patrolsCorrect=0, patrolsIncorrect=0, patrolsUnverified=0, matched=0, confirmed=0, expected=0, entryTotal=0, walkwayTotal=0;
    const decisions=[];
    for (const p of patrols) {
      const out=run(p.frames,delay,policy), target=truth[p.id];
      const entries=out.events.filter(e=>e.type==="entry");
      const schedule = p.schedule || benchmarkWindow;
      const {covered,outcome}=scorePatrol(out.rows,entries.length,target.length,schedule);
      confirmed+=covered; expected+=target.length; entryTotal+=entries.length;
      walkwayTotal+=out.events.filter(e=>e.type==="walkway").length;
      if (outcome==="Unverified") patrolsUnverified++;
      else if (outcome==="Correct") patrolsCorrect++;
      else patrolsIncorrect++;
      for (const entry of entries) {
        const scheduledSecond = (out.rows[entry.i].capturedAt - Date.parse(schedule.start)) / 1000;
        if (target.includes(scheduledSecond)) {
          matched++;
          decisions.push(entry.ready-entry.t);
        }
      }
    }
    return {patrolsCorrect,patrolsIncorrect,patrolsUnverified,matched,expected,confirmed,entryTotal,walkwayTotal,decisions};
  }
  return {detect,project,run,scorePatrol,benchmarkWindow,metrics,delays,waitLimit};
})();
if (typeof module !== "undefined" && module.exports) module.exports=Engine;
