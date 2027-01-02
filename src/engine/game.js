
// v12 Live Passenger Demand & Trip Challenges helpers
function spbRushFactor(skyT, dayIdx){
 const h=mod((skyT??36000)/3600,24);
 const wknd=dayIdx===1?0.72:1.0;
 const am=Math.exp(-((h-8.5)**2)/2.2)*0.85;
 const pm=Math.exp(-((h-18.2)**2)/2.6)*0.95;
 return clamp((0.45+am+pm)*wknd,0.28,1.55);
}
function spbFreeTransfers(g){
 if(!g||!g.freeDrive||typeof WORLD==='undefined'||!Array.isArray(WORLD.transfers))return [];
 const cur=String((typeof ROUTE_META!=='undefined'&&ROUTE_META?.id)||'64');
 return WORLD.transfers.filter(tr=>tr.from===cur&&Math.abs((g.s||0)-tr.fromS)<=95);
}
function spbSerializeFreeSession(g,toRoute,toS){
 return {
  route:String(toRoute),
  s:Number(toS)||0,
  v:Number(g.v)||0,
  skyT:Number(g.skyT??g.t)||46800,
  t:Number(g.t)||46800,
  load:Math.round(g.load||0),
  anarchy:!!g.anarchy,
  model:g.o?.model||0,
  season:g.o?.season??3,
  day:g.o?.day||0,
  weather:g.o?.weather||0,
  freeStats:{...(g.freeStats||{dist:0,maxKmh:0,swFlips:0,stopsDone:0,em:0})},
  ts:Date.now()
 };
}
function spbJumpRoute(g,toRoute,toS){
 const snap=spbSerializeFreeSession(g,toRoute,toS);
 try{if(typeof sessionStorage!=='undefined')sessionStorage.setItem('tramSpbFreeSession1',JSON.stringify(snap))}catch{}
 if(typeof location!=='undefined'){
  location.search='?route='+encodeURIComponent(snap.route)+'&free=1&s='+encodeURIComponent(String(Math.round(snap.s)));
 }
 return snap;
}
function spbRestoreFreeSession(g){
 try{
  if(typeof sessionStorage==='undefined')return false;
  const raw=sessionStorage.getItem('tramSpbFreeSession1');
  if(!raw)return false;
  const snap=JSON.parse(raw);
  sessionStorage.removeItem('tramSpbFreeSession1');
  if(!snap||!Number.isFinite(snap.s))return false;
  const L=g.line?.len||10000;
  g.s=Math.max(5,Math.min(L-5,snap.s));
  g.v=Math.max(0,Number(snap.v)||0);
  g.skyT=Number.isFinite(snap.skyT)?snap.skyT:g.skyT;
  g.t=Number.isFinite(snap.t)?snap.t:g.t;
  g.load=Math.max(0,Math.round(snap.load||g.load));
  g.anarchy=!!snap.anarchy;
  g.freeDrive=true;
  if(snap.freeStats)g.freeStats={...g.freeStats,...snap.freeStats};
  return true;
 }catch{return false}
}
function spbFreeQuests(g){
 const fs=g.freeStats||{dist:0,maxKmh:0,swFlips:0,stopsDone:0,em:0};
 const distKm=fs.dist/1000;
 const carried=g.picked||0;
 const viol=g.viol||0;
 const em=fs.em||0;
 const qs=[
  {id:'dist2',label:'Проехать 2 км без штрафов',ok:distKm>=2&&viol===0,prog:Math.min(2,Math.round(distKm*10)/10)+'/2 км'},
  {id:'smooth',label:'Плавное торможение: 0 экстренных',ok:em===0&&distKm>=0.5,prog:em===0?'0 экстр.':em+' экстр.'},
  {id:'stop1',label:'Остановиться у следующей платформы',ok:(fs.stopsDone||0)>=1,prog:(fs.stopsDone||0)+'/1'},
  {id:'sw1',label:'Переключить стрелку на развилке',ok:(fs.swFlips||0)>=1,prog:(fs.swFlips||0)+'/1'},
  {id:'spd50',label:'Разогнаться до 50 км/ч',ok:(fs.maxKmh||0)>=50,prog:Math.round(fs.maxKmh||0)+'/50 км/ч'},
  {id:'pax40',label:'Перевезти 40 пассажиров',ok:carried>=40,prog:carried+'/40'},
 ];
 const stars=qs.filter(q=>q.ok).length;
 if(typeof localStorage!=='undefined'&&g.freeDrive){
  try{
   const prev=+(localStorage.getItem('tramSpbFreeBest1')||0);
   if(stars>prev)localStorage.setItem('tramSpbFreeBest1',String(stars));
  }catch{}
 }
 return qs;
}
function spbChallenges(g){
 const delayMin=Math.abs((g.lastDelay||0))/60;
 const carried=g.stats?.carried||g.picked||0;
 const emCount=g.stats?.em||0;
 const violCount=g.viol||0;
 return [
  {id:'punctual',label:'Точность (≤2 мин)',ok:delayMin<=2,prog:Math.round(delayMin*10)/10+' мин'},
  {id:'smooth',label:'Плавное вождение',ok:emCount===0,prog:emCount===0?'0 экстр.':emCount+' экстр.'},
  {id:'clean',label:'Без штрафов',ok:violCount===0,prog:violCount===0?'0 нар.':violCount+' нар.'},
  {id:'pax',label:'Перевезти ≥30 пасс.',ok:carried>=30,prog:carried+'/30'},
 ];
}
function spbSaveRecord(g){
 try{
  const rid=String(ROUTE_META?.id||'64'),key='tramSpbRecords1';
  const stored=JSON.parse(localStorage.getItem(key)||'{}');
  const all=stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{};
  const raw=all[rid],cur=raw&&typeof raw==='object'?raw:{};
  const ch=spbChallenges(g),stars=g.anarchy?0:ch.filter(x=>x.ok).length;
  all[rid]={
   bestStars:Math.max(Number(cur.bestStars)||0,stars),
   bestPax:Math.max(Number(cur.bestPax)||0,g.stats?.carried||g.picked||0),
   trips:(Number(cur.trips)||0)+1
  };
  localStorage.setItem(key,JSON.stringify(all));
  return {stars,best:all[rid]};
 }catch{return {stars:0,best:null}}
}


function spbSignalState(sig, t){
 const cycle=46, ph=((t+sig[4]*cycle)%cycle+cycle)%cycle;
 let auto='red', tramOpen=false, pedOpen=false;
 if(ph<22){auto='green';tramOpen=true;pedOpen=false}
 else if(ph<25){auto='yellow';tramOpen=false;pedOpen=false}
 else if(ph<44){auto='red';tramOpen=false;pedOpen=true}
 else{auto='redyellow';tramOpen=false;pedOpen=false}
 return {auto,tramOpen,pedOpen,ph};
}
let _spbBridgeCache=null;
function spbBridgeData(){
 if(_spbBridgeCache!==null)return _spbBridgeCache;
 const b=(typeof WORLD!=='undefined'&&WORLD&&WORLD.bridge)||null;
 if(!b||!Array.isArray(b.pts)||b.pts.length<2){_spbBridgeCache=false;return false}
 const pts=b.pts, cum=[0];
 for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 const total=cum[cum.length-1]||1;
 _spbBridgeCache={name:b.name,pts,cum,total,width:b.width||32,ramp:b.rampLen||130,maxH:b.maxHeight||12};
 return _spbBridgeCache;
}
function spbBridgeHeight(x,y){
 const b=spbBridgeData();if(!b)return 0;
 const pts=b.pts,ramp=b.ramp;
 let bestD=Infinity,bestS=0;
 for(let i=0;i<pts.length-1;i++){
  const ax=pts[i][0],ay=pts[i][1],bx=pts[i+1][0],by=pts[i+1][1];
  const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy||1;
  const f=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l2));
  const px=ax+dx*f,py=ay+dy*f,d=Math.hypot(x-px,y-py);
  if(d<bestD){bestD=d;bestS=b.cum[i]+Math.sqrt(l2)*f}
 }
 if(bestD>b.width*0.75)return 0;
 let h=1;
 if(bestS<ramp*0.55)h=bestS/(ramp*0.55);
 else if(bestS>b.total-ramp*0.55)h=(b.total-bestS)/(ramp*0.55);
 h=Math.max(0,Math.min(1,h));
 const arch=Math.sin(Math.PI*Math.max(0,Math.min(1,bestS/b.total)));
 return (h*0.7+arch*0.3)*b.maxH;
}

const tick=1/60;
class Game{
 constructor(o){
  this.o=o;this.line=LINES[o.track??+o.depot];this.m=FLEET[o.model];this.list=this.line.stops;
  this.start=o.start;this.idx=o.start;this.s=this.stop.s+this.m.length/2;this.nextS=this.s;this.t=o.time;this.skyT=o.time;this.due=o.time;this.load=Math.round((this.m.nom||200)*0.22*spbRushFactor(o.time,o.day));this.v=0;this.a=0;this.step=0;this.dir=1;
  this.rate=0;this.seed=rng(75489+o.start+o.time);this.age=0;this.batt=1;this.range=o.ext?SERVICE.battery:this.m.range;
  this.panto=+this.wire;this.pant=this.wire;this.bat=!this.wire;this.onBatterySection=!this.wire;this.on=true;this.em=false;this.lamp=true;this.inside=true;this.sand=false;this.wiper=false;this.blink=0;
  this.stepScale=SERVICE.step.slice();this.sign=0;this.score=0;this.served=0;this.missed=0;this.picked=0;this.dropped=0;this.viol=0;this.events=[];this.auto=o.auto;this.anarchy=!!o.anarchy;this.freeDrive=!!o.freeDrive;this.freeStats={dist:0,maxKmh:0,swFlips:0,stopsDone:0,em:0};this.driven=0;
  this.note='';this.until=0;this.busy=0;this.people=[];this.queues=new Map;this.walk=[];this.door=0;this.past=[];this.state='shut';this.handled=false;this.reopen=false;this.announced=false;
  this.switches=this.line.changes.map(w=>({...w,actual:((w.depot&&o.depot)||(o.hard&&w.s>this.s+7))?-w.key:w.key,lock:false,flip:0}));
  this.sigs=this.line.signals.map(s=>({s,hold:-1,red:false}));this.hazards=[];this.other=[];this.bell=-10;this.jerk=0;
  this.rand=rng(1024+o.time+this.idx);this.initWork();this.spawnOthers();this.hazardsForRun();this.spawnQueue();this.checkpoint();this.inspect();
 }
 get stop(){return this.list[this.idx]}
 get dist(){return this.nextS-this.s}
 get here(){return Math.abs(this.dist)<=SERVICE.stopRadius&&this.v<.06}
 get wire(){return voltage(this.line,this.s-this.m.shoe)}
 get power(){return this.on&&((this.panto>.98&&this.wire)||(this.bat&&this.batt>0&&this.panto<.02))}
 get active(){return !this.walker&&!this.incident&&!this.job&&!this.finished&&this.on&&this.dir!==0&&!this.em&&this.state==='shut'}
 get wait(){return this.queues.get(this.idx)||[]}
 get acc(){return (1+.16*(this.o.weather>=2)+.18*this.people.length/this.m.max)}
 get lim(){
  let l=limit(this.line,this.s,this.m);
  if(this.coupled)l=Math.min(l,10,limit(this.line,this.s+this.consist,this.fault.m));
  return Math.min(l,this.dir<0?15:60,this.inYard()?(this.inWash()?5:10):60)
 }
 get gap(){return this.line.len}
 position(s,y=0,sm=false){const bayOff=ROUTE_META?.bayOffset??null;if(this.bay&&bayOff!=null&&Math.abs(s-bayOff)<700)return this.bay.track.at(this.bay.center+s-bayOff,y,sm);return this.off&&s>this.off.start?this.off.path.at(s-this.off.start,y,sm):this.line.track.at(s,y,sm)}
 log(msg,flash=2.8){if(flash){this.note=msg;this.until=this.age+flash}this.events.unshift(clock(this.t)+'  '+msg);this.events.length=Math.min(300,this.events.length)}
 sound(k){if(this.fx)this.fx(k)}
 say(...seq){if(this.speech)this.speech(seq)}
 announceTTS(text,urgent=false){if(this.sayText&&!this.service)this.sayText(text,urgent)}
 span(s){return mod(s-this.s+this.gap/2,this.gap)-this.gap/2}
 copyRun(source){
  const keep=[this,...LINES,...LINES.flatMap(l=>[l.track,l.stops,...l.stops]),...FLEET,...this.line.changes.flatMap(w=>[w.alt,w.stations,w.other])];
  const seen=new Map(keep.map(x=>[x,x]));
  function copy(x){
   if(typeof x==='function'&&x.fork)return x.fork();
   if(!x||typeof x!=='object')return x;
   if(seen.has(x))return seen.get(x);
   if(ArrayBuffer.isView(x))return x.slice();
   const v=x instanceof Map?new Map:x instanceof Set?new Set:Array.isArray(x)?[]:Object.create(Object.getPrototypeOf(x));
   seen.set(x,v);
   if(x instanceof Map)for(let [k,u] of x)v.set(copy(k),copy(u));
   else if(x instanceof Set)for(let u of x)v.add(copy(u));
   else for(let k of Object.keys(x))v[k]=copy(x[k]);
   return v
  }
  return copy(source)
 }
 checkpoint(){
  if(this.crash||this.off||this.incident)return;
  const {back,traffic,contacts,myBoxes,lighting,sound,...run}=this;
  this.back=this.copyRun(run)
 }
 reset(){
  const b=this.copyRun(this.back);
  for(const key of Object.keys(this))if(!['sound','back'].includes(key))delete this[key];
  Object.assign(this,b,{traffic:null,contacts:null,myBoxes:null,auto:false,sign:0,v:0,a:0,step:0,em:false,impact:null,crash:null,over:null});
  this.walkKeys.clear();this.inspect();this.log('Возврат · '+this.stop.name)
 }
 arcStep(old){
  if(this.panto<.98||!this.wire||!this.on||!(this.step||this.em))return;
  let a=old-this.m.shoe,b=this.s-this.m.shoe;
  if(a>b)[a,b]=[b,a];
  const hit=s=>a<s&&s<=b;
  if(Math.floor(a/3000)!==Math.floor(b/3000)||this.switches.some(w=>!w.remote&&hit(w.s-12.5))||this.line.wire.some(([x,y])=>hit(x-.1)||hit(y+.1)))this.arc=this.age
 }
 hazardsForRun(){
  let L=this.gap;this.hazards=[];if(this.bay)return;let z=this.line.zebra;
  for(let i=0;i<(this.o.depot?6:20);i++){let k=(i+.22+.55*this.rand())*L/(this.o.depot?6:20),s=z.find(v=>v>k);if(s!=null&&!this.hazards.some(p=>p.s===s)&&Math.abs(this.span(s))>75)this.hazards.push({s,kind:'ped',y:8.6,signal:nearSignal(this,s),safe:true})}


 }
 newPerson(z){
  let r=this.seed,n=z.index+1,options=[],w=0;
  for(let i=n;i<this.list.length;i++){
   let q=this.list[i];w+=(q.off+1)*Math.exp(-(i-n)/15);options.push([i,w]);if(q.end)break
  }
  const choice=r()*w,dest=options.find(q=>q[1]>=choice)?.[0]??n;
  return {dest,color:Math.floor(r()*12),f:r(),from:r(),seat:-1}
 }
 spawnQueue(){
  let z=this.stop;if(this.queues.has(this.idx))return;
  let q=[];this.queues.set(this.idx,q);
  if(z.end||this.service)return;
  let n=demand(z,this.t,this.o.weekend,clamp(1+(this.t-this.due)/(headway(this.t,this.o.weekend)*60),.15,3),this.o.density);
  for(let i=0;i<Math.min(390,Math.floor(n+this.seed()));i++)q.push(this.newPerson(z));
  assignPlaces(this,z,q);
 }
 personSlot(p){
  let m=this.m,n=p.seat,s=n<m.seats;
  if(s){let row=Math.floor(n/3),x=2.1+(m.length-3.35)*(row+.45)/Math.ceil(m.seats/3);
   return [x,[-.94,-.5,.9][n%3]]}
  let j=n-m.seats;return [1.65+(m.length-2.6)*(Math.floor(j/4)+.5)/Math.ceil((m.max-m.seats)/4),[-.76,-.28,.19,.65][j%4]]
 }
 open(){
  if(!this.on||this.v>.07){this.log('Остановите вагон перед открытием дверей');return}
  if(this.state==='closing'||this.state==='warning'){this.closeRequest=false;this.state='opening';this.log('Повторное открытие');this.sound('door');return}
  if(this.state!=='shut')return;
  this.closeRequest=false;this.state='opening';this.step=0;this.sound('door');if(this.stop){const _nm=nameOf(this.stop);this.announceTTS(this.stop.end?'Конечная остановка: '+_nm:'Остановка: '+_nm,true)}this.reopen=false;this.waited=0;this.rate=0;this.busy=0;this.ports=entrances(this.m);this.portAt=0;
  if(this.here&&!this.service){this.handled=true;this.spawnQueue();this.exit=this.people.filter(p=>p.dest<=this.idx||this.stop.end);this.boarded=0;this.alighted=0}
  else this.log('Двери открыты вне остановки')
 }
 close(){
  if(this.state==='opening'){this.closeRequest=true;return}if(this.state!=='open')return;
  // Freeze new admissions on the button edge. Anyone still far from
  // a threshold retraces their steps. Only an occupied doorway can delay it.
  this.closeRequest=false;this.state='warning';this.warning=this.age+1.23;this.sound('beep');{const _nx=this.list[(this.idx+1)%this.list.length];if(_nx&&!this.stop?.end)this.announceTTS('Осторожно, двери закрываются. Следующая остановка: '+nameOf(_nx),false)}
  for(const w of this.walk){
   if(!['in','out'].includes(w.type)||w.gate-w.path.len*w.u<=.81)continue;
   if(w.type==='in'){
    this.people.splice(this.people.indexOf(w.p),1);this.picked--;this.boarded--;w.p.boarding=false;
   }else{this.people.push(w.p);this.dropped--;this.alighted--;this.exit.push(w.p)}
   const pos=walkPosition(w),points=[pos,...w.path.p.slice(0,binary(w.path.d,w.u*w.path.len)).reverse()];
   w.path=new Path(points);w.time=Math.max(.02,w.path.len/w.speed);w.u=0;w.type=w.type==='in'?'return':'inside';
   w.pause=0;if(w.type==='inside')w.p.boarding=true
  }
 }
 exchange(dt){
  this.busy-=dt;
  footTraffic(this,dt);
  for(let w of this.walk){
   if(w.type==='away')continue;
   if(w.pause>0){w.pause-=dt;continue}
   if(w.type==='in'||w.type==='out'){
    const d=w.u*w.path.len;
    if(d<w.gate-.36&&d+dt*w.speed>=w.gate-.89&&this.walk.some(q=>q!==w&&q.port===w.port&&q.type===w.type&&q.u*q.path.len>d&&q.u*q.path.len<q.gate+.42))continue
   }
   w.u+=dt/w.time
  }
  for(let w of this.walk)if(w.u>=1){
   if(w.type==='in'||w.type==='inside')w.p.boarding=false;
   if(w.type==='return'){const q=this.queues.get(w.index)||this.past.find(v=>v.z.index===w.index)?.queue;q?.push(w.p)}
   if(w.type==='out'){w.type='away';w.u=0;w.time=w.exitPath.len/w.speed;delete w.port;delete w.path}
  }
  this.walk=this.walk.filter(w=>w.u<1);
  if(this.state==='opening'&&(this.door=Math.min(1,this.door+dt*1.05))>=1)this.state='open';
  if(this.state==='open'){
   this.waited+=dt;
   if(!this.closeRequest&&this.handled&&this.age>=this.portAt&&boardingClear(this,this.stop)&&(this.exit.length||this.wait.length&&this.people.length<this.m.max)){
    this.portAt=this.age+.14;lineUp(this,parts(this,this.m,this.s,true))
   }
  }
  if(this.closeRequest&&this.state==='open')this.close();
  if(this.state==='warning'&&this.age>=this.warning){
   if(this.walk.some(w=>(w.type==='in'||w.type==='out')&&w.u*w.path.len<w.gate+.62))return;
   this.state='closing';this.sound('door')
  }
  if(this.state==='closing'){
   this.door=Math.max(0,this.door-dt*.9);
   if(!this.door){
    this.walk=this.walk.filter(w=>{if(w.type==='inside'||w.type==='in'){w.p.boarding=false;return false}return true});
    this.state='shut';if(this.handled)this.advance(true)}
  }
 }
 transfer(out,index,slot,sections){
  const m=this.m,p=(out?this.exit:this.wait).splice(index,1)[0],j=slot.j,d=slot.x;
  if(out){
   this.people.splice(this.people.indexOf(p),1);this.alighted++;this.dropped++;
  }else{
   const occupied=new Set(this.people.map(x=>x.seat));
   let best=Infinity;
   for(let seat=0;seat<m.max;seat++){
    if(occupied.has(seat))continue;
    const cost=Math.abs(this.personSlot({seat})[0]-d)+(seat<m.seats?0:30);
    if(cost<best){best=cost;p.seat=seat}
   }
   p.boarding=true;this.people.push(p);this.picked++;this.boarded++
  }
  const pos=this.personSlot(p),gate=slot.gate;
  const points=landAtDoor(this,this.stop,gate,p,out),street=points[0];
  points.push(gate,inTram(sections,m,d,.14));
  for(let x of m.sections.slice(1,-1).sort((a,b)=>(a-b)*Math.sign(pos[0]-d))){
   if((x-d)*(x-pos[0])<0)points.push(inTram(sections,m,x,.14))
  }
  points.push(inTram(sections,m,pos[0],.14),inTram(sections,m,...pos));
  let pts=points.map(a=>a.slice(0,2)).filter((a,i)=>!i||distance(a,points[i-1])>.001);
  const path=new Path(out?pts.reverse():pts),speed=(1.03+.23*p.from)*(this.o.weather>=2?.91:1);
  const gateIndex=path.p.findIndex(v=>distance(v,gate)<.01);
  this.walk.push({platform:this.stop,index:this.idx,gate:path.d[gateIndex]??0,exitPath:out?leavePlatform(this,this.stop,p,street):null,type:out?'out':'in',p,path,u:0,time:path.len/speed,speed,leave:street[2]+(p.from>.5?0:Math.PI),door:j,port:slot.i});
  const spacing=passageGap(slot,this.people.length/m.max);
  const w=this.walk.at(-1),offset=Math.max(0,slot.threshold-this.age-w.gate/speed||0);
  w.pause=offset;slot.threshold=this.age+offset+w.gate/speed+spacing;
  slot.free=this.age+spacing+offset;
  if(out)slot.outUntil=slot.threshold;
  this.busy=.12
 }
 pavement(z=this.stop){return !!z.roadside}
 advance(good){
  let z=this.stop;
  if(this.wait.length)this.past.push({z,queue:this.wait,at:this.t});
  this.queues.delete(this.idx);this.handled=false;
  this.lastDelay=z.end?(this.arrival??this.t)-this.due:this.t-this.departure;this.lastStop=z;this.lastArrival=this.arrival;this.arrival=null;this.notified=false;
  if(good){this.served++;this.score+=Math.max(20,100-Math.round(Math.abs(this.t-this.due-16)/2));this.log(nameOf(z)+'   +'+this.boarded+'   −'+this.alighted,1.6)}
  else{this.missed++;this.score-=70;this.log('Пропуск • '+nameOf(z))}
  this.idx=(this.idx+1)%this.list.length;this.nextS+=z.gap;this.due+=this.plan.times[this.idx]!=null?this.plan.times[this.idx]-this.plan.times[z.index]+z.dwell-(this.stop.end?0:this.stop.dwell):z.run+z.dwell;this.announced=false;
  if(this.s>=this.gap){this.s-=this.gap;this.nextS-=this.gap;this.hazardsForRun()}
  this.afterStop(z,good);
  if(good&&!this.service){
   if(z.end||this.finished)this.say(74);
   else this.departVoice={line:this.line,index:this.idx,s:this.s}
  }
 }
 signal(c){return railAspect(this,this.line.nodes.get(c.s)??0)%3}
 inspect(){
  this.sw=this.switches.find(w=>w.s>=this.s-this.m.length-1&&!w.passed)||this.switches[0];
  this.sig=this.sigs[binary(this.sigs,this.s+this.consist,x=>x.s)]||this.sigs[0];
  this.block=Infinity;this.reason='';this.slow=Infinity;
  for(let c of this.other){if(c.retired)continue;let d=this.span(c.s)-FLEET[c.model].length-4-this.consist;if(d>-4&&d<this.block){this.block=d;this.reason='Вагон '+c.line}}
  this.workBlock();if(this.bay||!this.sig)return;let d=this.span(this.sig.s)-this.consist;let mustStop=this.signal(this.sig)!==1;
  if(this.auto&&d>0&&d<150&&this.v>.2){
   const k=this.line.nodes.get(this.sig.s),plan=k==null?null:plans[k],u=plan?controllerTime(this,k):0,pred=d/Math.max(this.v,1);if(!plan)return;
   if(!plan.rail&&u<plan.a&&u+pred>plan.a-1&&d>this.v*this.v/2.65+this.v*1.25)mustStop=true;
   if(plan.rail&&u+pred>=plan.railEnd-.55&&d>this.v*this.v/2.65+this.v*1.25)mustStop=true;
   if(!plan.rail&&u>=plan.a&&u<plan.a+plan.amber&&u+pred<plan.a+plan.amber-.1)mustStop=false
  }
  if(d>0&&mustStop&&d-3<this.block){this.block=d-3;this.reason='Светофор'}
  for(let h of this.hazards){let x=this.span(h.s);if(h.done||x<0||x>115)continue;
   if(x-5<this.block&&h.live&&!h.safe){this.block=x-5;this.reason='Пешеход • звонок'}
  }
 }
 bellNow(){
  this.bell=this.age;this.sound('bell');
  for(let h of this.hazards){let d=this.span(h.s);if(d>0&&d<105&&!h.finished){
   h.alert=true;h.safe=h.y>2.25;h.hurry=h.y<=2.25;h.retreat=h.y>0&&d/Math.max(.5,this.v)<3.1
  }}
 }
 hazardsStep(dt){
  for(const h of this.hazards){
   let d=this.span(h.s)-this.consist;if(h.finished||h.done||d<-66||d>155)continue;
   if(!h.live){
    if(!h.signal){h.done=true;continue}
    const k=this.line.nodes.get(h.signal.s),phase=k==null?null:plans[k];
    if(!phase){h.done=true;continue}
    const t=controllerTime(this,k);
    if(!walkAspect(this,k,0)||(phase.walk?(phase.together?phase.total:phase.railStart):phase.end)-t<16||d<5||railBusy(this,phase))continue;
    h.live=true;h.alert=true;h.safe=false;
   }
   if(h.hit)continue;
   h.speed=-(this.o.weather>=2?1.13:1.33);
   h.y+=h.speed*dt;h.safe=h.y<-2.35;
   if(h.y<=-11.9){h.speed=0;h.y=-11.9;h.done=true}
   if(d<1.6&&d>=-this.m.length&&Math.abs(h.y)<1.64&&this.v>.25&&!h.hit){h.hit=true;this.collision(h)}
  }
 }
 switchesStep(old,dt){
  for(let w of this.switches){
   let d=this.span(w.s);w.flip=Math.max(0,w.flip-dt);
   if(d>180||d< -120){w.passed=false;w.lock=false;continue}
   let shoe=d+this.m.shoe,other=this.other.some(c=>this.span(c.s)-d>=0&&this.span(c.s)-d<29);
   w.lock=other||d<=this.m.bogies[0]+.9+this.consist&&d> -this.m.bogies.at(-1)-.9;
   if(w.snow)continue;
   if(!w.lock&&(w.remote?d>6&&d<65&&this.sign:shoe<=12.5&&shoe+this.s-old>12.5)){
    if(this.sign&&(w.remote||!this.step&&this.panto>.97)){if(w.actual!==this.sign){w.actual=this.sign;w.flip=.5;this.sound('turn');this.log('Стрелка переведена '+(w.actual>0?'вправо':'влево'))}}
    else if(w.actual!==w.key)this.log('Команда не принята • проверьте выбег')
   }
   if(d< -this.m.bogies[0]&&!w.passed){w.passed=true;this.sign=0;
    if(w.key!==w.actual&&!this.off){this.off={start:this.s+d,path:w.other};this.log('Уход с маршрута по стрелке',6)}
    this.sound('joint')
   }
  }
  if(this.off&&this.s-this.off.start>Math.min(48,this.off.path.len-2))this.failure('Уход с маршрута',this.lim)
 }
 failure(why,lim){if(this.anarchy)return;if(!this.over&&!this.crash){this.crash={why,lim,speed:this.v*3.6,at:this.age};this.em=true;this.step=0;this.sound('crash');this.log(why)}}
 pilot(){
  if(this.stage==='approach'){this.step=this.faultGap<1.38?-4:1;return}
  this.dir=1;this.on=true;this.sand=this.o.weather>1;this.em=false;this.sign=0;
  if(this.state!=='shut'){if(this.state==='open'&&this.waited>4&&(!this.handled||this.t>=this.departure-3.3)&&this.busy<=0&&!this.walk.some(w=>['out','in'].includes(w.type))&&(!this.handled||(!this.wait.length||this.people.length>=this.m.max)&&!this.exit.length))this.close();return}
  if(this.here&&Math.abs(this.dist)<6.6){if(!this.service)this.open();else this.passService();return}
  let v=this.v,k=this.o.weather===3?.65:.86,target=Math.min(13.45,this.lim/3.6-.41);if(this.coupled)target=2.28;
  if(this.line.yards.length){
   let s=yardS(this);
   for(const [a,b,max] of [[-127,370,10],[199,297,5]])if(s<b&&s+200>a)target=Math.min(target,Math.sqrt((max/3.6-.42)**2+1.35*Math.max(0,a-s-v*1.35-4)))
  }
  k=Math.max(.44,k+Math.min(0,this.grade())*9.81);
  const posts=this.line.posts,base=mod(this.s,this.gap),j=binary(posts,base,postAt);
  for(let i=0;i<posts.length;i++){const [a,l]=posts[(j+i)%posts.length],d=mod(a-base,this.gap);if(d>220)break;target=Math.min(target,Math.sqrt((l/3.6-.64)**2+2*k*Math.max(0,d-5-v*1.32)))}
  let d=Math.min(this.dist,this.block);target=Math.min(target,Math.sqrt(Math.max(0,2*k*(d-1-v*.93))));
  if(this.dist<6&&this.dist>=0&&this.block>this.dist&&v<.35)target=0;
  for(let h of this.hazards)if(!h.done&&!h.alert&&h.kind==='ped'&&this.span(h.s)>5&&this.span(h.s)<78&&!h.safe)this.bellNow();
  // Keep the selected notch within a small deadband. A release must
  // restart from rest, including after an obstacle at a switch.
  const diff=target-v-this.a*.48;
  if(v<.12&&d>=1.6&&this.power&&target>0)this.step=target>2?3:1;
  else if(diff>.38)this.step=diff>2?4:diff>.85?2:1;
  else if(diff<-.28)this.step=diff< -1.6?-4:diff<-.7?-2:-1;
  else if(this.step>0&&diff>.1)this.step=1;
  else this.step=0;
  if(d<1.6&&v<.7)this.step=-3;
  if(this.coupled&&this.lim===10&&this.v>2.42)this.step=-2;
  for(let w of this.switches){let x=w.s-this.s;if(x>3&&x<34+this.consist&&w.actual!==w.key){this.sign=w.key;if(x<=16&&x>6&&v>.8&&this.step>0)this.step=0}}
 }
 update(dt=tick){
  if(this.over||this.finished||this.summary)return;
  if(this.impact){this.age+=dt;if(this.age-this.crash.at>.92)this.over=this.crash;return}
  this.age+=dt;this.t+=dt;this.skyT=mod((this.skyT??this.t)+dt*60,86400);this.timeline(dt);
  if(this.dist<230)this.spawnQueue();
  if(this.past.length&&Math.abs(this.span(this.past[0].z.s))>230)this.past.shift();
  if(this.wait.length<360&&this.dist<230&&!this.handled&&!this.service&&!this.stop.end){
   this.rate+=dt*demand(this.stop,this.t,this.o.weekend,1,this.o.density)/(60*headway(this.t,this.o.weekend));
   if(this.rate>=1){this.wait.push(this.newPerson(this.stop));assignPlaces(this,this.stop,this.wait);this.rate--}
  }
  if(!this.bay&&!this.intro&&this.service&&this.stage!=='prep'){this.intro=true;scenarioVoice(this)}
  nextVoice(this);
  if(this.here&&!this.saved&&this.state==='shut'){this.checkpoint();this.saved=true}
  if(!this.here)this.saved=false;
  if(this.dist< -SERVICE.stopRadius-1&&!this.handled&&!this.service)this.advance(false);
  if(this.age>=(this.nextAI||0)){this.lastAiTime=this.age;this.nextAI=this.age+.099;this.ai(.1);
   // Read the current poses, not the last scan before the cars moved.
   if(this.auto&&this.traffic){this.contacts=nearbyBodies(this);this.scanDue=this.age+.049;this.myBoxes=parts(this,this.m,this.s,true).map(sectionBox)}
   this.inspect();if(this.auto&&!this.crash&&!this.walker&&!this.incident&&!this.job&&!['prep','call','rig','clear','permit','linked','detach','parked','ready','returnCab'].includes(this.stage))this.pilot()}
  if(this.handled||this.state!=='shut'||this.walk.length)this.exchange(dt);
  const collector=mod(this.s-this.m.shoe,this.gap);
  const offGrid=this.line.wire.some(([a,b])=>collector>=a-(this.dir<0?1:32)&&collector<=b+(this.dir<0?32:1));
  if(offGrid){this.pant=false;this.bat=true;this.onBatterySection=true}
  else if(this.onBatterySection||this.auto){this.pant=true;this.bat=false;this.onBatterySection=false}
  this.panto=clamp(this.panto+dt*(this.pant?.75:-.75),0,1);
  let old=this.s,v=this.v,lim=this.lim,step=this.active?this.step:Math.min(0,this.step);
  let slope=this.grade();
  [this.v,this.a,this.slip]=dynamics(v,this.a,dt,this.m,this.brakeLoad(),step,this.em,this.o.weather,this.sand,this.power,slope,+(lim<=35),this.stepScale,this.anarchy);
  if(v<.04&&(!this.active||step<=0||!this.power))this.a=this.v=0;
  if(this.v<.12&&(step<0||this.em))this.v=this.a=0;
  let dx=(v+this.v)*.5*dt*(this.dir<0?-1:1);
  dx=this.protect(dx);
  this.s+=dx;if(this.auto&&this.v>this.lim/3.6){this.v=this.lim/3.6;this.a=Math.min(0,this.a)}
  if(!this.anarchy&&this.v>.2&&spbBridgeData()){const p0=this.position(this.s),p1=this.position(this.s+6),dh=spbBridgeHeight(p1[0],p1[1])-spbBridgeHeight(p0[0],p0[1]);if(Math.abs(dh)>.01)this.v=Math.max(0,this.v-Math.sign(this.dir||1)*(dh/6)*1.8*dt)}this.driven+=Math.abs(dx);if(this.freeDrive&&this.freeStats){this.freeStats.dist+=Math.abs(dx);const _kmh=Math.abs(this.v)*3.6;if(_kmh>this.freeStats.maxKmh)this.freeStats.maxKmh=_kmh;if(this.em&&!this._prevEm)this.freeStats.em=(this.freeStats.em||0)+1;this._prevEm=this.em;}if(this.coupled)this.fault.s=this.s+this.consist;
  if(this.panto>.98&&this.wire)this.batt=Math.min(1,this.batt+.002*dt);
  else if(this.bat&&this.panto<.02)this.batt=Math.max(0,this.batt-Math.abs(dx)/this.range);
  this.arcStep(old);if(!this.bay)this.switchesStep(old,dt);
  if(!this.anarchy&&this.v*3.6>=2*(this.off?15:this.lim))this.failure('Сход с рельсов',this.off?15:this.lim);
  if(this.bay)return;
  let sg=this.sig;if(!sg){this.hazardsStep(dt);if(this.traffic)this.traffic.advance(this);checkContact(this,old,dt);if(this.crash&&this.age-this.crash.at>1.4&&this.v<.12)this.over=this.crash;return}let ds=sg.s-this.s-this.consist;
  if(this.auto&&old+this.consist<sg.s&&this.s+this.consist>=sg.s&&this.signal(sg)===0){this.s=sg.s-this.consist-.08;this.v=this.a=0}
  if(old+this.consist<sg.s&&this.s+this.consist>=sg.s&&this.signal(sg)===0){this.log('Проезд на красный • −100');this.viol++;this.score-=100}
  this.hazardsStep(dt);
  if(this.traffic)this.traffic.advance(this);
  checkContact(this,old,dt);
  if(this.crash&&this.age-this.crash.at>1.4&&this.v<.12)this.over=this.crash;
 }
}

// Each wide opening has two independent passage lanes. Reservations refer to the
// threshold, so a long walk across a platform cannot displace another passenger.
function entrances(m){
 const ports=m.doors.flatMap((d,j)=>j===0||j===m.doors.length-1?[{j,x:d,wide:false}]:[{j,x:d-.335,wide:true},{j,x:d+.335,wide:true}]).map((q,i)=>({...q,i,free:0,outUntil:0}));ports.uses=m.doors.map(()=>0);return ports
}
function doorway(g,ports,h,p,z,out,load,now,place,model=g.m){
 let best=Infinity,slot;
 const point=place||queuePoint(g,p,z);
 for(const v of ports){
  const gate=v.gate??=inTram(h,model,v.x,1.52);
  const walk=distance(point,gate);
  const delay=Math.max(0,v.free-now);
  const cost=walk+delay*1.35+(out?0:(ports.uses[v.j]||0)*2.1)+(!out&&v.outUntil>now?2:0)+(!v.wide?.23:0);
  if(cost<best){best=cost;slot=v}
 }
 return slot
}
function passageGap(v,load){return (v.wide?.83:1.04)*(1+.68*load**3)}
function lineUp(g,h){
 const ports=g.ports,now=g.age,load=g.people.length/g.m.max;
 if(g.wait.some(p=>p.place==null))assignPlaces(g,g.stop,g.wait);
 for(const v of ports){v.first=null;v.count=0;v.gate??=inTram(h,g.m,v.x,1.52)}
 // Exits are local to a door. One leaf of a double opening can be free.
 for(const p of g.exit){
  const q=inTram(h,g.m,...g.personSlot(p));
  let best=Infinity,chosen;
  for(let v of ports){
   const d=distance(q,v.gate??=inTram(h,g.m,v.x,1.52))+v.count*.72+Math.max(0,v.free-now)*.42;
   if(d<best){best=d;chosen=v}
  }
  chosen.count++;chosen.first??=p
 }
 const free=ports.filter(v=>v.free<=now&&!g.walk.some(w=>w.port===v.i&&Math.abs(w.u*w.path.len-w.gate)<.55));
 for(const v of free)if(v.first)g.transfer(true,g.exit.indexOf(v.first),v,h);
 // Match each next boarding to a physical doorway, not to the first
 // enumerated leaf. Keep both leaves available for busy double doors.
 // Keep a passenger near a busy door if unloading will finish shortly.
 // Otherwise allow the two neighbouring doors to take up the queue.
 const available=free.filter(v=>!v.first&&v.outUntil<=now);
 const pool=g.wait.filter(p=>p.place!=null||!g.stop.land).map(p=>{
  const q=queuePoint(g,p);
  const local=Math.min(...ports.map(v=>distance(q,v.gate)+ports.uses[v.j]*1.9));
  return {p,q,local}
 });
 while(available.length&&pool.length&&g.people.length<g.m.max){
  let cost=Infinity,i=-1,j=-1;
  for(let a=0;a<available.length;a++){
   const v=available[a];
   for(let b=0;b<pool.length;b++){
    const d=distance(pool[b].q,v.gate);
    if(d+ports.uses[v.j]*1.9>pool[b].local+2.3+Math.max(0,g.waited-6))continue;
    const value=d+ports.uses[v.j]*3.6;
    if(value<cost){cost=value;i=a;j=b}
   }
  }
  if(i<0)break;
  const v=available.splice(i,1)[0],p=pool.splice(j,1)[0].p;
  ports.uses[v.j]++;g.transfer(false,g.wait.indexOf(p),v,h)
 }
}
function nextVoice(g){
 if(g.bay||g.finished)return;
 if(g.departVoice){
  const d=g.departVoice;
  if(d.line!==g.line||d.index!==g.idx||g.service)g.departVoice=null;
  else if(g.dir===1&&g.v>.2&&g.s-d.s>.32){
   g.departVoice=null;g.say(65,g.stop.g||72)
  }
 }
 if(g.dist<68&&g.dist>=-10&&!g.announced&&g.dir===1&&!g.departVoice){
  g.announced=true;
  if(!g.service)g.say(g.stop.g||72,...(g.stop.end||g.mission===2&&g.idx===36?[75]:[]));
  else if(!g.stop.g)g.say(72)
 }
}

const missions=[[ROUTE_META?.missionLabel||('Рейс № '+(ROUTE_META?.label??''))]];
// Independent rail stages are limited to conflicting, multi-arm intersections.
const plans=JUNCTIONS.origins.map((p,k)=>{
 const legs=[[],[]],ped=[0,0],turns=[];
 for(const n of JUNCTIONS.live){
  for(const [i,[id,side,stop]] of JUNCTIONS.ctrl[n].entries())if(id===k){
   const [a,b]=LANES[n][1][i];
   if(stop>.3)legs[side].push({n,stop,end:b,span:b-a});
   if(LANES[n][3]?.length&&i===LANES[n][1].length-1)turns.push([n,side])
  }
 }
 for(const [x,y,a,l,r,id,side]of JUNCTIONS.zebras)if(id===k)ped[side]=Math.max(ped[side],l+r);
 const width=i=>Math.max(0,...legs[i].map(o=>o.span));
 const depth=i=>clamp(Math.ceil(width(i)/9),1,9);
 const green=(i,base)=>Math.max(Math.ceil(ped[1-i]/1.09)+3,base+Math.min(17,legs[i].length*2)+depth(i)+(k*17+i*7)%6);
 const a=green(0,23),b=green(1,15),amber=3,clear=i=>clamp(depth(i)+1,3,10);
 const priority=JUNCTIONS.protected[k],rail=priority?.[0]||0;
 const _alwaysWalk=new Set(ROUTE_META?.specialJunctions?.alwaysWalk||[]),_rightFilter=new Set(ROUTE_META?.specialJunctions?.rightFilter||[]),_offsetAnchors=ROUTE_META?.specialJunctions?.offsetAnchors||{};
 const walk=_alwaysWalk.has(k)||ped[0]&&ped[1]&&turns.length?Math.ceil(Math.max(...ped)/1.05)+4:0;
 const cross=a+amber+clear(0),end=cross+b,walkStart=end+amber+clear(1),railStart=walkStart+walk,railEnd=railStart+rail;
 // At Trifonovskaya and under the TTK, the tram can travel with
 // compatible lanes. Crossing lanes still wait for the full car to clear.
 const together=JUNCTIONS.together.includes(k);
 const total=together?walkStart+walk:railEnd+(priority?.[1]||0);
 const _anc=_offsetAnchors[String(k)];const offset=_anc?mod(cross+_anc[0]-_anc[1],total):mod(13*k+Math.round(p[0]*.21+p[1]*.37),total);
 return {a,b,amber,cross,end,total,offset,ped,walk,legs,turns,rail,together,railStart:together?0:railStart,railEnd:together?a:railEnd,walkStart,railZones:JUNCTIONS.railZones.filter(z=>z[1]===k),roadZones:JUNCTIONS.roadZones.filter(z=>z[0]===k)}
});
function controllerTime(g,k){const p=plans[k];return mod(g.t+p.offset,p.total)}
// Once admitted, a vehicle owns the crossing until its rear clears.
// Do not change the clock or grant an approaching tram an early green.
function railBusy(g,p){
 if(!g.line)return false;
 for(const [j,k,from,to]of p.railZones){
  if(LINES[j]!==g.line)continue;
  if(!g.bay&&g.s+(g.consist||0)>from+.01&&g.s-g.m.length<to)return true;
  for(const t of g.other||[])if(!t.retired&&t.s>from+.01&&t.s-FLEET[t.model].length<to)return true
 }
 return false
}
function filteredTurn(k,n){return new Set(ROUTE_META?.specialJunctions?.rightFilter||[]).has(k)&&JUNCTIONS.rightFilter.includes(n)}
function crossingBusy(g,p,railOnly=false){
 if(!g.traffic?.rows)return false;
 for(const [k,n,a,b]of p.roadZones){
  if(railOnly&&p.together&&(filteredTurn(k,n)||JUNCTIONS.ctrl[n].some(([id,side])=>id===k&&!side)))continue;
  const row=g.traffic.rows.get(n);if(!row||!JUNCTIONS.ctrl[n].some(([id,side])=>id===k&&(side===1||p.rail)))continue;
  const stop=JUNCTIONS.ctrl[n].find(r=>r[0]===k)?.[2]??a-.25;
  for(const car of row.cars)if(car.s+car.hl>Math.min(stop+.001,a-.25)&&car.s-car.hl<b+.4)return true
 }
 return false
}
function railAspect(g,k){
 const p=plans[k];if(!p.rail)return roadAspect(g,k,0);
 const u=controllerTime(g,k);
 if(u<p.railStart||u>=p.railEnd||crossingBusy(g,p,true))return 0;
 return 1
}
function roadAspect(g,k,side){
 if(k<0)return 1;
 const p=plans[k],u=controllerTime(g,k),start=side?p.cross:0,end=side?p.end:p.a;
 if((side||p.rail&&!p.together)&&railBusy(g,p))return 0;
 if(g.traffic?.rows)for(const leg of p.legs[1-side]){
  if(!side&&filteredTurn(k,leg.n))continue;
  const row=g.traffic.rows.get(leg.n);
  if(row?.cars.some(c=>c.s+c.hl>leg.stop+.15&&c.s-c.hl<leg.end-.5))return 0
 }
 return u>=start&&u<end?1:u>=end&&u<end+p.amber?2:mod(start-u,p.total)<=1.8&&u!==start?3:0
}
function walkAspect(g,k,side){
 const p=plans[k],u=controllerTime(g,k);
 if(p.together)return +(p.walk>0&&u>=p.walkStart&&u<p.total-3&&!railBusy(g,p)&&!crossingBusy(g,p));
 if(p.rail&&(u>=p.railStart||railBusy(g,p)))return 0;
 if(p.walk)return +(u>=p.walkStart&&u<p.railStart-3&&!crossingBusy(g,p));
 const start=side?0:p.cross,end=side?p.a:p.end;
 return +(u>=start+1&&u<end-3)
}
function turnPermission(g,row){
 const r=row.rules?.at(-1);
 if(!r||r.id<0||row.to-r.b>17)return true;
 return roadAspect(g,r.id,r.side)===1&&!walkAspect(g,r.id,r.side)
}
function nearSignal(g,s){
 const v=g.sigs,i=binary(v,s,z=>z.s),a=v[i-1],b=v[i];
 return !a?b:!b?a:Math.abs(a.s-s)<Math.abs(b.s-s)?a:b
}
function slopeAt(line,s){
 for(let [a,b,h] of line.bridges){
  let ramp=Math.max(h*33,44);
  if(s>a-ramp&&s<a)return h/ramp;
  if(s>b&&s<b+ramp)return -h/ramp
 }
 return 0
}
function scenarioVoice(g){if(g.service)g.say(g.stage==='return'||g.stage==='tow'?67:73)}
function yardS(g){return g.s-(g.line.yards[0]??-50000)}
const cab=g=>g.position(g.s-1.6,2.1,true);
const workTarget=g=>g.stage==='clear'?g.position(g.frozen.s,1.95,true):g.stage==='rig'?g.position(g.s+.6,1.85,true):g.stage==='detach'?g.position(g.s+.4,1.9,true):cab(g);
Object.defineProperties(Game.prototype,{
 departure:{get(){return this.due+this.dwellPlan(this.stop)}},
 consist:{get(){return this.coupled?this.fault.m.length+1.05:0}},
 remain:{get(){return this.departure-this.t}}
});
Object.assign(Game.prototype,{
 dwellPlan(z){return z.dwell},
 grade(){return this.o.flat?0:slopeAt(this.line,mod(this.s,this.gap))*(this.dir<0?-1:1)},
 brakeLoad(){return this.people.length+(this.coupled?this.fault.m.mass/.07:0)},
 inYard(){return !!this.bay||yardS(this)>-127&&yardS(this)<370},
 inWash(){if(this.bay){let [x,y]=this.position(this.s-this.m.length/2);return Math.abs(y-2590.16)<2&&Math.abs(x+1050)<32}return yardS(this)>199&&yardS(this)<297},
 initWork(){
  this.mission=this.o.mission||0;this.stage='run';this.finished=false;
  this.service=false;this.startLate=0;
  this.goal=this.list.findIndex((z,i)=>i>=this.idx&&z.end);
  this.drivers=new Set;this.walkKeys=new Set;this.stats={speed:0,em:0,events:[],tasks:[]};
  this.dirt=.85;this.snow=this.o.weather===3?.36:0;this.aiFrame=0;this.uid=0;this.shared=[];this.markets=new Map;
  const z=this.stop,ts=departures(timetableKeyForDirection(z.dir));
  const i=this.o.trip??ts.reduce((i,x,j)=>Math.abs(x+z.offset-this.o.time)<Math.abs(ts[i]+z.offset-this.o.time)?j:i,0);
  this.plan=tripPlan(this.line,z.dir,i);
  this.t=this.due=this.o.time-this.dwellPlan(this.stop);
  this.startS=this.s;this.lastDelay=this.t-this.due;this.dueStart=this.due;
  if(this.service)this.setServiceTarget();
  this.newShared();
 },
 afterStop(z,good){
  if(!this.freeDrive&&z.end&&this.driven>1){this.finish(nameOf(z));
   const a=departures(timetableKeyForDirection(this.stop.dir)),at=mod(this.t-14400,86400)+14400,n=binary(a,at+this.stop.dwell),next=a[n];
   this.plan=tripPlan(this.line,this.stop.dir,n);if(next==null){this.plan.origin=-1;this.finished=this.endOfService=true}
   this.due=this.t+(next!=null&&next-at<1300?next-at-this.stop.dwell:90);this.goal=this.list.findIndex((q,i)=>i>=this.idx&&q.end)}
 },
 task(title){this.stats.tasks.push(title);this.log(title)},
 finish(title){
  if(this.finished)return;
  this.lastDelay=this.service?this.t-this.due:this.lastDelay;
  this.finished=!!this.mission;this.step=0;this.task(title);
  this.summary={dest:title,total:this.served,miss:this.missed,score:this.score,meters:this.driven,time:this.age};
  if(!this.service&&!this.mission&&typeof spbSaveRecord==='function'){
   this.summary.record=spbSaveRecord(this);
  }
  if(this.service&&!this.mission){this.stage='parked';this.auto=false}
 },
 setDir(dir){
  if(this.v!==0||this.step!==0||this.walker||this.job||this.incident){this.log('Реверсор · остановитесь и выберите выбег');return false}
  this.auto=false;this.dir=dir;this.sound('tick');this.log(['Назад','Нейтраль','Вперёд'][dir+1]);return true
 },
 notch(n){
  if(this.walker||this.finished||this.job||this.incident)return;
  this.auto=false;
  if(n>0&&(!this.dir||this.state!=='shut'||this.em||!this.on||['prep','call','evacuate','rig','clear','permit','linked','detach'].includes(this.stage))){this.log('Тяга заблокирована');return}
  this.step=clamp(n,-4,4);
  if(this.stage==='prep'&&this.step===-4)this.checkedBrake=true
 },
 collision(h){
  if(this.incident)return;
  this.auto=false;this.em=true;this.stats.em++;this.step=0;this.stats.events.push('Столкновение с пешеходом');
  this.failure('Наезд на пешехода',this.lim);this.incident={at:this.age,h};this.impact='ped';this.v=this.a=0
 },
 leaveCab(){
  if(this.walker){
   if(distance(this.walker.p,cab(this))>3.1){this.log('Подойдите к кабине');return}
   if(this.job)return;
   this.entry={at:this.age,p:this.walker.p};this.walker=null;this.sound('door');
   if(this.stage==='prep'&&!this.prep)this.prep=1;
   if(this.stage==='returnCab')this.stage='permit';
   if(this.stage==='ready')this.stage='approach';
   return
  }
  if(this.v||this.step!==0||this.state!=='shut'||this.incident||this.job){this.log('Для выхода остановитесь, закройте двери и включите выбег');return}
  this.auto=false;this.walker={p:cab(this),phase:0,action:'exit',at:this.age};this.sound('door')
 },
 moveDriver(dt){
  let w=this.walker;if(!w||this.job)return;
  const keys=this.walkKeys,x=+keys.has('KeyD')-keys.has('KeyA'),y=+keys.has('KeyS')-keys.has('KeyW');
  if(!x&&!y){w.moving=false;return}
  let a=Math.atan2(y,x)-(this.camAngle??(-Math.PI/2-this.position(this.s)[2])),v=(keys.has('ShiftLeft')||keys.has('ShiftRight')?2.55:1.45)*(this.o.weather>1?.87:1);
  let p=[w.p[0]+Math.cos(a)*v*dt,w.p[1]+Math.sin(a)*v*dt,a];
  if(distance(p,cab(this))>165||this.blockedFoot?.(p))return;
  w.p=p;w.moving=true;w.phase+=v*dt;w.action='walk'
 },
 dispatch(){
  if(this.incident){this.incident.reported=true;this.log('Диспетчер уведомлён · службы вызваны');return}
  if(this.stage==='prep'){
   if(!this.walker&&this.on&&this.lamp&&this.checkedDoor&&this.checkedBrake&&this.state==='shut'&&!this.step){
    this.stage='leave';this.dir=1;this.task('Диспетчер · выезд разрешён');this.say(73);this.setServiceTarget()
   }else this.log('Завершите проверку вагона');return
  }
  if(this.v||this.walker||this.step){this.log('Сначала остановитесь в кабине и выберите выбег');return}
  if(this.stage==='blocked'&&this.frozen.s-this.s<=18){this.stage='clear';this.log('Очистка согласована · выход разрешён');return}
  if(this.stage==='permit'){this.stage='run';this.task('Диспетчер · проезд разрешён');return}
  if(this.stage==='call'){this.stage='seek';this.log('Подойдите к вагону сзади · остановка за 5 м');return}
  if(this.stage==='seek'&&this.faultGap<=9){
   this.stage='evacuate';this.job={type:'evacuate',at:this.age,duration:10};this.sound('door');return
  }
  if(this.stage==='linked'&&!this.mission&&this.inYard()){this.stage='shunt';this.log('Манёвры разрешены · Y для расцепления после остановки');return}
  if(this.stage==='shunt'&&this.inYard()){this.stage='detach';this.auto=false;return}
  if(this.stage==='linked'){for(const w of this.switches)if(w.depot&&!w.lock){w.actual=w.key;w.flip=.5}this.stage='tow';this.setServiceTarget();this.task('Буксировка согласована · путь № 1');this.say(67);return}
  this.log('Диспетчер · '+this.objective())
 },
 use(){
  if(this.job||this.incident)return;
  if(!this.walker){
   if(this.stage==='approach'&&this.faultGap<=1.45&&this.v===0){
    this.coupled=true;this.step=0;this.stage='linked';this.sound('couple');this.task('Вагоны сцеплены');return
   }
   if(this.inWash()){this.washing=!this.washing;this.log(this.washing?'Мойка включена · до 5 км/ч':'Мойка выключена');return}
   if(this.bay)return this.log('Для смены пути выберите его на схеме депо');
   if(this.inYard()&&!this.mission&&!this.fault&&this.v===0&&yardS(this)<40){
    this.fault={m:FLEET[0],s:this.s+FLEET[0].length+5,people:0,door:0};this.stage='rig';this.log('Манёвры · подготовьте сцепку с резервным вагоном');return
   }
   return this.dispatch()
  }
  if(distance(this.walker.p,workTarget(this))>2.65){this.log('Подойдите к отметке у оборудования');return}
  let type={clear:'clean',rig:'couple',detach:'detach'}[this.stage]||'inspect';
  this.job={type,at:this.age,duration:type==='clean'?7:3};this.sound(type==='inspect'?'tick':'couple')
 },
 objective(){
  if(this.incident)return this.incident.reported?'Службы на месте · '+Math.ceil(Math.max(0,45-this.age+this.incident.at))+' с':'Y · сообщить диспетчеру';
  if(this.job)return ({clean:'Очистка стрелки',inspect:'Осмотр',couple:'Подготовка сцепки',detach:'Расцепление',evacuate:'Высадка пассажиров'})[this.job.type]+' · '+Math.max(0,Math.ceil(this.job.duration+this.job.at-this.age))+' с';
  if(this.walker){
   const work=['clear','rig','detach'].includes(this.stage);
   return work?'E · '+({clear:'Очистить стрелку',rig:'Подготовить сцепку',detach:'Расцепить'}[this.stage])+' · '+meters(distance(this.walker.p,workTarget(this))):'WASD · к кабине '+meters(distance(this.walker.p,cab(this)))+' · N войти'
  }
  if(this.bay)return this.inWash()?(this.washing?'Мойка · '+Math.round(100*(1-this.dirt))+'%':'E · включить мойку'):'Путь '+this.o.yard+' · до границы манёвров '+meters(this.dir<0?this.s-this.low:this.dist);
  if(this.stage==='prep')return !this.on?'I · питание':!this.lamp?'L · проверить фары':!this.checkedDoor||this.state!=='shut'?'D · открыть и закрыть двери':!this.checkedBrake?'S · проверить тормоз до Т4':this.step?'X · выбег':'Y · получить маршрут';
  if(this.stage==='seek')return this.faultGap>9?'До вагона '+meters(this.faultGap)+' · остановка за 5 м':'X, Y · начать высадку';
  if(this.stage==='approach')return this.faultGap>1.45?'Сближение до 3 км/ч · '+this.faultGap.toFixed(1)+' м':'Остановитесь · E сцепить';
  if(this.inWash()&&!this.walker)return this.washing?'Мойка · '+Math.round(100*(1-this.dirt))+'%':'E · включить мойку';
  return ({shunt:'Остановитесь в цехе · Y расцепление',leave:'Выезд из цеха · к Университету',toStart:'На посадку · Университет',blocked:'X, Y · согласовать очистку',clear:'N · к стрелке',permit:'Y · запросить разрешение',call:'Y · принять вызов',rig:'N · к сцепке',linked:'Y · разрешение на буксировку',tow:'В депо · не более 10 км/ч',detach:'N · расцепить в цехе',return:'В депо · путь № 1',parked:'Вагон принят в депо'})[this.stage]||(this.inWash()?'E · мойка':this.mission===4?'Сократите опоздание':this.mission===5?'До Донского монастыря':'')
 },
 timeline(dt){
  this.moveDriver(dt);
  if(this.o.weather===3)this.snow=Math.min(1,this.snow+dt/750);
  this.faultGap=this.fault?this.fault.s-this.fault.m.length-this.s:Infinity;
  if(!this.anarchy&&this.v*3.6>this.lim+.6&&!this.tooFast){this.stats.speed++;this.tooFast=true}
  if(this.v*3.6<=this.lim)this.tooFast=false;
  if(this.here&&this.arrival==null)this.arrival=this.t;
  if(this.here&&this.remain<=0&&!this.notified&&!this.service){this.notified=true;this.sound('dispatch');this.log('Время отправления')}
  if(this.stage==='prep'&&this.door>.98)this.checkedDoor=true;
  if(this.inWash()&&this.washing){this.dirt=Math.max(0,this.dirt-dt*.032);if(!this.dirt){this.washing=false;this.task('Мойка завершена')}}
  if(this.frozen?.snow&&this.span(this.frozen.s)<160&&this.stage==='run'){this.stage='blocked';this.log('Стрелка занесена · остановка перед остряками',6);this.stats.events.push('Снежный занос')}
  if(this.incident){
   let t=this.age-this.incident.at;
   if(t>6&&!this.incident.reported)this.dispatch();
   if(t>=45){this.incident=null;this.failure('Движение прекращено после происшествия',this.lim)}
  }
  if(this.job){
   const {type,at,duration}=this.job,u=(this.age-at)/duration;
   if(type==='evacuate'){this.fault.door=clamp(Math.min(u,1-u)*7,0,1);this.fault.people=Math.max(0,12-Math.floor(u*14))}
   if(u>=1){
    this.job=null;
    if(type==='clean'){this.frozen.snow=false;this.frozen.actual=this.frozen.key;this.stage='returnCab';this.task('Стрелка очищена')}
    if(type==='evacuate'){this.stage='rig';this.task('Вагон освобождён')}
    if(type==='couple'){this.stage='ready';this.task('Сцепка подготовлена')}
    if(type==='detach'){this.coupled=false;this.fault.fixed=true;this.sound('couple');if(!this.mission){this.stage='parked';this.task('Расцеплено')}else this.finish('Расцеплено · путь № 1')}
    if(type==='inspect')this.task('Осмотр окончен')
   }
  }
  if(this.service&&this.stage!=='parked'&&this.here&&!this.finished)this.passService()
 },
 workBlock(){
  this.barrier=Infinity;if(this.bay)return;
  const hold=(d,r)=>{if(d>=-.12&&d<this.barrier){this.barrier=Math.max(0,d);if(d<this.block){this.block=this.barrier;this.reason=r}}};
  if(this.frozen&&(this.frozen.snow||['clear','returnCab','permit'].includes(this.stage)))hold(this.frozen.s-this.s-7,'Стрелка · снег');
  if(this.fault&&!this.coupled)hold(this.fault.s-this.fault.m.length-this.s-(this.stage==='approach'?1.05:5),'Неисправный вагон');
  for(let car of this.shared)if(car.s>=car.start-5&&car.s<car.end+5)if(car.s>=this.s+this.consist)hold(Math.max(0,car.s-this.s-this.consist-3.8-measureVehicle(car.id)[0]),'Автомобиль');
  if(this.contacts)for(const obj of this.contacts)if(obj.cross||obj.branch){
   const gap=forwardClearance(this,obj);if(gap!==Infinity)hold(gap,obj.name)
  }
  for(let t of this.other)if(t.committed&&t.u<t.start&&this.span(t.start)>8)hold(Math.max(0,this.span(t.start)-32),'Слияние · '+t.line);
  for(let t of this.other)if(!t.retired)hold(this.span(t.s)-FLEET[t.model].length-this.consist-3,'Вагон '+t.line);
 },
 protect(dx){
  if(this.incident||this.walker||this.job){this.v=this.a=0;return 0}
  if(this.bay){
   const cap=clamp(this.s+dx,this.low,this.nextS);
   if(cap===this.low||cap===this.nextS){this.v=this.a=this.step=0;if(dx)this.log('Граница манёвров · измените направление')}
   return cap-this.s
  }
  if(this.auto&&this.v>this.lim/3.6){this.v=this.lim/3.6;this.a=Math.min(this.a,0)}
  if(this.stage==='approach'&&this.v>.81){this.v=.81;this.a=0;dx=Math.min(dx,.81/60)}
  if(!this.auto&&!this.fault&&!this.frozen?.snow)return dx;
  if(dx<0){
   let rest=Infinity;
   for(let c of this.other)if(!c.retired){let d=-this.span(c.s)-this.m.length-3;if(d>=0)rest=Math.min(rest,d)}
   if(-dx>=rest){this.v=this.a=0;this.step=0;return -rest}
  }
  if(dx>0&&this.barrier<=dx+.002){dx=this.barrier;this.v=this.a=0;this.step=0}
  if(dx>0)this.barrier-=dx;
  return dx
 }
});

