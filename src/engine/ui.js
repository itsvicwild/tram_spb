let model=0,fast=1,last=0,accum=0,choice=null,remap=null,drag=null,modeNow='',hTick=-1;
const text=(id,t)=>{let a=el(id);if(a.textContent!==String(t))a.textContent=t};
const labelKey={plus:['Тяга +','KeyW'],minus:['Тормоз −','KeyS'],coast:['Выбег','KeyX'],em:['Экстренный тормоз','Space'],doors:['Двери','KeyD'],bell:['Звонок','KeyB'],left:['Стрелка влево, удерживать','KeyQ'],right:['Стрелка вправо, удерживать','KeyE'],pan:['Токоприёмник','KeyT'],battery:['Автономный ход','KeyA'],sand:['Песочница','KeyF'],power:['Включение вагона','KeyI'],forward:['Вперёд','Digit1'],neutral:['Нейтраль','Digit2'],backward:['Назад','Digit3'],outside:['Войти или выйти','KeyN'],dispatch:['Диспетчер','KeyY'],use:['Работа с оборудованием','KeyR'],lights:['Фары','KeyL'],salon:['Освещение салона','KeyK'],wiper:['Стеклоочиститель','KeyV'],lb:['Левый поворот','KeyZ'],rb:['Правый поворот','KeyC'],haz:['Аварийная сигнализация','KeyH'],zoomIn:['Приблизить','Equal'],zoomOut:['Отдалить','Minus'],auto:['Автопилот','KeyU'],fast:['Ход времени','KeyG'],map:['Схема маршрута','KeyM'],inspect:['Сверка карты','KeyJ'],help:['Управление','F1'],reset:['К контрольной точке','Backspace'],pause:['Пауза','Escape']};
const keyName=code=>code.replace(/^(Key|Digit)/,'').replace('Equal','+').replace('Minus','−').replace('Space','Пробел').replace('Escape','Esc');
let keys=Object.fromEntries(Object.entries(labelKey).map(([k,v])=>[k,v[1]]));
const STORAGE_KEY=CITY_CFG?.storageKey||'tramSimKeys';
try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');for(let k in keys)if(saved[k])keys[k]=saved[k]}catch{}
const key=k=>keyName(keys[k]);
function art(id){
 let s='',n=id?3:1,L=id?164:106,x=90-L/2,pos=x;
 for(let i=0;i<n;i++){
 let w=id?(i===1?28:65):106;
 s+='<rect x="'+pos+'" y="17" width="'+w+'" height="21" rx="5" fill="#e1ebee"/><path fill="'+(id===1?'#1b66c9':'#4cc34f')+'" d="M'+pos+' 31 h'+w+' v5 h-'+w+'Z"/>';
 for(let a=3;a<w-6;a+=10)s+='<rect x="'+(pos+a)+'" y="20" width="8" height="'+(a%30===13?15:10)+'" rx="1" fill="#223244"/>';
 s+='<rect x="'+(pos+7)+'" y="14" width="'+(w-15)+'" height="3" rx="1" fill="#8095a4"/>';
 for(let j of [-4,4])s+='<circle cx="'+(pos+w/2+j)+'" cy="38" r="3" fill="#879ca5" stroke="#1b2532"/>';
 if(i!==n-1)s+='<rect x="'+(pos+w)+'" y="17" width="3" height="21" fill="#708293"/>';pos+=w+3
 }
 return '<svg viewBox="0 0 180 47">'+s+'<path d="M'+(x+20)+' 14 l12 -6 -11 -4 h15" fill="none" stroke="#ff8059" stroke-width="1.5"/><path d="M4 42H176" stroke="#6b8190"/></svg>'
}
el('models').innerHTML=FLEET.map((m,i)=>'<button class="choice'+(i===model?' on':'')+'" data-model="'+i+'">'+art(i)+m.name+'</button>').join('');
const sel=id=>el(id).selectedIndex,option=(value,label)=>'<option value="'+value+'">'+label+'</option>';
let quality=2,obkatkaMode=false;try{const sg=localStorage.getItem('tramSpbGfx1');if(sg!==null&&['0','1','2'].includes(sg))quality=+sg}catch{}
function pane(id){
 for(const a of ['mainMenu','freeMenu'])el(a).hidden=id!==a;
 el(id).scrollTop=0
}
function stops(){
 const list=LINES[sel('pathChoice')].stops.filter(z=>z.dir===sel('dir')&&!z.end);
 el('start').innerHTML=list.map(z=>option(z.index,z.name)).join('');
 times();preview()
}
function times(){
 const z=LINES[sel('pathChoice')].stops[+el('start').value],a=departures(ROUTE_META?.directions?.[z.dir]?.timetableKey||(z.dir?'r':'main'));
 const old=el('time').selectedIndex;
 el('time').innerHTML=a.map((t,i)=>{const x=tripPlan(LINES[sel('pathChoice')],z.dir,i).times[z.index];return option(x,clock(x,false)+(x>=86400?' (+1)':''))}).join('');
 el('time').selectedIndex=old>=0?Math.min(old,a.length-1):a.findIndex(t=>t>=28800);
 const viaGroup=ROUTE_META?.viaGroup??null;const real=!sel('pathChoice')&&(!z.offset||z.dir&&viaGroup!=null&&z.g===viaGroup);
 const tzLabel=CITY_CFG?.tzLabel||'';const _lt=document.querySelector('label[for=time]');if(_lt)_lt.textContent=(real?'Отправление':'Расчётное время')+(tzLabel?' · '+tzLabel:'');
 const dLbl=ROUTE_META?.timetableDateLabel||CITY_CFG?.dateLabel||'';text('info',real?'График '+dLbl+'. Выбранный день недели меняет пассажиропоток.':'Время рассчитано по графику '+dLbl+'. День недели меняет пассажиропоток.')
}
function opts(){return {model,trip:sel('time'),start:+el('start').value,track:sel('pathChoice'),depot:false,ext:true,anarchy:!!el('anarchyMenu')?.checked,time:+el('time').value,weather:sel('weather'),weekend:!!sel('day'),date:CITY_CFG?.date||'2026-12-28',season:+(el('season')?.value??3),density:1,trafficDensity:1,auto:sel('mode')===1,hard:sel('mode')===2}}
function preview(){
 const o=opts(),d=sel('dir'),list=LINES[o.track].stops,begin=list[o.start],end=list.find(z=>z.end&&z.dir===d);
 if(!game)game=new Game(o);focus=null;roof=heading=0;
 el('models').querySelectorAll('button').forEach((a,i)=>a.classList.toggle('on',i===model));
 const dc=ROUTE_META?.directions?.[d];el('title').innerHTML=dc?dc.from+'<br>'+dc.to:'';
 const vc=ROUTE_META?.variants?.[o.track];text('district',vc?vc.name:(ROUTE_META?.title||''));
 el('routeMeta').innerHTML=[meters(end.s-begin.s),'Остановок · '+(end.index-o.start+1),clock(o.time,false)+(CITY_CFG?.tzLabel?' '+CITY_CFG.tzLabel:'')].join('<i class="dot"></i>');
}
function start(id=0){
 if(obkatkaMode&&el('obkatkaStart')){
  const [or,os]=String(el('obkatkaStart').value||'64:0').split(':');
  const curRoute=String(new URLSearchParams(location.search).get('route')||CITY_CFG?.defaultRoute||'64');
  if(or&&or!==curRoute){
   location.search='?route='+encodeURIComponent(or)+'&free=1&start='+encodeURIComponent(os||'0');
   return;
  }
 }
 endBrake();
 menu=false;el('setup').hidden=true;el('hud').hidden=false;measureCab();credit.hidden=true;paused=false;el('layer').hidden=true;zoom=1;fast=1;overlay=false;el('inspect').hidden=true;
 let o=opts();
 if(obkatkaMode){o.freeDrive=true;const _qs=new URLSearchParams(location.search);if(_qs.get('s')){o.start=0;}else{const [,os]=String(el('obkatkaStart')?.value||'64:0').split(':');const maxSt=Math.max(0,(LINES[0]?.stops?.length||1)-1);o.start=Math.min(maxSt,Math.max(0,+(os||0)));}}
 game=new Game(o);
 el('drawer').hidden=true;game.checkpoint();focus=null;roof=heading=0;sound.init();if(game.freeDrive&&typeof spbRestoreFreeSession==='function')spbRestoreFreeSession(game);
 sound.bind(game);accum=0;hTick=-1;last=performance.now();
}
function home(){pane('mainMenu');menu=true;paused=false;el('setup').hidden=false;el('hud').hidden=true;el('layer').hidden=true;sound.clear();preview()}
function modal(title,html,mode='pause'){
 game.walkKeys.clear();endBrake();modeNow=mode;paused=true;remap=null;el('layer').hidden=false;text('modalTitle',title);el('content').innerHTML=html;el('layer').querySelector('article').scrollTop=0
}
function btn(x,t,a=''){return '<button class="'+a+'" data-act="'+x+'">'+t+'</button>'}
function resume(){if(!menu&&game.finished)return home();if(!menu&&game.over){act('reset');return}paused=false;remap=null;el('layer').hidden=true;modeNow='';game.sign=0;last=performance.now()}
function help(){
 modal('Управление вагоном','<p>Передвиньте рукоятку справа вверх для тяги или вниз для торможения. Можно коснуться нужной ступени. Рукоятка сохраняет положение, когда вы отпускаете её. «Выбег» сразу возвращает её на ноль.</p><p>Чтобы тронуться, закройте двери и дождитесь сигнала. Для экстренной остановки нажмите «Экстр.». После полной остановки нажмите ещё раз, чтобы снять тормоз.</p><p>Выберите стрелку за 6–65 м до перевода и пройдите салазку на выбеге. Повторное нажатие отменяет выбор. Отдельные кнопки со стрелками ← и → включают поворотники.</p><p>Кнопка с токоприёмником управляет им под проводом. На участках без контактного провода вагон сам опускает токоприёмник и переходит на АКБ. На участке без сети подъём заблокирован.</p><p>«Авто» включает автопилот. Чтобы вести вручную, сдвиньте рукоятку. В меню «Ещё» доступны реверсор, освещение, масштаб и выход из кабины. Для смены направления остановитесь и выберите выбег.</p><p>На трамвайном светофоре три верхних огня требуют остановиться. Нижний огонь разрешает проезд в направлении включённого верхнего. Дайте машинам освободить пути.</p><h3>Клавиши</h3><div class="keylist">'+Object.entries(labelKey).map(([a,[name]])=>'<div class="item row split"><span>'+name+'</span><button data-remap="'+a+'">'+key(a)+'</button></div>').join('')+'</div>'+btn('resume','Понятно','primary'),'help')
}
const handle=el('handle'),drawer=el('drawer'),touchCab=el('cab');
el('ticks').innerHTML=Array.from({length:9},(_,i)=>'<span style="top:'+i*12.5+'%">'+(i===4?'0':(i<4?'Х':'Т')+Math.abs(i-4))+'</span>').join('');
const auxKeys={forward:'Вперёд',neutral:'Нейтраль',backward:'Назад',lights:'Фары',salon:'Салон',haz:'Аварийка',wiper:'Дворник',sand:'Песок',power:'Питание',zoomOut:'Масштаб −',zoomIn:'Масштаб +',dispatch:'Диспетчер',outside:'Выйти',map:'Схема',help:'Помощь'};
el('gearbox').innerHTML=Object.entries(auxKeys).map(([k,v])=>btn(k,v)).join('');
el('alerts').append(el('aspect'),el('pedSign'));
for(const id of ['turnout','notice']){let d=document.createElement('div');d.id=id;el('alerts').append(d)}
function fold(v){drawer.hidden=!v;el('more').setAttribute('aria-expanded',v)}
el('more').onclick=()=>fold(true);el('fold').onclick=()=>fold(false);
drawer.onclick=e=>{if(e.target.closest('[data-act]'))fold(false)};
document.addEventListener('pointerdown',e=>{if(!drawer.hidden&&!drawer.contains(e.target))fold(false)},true);
let held=null;
function setHandle(v){
 if(paused||menu||game.over||game.crash||game.walker||game.incident)return;
 endBrake();game.notch(v);game.sound('tick');showHandle(game.step);hTick=-1
}
function showHandle(v){
 if(handle._v===v)return;
 handle._v=v;handle.setAttribute('aria-valuenow',v);handle.setAttribute('aria-valuetext',v===0?'Выбег':(v>0?'Тяга ':'Торможение ')+Math.abs(v));
 const y=(4-v)/8;el('grip').style.top='calc('+y*100+'% + '+(16-y*32)+'px)';el('grip').style.setProperty('--tint',v>0?'#72ffd7':v<0?'#ff8b67':'white')
}
function moveLever(e){
 if(!held||e.pointerId!==held.id)return;
 const r=held.rect,n=clamp(Math.round(4-8*(e.clientY-r.top-16-held.offset)/(r.height-32)),-4,4);
 if(held.last!==n){held.last=n;setHandle(n)}
}
handle.onpointerdown=e=>{
 if(held||paused||menu)return;
 e.preventDefault();handle.setPointerCapture(e.pointerId);
 const r=el('grip').getBoundingClientRect();
 held={id:e.pointerId,rect:handle.getBoundingClientRect(),offset:e.target.closest('#grip')?e.clientY-r.top-r.height/2:0};moveLever(e)
};
handle.onpointermove=moveLever;
handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=e=>{if(held?.id===e.pointerId)held=null};
handle.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();setHandle(clamp(game.step+(e.key==='ArrowUp'?1:-1),-4,4))}};
for(const b of document.querySelectorAll('[data-walk]')){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);game.walkKeys.add(b.dataset.walk)};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>game.walkKeys.delete(b.dataset.walk)
}
addEventListener('visibilitychange',()=>{if(document.hidden&&!menu&&!paused)settings()});
document.addEventListener('click',e=>{if(e.target.closest('#cab button'))hTick=-1});
const touchBtns=[...touchCab.querySelectorAll('button[data-act]')];
function mobileHud(g,m){
 const copy=(a,b)=>text(a,el(b).textContent),s=g.sw;
 showHandle(g.step);
 el('walking5').hidden=!g.walker;
 copy('dest','target');copy('metres','distance');copy('diff','lateness');el('diff').style.color=el('lateness').style.color;
 el('progress').firstChild.style.width=el('bar').firstChild.style.width;
 text('remain',g.stop.end?'Конечная':g.remain>=0?'До отпр. '+timeDiff(g.remain).slice(1):'Отправление прошло');
 copy('due',g.here&&!g.stop.end?'delay':'plan');copy('now','clock');copy('cell','percent');copy('volts','volt');copy('rate','speed');
 copy('km','v');copy('roadLimit','limit');copy('gear','driveText');el('km').className=el('v').className;
 const showNext=el('after').textContent!=='—';
 text('ahead',showNext?'Далее '+el('after').textContent:'Далее · без снижения');
 copy('braking','brakeEstimate');
 text('gate',g.state==='open'||g.state==='opening'?'Закрыть двери':'Открыть двери');
 text('pole',g.onBatterySection?'Автоном.':g.pant?'Опустить':'Поднять');text('emergency',g.em?'Снять':'Экстр.');
 text('count',el('load').textContent+' · '+el('crowd').textContent);
 text('moreInfo',el('shoe').textContent+' '+el('range').textContent+' · '+el('brakeEstimate').textContent+' · '+el('switch').firstChild.textContent+' · '+el('nextStop').textContent+' '+el('nextDist').textContent);
 const states={auto:g.auto,anarchy:!!g.anarchy,doors:g.state!=='shut',em:g.em,pan:g.pant,battery:g.bat,forward:g.dir===1,neutral:!g.dir,backward:g.dir<0,left:g.sign===-1,right:g.sign===1,lb:g.blink===-1||g.blink===2,rb:g.blink>0,haz:g.blink===2,lights:g.lamp,salon:g.inside,wiper:g.wiper,power:g.on,sand:g.sand};
 for(const b of touchBtns){let on=states[b.dataset.act];if(on!=null&&b._active!==on){b._active=on;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(!!on))}}
 const d=s?g.span(s.s):-1;
 el('turnout').hidden=!s||g.walker||d<0||d>200;
 if(!el('turnout').hidden)text('turnout','Стрелка '+meters(d)+' · нужно '+(s.key>0?'→':'←')+' · стоит '+(s.actual>0?'→':'←'));
 if(g.walker)m='Удерживайте стрелки для ходьбы';
 else if(g.until>=g.age&&g.note)m=g.note;
 else if(m.includes('для ручного управления')||m.includes(' тяга   ·'))m='';
 else if(s&&m.includes('держите'))m='Выбег · выберите стрелку '+(s.key>0?'вправо':'влево');
 else m=m.replace(/^(?:[A-Z]|[123]|Пробел)\s*•\s*/,'');
 el('notice').hidden=!m;text('notice',m)
}

function settings(){
 modal(menu?'Настройки':'Пауза', (menu?'':'<p><b>'+game.served+'</b> остановок • '+meters(game.driven)+' • '+game.score+' очков</p><div class="btns">'+btn('resume','Продолжить','primary')+btn('help','Управление')+btn('map','Схема')+btn('log','Журнал')+'</div><div class="div"></div>')+
 '<div class="item row split">Графика<select style="width:55%" id="graphics">'+['Экономичная','Чёткая','Детальная'].map((l,i)=>'<option '+(i===quality?'selected':'')+'>'+l+'</option>').join('')+'</select></div>'+
 ['Информатор','Вагон','Улица и погода'].map((a,i)=>'<div class="item row split">'+a+'<input type="range" min="0" max="1" step=".01" value="'+sound.vol[i]+'" data-volume="'+i+'"></div>').join('')+
 (menu?'<div class="btns">'+btn('resume','Готово','primary')+'</div>':'<div class="item row split">Пассажиропоток<input type="range" min=".25" max="2.5" step=".25" value="'+game.o.density+'" id="density"></div>'+
 '<div class="item row split">Плотность машин<input type="range" min=".25" max="2.5" step=".25" value="'+game.o.trafficDensity+'" id="trafficDensity"></div>'+
 [1,2,3,4].map(i=>'<div class="item row split">Усилие на ступени '+i+'<input type="range" min=".1" max="1" step=".05" value="'+game.stepScale[i]+'" data-stage="'+i+'"></div>').join('')+
 '<div class="btns">'+btn('reset','К контрольной точке')+btn('home','Завершить рейс','warn')+'</div>')+'<p class="small low">Данные © OpenStreetMap contributors, ODbL 1.0. График № '+(ROUTE_META?.label||'')+' · '+(ROUTE_META?.timetableDateLabel||CITY_CFG?.dateLabel||'')+'. Время между контрольными остановками рассчитано для игры. Голос синтезирован.</p>')
}
function mapView(){
 const G=game,list=G.list,a=G.line.track;
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const [x,y] of a.p){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)}
 const scale=Math.min(500/(x1-x0),200/(y1-y0)),cx=(x0+x1)/2,cy=(y0+y1)/2;
 const at=p=>[275+(p[0]-cx)*scale,120+(p[1]-cy)*scale],pin=at(G.position(G.s)),xy=[];
 for(let i=0;i<a.p.length;i++){
  const p=at(a.p[i]);
  if(!i||i===a.p.length-1||distance(p,xy.at(-1))>.45)xy.push(p.map(x=>+x.toFixed(2)))
 }
 modal('Схема маршрута','<svg class="mapline" viewBox="0 0 550 240"><polyline points="'+xy.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="#ff7049" stroke-width="3"/>'+list.map(z=>{let [x,y]=at(a.at(z.s));return '<circle cx="'+x+'" cy="'+y+'" r="1.55" fill="#f3f5ef"/>'}).join('')+'<circle cx="'+pin[0]+'" cy="'+pin[1]+'" r="6" fill="#80f2d5" stroke="#162b38" stroke-width="2"/></svg><p class="low">Зелёная точка отмечает вагон. Указаны отправления и прибытие на конечную. Между контрольными остановками время расчётное.</p>'+Array.from({length:G.goal-G.idx+1},(_,i)=>{let z=list[G.idx+i],t=G.plan.times[z.index];return '<div class="item row split '+(i===0?'bright':'')+'"><b>'+clock(t,false)+'</b><span class="grow">'+nameOf(z)+'</span><span class="low small">'+(z.check?'проверить · ':'')+(z.vienna?'Венская':z.end?'Конечная':'Платформа')+'</span></div>'}).join(''),'map')
}
function departuresPanel(){
 const dirs=ROUTE_META?.directions||[],rows=[];for(const dc of dirs){const tb=TIMETABLE[dc.timetableKey];if(tb?.times)rows.push([dc.departureTitle||dc.label,tb.times,false])}for(const dc of dirs){const tb=TIMETABLE[dc.timetableKey];if(dc.viaKey&&tb?.[dc.viaKey])rows.push([dc.viaTitle||dc.label,tb[dc.viaKey],false])}for(const dc of dirs){const tb=TIMETABLE[dc.timetableKey];if(tb?.arrivals)rows.push([dc.arrivalTitle||('Прибытие · '+dc.to),tb.arrivals,true])}
 modal('№ '+(ROUTE_META?.label||'')+' · '+(ROUTE_META?.timetableDateLabel||CITY_CFG?.dateLabel||''),'<select id="refList">'+rows.map(([t],i)=>option(i,t)).join('')+'</select><div id="serviceGrid"></div><p class="small low">'+(ROUTE_META?.departuresNote||CITY_CFG?.timeNote||'')+'</p><div class="btns">'+btn('resume','Закрыть','primary')+'</div>');
 function refresh(){
  const k=sel('refList'),a=rows[k][1];
  let html='<p class="small bright">'+(rows[k]?.[2]?'Прибытие · без посадки':'Отправления')+' · '+a.length+'</p>';
  for(let h=5;h<=25;h++){
   const row=a.filter(t=>Math.floor(t/3600)===h);if(row.length)html+='<div class="item row"><b class="bright">'+dur(h%24)+(h>23?'⁺¹':'')+'</b><span style="word-spacing:12px;margin-left:20px">'+row.map(t=>dur(t/60%60)).join(' ')+'</span></div>'
  }
  el('serviceGrid').innerHTML=html
 }
 el('refList').selectedIndex=menu?sel('dir'):game.stop.dir;el('refList').onchange=refresh;refresh()
}
function act(x){
 let G=game;
 if(x==='departures')return departuresPanel();if(x==='help')return help();if(x==='home')return home();if(x==='resume')return resume();
 if(menu){
  if(x==='free'){obkatkaMode=false;const ob=el('obkatkaBox');if(ob)ob.hidden=true;const rl=el('routeChoiceLbl');if(rl)rl.hidden=false;if(el('routeChoice'))el('routeChoice').hidden=false;if(el('dir'))el('dir').hidden=false;if(el('start'))el('start').hidden=false;const h2=document.querySelector('#freeMenu h2');if(h2)h2.textContent='Выбор маршрута';if(el('go'))el('go').innerHTML='Начать рейс <span>→</span>';pane('freeMenu');}
  if(x==='obkatka'){obkatkaMode=true;const ob=el('obkatkaBox');if(ob)ob.hidden=false;const rl=el('routeChoiceLbl');if(rl)rl.hidden=true;if(el('routeChoice'))el('routeChoice').hidden=true;if(el('dir'))el('dir').hidden=true;if(el('start'))el('start').hidden=true;const h2=document.querySelector('#freeMenu h2');if(h2)h2.textContent='Обкатка';if(el('go'))el('go').innerHTML='Начать обкатку <span>→</span>';pane('freeMenu');}
  if(x==='back')pane('mainMenu');if(x==='config')settings();return
 }
 if(x==='reset'){if(!G.over&&(G.mission||G.o.depot||G.o.intersection&&!G.served))return start(G.mission);endBrake();G.reset();sound.bind(G);fast=1;accum=0;roof=heading=0;G.traffic=null;sound.clear();focus=null;hTick=-1;return resume()}
 if(x==='pause'){endBrake();if(paused)resume();else settings();return}
 if(x==='anarchy'){G.anarchy=!G.anarchy;const cb=el('anarchyMenu');if(cb)cb.checked=G.anarchy;G.log(G.anarchy?'Анархия ВКЛ · без лимита и сходов':'Анархия ВЫКЛ · обычный режим');hTick=-1;hud(G);return}
 if(x==='map'||G.bay&&!G.inWash()&&x==='use'&&!G.walker)return mapView();
 if(x==='inspect'){overlay=!overlay;el('inspect').hidden=!overlay;resume();return}
 if(x==='log')return modal('Журнал рейса',G.events.map(t=>'<div class="item">'+t+'</div>').join('')||'Событий пока нет','log');
 if(paused)return;
 if(G.incident&&!['dispatch','zoomIn','zoomOut','fast'].includes(x))return;
 if(G.walker&&x==='doors')x='outside';
 if(x==='right'&&(G.walker||G.inWash()||G.stage==='approach'))x='use';
 if(G.walker&&!['use','outside','dispatch','zoomIn','zoomOut','fast'].includes(x))return;
 if(x==='outside'){G.walkKeys.clear();return G.leaveCab()}
 if(x==='dispatch'){G.auto=false;if(!G.v&&G.stage!=='prep')G.step=0;G.sound('dispatch');return G.dispatch()}
 if(x==='use'){G.auto=false;return G.use()}
 if(['forward','neutral','backward'].includes(x))return G.setDir(({forward:1,neutral:0,backward:-1})[x]);
 if(['coast','em','auto','reset','doors'].includes(x))endBrake();
 if(['minus','plus','coast','em','doors','battery','pan','power','reverse','left','right'].includes(x))G.auto=false;
 if(!['bell','zoomIn','zoomOut','fast'].includes(x))G.sound('tick');
 switch(x){
  case 'minus':G.notch(G.step-1);break;
  case 'plus':G.notch(G.step+1);break;
  case 'coast':G.notch(0);break;
  case 'em':if(G.em&&(G.v>0||G.incident||G.crash))return;G.em=!G.em;G.step=0;if(G.em)G.stats.em++;G.log(G.em?'Экстренный тормоз':'Тормоз отпущен');break;
  case 'auto':if(G.bay)return G.log('Манёвры · ручное управление');if(G.em||G.job||['prep','call','rig','clear','permit','linked','detach','parked','ready','returnCab'].includes(G.stage))return G.log('Сначала завершите операцию');G.auto=!G.auto;G.sign=0;G.step=0;G.log(G.auto?'Автопилот включён':'Ручное управление');break;
  case 'doors':if(G.state==='open'||G.state==='opening')G.close();else G.open();break;
  case 'bell':G.bellNow();break;
  case 'pan':if(!G.wire||G.onBatterySection){G.log('Автономный участок • токоприёмник опущен');break}G.pant=!G.pant;G.sound('pan');G.log(G.pant?'Подъём токоприёмника':'Опускание токоприёмника');break;
  case 'battery':if(!G.wire||G.onBatterySection){G.log('На участке без провода АКБ включена автоматически');break}G.bat=!G.bat;G.log('Автономный ход '+(G.bat?'включён':'отключён'));break;
  case 'power':G.on=!G.on;G.step=0;break;
  case 'left':case 'right':G.sign=x==='left'?-1:1;break;
  case 'sand':G.sand=!G.sand;G.log(G.sand?'Песочница включена':'Песочница отключена');break;
  case 'lights':G.lamp=!G.lamp;G.log('Фары '+(G.lamp?'включены':'выключены'));break;
  case 'salon':G.inside=!G.inside;G.log('Освещение салона '+(G.inside?'включено':'выключено'));break;
  case 'wiper':G.wiper=!G.wiper;G.log('Стеклоочиститель '+(G.wiper?'включён':'выключен'));break;
  case 'lb':case 'rb':case 'haz':{let d=x==='lb'?-1:x==='rb'?1:2;G.blink=G.blink===d?0:d;break}
  case 'zoomIn':case 'zoomOut':zoom=clamp(zoom*(x==='zoomIn'?1.16:1/1.16),.55,2.4);break;
  case 'fast':fast=fast===1?2:fast===2?5:fast===5?10:1;sound.clear();G.log('Время ×'+fast+(fast===1?'':' • звук выключен'));break
 }
}
let heldBrake=null;
function beginBrake(source,x='minus'){
 if(menu||paused||heldBrake)return;
 act(x);heldBrake={source,x,due:performance.now()+220}
}
function endBrake(){heldBrake=null}
function applyBrakeHold(t){
 if(paused||menu){endBrake();return}
 while(heldBrake&&t>=heldBrake.due){let h=heldBrake;h.due+=140;if((h.x==='minus'?game.step>-4:game.step<4))act(h.x)}
}
for(let brakeButton of [el('brakeButton'),el('pullButton')]){
brakeButton.addEventListener('pointerdown',e=>{if(e.button===0){brakeButton.setPointerCapture(e.pointerId);beginBrake('pointer',brakeButton.dataset.act)}});
for(let ev of ['pointerup','pointercancel','lostpointercapture'])brakeButton.addEventListener(ev,()=>{if(heldBrake?.source==='pointer'){applyBrakeHold(performance.now());endBrake()}});
}
document.addEventListener('click',e=>{
 let b=e.target.closest('button');if(!b)return;
 if(b.dataset.act&&!(['minus','plus'].includes(b.dataset.act)&&e.detail>0)){
  let x=b.dataset.act;
  if((x==='left'||x==='right')&&game.sign===(x==='left'?-1:1))game.sign=0;
  else act(x)
 }
 if(b.dataset.notch!=null&&!paused&&!menu){
  const n=+b.dataset.notch;
  if(n<=0||game.state==='shut'&&!game.em){endBrake();game.notch(n);game.sound('tick')}
 }
 if(b.dataset.remap){remap=b.dataset.remap;b.textContent='…'}
 if(b.dataset.model!==undefined){model=+b.dataset.model;preview()}
 b.blur()
});
document.addEventListener('input',e=>{
 let a=e.target;if(a.dataset.volume!=null)sound.vol[a.dataset.volume]=+a.value;
 if(a.id==='graphics'){manualGraphics=true;budgetMode=false;quality=a.selectedIndex;try{localStorage.setItem('tramSpbGfx1',String(quality))}catch{}window.detailDpr=[1,1.65,2][quality];resize()}
 if(a.dataset.stage)game.stepScale[a.dataset.stage]=+a.value;
 if(a.id==='density')game.o.density=+a.value;
 if(a.id==='trafficDensity')game.o.trafficDensity=+a.value;
 if(a.id==='alpha')opacity=+a.value;if(a.id==='scale')sc=+a.value;if(a.id==='rotate')rot=a.value*Math.PI/180;if(a.id==='filter')unverified=a.checked;
});
el('file').onchange=e=>{let f=e.target.files[0];if(!f)return;let img=new Image(),url=URL.createObjectURL(f);img.onload=()=>{source=img;URL.revokeObjectURL(url)};img.src=url};
cv.onpointerdown=e=>{if(overlay)drag=[e.clientX,e.clientY,ox,oy]};
addEventListener('pointermove',e=>{if(drag){ox=drag[2]+(e.clientX-drag[0])/12;oy=drag[3]+(e.clientY-drag[1])/12}});
addEventListener('pointerup',()=>drag=null);
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if(remap){e.preventDefault();let x=Object.keys(keys).find(k=>keys[k]===e.code);if(x)keys[x]=keys[remap];keys[remap]=e.code;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(keys))}catch{}help();return}
 if(paused){if(e.code===keys.pause||e.code==='Escape'){e.preventDefault();resume()}return}
 if(menu){if(e.code==='Escape')pane('mainMenu');return}
 if(game.walker&&['KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();game.walkKeys.add(e.code);return}
 let x=Object.keys(keys).find(k=>keys[k]===e.code);if(!x)return;e.preventDefault();if(!e.repeat){if(x==='minus'||x==='plus')beginBrake('keyboard',x);else act(x)}
});
addEventListener('keyup',e=>{game.walkKeys.delete(e.code);if((e.code===keys.minus||e.code===keys.plus)&&heldBrake?.source==='keyboard'){applyBrakeHold(performance.now());endBrake()}if(e.code===keys.left||e.code===keys.right)game.sign=0});
addEventListener('blur',()=>{endBrake();if(game)game.sign=0;if(!menu&&!paused)settings()});
cv.addEventListener('wheel',e=>{if(!menu&&!paused)act(e.deltaY>0?'zoomOut':'zoomIn')});
el('go').onclick=()=>start();
if(el('date'))el('date').onchange=()=>{
 const d=new Date(el('date').value+'T12:00:00');if(isNaN(+d))return;
 el('day').selectedIndex=+[0,6].includes(d.getDay());
 el('season').selectedIndex=[3,3,2,2,2,0,0,0,1,1,1,3][d.getMonth()];times();preview()
};el('dir').onchange=stops;el('day').onchange=()=>{times();preview()};
el('pathChoice').onchange=stops;for(let id of ['weather','mode','time','season'])if(el(id))el(id).onchange=preview;
if(el('timeOfDay'))el('timeOfDay').onchange=()=>{const target=+el('timeOfDay').value,ts=el('time');if(ts&&ts.options?.length){let best=0,bd=Infinity;for(let i=0;i<ts.options.length;i++){const d=Math.abs(+ts.options[i].value-target);if(d<bd){bd=d;best=i}}ts.selectedIndex=best}preview()};
el('start').onchange=()=>{times();preview()};
function hud(G){
 const z=G.stop,s=G.step,lim=G.lim,v=G.v*3.6,k=key;
 const next=G.list[(G.idx+1)%G.list.length],obj=G.objective();
 el('hud').classList.toggle('walking',!!G.walker);
 text('outside',k('outside')+(G.walker?'  Войти в кабину':'  Выйти из кабины'));
 el('use').parentElement.classList.toggle('context',!!G.walker||G.stage==='approach'||G.inYard());
 text('use','E Действие');
 text('objective',obj);el('objective').hidden=!obj;
 [...el('reverser').children].forEach((a,i)=>a.classList.toggle('active',G.dir===1-i));
 text('routeNo',G.service?(ROUTE_META?.serviceLabel||'Д'):(ROUTE_META?.label||''));text('target',nameOf(z));text('street',G.lastStop&&!G.here?'От '+nameOf(G.lastStop):z.end?'Конечная':z.vienna?'Венская платформа':(ROUTE_META?.directions?.[z.dir]?.hudTo||''));
 text('distance',G.here?'На месте':meters(G.dist));
 text('plan','Приб. '+clock(G.due));text('delay',z.end?'Нет посадки':'Отпр. '+clock(G.departure));
 const delay=G.here?(G.arrival??G.t)-G.due:G.lastDelay;
 text('until',z.end?'Только высадка':G.remain>=0?'До отправления '+timeDiff(G.remain).slice(1):'Время отправления прошло');
 text('lateness',Math.abs(delay)<5?'По графику':timeDiff(delay));el('lateness').style.color=delay>5?'#ff987c':delay< -5?'#92caff':'#80ecd5';
 text('nextStop',G.service||z.end?'Конечная':nameOf(next));text('nextDist',G.service||z.end?'':meters(z.gap+G.dist));
 el('bar').firstChild.style.width=clamp(100*(1-G.dist/(G.list[mod(G.idx-1,G.list.length)].gap||1)),0,100)+'%';
 text('v',Math.round(v));text('driveText',(!G.dir?'Нейтраль':G.dir<0?'Назад':G.em?'Экстр.':!s?'Выбег':(s<0?'Т':'Х')+Math.abs(s)));
 el('v').className=(!G.anarchy&&v>lim)?'red':'';text('limit',G.anarchy?'∞':lim);el('limit').classList.toggle('anarchy',!!G.anarchy);el('roadLimit').classList.toggle('anarchy',!!G.anarchy);if(el('anarchyBtn'))el('anarchyBtn').classList.toggle('on',!!G.anarchy);if(el('anarchyBtnDesk'))el('anarchyBtnDesk').classList.toggle('active',!!G.anarchy);
 if(el('steps').dataset.s!==String(s)){el('steps').dataset.s=s;el('steps').innerHTML=Array.from({length:9},(_,i)=>'<button type="button" data-notch="'+(i-4)+'" class="'+(s===i-4?'now'+(s<0?' down':''):'')+'">'+(i===4?'0':(i<4?'Т':'Х')+Math.abs(i-4))+'</button>').join('')}
 const stopMeters=stoppingDistance(G);
 text('brakeEstimate',(G.em?'Экстренный':'Путь на Т4')+' ≈ '+Math.ceil(stopMeters)+' м');
 text('brakeButton','↓\nТормоз');text('pullButton','↑\nТяга');text('rollButton','0\nВыбег');
 for(let [key,on] of [['left',G.sign<0],['right',G.sign>0],['lb',G.blink===-1||G.blink===2],['rb',G.blink>0]])document.querySelector('.bc [data-act='+key+']').dataset.on=+on;
 el('brakeButton').classList.toggle('braking',s<0||G.em);el('pullButton').classList.toggle('active',s>0&&!G.em);
 let [l,d]=upcoming(G.line,G.s,G.m,lim);text('after',Number.isFinite(d)?l+' • '+meters(d):'—');
 const w=G.sw,ds=w?(w.lock?0:mod(w.s-G.s,G.gap)):Infinity,star=w?w.actual===w.key:true,way=x=>x>0?'вправо':'влево';
 const switchText=w?'<b>Стрелка • '+meters(ds)+'</b><div class="small '+(star?'bright':'red')+'">Нужно '+way(w.key)+' · стоит '+way(w.actual)+'</div><div class="low small">'+(w.lock?'Занята вагоном':w.remote?'Прямая команда':'Салазка через '+meters(ds+G.m.shoe-12.5))+'</div>':'<b>Стрелка</b><div class="low small">Нет стрелок на маршруте</div>';
 if(el('switch')._last!==switchText){el('switch').innerHTML=switchText;el('switch')._last=switchText}
 const sig=G.sig;
 const sigD=sig?G.span(sig.s)-G.consist:Infinity,aspect=sig?G.signal(sig):1;
 el('aspect').hidden=!sig||G.dir!==1||sigD<0||sigD>Math.max(92,stopMeters+G.v*1.9+15)||G.inYard();
 const cross=G.line.zebra.find(x=>x>=G.s+G.consist);
 const ahead=cross!=null?cross-G.s-G.consist:-1;
 el('pedSign').hidden=G.bay||G.dir!==1||!(ahead>=0&&ahead<85);
 if(!el('pedSign').hidden)text('pedText','Переход · '+meters(ahead));
 if(sig){const railPlan=plans[G.line.nodes.get(sig.s)];text('aspect',(railPlan?.rail?(aspect===1?'Трамвай · проезд разрешён':'Трамвай · стойте'):['Стойте','Проезд разрешён','Смена сигнала'][aspect])+' · '+meters(sigD));el('aspect').style.color=['#ff907c','#7cebc7','#f4bd6d'][aspect];}
 text('clock',clock(G.skyT??G.t));
 const _cap=G.m?.max||G.m?.nom||260,_ld=Math.round(G.load||0);
 text('paxHud','Пасс. '+_ld+' / '+_cap);
 if(G.freeDrive&&typeof spbFreeQuests==='function'){
  const _fq=spbFreeQuests(G),_fok=_fq.filter(x=>x.ok).length;
  const _tr=(typeof spbFreeTransfers==='function')?spbFreeTransfers(G):[];
  text('questHud',_tr.length?_tr[0].label:(G.anarchy?'Обкатка · Фан':'Обкатка ★ '+_fok+'/'+_fq.length));
 }else if(typeof spbChallenges==='function'){
  const _ch=spbChallenges(G),_ok=_ch.filter(x=>x.ok).length;
  text('questHud',G.anarchy?'Фан-режим':'★ '+_ok+'/'+_ch.length);
 }text('weatherIcon',['Ясно','Дождь','Снег','Метель'][G.o.weather]);
 text('speed','×'+fast);text('volt',G.on?'550 В':'Откл.');
 if(el('shoe'))text('shoe','Под проводом');text('percent',Math.round(G.batt*100)+'%');text('range','≈ '+meters(G.range*G.batt));
 el('charge').style.width=100*G.batt+'%';text('load',G.people.length+' / '+G.m.max+' чел.');text('crowd',G.service?'Служебный':G.dist<230?'Ждут '+G.wait.length:(ROUTE_META?.missionLabel||('Рейс № '+(ROUTE_META?.label||''))));
 text('doors',G.walker?'N  В кабину':'▥\n'+({open:'Закрыть',opening:'Закрыть',closing:'Открыть',warning:'Открыть',shut:'Открыть'}[G.state]));
 for(let [i,state] of [['pilot',G.auto],['doors',G.state!=='shut']])el(i).classList.toggle('active',state);
 let m='',u=G.line.wire.find(([a,b])=>b+G.m.shoe>G.s),dist=u?u[0]+G.m.shoe-G.s:Infinity;
 if(G.crash)m=G.crash.why;
 else if(G.walker)m='WASD · идти    Shift · быстрее    E · действие';
 else if(G.job||G.incident)m=obj;
 else if(!G.on)m=k('power')+' • Включить вагон';
 else if(G.em)m=k('em')+' • Отпустить экстренный тормоз';
 else if(G.state==='open'&&G.handled&&G.stop.roadside&&(G.wait.length||G.exit.length)&&!boardingClear(G,G.stop))m='Ждём, пока машины освободят проход';
 else if(G.state==='open')m=G.busy>0||G.walk.some(w=>w.type==='in'||w.type==='out')?'Идёт посадка и высадка':k('doors')+' • Закрыть двери';
 else if(G.state!=='shut')m=G.state==='opening'?(G.closeRequest?'Закрытие принято':'Двери открываются'):'Осторожно, двери закрываются';
 else if(['call','prep','rig','clear','permit','linked','detach','shunt','blocked','approach'].includes(G.stage)&&obj)m=obj;
 else if(G.bay)m=G.dir===0?'Выберите направление':obj;
 else if(G.here&&!G.service)m=k('doors')+' • Открыть двери';
 else if(G.dir===0)m=k('forward')+' • Реверсор в нейтрали';
 else if(G.auto&&G.v<.12&&G.block<2)m=G.reason==='Светофор'?'Автопилот · ждём разрешающий сигнал':'Автопилот · на пути '+G.reason.toLowerCase();
 else if(G.block<Math.max(65,stopMeters+G.v*1.5+12))m=G.reason==='Светофор'?'До стоп-линии • '+meters(sigD):G.reason+' • '+meters(G.block);
 else if(dist<145&&!G.bat)m='Автономный ход через '+meters(dist)+' • автоопускание';
 else if(!G.power)m=G.batt===0&&!G.wire?'АКБ разряжена • вернитесь к контрольной точке':G.wire?k('pan')+' • Поднять токоприёмник':k('battery')+' • Включить АКБ';
 else if(!G.pant&&G.wire&&dist>145)m=k('pan')+' • Поднять токоприёмник';
 else if(!G.anarchy&&v>lim+.2)m='Превышение • снизьте скорость до '+lim;
 else if(w&&!star&&ds<150)m=k('coast')+' • Выбег, держите '+k(w.key>0?'right':'left');
 else if(G.dir<0)m='Задний ход · не более 15 км/ч';
 else if(G.dist<Math.max(23,stopMeters+G.v*1.7+6))m='Торможение • остановка через '+meters(G.dist);
 else if(G.slip)m=k('sand')+' • Подать песок';
 else if(G.auto)m='Автопилот · '+k('auto')+' для ручного управления';
 else m=k('plus')+' тяга   ·   '+k('coast')+' выбег   ·   '+k('minus')+' тормоз';
 mobileHud(G,m);el('toast').hidden=G.until<G.age||!G.note;text('toast',G.note);
 if(G.over&&!paused)modal(G.over.why,'<p>Скорость '+G.over.speed.toFixed(1)+' км/ч при ограничении '+G.over.lim+' км/ч.</p><div class="btns">'+btn('reset',G.bay?'К началу манёвра':'С прошлой остановки','primary')+btn('home','В меню')+'</div>','fail');
 if(G.summary&&!paused){
  let a=G.summary;G.summary=null;const stats=G.stats;
  const items=[['Время в пути',clock(a.time)],['Пройдено',meters(a.meters)],['Обслужено остановок',a.total],['Пропущено',a.miss],['Посадка / высадка',G.picked+' / '+G.dropped],['Отклонение',timeDiff(G.lastDelay)],['Превышения',stats.speed],['Экстренное торможение',stats.em],['Проезд на красный',G.viol],['Очки',a.score]];
  const ok=!a.miss&&!G.viol&&!stats.speed;
  const recordLine=a.record?.best?'<p class="bright">Задания: '+a.record.stars+'/4 · лучший результат: '+a.record.best.bestStars+'/4</p>':a.record?'<p class="gold">Рекорд этого рейса не удалось сохранить</p>':'';
  modal(missions[G.mission][0],'<h3>'+a.dest+'</h3><div class="result">'+items.map(([t,v])=>'<div class="low">'+t+'<b style="color:white">'+v+'</b></div>').join('')+'</div>'+recordLine+'<p class="'+(ok?'bright':'gold')+'">'+(ok?'Рейс завершён без нарушений':'Рейс завершён с замечаниями')+'</p><p>'+stats.tasks.join(' · ')+'</p><p>'+(stats.events.join(' · ')||'Происшествий нет')+'</p><div class="btns">'+(G.endOfService?'<p>На сегодня рейсы окончены</p>':btn('resume','Обратный рейс','primary'))+btn('home','В меню')+'</div>','summary')
 }
}
// Reduce only the canvas resolution after sustained slow rendering. The
// overlay stays at native resolution. Explicit graphics choices always win.
let manualGraphics=false,slowFrames=0;
function adaptFrame(dt){
 if(quality!==1||budgetMode||manualGraphics||document.hidden||dt<=0)return;
 slowFrames=clamp(slowFrames+(dt>.037?2:-1),0,48);
 if(slowFrames===48){budgetMode=true;resize()}
}
function resetSurfaces(){
 for(const cache of [floors,roofs]){
  for(const image of cache.values()){
   const canvas=image.t||image;canvas.width=canvas.height=0
  }
  cache.clear();cache.pixels=0
 }
 if(bed){bed.canvas.width=bed.canvas.height=0;bed=null}
 illum=lightPixels=null;
 for(const canvas of screens)canvas.width=canvas.height=0;
 c=cv.getContext('2d',{alpha:false});resize()
}
function drawRun(dt,pos){
 try{render(game,dt,pos)}
 catch(error){
  console.error(error);
  if(!game.graphicsRetried){
   game.graphicsRetried=true;quality=0;window.detailDpr=1;
   resetSurfaces();game.log('Включена экономичная графика');last=performance.now()
  }else{
   modal('Не удалось отрисовать карту','<p>Игра приостановлена. Можно повторить отрисовку или вернуться к остановке.</p><div class="btns">'+btn('resume','Продолжить','primary')+btn('reset','К остановке')+btn('home','В меню')+'</div>');
   resetSurfaces()
  }
 }
}
function frame(t){
 applyBrakeHold(t);
 let dt=Math.min(.1,Math.max(0,(t-last)/1000));last=t;
 if(!paused){
  if(menu){}
  else{
   adaptFrame(dt);
   accum+=Math.min(.25,dt*(game.crash?1:fast));let _sub=0;while(accum>=tick&&_sub++<8){const was=game.crash,prev=game.s;game.update(tick);game._travel=Math.abs(game.s-prev)<1?game.s-prev:0;accum-=tick;if(!was&&game.crash){accum=0;fast=1;endBrake();break}}if(_sub>=8)accum=0;
   if(game.age>=hTick+.095||game.lim!==game.hudLimit||game.over||game.summary){hud(game);game.hudLimit=game.lim;hTick=game.age}
  }
  if(!menu){
   // Interpolate the whole articulated vehicle and its camera together.
   // Physics and signal checks remain on the fixed 60 Hz clock.
   const f=clamp(accum/tick,0,1);
   const pos=game.s-(game._travel||0)*(1-f);
   drawRun(dt,pos);
  }
 }
 requestAnimationFrame(frame);sound.run(game)
}
const crossPost=el('crossPost'),credit=el('credit');
let creditTimer;
crossPost.onclick=()=>{
 if(menu||paused)return;
 clearTimeout(creditTimer);
 credit.hidden=false;
 creditTimer=setTimeout(()=>credit.hidden=true,2000)
};
function projectPost(g){
 const s=g.line.stops[0].s+31;
 if(Math.abs(g.span(s))>145){crossPost.hidden=true;return}
 const [x,y]=g.line.track.at(s,5.0,true),m=c.getTransform();
 const px=(m.a*x+m.c*y+m.e)/dpr,py=(m.b*x+m.d*y+m.f)/dpr;
 const ax=cabInset.x,ay=cabInset.y;
 crossPost.hidden=px<0||py<0||px>W||py>H;
 if(!crossPost.hidden)crossPost.style.transform='translate3d('+Math.round(px-ax-23)+'px,'+Math.round(py-ay-23)+'px,0)'
}
const cabInset={x:0,y:0};
function measureCab(){const b=touchCab.getBoundingClientRect();cabInset.x=b.left;cabInset.y=b.top}
addEventListener('resize',measureCab);


(function applyCityAndRouteLabels(){
 if(typeof CITY_CFG==='object'&&CITY_CFG){
  document.title=CITY_CFG.title||CITY_CFG.menuTitle||document.title;
  const wmStrong=document.querySelector('.wordmark strong');if(wmStrong&&CITY_CFG.city)wmStrong.textContent=CITY_CFG.city;
  const wmCaps=document.querySelector('.wordmark .caps');if(wmCaps&&CITY_CFG.subtitle)wmCaps.textContent=CITY_CFG.subtitle;
  const infoEl=el('info');if(infoEl&&CITY_CFG.tzDescription)infoEl.textContent=CITY_CFG.tzDescription;
  
  
  const rc=el('routeChoice');
  if(rc&&Array.isArray(CITY_CFG.routes)&&CITY_CFG.routes.length){
   const labels=CITY_CFG.routeLabels||{};
   const activeId=String((typeof ROUTE_META==='object'&&ROUTE_META?.id)||CITY_CFG.defaultRoute||CITY_CFG.routes[0]);
   rc.innerHTML=CITY_CFG.routes.map(id=>{const k=String(id);return option(k,labels[k]||('№ '+k))}).join('');
   rc.value=CITY_CFG.routes.map(String).includes(activeId)?activeId:String(CITY_CFG.routes[0]);
   rc.onchange=()=>{
    if(rc.value===activeId)return;
    const url=new URL(location.href);
    url.searchParams.set('route',rc.value);
    url.searchParams.set('menu','free');
    location.assign(url.toString());
   };
  }
 }
 if(typeof ROUTE_META==='object'&&ROUTE_META){
  const rTitle=ROUTE_META.title||('Маршрут № '+(ROUTE_META.label||''));
  const capSign=document.querySelector('#caption .sign');if(capSign&&ROUTE_META.label)capSign.textContent=ROUTE_META.label;
  const dist=el('district');if(dist)dist.textContent=rTitle;
  const badge=document.querySelector('#trip .badge5');if(badge&&ROUTE_META.label)badge.textContent=ROUTE_META.label;
  const rNo=el('routeNo');if(rNo&&ROUTE_META.label)rNo.textContent=ROUTE_META.label;
  const ember=document.querySelector('#mainMenu .ember');if(ember)ember.innerHTML=(CITY_CFG?.city?CITY_CFG.city+' &nbsp; / &nbsp; ':'')+rTitle;
  const h2=document.querySelector('#mainMenu h2');if(h2)h2.textContent=CITY_CFG?.menuTitle||((CITY_CFG?.city?CITY_CFG.city+' · ':'')+'№ '+(ROUTE_META.label||''));
  const pc=el('pathChoice');if(pc&&ROUTE_META.variants?.length){pc.innerHTML=ROUTE_META.variants.map(v=>option(v.lineIndex,v.name)).join('')}
  const dr=el('dir');if(dr&&ROUTE_META.directions?.length){dr.innerHTML=ROUTE_META.directions.map(d=>option(d.key,d.label)).join('')}
  const tLbl=document.querySelector('label[for=time]');if(tLbl&&CITY_CFG?.tzLabel)tLbl.textContent='Отправление · '+CITY_CFG.tzLabel;
 }
})();

stops();
const _sp=new URLSearchParams(location.search);
if(_sp.get('menu')==='free')pane('freeMenu');
if(_sp.get('free')==='1'){obkatkaMode=true;const _st=_sp.get('start');const _cur=String(_sp.get('route')||CITY_CFG?.defaultRoute||'64');if(el('obkatkaStart'))el('obkatkaStart').value=_cur+':'+(_st||'0');setTimeout(()=>start(0),50);}
requestAnimationFrame(frame);

// v10 Material pill toggles & icon range sliders
(function initV10Controls(){
 const syncPill=(pillId,selId)=>{
  const p=document.getElementById(pillId),s=document.getElementById(selId);
  if(!p||!s)return;
  p.querySelectorAll('button').forEach(btn=>{
   btn.onclick=()=>{
    p.querySelectorAll('button').forEach(b=>b.classList.remove('on'));
    btn.classList.add('on');
    const v=btn.dataset.val;
    for(let i=0;i<s.options.length;i++){if(s.options[i].value===v||String(i)===v){s.selectedIndex=i;break}}
    s.dispatchEvent(new Event('change'));
   };
  });
 };
 syncPill('seasonPill','season');
 syncPill('dayPill','day');
 const syncSlider=(sliderId,iconsId,selId,lblId,names)=>{
  const sl=document.getElementById(sliderId),ic=document.getElementById(iconsId),s=document.getElementById(selId),lb=document.getElementById(lblId);
  if(!sl||!s)return;
  const apply=idx=>{
   idx=Math.max(0,Math.min(names.length-1,idx|0));
   sl.value=String(idx);s.selectedIndex=idx;
   if(lb)lb.textContent=names[idx];
   if(ic)ic.querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.idx===idx));
   if(s.onchange)s.onchange();
  };
  sl.oninput=()=>apply(+sl.value);
  if(ic)ic.querySelectorAll('button').forEach(b=>{b.onclick=()=>apply(+b.dataset.idx)});
 };
 syncSlider('timeSlider','timeIcons','timeOfDay','timeOfDayLabel',['Утро · 07:30','День · 13:00','Вечер · 19:30','Ночь · 23:30']);
 syncSlider('weatherSlider','weatherIcons','weather','weatherLabel',['Ясно','Дождь','Снег','Метель']);
 const PREF_KEY='tramSpbMenuPrefs1';
 function saveMenuPrefs(){
  try{
   const o={
    model:typeof model==='number'?model:0,
    season:document.getElementById('season')?.value??'3',
    day:document.getElementById('day')?.selectedIndex??0,
    timeIdx:+(document.getElementById('timeSlider')?.value??1),
    weatherIdx:+(document.getElementById('weatherSlider')?.value??0),
   };
   localStorage.setItem(PREF_KEY,JSON.stringify(o));
  }catch{}
 }
 function loadMenuPrefs(){
  try{
   const raw=localStorage.getItem(PREF_KEY);if(!raw)return;
   const o=JSON.parse(raw);
   if(typeof o.model==='number'&&o.model>=0&&o.model<(typeof FLEET!=='undefined'?FLEET.length:2)){
    model=o.model;
    document.querySelectorAll('#models .choice').forEach(b=>b.classList.toggle('on',+b.dataset.model===model));
   }
   if(o.season!=null){
    const s=document.getElementById('season');
    if(s)for(let i=0;i<s.options.length;i++)if(s.options[i].value===String(o.season)){s.selectedIndex=i;break}
    document.querySelectorAll('#seasonPill button').forEach(b=>b.classList.toggle('on',b.dataset.val===String(o.season)));
   }
   if(typeof o.day==='number'){
    const d=document.getElementById('day');if(d)d.selectedIndex=o.day;
    document.querySelectorAll('#dayPill button').forEach(b=>b.classList.toggle('on',+b.dataset.val===o.day));
   }
   if(typeof o.timeIdx==='number'){
    const sl=document.getElementById('timeSlider');if(sl){sl.value=String(o.timeIdx);if(sl.oninput)sl.oninput()}
   }
   if(typeof o.weatherIdx==='number'){
    const wl=document.getElementById('weatherSlider');if(wl){wl.value=String(o.weatherIdx);if(wl.oninput)wl.oninput()}
   }
  }catch{}
 }
 window._spbSaveMenuPrefs=saveMenuPrefs;
 window._spbLoadMenuPrefs=loadMenuPrefs;
 ['season','day','timeOfDay','weather','timeSlider','weatherSlider'].forEach(id=>{
  const e=document.getElementById(id);if(e)e.addEventListener('change',saveMenuPrefs);
 });
 document.querySelectorAll('#seasonPill button,#dayPill button,#timeIcons button,#weatherIcons button,#models .choice').forEach(b=>{
  b.addEventListener('click',()=>setTimeout(saveMenuPrefs,0));
 });
 loadMenuPrefs();
})();

if(el('questHud'))el('questHud').onclick=()=>{if(!game||!game.freeDrive||typeof spbFreeTransfers!=='function')return;const tr=spbFreeTransfers(game);if(tr.length)spbJumpRoute(game,tr[0].to,tr[0].toS);};
