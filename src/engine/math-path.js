'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),mod=(x,d)=>(x%d+d)%d,delta=a=>mod(a+Math.PI,2*Math.PI)-Math.PI;
const mix=(x,y,k)=>x+(y-x)*k, distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const rng=seed=>{const draw=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);draw.fork=()=>rng(seed);return draw};
function binary(arr,val,get=x=>x){
 let l=0,h=arr.length;while(l<h){let m=(l+h)>>1;if(get(arr[m])>val)h=m;else l=m+1}return l
}
const dur=n=>String(Math.floor(n)).padStart(2,'0'),clock=(n,sec=true)=>dur(mod(n/3600,24))+':'+dur(mod(n/60,60))+(sec?':'+dur(mod(n,60)):'');
const timeDiff=t=>(t>=0?'+':'−')+dur(Math.abs(t)/60)+':'+dur(Math.abs(t)%60),meters=m=>m>=1000?(m/1000).toFixed(2).replace('.',',')+' км':Math.max(0,Math.round(m))+' м';
const nameOf=s=>s.name.replace(/"([^"]+)"/g,'«$1»'),lightAt=t=>clamp(Math.min(mod(t/3600,24)-4.5,21.5-mod(t/3600,24))/2.3,0,1);
class Path{
 constructor(pts,loop=false,stations=null){
  this.p=pts;this.d=[0];this.loop=loop;
  let a=this.a=[];for(let i=1;i<pts.length;i++){let p=pts[i],q=pts[i-1];this.d.push(this.d[i-1]+distance(p,q));a.push(Math.atan2(p[1]-q[1],p[0]-q[0]))}
  if(stations)this.d=stations;
  this.len=this.d.at(-1);this.rail=!!stations;
 }
 // The distance table is immutable. Look up a metre bucket once, then
 // use the actual survey stations for sub-metre position and direction.
 index(s){
  const n=this.a.length;
  if(s<0)return 0;
  if(s>=this.len)return n-1;
  if(n<36)return binary(this.d,s)-1;
  if(!this.lookup){
   const lut=this.lookup=new Uint32Array(1+(this.len|0));
   for(let j=0,k=0;j<lut.length;j++){
    while(k<n-1&&this.d[k+1]<=j)k++;
    lut[j]=k
   }
  }
  let i=this.lookup[s|0];while(i<n-1&&this.d[i+1]<=s)i++;
  return i
 }
 at(s,y=0,smooth=false){
  if(this.loop&&(s<0||s>=this.len))s=mod(s,this.len);
  let i=this.index(s),p=this.p[i],q=this.p[i+1],a=this.a[i],f=(s-this.d[i])/(this.d[i+1]-this.d[i]||1);
  let x=mix(p[0],q[0],f),v=mix(p[1],q[1],f);
  if(smooth||this.rail&&y){
   const h=this.rail?.52:2;
   let l=s-h,r=s+h;
   if(this.loop){if(l<0)l+=this.len;if(r>=this.len)r-=this.len}
   const j=this.index(l),k=this.index(r);
   if(j!==k){
    const t=(l-this.d[j])/(this.d[j+1]-this.d[j]||1),u=(r-this.d[k])/(this.d[k+1]-this.d[k]||1);
    const A=this.p[j],B=this.p[j+1],C=this.p[k],D=this.p[k+1];
    a=Math.atan2(mix(C[1],D[1],u)-mix(A[1],B[1],t),mix(C[0],D[0],u)-mix(A[0],B[0],t))
   }
  }
  return y?[x-y*Math.sin(a),v+y*Math.cos(a),a]:[x,v,a]
 }
}
for(const line of LINES){
 const approaches=JUNCTIONS.approach[LINES.indexOf(line)];line.signals=approaches.map(x=>x[0]);line.nodes=new Map(approaches.map(([s,k])=>[s,k]));
 line.track=new Path(line.points,true,line.stations);line.len=line.track.len;
 line.changes.forEach(w=>w.other=new Path(w.alt,false,w.stations));
 // The painted post and the rule share one chainage, including fractional offsets.
 const post=s=>s+(line.postShift?.[s]??0);
 line.posts=[];
 const wrap=line.limits[0][0]===0&&line.limits.at(-1)[1]>=line.len&&line.limits[0][2]===line.limits.at(-1)[2];
 line.limits.forEach(([a,b,n],i)=>{
  if(i||!wrap)line.posts.push([post(a),n,line.signOffsets[a]??6.42]);
  if((i<line.limits.length-1||!wrap)&&line.limits[i+1]?.[0]!==b)line.posts.push([post(b),60,line.signOffsets[b]??6.42])
 });
 for(let i=0;i<line.stops.length;i++){let z=line.stops[i],next=line.stops[(i+1)%line.stops.length];z.index=i;
 const left=line.track.at(z.s-17),right=line.track.at(z.s+17);
 z.curved=Math.abs(delta(left[2]-right[2]))>.035||distance(left,right)<33.985;
 z.end=z.dir!==next.dir;z.gap=z.end?0:mod(next.s-z.s,line.len);z.dwell=z.end?12:z.roadside?29:22}
 for(const dir of [0,1]){
  const list=line.stops.filter(z=>z.dir===dir),duration=line===LINES[0]?1380:1200;
  let left=duration-list.slice(1,-1).reduce((a,z)=>a+z.dwell,0);
  let weight=list.slice(0,-1).reduce((a,z)=>a+z.gap+175,0),elapsed=0;
  for(let z of list){z.offset=elapsed;z.run=z.end?0:Math.round(left*(z.gap+175)/weight);left-=z.run;weight-=z.gap+175;elapsed+=z.run+(list[z.index-list[0].index+1]?.dwell||0)}
 }
 const zebraApproach=JUNCTIONS.approach[LINES.indexOf(line)]||[];
 if(line.zebraMode==='explicit'&&Array.isArray(line.zebra)){
  line.zebra=[...new Set(line.zebra.map(Number).filter(Number.isFinite))].sort((a,b)=>a-b);
 }else{
  line.zebra=zebraApproach.filter(x=>x[1]!==18&&x[3]!==false).map(x=>[0,3,8,10,11,13].includes(x[1])?x[0]+5:x[2]-8);
 }
}
// Terminal arrivals and Palikha departures anchor estimates for the intermediate stops.
