function directionConfig(dir){
 const key=Number(dir);
 return ROUTE_META?.directions?.find(d=>Number(d.key)===key)||ROUTE_META?.directions?.[key]||null;
}
function timetableKeyForDirection(dir){
 const config=directionConfig(dir),key=config?.timetableKey||(Number(dir)?'r':'main');
 const table=TIMETABLE?.[key];
 if(!Array.isArray(table?.times)||table.times.length===0){
  throw new Error('Не найдено расписание для направления '+dir+' маршрута № '+(ROUTE_META?.label||ROUTE_META?.id||'?')+' (ключ: '+key+').');
 }
 return key;
}
function tripPlan(line,dir,row){
 const dirCfg=directionConfig(dir),ttKey=timetableKeyForDirection(dir),table=TIMETABLE[ttKey],list=line.stops.filter(z=>z.dir===dir);
 row=clamp(row,0,table.times.length-1);
 const viaGroup=ROUTE_META?.viaGroup??null,origin=table.times[row],last=list.length-1,via=viaGroup!=null?list.findIndex(z=>z.g===viaGroup):-1;
 const points=[[0,origin]],end=line===LINES[0]&&table.arrivals?table.arrivals[row]:origin+(ROUTE_META?.fallbackDuration??1200);
 const viaKey=dirCfg?.viaKey;if(dir&&via>0&&viaKey&&table[viaKey]&&line===LINES[0])points.push([via,table[viaKey][row]]);
 points.push([last,end]);
 const times={};
 for(let k=1;k<points.length;k++){
  const [f,t]=points[k-1],[to,eta]=points[k];
  let weight=0,remain=eta-t,clock=t;
  for(let i=f;i<to;i++){weight+=list[i].gap+175;if(i+1<last)remain-=list[i+1].dwell}
  times[list[f].index]=clock;
  for(let i=f;i<to;i++){
   const w=list[i].gap+175,run=Math.round(w*remain/weight);
   clock+=run+(i+1<last?list[i+1].dwell:0);remain-=run;weight-=w;
   times[list[i+1].index]=clock
  }
 }
 return {times,origin,dir,row}
}
function voltage(line,s){s=mod(s,line.len);return !line.wire.some(([a,b])=>s>=a&&s<b)}
function postAt(x){return x[0]}
function limit(line,s){
 const base=s>=0&&s<line.len?s:mod(s,line.len),posts=line.posts;
 return posts[binary(posts,base,postAt)-1]?.[1]??posts.at(-1)?.[1]??60
}
function upcoming(line,s,m,current=60){
 const base=s>=0&&s<line.len?s:mod(s,line.len),a=line.posts,j=binary(a,base,postAt);
 for(let k=0;k<a.length;k++){let [p,v]=a[(j+k)%a.length];if(v<current)return [v,mod(p-base,line.len)]}
 return [60,Infinity]
}
function headway(t,we=false){return SERVICE.headways.filter(x=>x[0]<=mod(t/3600,24)).at(-1)[we?2:1]}
function demand(z,t,we,wait=1,scale=1){
 const h=Math.min(13,interval(ROUTE_META?.directions?.[z.dir]?.timetableKey||(z.dir?'r':'main'),t,we)),selfId=String(ROUTE_META?.otherRoutesHeadwayFilter??ROUTE_META?.id??''),others=z.lines.filter(x=>x!==selfId).reduce((sum,r)=>sum+SERVICE.otherHeadway/interval(r,t,we),0);
 const share=1/(1+others*h/SERVICE.otherHeadway),time=SERVICE.profile[Math.floor(mod(t/3600,24))];
 const frac=we?(.65+.35*time)*SERVICE.weekend:time;
 return z.on*(z.g===1||z.g===2||z.g===16?.79:1)*share*frac*h*(1+Math.max(0,time-1)*.84)*(/Метро|МЦД|вокзал/.test(z.name)?1.16:1)/(60*SERVICE.profile.reduce((a,b)=>a+b,0))*wait*scale*SERVICE.demandScale
}
function brakeAccel(m,n,em=false){return (em?3.13:1.84)*m.mass/(m.mass+.07*n)}
function dynamics(v,a,dt,m,count,step,em,weather,sand,powered=true,slope=0,bend=0,levels=SERVICE.step,anarchy=false){
 let mass=m.mass+.07*count,grip=[2.15,1.62,1.34,1.07][weather]+(sand?.48:0);
 let roll=.019+.00015*v*v+bend*.032+slope*9.81;
 let traction=step>0&&powered?Math.min(m.mass*(anarchy?2.8:1.6),m.power*(anarchy?2.6:1.19)/Math.max(1,v))/mass*levels[step]:0;
 let request=step<0?-brakeAccel(m,count)*levels[-step]:traction;
 let cmd=em?-2*brakeAccel(m,count,true)*Math.min(1,.62+grip*.19):(step<0?2:1)*clamp(request,-grip,grip)-roll;
 if(!step&&v<=0&&cmd<0&&!em)cmd=0;
 // Cut motor torque before building service braking. Never continue accelerating on a brake request.
 if(step<0&&a>0)a=0;
 if(v===0&&(!powered||step<=0))return [0,0,false];
 let acc=em?cmd:a+clamp(cmd-a,(step<0?-3:-1.5)*dt,(a< -1.5?3:1.5)*dt);
 let nv=clamp(v+acc*dt,0,anarchy?220/3.6:75/3.6);
 return [nv,nv===0?0:acc,Math.abs(request)>grip+.005]
}
function stoppingDistance(g,notch=-4){
 let v=g.v,a=g.a,d=0;
 const dt=1/30,slope=g.grade(),bend=+(g.lim<=35);
 for(let i=0;i<2400&&v>.01;i++){
  const u=v;
  [v,a]=dynamics(v,a,dt,g.m,g.brakeLoad(),notch,g.em,g.o.weather,g.sand,g.power,slope,bend,g.stepScale);
  d+=(v+u)*dt/2
 }
 return d
}
function parts(G,m,s,isMe,ai=null){
 const point=x=>isMe?G.position(s-x):ai?tramPoint(G,ai,s-x):G.line.track.at(s-x);
 if(m.sections.length===2){
  let a=point(m.bogies[0]),b=point(m.bogies[1]),angle=Math.atan2(a[1]-b[1],a[0]-b[0]);
  return [[a[0]+Math.cos(angle)*m.bogies[0],a[1]+Math.sin(angle)*m.bogies[0],angle,m.length]]
 }
 let mid=point(m.bogies[1]),d=point(m.bogies[1]-1),e=point(m.bogies[1]+1),angle=Math.atan2(d[1]-e[1],d[0]-e[0]);
 let pivot=x=>[mid[0]+(m.bogies[1]-x)*Math.cos(angle),mid[1]+(m.bogies[1]-x)*Math.sin(angle)];
 let j=pivot(m.sections[1]),k=pivot(m.sections[2]),a=point(m.bogies[0]),b=point(m.bogies[2]),x=Math.atan2(a[1]-j[1],a[0]-j[0]),y=Math.atan2(k[1]-b[1],k[0]-b[0]);
 return [[j[0]+Math.cos(x)*m.sections[1],j[1]+Math.sin(x)*m.sections[1],x,m.sections[1]],[...j,angle,m.sections[2]-m.sections[1]],[...k,y,m.length-m.sections[2]]]
}
function zpoint(h,off,y){return [h[0]-off*Math.cos(h[2])-y*Math.sin(h[2]),h[1]-off*Math.sin(h[2])+y*Math.cos(h[2]),h[2]]}
function inTram(parts,m,x,y){let i=clamp(binary(m.sections,x)-1,0,parts.length-1);return zpoint(parts[i],x-m.sections[i],y)}

// Waiting coordinates stay fixed to the platform, independent of how accurately the driver stopped.
// Build the swept envelope of both cars in the stopping zone, including end overhang.
function sideEnvelope(g,z){
 if(z.edge)return z.edge;
 const line=g.line.track,L=z.length/2,edge=new Float32Array(z.length+1).fill(1.59);
 if(z.roadside)edge.fill(z.sidewalk-.91);
 else{
  for(const m of FLEET)for(let ds=-8;ds<=8;ds+=.75){
   const h=parts(g,m,z.s+ds+m.length/2,false);
   for(let j=0;j<=z.length;j++){
    const p=line.at(z.s-L+j,0,true);
    for(const q of h){
     const x=p[0]-q[0],y=p[1]-q[1],t=Math.cos(q[2]),u=Math.sin(q[2]),al=x*t+y*u;
     if(al>1.3||al< -q[3]-1.3)continue;
     edge[j]=Math.max(edge[j],(1.53+x*u-y*t)/Math.max(.7,Math.cos(q[2]-p[2])))
    }
   }
  }
  for(let i=1;i<edge.length;i++)edge[i]=Math.max(edge[i],edge[i-1]-.08);
  for(let i=edge.length-2;i>=0;i--)edge[i]=Math.max(edge[i],edge[i+1]-.08)
 }
 return z.edge=edge
}
// One path for each landing, including curved platforms. Walk along its
// spine before continuing onto a pavement. No chord through a traffic lane.
function spine(g,z,x,r=.5){
 const i=clamp(x,z.lo,z.hi)-z.lo,j=Math.floor(i),y=mix(z.land[j],z.land[Math.min(j+1,z.land.length-1)],i-j)+r*z.width;
 return g.line.track.at(z.s+x,y,true)
}
// Standing places are physical positions. The queue may be longer than the
// platform, but only people with a free place can approach a door.
function standing(z,g){
 if(z.places)return z.places;
 const slots=[],rows=Math.max(1,Math.floor((z.width-.9)/1.07)+1);
 const count=Math.floor((z.hi-z.lo-1.6)/1.16)+1;
 for(let j=0;j<rows;j++)for(let i=0;i<count;i++){
  const r=rows===1?.5:mix(.49/z.width,1-.49/z.width,j/(rows-1));
  const f=(i+.18+.21*(j%2))/(count-.4),q=spine(g,z,mix(z.lo+.72,z.hi-.72,f),r);
  if(slots.every(s=>distance(s.q,q)>1.045))slots.push({q,f,r})
 }
 // Spread arrivals first along the whole platform, then between neighbours.
 const ordered=[],scores=slots.map((_,i)=>i===Math.floor(count*.33)?1:0);
 while(slots.length){
  const k=scores.indexOf(Math.max(...scores)),s=slots.splice(k,1)[0];scores.splice(k,1);
  ordered.push(s);
  for(let i=0;i<slots.length;i++){
   const d=distance(slots[i].q,s.q);
   scores[i]=ordered.length===1?d:Math.min(d,scores[i])
  }
 }
 return z.places=ordered
}
function assignPlaces(g,z,queue,extra=[]){
 if(!z.land)return;
 const places=standing(z,g),used=new Set();
 const reserve=p=>{if(p.platformId===z.id&&p.place!=null)used.add(p.place)};
 for(const p of queue)reserve(p);
 for(const p of extra)reserve(p);
 for(const t of g.other)if(t.next===z&&t.state==='dwell')for(const w of t.walk)if(!w.out&&t.total-t.dwell<w.start+1)reserve(w.p);
 for(const w of g.walk)if(w.platform===z&&(w.type==='return'||w.type==='in'&&w.u*w.path.len<1.1))reserve(w.p);
 let i=0;
 for(const p of queue){
  if(p.platformId===z.id&&p.place!=null)continue;
  while(used.has(i))i++;
  if(i>=places.length)break;
  p.place=i;p.platformId=z.id;p.f=places[i].f;p.row=places[i].r;i++
 }
}
function queuePoint(g,p,z=g.stop){
 if(!z.land)return g.line.track.at(z.s,2.4,true);
 return spine(g,z,mix(z.lo+.72,z.hi-.72,p.f),p.row??.5)
}
function leavePlatform(g,z,p,street){
 const choices=JUNCTIONS.footways[z.id===22567&&g.line===LINES[2]?"22567.loop":z.id];
 if(!choices?.length)return new Path([street,...z.walk]);
 const x=mix(z.lo+.72,z.hi-.72,p.f),serial=g.alightSerial=(g.alightSerial||0)+1;
 const exit=choices.length===1?choices[0]:choices.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b);
 const branch=serial%exit.paths.length,walk=exit.paths[branch],lane=serial%3-1;
 p.flow=z.width>1.91?serial%2:0;
 const r=z.width>1.91?(serial%2?.27:.73):.5,pts=[street];
 const add=q=>{if(distance(q,pts.at(-1))>.005)pts.push(q.slice(0,2))};
 const sign=Math.sign(exit.x-x);
 for(let i=x+sign;Math.abs(i-x)<Math.abs(exit.x-x);i+=sign)add(spine(g,z,i,r));
 add(spine(g,z,exit.x,r));
 const angle=Math.atan2(walk[0][1]-exit.start[1],walk[0][0]-exit.start[0]);
 const shift=q=>[q[0]-lane*.92*Math.sin(angle),q[1]+lane*.92*Math.cos(angle)];
 if(exit.cross)add(shift(exit.start));
 const before=pts.length-1;
 if(exit.cross)add(shift(walk[0]));
 const after=pts.length-1;
 for(const q of walk)add(q);
 const path=new Path(pts);
 path.waitAt=path.d[before];path.clearAt=path.d[after];path.access=exit;path.lane=lane;path.branch=branch;
 return path
}
function canCross(g,exit){
 if(exit.k>=0&&!walkAspect(g,exit.k,exit.side))return false;
 for(const [n,s]of exit.lanes){
  const row=g.traffic?.rows.get(n);if(!row)continue;
  for(const car of row.cars){
   const gap=s-car.s-car.hl;
   if(car.s-car.hl<s+1.75&&(gap<1.6||car.v>.2&&gap<car.v*1.6+1.9))return false
  }
 }
 return true
}
function footTraffic(g,dt){
 const active=g.walk.filter(w=>w.type==='away');
 if(!active.length)return;
 const observer=g.position(g.s),byLane=new Map;
 for(const w of active){
  const path=w.exitPath,d=path.len*w.u,exit=path.access;
  const point=walkPosition(w);
  // No timeout on screen, even during a lengthy stop or when walking
  // outside the cab. Continue round a short block on the other pavement path.
  if((d>=path.clearAt+3||distance(point,observer)>200)&&
     !(g.inFrame?g.inFrame(point[0],point[1],6):distance(observer,point)<105)){
   w.u=1;continue
  }
  if(d>=path.len-.002&&exit){
   const next=(path.branch+1)%exit.paths.length;
   const points=exit.paths[path.branch].slice().reverse().concat(exit.paths[next].slice(1));
   const more=w.exitPath=new Path(points);
   more.access=exit;more.branch=next;more.lane=path.lane;
   more.clearAt=more.waitAt=-1;w.entered=true;w.u=0;w.time=more.len/w.speed;
   continue
  }
  let advance=w.speed*dt;
  if(exit?.cross&&!w.entered&&d+advance>=path.waitAt){
   if(canCross(g,exit))w.entered=true;
   else advance=Math.max(0,path.waitAt-d)
  }
  if(exit){
   const group=d>path.clearAt+1?'walk'+path.branch+':'+(path.clearAt<0):
    d<path.waitAt-1.6?'approach'+(w.p.flow??0):'cross'+path.lane;
   const key=exit.start.join(',')+':'+group;
   let line=byLane.get(key);
   if(!line)byLane.set(key,line=[]);
   line.push({w,d,advance,progress:d-path.waitAt});
  }else w.u=Math.min(.999999,w.u+advance/path.len)
 }
 for(const line of byLane.values()){
  line.sort((a,b)=>b.progress-a.progress);
  let front=Infinity;
  for(const {w,d,advance,progress} of line){
   const path=w.exitPath;
   let step=Math.max(0,Math.min(advance,front-progress-.98));
   if(d+step>path.len-.001)step=Math.max(0,path.len-d-.001);
   front=progress+step;w.u=(d+step)/path.len;w.moving=step>0
  }
 }
}
function landAtDoor(g,z,gate,p,outgoing=false){
 if(!z.land)return [queuePoint(g,p,z)];
 let projected=0,best=Infinity;
 for(let i=z.lo;i<=z.hi;i++){
  const q=g.line.track.at(z.s+i,1.52,true),d=distance(gate,q);
  if(d<best){best=d;projected=i+(gate[0]-q[0])*Math.cos(q[2])+(gate[1]-q[1])*Math.sin(q[2])}
 }
 const x=clamp(projected,z.lo+.55,z.hi-.55);
 const frac=clamp((x-z.lo-.72)/(z.hi-z.lo-1.44),0,1);
 if(outgoing){p.f=frac;p.row=.4+p.from*.2;p.place=null}
 const u=mix(z.lo+.72,z.hi-.72,p.f),route=[queuePoint(g,p,z)];
 if(!outgoing&&Math.abs(u-x)>.7){
  const sign=Math.sign(x-u);
  for(let t=u+sign;Math.abs(t-u)<Math.abs(x-u);t+=sign)route.push(spine(g,z,t,.45));
  route.push(spine(g,z,x,.45))
 }
 return route
}
function walkPosition(w){
 if(w.type==='away'){
  return w.exitPath.at(Math.min(w.exitPath.len,w.u*w.exitPath.len),0,true)
 }
 return w.path.at(Math.min(w.path.len,w.u*w.path.len),0,true)
}
