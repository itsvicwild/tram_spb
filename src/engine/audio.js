const sound={vol:[.82,.48,.32],pending:[],live:null,
 init(){
  if(!this.ctx){
   let a=this.ctx=new AudioContext(),gate=this.gate=a.createGain();gate.connect(a.destination);
   for(let id of ['motor','drive','noise','curve','wheel','passing','aux','brake','wash']){
    let n=a.createGain(),o;
    if(['noise','wheel','wash'].includes(id)){let b=a.createBuffer(1,a.sampleRate*2,a.sampleRate);let v=b.getChannelData(0);for(let i=0;i<v.length;i++)v[i]=Math.random()*.4-.2;
     o=a.createBufferSource();o.buffer=b;o.loop=true;let f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=({noise:1500,wheel:500,wash:3650})[id];o.connect(f);f.connect(n)
    }else{o=a.createOscillator();o.type=id==='motor'?'triangle':'sine';o.connect(n)}
    let pan=a.createStereoPanner();pan.pan.value=id==='noise'?-.25:.16;n.gain.value=0;n.connect(pan);pan.connect(gate);o.start();this[id]={o,n,pan}
   }
  }
  this.ctx.resume()
 },
 tone(hz,vol=.09,len=.16,offset=0,type='sine',end=hz){
  const a=this.ctx;if(!a||paused||fast>1)return;
  let o=a.createOscillator(),g=a.createGain(),t=a.currentTime+offset;o.type=type;
  o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+len);
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol*this.vol[1]+.0001,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  o.connect(g);g.connect(this.gate);o.start(t);o.stop(t+len)
 },
 fx(k){
  if(k==='couple'){for(let x of [0,.16,.28])this.tone(138,.27,.39,x,'triangle',47);this.tone(890,.09,.63,.13)}
  else if(k==='dispatch'){this.tone(603,.12,.17);this.tone(826,.125,.23,.15)}
  else if(k==='pan'){this.tone(215,.064,1.1,0,'triangle',80);this.tone(122,.18,.3,1)}
  else if(k==='bell'){for(let x of [0,.19])for(let n of [795,1205,1599,2798])this.tone(n,.16,1.36,x)}
  else if(k==='beep'){this.tone(910,.18,.38);this.tone(910,.18,.38,.42)}
  else if(k==='door'){this.tone(150,.13,1.15,0,'triangle',390);this.tone(84,.23,.22,.93)}
  else if(k==='turn'||k==='joint'){this.tone(97,.19,.28);this.tone(157,.13,.18,.1)}
  else if(k==='crash'){for(let j=0;j<20;j++)this.tone(200+90*j,.13,.95,.04*j,'sawtooth',45)}
  else this.tone(300,.09,.11,0,'triangle',120)
 },
 run(g){
  let a=this.ctx;if(!a)return;
  let mute=menu||paused||fast>1,t=a.currentTime,v=g.v;
  this.gate.gain.setTargetAtTime(mute?0:1,t,.04);
  if(mute){if(this.live&&!this.live.paused)this.live.pause();return}
  const large=!!g.o.model,load=g.people.length/g.m.max,curve=Math.abs(delta(g.position(g.s+3)[2]-g.position(g.s-6)[2]));
  const level=(key,vol,freq,street=false)=>{
   const u=this[key];if(freq)u.o.frequency.setTargetAtTime(freq,t,.08);
   u.n.gain.setTargetAtTime(this.vol[street?2:1]*vol,t,.09)
  };
  level('aux',g.on?(g.bat?.018:.009):0,large?104:133);
  level('brake',v>.2?(g.em?.105:Math.min(.052,Math.max(-g.a,0)*.031)):0,(large?340:383)+v*(g.em?43:16));
  level('curve',Math.min(.04,curve*.16)*Math.min(1,v/3),(large?1067:1292)+Math.sin(g.age*12)*18);
  level('wheel',Math.min(.68,v*(.044+.018*load)));
  level('wash',g.washing&&g.inWash()?.91:g.inYard()?.13:0,null,true);
  let nearest=155,vel=0,pan=0;const p=g.walker?.p||g.position(g.s);
  for(let a of g.other){const q=tramPoint(g,a),d=distance(p,q);if(d>=nearest)continue;nearest=d;vel=a.v;pan=clamp(((q[0]-p[0])*Math.cos(heading)-(q[1]-p[1])*Math.sin(heading))/18,-1,1)}
  level('passing',(.05+vel*.017)*Math.max(0,1-nearest/85)**2,68+vel*9,true);this.passing.pan.pan.setTargetAtTime(pan,t,.18);
  if(g.dir===-1&&g.on&&g.age>(this.reverse||0)){this.reverse=g.age+1.35;this.tone(680,.075,.36)}
  if(g.em&&!this.em){this.tone(1190,.165,.67,0,'triangle',218);this.tone(128,.23,.6,.11)}this.em=g.em;
  if(g.wiper&&g.age>(this.wipe||0)){this.wipe=g.age+.98;this.tone(205,.038,.29,0,'triangle',128)}
  this.motor.o.frequency.setTargetAtTime(38+v*(g.o.model?6:8),t,.08);
  this.motor.n.gain.setTargetAtTime(this.vol[1]*Math.min(.22,v*(.014+load*.004)+Math.abs(g.a)*.029),t,.065);
  this.drive.o.frequency.setTargetAtTime((g.o.model?206:262)+v*(large?21:26)+g.step*13,t,.06);
  this.drive.n.gain.setTargetAtTime(this.vol[1]*Math.min(.07,.035*Math.abs(g.a)+.014*(g.lim<36&&v>2)),t,.09);
  this.noise.n.gain.setTargetAtTime(this.vol[2]*(.15+v*.025+(g.o.weather===1?.59:.02)),t,.05);
  if(g.v>2&&g.age>(this.joint||0)){this.joint=g.age+16/g.v;this.tone(large?74:97,.067,.16);if(large){this.tone(64,.05,.22,.11);if(curve>.08)this.tone(279,.035,.23,.13,'triangle',195)}}
  if(this.live){
   this.live.volume=this.vol[0];if(mute&&!this.live.paused)this.live.pause();if(!mute&&this.live.paused)this.live.play().catch(()=>{})
  }
  if(!mute&&!this.live&&this.pending.length){let id=this.pending.shift(),src=VOICES?.[id];if(src){let audio=this.live=new Audio(src);audio.volume=this.vol[0];audio.onended=audio.onerror=()=>{if(this.live===audio)this.live=null};audio.play().catch(()=>{if(this.live===audio)this.live=null})}}
 },
 clear(){if(this.live)this.live.pause();this.live=null;this.pending=[];this.joint=this.reverse=this.wipe=0;try{if(typeof window!=='undefined'&&window.speechSynthesis)window.speechSynthesis.cancel()}catch{}},
 sayText(text,urgent=false){if(!this.vol[0]||fast>1)return;const ss=typeof window!=='undefined'?window.speechSynthesis:null;if(!ss||typeof SpeechSynthesisUtterance==='undefined')return;try{if(urgent)ss.cancel();const u=new SpeechSynthesisUtterance(String(text));u.lang='ru-RU';u.volume=Math.max(0,Math.min(1,this.vol[0]));u.rate=1.0;const vs=ss.getVoices?ss.getVoices():[];const ru=vs.find(v=>/^ru/i.test(v.lang||''));if(ru)u.voice=ru;ss.speak(u);}catch{}},
 bind(g){this.clear();g.interrupt=()=>this.clear();g.fx=x=>this.fx(x);g.speech=arr=>{if(fast===1&&this.vol[0])this.pending.push(...arr)};g.sayText=(txt,urg)=>this.sayText(txt,urg);g.speaking=()=>!!this.live||this.pending.length}
}

