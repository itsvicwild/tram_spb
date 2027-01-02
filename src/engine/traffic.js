function departures(ref){return TIMETABLE[ref]?.times||[]}
function interval(ref,t){const a=departures(ref),i=clamp(binary(a,mod(t-14400,86400)+14400),1,a.length-1);return (a[i]-a[i-1])/60}
function commonPoint(g,car,s=car.s){
 if(s>car.end)return car.exit.at(s-car.end,0,true);
 if(s<car.start){const q=car.entry.at(car.start-s,0,true);q[2]+=Math.PI;return q}
 // Give the inside of the Danilovsky bend room for the tram's end overhang.
 const u=clamp((92-Math.abs(s-7701))/44,0,1);
 if(u>0){
  const at=x=>{const f=clamp((92-Math.abs(x-7701))/44,0,1);return g.line.track.at(x,.78*f*f*(3-2*f),true)};
  const p=at(s),a=at(s-3),b=at(s+3);p[2]=Math.atan2(b[1]-a[1],b[0]-a[0]);return p
 }
 return g.line.track.at(s,0,true)
}
function tramPoint(g,t,s=t.s){
 let at=t.u+(s-t.s);
 if(t.inPath&&at<t.start)return t.inPath.at(t.inPath.len+at-t.start,0,true);
 if(t.outPath&&at>t.end)return t.outPath.at(at-t.end,0,true);
 return g.line.track.at(s,0,true)
}
function posAt(g,c){return c.u>=c.start&&c.u<=c.end+FLEET[c.model].length}
function assignNext(g,c){
 c.next=null;
 let i=binary(g.list,mod(c.u-4,g.gap),z=>z.s);
 for(let k=0;k<g.list.length;k++){
  const z=g.list[(i+k)%g.list.length],u=c.u-4+mod(z.s-c.u+4,g.gap);
  if(u>c.end+2)break;
  if(z.dir===+(c.start>0)&&u>=c.start-.1&&z!==c.previous&&(c.line==='5'||z.lines.includes(c.line))&&(c.line!=='5'||!g.line.yards.some(y=>Math.abs(y-z.s)<1900))){
   c.next=z;c.dest=u+FLEET[c.model].length/2;break
  }
 }
}
Object.assign(Game.prototype,{
 newShared(){
  this.shared=[];this.inflow=[];
  // The mapped entry and exit are still over the same rails for their
  // full simulated lengths. Keep following distances and signals active there.
  for(const [j,[from,to]] of this.line.mixed.entries()){
   const [entry,exit]=JUNCTIONS.drive[this.line===LINES[0]?0:1][j].map(q=>new Path(q));
   const a=from-Math.min(345,entry.len-8),b=to+Math.min(exit.len-9,420);
   const create=(s,v)=>({s,start:a,end:b,v,entry,exit,cruise:6.4+this.rand()*3.2,id:(id=>from<8000&&(id%39===0||id%21===0)?id+2:id)(1+Math.floor(this.rand()*8888)),hold:0});
   this.inflow.push({a,b,create,due:this.age+6});
   let step=this.mission===4?62:89;
   if(this.s>a-4&&this.s<b-35)this.shared.push(create(this.s+32,3.8));
   for(let s=from+60;s<to-14;s+=step){
    if(Math.abs(this.span(s))<54||this.list.some(z=>Math.abs(z.s-s)<23)||this.shared.some(c=>Math.abs(c.s-s)<35))continue;
    this.shared.push(create(s,6))
   }
  }
 },
 roadStep(dt){
  for(const f of this.inflow){
   if(this.age<f.due)continue;
   if(this.shared.some(c=>Math.abs(c.s-f.a)<26)||this.other.some(c=>!c.retired&&Math.abs(c.s-f.a)<48)||Math.abs(this.span(f.a))<55)continue;
   this.shared.push(f.create(f.a,3.7));f.due=this.age+6+this.rand()*6
  }
  this.shared.sort((a,b)=>b.s-a.s);
  let lead;
  for(const car of this.shared){
   car.prev=car.s;
   let gap=Infinity;const sig=this.sigs[binary(this.sigs,car.s,x=>x.s)];
   if(sig&&sig.s<car.end+4&&sig.s>=car.start&&this.signal(sig)!==1&&sig.s>car.s+2.7)gap=sig.s-car.s-3.1;
   if(car.s>=car.start&&car.s<car.end&&car.s<this.s+this.consist&&this.s<car.end+this.m.length)gap=Math.min(gap,this.s-this.m.length-3.25-measureVehicle(car.id)[0]-car.s);
   if(lead&&lead.start===car.start)gap=Math.min(gap,lead.s-car.s-3.8-measureVehicle(lead.id)[0]-measureVehicle(car.id)[0]);
   for(const c of this.other)if(!c.retired&&c.s>car.s&&c.s>car.start-28&&c.s<car.end+44&&car.s<car.end+6)gap=Math.min(gap,c.s-car.s-FLEET[c.model].length-3.25-measureVehicle(car.id)[0]);
   if(this.contacts)gap=Math.min(gap,sharedClearance(this,car));
   let want=Math.min(car.cruise*(this.o.weather>1?.8:1),Math.sqrt(4*Math.max(gap,0)));
   car.v=clamp(car.v+clamp(want-car.v,-3.3*dt,1.8*dt),0,Math.max(gap/dt,0));
   car.s+=car.v*dt;lead=car
  }
  this.shared=this.shared.filter(car=>car.s<car.end)
 },
 spawnOthers(){
  if(this.bay){this.services=[];return}
  const L=this.gap;
  this.addTram=(line,u,start,end,model,inPath,outPath,departure)=>{
   let s=mod(u,L);
   if(Math.abs(this.span(s))<175||this.fault&&Math.abs(this.fault.s-s)<70||this.other.some(c=>Math.abs(mod(s-c.s+L/2,L)-L/2)<58))return false;
   if(this.buildingTimetable)this.shared=this.shared.filter(c=>Math.abs(c.s-s)>=39);
   else if(this.shared.some(c=>Math.abs(c.s-s)<40))return false;
   const c={line,model,u,s,start,end,inPath,outPath,v:6,a:0,run:++this.uid,door:0,dwell:0,state:'run',load:Math.floor(this.rand()*Math.min(83,FLEET[model].nom)),delay:0,departure,walk:[],arrivals:0,exits:0};
   c.retired=!posAt(this,c);
   this.other.push(c);assignNext(this,c);return true
  };
  this.services=[0,1].map(dir=>{const dc=ROUTE_META?.directions?.[dir],tk=dc?.timetableKey||(dir?'r':'main');return {ref:String(ROUTE_META?.id||'64'),start:dir?this.line.turn:0,end:dir?L:this.line.turn,times:departures(tk),left:null,right:null}});
  this.dispatchLog=[];this.backlog=[];this.serviceDate=Math.floor((this.t-14400)/86400);
  this.services.forEach((seg,i)=>{
   seg.index=i;seg.speed=(seg.end-seg.start)/(ROUTE_META?.fallbackDuration??(this.o.track?1200:1380));
   seg.pre=(seg.left?.len||0)/seg.speed;
   seg.post=(seg.end-seg.start+(seg.right?.len||0))/seg.speed;
   seg.cursor=0
  });
  this.buildingTimetable=true;this.dispatchDue(true);this.buildingTimetable=false
 },
 dispatchDue(initial=false){
  const day=Math.floor((this.t-14400)/86400);
  if(day!==this.serviceDate){
   this.serviceDate=day;for(const seg of this.services)seg.cursor=0
  }
  const now=this.t-day*86400;
  for(const seg of this.services){
   while(seg.cursor<seg.times.length&&now>=seg.times[seg.cursor]-seg.pre){
    const n=seg.cursor++,t=seg.times[n];
    if(initial&&now-t>seg.post)continue;
    const key=day+'/'+seg.index+'/'+n;
    if(this.plan.dir===seg.index&&this.plan.origin===t){
     this.dispatchLog.push({key,ref:seg.ref,n,t,player:true});continue
    }
    this.backlog.push({seg,key,n,t:t+day*86400,u:seg.start+Math.max(-seg.pre,(initial?now-t:-seg.pre))*seg.speed})
   }
  }
  for(const job of this.backlog){
   const {seg,key,n,t}=job,{ref,start,end,left,right}=seg;
   if(!initial&&job.retry>this.age)continue;
   job.retry=this.age+1.5;
   const model=Math.min(FLEET.length-1,ref==='5'?+(n%5!==0):+((n+seg.index)%5>1));
   // During a warm start search along the same service, never drop a
   // timetable row just because another tram owns its nominal position.
   const tries=initial?[0,-64,64,-128,128,-192,192,-256,256]:[0];
   for(const delta of tries){
    let u=job.u+delta;if(u<start-(left?.len||0)-.01||u>end+(right?.len||0))continue;
    if(this.addTram(ref,u,start,end,model,left,right,t)){
     const c=this.other.at(-1);c.trip=key;c.sequence=n;c.segment=seg.index;
     if(ref==='5'&&u-start<10){c.u=c.s=start+FLEET[model].length*.5;c.next=null;c.previous=this.list.find(z=>z.dir===seg.index);assignNext(this,c)}
     this.dispatchLog.push({key,ref,n,t,at:this.t,initial});job.sent=true;break
    }
   }
  }
  if(this.backlog.length)this.backlog=this.backlog.filter(j=>!j.sent)
 },
 beginDwell(c){
  let z=c.next,m=FLEET[c.model],now=this.t,platform=this.markets.get(z.index);
  if(!platform){platform={last:now-interval(c.line,now,this.o.weekend)*60};this.markets.set(z.index,platform)}
  const h=interval(c.line,now,this.o.weekend);
  let off=z.end?c.load:Math.min(c.load,Math.floor(c.load*clamp(z.off/12500,.035,.68)+this.rand()));
  const waiting=this.queues.get(z.index);
  let wanted=z.end?0:Math.floor(demand(z,now,this.o.weekend,clamp((now-platform.last)/(60*h),.24,2.6),this.o.density)+this.rand());
  const transfer=(p)=>c.line==='5'||p.from<.43&&this.list[p.dest]?.lines.includes(c.line);
  const selected=[];
  if(waiting&&z.lines.includes(c.line)&&!this.handled){
   for(let p of waiting)if(transfer(p)&&selected.length<m.max-c.load+off)selected.push(p);
   if(c.line==='5')wanted=selected.length
  }
  const ons=Math.min(m.max-c.load+off,Math.max(wanted,selected.length));
  platform.last=now;c.arrivals+=ons;c.exits+=off;c.state='dwell';c.startAt=this.age;c.load+=ons-off;
  const duration=6+Math.max(ons,off)*1.3/m.doors.length*(1+c.load/m.max)+(+z.roadside)*9;
  let pause=0;
  if(z.end)pause=16;
  c.dwell=Math.max(duration,pause,9);c.total=c.dwell;c.walk=[];
  {
   const h=parts(this,m,c.s,false,c),ports=entrances(m);
   const board=selected.slice();
   while(board.length<ons)board.push({color:board.length%12,f:this.rand(),from:this.rand()});
   assignPlaces(this,z,board,waiting||[]);
   for(let i=0;i<ons+off;i++){
    const out=i<off,p=!out&&board[i-off]||{color:i%12,f:this.rand(),from:this.rand()};
    const street=queuePoint(this,p,z);
    const slot=doorway(this,ports,h,p,z,out,c.load/m.max,1,out?inTram(h,m,1.8+p.f*(m.length-3.5),.18):street,m);
    if(!out)ports.uses[slot.j]++;
    const approach=landAtDoor(this,z,slot.gate,p,out);
    const seq=[...approach,slot.gate,inTram(h,m,slot.x,.18)].map(p=>p.slice(0,2));
    
    let path=new Path(out?seq.reverse():seq),speed=(this.o.weather>1?.98:1.16)/(1+.11*c.load/m.max),tm=path.len/speed;
    const gate=(out?1.34:path.len-1.34)/speed;
    const start=Math.max(1,slot.free,slot.outUntil,(slot.threshold||0)-gate);
    slot.threshold=start+gate+passageGap(slot,c.load/m.max);
    slot.free=start+passageGap(slot,c.load/m.max);
    if(out)slot.outUntil=slot.threshold;
    c.walk.push({p,path,start,tm,out,door:slot.j,port:slot.i,gate,exit:out?leavePlatform(this,z,p,approach[0]):null});
    c.dwell=Math.max(c.dwell,start+tm+1.5)
   }
  }
  if(waiting&&selected.length){const used=new Set(selected);this.queues.set(z.index,waiting.filter(p=>!used.has(p)))}
  c.total=c.dwell;if(Math.abs(this.span(c.s))<80)this.sound('door');
 },
 ai(dt){
  if(this.bay)return;this.roadStep(dt);
  const observer=this.position(this.s),radius=Math.max(520,(this.cameraRadius||0)+145);
  const L=this.gap;
  this.dispatchDue();
  this.other.sort((a,b)=>a.s-b.s);
  const live=this.other.filter(c=>!c.retired);
  for(let i=0;i<this.other.length;i++){
   const c=this.other[i],m=FLEET[c.model],d=this.span(c.s);
   c.prev=c.s;c.prevU=c.u;c.prevDoor=c.door;
   if(c.state==='layover'){
    if(this.t<c.until)continue;
    c.state='run'
   }
   if(c.state==='dwell'){
    if(c.next?.roadside&&c.total-c.dwell<.98&&!boardingClear(this,c.next,c))continue;
    c.dwell-=dt;c.door=clamp(Math.min(c.total-c.dwell,c.dwell),0,1);
    for(const w of c.walk)if(w.out&&!w.sent&&c.total-c.dwell>=w.start+w.tm){
     w.sent=true;
     const speed=1.03+.23*w.p.from,pt=w.exit.p[0];
     if(distance(pt,observer)<Math.max(230,(this.cameraRadius||0)+100))
      this.walk.push({p:w.p,type:'away',exitPath:w.exit,time:w.exit.len/speed,u:0,speed})
    }
    if(c.dwell<=0){
     if(Math.abs(d)<75)this.sound('door');c.door=0;c.state='run';c.previous=c.next;c.next=null;assignNext(this,c);
     c.walk=[]
    }else continue
   }
   const near=Math.abs(d)<radius||distance(tramPoint(this,c),observer)<radius;
   if(!near&&mod(this.aiFrame+c.run,5)){c.s=mod(c.u,L);continue}
   let h=near?dt:Math.min(.5,this.age-(c.movedAt??this.age-dt));c.movedAt=this.age;
   let space=Infinity;
   if(c.u<=c.end&&(!c.retired||c.u<c.start&&c.start-c.u<55)){
    // A joining tram needs room behind its tail as well as in front.
    // Wait back on the lead-in when a vehicle already owns the merge.
    if(c.u<c.start){
     const back=mod(c.start-this.s+L/2,L)-L/2;
     // Once the nose has passed the holding point the incoming tram
     // must clear the switch. Never wait on the conflicting running rail.
     if(!c.committed){
      const occupied=joiningConflict(this,c)||back>=-this.m.length-10&&back<m.length+21+this.v*6||
        live.some(q=>{let dx=mod(c.start-q.s+L/2,L)-L/2;return dx>=-FLEET[q.model].length-10&&dx<m.length+20+q.v*6});
      const wait=Math.min(32,(c.inPath?.len||40)-2);
      if(occupied)space=Math.max(0,c.start-c.u-wait);
      else if(c.start-c.u<wait+1)c.committed=true
     }
    }
    if(c.u>=c.start){
    for(const other of this.other)if(other.committed&&other.u<other.start&&other!==c){
     const ahead=mod(other.start-c.s+L/2,L)-L/2;
     if(ahead>9&&ahead<150)space=Math.min(space,Math.max(0,ahead-32))
    }
    let idx=binary(live,c.s+.01,x=>x.s),lead=live[idx]||live[0];
    if(lead&&lead!==c)space=Math.min(space,mod(lead.s-c.s,L)-FLEET[lead.model].length-5);
    space=Math.min(space,mod(this.s-c.s,L)-this.m.length-18);
    if(this.fault)space=Math.min(space,mod(this.fault.s-c.s,L)-this.fault.m.length-5);
    if(this.frozen?.snow)space=Math.min(space,mod(this.frozen.s-c.s,L)-9);
    for(let car of this.shared)if(car.s>=car.start-6&&car.s<car.end+5&&car.s>c.s)space=Math.min(space,car.s-c.s-3.8-measureVehicle(car.id)[0])
    }
   }
   let dest=c.next?c.dest-c.u:Infinity;
   if(c.u>c.end||c.u<c.start&&c.dest<c.start)dest=Infinity;
   const sg=this.sigs[binary(this.sigs,c.s,x=>x.s)];
   if(c.u>=c.start&&c.u<=c.end&&sg&&this.signal(sg)!==1&&sg.s>c.s)space=Math.min(space,Math.max(0,sg.s-c.s-2));
   if(dest<=.65&&dest>=-1.6&&space>dest-.2&&c.v<1.6){
    c.v=c.a=0;this.beginDwell(c);continue
   }
   if(dest<-1.6){c.previous=c.next;assignNext(this,c);continue}
   if(this.contacts&&near)space=Math.min(space,aiClearance(this,c));
   const lim=limit(this.line,c.s),brake=Math.max(0,Math.min(space,dest));
   let goal=Math.min(13.3,lim/3.6-.4,Math.sqrt(Math.max(0,1.48*(brake-c.v*.72))));
   for(let j=4;j<90;j+=6)goal=Math.min(goal,Math.sqrt(((limit(this.line,c.s+j))/3.6-.38)**2+1.55*Math.max(j-c.v-3,0)));
   const diff=goal-c.v-c.a*.45,n=diff>.22?diff>1.5?4:1:diff<-.16?diff< -1.5?-4:-2:0;
   let v=c.v;[c.v,c.a]=dynamics(v,c.a,h,m,c.load,n,false,this.o.weather,this.o.weather>1,true,slopeAt(this.line,c.s),+(lim<36));
   const bp=mod(this.s-c.s,L);if(bp<this.m.length+18){c.v=c.a=0;continue}
   const ds=Math.min(brake,(c.v+v)*.5*h);if(ds<.001&&brake<.05)c.a=c.v=0;
   c.u+=ds;c.s=mod(c.u,L);c.retired=!posAt(this,c);
   if(space<6)c.delay+=h;
   if(c.u>c.end+(c.outPath?.len||0)-1){
    if(c.line==='5'&&Number.isFinite(c.end)){c.done=true;continue}
    if(near&&!c.outPath){c.end+=420;c.shortTurn=true;c.retired=false;assignNext(this,c);continue}
    c.done=true
   }
  }
  this.other=this.other.filter(c=>!c.done);this.aiFrame=(this.aiFrame+1)%5
 }
});
// Look for a physical intersection between the branch being joined and a
// through track. A parallel line alone never occupies a turnout.
function joiningConflict(g,c){
 if(!c.inPath||c.committed||c.start-c.u>51)return false;
 if(!c.conflictPath){
  c.conflictPath=[];
  for(let x=-Math.min(34,c.inPath.len);x<=0;x+=1.5)c.conflictPath.push(tramPoint(g,c,c.s+c.start-c.u+x))
 }
 const check=(s,len,v)=>{
  if(Math.abs(g.span(c.start)-g.span(s))<90||distance(g.position(s),c.conflictPath[0])>130)return false;
  for(let x=-len-3;x<16+v*6;x+=2.2){
   let p=g.position(s+x,0,true);
   if(c.conflictPath.some(q=>Math.abs(q[0]-p[0])<2&&Math.abs(q[1]-p[1])<2&&Math.abs(Math.sin(q[2]-p[2]))>.22))return true
  }
  return false
 };
 return check(g.s,g.m.length,g.v)||g.other.some(t=>t!==c&&!t.retired&&check(t.s,FLEET[t.model].length,t.v))
}

// Fixed-direction lane chains. A car has one longitudinal coordinate from entry to exit.
// Each block contains the entry, exit, road phase and mapped rail corridors for both itineraries.
// The abutments and nearby surface intersections remain at street level.
// These intervals refer to distance along the lower lane, not to screen position.
function underneath(lane,s){
 const range=JUNCTIONS.underpass[lane];
 return !!range&&s>=range[0]&&s<=range[1]
}
const deckLanes=new Set(ROUTE_META?.deckLanes||[]);
function grade(n,s){return underneath(n,s)?-1:deckLanes.has(n)?1:0}
function separate(a,b){return a<0&&b>0||a>0&&b<0}

function makeJoinCurve(p0, p3){
 const dist=Math.hypot(p3[0]-p0[0],p3[1]-p0[1]);
 const d=clamp(dist*0.45,1.5,6.5);
 const c1=[p0[0]+Math.cos(p0[2])*d,p0[1]+Math.sin(p0[2])*d];
 const c2=[p3[0]-Math.cos(p3[2])*d,p3[1]-Math.sin(p3[2])*d];
 const pts=[];
 for(let i=0;i<=12;i++){
  const t=i/12,u=1-t,u2=u*u,u3=u2*u,t2=t*t,t3=t2*t;
  pts.push([u3*p0[0]+3*u2*t*c1[0]+3*u*t2*c2[0]+t3*p3[0],u3*p0[1]+3*u2*t*c1[1]+3*u*t2*c2[1]+t3*p3[1]]);
 }
 return new Path(pts,false);
}

function spbLaneLayer(idx){return (typeof WORLD!=='undefined'&&WORLD&&WORLD.laneLayers&&WORLD.laneLayers[idx])||0}
const throughLanes=new Set(JUNCTIONS.live);
const corridors=LANES.map(([coords,blocks,id,links=[]],index)=>{
 const pts=[],xs=[],ys=[];
 for(let i=0;i<coords.length;i+=2){pts.push([coords[i],coords[i+1]]);xs.push(coords[i]);ys.push(coords[i+1])}
 const path=new Path(pts);
 // A road may terminate at a T-junction with no straight exit. End the
 // traffic stream on the approach, never halfway across the rail corridor.
 let finish=path.len-7;
 for(let i=blocks.length-1;i>=0;i--){
  const [a,b]=blocks[i];
  if(finish-b<12)finish=a-9;
  else break
 }
 return {index,id,path,finish,locks:JUNCTIONS.conflicts[index]||[],blocks,links:links.map(([,to,s,c])=>({to,s,path:new Path(c)})),loX:Math.min(...xs),hiX:Math.max(...xs),loY:Math.min(...ys),hiY:Math.max(...ys)}
});
function measureVehicle(id){
 return id%39===0?[5.35,1.225]:id%21===0?[3.65,1.225]:[2.225,.94]
}
// Separating-axis test including a small buffer on both vehicles.
function overlaps(p,hl,hw,q,ol,ow,margin=.24){
 const dx=q[0]-p[0],dy=q[1]-p[1];
 if(dx*dx+dy*dy>(hl+ol+margin+2)**2)return false;
 const a=p[2],b=q[2],u=Math.abs(Math.cos(a-b)),v=Math.abs(Math.sin(a-b));
 return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<hl+u*ol+v*ow+margin&&
  Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<hw+v*ol+u*ow+margin&&
  Math.abs(dx*Math.cos(b)+dy*Math.sin(b))<ol+u*hl+v*hw+margin&&
  Math.abs(dy*Math.cos(b)-dx*Math.sin(b))<ow+v*hl+u*hw+margin
}
// A protected crossing belongs to road traffic on its green.
// Only an actual obstruction or an uncontrolled conflict requires yielding.
function railReserved(g,refs,seconds,protectedGreen=false){
 if(protectedGreen)return false;
 const L=g.gap,j=LINES.indexOf(g.line);
 for(const [which,first,last] of refs){
  if(which!==j)continue;
  const span=last-first;
  function arrives(d,v,len){
   if(d+span< -len-1.6)return false;
   if(d<1.6)return true;
   return v>.3&&d<v*seconds+1.6
  }
  if(!g.bay&&arrives(g.span(first)-g.consist,g.dir>0?g.v:0,g.m.length+g.consist))return true;
  for(const t of g.other)if(!t.retired&&t.u<=t.end&&arrives(mod(first-t.s+L/2,L)-L/2,t.v,FLEET[t.model].length))return true
 }
 return false
}
// Only lanes between a curb stop and its doors have to yield.
// The nearest preceding tram protects its own passengers in each direction.
function pedestrianBarrier(row,g){
 const lane=row.lane,stops=row.boardingStops??=[];stops.length=0;
 function protect(z){
  if(!z?.boardingLanes)return;
  for(const [n,x]of z.boardingLanes)if(n===lane.index&&!stops.includes(x-23))stops.push(x-23)
 }
 if(!g.service&&g.dist>-10&&g.dist<Math.max(20,g.v*4)&&(g.state!=='shut'||g.v>.08||g.here))protect(g.stop);
 for(const w of g.walk)if(w.type==='out'||w.type==='return'||w.type==='in')protect(w.platform);
 for(const t of g.other)if(!t.retired&&t.next?.roadside&&(t.state==='dwell'||t.v<2.4&&Math.abs(t.next.s+FLEET[t.model].length/2-t.s)<9))protect(t.next);
 return stops.length?Math.min(...stops):null
}
function boardingClear(g,z,tram=null){
 if(!z.boardingLanes?.length||!g.traffic)return true;
 for(const [n,x] of z.boardingLanes){
  const row=g.traffic.rows.get(n);
  if(!row)continue;
  if(!row.boardingStops?.includes(x-23))return false;
  const len=tram?FLEET[tram.model].length:g.m.length,front=x+(tram?tram.s-z.s:len/2-g.dist); if(row.cars.some(c=>c.s+c.hl>front-len+.4&&c.s-c.hl<front-.5))return false
 }
 return true
}
class RoadTraffic{
 constructor(g){
  this.archive=new Map;this.rows=new Map;this.serial=0;this.last=g.age;this.sync(g)
 }
 sync(g){
  const pos=g.position(g.s),[x,y]=pos;
  this.origin=pos;
  let active=new Set;const extent=Math.max(480,(this.screen||0)+160);
  for(const lane of corridors){
   if(!throughLanes.has(lane.index)||(JUNCTIONS.laneRoute[lane.index]??g.o.track)!==g.o.track)continue;
   if(x<lane.loX-extent||x>lane.hiX+extent||y<lane.loY-extent||y>lane.hiY+extent)continue;
   let near=Infinity,at=0,path=lane.path;
   for(let j=0;j<path.a.length;j++){
    const p=path.p[j],dx=x-p[0],dy=y-p[1],a=path.a[j],t=clamp(dx*Math.cos(a)+dy*Math.sin(a),0,path.d[j+1]-path.d[j]);
    let dist=(dx-t*Math.cos(a))**2+(dy-t*Math.sin(a))**2;
    if(dist<near){near=dist;at=t+path.d[j]}
   }
   if(near>extent*extent)continue;
   let row=this.rows.get(lane.index),first=!row;
   // An unloaded street is beyond the camera apron. Never advance sleeping queues
   // across red lights by extrapolating their old free-running speed.
   if(!row&&this.archive.has(lane.index)){
    const parked=this.archive.get(lane.index);this.archive.delete(lane.index);
    if(g.age-parked.sleep<8){row=parked;this.rows.set(lane.index,row);first=false}
   }
   if(!row){
    row={lane,cars:[],rand:rng((lane.index*2477353)^Math.floor(g.o.time*65537)),next:0,flow:.8+.41*rng(lane.index*81977+37)()};
    this.rows.set(lane.index,row)
   }
   row.from=Math.max(7,at-extent-90);row.to=Math.min(lane.finish,at+extent+90);
   // Lane 39 doubles back along Mira. Projecting it on just the
   // nearest leg used to discard the entire queue on Gilyarovskogo.
   if(lane.index===39||lane.index===38||lane.index===47||lane.index===48){
    row.from=7;row.to=lane.finish
   }
   // Never inject a vehicle into an intersection or onto a track.
   for(const [a,b] of lane.blocks){
    if(row.from>a-10&&row.from<b+10)row.from=b+10;
    if(row.to>a-10&&row.to<b+10)row.to=Math.min(lane.finish,b+10)
   }
   if(!first){
     const nl=(typeof WORLD!=='undefined'&&WORLD&&WORLD.nextLane&&WORLD.nextLane[row.lane.index]);
     const kept=[];
     for(const c of row.cars){
      if(nl&&c.s>=row.lane.finish-2){
       const nr=this.rows.get(nl[0]);
       if(nr){const op=c.p,ts=nl[1]||7,np=nr.lane.path.at(ts,0,true);const jPath=makeJoinCurve(op,np);c.join={path:jPath,s:0,toS:ts};c.s=ts;c.p=jPath.at(0,0,true);c.turn=null;c.bend=null;c.stuck=0;nr.cars.push(c);this._v12Joins=(this._v12Joins||0)+1;continue}
      }
      if(c.s>=row.from-26&&c.s<=row.to+26||this.inView?.(c.p))kept.push(c);
     }
     row.cars=kept;
    }
   row.barrier=pedestrianBarrier(row,g);
   if(first){
    for(let s=row.to-8-row.rand()*28;s>=row.from+7;s-=this.spacing(row,g)){
     if(lane.blocks.some(([a,b])=>s>a-12&&s<b+10)||JUNCTIONS.extra[lane.index]?.some(([,,a,b])=>s>a-8&&s<b+8))continue;
     if(row.boardingStops.some(stop=>s>stop-9&&s<stop+52))continue;
     this.insert(row,s,g)
    }
    row.next=g.age+2+row.rand()*4
   }
   active.add(lane.index)
  }
  for(const id of this.rows.keys())if(!active.has(id)){let row=this.rows.get(id);row.sleep=g.age;this.archive.set(id,row);this.rows.delete(id)}
  this.updateRules(g)
  for(const row of this.rows.values())if(!row.ready){
   row.ready=true;
   for(const c of row.cars){
    const red=row.rules.find(r=>!r.open&&r.stop>=c.s+c.hl);
    if(red)c.v=Math.min(c.v,Math.sqrt(4.2*(red.stop-c.s-c.hl)))
   }
  }
 }
 spacing(row,g){
  const factor=clamp(g.o.trafficDensity??1,.25,2.5);
  const demand=volumeAt(g)*row.flow*Math.pow(factor,.8);
  const base=11+Math.min(28,(-Math.log(Math.max(.002,row.rand()))*9+3)/demand);
  return row.lane.index===34?base*3:base
 }
 insert(row,s,g){
  let id=1+Math.floor(row.rand()*9e5);if(row.lane.id<0)while(id%21===0||id%39===0)id++;const [hl,hw]=measureVehicle(id),p=row.lane.path.at(s,0,true);
  if(!underneath(row.lane.index,s))for(let b of g.myBoxes||parts(g,g.m,g.s,true).map(sectionBox))if(overlaps(p,hl,hw,b.p,b.hl,b.hw,1))return;
  for(const other of this.rows.values())for(const car of other.cars){
   if(!separate(grade(row.lane.index,s),grade(other.lane.index,car.s))&&overlaps(p,hl,hw,car.p,car.hl,car.hw,1.05))return
  }
  let cruise=(7.9+row.rand()*5.2)*(g.o.weather>=2?.76:g.o.weather?.87:1);
  row.cars.push({uid:++this.serial,s,p,hl,hw,id,cruise,v:cruise,brake:false,reason:'',bold:row.rand(),acc:1.78+row.rand()*.99,dec:2.65+row.rand()*1.15,reaction:.36+row.rand()*.49,follow:.92+row.rand()*.48,space:1.45+row.rand()*.82,ax:0})
 }
 updateRules(g){
  const aspects=[];
  for(const row of this.rows.values()){
   if(g.age>=(row.barrierTime||0)){row.barrierTime=g.age+.24;row.barrier=pedestrianBarrier(row,g)}
   row.rules??=row.lane.blocks.map(([a,b,unused,crossings],i)=>{
    const entry=JUNCTIONS.ctrl[row.lane.index]?.[i];
    if(!entry)return null;
    let [id,side,stop]=entry;
    return {a,b,id,side,stop,crossings}
   }).filter(Boolean).concat((JUNCTIONS.extra[row.lane.index]||[]).map(([id,side,stop,b])=>({a:stop+2,b,id,side,stop,crossings:[]}))).sort((a,b)=>a.stop-b.stop);
   for(const r of row.rules){
    r.aspect=aspects[r.id*2+r.side]??=roadAspect(g,r.id,r.side);if(filteredTurn(r.id,row.lane.index)&&r.aspect!==1){
     const arrow=aspects[r.id*2]??=roadAspect(g,r.id,0);
     if(arrow===1||arrow===2)r.aspect=arrow
    }
    r.open=r.aspect===1;
    r.reserved=false;r.gate=Infinity;
    if(!r.open||r.id>=0||!r.crossings.length)continue;
    for(const [start,end,refs] of r.crossings){
     const dt=clamp(2.6+(end-start+6)/5.5,4.4,8.5);
     if(railReserved(g,refs,dt,r.id>=0&&!!r.side)){r.reserved=true;r.gate=Math.min(r.gate,start)}
    }
   }
  }
 }
 step(g,dt){
  const _tPos=g.position(g.s);
  const _tLayer=(typeof spbBridgeHeight==='function'&&spbBridgeHeight(_tPos[0],_tPos[1])>0.8)?1:0;
  const _tBoxes=g.myBoxes||parts(g,g.m,g.s,true).map(sectionBox);
  const _nearSignals=(typeof WORLD!=='undefined'&&WORLD&&Array.isArray(WORLD.signals)&&WORLD.signals.length&&typeof spbSignalState==='function')
   ?WORLD.signals.filter(sg=>Math.abs(sg[0]-_tPos[0])<620&&Math.abs(sg[1]-_tPos[1])<620):[];
  const transfers=[],grid=new Map,hash=p=>Math.floor(p[0]/14)+4096*Math.floor(p[1]/14);
  function put(car){let k=hash(car.p);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(car)}
  const crosswalks=new Map;
  for(let row of this.rows.values())for(let car of row.cars){
   car.level=spbLaneLayer(row.lane.index)||grade(row.lane.index,car.s);put(car)
  }
  for(const z of g.shared)if(Math.abs(g.span(z.s))<410)put({p:commonPoint(g,z),hl:2.5,hw:1.04});
  for(const w of g.walk){
   if(w.type==='away'){
    const path=w.exitPath,d=path.len*w.u,exit=path.access;
    if(!exit?.cross||d>path.clearAt||d<path.waitAt-1.6)continue;
    if(!w.entered&&exit.k>=0&&!walkAspect(g,exit.k,exit.side))continue;
    for(const [n,s] of exit.lanes){
     if(!crosswalks.has(n))crosswalks.set(n,new Set);
     crosswalks.get(n).add(s)
    }
    if(!w.entered)continue
   }
   put({p:walkPosition(w),hl:.22,hw:.28,level:0})
  }
  for(const h of g.hazards)if(!h.finished&&!h.done&&h.live&&Math.abs(g.span(h.s))<75)put({p:g.position(h.s,h.y,true),hl:.25,hw:.26});
  const bodies=parts(g,g.m,g.s,true);
  for(let t of g.other){
   const pt=tramPoint(g,t);if(distance(this.origin,pt)>Math.max(this.screen||0,245)+50)continue;
   for(const h of parts(g,FLEET[t.model],t.s,false,t))put({p:zpoint(h,h[3]/2,0),hl:h[3]/2,hw:1.32})
  }
  const obstructions=g.v<.42?bodies.map(sectionBox):[];
  for(let h of bodies)put({p:zpoint(h,h[3]/2,0),hl:h[3]/2-.18,hw:1.21,player:true});
  if(g.fault)for(let h of parts(g,g.fault.m,g.fault.s,false))put({p:zpoint(h,h[3]/2,0),hl:h[3]/2,hw:1.33});
  function blocked(car,p,turnCheck=false){
   const k=hash(p);
   for(let dx=-1;dx<=1;dx++)for(let dy=-4096;dy<=4096;dy+=4096){
    let nearby=grid.get(k+dx+dy);if(!nearby)continue;
    for(let other of nearby){
     if(other===car||other.owner===car||separate(car.level,other.level??1))continue;
     // A driver already crossing on green cannot freeze halfway through
     // the manoeuvre when the player runs a red. Physical contact is
     // evaluated every physics tick for both moving and standing trams.
     if(other.player&&car.committed&&g.v>.15&&!g.auto)continue;
     if(overlaps(p,car.hl,car.hw,other.p,other.hl,other.hw,turnCheck?.42:other.player?.1:.14))return true
    }
   }
   return false
  }
  // A turn reserves the merge before the car enters the curve. A late
  // collision check alone would leave both cars nose-to-nose and stationary.
  const claims=new Map;
  function samples(link){
   if(!link.sweep){
    const path=link.path;
    link.sweep=Array.from({length:Math.ceil(path.len*2)},(_,i)=>{
     const d=Math.min((i+1)*.5,path.len);return {d,p:path.at(d,0,true)}
    })
   }
   return link.sweep
  }
  function claim(driver){
   const link=driver.turn;
   // Keep intersecting turns and through traffic out of the remaining
   // swept path until the car clears it. Release the tail progressively.
   for(const sample of samples(link))if(sample.d>driver.progress)put({owner:driver,level:driver.level,p:sample.p,hl:driver.hl+.38,hw:driver.hw+.26});

   if(!claims.has(link.to))claims.set(link.to,[]);
   claims.get(link.to).push(link)
  }
  for(const row of this.rows.values())for(const c of row.cars)if(c.turn)claim(c);
  // Alternating gaps at a congested merge. Only the oldest eligible
  // request receives a gap and the through lane reopens on a timeout.
  const yielding=new Map;
  for(const row of this.rows.values()){
   const car=row.cars[0];
   if(!car||car.turn||car.s<row.to-.01||!row.lane.links.length)continue;
   const age=g.age-(car.waitMerge??g.age);
   if(age<2)continue;
   for(const link of row.lane.links){
    const dest=this.rows.get(link.to);
    if(!dest||(claims.get(link.to)||[]).some(l=>Math.abs(l.s-link.s)<38))continue;
    const gaps=yielding.get(link.to)||[];
    // Keep a gap through a standing queue even while the side
    // road has red. Moving through traffic only yields during green.
    const queued=dest.cars.some(z=>z.s>=link.s-9&&z.s<link.s+34&&z.v<6);
    if(!queued&&(!turnPermission(g,row)||mod(age-2,14)>10))continue;
    const stop=link.s-Math.min(21,link.path.len+6);
    if(stop<dest.from+4||dest.rules.some(r=>r.stop<stop&&stop<r.b+4))continue;
    gaps.push({stop,age});yielding.set(link.to,gaps)
   }
  }
  const grant=(link,car)=>{
   const dest=this.rows.get(link.to);
   if(!dest||(claims.get(link.to)||[]).some(l=>Math.abs(l.s-link.s)<38))return false;
   // Check the complete swept corridor, including adjacent lanes, not
   // just the receiving lane at the endpoint of the manoeuvre.
   for(const z of dest.cars)if(z.s>link.s-car.hl-z.hl-3&&z.s<link.s+car.hl+z.hl+1.8)return false;
   for(const sample of samples(link))if(blocked(car,sample.p,true))return false;
   return true
  };
  // Lock only the actual crossing points. The lock lasts until the rear
  // has cleared, even if the light changes during the manoeuvre.
  const owner=new Map;
  for(const row of this.rows.values())for(const c of row.cars){
   for(const [s,id] of row.lane.locks)if(c.s-c.hl<s+2.35&&c.s+c.hl>=s-2.45)owner.set(id,row.lane.index)
  }
  for(const row of this.rows.values()){
   const path=row.lane.path;let lead=null;
   for(let car of row.cars){
    if(car.join){
     const j=car.join,spd=Math.max(2.0,Math.min(car.cruise,car.v||car.cruise*0.7));
     j.s+=spd*dt;
     if(j.s>=j.path.len){
      car.p=row.lane.path.at(j.toS,0,true);car.s=j.toS;car.join=null;
     }else{
      car.p=j.path.at(j.s,0,true);
     }
     car.v=spd;car.brake=false;put(car);lead=car;continue;
    }
    if(car.turn){
     let dest=this.rows.get(car.turn.to),curve=car.turn.path;
     if(dest){
      let step=Math.min(curve.len,car.progress+dt*Math.min(4,car.v+1.6*dt)),q=curve.at(step,0,true);
      if(!blocked(car,q)){
       car.v=(step-car.progress)/dt;car.progress=step;car.p=q;put(car);
       if(step>=curve.len)transfers.push([row,car,dest])
      }else car.v=0
      car.brake=car.v<.1;if(car.v<.25&&!this.inView?.(car.p)){car.stuck=(car.stuck||0)+dt;if(car.stuck>22){car._drop=true;continue}}else car.stuck=0;lead=car;continue
     }
     car.turn=null
    }
    if(car.bend&&car.s>=car.bend.to)car.bend=null;
    if(g.age>=(car.consider??0)){
     car.consider=g.age+.33+car.bold*.19;car.obstacle=Infinity;
     manoeuvre(g,this,row,car,lead,blocked,car.level<0?[]:obstructions)
    }
    const u=car.s+car.hl;
    let passing=car.bend?.pass&&lead&&Math.abs(car.bend.dy)>2.7;
    if(passing&&car.s>car.bend.to-car.bend.fall-3&&lead.s>=car.s-8){
     const link=car.bend.link;
     if(car.bend.to+10<link[1]&&car.bend.to+10<row.to-5)car.bend.to+=10;
     else passing=false
    }
    const front=passing?row.cars.find(z=>z!==lead&&z!==car&&z.s>car.s):lead;
    let room=front?front.s-front.hl-u-car.space:Infinity,why=front?'queue':'';
    const accel=car.acc*(g.o.weather>=2?.73:1),b=car.dec*(g.o.weather>=2?.75:1);
    if(car.obstacle<Infinity&&!car.bend&&car.obstacle-car.s<room){room=Math.max(0,car.obstacle-car.s);why='obstacle'}
    
    // v13: cars on the SAME layer ALWAYS yield & stop cleanly before the player tram!
    if(car.level===_tLayer){
     const ca=Math.cos(car.p[2]),sa=Math.sin(car.p[2]);
     for(let bi=0;bi<_tBoxes.length;bi++){
      const bx=_tBoxes[bi],dx=bx.p[0]-car.p[0],dy=bx.p[1]-car.p[1];
      if(Math.abs(dx)>44||Math.abs(dy)>44)continue;
      const fwd=dx*ca+dy*sa,lat=Math.abs(-dx*sa+dy*ca);
      if(fwd>0.5&&fwd<40&&lat<(car.hw+2.4)){
       const dStop=Math.max(0,fwd-car.hl-bx.hl-2.8);
       if(dStop<room){room=dStop;why='tram'}
      }
     }
    }
    if(car.level===0&&_nearSignals.length){
     const cx=car.p[0],cy=car.p[1],ca=Math.cos(car.p[2]),sa=Math.sin(car.p[2]);
     for(let si=0;si<_nearSignals.length;si++){
      const sg=_nearSignals[si],dx=sg[0]-cx,dy=sg[1]-cy;
      if(Math.abs(dx)>46||Math.abs(dy)>46)continue;
      const fwd=dx*ca+dy*sa,lat=Math.abs(-dx*sa+dy*ca);
      if(fwd>3.5&&fwd<44&&lat<11.5){
       const st=spbSignalState(sg,g.t);
       if(st.auto==='red'||st.auto==='redyellow'){const dStop=Math.max(0,fwd-8.0);if(dStop<room){room=dStop;why='signal'}}
      }
     }
    }
    for(const courtesy of yielding.get(row.lane.index)||[]){
    if(courtesy&&courtesy.stop>=u-.001&&courtesy.stop-u<room&&(car.v<1.2||courtesy.stop-u>=car.v*car.v/(2*b)-.2)){
     room=Math.max(0,courtesy.stop-u);why='merge'
    }
    }
    for(const entry of claims.get(row.lane.index)||[]){
     const stop=entry.s-8-u;
     if(stop>=-.001&&stop<room){room=Math.max(0,stop);why='merge'}
    }
    let target=Math.min(car.cruise,front?Math.max(0,front.v+(room-car.v*car.follow)*.65):Infinity);
    if(car.bend&&!car.bend.pass)target=Math.min(target,4.6);
    car.committed=false;
    for(let rule of row.rules){
     const {a,b:end,reserved,gate,open}=rule;
     if(end<car.s-car.hl||rule.stop-u>86)continue;
     if(u>rule.stop+.001&&end>=car.s-car.hl){
      if(rule.id>=0||rule.crossings.length)car.committed=true;
      continue
     }
     // Check space downstream, not the presence of a moving leader anywhere in the junction.
     // Reserve downstream space for each vehicle in a moving platoon.
     // A stationary tail blocks entry, without metering a green lane one car at a time.
     const reach=end+car.hl*2+car.space;
     const downstream=row.rules.find(r=>r.stop>end&&r.stop<end+78&&!r.open);
     const spaceNeeded=downstream&&front&&front.s>rule.stop
       ?row.cars.reduce((len,c)=>c.s>car.s&&c.s-c.hl<downstream.stop+.2?len+2*c.hl+c.space:len,0):0;
     // Count every car already committed to the short exit before
     // the merge. Leave space for the last vehicle and its full rear.
     const exit=rule.id===18&&(row.lane.links.length?row.to:row.rules.find(t=>t.id===13)?.stop);
     const full=exit&&front&&exit-row.cars.reduce((sum,z)=>
       z.s>car.s&&z.s-z.hl<exit+.2?sum+2*z.hl+z.space+.55:sum,0)<reach+2;
     const noExit=full||downstream&&downstream.stop-spaceNeeded<reach||
       front&&front.s>rule.stop&&front.s-front.hl<reach&&
       (front.v<.42||front.ax<-.85&&front.s-front.hl+front.v*front.v/(-2*front.ax)<reach)
       ||row.boardingStops.some(q=>q>rule.stop&&q<reach);
     if(!open&&rule.aspect===2&&rule.stop-u<car.v*car.v/(2*b)&&!noExit&&!reserved&&car.v>1.5)continue;
     const before=rule.stop-u,extra=gate-2.5-u;
     if((reserved||noExit||!open)&&before>=-.001&&before<room){
      room=Math.max(0,before);why=reserved?'tram':noExit?'exit':'phase'
     }else if(reserved&&extra>=-.001&&extra<room){
      room=Math.max(0,extra);why='tram'
     }
    }
    for(const [x,id] of row.lane.locks){
     const d=x-2.5-u;
     if(d<-.1||d>42||d>room)continue;
     const other=owner.get(id);
     if(other!==undefined&&other!==row.lane.index){room=Math.max(0,d);why='clearance'}
    }
    if(row.to===row.lane.finish&&row.to-car.s<26&&row.lane.links.length){
     target=Math.min(target,Math.sqrt(Math.max(0,4.7*(row.to-car.s)))+2.7)
    }
    if(g.walker&&distance(g.walker.p,car.p)<17){
     let dx=g.walker.p[0]-car.p[0],dy=g.walker.p[1]-car.p[1],a=car.p[2],d=dx*Math.cos(a)+dy*Math.sin(a)-car.hl;
     if(Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<1.6&&d>0&&d<room){room=Math.max(0,d-1);why='person'}
    }
    for(const s of crosswalks.get(row.lane.index)||[]){
     const gap=s-3.1-u;
     if(gap>=0&&gap<room&&gap>=car.v*car.v/9-.05){room=gap;why='crosswalk'}
    }
    for(const stop of row.boardingStops)if(stop-u>=-.001&&stop-u<room){room=Math.max(0,stop-u);why='boarding'}
    // A standing follower responds to the actual leader, not the stop-light
    // edge. Small residual bumper gaps are not a reason to creep on red.
    const hold=car.v<.12&&((front&&front.v<.33&&room<3.1)||(why==='phase'&&room<2.9));
    const desired=hold?0:Math.min(target,Math.sqrt(Math.max(0,2*b*room))*.92);
    if(car.v<.12&&desired<.12){car.waiting=true;car.goAt=null}
    if(car.waiting&&desired>=.12){
     car.goAt??=g.age+car.reaction*(front?.64:1);
     if(g.age>=car.goAt)car.waiting=false
    }
    const aim=car.waiting?0:desired;
    const cmd=clamp((aim-car.v)*2.6,-b,accel);
    car.ax+=clamp(cmd-car.ax,-5.6*dt,3.4*dt);
    let next=clamp(car.v+car.ax*dt,0,car.cruise);
    if(car.waiting){car.ax=next=0}
    let ds=Math.max(0,Math.min(room,row.to-car.s,(next+car.v)*dt*.5));
    let p=ds>0||car.bend?lanePose(path,car,car.s+ds):car.p;
    if(ds>0&&blocked(car,p)){next=ds=0;p=car.p;why='yield'}
    if(ds<.00001&&room<.02)next=0;
    car.reason=why;if(car.v<.25&&why!=='signal'&&why!=='tram'&&why!=='queue'&&!this.inView?.(car.p)){car.stuck=(car.stuck||0)+dt;if(car.stuck>22)car._drop=true}else car.stuck=0;car.brake=next<.3||next<car.v-.008;car.v=next;car.s+=ds;
    for(const [x,id] of row.lane.locks)if(car.s-car.hl<x+2.35&&car.s+car.hl>=x-2.45)owner.set(id,row.lane.index);
    const prev=hash(car.p);car.p=p;if(hash(p)!==prev)put(car);
    lead=car
   }
   if(row.cars.some(c=>c.bend?.pass))row.cars.sort((a,b)=>b.s-a.s);
   let front=row.cars[0];
   if(front&&front.s>=row.to-.01&&!front.turn){
    if(distance(front.p,this.origin)>Math.max(125,(this.screen||100)+35)&&(!row.lane.links.length||distance(front.p,this.origin)>Math.max(204,(this.screen||0)+67))){row.cars.shift()}
    else if(row.lane.links.length){
     const choices=g.age>=(front.checkMerge||0)&&turnPermission(g,row)&&row.lane.links.filter(l=>grant(l,front));
     if(g.age>=(front.checkMerge||0))front.checkMerge=g.age+.19;
     if(choices&&choices.length){
      front.waitMerge=null;front.turn=choices[front.id%choices.length];front.progress=0;front.v=1.6;front.s=row.to;claim(front)
     }else{front.waitMerge??=g.age;front.v=0;front.brake=true;front.reason='merge'}
    }else if(!this.inView?.(front.p)){row.cars.shift()}
    else{
     // Boundary is beyond the route corridor. Hold the same identity until
     // outside the frustum, stop feeding an exposed edge of the city extract.
     front.v=0;front.brake=true;front.reason='edge';row.next=g.age+4
    }
   }
   if(g.age>=row.next){
    let tail=row.cars.at(-1),s=row.from+.15;
    if(!this.inView?.(row.lane.path.at(s))&&distance(row.lane.path.at(s),this.origin)>59&&row.to-s>30&&(!tail||tail.s-s>13)&&
       !row.boardingStops.some(stop=>s>stop-9&&s<stop+52)){
     this.insert(row,s,g);row.next=g.age+this.spacing(row,g)/(row.rules.length?7.2:9.8)
    }else row.next=g.age+.75
   }
  }
  for(const row of this.rows.values())row.cars=row.cars.filter(c=>!c._drop);
  for(const [row,car,dest] of transfers){
   row.cars.splice(row.cars.indexOf(car),1);car.s=car.turn.s;car.turn=null;
   dest.cars.push(car);dest.cars.sort((a,b)=>b.s-a.s)
  }
 }
 advance(g){
  if(distance(g.position(g.s),this.origin)>13||this.idx!==g.idx||Math.abs((this.screen||0)-(this.oldScreen||0))>60){this.sync(g);this.idx=g.idx;this.oldScreen=this.screen}
  else if(g.age-this.last>=.05-1e-7)this.updateRules(g)
  let t=g.age-this.last,steps=0;
  if(t>.25){this.last=g.age-.05;t=.05}
  while(t>=.05-1e-7&&steps++<4){
   for(const row of this.rows.values())for(const car of row.cars)car.previous=car.p;
   this.step(g,.05);t-=.05;this.last+=.05
  }
  if(steps>=4)this.last=g.age;
  this.blend=clamp(t/.05,0,1)
 }
}
function drawTrafficLayer(G,center,R,night,targetLayer=null){
 if(!G.traffic||G.age<G.traffic.last-1e-5)G.traffic=new RoadTraffic(G);
 const list=G.traffic;
 if(targetLayer===null||targetLayer===0){list.screen=R;list.sync(G);list.advance(G)}
 for(const row of list.rows.values()){
  if(targetLayer!==null&&spbLaneLayer(row.lane.index)!==targetLayer)continue;
  for(const car of row.cars){
   if(Math.abs(car.p[0]-center[0])>R+14||Math.abs(car.p[1]-center[1])>R+14)continue;
   if(underneath(row.lane.index,car.s))continue;
   roadCar(car.p,car.id,night,car.brake,car.id%39===0?1:car.id%21===0?2:0,car);
  }
 }
}
function drawTraffic(G,center,R,night){drawTrafficLayer(G,center,R,night,null)}
// All vehicles, including branch movements, use world coordinates in metres.
// Local boxes follow articulated sections; longitudinal route IDs are not collision masks.
function sectionBox(h){
 const p=zpoint(h,h[3]*.5,0);
 return {p,hl:h[3]*.5-.14,hw:1.225}
}
function nearbyBodies(g){
 const me=g.position(g.s-g.m.length*.5),objects=[],near=p=>Math.abs(p[0]-me[0])<132&&Math.abs(p[1]-me[1])<132;
 for(const t of g.other){
  const p=tramPoint(g,t);if(!near(p))continue;
  const branch=t.u<t.start||t.u>t.end;
  const boxes=parts(g,FLEET[t.model],t.s,false,t).map(sectionBox);
  objects.push({t,p,boxes,branch,name:'Вагон '+t.line,v:t.v})
 }
 for(const car of g.shared){
  const p=commonPoint(g,car);if(!near(p))continue;
  const [hl,hw]=measureVehicle(car.id);
  objects.push({t:car,p,boxes:[{p,hl,hw}],shared:true,cross:car.s<car.start||car.s>car.end,name:'Автомобиль',v:car.v})
 }
 if(g.traffic)for(const row of g.traffic.rows.values())for(const car of row.cars){
  if(!near(car.p)||underneath(row.lane.index,car.s))continue;
  objects.push({t:car,p:car.p,boxes:[car],cross:true,name:'Автомобиль',v:car.v})
 }
 return objects
}
function forwardClearance(g,obj){
 let gap=Infinity;
 const origin=g.s+g.consist;
 const rays=g.sweep??=[];
 if(g.sweepS!==origin||g.sweepPath!==g.off){
  g.sweepS=origin;g.sweepPath=g.off;rays.length=0
 }
 const front=rays[0]??=g.position(origin,0,true);
 for(const b of obj.boxes){
  const dx=b.p[0]-front[0],dy=b.p[1]-front[1],d2=dx*dx+dy*dy;
  if(d2>52*52||obj.v>1&&d2>225&&!obj.branch)continue;
  const radius=b.hl+3.1,d=Math.sqrt(d2);
  // A contact fully behind the nose cannot be a new stop on the exit.
  // Never release a car or a crossing pedestrian still on the track.
  if(d<15&&dx*Math.cos(front[2])+dy*Math.sin(front[2])< -radius)continue;
  for(let i=0;i<27&&i*2<gap;i++){
   const s=i*2;
   if(s+radius<d)continue;
   const q=rays[i]??=g.position(origin+s,0,true);
   if(overlaps(q,1,1.23,b.p,b.hl,b.hw,.07)){
    // Confirm the coarse box against the actual track at the front
    // of the car. A parallel lane on a curve may only graze its corner.
    let hit=false;
    for(let n=-1;n<=1.15;n+=.25){
     const x=Math.max(0,s+n);
     const z=g.position(origin+x,0,true);
     if(overlaps(z,.135,1.23,b.p,b.hl,b.hw,.07)){hit=true;break}
    }
    if(hit){gap=Math.min(gap,Math.max(0,s-3));break}
   }
  }
 }
 return gap
}
// Look ahead along the actual curve. Adjacent tracks have distinct swept paths.
function obstacleAt(g,actor,at,length,width,v,shared){
 const p=at(0),limit=Math.min(56,10+v*2+v*v/3);
 let safe=Infinity;
 const inspect=(b,speed)=>{
  const d=distance(p,b.p);if(d>limit+b.hl+length+2)return;
  const same=Math.cos(b.p[2]-p[2]);
  if(same<-.80&&d>14)return;
  if(Math.abs(same)<.76&&speed>1&&d>v*1.35+6)return;
  for(let x=Math.max(0,d-b.hl-length-3);x<=Math.min(limit,safe+4,d+b.hl+length+3);x+=1.75){
   const q=at(x);
   if(overlaps(q,length,width,b.p,b.hl,b.hw,.06)){safe=Math.min(safe,Math.max(0,x-3));break}
  }
 };
 // Isolated opposing rails cannot reserve the player's track on a curve.
 if(shared||actor.u<actor.start||actor.u>actor.end){
  const opposing=!shared&&Math.abs(g.span(actor.s))>76&&Math.cos(p[2]-g.position(g.s)[2])<-.5;
  if(!opposing||!distinctRails(g,actor))for(const b of g.myBoxes||[])inspect(b,g.v)
 }
 for(const o of g.contacts){
  if(o.t===actor)continue;
  if(!shared&&!o.branch&&!o.cross&&actor.u>=actor.start&&actor.u<=actor.end)continue;
  if(Math.abs(o.p[0]-p[0])>80||Math.abs(o.p[1]-p[1])>80)continue;
  for(const b of o.boxes)inspect(b,o.v)
 }
 return safe
}
function aiClearance(g,c){
 if(!g.traffic&&c.u>=c.start&&c.u<=c.end&&!g.contacts.some(o=>o.branch))return Infinity;
 if(distance(tramPoint(g,c),g.position(g.s))>96)return Infinity;
 return obstacleAt(g,c,x=>tramPoint(g,c,c.s+x),1,1.21,c.v,false)
}
function sharedClearance(g,c){
 if(distance(commonPoint(g,c),g.position(g.s))>96)return Infinity;
 const [hl,hw]=measureVehicle(c.id);
 return obstacleAt(g,c,x=>commonPoint(g,c,c.s+x),hl,hw,c.v,true)
}
// A square bounding box overstates the swept envelope of a rounded cab.
// Confirm that the occupied lengths of rail really meet on sharp bends.
// Sampling the whole consist also catches a tail still on the branch.
function distinctRails(g,t){
 const train=FLEET[t.model],a=[],b=[];
 const collect=(out,len,at)=>{
  const n=Math.ceil(len/.9);
  for(let i=0;i<=n;i++)out.push(at(i*len/n))
 };
 collect(a,g.m.length+g.consist,d=>g.position(g.s+g.consist-d,0,true));
 collect(b,train.length,d=>tramPoint(g,t,t.s-d));
 for(const p of a)for(const q of b)if((p[0]-q[0])**2+(p[1]-q[1])**2<2.52**2)return false;
 return true
}
function checkContact(g,old,dt){
 if(g.anarchy)return;
 if(g.bay||g.crash)return;
 if(g.age>=(g.scanDue||0)||!g.contacts){
  g.scanDue=g.age+.049;g.contacts=nearbyBodies(g);
  g.myBoxes=parts(g,g.m,g.s,true).map(sectionBox);
  if(g.coupled)g.myBoxes.push(...parts(g,g.fault.m,g.fault.s,false).map(sectionBox))
 }
 if(!g.contacts.length)return;
 const mid=g.position(g.s+(g.consist-g.m.length)*.5),reach=(g.consist+g.m.length)*.5+36;
 if(!g.contacts.some(o=>Math.abs(mid[0]-o.p[0])<reach&&Math.abs(mid[1]-o.p[1])<reach))return;
 const self=parts(g,g.m,g.s,true).map(sectionBox);
 if(g.coupled)self.push(...parts(g,g.fault.m,g.fault.s,false).map(sectionBox));
 for(const o of g.contacts){
  const r=o.cross&&!o.branch&&!o.shared?(g.m.length+g.consist)*.5+9:reach;
  if(Math.abs(o.p[0]-mid[0])>r||Math.abs(o.p[1]-mid[1])>r)continue;
  for(const a of self)for(const b of o.boxes){
   if(!overlaps(a.p,a.hl,a.hw,b.p,b.hl,b.hw,-.045))continue;
   if(typeof spbBridgeHeight==='function'){
    const hA=spbBridgeHeight(a.p[0],a.p[1])>0.8?1:0,hB=spbBridgeHeight(b.p[0],b.p[1])>0.8?1:0;
    if(hA!==hB)continue;
   }
   if(g.v<.04&&o.v<.04)continue;
   if(g.v<.05&&g.driven<2&&g.age<45)continue;
   if(!o.cross&&!o.shared&&!g.off&&Math.abs(g.span(o.t.s))>76){
    const main=!o.branch&&o.t.u>=o.t.start+FLEET[o.t.model].length;
    if(main){
     const here=g.position(g.s-g.m.length/2,0,true),there=tramPoint(g,o.t,o.t.s-FLEET[o.t.model].length/2);
     if(Math.cos(here[2]-there[2])<-.25)continue
    }
    if(distinctRails(g,o.t))continue
   }
   g.failure('Столкновение · '+o.name,g.lim);
   g.s=old;g.auto=false;g.v=g.a=g.step=0;g.impact=o.name;g.stats.events.push('ДТП · '+o.name);
   if(o.t)o.t.v=0;
   return
  }
 }
}

function volumeAt(g){
 const h=mod(g.t/3600,24);
 return (h<5?.21:h<6.5?.52:h<10?1.38:h<16?.94:h<20?1.43:h<22?.89:.48)*(g.o.weekend?.85:1)
}
const smoothRamp=u=>(u=clamp(u,0,1),u*u*(3-2*u));
function lanePose(path,car,s){
 const bend=car.bend;
 if(!bend)return path.at(s,0,true);
 const off=x=>bend.dy*smoothRamp((x-bend.from)/bend.rise)*smoothRamp((bend.to-x)/bend.fall);
 const p=path.at(s,off(s),true);p[2]+=Math.atan((off(s+.4)-off(s-.4))/.8);
 return p
}
function nearbyLane(row,s,end){
 return (JUNCTIONS.adjacent[row.lane.index]||[]).filter(([a,b])=>a<=s&&b>=end)
}
function hazardDistance(path,c,boxes){
 for(let d=1;d<=32;d+=1){
  const p=path.at(c.s+d,0,true);
  if(boxes.some(b=>overlaps(p,c.hl,c.hw,b.p,b.hl,b.hw,.12)))return d
 }
 return Infinity
}
function manoeuvre(g,road,row,c,lead,blocked,boxes){
 if(JUNCTIONS.shifts[row.lane.index]?.some(([s])=>Math.abs(s-c.s)<90))return;
 if(c.bend||c.turn||c.hw>1.16||row.barrier!==null||c.s>row.to-18)return;
 const path=row.lane.path,near=boxes.filter(b=>distance(c.p,b.p)<46);
 const d=near.length?hazardDistance(path,c,near):Infinity;
 const pass=lead&&lead.v>1.4&&lead.v<c.cruise-1.55&&lead.s-c.s<29&&lead.s-c.s>10&&c.v>3&&c.bold>.32;
 if(!pass&&!Number.isFinite(d))return;
 if(!isFinite(d)&&lead?.bend)return;
 const sides=nearbyLane(row,c.s,c.s+(isFinite(d)?d+14:46));
 if(!isFinite(d)&&(!sides.length||row.rules.some(r=>c.s<r.b+7&&r.stop<c.s+68)))return;
 const options=[];
 if(isFinite(d)){
  const own=1.67-c.hw-.09;
  for(let a=.25;a<own+.21;a+=.21)for(let sign of [-1,1])options.push([sign*Math.min(a,own),null]);
 }
 for(const link of sides){
  const dest=road.rows.get(link[2]);
  if(!dest||dest.barrier!==null)continue;
  const shift=link[3];
  if(!isFinite(d)&&shift>0)continue;
  if(dest.rules.some(r=>r.stop<c.s+link[4]+55&&r.b>c.s+link[4]-5&&!r.open))continue;
  options.push([shift,link])
 }
 for(const [dy,link]of options){
  const rise=link?Math.min(14,Math.max(9,c.v*1.55)):Math.min(8,Math.max(3,d-1));
  const to=c.s+(isFinite(d)?d+11+rise:Math.max(52,lead.s-c.s+35));
  if(to>=row.to-3||link&&link[1]<to)continue;
  if(link){
   const dest=road.rows.get(link[2]),at=c.s+link[4];
   if(dest.cars.some(z=>z.s>at-8-z.v*1.45&&z.s<at+20+c.v*1.6))continue
  }
  const bend={from:c.s,to,dy,rise,fall:rise,link,pass:!isFinite(d)};
  let safe=true;
  for(let s=c.s+.5;s<to;s+=1.1){
   const p=lanePose(path,{bend},s);
   if(near.some(b=>overlaps(p,c.hl,c.hw,b.p,b.hl,b.hw,.14))||blocked(c,p)){safe=false;break}
  }
  if(safe){c.bend=bend;road.changes=(road.changes||0)+1;return}
 }
 if(isFinite(d))c.obstacle=c.s+Math.max(0,d-1.8)
}
for(const [i,shifts] of Object.entries(JUNCTIONS.shifts)){
 if(!shifts.length)continue;
 const path=corridors[i].path,base=path.at.bind(Object.create(path,{at:{value:Path.prototype.at}}));
 const offset=x=>shifts.reduce((v,[s,d])=>v+d*smoothRamp((38-Math.abs(x-s))/17),0);
 path.at=function(s,y=0,smooth=false){
  const p=base(s,y+offset(s),true);
  if(smooth){
   const a=base(s-2,offset(s-2),true),b=base(s+2,offset(s+2),true);
   p[2]=Math.atan2(b[1]-a[1],b[0]-a[0])
  }
  return p
 }
}

