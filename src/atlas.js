// Render the field record along its measured x-axis. Buildings and the road width
// provide schematic context. No camera image is synthesized for this display.
function drawYard(frame, detail = false) {
  const canvas = document.createElement("canvas");
  const width = 900, height = detail ? 355 : 452;
  canvas.width = width * 1.5;
  canvas.height = height * 1.5;
  canvas.style.aspectRatio = width + " / " + height;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", frame.zone + ", " + frame.time + ". Schematic with " + frame.objects.length + " recorded objects.");
  const g = canvas.getContext("2d");
  g.scale(1.5, 1.5);
  const zoom = detail ? 1.8 : 1;
  const subject = frame.objects.find(o => Number.isFinite(o.x));
  const originX = detail ? subject?.x ?? 0 : 0;
  function at(x,y,z=0) {
    return [width*.49 + ((x-originX)*17-y*13.2)*zoom, height*(detail ? .60 : .61) + ((x-originX)*6.9+y*7.9-z*16)*zoom];
  }
  function path(points,fill,stroke,lineWidth=1) {
    g.beginPath();
    points.forEach((point,i)=>{const [x,y]=at(...point);if(i===0)g.moveTo(x,y);else g.lineTo(x,y);});
    if(fill){g.closePath();g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=lineWidth;g.stroke();}
  }
  const line=(a,b,color,w=1)=>path([a,b],null,color,w);
  function surface(x,y,w,d,z,fill,stroke) {
    path([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],fill,stroke);
  }
  function box(x,y,w,d,z,h,top,front,side,edge) {
    path([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,h],[x,y+d,h]],front,edge);
    path([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,h],[x+w,y,h]],side,edge);
    surface(x,y,w,d,h,top,edge);
  }
  function building(x,y,w,d,h) {
    surface(x+1,y+1,w+.5,d+.3,0,"#1d3340");
    box(x,y,w,d,0,h,"#acc8d2","#4f7386","#36576c","#324f60");
    for(let i=.3;i<w;i+=.68)line([x+i,y,h],[x+i,y+d,h],"#7fa1b0",.85*zoom);
    for(let i=.3;i<d;i+=.7)line([x+w,y+i,.12],[x+w,y+i,h-.1],"#496d80",zoom);
    for(let i=.4;i<w-1.2;i+=2.5){
      box(x+i,y+d+.03,1.65,.10,.1,h*.60,"#a3bdc8","#314f61","#577885");
      for(let j=.42;j<h*.60;j+=.32)line([x+i+.1,y+d+.15,j],[x+i+1.55,y+d+.15,j],"#607f8d",.8*zoom);
    }
    surface(x+.15,y+.15,w-.3,d-.3,h+.04,null,"#deebed");
    for(let i=1;i<w-1.6;i+=3.5)box(x+i,y+d*.3,1.8,.85,h+.04,h+.37,"#d5e3e6","#7d9dab","#587787","#7693a1");
  }
  function fence(x,y0,y1) {
    for(let y=y0;y<=y1;y+=1.5)line([x,y],[x,y,.92],"#9cb7c3",1.7*zoom);
    for(const z of [.35,.8])line([x,y0,z],[x,y1,z],"#7f9ca9",1.15*zoom);
  }
  function tree(x,y,r){
    const [px,py]=at(x,y);g.fillStyle="#263e49";g.beginPath();g.ellipse(px+6*zoom,py+2*zoom,r*1.15*zoom,r*.44*zoom,0,0,Math.PI*2);g.fill();
    line([x,y,0],[x,y,1.2],"#6b8b95",2*zoom);
    const crown=[[0,-1.15],[.8,-.65],[1,.03],[.58,.38],[-.13,.50],[-.86,.26],[-1,-.4]];
    g.beginPath();crown.forEach(([a,b],i)=>{const xx=px+a*r*zoom,yy=py+(b*r-9)*zoom;i?g.lineTo(xx,yy):g.moveTo(xx,yy);});
    g.closePath();g.fillStyle="#527980";g.fill();g.strokeStyle="#709397";g.stroke();
  }
  function truck(x) {
    for(const dx of [-.96,.63])box(x+dx,.42,.45,.26,.04,.44,"#293a46","#172731","#1a2d36");
    box(x-1.35,-.58,2.7,1.16,.26,.68,"#6baff1","#377eb4","#2d618a","#203f55");
    surface(x-1.16,-.45,.86,.90,.7,"#274e6a","#85bde2");
    box(x-.15,-.51,.95,1.02,.68,1.08,"#9ad0f7","#5d97bc","#305471","#2e5674");
    line([x+1.36,.14,.5],[x+1.36,.48,.5],"#f3e5ba",2*zoom);
  }
  g.fillStyle="#263d4c";g.fillRect(0,0,width,height);
  for(let i=-70;i<70;i+=2){
    line([i,-65],[i,65],"#334f5d");line([-65,i],[65,i],"#334f5d");
  }
  surface(-36,-18,73,11,0,"#486573","#6d8894");
  surface(-10,4.5,33,11,0,"#3e5866","#6a838d");
  surface(-45,-3.5,90,7,0,"#304957","#8398a1");
  for(let i=-42;i<45;i+=3)line([i,0],[i+1.5,0],"#8aa2ad",1.4*zoom);
  for(let i=-27;i<29;i+=1.55){
    line([i,4.65],[i,6.75],"#718995");line([i,-3.6],[i+.28,-4.06],"#647c88");
  }
  // Painted loading aprons keep the building entrances legible at overview scale.
  for(let i=-14;i<15;i+=3){
    surface(i,-7,2.2,2.2,0,null,"#7c96a1");
    line([i+.22,-4.9],[i+1.9,-4.9],"#a5b4b5",1.4*zoom);
  }
  for(const x of [-10,-9.4,-8.8,7.8,8.4,9]){
    line([x,-3.85],[x,-5.4],"#91a6ac",2.4*zoom);
  }
  for(let i=-17;i<-7;i+=2.6)tree(i,-13,10+(i%3));
  building(-13,-15,13,7.5,3.7);building(4,-16,9,6,2.7);
  fence(0,-8,-3.5);
  for(const y of [-3.5,3.5]){
    box(-.2,y-.19,.4,.38,0,.83,"#f4cb99","#be8b64","#795f4d");
  }
  if(frame.zone==="Main gate"){
    g.setLineDash([6*zoom,5*zoom]);line([0,-3.5],[0,3.5],"#e3a16f",1.8*zoom);g.setLineDash([]);
  }
  for(const obj of frame.objects){
    if(!Number.isFinite(obj.x))continue;
    const [px,py]=at(obj.x,0);g.beginPath();g.ellipse(px,py,37*zoom,16*zoom,.035,0,Math.PI*2);g.fillStyle="#f49b532a";g.fill();g.strokeStyle="#ff9c5f";g.lineWidth=1.8*zoom;g.stroke();
    if(obj.kind==="truck")truck(obj.x);
    else {line([obj.x,0,.1],[obj.x,0,.72],"#e89a69",4*zoom);const [x,y]=at(obj.x,0,.9);g.beginPath();g.arc(x,y,3.5*zoom,0,Math.PI*2);g.fillStyle="#f0c7a7";g.fill();}
  }
  fence(0,3.55,9.55);building(-8,9,4.1,3.0,1.65);
  for(let x=10;x<23;x+=3)tree(x,9.4,12);
  if(subject){
    const [x,y]=at(subject.x,0,.95),label=subject.track||subject.kind;
    const xx=x+39*zoom,yy=y-36*zoom;
    g.beginPath();g.moveTo(x+10*zoom,y-4*zoom);g.lineTo(xx,yy);g.lineTo(xx+12*zoom,yy);
    g.strokeStyle="#ffc394";g.lineWidth=1.3*zoom;g.stroke();
    g.font="600 "+(detail?20:19)+"px Menlo, monospace";
    const labelW=g.measureText(label).width+20;
    g.fillStyle="#fabb8a";g.fillRect(xx+11*zoom,yy-14,labelW,27);
    g.fillStyle="#222d33";g.fillText(label,xx+11*zoom+10,yy+6);
  }
  return canvas;
}
