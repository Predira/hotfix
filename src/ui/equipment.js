// Painted floor equipment and event-by-event route overlay for the puzzle desk.
const TAU=Math.PI*2;
function disc(c,x,y,r,fill) {
  c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}
function ring(c,x,y,r,stroke,width=2) {
  c.strokeStyle=stroke;c.lineWidth=width;c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
}
export function equipmentTile(c,kind,x,y,size) {
  c.save();
  c.translate(x,y);
  c.scale(size/100,size/100);
  c.lineCap='round';
  if(kind==='laser') {
    c.fillStyle='#ffdad2';c.fillRect(-47,-47,94,94);
    c.fillStyle='#8c302c';
    for (const x of [-45,33]) c.fillRect(x,-30,12,60);
    for(const dy of [-18,0,18]){
      c.fillStyle='#d82727';c.fillRect(-38,dy-5,76,10);
      c.fillStyle='#fff5ef';c.fillRect(-38,dy-1,76,2);
    }
  } else if (kind==='portal'){
    disc(c,0,0,42,'#4e367e');ring(c,0,0,36,'#aa8ae7',6);
    ring(c,0,0,25,'#eee6ff',4);ring(c,0,0,14,'#b390f3',5);
    c.setLineDash([12,18]);ring(c,0,0,39,'#f3edff',5);
  } else {
    disc(c,0,0,43,'#e89b41');
    ring(c,0,0,42,'#a54917',3);
    disc(c,0,0,35,'#ffcb78');
    c.strokeStyle='#7d3514';c.lineWidth=8;
    c.beginPath();c.arc(0,0,23,Math.PI*.52,TAU+.02);c.stroke();
    c.fillStyle='#7d3514';
    c.beginPath();c.moveTo(6,-6);c.lineTo(39,-6);c.lineTo(23,15);c.fill();
  }
  c.restore();
}

export function paintExit(c,x,y,s,locked) {
  c.save();
  c.translate(x,y);c.scale(s/100,s/100);
  c.fillStyle=locked?'#d9d4c3':'#72cb96';
  c.beginPath();c.roundRect(-47,-47,94,94,8);c.fill();
  c.strokeStyle=locked?'#79664b':'#177346';
  c.lineWidth=3.5;c.setLineDash([8,6]);c.strokeRect(-42,-42,84,84);c.setLineDash([]);
  c.strokeStyle=locked?'#65593e':'#135634';c.lineWidth=8;c.lineCap='round';c.lineJoin='round';
  if(locked){
    c.beginPath();c.arc(0,-6,12,Math.PI,0);c.stroke();c.strokeRect(-18,-5,36,26);
  }else{
    c.beginPath();c.moveTo(-20,0);c.lineTo(19,0);c.moveTo(2,-18);c.lineTo(20,0);c.lineTo(2,18);c.stroke();
  }
  c.restore();
}

export function paintBeacon(c,x,y,s){
  c.save();c.translate(x,y);c.scale(s/100,s/100);
  disc(c,0,0,41,'#ffe68a');ring(c,0,0,37,'#946005',3);
  c.rotate(Math.PI/4);c.fillStyle='#ffb21f';c.fillRect(-16,-16,32,32);c.strokeStyle='#633e05';c.lineWidth=5;c.strokeRect(-16,-16,32,32);
  disc(c,0,0,6,'#fff5b0');c.restore();
}

// Draw segments from the event stream: conveyors can turn a corner mid-tick.
// A teleport and a respawn must never draw a line through the intervening wall.
export function route(c, trace, s, ox, oy, {patched=false,muted=false,markers=true}={}) {
  if(!trace?.length)return;
  c.save();
  const point=({x,y})=>[ox+(x+.5)*s,oy+(y+.5)*s];
  const base=patched?'#d54a13':'#556871';
  const labels=new Map();
  c.textAlign='center';c.textBaseline='middle';c.lineCap='round';c.lineJoin='round';
  if(muted)c.globalAlpha=.55;
  for (const [i,frame] of trace.entries()) {
    const color=i<6?base:'#21688b';
    c.lineWidth=Math.max(2,Math.min(4,s*.065));
    c.strokeStyle=color;
    for(const event of frame.events) {
      if(event.robotId!=='r0')continue;
      if(['moved','conveyed','pushed'].includes(event.type)) {
        const [ax,ay]=point(event.from),[bx,by]=point(event.to);
        c.setLineDash(muted?[2,6]:[s*.1,s*.105]);
        c.beginPath();c.moveTo(ax,ay);
        if(event.op==='JUMP'){
          const horizontal=ay===by;
          c.quadraticCurveTo((ax+bx)/2-(horizontal?0:s*.55),(ay+by)/2-(horizontal?s*.55:0),bx,by);
        }else c.lineTo(bx,by);
        c.stroke();c.setLineDash([]);
        if(event.op!=='JUMP' && !muted) {
          c.save();c.translate((ax+bx)/2,(ay+by)/2);c.rotate(Math.atan2(by-ay,bx-ax));
          const u=Math.min(5,s*.095);
          c.beginPath();c.moveTo(-u,-u);c.lineTo(u,0);c.lineTo(-u,u);c.stroke();c.restore();
        }
      }
      if(event.type==='fell') {
        const [x,y]=point(event.from), r=s*.16;
        c.save();c.strokeStyle='#ff5a47';c.lineWidth=3;c.beginPath();c.moveTo(x-r,y-r);c.lineTo(x+r,y+r);c.moveTo(x+r,y-r);c.lineTo(x-r,y+r);c.stroke();c.restore();
      }
    }
    const robot=frame.world.robots[0],key=[robot.x,robot.y,frame.before.cycle].join(',');
    if(!labels.has(key))labels.set(key,{robot,ticks:[],color});
    labels.get(key).ticks.push(frame.tick+1);
  }
  c.restore();
  // Paint markers last so the robot cannot cover a turn or a WAIT at home.
  if(markers)return ()=>paintMarkers(c,labels,s,point);
}

function paintMarkers(c,labels,s,point) {
  c.save();
  c.textAlign='center';c.textBaseline='middle';
  for(const {robot,ticks,color} of labels.values()){
    const [x,y]=point(robot);
    const consecutive=ticks.every((n,i)=>n===ticks[0]+i);
    const label=ticks.length===1 ? String(ticks[0]) : consecutive ? `${ticks[0]}–${ticks.at(-1)}` : ticks.join('·');
    const font=Math.max(8,Math.min(s*.22,12)),h=Math.min(s*.37,font+5);
    c.font=`700 ${font}px "JetBrains Mono",monospace`;
    const w=Math.min(s-2,Math.max(h,c.measureText(label).width+8));
    const at=y+(color==='#21688b'?1:-1)*(s*.5-h/2-1);
    c.fillStyle=color==='#d54a13'?'#ff8b4e':color;
    c.beginPath();c.roundRect(x-w/2,at-h/2,w,h,Math.min(h/2,5));c.fill();
    c.fillStyle=color==='#d54a13'?'#22160b':'#fff';c.fillText(label,x,at+.2,w-3);
  }
  c.restore();
}
