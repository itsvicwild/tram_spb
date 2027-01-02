const el=id=>document.getElementById(id),cv=el('world');let c=cv.getContext('2d',{alpha:false});
let W,H,dpr,game,menu=true,paused=false,zoom=1,heading=0,roof=0,focus=null,frameTime=0,overlay=false,source=null,opacity=.45,ox=0,oy=0,sc=1,rot=0,unverified=false;
const tau=Math.PI*2,cols=['#e86947','#ffb938','#25323e','#8fcabc','#764c64','#eff1ee','#638fbc','#dfb985','#353b44','#855948','#d99fd3','#68bda4'];
let budgetMode=false;
function resize(){
 W=innerWidth;H=innerHeight;cv.style.width=W+'px';cv.style.height=H+'px';
 const hd=window.detailDpr===2,eco=window.detailDpr===1;
 const density=clamp(devicePixelRatio||1,hd?1.6:1,2);
 dpr=budgetMode&&!hd&&!eco?Math.min(density,Math.max(.75,Math.sqrt(845000/(W*H)))):eco?Math.min(1,Math.sqrt(1000000/(W*H))):Math.max(1,Math.min(density,Math.sqrt((hd?8500000:4800000)/(W*H))));
 cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality='low'
}
addEventListener('resize',resize);resize();
function box(x,y,w,h,fill,r=0){c.fillStyle=fill;if(!r)c.fillRect(x,y,w,h);else{c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}}
function disc(x,y,r,f){c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
function seg(x,y,X,Y,w,f){c.lineWidth=w;c.strokeStyle=f;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function line(path,w,f,dash){c.strokeStyle=f;c.lineWidth=w;if(dash)c.setLineDash(dash);c.stroke(path);if(dash)c.setLineDash([])}
function place(p,a=0){c.save();c.translate(p[0],p[1]);c.rotate((p[2]||0)+a)}
function glow(x,y,r,color){c.save();c.globalAlpha*=0.42;disc(x,y,r,color);c.globalAlpha*=0.85;disc(x,y,r*.55,color);c.restore()}
function label(p,t,size=1.2,bg='#192635',col='white'){
 c.save();c.translate(...p.slice(0,2));c.rotate(-heading);c.scale(.05,.05);c.font='bold '+size*20+'px "Open Sans", Arial';let w=c.measureText(t).width;box(-w/2-9,-size*14,w+18,size*28,bg,7);c.textAlign='center';c.textBaseline='middle';c.fillStyle=col;c.fillText(t,0,1);c.restore()
}
const cells=new Map(),cell=80;
function indexed(o){
 for(let x=Math.floor(o.x1/cell);x<=Math.floor(o.x2/cell);x++)
 for(let y=Math.floor(o.y1/cell);y<=Math.floor(o.y2/cell);y++){let key=x+5000*y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(o)}
}
function nearby(x,y,r){
 let ans=new Set,groups={};
 for(let a=Math.floor((x-r)/cell);a<=Math.floor((x+r)/cell);a++)for(let b=Math.floor((y-r)/cell);b<=Math.floor((y+r)/cell);b++){
  for(let o of cells.get(a+b*5000)||[]){
   if(ans.has(o)||o.x2<x-r||o.x1>x+r||o.y2<y-r||o.y1>y+r)continue;
   ans.add(o);(groups[o.t]??=[]).push(o)
  }
 }
 return groups
}
function pathOf(points){let p=new Path2D;p.moveTo(...points[0]);for(let a of points.slice(1))p.lineTo(...a);return p}
function offset(path,y){
 const points=path.d.map((s,i)=>path.at(s,y,true).slice(0,2));return pathOf(points)
}
for(let [t,id,w,coords] of CITY){
 let pts=[],xs=[],ys=[];
 for(let i=0;i<coords.length;i+=2){xs.push(coords[i]);ys.push(coords[i+1]);pts.push([coords[i],coords[i+1]])}
 let o={id,t,w,x1:Math.min(...xs),x2:Math.max(...xs),y1:Math.min(...ys),y2:Math.max(...ys),pts};
 if(pts.length>1){o.path=pathOf(pts);if('reaf'.includes(t))o.track=new Path(pts);if(t==="e"||t==="r")o.track.rail=true}
 indexed(o)
}
for(const [x,y,rings] of JUNCTIONS.surfaces){
 const path=new Path2D;
 for(const r of rings){
  path.moveTo(r[0],r[1]);
  for(let i=2;i<r.length;i+=2)path.lineTo(r[i],r[i+1]);
  path.closePath()
 }
 indexed({t:'surf',path,x1:x-1,y1:y-1,x2:x+101,y2:y+101})
}
for(const pts of JUNCTIONS.marks){
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 indexed({t:'edge71',path:pathOf(pts),x1:Math.min(...xs),x2:Math.max(...xs),y1:Math.min(...ys),y2:Math.max(...ys)})
}
// Road cross-sections use the same local track coordinates as the doors and boarding area.
// Entries are [normal inner edge, normal outer edge, lane count, transition in, transition out].
const kerbSections={
 7577:[1.7,11.4,2,18,8],7578:[2.9,6.45,1,18,10],14190:[1.78,6.6,1],7580:[2.1,5.8,1,20,10],7581:[1.8,5.35,1,8,20],
 22455:[1.75,10.43,2,9,20],22635:[1.7,11.53,2,14,13],22637:[1.8,13.66,3,14,10],22636:[1.75,11.42,2,10,14],
 22634:[1.75,13.03,3],22454:[1.72,11.6,2,22,12],7583:[2.8,8,1],7584:[2.9,9.85,2,18,10],7585:[3.1,6.83,1,18,10],
 7586:[2.25,10.06,2,18,10],16121:[1.7,0,0,9,10],
 7573:[1.68,4.64,1,21,13],7574:[1.67,4.44,1,14,22],9356:[1.66,4.55,1,11,8],9358:[1.68,4.59,1,17,17],
 7589:[1.67,4.44,1,12,17],7590:[1.65,4.55,1,14,14],
 7571:[2.34,5.77,1,14,10],21216:[1.78,8.66,2],7518:[2.31,9.2,2],7519:[1.75,7.63,2],
 6760:[2.7,13.1,3],6157:[2.8,13.34,3],3702:[1.72,10.9,2,18,12],6158:[2.99,13.61,3,19,10],6159:[2.95,13.5,3,20,10],
 3703:[2.38,9.38,2],10492:[1.68,4.93,1],7118:[2.6,16.9,4,20,8],5365:[1.82,5.32,1,17,13],3704:[1.91,5.45,1],
 1002231:[3,16.9,4],6242:[1.67,10.6,2,20,11],3445:[1.7,11.7,2],6365:[1.7,12.04,2],6366:[1.68,11.75,2],
 6165:[2.9,13.3,3,18,9],6166:[1.72,12,2,17,10],21698:[3.14,7,1,16,6],7506:[1.76,8.15,2],7507:[1.72,7.18,1],
 21217:[2.15,5.68,1],7593:[2.22,9.15,2],7594:[1.85,8.85,2],4893:[1.73,13.19,3],4892:[1.69,12.09,3],
 21196:[1.67,5.13,1],7510:[3.92,7.55,1],7516:[2.86,6.33,1]
};
const kerbSeen=new Set();
function kerbContains(x,y){
 const batch=cells.get(Math.floor(x/cell)+5000*Math.floor(y/cell));
 return batch?.some(o=>o.t==='kerb72'&&c.isPointInPath(o.clearance,x,y))
}
for(const route of LINES)for(const z of route.stops){
 if(!z.curb72||kerbSeen.has(z.id))continue;
 kerbSeen.add(z.id);
 const section=[1.78,5.46,1,25,25], [a,b,n,inLen=20,outLen=20]=section||[1.6,0,0,4,4];
 const ends=({7573:[4.8,4.72],7590:[4.81,4.69],14190:[6.93,5.3],22637:[12.12,13.89],22636:[11,11.38],7577:[12.09,11.03],22635:[11.61,13.53],7581:[5.84,5.21],7580:[5.6,6.7],7578:[6.85,6.55],7585:[6.84,6.61],5365:[5.44,6.62],3704:[5.32,8.35],7516:[6.35,6.42],21196:[5.12,5.24]})[z.id]||[b,b];
 const records=[],shade=[],edge=[],seams=[];
 const near=Math.max(...z.land)+z.width+(z.id===7590?.16:.26);
 const laneWidth=({7590:2.86,9356:2.82,7589:3,7574:3.14,7573:3.22,9358:3.16,7118:3.27,3703:3.08,22637:3.24,7518:3.33})[z.id]||3.27;
 const far=Math.max(near+laneWidth*n,b);
 for(let x=z.lo-inLen;x<=z.hi+outLen;x++){
  const t=clamp(Math.min(1+(x-z.lo)/inLen,1+(z.hi-x)/outLen),0,1);
  const u=t*t*(3-2*t),y=mix(z.id===7577&&x>0?4.1:a,near,u),Y=mix(ends[+(x>0)],far,u);
  const q=d=>route.track.at(z.s+x,d,true).slice(0,2);
  records.push({q,y,Y,u,x});
  const back=q(y);
  shade.push(q(1.48));edge.push(back);
  if(u>.02&&x%2===0)seams.push([q(1.57),back])
 }
 const ribbon=(l,r)=>{let p=pathOf(l.concat(r.slice().reverse()));p.closePath();return p};
 const verts=records.map(({q,Y})=>q(Y)),outer=[],stripes=[];
 const reserve=ribbon(shade,edge),road=n?ribbon(edge,verts):null;
 if(n){
  for(let i=1;i<n;i++)stripes.push(pathOf(records.map(({q,y,Y})=>q(mix(y,Y,i/n)))));
  if((far>b+.12||z.id===22637)&&![4893,4892,7118,3704,7586,7518,3703,7584,1002231,6157,6158,6159,6760,7577].includes(z.id)){
   let part=[];
   for(let k=0;k<records.length;k++){
    const {x}=records[k];
    const gap=({7573:[[29,36]],7574:[[-30,-23]],7589:[[8,14]],9358:[[-29,-21]],9356:[[-4,3],[16,26]],7519:[[-28,-20]],21216:[[-37,-31]],7506:[[34,37]],7507:[[31,37]],7594:[[-37,-31]],7510:[[5,12]],7516:[[22,28]],7518:[[19,26]],21196:[[20,25]]})[z.id]?.some(([l,r])=>x>=l&&x<=r);
    if(!gap)part.push(verts[k]);
    if(gap||k===records.length-1){if(part.length>1)outer.push(pathOf(part));part=[]}
   }
  }
 }
 const clearance=ribbon(shade,records.map(({q,Y,y})=>q((road?Y:y)+1.4)));
 const [X,Y]=route.track.at(z.s);
 indexed({t:'kerb72',clearance,reserve,road,outer,stripes,edge:pathOf(edge),seams,x1:X-56,x2:X+56,y1:Y-56,y2:Y+56})
}
function texture(){
 let tile=document.createElement('canvas');tile.width=tile.height=384;let t=tile.getContext('2d'),r=rng(507),data=t.createImageData(384,384);
 for(let i=0;i<data.data.length;i+=4){let a=r()<.5?255:0;data.data.set([a,a,a,Math.floor(r()*22)],i)}t.putImageData(data,0,0);
 for(let j=0;j<175;j++){
  t.fillStyle=r()<.5?'#ffffff08':'#060b1209';t.fillRect(r()*384,r()*384,5+r()*34,4+r()*26)
 }
 let fill=c.createPattern(tile,'repeat');fill.setTransform(new DOMMatrix().scale(.074));return fill
}
const grain=texture();
function treeTexture(winter,seed){
 let q=document.createElement('canvas');q.width=q.height=208;let t=q.getContext('2d'),r=rng(seed);
 for(let j=0;j<680;j++){
  let a=r()*tau,d=Math.sqrt(r())*(74+7*Math.cos(a*7+seed)+6*Math.sin(a*4-seed)),x=100+d*Math.cos(a),y=100+d*Math.sin(a),l=28+13*r()-x*.06-y*.08;
  t.fillStyle=winter?'hsl(191,14%,'+(2.3*l+15)+'%)':'hsl('+(92+seed*3+r()*14)+',39%,'+(l*1.33+1)+'%)';
  t.beginPath();t.arc(x,y,3.2+10*r(),0,tau);t.fill();
  for(let i=0;i<12;i++){t.fillStyle='rgba(233,255,164,'+(r()*.32)+')';t.fillRect(x+r()*20-14,y+r()*20-16,3,3)}
 }
 return q
}
const trees=Array.from({length:10},(_,i)=>treeTexture(i>4,i%5));
function tree(x,y,r,seed,winter,center){
 let alpha=1;c.save();c.globalAlpha=alpha;
 const shadow=c.createRadialGradient(x+r*.57*sunX,y+r*.62*sunY,r*.18,x+r*.57*sunX,y+r*.62*sunY,r*1.14);
 shadow.addColorStop(0,'#12223183');shadow.addColorStop(.64,'#15212c59');shadow.addColorStop(1,'#14222b00');
 disc(x+r*.57*sunX,y+r*.62*sunY,r*1.14,shadow);c.drawImage(trees[(seed%5)+(winter?5:0)],x-r,y-r,2*r,2*r);c.restore()
}
function building(o,winter,night){
 const {id,path,x1,x2,y1,y2}=o;let r=rng(id),h=clamp(o.w||3+Math.floor(r()*9),1,16),z=h*.79;

 line(path,.47,'#41494b');c.fillStyle=winter?'#dce4e8':['#838889','#957566','#767f82','#a5aba7','#a18772','#879396','#6b7b7f','#839a91'][id%8];c.fill(path);
 c.save();c.clip(path);line(path,1.4,'#21282c52');line(path,.55,'#ccd1c9');
 for(let y=y1+1;y<y2;y+=1.2)seg(x1,y,x2,y,.044,'#22273155');
 for(let x=x1+1;x<x2;x+=4)seg(x,y1,x,y2,.09,'#f3ebe02e');
if(quality&&x2-x1>12){
  for(let y=y1+5;y<y2-3;y+=14){
   let x=x1+4+r()*(x2-x1-8);
   box(x+.88,y+.96,6.1,3.6,'#1724366a');box(x,y,6,3.45,'#495761');
   box(x+.18,y+.17,5.64,3.1,winter?'#ecf0f3':'#9aa3a3');
   for(let j=0;j<2;j++){box(x+.5+j*2.7,y+.51,2.2,2.24,'#364452');disc(x+1.6+j*2.7,y+1.62,1,'#67757e');disc(x+1.6+j*2.7,y+1.62,.76,'#30404c');
    for(let i=0;i<6;i++)seg(x+1.6+j*2.7,y+1.62,x+1.6+j*2.7+.8*Math.cos(i*1.047),y+1.62+.8*Math.sin(i*1.047),.1,'#99a5ad')}
   seg(x+2,y+3.46,x+2,y+9,.34,'#5d6668');seg(x+1.9,y+3.46,x+1.9,y+9,.1,'#d7dcd9')
  }
 }
 if((id%3)===0&&x2-x1>12){
  for(let x=x1+4;x<x2;x+=16){let y=(y1+y2)*.5;
   box(x+.65,y+.76,3.8,11,'#10232670');box(x,y,3.8,11,'#45545a');box(x+.28,y+.22,3.25,10.6,'#89a7b3');
   for(let j=1.2;j<10;j+=1.3)box(x+.18,y+j,3.4,.15,'#556773')
  }
 }
 for(let k=0;k<Math.min(24,(x2-x1)*(y2-y1)/100);k++){
  let x=mix(x1,x2,r()),y=mix(y1,y2,r()),w=1+r()*2.2;
  box(x+.4,y+.6,w,1.6,'#16263477');box(x,y,w,1.6,'#bac3c3');box(x+.13,y+.13,w-.26,1.34,'#5d6e74');
  disc(x+w/2,y+.8,.51,'#354148');disc(x+w/2,y+.8,.17,'#acb8b8')
 }
 const bk=o.bkind||'std';
 if(bk==='station'||bk==='mall'){
  const aw=Math.min(18,(x2-x1)*.52),ah=Math.min(10,(y2-y1)*.46),ax=(x1+x2-aw)*.5,ay=(y1+y2-ah)*.5;
  box(ax-.6,ay-.6,aw+1.2,ah+1.2,'#364958');
  box(ax,ay,aw,ah,winter?'#cfe3ee':'#6fa7c4');
  for(let gx=ax+2.2;gx<ax+aw-1;gx+=2.4)seg(gx,ay,gx,ay+ah,.16,'#d8eef880');
 }else if(bk==='landmark'){
  line(path,.85,'#d9c598cc');
  disc((x1+x2)*.5,(y1+y2)*.5,Math.min(6,Math.min(x2-x1,y2-y1)*.24),winter?'#dfe6e8':'#d2b46a');
 }
 if(night>.15){
  const glowA=clamp((night-.15)*1.2,0,1);
  c.globalAlpha=glowA;
  line(path,.55,'#ffb962cc',[1.4,2.8]);
  line(path,.24,'#fff4beee',[1.4,2.8]);
  if(bk==='station'||bk==='mall'||bk==='landmark'){
   const wx=(x1+x2)*.5,wy=(y1+y2)*.5;
   glow(wx,wy,Math.min(16,Math.max(x2-x1,y2-y1)*.42),'#ffcf7744');
  }
  c.globalAlpha=1;
 }
 c.restore()
}
const carModels=new Map;
function roadCar(p,id,night,brake=false,type=0,car=null){
 const truck=type===2||id%21===0,bus=type===1||id%39===0,w=bus?10.7:truck?7.3:4.45,h=bus||truck?2.45:1.88;
 const turn=car?.bend?Math.sign(car.bend.dy)*(car.s>car.bend.to-car.bend.fall?-1:1):car?.turn?Math.sign(delta(car.turn.path.a.at(-1)-p[2])):0;
 if(night>.02&&!(car?.level<0))headlight(zpoint(p,-w/2,0),w,h,false,brake,turn);
 const key=(bus?20:truck?10:0)+id%10+100*(+brake);
 let sprite=carModels.get(key);
 if(!sprite){
  sprite=document.createElement('canvas');sprite.width=300;sprite.height=108;
  const old=c;c=sprite.getContext('2d');c.setTransform(24,0,0,24,150,54);
  paintCar([0,0,0],id,0,brake,type);carModels.set(key,sprite);c=old
 }
 hull(p,w,h,bus||truck?2.45:1.28);c.save();if(quality)plane(bus||truck?2.45:1.28);c.translate(p[0],p[1]);c.rotate(p[2]);
 if(night<=.02&&game.o.weather===1){
  const wet=game.o.weather===1;
  for(let d of [-1,1]){
   glow(w/2+.63,d*h*.34,wet?3.8:3,'#ffec9870');
   if(wet){seg(-w/2,d*h*.33,-w/2-2.6,d*h*.42,.36,brake?'#ff525275':'#ff62332b');seg(w/2,d*h*.32,w/2+4,d*h*.43,.5,'#fff2b53b')}
  }
 }
 c.drawImage(sprite,-6.25,-2.25,12.5,4.5);
 if(turn&&Math.sin(game.age*7)>0)for(const d of [-1,1]){disc(d*(w*.5-.15),turn*h*.39,.13,'#ffad23');glow(d*(w*.5-.15),turn*h*.39,.58,'#ffa900aa')}
 c.restore()
}
function paintCar(p,id,night,brake=false,type=0){
 let truck=type===2||id%21===0,bus=type===1||id%39===0,w=bus?10.7:truck?7.3:4.45,h=bus||truck?2.45:1.88;
 let color=bus?'#209bd4':['#535860','#efefeb','#e9a517','#f4f4ef','#9b4240','#222d39','#7a8998','#373f4c','#f0b22f','#57778b'][id%10];
 place(p);c.translate(-w/2,-h/2);box(.33,.36,w+.15,h+.12,'#11203566',.45);box(0,0,w,h,'#19252e',.31);box(.08,.07,w-.16,h-.14,color,.27);
 box(.55,.14,w-1.42,h-.28,'#243745',.23);box(.95,.26,w-2.46,h-.52,color,.15);
 if(truck||bus){box(.13,.04,w-2.1,h-.08,bus?'#c3d6dd':'#bfc4c6',.06);for(let x=.35;x<w-2;x+=.4)box(x,.09,.04,h-.19,'#51627166')}
 else{box(1.02,.29,1.74,.11,'#ffffff8c');if(id%10===2||id%10===8)box(1.7,.64,.44,.6,'#221e1e')}
 const sheen=c.createLinearGradient(0,0,0,h);
 for(const [k,col] of [[0,'#00081288'],[.12,'#fcffff62'],[.22,'#ffffff0d'],[.68,'#11112212'],[.88,'#0016325a'],[1,'#0e20305c']])sheen.addColorStop(k,col);
 box(.04,.04,w-.08,h-.08,sheen,.26);
 if(!bus&&!truck){
  for(const d of [1,-1]){
   const y=h/2+d*.72;
   seg(w-.84,y,w-.22,y-d*.18,.055,'#ffffff8c');
   box(w-1.42,h/2+d*.94-.09,.26,.18,color,.08);
   seg(1.09,y,2.83,y,.064,'#081921d5');
  }
  box(2.94,.26,.63,h-.52,'#172a39',.14);
  seg(3.43,.39,3.04,1.27,.13,'#b3e4ff64');seg(.86,.43,.62,1.07,.08,'#b3e4ff45');
  box(.08,.64,.06,.6,'#dcdccd');
 }else if(bus){
  for(let i=1.1;i<8;i+=3.1){box(i,.42,1.89,1.61,'#647586',.17);box(i+.08,.5,1.75,1.44,'#ecf1f3',.1);disc(i+.86,1.22,.55,'#54697a');disc(i+.86,1.22,.34,'#304052')}
 }
 for(let a of [.28,h-.28]){box(.01,a-.14,.13,.28,brake?'#ff3e1a':'#d82e26');box(w-.16,a-.18,.16,.36,'#ffffe0');if(night>.1)glow(w+.28,a,3,'#ffeda977')}
 c.restore()
}
function paintBase(groups,center,R,night,winter,wet,G){
 const g=t=>groups[t]||[],asphalt=wet?'#425260':winter?'#647689':'#596878';
 box(center[0]-R,center[1]-R,R*2,R*2,winter?'#ccd9dc':'#aba89b');
 for(let t of 'gwk')for(let o of g(t)){
  c.fillStyle=t==='g'?winter?'#ced6cc':'#72865e':t==='k'?'#777c7d':'#4c8599';c.fill(o.path);
  if(t==='w'){line(o.path,.82,'#a4a9a4');line(o.path,.38,'#303f4b')}
  if(t==='k')line(o.path,.16,'#c6c7bd',[2,1])
 }
 if(typeof WORLD!=='undefined'&&WORLD&&Array.isArray(WORLD.waterPolys)&&WORLD.waterPolys.length){
  if(!paintBase._wPaths){
   paintBase._wPaths=WORLD.waterPolys.map(([ext,holes])=>{
    const p=new Path2D();
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    const addRing=r=>{p.moveTo(r[0],r[1]);for(let i=2;i<r.length;i+=2){const x=r[i],y=r[i+1];p.lineTo(x,y);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}p.closePath()};
    addRing(ext);for(const h of holes)addRing(h);
    return {p,x0,x1,y0,y1};
   });
  }
  const wBase=winter?'#7fa2b4':night>.55?'#173246':night>.25?'#244b63':'#2a6a87';
  const wDeep=winter?'#6b8ea1':night>.55?'#0f2436':night>.25?'#1b3b50':'#1e5570';
  const shoreCol=winter?'#d2dde3':'#d5ccb4';
  const waveCol=winter?'#eaf4fb48':night>.55?'#c8e2ff32':night>.25?'#ffcf8e3a':'#bceeff3d';
  const waveCol2=winter?'#d4e6f230':night>.55?'#9ec4f022':night>.25?'#ffad6628':'#88d9f52b';
  for(const wp of paintBase._wPaths){
   if(wp.x1<center[0]-R-30||wp.x0>center[0]+R+30||wp.y1<center[1]-R-30||wp.y0>center[1]+R+30)continue;
   // Granite embankment ONLY on outer unified contour (0 confluence wedges!)
   line(wp.p,5.2,'#7b7365');
   line(wp.p,2.4,shoreCol);
   line(wp.p,0.9,'#1f3644');
   c.fillStyle=wBase;c.fill(wp.p,'evenodd');
   c.save();c.clip(wp.p,'evenodd');
   // Soft deeper core tint & animated curved sinusoidal waves (no hard straight sticks!)
   line(wp.p,winter?10:14,winter?'#dce8ee44':'#9ed4e826');
   const ph=G.age*(winter?.45:1.55);
   const bx0=Math.max(wp.x0,center[0]-R-20),bx1=Math.min(wp.x1,center[0]+R+20);
   const by0=Math.max(wp.y0,center[1]-R-20),by1=Math.min(wp.y1,center[1]+R+20);
   const sx=Math.floor(bx0/28)*28,sy=Math.floor(by0/22)*22;
   c.lineCap='round';c.lineJoin='round';
   for(let pass=0;pass<2;pass++){
    c.strokeStyle=pass?waveCol2:waveCol;
    c.lineWidth=pass?1.6:1.05;
    c.beginPath();
    const stepX=pass?44:34,stepY=pass?28:20,spd=pass?0.65:1.1;
    for(let y=sy;y<=by1+22;y+=stepY){
     const rowOff=Math.sin(ph*spd+y*0.09+pass*2.1)*9;
     for(let x=sx;x<=bx1+28;x+=stepX){
      const wx=x+rowOff+((y*13+pass*7)%17)-8;
      const wy=y+Math.sin(ph*0.7+wx*0.06+pass)*2.2;
      const wl=pass?15:11;
      c.moveTo(wx,wy);
      c.quadraticCurveTo(wx+wl*0.5,wy-1.8+Math.sin(ph+wx*0.08)*1.1,wx+wl,wy);
     }
    }
    c.stroke();
   }
   c.restore();
  }
 }
 for(let o of g('f'))line(o.path,o.w,winter?'#bec9cf':'#bbb8ad');
 c.lineJoin='round';c.lineCap='round';
 for(const o of g('driveway'))line(o.path,o.w,winter?'#aabac7':'#9f9e96');
 for(const o of g('lawn')){
  line(o.path,.58,winter?'#b8c5c6':'#838e72');
  line(o.path,.39,winter?'#eef2ee':'#ded9ca');
  c.fillStyle=winter?'#bfd0ce':'#86a967';c.fill(o.path)
 }
 for(const o of g('plaza')){
  const [a,b]=o.pts;
  place(a,Math.atan2(b[1]-a[1],b[0]-a[0]));
  box(-9.2,-10.7,18.4,21.4,winter?'#cfdae2':'#c6bdb1',1.8);
  box(-8.8,-10.3,17.6,20.6,winter?'#e4e9e9':'#dad2c5',1.45);
  for(let s of [-1,1])for(let u of [-6.4,6.4]){
   box(u-1.6,s*8.6-.42,3.2,.95,'#3c475899',.14);
   box(u-1.68,s*8.6-.47,3.18,.71,'#977962',.12);
   seg(u-1.52,s*8.6-.17,u+1.4,s*8.6-.17,.13,'#c7ab8e')
  }
  disc(0,0,4.7,'#a8a195');disc(0,0,4.43,'#c3c0b9');
  box(-2.2,-2.36,5.4,6.4,'#1c303c61',.22);
  for(let d of [2.4,1.98,1.56]){box(-d,-d,d*2,d*2,'#565d63',.13);box(-d+.12,-d+.12,d*2-.25,d*2-.25,'#868984',.1)}
  box(-1.04,-.47,2.1,1.2,'#384442',.25);disc(0,-.17,.58,'#263734');disc(-.12,-.32,.42,'#586b5c');c.restore()
 }
 // The pavement and its perimeter come from the union of all road
 // footprints. Only fills are tiled. Curbs never follow a tile edge.
 for(const o of g('rim'))line(o.path,3.7,winter?'#dce6ea':'#cbc8bf');
 for(const o of g('rim'))line(o.path,1.08,'#35465585');
 for(const o of g('rim'))line(o.path,.82,winter?'#f1f5f6':'#edeae1');
 c.fillStyle=asphalt;
 for(const o of g('surf'))c.fill(o.path,'evenodd');
 for(const o of g('rim'))line(o.path,.19,'#28394a9e');
 c.lineCap='butt';
 for(const o of g('stripe'))line(o.path,.156,'#fafbffd6',[3.35,4.85]);
 for(const o of g('guide'))line(o.path,.124,'#fffdf3b8');
 for(const o of g('divider'))line(o.path,.142,'#fffdf3e6');
 // A single stroke for the inlaid track bed, including all switch legs.
 const bed=new Path2D;
 for(const o of g('e'))bed.addPath(o.path);
 c.lineCap='round';line(bed,3.23,wet?'#52616e':winter?'#738596':'#697887');
 c.lineCap='butt';
 paintCrossings(groups,asphalt,false);
 for(const o of g('r')){
  c.save();c.lineCap='butt';
  line(o.path,3.52,'#434d54');line(o.path,3.38,winter?'#cdd7de':'#919694');
  line(o.path,3.19,'#586060');line(o.path,3.16,winter?'#ebf2f5':'#d4d1c5',[5.91,.09]);
  line(o.path,3.04,winter?'#dce4e8':'#b0b1aa',[5.85,.15]);
  if(quality){
   o.head??=[offset(o.track,-.762),offset(o.track,.762)];
   for(let p of o.head)line(p,.32,'#383d40')
  }
  c.restore()
 }
 for(const o of g('edge71'))line(o.path,.14,winter?'#fff9e0b5':'#faf8e9e8');
 junctionMarkings(center,R);
 paintCrossings(groups,asphalt,true);
 for(let kind of ['r','e'])for(let o of g(kind)){
  o.head??=[offset(o.track,-.762),offset(o.track,.762)];
  for(let track of o.head){
   line(track,.278,kind==='r'?'#362f29':'#202429');
   line(track,.162,'#777777');line(track,.12,'#e6eef4')
  }
 }
 bridgeBase(center,R,asphalt);
 for(let o of g('b')){
  const z=clamp(o.w||3+o.id%6,2,14);
  c.save();c.translate(z*sunX,z*sunY);
  c.fillStyle='#0a1b315e';c.fill(o.path);line(o.path,1.4,'#19212b1a');c.restore();
  if(!quality)building(o,winter,night);
  else{c.fillStyle='#515960';c.fill(o.path)}
 }

 box(center[0]-R,center[1]-R,2*R,2*R,grain);
 if(G.o.season===1&&!winter)c.filter='sepia(.78) saturate(1.7)';
 for(let o of g('t')){
  if(o.onKerb==null){c.save();c.resetTransform();c.lineWidth=2.2;
   o.onKerb=kerbContains(o.x1,o.y1);c.restore()}
  if(!o.onKerb)tree(o.x1,o.y1,2.4+o.id%19*.087,o.id,winter,center)
 }
 for(let o of g('g')){
  if(!o.treeList){let r=rng(o.id);o.treeList=[];c.save();c.resetTransform();for(let j=0;j<Math.min(220,(o.x2-o.x1)*(o.y2-o.y1)/34);j++){
   let x=mix(o.x1,o.x2,r()),y=mix(o.y1,o.y2,r());if(c.isPointInPath(o.path,x,y)){const radius=1.6+2.7*r();if(!kerbContains(x,y))o.treeList.push([x,y,radius,o.id+j])}
  }c.restore()}
  for(let p of o.treeList)if(distance(p,center)<R)tree(...p,winter,center)
 }
}
let sunX=.72,sunY=1;
const floors=new Map;
function trimSurfaces(cache,image,budget){
 if(!image._counted){
  cache.pixels=(cache.pixels||0)+image.width*image.height;
  image._counted=true
 }
 while(cache.size>1&&cache.pixels>budget){
  const key=cache.keys().next().value,obj=cache.get(key),canvas=obj.t||obj;
  cache.delete(key);cache.pixels-=canvas.width*canvas.height;
  canvas.width=canvas.height=0
 }
}
function terrain(center,R,night,winter,wet,G,target=cv){
 const side=72,mat=c.getTransform(),z=Math.hypot(mat.a,mat.b),budget=quality===2?26000000:15500000;
 // Reserve enough room for every visible tile, including the rotated
 // border. Otherwise a wide camera can evict its own working set.
 const count=(target.width/(side*z)+2.9)*(target.height/(side*z)+2.9);
 const maxRes=Math.min([5,10,15][quality],(Math.sqrt(budget/count)-4)/side);
 const res=[15,10,8,6,5,4,3,2,1].find(n=>n<=maxRes)||1;
 const x0=Math.floor((center[0]-R)/side),x1=Math.floor((center[0]+R)/side),y0=Math.floor((center[1]-R)/side),y1=Math.floor((center[1]+R)/side);
 const hour=Math.floor(mod((G.skyT??G.t)/3600,24)/2),dark=night>.23;
 sunX=Math.cos((hour-2)*.49);sunY=.45+Math.abs(sunX)*.53;
 const base=[res,quality,hour,+dark,+wet,+winter,G.o.season].join('-');
 const extra=side*.71*z+2;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const i=x*side,j=y*side,a=i+side/2,b=j+side/2,xp=a*mat.a+b*mat.c+mat.e,yp=a*mat.b+b*mat.d+mat.f;
  if(xp< -extra||xp>target.width+extra||yp< -extra||yp>target.height+extra)continue;
  const key=base+'/'+x+'/'+y;
  let tile=floors.get(key);
  if(!tile){
   tile=document.createElement('canvas');tile.width=tile.height=side*res+4;
   let old=c;c=tile.getContext('2d',{alpha:false});
   c.setTransform(res,0,0,res,2-i*res,2-j*res);
   try{paintBase(nearby(a,b,64),[a,b],64,dark?.62:0,winter,wet,G)}finally{c=old}
  }else floors.delete(key);
  floors.set(key,tile);trimSurfaces(floors,tile,budget);
  c.drawImage(tile,i-2/res,j-2/res,side+4/res,side+4/res)
 }
}
const promenades=new Set(JUNCTIONS.promenades);
function drawStreets(groups,center,R,night,winter,wet,G){
 const g=t=>groups[t]||[];
 camera3D(G.cameraScale);
 drawGround(groups,center,R,night,winter,wet,G);

 towers(groups.b,winter,night);
 junctionLayer(G,groups);
 for(let o of g('l')){if(!visible(o.x1,o.y1,8))continue;disc(o.x1,o.y1,.22,'#2c3944')}
 for(let o of g('f')){
  if(o.track.len<14||!promenades.has(o.id))continue;
  for(let j=0;j<Math.min(10,o.track.len/26);j++){
   // Back and forth on the same footway, with a pause and turn at each end.
   let l=o.track.len,speed=(.93+((o.id+7*j)%31)*.009)*(winter?.89:1);
   let t=mod(G.age*speed+o.id%71+j*21,2*(l+2)),back=t>l+2;
   let d=back?2*l+2-t:t,p=o.track.at(clamp(d,0,l),0,true);
   if(back)p[2]+=Math.PI;
   if(visible(p[0],p[1],1))person(p,o.id+j,d<0||d>l?0:G.age*speed*.79)
  }
 }
}

let visible=(x,y,r)=>true;
function setCulling(target=cv){
 const {a,b,c:k,d,e,f}=c.getTransform(),z=Math.hypot(a,b);
 visible=(x,y,r=1)=>{const u=a*x+k*y+e,v=b*x+d*y+f,p=r*z;return u>=-p&&v>=-p&&u<target.width+p&&v<target.height+p}
}
Game.prototype.blockedFoot=function(p){
 const pos=this.position(this.s);
 if(distance(pos,p)>4){
  const car=parts(this,this.m,this.s,true);
  for(let h of car)if(overlaps(p,.17,.17,zpoint(h,h[3]/2,0),h[3]/2,1.23,.03))return true;
  if(!this.inYard()){
   const terrain=nearby(p[0],p[1],.25);
   c.save();c.resetTransform();let blocked=false;
   for(let el of [...(terrain.b||[]),...(terrain.w||[])])if(c.isPointInPath(el.path,p[0],p[1])){blocked=true;break}
   c.restore();if(blocked)return true
  }
 }
 if(this.traffic)for(let row of this.traffic.rows.values())for(let v of row.cars)if(!underneath(row.lane.index,v.s)&&overlaps(p,.23,.23,v.p,v.hl,v.hw,.06))return true;
 return false
};
// Coordinates of the yellow boxes, approaches and lane markings are shared by both itineraries.
function junctionMarkings(center,R){
 c.save();c.lineCap='butt';c.lineJoin='round';
 for(const item of JUNCTIONS.layout){
  const [id,points,w,style]=item;
  if(distance(points[0],center)>R+90)continue;
  const white='#fffef6e8',yellow='#ffda47f5';
  if(style==='arrow'){
   const [p,h,turn]=points;place(p,h);
   seg(-2.1,0,turn?.1:1.75,0,.24,white);
   if(turn){c.translate(0,0);c.rotate(turn*Math.PI/2);seg(-.1,0,1.8,0,.24,white)}
   c.fillStyle=white;c.fill(pathOf([[2,0],[.44,-.58],[.72,0],[.44,.58]]));c.restore();continue
  }
  const p=item.path??=pathOf(points);

  p.closePath();
  const nose=style==='nose';
  line(p,nose?.15:.21,nose?white:yellow);
  if(style==='outline')continue;
  c.save();c.clip(p);
  const a=points[0],b=points[1];place([a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0])]);
  for(let i=-30;i<62;i+=nose?2.45:3.35){
   seg(i-30,-30,i+30,30,.14,nose?white:yellow);
   if(!nose)seg(i+30,-30,i-30,30,.14,yellow)
  }
  c.restore();c.restore()
 }
 c.restore()
}

function person(p,id,walking=0,r=.28){
 const street=r>=.24;
 if(street)r=Math.max(.36,r*1.35);
 place(p);
 if(street){disc(0,0,r*1.38,'#172436da');disc(0,0,r*1.23,'#fffada')}
 let a=walking?Math.sin(walking*8+id)*.14:0;
 disc(.13,.13,r*1.25,'#10151f7a');box(a-.09,-r,.2,.16,'#222933',.05);box(-a-.09,r-.16,.2,.16,'#222933',.05);
 box(-r*.76,-r*1.21,r*1.55,2.42*r,street?['#ff522c','#ffba00','#00cee6','#18cd8d','#fa488e','#3989fe'][id%6]:cols[id%12],.16);disc(0,0,r*.66,'#cc9876');disc(-.045,-.012,r*.61,['#292323','#583c2e','#b68b53','#2c2321','#33323b'][id%5]);c.restore()
}
function tram(G,s,m,alpha,night,isMe=true,ai=null){
 let a=parts(G,m,s,isMe,ai),doors=isMe?G.door:ai.door||0,cab=isMe?G.inside:true,reverse=isMe&&G.dir<0;
 const slip=G.crash&&G.crash.why.includes('Сход')&&isMe?clamp((G.age-G.crash.at)/1.8,0,1):0;
 for(let [i,h] of a.entries()){
  let l=h[3],head=i===0,tail=i===a.length-1,offset=m.sections[i];
  if(slip){h[2]+=slip*(.32-i*.11);h[0]+=slip*(3-i);h[1]+=slip*(1.9-i)}
  place(h);
  box(-l+.57,.62,l,2.6,'#071a2c55',.67);box(-l+.19,-.98,l,2.62,'#0612227a',.58);
  if(night>.02&&(head&&!reverse||tail&&reverse)){
   const p=reverse?zpoint(h,l,0):h.slice();if(reverse)p[2]+=Math.PI;
   headlight(p,m.length,2.5,true,isMe?G.a<-.25:ai?.a<-.25,isMe?G.blink:0,!isMe||G.lamp)
  }
  if(!head){box(-.48,-1.13,1.02,2.26,'#242f39',.14);for(let t=-.38;t<=.4;t+=.13)box(t,-1.1,.05,2.2,'#86949c')}
  let r=[tail?.92:.18,head?.92:.18,head?.92:.18,tail?.92:.18];
  box(-l,-1.27,l,2.54,'#112033',r);
  const _isNev=m===FLEET[1];box(-l+.09,-1.19,l-.18,2.38,_isNev?'#1b66c9':'#4cc34f',r);
  box(-l+.14,-1.09,l-.28,2.18,cab?'#e1d8b8':'#8597a0',r);
  if(isMe&&alpha<.99){
   for(let j=0;j<m.seats;j++){let [x,y]=G.personSlot({seat:j});x-=offset;if(x<.3||x>l-.19)continue;
    box(-x-.245,y-.19,.49,.38,'#577687',.065);box(-x-.23,y-.14,.33,.28,'#89bbd0',.06)}
   for(let j=1.5;j<l-.3;j+=1.46)disc(-j,-.17,.064,'#eea800');
   if(head){box(-1.63,-1.03,1.21,2.04,'#273b50',.33);box(-1.4,-.92,.56,1.27,'#91a7ad');disc(-1.11,-.39,.22,'#1d3344')}
  }
  c.restore()
 }
 if(!isMe&&alpha<.9){
  for(let j=0;j<(ai.load||ai.people||0);j++)person(inTram(a,m,1.4+(m.length-2.7)*((j*37%251)/251),((j%5)-2)*.39),j,0,.2)
 }
 if(isMe){
  for(let p of G.people)if(!p.boarding&&alpha<.99){let [x,y]=G.personSlot(p);person(inTram(a,m,x-clamp(G.a*.045,-.12,.1),y),p.color,0,.219)}
 }
 for(let [i,h] of a.entries()){
  let l=h[3],head=!i,tail=i===a.length-1,offset=m.sections[i];
  const height=2.93*alpha;
  hull(h,l,2.53,height,true);c.save();if(quality)plane(height);c.translate(h[0],h[1]);c.rotate(h[2]);c.globalAlpha=alpha;
  let r=[tail?.96:.2,head?.96:.2,head?.96:.2,tail?.96:.2];
  let skin=c.createLinearGradient(0,-1.24,0,1.24);
  const _pal=m===FLEET[1]?[[0,'#0f3b7d'],[.06,'#9ebce3'],[.18,'#f2f5f9'],[.72,'#dfe6ee'],[.91,'#8ba1ba'],[1,'#0d326b']]:[[0,'#2e9e44'],[.05,'#bce5be'],[.17,'#f6faf6'],[.72,'#e2eee3'],[.91,'#9ab89c'],[1,'#248838']];for(const [k,v]of _pal)skin.addColorStop(k,v);
  box(-l+.06,-1.24,l-.12,2.48,skin,r);
  box(-l+.28,-.92,l-.56,1.84,'#8899a6',.4);
  for(let j=1.25;j<l-.4;j+=1.64){box(-j,-1.09,.035,2.18,'#7392a2');box(-j+.045,-1.08,.04,2.16,'#f8ffff')}
  for(let j=head?1.95:.6;j<l-1.6;j+=3.8){
   box(-j-2.69,-.8,2.7,1.6,'#334456',.18);box(-j-2.59,-.76,2.52,1.48,'#bdc9ce',.1);
   for(let d=.28;d<1.46;d+=.14)box(-j-d,-.6,.062,1.2,'#536572');
   disc(-j-2,0,.51,'#61717a');disc(-j-2,0,.4,'#3b4e5e');disc(-j-2,0,.16,'#92a2a4');
   for(let n=0;n<8;n++){let th=n*Math.PI/4;seg(-j-2,0,-j-2+.42*Math.cos(th),.42*Math.sin(th),.04,'#708692')}
  }
  for(let k of [-1,1]){seg(-l+.84,k*.93,-.9,k*.93,.058,'#556673');seg(-l+.84,k*.99,-.9,k*.99,.058,'#ffffff')}
  if(head){
   box(-1.62,-1.14,1.53,2.28,'#122533',[.1,.93,.93,.1]);box(-1.52,-.96,.21,1.92,'#304353');
   seg(-1.3,-.93,-.56,.84,.21,'#73aac63d');
   seg(-1.45,-.58,-.8,.97,.06,'#8dc6ea66');
   let pan=isMe?G.panto:+voltage(G.line,s-m.shoe),x=-m.shoe;
   box(x-1.24,-.62,2.19,1.24,'#546879',.15);
   for(let b of [-1,1]){seg(x-1,b*.52,x-1.58+.39*pan,b*.33,.13,'#dc4933');seg(x-1.58+.39*pan,b*.33,x,b*.22,.105,'#f86a48')}
   box(x-.1,-1.13,.19,2.26,'#392c2b');box(x-.02,-1,.056,2,'#ffc779');
   if(isMe&&G.wiper)seg(-1.3,0,-.43,.68*Math.sin(G.age*6),.07,'#bfcdd0');
  }
  if(tail){box(-l+.1,-1.04,1.06,2.08,'#273848',[.93,.11,.11,.93])}
  if(isMe&&G.dirt>.01){
   let r=rng(i+45);c.globalAlpha=alpha*G.dirt*.21;
   for(let j=0;j<20;j++)disc(-.5-r()*(l-1),(r()-.5)*2,.1+r()*.13,'#785e44')
  }
  c.globalAlpha=1;
  for(let j=0;j<m.doors.length;j++){
   let x=m.doors[j]-offset;if(x<0||x>l)continue;
   let w=j===0||j===m.doors.length-1?.89:1.41;
   box(-x-w/2,1.06,w,.235,'#192735');
   for(let k of [-1,1])box(-x-w*.25+k*w*(.25+.49*doors),1.11+doors*.11,w*.5-.035,.155,doors?'#89ffd1':'#f9fcff',.03)
  }
  for(let y of [-1,1]){
   if(head){
    if(!reverse&&(!isMe||G.lamp)){box(-.39,y*.84-.11,.28,.22,'#fffada',.096);if(night>.08)glow(1.7,y*.77,4.7,'#ffffc057')}
    if(reverse)disc(-.28,y*.81,.16,'#ff4538');
    if(isMe&&(G.blink===y||G.blink===2)&&Math.sin(G.age*7)>0)glow(-.9,y*1.15,.85,'#ffb319')
   }
   if(tail&&reverse&&G.lamp){disc(-l+.25,y*.65,.17,'#ffffcb');glow(-l-.8,y*.65,2.4,'#ffeda966')}
   if(tail&&!reverse){disc(-l+.24,y*.65,.16,'#ff3e37');if(isMe&&G.a<-.3)glow(-l+.25,y*.65,.7,'#ff3429aa')}
  }
  c.restore()
 }
 if(!isMe)label(zpoint(a[0],1.9,0),ai.line||'Резерв',Math.max(.92,11/G.cameraScale),'#11669e');
 if(slip)for(let k=0;k<29;k++){let p=zpoint(a[0],Math.random()*5+3,Math.random()*3);disc(p[0],p[1],.1,'#ffcc54')}
 return a
}
function people(G,h){
 if(Math.abs(G.dist)<245)for(let p of G.wait)if(p.place!=null)person(queuePoint(G,p),p.color);
 for(let {z,queue} of G.past)for(let p of queue)if(p.place!=null)person(queuePoint(G,p,z),p.color);
 for(let w of G.walk)person(walkPosition(w),w.p.color,w.moving===false?0:G.age,w.type==='away'?.28:.24)
}
function drawTrack(G,C,R,scale){
 let path=G.line.track,at=(s,y=0)=>path.at(s,y,true),base=Math.floor(G.s/26)*26;
 for(let s=base-Math.ceil(R/26+2)*26;s<base+R+54;s+=26){
  if(!voltage(G.line,s)||!voltage(G.line,s+26)||G.inYard())continue;
  let p=at(s,-2),q=at(s,3.8);
  seg(p[0],p[1],q[0],q[1],.044,'#232828a8');disc(q[0],q[1],.158,'#363940');
  let pts=[];for(let i=0;i<=26;i+=2)pts.push(path.at(s+i).slice(0,2));line(pathOf(pts),.043,'#221c1b86')
 }
 for(let s=Math.max(3000,Math.ceil((G.s-R)/3000)*3000);s<G.s+R&&s<G.line.len;s+=3000){
  if(!voltage(G.line,s))continue;
  place(at(s));box(-.59,-.13,1.18,.26,'#1c3440');for(let i=-2;i<=2;i++)box(i*.19-.055,-.2,.11,.4,'#ffc252');c.restore()
 }
 for(let w of G.switches){
  let p=at(w.s);if(!visible(p[0],p[1],8))continue;
  if(w.snow){place(p);box(-2,-1.23,7,2.46,'#f3fcffdd',.6);c.restore();label(at(w.s,3.3),'Снег',14/scale,'#b35127')}
  let x=at(w.s+5,w.actual*.48);seg(p[0],p[1],x[0],x[1],.16,w.flip?'#f68d42':'#e5e1cb');
  if(!w.remote){place(at(w.s-12.5));box(-.48,-.25,.95,.5,'#ffb129',.11);c.restore()}
  label(at(w.s,-3.3),(w.lock?'▣  ':'')+(w.actual===1?'→':'←'),16/scale,w.actual===w.key?'#0c7363':'#d24f29')
 }
}


let _spbGrids=null;
function spbGridQuery(key,cx,cy,rad){
 if(!_spbGrids){
  _spbGrids={};
  const W=(typeof WORLD!=='undefined'&&WORLD)||{};
  const cell=180;
  for(const k of ['signals','zebras','pedZones','labels']){
   const arr=W[k]||[],map=new Map();
   for(let i=0;i<arr.length;i++){
    const it=arr[i],gx=Math.floor(it[0]/cell),gy=Math.floor(it[1]/cell);
    const hk=gx*4096+gy;
    let b=map.get(hk);if(!b){b=[];map.set(hk,b)}b.push(it);
   }
   _spbGrids[k]={map,cell};
  }
 }
 const g=_spbGrids[key];if(!g)return [];
 const out=[],cs=g.cell,x0=Math.floor((cx-rad)/cs),x1=Math.floor((cx+rad)/cs),y0=Math.floor((cy-rad)/cs),y1=Math.floor((cy+rad)/cs);
 for(let gx=x0;gx<=x1;gx++)for(let gy=y0;gy<=y1;gy++){const b=g.map.get(gx*4096+gy);if(b)for(let i=0;i<b.length;i++)out.push(b[i])}
 return out;
}
function drawSpbLabels(G,C,R,night,winter){
 const items=spbGridQuery('labels',C[0],C[1],R+40);
 if(!items.length)return;
 const placed=[];
 c.save();c.textAlign='center';c.textBaseline='middle';
 for(let i=0;i<items.length;i++){
  const [x,y,txt,kind,ang]=items[i];
  if(Math.abs(x-C[0])>R+20||Math.abs(y-C[1])>R+20)continue;
  if(placed.some(q=>Math.hypot(q[0]-x,q[1]-y)<(kind==='street'?65:40)))continue;
  placed.push([x,y]);
  c.save();c.translate(x,y);let _sa=delta(ang+heading);if(_sa>Math.PI/2)_sa-=Math.PI;else if(_sa<-Math.PI/2)_sa+=Math.PI;c.rotate(_sa-heading);
  const sz=kind==='square'||kind==='bridge'?5.2:kind==='landmark'?4.6:kind==='river'?4.8:3.8;
  c.font=(kind==='street'||kind==='river'?'600 ':'700 ')+sz+'px "Open Sans",Arial';
  const fill=kind==='river'?(winter?'#e8f3f9':'#d7f0ff'):kind==='landmark'?'#ffe39f':kind==='square'||kind==='bridge'?'#ffffff':night>.45?'#e4edf4':'#f7f6ef';
  const halo=kind==='river'?'#15374ccc':'#101e2bcc';
  c.lineWidth=1.1;c.strokeStyle=halo;c.strokeText(txt,0,0);
  c.fillStyle=fill;c.fillText(txt,0,0);
  c.restore();
 }
 c.restore();
}

function drawSpbZebras(C,R,night,winter){
 const list=spbGridQuery('zebras',C[0],C[1],R+20);
 if(!list.length)return;
 c.save();
 const stripeCol=winter?'#e8eff2cc':night>.45?'#dfe7ecdd':'#f4f5ee';
 for(let i=0;i<list.length;i++){
  const [x,y,ang,w,ln]=list[i];
  if(Math.abs(x-C[0])>R+20||Math.abs(y-C[1])>R+20)continue;
  c.save();c.translate(x,y);c.rotate(ang);
  const cnt=Math.max(4,Math.round(w/1.15));
  for(let k=0;k<cnt;k++){const off=(k-(cnt-1)*.5)*1.12;box(-ln*.5,off-.28,ln,.54,stripeCol,.06)}
  c.restore();
 }
 c.restore();
}
function drawSpbBridge(G,C,R,night,winter){
 const b=spbBridgeData();if(!b)return;
 const pts=b.pts,mid=pts[Math.floor(pts.length*.5)];
 if(Math.abs(mid[0]-C[0])>R+b.total*.6||Math.abs(mid[1]-C[1])>R+b.total*.6)return;
 const path=b._path??=pathOf(pts),w=b.width;
 c.save();c.lineCap='butt';c.lineJoin='round';
 // Soft multi-layered cast shadow strictly clipped to deck contour (no harsh rectangular corners!)
 for(const [dx,dy,sw,col] of [[7,9,w+1,'#06142224'],[4,6,w-1,'#06142228']]){
  c.save();c.translate(dx,dy);line(path,sw,col);c.restore();
 }
 // Massive concrete bridge piers seated under deck
 c.lineCap='butt';
 for(let s=26;s<b.total-22;s+=52){
  let idx=0;while(idx<b.cum.length-2&&b.cum[idx+1]<s)idx++;
  const f=(s-b.cum[idx])/(b.cum[idx+1]-b.cum[idx]||1);
  const ax=pts[idx][0],ay=pts[idx][1],bx=pts[idx+1][0],by=pts[idx+1][1];
  const px=ax+(bx-ax)*f,py=ay+(by-ay)*f,a=Math.atan2(by-ay,bx-ax);
  c.save();c.translate(px,py);c.rotate(a);
  box(-3.6,-w*.56,7.2,w*1.12,'#505c66',1.2);
  box(-2.4,-w*.52,4.8,w*1.04,winter?'#b8c5cc':'#8b969e',.8);
  c.restore();
 }
 // Bridge deck asphalt & granite parapets
 c.lineCap='butt';
 line(path,w+3.6,'#33404b');
 line(path,w+1.6,winter?'#d2dce2':'#c8c5bc');
 line(path,w-1.2,winter?'#5b6d7d':'#4f5e6d');
 // Road lane markings on bridge deck (both sides of central tram corridor)
 b._rails??=[offset(new Path(pts),w*.5+.2),offset(new Path(pts),-w*.5-.2)];
 b._lanes??=[-11.5,-7.8,7.8,11.5].map(d=>offset(new Path(pts),d));
 for(const ln of b._lanes)line(ln,.18,'#eceadbe0',[4.5,6.5]);
 for(const rl of b._rails){line(rl,.95,winter?'#eef3f5':'#dfdbd0');line(rl,.3,'#46535e')}
 // Expansion joints every ~68m across the deck
 c.lineCap='butt';
 for(let s=68;s<b.total-50;s+=68){
  let idx=0;while(idx<b.cum.length-2&&b.cum[idx+1]<s)idx++;
  const f=(s-b.cum[idx])/(b.cum[idx+1]-b.cum[idx]||1);
  const ax=pts[idx][0],ay=pts[idx][1],bx=pts[idx+1][0],by=pts[idx+1][1];
  const px=ax+(bx-ax)*f,py=ay+(by-ay)*f,a=Math.atan2(by-ay,bx-ax);
  c.save();c.translate(px,py);c.rotate(a);box(-.16,-w*.48,.32,w*.96,'#2b3640aa',0);c.restore();
 }
 // REDRAW TRAM BALLAST, SLEEPERS & STEEL RAILS CONTINUOUSLY ON TOP OF THE BRIDGE DECK!
 const bRails=(typeof WORLD!=='undefined'&&WORLD&&WORLD.bridge&&WORLD.bridge.rails)||[];
 for(let ri=0;ri<bRails.length;ri++){
  const rpts=bRails[ri];
  if(!rpts||rpts.length<2)continue;
  b._trPaths??=[];
  const tp=b._trPaths[ri]??=pathOf(rpts);
  const tShape=b._trShapes??=[];
  const sh=tShape[ri]??=new Path(rpts);
  // Concrete tramway median strip
  line(tp,3.6,winter?'#98a6b0':'#989b9d');
  // Sleepers (light fast dashes)
  line(tp,2.35,'#45484c',[.32,.95]);
  // Two crisp steel rails (±0.762 m gauge)
  for(const side of [-.762,.762]){
   const rr=offset(sh,side);
   line(rr,.14,'#d6dde2');
  }
 }
 // Bridge lamp masts along both parapets
 for(let s=18;s<b.total-12;s+=30){
  let idx=0;while(idx<b.cum.length-2&&b.cum[idx+1]<s)idx++;
  const f=(s-b.cum[idx])/(b.cum[idx+1]-b.cum[idx]||1);
  const ax=pts[idx][0],ay=pts[idx][1],bx=pts[idx+1][0],by=pts[idx+1][1];
  const px=ax+(bx-ax)*f,py=ay+(by-ay)*f,a=Math.atan2(by-ay,bx-ax),nx=-Math.sin(a),ny=Math.cos(a);
  for(const side of [-1,1]){const lx=px+nx*side*(w*.5+.35),ly=py+ny*side*(w*.5+.35);disc(lx,ly,.38,'#3a4650');if(night>.15)glow(lx,ly,5.5,'#ffdd9450')}
 }
 c.restore();
}
function drawSpbSignals(G,C,R,night){
 const list=spbGridQuery('signals',C[0],C[1],R+20);
 if(!list.length)return;
 c.save();
 for(let i=0;i<list.length;i++){
  const sg=list[i],[x,y,ang,kind]=sg;
  if(Math.abs(x-C[0])>R+18||Math.abs(y-C[1])>R+18)continue;
  const st=spbSignalState(sg,G.t);
  c.save();c.translate(x,y);c.rotate(ang);
  c.scale(1.38,1.38);disc(0,0,1.45,'#19232c99');box(-.9,-1.5,1.8,3.0,'#17212b',.44);
  const rOn=st.auto==='red'||st.auto==='redyellow',yOn=st.auto==='yellow'||st.auto==='redyellow',gOn=st.auto==='green';
  disc(0,-.92,.36,rOn?'#ff3b30':'#4b2322');disc(0,0,.36,yOn?'#ffd426':'#4d421f');disc(0,.92,.36,gOn?'#2ce36a':'#1c442c');
  if(night>.05||rOn||gOn){if(rOn)glow(0,-.92,2.2,'#ff3b3088');if(yOn)glow(0,0,1.9,'#ffd42677');if(gOn)glow(0,.92,2.2,'#2ce36a88')}
  if(kind==='tram'){
   c.translate(2.5,0);box(-1.05,-1.1,2.1,2.2,'#19232d',.35);
   const on=st.tramOpen?'#f4fbff':'#44535e';
   disc(-.48,-.45,.22,on);disc(0,-.45,.22,on);disc(.48,-.45,.22,on);disc(0,.42,.22,st.tramOpen?'#f4fbff':'#ffcf6b');
   if(st.tramOpen)glow(0,0,2.1,'#d9f2ff55');
  }
  c.restore();
 }
 c.restore();
}
function drawSpbPedestrians(G,C,R){
 const zones=spbGridQuery('pedZones',C[0],C[1],R+20);
 if(!zones.length)return;
 const pcols=['#e2574c','#3d85c6','#f1c232','#6aa84f','#8e7cc3','#e69138','#efefef','#2c3e50','#d5a6bd'];
 c.save();
 for(let i=0;i<zones.length;i++){
  const [zx,zy,zang,kind]=zones[i];
  if(Math.abs(zx-C[0])>R+20||Math.abs(zy-C[1])>R+20)continue;
  const cnt=kind==='plaza'?6:kind==='stop'?4:3,ca=Math.cos(zang),sa=Math.sin(zang),nx=-sa,ny=ca;
  for(let k=0;k<cnt;k++){
   const seed=i*31+k*17,t=G.age*(0.45+(seed%5)*0.11)+seed*1.7;
   let px=zx,py=zy;
   if(kind==='cross'){const u=Math.sin(t*0.65)*4.6;px=zx+nx*u;py=zy+ny*u}
   else if(kind==='stop'){px=zx+ca*(((seed%7)-3)*2.4+Math.sin(t*.35)*0.6)+nx*((k%2-.5)*0.65);py=zy+sa*(((seed%7)-3)*2.4+Math.sin(t*.35)*0.6)+ny*((k%2-.5)*0.65)}
   else{const rad=4+(seed%14),ang=t*0.18+seed;px=zx+Math.cos(ang)*rad;py=zy+Math.sin(ang)*rad}
   disc(px+.16,py+.2,.38,'#0d192466');disc(px,py,.36,pcols[seed%pcols.length]);disc(px,py,.17,'#f1c9a5');
  }
 }
 c.restore();
}

function render(G,dt,position=G.s){
 let now=G.age,tight=!menu&&((G.here&&G.state!=='closing')||G.handled);
 roof=mix(roof,+tight,clamp(dt*3.1,0,1));
 const nose=parts(G,G.m,position,true)[0],X=W*.5+(W<H&&W<500?Math.max(14,32-(W-320)*.14):0);
 const target=-Math.PI/2-nose[2]+(G.dir<0?Math.PI:0);
 if(!focus)G.camAngle=target;
 heading=G.camAngle+=delta(target-G.camAngle)*(1-Math.exp(-dt*5.2));
 const bottom=H-(W>H?25:Math.min(260,H*.30));
 const mid=G.position(position-G.m.length*.5,0,true),foot=!!G.walker;
 const Y=foot?H*.57:W>H?H*.60:bottom-Math.min(H*.142,119);
 const cap=Math.max(2.4,Math.min((bottom-Y)*2/G.m.length,25,H/62));
 if(G.perspectiveAt===undefined||G.age>=G.perspectiveAt||Math.abs(G.v-G.perspectiveV)>.4){
  G.perspectiveAt=G.age+.12;G.perspectiveV=G.v;G.sight=stoppingDistance(G)
 }
 const room=G.v*1.65+G.sight+28+G.m.length*.5+G.consist;
 const Z0=foot?Math.min(18,H/44)*zoom:Math.min(cap,zoom*Math.min(mix(clamp(H/80,5.9,14),cap,roof),Math.max(2.6,(Y-28)/room)));
 const Z=G.cameraScale=focus?mix(G.cameraScale,Z0,1-Math.exp(-dt*(Z0<G.cameraScale?2.45:1.55))):Z0;
 const fp=foot?G.walker.p:mid;
 let walk=foot||G.wasWalking;
 focus=focus&&walk&&distance(fp,focus)<190?fp.map((v,i)=>mix(focus[i],v,1-Math.exp(-dt*7))):fp;
 G.wasWalking=foot||distance(focus,mid)>.08;
 const rad=G.cameraRadius=Math.hypot(Math.max(X,W-X),Math.max(Y,H-Y))/Z+7,groups=nearby(...focus.slice(0,2),rad+14);
 emitters=[];let night=1-lightAt(G.skyT??G.t),winter=G.o.weather>=2||G.o.season===3,wet=G.o.weather===1;
 if(winter){const h=mod((G.skyT??G.t)/3600,24);night=Math.max(night,clamp(Math.max((h-15.55)/1.45,(9.1-h)/1.5),0,1))}
 c.setTransform(dpr,0,0,dpr,0,0);c.save();c.translate(X,Y);c.rotate(heading);c.scale(Z,Z);c.translate(-focus[0],-focus[1]);
 if(typeof window!=='undefined'&&window.CHUNK_MGR)window.CHUNK_MGR.update(focus[0],focus[1]);
 setCulling();G.inFrame=visible;drawStreets(groups,focus,rad+10,night,winter,wet,G);
 for(let z of G.list){let pos=z.pos??=G.line.track.at(z.s);if(!z.end&&z.g&&visible(pos[0],pos[1],24))platform(G,z,z===G.stop&&!G.service)}
 drawSpbZebras(focus,rad+10,night,winter);
 drawTrafficLayer(G,focus,rad+10,night,0);
 drawSpbBridge(G,focus,rad+20,night,winter);
 drawTrafficLayer(G,focus,rad+10,night,1);
 drawSpbPedestrians(G,focus,rad+10);

 drawSpbLabels(G,focus,rad+10,night,winter);

 if(wet)box(focus[0]-rad,focus[1]-rad,rad*2,rad*2,'#32668226');
 extras(G,rad,night,Z);
 for(let h of G.hazards){
  if(h.finished||h.hit||Math.abs(G.span(h.s))>rad+60)continue;
  let p=G.line.track.at(h.s,h.y,true);p[2]+=Math.sign(h.speed||-1)*Math.PI/2;person(p,1,h.live&&!h.finished?now:0)
 }
 let hh=tram(G,position,G.m,1-roof*.93,night);
 people(G,hh);
 if(G.o.weather){
  c.save();c.setTransform(dpr,0,0,dpr,0,0);
  const r=rng(3049);c.beginPath();
  for(let i=0;i<(G.o.weather===3?1100:515);i++){
   const x=mod(r()*W+now*(wet?27:18)+focus[0]*2,W),y=mod(r()*H+now*(wet?470:40+r()*40)+focus[1]*2,H);
   if(wet){c.moveTo(x,y);c.lineTo(x+1,y+10)}
   else{const radius=.76+r()*1.34;c.moveTo(x+radius,y);c.arc(x,y,radius,0,Math.PI*2)}
  }
  if(wet){c.strokeStyle='#e1f4ff5c';c.lineWidth=.7;c.stroke()}else{c.fillStyle='#ffffffe0';c.fill()}
  c.restore()
 }
 if(night>.02){nightCity(G,groups,night,winter,wet,focus);junctionLayer(G,groups);if(!G.bay)restrictions(G,rad,Z)}
 if(!G.bay){drawTrack(G,focus,rad,Z);approachHeads(G,Z)}
 bridgeLayer(G,focus,rad,true);drawSpbSignals(G,focus,rad+10,night);driver(G,Z);
 if(G.crash||G.age-G.arc<.43){
  const fault=!!G.crash,u=(G.age-(fault?G.crash.at:G.arc))/(fault?1.15:.43);
  if(u>=0&&u<1){
   const ped=G.incident?.h,point=ped?G.position(ped.s,ped.y,true):G.position(G.s-(fault?.25:G.m.shoe),0,true);
   place(point);c.globalAlpha=1-u;
   if(fault){
    c.strokeStyle='#ff865b';c.lineWidth=.2;c.beginPath();c.arc(0,0,.8+u*5,0,tau);c.stroke();
    glow(0,0,4,'#ff632b99')
   }else{c.globalCompositeOperation='lighter';glow(0,0,3.6,'#49bbff');disc(0,0,.33,'white')}
   if(!ped)for(let i=0;i<24;i++){
    const a=2.4*i,r=(.18+u)*(1.3+i%6*.54),x=Math.cos(a)*r-u*1.3,y=Math.sin(a)*r;
    seg(x*.68,y*.68,x,y,.078,i%3?'#fffbd7':fault?'#ff8b23':'#80daff')
   }
   c.restore()
  }
 }
 projectPost(G);
 if(!menu){
  const z=G.stop,p=G.line.track.at(z.s,G.pavement()?z.sidewalk+2:5.7,true);
  if(!G.bay&&distance(p,focus)<rad&&!G.here)label(p,(G.here?'✓  ':'')+nameOf(z),13/Z,'#102a32ea','#95ffdc');
  if(overlay){
   for(let key of 'rapb')if(!unverified)for(let o of groups[key]||[])label(o.pts[0],key+' '+o.id,10/Z);
   for(let z of G.list)if((!unverified||z.check)&&distance(z.pt,focus)<rad){disc(...z.pt,.5,'#ff8440');label(z.pt,'№ '+z.id+' • '+z.err+' м',13/Z,'#b54423')}
   if(source){c.save();c.globalAlpha=opacity;c.translate(focus[0]+ox,focus[1]+oy);c.rotate(rot);c.scale(sc/Z,sc/Z);c.drawImage(source,-source.width/2,-source.height/2);c.restore()}
  }
 }
 c.restore();
 if(G.o.weather===3){let fog=c.createLinearGradient(0,0,0,Y);fog.addColorStop(0,'#e1f4ffc4');fog.addColorStop(1,'#e1f4ff0d');box(0,0,W,H,fog)}
}

function platformShape(g,z){
 const edge=z.land,L=z.lo,width=z.width;
 const at=(x,d)=>spine(g,z,clamp(x,L,z.hi),d/width);
 const path=d=>pathOf(edge.map((e,i)=>at(i+L,d)));
 const a=edge.map((e,i)=>at(i+L,0)),b=edge.map((e,i)=>at(i+L,width));
 const body=pathOf(a.concat([...b].reverse()));body.closePath();
 return {body,a,b,at,width,edge,tactile:path(.24),front:path(0),back:path(width),marker:path(.055)}
}
function platform(G,z,on){
 const p=z.shape??=platformShape(G,z);
 if(z.vienna){
  // Flush boarding surface over the traffic lane, with a ramp at each end.
  const at=(x,y)=>G.line.track.at(z.s+x,y,true);
  const band=(a,b,l,r,f)=>{
   const pts=[];for(let u=a;u<b;u+=1)pts.push(at(u,l));
   pts.push(at(b,l));for(let u=b;u>a;u-=1)pts.push(at(u,r));pts.push(at(a,r));
   c.fillStyle=f;c.fill(pathOf(pts))
  };
  band(-17,17,1.57,5.6,G.snow>.5?'#a8b2b4':'#89857c');
  for(let u=-17;u<17;u+=.72)seg(...at(u,1.6).slice(0,2),...at(u,5.58).slice(0,2),.035,'#44494880');
  for(const y of [2.72,4.31])band(-17,17,y-.23,y+.23,'#38393926');
  for(const d of [-1,1]){
   for(let i=0;i<12;i++){let a=17+i*.25;band(d>0?a:-a-.25,d>0?a+.25:-a,1.57,5.59,'rgba(135,132,122,'+(1-i/12)+')')}
   for(let i=0;i<8;i++)for(let j=0;j<2;j++)if((i+j)%2===0){
    let a=18.8+j*.45;band(d>0?a:-a-.45,d>0?a+.45:-a,1.6+i*.49,2.09+i*.49,'#f7f4e5')
   }
  }
  band(-17,17,1.62,1.78,'#f5e196')
 }
 // A raised concrete foundation separates the boarding area from the carriageway.
 c.save();c.lineJoin='round';
 line(p.body,.62,'#1c2936aa');line(p.body,.38,'#f3f0e2');
 if(z.island&&!z.curb72){
  line(p.back,.51,'#29333b');line(p.back,.29,'#eae6d9');
  for(const d of [-1,1]){
   const x=d<0?z.lo:z.hi,y=z.land[d<0?0:z.land.length-1];
   const pt=G.line.track.at(z.s+x+d*2.2,y+.24,true);
   const taper=pathOf([p.at(x,0),pt,p.at(x,z.width)]);taper.closePath();
   line(taper,.16,'#f8f3da');c.fillStyle='#777d78';c.fill(taper)
  }
 }
 c.restore();
 if(z.island&&!z.curb72){c.save();c.lineJoin="round";line(p.body,.48,"#303d43");line(p.body,.25,"#e4ded1");line(p.back,.22,"#faf0ca",[1.15,1.15]);c.restore()}
 c.save();c.translate(.08,.09);c.fillStyle='#19252f90';c.fill(p.body);c.restore();
 c.fillStyle=G.snow>.54?'#dde6e8':z.roadside?'#bdb9ac':'#aaa9a1';c.fill(p.body);
 line(p.front,.12,'#51575a');line(p.back,.13,'#545d60');
 for(let i=1;i<p.a.length;i++)seg(...p.a[i].slice(0,2),...p.b[i].slice(0,2),.034,'#504c4485');
 line(p.tactile,.17,'#ffe382',[.22,.046]);if(on)line(p.marker,.16,'#7dffcd');
 for(let i=z.lo+.35;i<z.hi-3;i+=3)if(i< -10||i>4){
  const pt=p.at(i,p.width-.05);place(pt);box(-.12,-.08,2.9,.12,'#404650');box(-.1,-.12,.19,.22,'#dddad3');c.restore()
 }
 if((z.shelter||z.curved)&&z.lo<=-7&&z.hi>=1&&p.width>1.82){
  for(let j=-6;j<=-1;j++){
   place(p.at(j,p.width-.63));
   box(-.31,-.23,1,.88,'#10293755');box(-.52,-.47,1.04,1,'#243643');box(-.48,-.41,.94,.86,'#72a2b0');box(-.48,-.41,.94,.08,'#d7f0ed');
   if(lightAt(G.skyT??G.t)<.6)glow(0,-.7,2.45,'#fcd58488');c.restore()
  }
 }
 place(p.at(z.hi-1.42,p.width-.48));box(-.35,-.3,.7,.66,'#0064bf',.06);box(-.23,-.19,.46,.39,'#fff');box(-.15,-.1,.3,.2,'#326b9e');c.restore()
}
const decks=INFRA.map(([kind,layer,name,points])=>{
 const shape=new Path(points),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 return {kind,layer,name,shape,path:pathOf(points),x:Math.min(...xs),X:Math.max(...xs),y:Math.min(...ys),Y:Math.max(...ys)}
});
function nearestOn(p,path){
 let d=Infinity;
 for(let i=0;i<path.a.length;i++){
  const [x,y]=path.p[i],a=path.a[i],v=Math.cos(a),w=Math.sin(a);
  let u=clamp((p[0]-x)*v+(p[1]-y)*w,0,path.d[i+1]-path.d[i]);
  d=Math.min(d,Math.hypot(p[0]-x-u*v,p[1]-y-u*w))
 }return d
}
function paintDeck(d){
 const {kind,path,shape}=d,tram=kind==='tram',rail=kind==='rail'||kind==='under',w=tram?4.3:rail?4.2:10.1;
 if(kind!=='under'){line(path,w+.41,'#263039');line(path,w+.1,'#bec1bb');line(path,w-.45,rail?'#736f6a':'#545f69')}
 if(rail||tram){
  line(path,3.16,'#a5aaa7',[5.88,.12]);
  if(!d.rails)d.rails=[offset(shape,.762),offset(shape,-.762)];
  for(let p of d.rails){line(p,.23,'#302f30');line(p,.088,'#dad9d1')}
 }else for(const y of [-1.62,1.62])line(offset(shape,y),.16,'#ebe5d6',[3,5])
}
// Full-width decks: the embankment, its striping, and its moving
// vehicles are visible only outside the projected outline of the bridge.
const upperRoads=[];
function bridgeBase(C,R,asphalt){
 for(const d of upperRoads){
  if(C[0]+R+22<d.x||C[0]-R-22>d.X||C[1]+R+22<d.y||C[1]-R-22>d.Y)continue;
  const w=d.name==='Открытое шоссе'?13.8:10.4;
  c.save();c.lineCap='butt';
  line(d.path,w+2.1,'#15233092');line(d.path,w+.92,'#c7c7c1');line(d.path,w,asphalt);
  for(let i=1;i<Math.round(w/3.45);i++)line(offset(d.shape,i*3.45-w/2),.15,'#eae8dbce',[3.4,6.1]);
  c.restore()
 }

 for(const d of decks){
  const {kind,layer,shape,path}=d;
  if(kind==='river'||kind==='under'&&layer!==0)continue;
  if(C[0]+R+22<d.x||C[0]-R-22>d.X||C[1]+R+22<d.y||C[1]-R-22>d.Y)continue;
  const w=kind==='road'?10.1:4.2;
  if(kind!=='under'){
   c.save();c.translate(2.4,3.8);line(path,w+1,'#06182c50');c.restore();
   for(let j=5;j<shape.len;j+=24){let p=shape.at(j);place(p);box(-.68,-w*.5-.4,1.36,w+.8,'#414858a6',.3);c.restore()}
  }
  if(kind==='tram'||kind==='under'||layer<=0)paintDeck(d);
  else{
   d.side??=[offset(shape,w*.5),offset(shape,-w*.5)];
   for(const p of d.side)line(p,.16,'#dfddd69c',[1.85,.19])
  }
 }
}
// Keep deck textures in the local coordinate system of each span. Piers and
// shadows remain on the base map when the train runs beneath the deck.
function deckSprite(d){
 const path=d.shape,origin=path.p[0],end=path.p.at(-1),a=Math.atan2(end[1]-origin[1],end[0]-origin[0]),x=Math.cos(a),y=Math.sin(a);
 let u=0,v=0,w=0,h=0;
 for(let p of path.p){
  const i=p[0]-origin[0],j=p[1]-origin[1],s=i*x+j*y,t=j*x-i*y;u=Math.min(u,s);v=Math.min(v,t);w=Math.max(w,s);h=Math.max(h,t)
 }
 const margin=d.kind==='road'?6:3;w+=margin*2-u;h+=margin*2-v;u-=margin;v-=margin;
 const z=Math.min(9,3900/Math.max(w,h),Math.sqrt(1000000/(w*h))),tile=document.createElement('canvas');
 tile.width=Math.ceil(w*z);tile.height=Math.ceil(h*z);
 let old=c;c=tile.getContext('2d');c.scale(z,z);c.translate(-u,-v);c.rotate(-a);c.translate(-origin[0],-origin[1]);
 try{paintDeck(d)}finally{c=old}
 return {tile,p:[origin[0],origin[1],a],u,v,w:tile.width/z,h:tile.height/z}
}
function bridgeLayer(G,C,R,over){
 if(!over)return;
 const cart=G.position(G.s-G.m.length*.5);
 for(const d of decks){
  if(d.kind!=='road'&&d.kind!=='rail'||d.layer<=0||upperRoads.includes(d))continue;
  if(C[0]+R+22<d.x||C[0]-R-22>d.X||C[1]+R+22<d.y||C[1]-R-22>d.Y)continue;
  const {shape}=d,dist=nearestOn(cart,shape),alpha=.17+.83*clamp((dist-14)/27,0,1);
  G.bridgeAlpha=Math.min(G.bridgeAlpha??1,alpha);
  if(!visible((d.x+d.X)/2,(d.y+d.Y)/2,shape.len*.62+8))continue;
  const {tile,p,u,v,w,h}=d.sprite??=deckSprite(d);
  place(p);c.globalAlpha=alpha;c.drawImage(tile,u,v,w,h);c.restore();
  if(d.kind==='road'&&shape.len>38){
   c.save();c.globalAlpha=alpha;
   const band=decks.indexOf(d);
   for(let j=0;j<3;j++){
    const count=Math.max(2,Math.round(shape.len/(38+6*j)*clamp((G.o.trafficDensity??1)*volumeAt(G),.4,1.53)));
    for(let i=0;i<count;i++){
     const x=mod(G.age*(16.8-1.6*j)+shape.len*(i+.22*Math.sin(5*i+2*j)+j*.34+band*.43)/count,shape.len);
     const p=shape.at(x,3.2*(j-1),true);
     if(visible(p[0],p[1],7))roadCar(p,311+7*j+23*i+band,1-lightAt(G.skyT??G.t))
    }
   }
   c.restore()
  }
 }
}
function markSpeed(p,n,kind,Z){
 const size=clamp(12/Z,.95,6.1);
 place(p,-heading-p[2]);c.scale(size/12,size/12);disc(1,2,12.7,'#131d2b88');
 disc(0,0,12,kind===1?'#e34432':kind===-1?'#525b64':'#ffd070');disc(0,0,9.55,kind===0?'#ffe9a7':'#f9f8ee');
 c.fillStyle='#161e2a';c.font='bold 12px "Open Sans",Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(n,0,.4);
 if(kind<0)seg(-7,7,7,-7,2,'#333b44');
 if(!kind){box(-10,11,20,10,'#192636',2);c.fillStyle='#ffde92';c.font='bold 9px "Open Sans"';c.fillText('↑',0,16)}
 c.restore()
}
function restrictions(G,R,Z){
 const marks=[];
 for(const [s,n,y] of G.line.posts){
  if(Math.abs(G.span(s))>R+22)continue;
  const p=G.position(s,y,true);
  if(!visible(p[0],p[1],6)||marks.some(q=>distance(q,p)*Z<25))continue;
  marks.push(p);markSpeed(p,n,1,Z)
 }
}
function extras(G,R,night,Z){
 G.bridgeAlpha=1;
 const f=clamp((G.age-(G.lastAiTime??G.age))/.1,0,1);
 // Interpolate on the unwrapped arc length, including the loop boundary.
 const smooth=t=>t.prevU!=null?t.s+(t.prevU-t.u)*(1-f):t.prev!=null?mix(t.prev,t.s,f):t.s;
 for(const t of G.shared){
  const p=commonPoint(G,t,smooth(t));
  if(visible(p[0],p[1],7))roadCar(p,t.id,night,t.v<.36)
 }
 if(G.snow){
  const pts=[];for(let i=-R;i<=R;i+=3)pts.push(G.position(G.s+i));
  line(pathOf(pts),2.65,'rgba(239,249,255,'+.35*G.snow+')')
 }
 if(!G.bay)restrictions(G,R,Z);
 for(let t of G.other){
  const s=smooth(t),p=tramPoint(G,t,s);if(!visible(p[0],p[1],31))continue;
  const body=tram(G,s,FLEET[t.model],1-.72*mix(t.prevDoor??t.door,t.door,f),night,false,t);
  if(t.door>0)for(let w of t.walk){
   let u=t.total-t.dwell-w.start+f*.1;
   if(w.sent||w.out&&u<0||!w.out&&(u>w.tm||w.p.place==null&&u<0))continue;
   if(w.out&&u>w.tm){let d=(u-w.tm)*1.09;if(d<w.exit.len)person(w.exit.at(d,0,true),w.p.color,G.age);continue}
   person(w.path.at(clamp(u/w.tm,0,1)*w.path.len,0,true),w.p.color,u>0?G.age:0,.24)
  }
 }
 if(G.fault&&Math.abs(G.span(G.fault.s))<R+40){
  const t=G.fault,body=tram(G,t.s,t.m,1-.75*t.door,night,false,{...t,line:G.coupled?'Сцепка':'Резерв'});
  let p=G.position(G.s),q=G.position(t.s-t.m.length);
  if(G.coupled||G.stage==='linked'||G.stage==='detach'){seg(...p.slice(0,2),...q.slice(0,2),.55,'#1a2631');seg(...p.slice(0,2),...q.slice(0,2),.21,'#e28c42')}
  if(G.job?.type==='evacuate')for(let i=0;i<12;i++){
   let d=(G.age-G.job.at-i*.39)*1.06;if(d<0)continue;
   const side=inTram(body,t.m,t.m.doors[i%t.m.doors.length],.51+d);person(side,i,G.age)
  }
  if(Math.sin(G.age*6)>0)for(let y of [-1,1]){let p=G.position(t.s-t.m.length+1,y);glow(p[0],p[1],1.25,'#ffc035')}
 }
}
function driver(G,Z){
 if(G.entry&&G.age-G.entry.at<.55){let p=G.entry.p,q=G.position(G.s-1.6,.41,true),f=(G.age-G.entry.at)/.55;person(p.map((v,i)=>mix(v,q[i],f)),1,G.age,.33)}
 if(G.incident){
  const h=G.incident.h,p=G.position(h.s,h.y,true);
  const u=clamp((G.age-G.incident.at)*2,0,1);
  p[2]+=Math.PI/2+u*1.28;place(p);c.scale(1+u*.36,1-u*.31);person([0,0,0],1,0,.34);c.restore();disc(p[0],p[1],1.4,'#ff663f55');label(G.position(h.s,4),'Движение остановлено',13/Z,'#9c3829')
 }
 const w=G.walker;if(!w)return;
 const target=workTarget(G);
 place(target);c.beginPath();c.arc(0,0,1.08,0,tau);c.strokeStyle='#7affa1';c.lineWidth=.11;c.stroke();c.restore();
 let pos=w.p;
 if(w.action==='exit'&&G.age-w.at<.55){let q=G.position(G.s-1.6,.41,true);pos=q.map((v,i)=>mix(v,w.p[i],(G.age-w.at)/.55))}
 person(pos,1,w.moving?w.phase*.9:0,.36);place(pos);
 box(-.23,-.36,.1,.72,'#e9fff7');disc(0,0,.2,'#f6c45b');
 if(G.job){const t=Math.sin(G.age*6);seg(.05,-.08,.88,t*.56,.08,'#454e52');box(.68,t*.56-.18,.28,.36,'#ed9841')}
 c.restore()
}

// Pinhole camera looking down the Z axis. Units are metres. Project rigid
// horizontal sections as planes and join their contours with shaded faces.
const eye={x:0,y:0,h:200,k:6};
function camera3D(z){
 const m=c.getTransform().inverse();
 eye.x=(m.a*cv.width+m.c*cv.height)*.5+m.e;
 eye.y=(m.b*cv.width+m.d*cv.height)*.5+m.f;
 eye.k=z;eye.h=clamp(H*1.52/z,105,580)
}
function project3D(p,z){
 const k=eye.h/(eye.h-z);
 return [eye.x+(p[0]-eye.x)*k,eye.y+(p[1]-eye.y)*k]
}
function plane(z){
 if(!z)return;
 const k=eye.h/(eye.h-z);
 c.transform(k,0,0,k,eye.x*(1-k),eye.y*(1-k))
}
function wall(a,b,h,i,fill){
 c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(h[0],h[1]);c.lineTo(i[0],i[1]);
 c.closePath();c.fillStyle=fill;c.fill()
}
const roofs=new Map;
function textureRoof(o,winter,lit,level){
 const key=o.id*32+level*4+2*+winter+(+lit);
 let r=roofs.get(key);
 if(r){roofs.delete(key);roofs.set(key,r);return r;}
 const w=o.x2-o.x1+2,h=o.y2-o.y1+2,t=document.createElement('canvas'),s=Math.min([1,2,3,5,7,9,13][level],1500/Math.max(h,w),Math.sqrt(8.5e5/w/h));
 t.width=Math.ceil(w*s);t.height=Math.ceil(h*s);
 let save=c;c=t.getContext('2d');c.scale(s,s);c.translate(1-o.x1,1-o.y1);
 try{building(o,winter,lit?.7:0)}finally{c=save}
 r={t,w:t.width/s,h:t.height/s};roofs.set(key,r);trimSurfaces(roofs,t,quality===2?12500000:8600000);
 return r
}
function towers(list,winter,night){
 if(!quality)return;
 const buildings=[];
 for(let o of list||[]){
  const x=(o.x1+o.x2)/2,y=(o.y1+o.y2)/2;
  if(!visible(x,y,Math.hypot(o.x2-o.x1,o.y2-o.y1)*.52+2)||o.pts.length<3)continue;
  o.range=(x-eye.x)**2+(y-eye.y)**2;buildings.push(o)
 }
 const area=buildings.reduce((a,o)=>a+(o.x2-o.x1+3)*(o.y2-o.y1+3),0);
 const maxDetail=Math.sqrt((quality===2?11300000:7700000)/Math.max(1,area));
 const level=[2,3,5,7,9,13].filter(n=>n<=maxDetail&&n<=(quality===2?13:9)).length;
 buildings.sort((a,b)=>a.range-b.range);
 for(const o of buildings){
  const z=Math.min(eye.h*.12,clamp((o.w||3+o.id%6)*2.65,4.2,29)),pts=o.pts;
  const roof=pts.map(p=>project3D(p,z));
  c.beginPath();
  for(let i=0;i<pts.length;i++){
   const j=(i+1)%pts.length,a=pts[i],b=pts[j],h=roof[i],k=roof[j],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
   if(l<.2)continue;
   const shade=(dx*sunY-dy*sunX)/l,light=shade>.28;
   wall(a,b,k,h,light?'#b4a893':shade<-.32?'#52616a':'#818b8b');
   const height=Math.abs(dx*(a[1]-h[1])-dy*(a[0]-h[0]))/l*eye.k;
   if(height<6||l<4.2)continue;
   const n=Math.min(7,Math.max(1,Math.floor(Math.min(z/3.3,height/3))));
   for(let u=0;u<n;u++){
    const f=(u+.6)/n;
    seg(mix(a[0],h[0],f),mix(a[1],h[1],f),mix(b[0],k[0],f),mix(b[1],k[1],f),height/(eye.k*n)*.51,night>.35&&(o.id+u)%3===1?'#ffc57d':light?'#525e63':'#223547');

   }
   if(l<110&&height>8){
    for(let v=1;v<l;v+=3.8){
     const f=v/l;
     seg(mix(a[0],b[0],f),mix(a[1],b[1],f),mix(h[0],k[0],f),mix(h[1],k[1],f),.61,light?'#9c978b':'#647177')
    }
   }
  }
  const r=textureRoof(o,winter,night>.25,level);
  c.save();plane(z);c.drawImage(r.t,o.x1-1,o.y1-1,r.w,r.h);c.restore()
 }
}
function hull(p,length,width,z,tram=false){
 if(!quality||!tram&&eye.k<5.2)return;
 const top=tram?'#93cee7':'#6f7d88',dark=tram?'#15415f':'#222e39';
 const contour=[[-.48,-.41],[-.43,-.5],[.4,-.5],[.48,-.4],[.48,.4],[.4,.5],[-.43,.5],[-.48,.41]];
 const a=contour.map(([x,y])=>zpoint(p,(-x+(tram?.5:0))*length,y*width));
 const b=a.map(u=>project3D(u,z));
 c.save();c.translate(z*.49*sunX,z*.54*sunY);c.fillStyle='#07152058';c.fill(pathOf(a));c.restore();
 for(let i=0;i<a.length;i++){
  const j=(i+1)%a.length;
  wall(a[i],a[j],b[j],b[i],i===1||i===3?top:dark)
 }
}
// Build the metal profile at gauge 1524 mm. The shoe, web, head and
// polished running strip occupy different elevations. The groove in
// embedded pavement is cut on the wheel-flange side only.
function metal(groups,z){
 c.save();c.lineJoin='round';c.lineCap='round';
 for(const kind of ['r','e']){
  const batch=new Path2D,lip=new Path2D;let count=0;
  for(let o of groups[kind]||[]){
   if(!visible((o.x1+o.x2)/2,(o.y1+o.y2)/2,Math.hypot(o.x2-o.x1,o.y2-o.y1)*.5+3))continue;
   if(!o.profile){
    const path=new Path2D,edge=new Path2D;
    for(const dir of [-1,1]){
     path.addPath(offset(o.track,dir*.762));edge.addPath(offset(o.track,dir*(kind==='e'?.674:.795)))
    }
    o.profile=[path,edge]
   }
   batch.addPath(o.profile[0]);lip.addPath(o.profile[1]);count++
  }
  if(!count)continue;
  const a=kind==='e'?.016:.162;
  if(z>3)line(batch,Math.max(.265,2.48/z),kind==='e'?'#22272a':'#342e29');
  if(kind==='e'&&z>7.5)line(lip,Math.max(.064,.7/z),'#111b24');
  if(z>7.5){c.save();plane(a*.42);line(batch,Math.max(.162,1.56/z),'#777270');c.restore()}
  c.save();plane(a);line(batch,Math.max(.108,1.16/z),'#e6eef4');c.restore();
  if(kind==='r'&&z>8){c.save();plane(a+.003);line(lip,.032,'#ffffff');c.restore()}
 }
 c.restore()
}
const lights=JUNCTIONS.lights,zebras=JUNCTIONS.zebras;
for(const [kind,rows] of [['L',lights],['Z',zebras]])for(const data of rows){
 const [x,y]=data,r=kind==='L'?10:29;
 indexed({t:kind,data,x1:x-r,x2:x+r,y1:y-r,y2:y+r})
}
function paintCrossings(groups,asphalt,over){
 if(!groups.Z&&!groups.L)return;
 c.save();
 const pavement=new Path2D;
 for(const o of groups.surf||[])pavement.addPath(o.path);
 c.clip(pavement);
 for(let {data:[x,y,a,l,r,k,v,joined]} of groups.Z||[]){
  if(!!joined!==over)continue;
  place([x,y,a]);
  const w=l+r-1.72,n=Math.floor(w/.96);
  if(n>1){

   for(let j=0;j<n;j++)box(-1.96,-l+.86+w*(j+.23)/n,3.92,.51*w/n,'#fffdf4eb')
  }
  c.restore()
 }
 if(over){c.restore();return}
 for(let {data:[x,y,a,id,side,bar]}of groups.L||[])if(bar.length)seg(...bar,.28,'#fff7e2e8');
 c.restore()
}
const lampCache=new Map;
function signalHead(p,a,value,ped=false){
 const key=+(ped)*4+value;
 let sprite=lampCache.get(key);
 if(!sprite){
  sprite=document.createElement('canvas');sprite.width=108;sprite.height=66;
  const old=c;c=sprite.getContext('2d');c.setTransform(32,0,0,32,54,33);
  drawHead([0,0],0,value,ped);lampCache.set(key,sprite);c=old
 }
 place(p,a);c.drawImage(sprite,-1.6875,-1.03125,3.375,2.0625);c.restore()
}
function drawHead(p,a,value,ped=false){
 // Signal faces align with the appropriate approach. Keep the footing
 // and the entire housing over the verge even at the widest zoom.
 const n=ped?2:3;
 place(p,a);
 disc(0,0,.37,'#19273161');disc(0,0,.24,'#536065');disc(0,0,.13,'#c7c9bc');
 const y=-n*.32;
 box(y-.08,-.42,n*.64+.16,.84,'#c8d1cf',.16);box(y-.025,-.37,n*.64+.05,.74,'#0e1920',.124);
 for(let i=0;i<n;i++){
  const on=ped?value===i:value===3?i<2:i===[0,2,1][value];
  const col=i===0?'#ff4338':i===n-1?'#42ff9b':'#ffc53f',x=y+.32+.64*i;
  disc(x,0,.257,on?col:'#3a464d');
  if(on){disc(x-.042,-.05,.132,'#ffffff72');if(quality)glow(x,0,.8,col+'79')}
 }
 c.restore()
}
// Associate an extra section only with a mapped, controlled turn
// on the corresponding approach, using its nearest same-facing head.
const sections=new Map;
for(const [id,plan]of plans.entries())for(const [k,side]of plan.turns){
 const lane=corridors[k],s=lane.finish;
 if(s-lane.blocks.at(-1)[1]>17)continue;
 const stop=lane.path.at(JUNCTIONS.ctrl[k].at(-1)[2],0,true);
 const head=lights.filter(q=>q[3]===id&&q[4]===side&&Math.abs(delta(q[2]-stop[2]))<.7&&distance(q,stop)<22)
 .sort((a,b)=>distance(a,stop)-distance(b,stop))[0];
 if(!head)continue;
 for(const link of lane.links){
  const turn=delta(link.path.a.at(-1)-stop[2]);
  if(Math.abs(turn)<.55)continue;
  if(!sections.has(head))sections.set(head,new Set);
  sections.get(head).add(Math.sign(turn))
 }
}
function junctionLayer(g,groups){
 for(const {data}of groups.L||[]){
  const [x,y,a,id,side]=data;if(!visible(x,y,3))continue;
  const aspect=roadAspect(g,id,side);
  signalHead([x,y],a,aspect);
  if(id===13&&side===1){
   const permit=aspect===1||roadAspect(g,13,0)===1;
   place([x,y,a]);c.translate(.61,.96);c.rotate(Math.PI/2);
   box(-.59,-.54,1.18,1.08,'#101d27',.16);
   const ink=permit?'#67ffaf':'#35444c';
   seg(-.4,0,.37,0,.14,ink);
   for(const t of [-1,1])seg(.04,.31*t,.38,0,.14,ink);
   c.restore()
  }
  for(const dir of sections.get(data)||[]){
   place([x,y,a]);c.translate(.64,dir*.76);c.rotate(dir*Math.PI/2);
   box(-.4,-.38,.8,.76,'#111e23',.09);
   const ink=aspect===1&&!walkAspect(g,id,side)?'#59ffaf':'#435059';
   seg(-.28,0,.25,0,.12,ink);for(const n of [-1,1])seg(.04,.2*n,.25,0,.12,ink);
   c.restore()
  }
 }
 for(const {data:[x,y,a,l,r,id,side,joined,ends]}of groups.Z||[]){
  if(id<0||!visible(x,y,l+r))continue;
  const go=walkAspect(g,id,side);
  for(const [u,v,h] of ends)signalHead([u,v],h,+go,true)
 }
}
// Keep a small overscan area and move the whole surface with the exact camera
// transform between refreshes. Vehicles and extruded buildings are dynamic.
let bed;
function drawGround(groups,center,R,night,winter,wet,G){
 const m=c.getTransform(),z=G.cameraScale,margin=115;
 const theme=[quality,cv.width,cv.height,Math.floor(mod((G.skyT??G.t)/3600,24)/2),night>.23,winter,wet,G.o.season].join('.');
 let update=!bed||bed.theme!==theme;
 if(!update){
  const inv=bed.matrix.multiply(m.inverse()),w=cv.width,h=cv.height;
  if(Math.abs(z/bed.zoom-1)>.078)update=true;
  else for(const [x,y] of [[0,0],[0,h],[w,0],[w,h]]){
   const u=inv.a*x+inv.c*y+inv.e,v=inv.b*x+inv.d*y+inv.f;
   if(u<1||v<1||u>w+2*margin-1||v>h+2*margin-1){update=true;break}
  }
 }
 if(update){
  const a=bed?.canvas??document.createElement('canvas');
  if(a.width!==cv.width+margin*2||a.height!==cv.height+margin*2){a.width=cv.width+margin*2;a.height=cv.height+margin*2}
  const matrix=new DOMMatrix([m.a,m.b,m.c,m.d,m.e+margin,m.f+margin]);
  const old=c,wasVisible=visible;c=a.getContext('2d',{alpha:false});
  bed={canvas:a,theme,matrix,inv:matrix.inverse(),zoom:z};
  try{
   c.setTransform(matrix);setCulling(a);
   const radius=R+margin*1.5/(dpr*z);
   terrain(center,radius,night,winter,wet,G,a);


  }finally{c=old;visible=wasVisible}
 }
 c.save();c.setTransform(m.multiply(bed.inv));c.drawImage(bed.canvas,0,0);c.restore();
}

// A road signal facing each track, fed by the exact controller used by drivers.
// The arrow points along the approach. The support arm is above the gauge.
// White T signal. The lower lamp authorises the direction shown above it.
function tramSignal(dir,go){
 box(-.81,-1.15,1.62,2.3,'#a6b1b5',.17);
 box(-.76,-1.1,1.52,2.2,'#0b151d',.13);
 const lamp=(x,y,on)=>{
  disc(x,y,.29,'#02090e');disc(x,y,.236,on?'#fffbe6':'#34424a');
  if(on){disc(x+.034,y-.02,.153,'#fff');if(quality)glow(x,y,.47,'#ffffdb77')}
 };
 for(const d of [-1,0,1])lamp(.35,d*.68,!go||d===dir);
 lamp(-.34,0,go)
}
function approachHeads(g,z){
 const line=LINES.indexOf(g.line);
 for(const [x,y,a,id,j,s,dir]of JUNCTIONS.heads){
  if(j!==line||!visible(x,y,10))continue;
  const special=plans[id].rail>0,scale=clamp(28/(2.04*z),1.18,special?1.7:2.48);
  place([x,y,a]);
  seg(0,-1.47,0,1.47,.31,'#151c25ad');seg(-.03,-1.47,-.03,1.47,.22,'#fff9e9');
  const h=[0,3,8,13,18].includes(id)?1.05+1.1*scale:2.25*scale+.55,y1=1.46+(special?1.13:.47)*scale;
  seg(h,0,h,y1,.15,'#15222d');seg(h+.04,0,h+.04,y1,.06,'#d4dfe3');
  disc(h,0,.13,'#e5e9e4');
  // Keep the lens over its own approach, clear of the zebra.
  c.translate([0,3,8,13,18].includes(id)?1.05:h-1.1*scale,y1);c.scale(scale,scale);
  if(special)tramSignal(dir,railAspect(g,id)===1);
  else signalHead([0,0],Math.PI,railAspect(g,id));
  for(let d of [-1,1]){seg(1.23,d*.24,1.48,0,.17,'#17212b');seg(1.23,d*.24,1.48,0,.083,'#ffffff')}
  c.restore()
 }
}

// Half-resolution or smaller light buffer. One upload per frame, no
// synchronous reads from the road, vehicle or building layers.
const screens=Array.from({length:3},()=>document.createElement('canvas'));
let currentLight=0;
const rays=[false,true].map(beam=>{
 const n=beam?58:76,half=beam?.85:Math.PI;
 return Array.from({length:n+1},(_,i)=>{
  const a=-half+2*half*i/n;return [Math.cos(a),Math.sin(a)]
 })
});
let emitters=[],lightPixels,illum;
function headlight(p,len,width,rail,brake,indicator,on=true){
 emitters.push({p,len,width,rail,brake,indicator,on})
}

function shadowMap(x,y,a,r,beam,edges){
 const half=beam?.85:Math.PI,n=beam?58:76,depth=new Float32Array(n+1).fill(r*r);
 const dir=rays[+beam],ca=Math.cos(a),sa=Math.sin(a);
 const hx=beam?ca*r:0,hy=beam?sa*r:0;
 let used=false;
 for(const [u,v,X,Y]of edges){
  if(x<Math.min(u,X)-r||x>Math.max(u,X)+r||y<Math.min(v,Y)-r||y>Math.max(v,Y)+r)continue;
  if(beam&&(Math.max(u*hx+v*hy,X*hx+Y*hy)<x*hx+y*hy))continue;
  const ex=X-u,ey=Y-v,ax=u-x,ay=v-y,k=ax*ey-ay*ex;
  for(let i=0;i<=n;i++){
   const dx=dir[i][0]*ca-dir[i][1]*sa,dy=dir[i][1]*ca+dir[i][0]*sa,d=dx*ey-dy*ex;
   if(Math.abs(d)<.00001)continue;
   const l=k/d,s=(ax*dy-ay*dx)/d;
   if(l>.025&&s>=0&&s<=1&&l*l<depth[i]){depth[i]=l*l;used=true}
  }
 }
 return used?depth:null
}
function nightCity(g,groups,night,winter,wet,focus){
 const photon=screens[currentLight++%3];
 const scale=Math.min(1,(quality===2?.235:quality?.158:.12)/dpr,Math.sqrt((quality===2?72000:quality&&!budgetMode?32000:16000)/(cv.width*cv.height))),w=Math.ceil(cv.width*scale),h=Math.ceil(cv.height*scale);
 if(photon.width!==w||photon.height!==h){photon.width=w;photon.height=h}
 const b=photon.getContext('2d'),m=c.getTransform(),vehicles=[],spots=[];
 const palette=[winter,wet,quality,w,h,g.o.yard].join('-');
 const margin=18,aw=w+margin*2,ah=h+margin*2;
 const mm=new DOMMatrix([scale*m.a,scale*m.b,scale*m.c,scale*m.d,scale*m.e,scale*m.f]);
 const inv=mm.inverse();
 let stale=!illum||illum.key!==palette||illum.line!==g.line,tx;
 if(!stale){
  tx=illum.transform.multiply(inv);
  for(let x of [0,w])for(let y of [0,h]){
   const u=tx.a*x+tx.c*y+tx.e,v=tx.b*x+tx.d*y+tx.f;
   if(u<1||v<1||u>=aw-1||v>=ah-1)stale=true
  }
 }
 const walls=stale?[]:illum.walls;
 let selected;
 if(stale){

 const lamp=(p,r,color,power)=>{if(visible(p[0],p[1],r))spots.push({p,r,color,power})};
 for(const o of groups.b||[]){
  const pts=o.pts;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],q=pts[i],len=distance(a,q);
   if(!visible((a[0]+q[0])/2,(a[1]+q[1])/2,len/2+35))continue;
   walls.push([a[0],a[1],q[0],q[1]]);
   if(len>9&&o.id%3!==2){
    let dir=Math.atan2(q[1]-a[1],q[0]-a[0]);
    for(let v=4;v<len;v+=16){
     const p=[a[0]+v*Math.cos(dir),a[1]+v*Math.sin(dir),dir];
     lamp(p,7,o.id%2?'#ffd290':'#90cdff',.41)
    }
   }
  }
 }
 for(const o of groups.l||[])lamp([o.x1,o.y1],14,o.id%3?'#ffcd83':'#aedaff',.57);
 for(const o of groups.Z||[]){
  const [x,y,a,l,r]=o.data;
  for(const sign of [-l+.6,r-.6])lamp([x-sign*Math.sin(a),y+sign*Math.cos(a)],11,'#d5edff',.55)
 }
 for(const z of g.list)if(z.g&&visible(...z.pos.slice(0,2),23)){
  for(let i=z.lo+3;i<z.hi;i+=9)lamp(spine(g,z,i,.7),8,'#c6eeff',.63)
 }
 if(!g.bay){
  const base=Math.floor(g.s/25);
  for(let n=-12;n<=12;n++){
   const s=(base+n)*25;
   lamp(g.position(s,4,true),17,(base+n)%4?'#ffcb83':'#ffedbb',.51);
   if((base+n)%2===0)lamp(g.position(s,-6,true),16,'#9bcfff',.38)
  }
 }
 for(const d of decks)if(visible(d.x,d.y,250))for(let j=4;j<d.shape.len;j+=18)lamp(d.shape.at(j,4),14,'#a0d6ff',.54);
 if(visible(-1058,2660,145))for(let [j,l]of WORKS.rows.entries())if(j%3===0||j===g.o.yard-1)for(let x=-1103;x<-996;x+=15)lamp([x,l.y],11,'#d4f6ff',.56);
 spots.sort((a,z)=>distance(a.p,focus)-distance(z.p,focus));
 selected=spots.slice(0,[30,66,99][quality]);
 }else selected=illum.lamps;
 for(const e of emitters){
  const {p,len,width}=e,a=p[2],f=zpoint(p,.3,0),r=zpoint(p,len,0);
  for(let d of [-1,1]){
   const A=zpoint(f,0,width*.48*d),B=zpoint(r,0,width*.48*d);
   vehicles.push([A[0],A[1],B[0],B[1]]);
  }
  const l=zpoint(r,0,width*.45),q=zpoint(r,0,-width*.45);vehicles.push([l[0],l[1],q[0],q[1]])
 }
 const z=scale*Math.hypot(m.a,m.b),angle=Math.atan2(m.b,m.a);
 if(lightPixels?.width!==w||lightPixels.height!==h)lightPixels=b.createImageData(w,h);
 let buf=lightPixels.data,fw=w,fh=h,pad=0;
 if(stale){
  const transform=new DOMMatrix([mm.a,mm.b,mm.c,mm.d,mm.e+margin,mm.f+margin]);
  tx=transform.multiply(inv);
  illum={key:palette,transform,walls,lamps:selected,line:g.line,buf:new Uint8ClampedArray(aw*ah*4)};
  buf=illum.buf;fw=aw;fh=ah;pad=margin;

 const base=winter?[12,35,65,111]:wet?[4,18,43,182]:[11,25,48,166];
 for(let i=0;i<buf.length;i+=4){buf[i]=base[0];buf[i+1]=base[1];buf[i+2]=base[2];buf[i+3]=base[3]}
 }
 // Attenuate the ambient shadow in lit regions, then tint surfaces with
 // the source colour. Specular highlights use an elongated footprint.
 function field(p,r,tint,power,edges=null,beam=false,stretch=1,a=0,glint=false){
  const u=pad+(m.a*p[0]+m.c*p[1]+m.e)*scale,v=pad+(m.b*p[0]+m.d*p[1]+m.f)*scale;
  const radius=Math.max(.94,z*r),rr=radius*radius,ca=Math.cos(angle+a),sa=Math.sin(angle+a);
  const x0=Math.max(0,Math.floor(u-radius)),x1=Math.min(fw-1,Math.ceil(u+radius));
  const y0=Math.max(0,Math.floor(v-radius)),y1=Math.min(fh-1,Math.ceil(v+radius));
  if(x0>x1||y0>y1)return;
  const depth=edges&&shadowMap(p[0],p[1],a,r,beam,edges),red=tint>>16,green=(tint>>8)&255,blue=tint&255;
  const xmin=beam?Math.max(x0,Math.floor(u+Math.min(0,radius*ca)-radius*.39)):x0;
  const xmax=beam?Math.min(x1,Math.ceil(u+Math.max(0,radius*ca)+radius*.39)):x1;
  const ymin=beam?Math.max(y0,Math.floor(v+Math.min(0,radius*sa)-radius*.39)):y0;
  const ymax=beam?Math.min(y1,Math.ceil(v+Math.max(0,radius*sa)+radius*.39)):y1;
  for(let j=ymin;j<=ymax;j++)for(let i=xmin;i<=xmax;i++){
   const dx=i+.5-u,dy=j+.5-v,d=dx*dx+dy*dy;
   if(d>=rr)continue;
   const x=dx*ca+dy*sa,y=dy*ca-dx*sa;
   let f;
   if(beam){
    if(x<0)continue;
    const width=1.2*z+x*.32,k=y/width;
    if(Math.abs(k)>1)continue;
    f=(1-x/radius)*(1-k*k)**2
   }else{
    const b=(x*x+(y/stretch)**2)/rr;
    if(b>1)continue;
    const fall=1-b;f=fall*fall*fall/(1+3*b)
   }
   if(depth){
    const slot=beam?Math.round(29+Math.atan2(y,x)*29/.85):Math.round(38+Math.atan2(y,x)*38/Math.PI);
    if(slot<0||slot>=depth.length||d>depth[slot]*z*z)continue
   }
   const idx=(j*fw+i)*4,q=f*power,k=glint?q:q*.29;
   buf[idx]+=(red-buf[idx])*k;buf[idx+1]+=(green-buf[idx+1])*k;buf[idx+2]+=(blue-buf[idx+2])*k;
   buf[idx+3]+=((glint?230:61)-buf[idx+3])*q
  }
 }
 const blockers=walls.concat(vehicles);
 if(stale)for(const {p,r,color,power} of selected){
  const col=parseInt(color.slice(1),16);
  field(p,r*(winter?1.16:1),col,power,walls);
  field(p,.91,col,.92,null,false,1,0,true);
  if(wet)field(p,5,col,.37,null,false,.16,Math.PI/2-angle,true)
 }
 buf=lightPixels.data;fw=w;fh=h;pad=0;
 const src=new Uint32Array(illum.buf.buffer),dst=new Uint32Array(buf.buffer);
 const {a:ux,b:uy,c:vx,d:vy,e:ox,f:oy}=tx;
 for(let y=0,j=0;y<h;y++){
  let u=vx*y+ox+.5,v=vy*y+oy+.5;
  for(let i=0;i<w;i++,u+=ux,v+=uy)dst[j++]=src[(v|0)*aw+(u|0)]
 }
 for(const {p,len,width,rail,brake,indicator,on}of emitters){
  const a=p[2],range=(rail?46:27)*(g.o.weather===3?.48:winter?.78:wet?.9:1);
  if(on)field(p,range,rail?0xfff9db:0xffedc6,rail?1:.87,blockers,true,1,a);
  field(zpoint(p,len,0),brake?3.9:2.65,0xff3020,brake?.67:.39);
  if(rail)for(let d=1;d<len;d+=3)field(zpoint(p,d,0),4,0xffebc7,.63);
  for(const sign of [-1,1]){
   const head=zpoint(p,0,sign*width*.34),tail=zpoint(p,len,sign*width*.34);
   if(on)field(head,1.23,0xfffbe1,.94,null,false,1,a,true);
   field(tail,brake?1.55:.96,0xff241a,.89,null,false,1,a,true);
   if(wet||winter){
    if(on)field(zpoint(head,-2,0),3.85,0xffefcf,wet?.47:.2,null,false,.16,a,true);
    field(zpoint(tail,1,0),2.55,0xff2c19,wet?.46:.22,null,false,.21,a,true)
   }
   if((indicator===sign||indicator===2)&&Math.sin(g.age*7)>0)field(tail,1.7,0xffb229,1,null,false,1,a,true)
  }
 }
 for(const {data:p}of groups.L||[]){
  if(!visible(p[0],p[1],6))continue;
  const col=[0xff4535,0x27ff99,0xffc041,0xff5421][roadAspect(g,p[3],p[4])];
  field(p,1.87,col,.58,null,false,1,0,true);
  if(wet)field(zpoint(p,2,0),3.75,col,.35,null,false,.23,p[2],true)
 }
 b.putImageData(lightPixels,0,0);
 c.save();c.resetTransform();c.globalAlpha=night;c.drawImage(photon,0,0,cv.width,cv.height);c.restore();
 g.lighting={beams:emitters.length,lights:selected.length,edges:walls.length}
}

