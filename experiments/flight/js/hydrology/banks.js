import { triangulateRings } from '../shoreline.js';

// Sub-grid shoreline relief for the player. The inventory and the map keep
// the original fitted rings. Rebuild both sides of a clipped face together
// so boots, plants, Canvas and WebGL see exactly the same edge.
const next = i => i%9===6 ? i-6 : i+3;
const key = (x,y) => Math.round(x*1e6)*1048576+Math.round(y*1e6);
const clamp = x => Math.max(0,Math.min(1,x));
const mix = (a,b,t) => a+(b-a)*t;

function noise(i,seed) {
  let n=Math.imul(i,0x9e3779b9)^Math.imul(seed,0x8da6b343);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/2147483648-1;
}
function band(s,seed) {
  const i=Math.floor(s), t=s-i;
  return mix(noise(i,seed),noise(i+1,seed),t*t*(3-2*t));
}

// Keep the exact edge across a stream contact. A 40 m cell can also
// contain a long free bank parallel to the same river, so protect the
// intersection itself, not the entire cell.
function channels(lines,{nx,ny,cell,originX=(nx-1)/2},patches) {
  const coastal=new Set();
  for(const p of patches)if(p.water.length && p.land.length)coastal.add(p.key>>1);
  const index=new Map();
  for(const line of lines) for(let i=0;i<line.length;i++){
    const [x,z]=line[i], [u,v]=line[i+1]??line[i];
    const left=Math.floor(originX+(Math.min(x,u)-14)/cell), right=Math.floor(originX+(Math.max(x,u)+14)/cell);
    const bottom=Math.floor((ny-1)/2-(Math.max(z,v)+14)/cell),top=Math.floor((ny-1)/2-(Math.min(z,v)-14)/cell);
    const dx=u-x,dy=z-v;
    const span=[x+originX*cell,(ny-1)*cell*.5-z,dx,dy,dx*dx+dy*dy||1];
    for(let j=bottom;j<=top;j++)for(let k=left;k<=right;k++) {
      const id=j*(nx-1)+k;
      if(!coastal.has(id))continue;
      if(!index.has(id))index.set(id,[]);
      index.get(id).push(span);
    }
  }
  return index;
}
function clearance(x,y,segments) {
  let d=196;
  for(const [a,b,u,v,len2] of segments){
    const t=clamp(((x-a)*u+(y-b)*v)/len2);
    d=Math.min(d,(x-a-t*u)**2+(y-b-t*v)**2);
  }
  return clamp((Math.sqrt(d)-6)/8);
}

// SHL2 stores counter-clockwise triangles. Cancel the internal edges.
// Accept a single loop only, leaving islands, split faces and divides as baked.
function boundary(p) {
  const edges=new Map();
  for(let i=0;i<p.length;i+=3){
    const j=next(i);
    let inside=false;
    for(let k=0;k<p.length;k+=3){
      if(p[k]!==p[j] || p[k+1]!==p[j+1])continue;
      const a=next(k);
      if(p[a]===p[i] && p[a+1]===p[i+1]){inside=true;break;}
    }
    if(!inside)edges.set(key(p[i],p[i+1]),i);
  }
  return edges;
}

function trace(p,map,first,last) {
  const points=[];
  let i=first;
  do {
    if(i===undefined || points.length>map.size)return null;
    points.push([p[i],p[i+1],p[i+2]]);
    const j=next(i);
    i=map.get(key(p[j],p[j+1]));
  } while(i!==last);
  return points;
}

function contour(points,length,seed,limit,x,y,half,segments,cell) {
  const steps=Math.ceil(length/2.16), curve=[points[0]];
  let i=1,start=0;
  // Preserve the whole triangle at an inlet or outlet. Re-triangulating
  // even a free bend in the same face can move the sloping dry land
  // below a pinned contact and put a sill across the outlet.
  if(segments && [points[0],points.at(-1)].some(p=>!clearance(p[0]*cell,p[1]*cell,segments)))return null;
  const knots=segments ? points.slice(1,-1).map(p=>p[3]) : [];
  for(let j=1;j<steps;j++)knots.push(j*length/steps);
  if(segments)knots.sort((a,b)=>a-b);
  let last=0;
  for(const d of knots){
    while(points[i][3]<d)start=points[i++][3];
    const a=points[i-1],b=points[i],span=b[3]-start,t=(d-start)/span;
    const px=mix(a[0],b[0],t),py=mix(a[1],b[1],t);
    const free=segments ? clearance(px*cell,py*cell,segments) : 1;
    if(!free)return null;
    if(d-last<.52 || length-d<.5)continue;
    const run=Math.min(d,length-d),toe=clamp(run/6);
    const swash=5.1*band(d/13+.37,seed)+2.01*band(d/4.7,seed+1)+.85*band(d/1.92,seed+2);
    const height=limit*Math.tanh(swash/limit)*toe*toe*(3-2*toe)*free;
    const dx=-(b[1]-a[1])*height/span,dy=(b[0]-a[0])*height/span;
    // Taper against all three boundaries. Snapping a displaced vertex
    // back to the original line would put a sharp tooth in a narrow cove.
    const u=px-x,v=py-y,q=half ? u+v-1 : 1-u-v;
    const cross=half ? -dx-dy : dx+dy;
    const weight=Math.min(1,.91*(dx<0?-u:1-u)/(dx||1e-16),
      .91*(dy<0?-v:1-v)/(dy||1e-16),cross>0?.91*q/cross:1);
    if(weight<=0)continue;
    const xx=Math.fround(px+dx*weight),yy=Math.fround(py+dy*weight);
    if(xx<=x || xx>=x+1 || yy<=y || yy>=y+1 || (half ? xx+yy<=x+y+1 : xx+yy>=x+y+1))continue;
    curve.push([xx,yy,a[2]]);
    last=d;
  }
  curve.push(points.at(-1));
  return curve;
}

function area(p) {
  let sum=0;
  for(let i=0;i<p.length;i+=9){
    const a=(p[i+3]-p[i])*(p[i+7]-p[i+1])-(p[i+4]-p[i+1])*(p[i+6]-p[i]);
    if(a<=1e-9)return NaN;
    sum+=a;
  }
  return sum;
}

function reshape(patch,wet,dry,shared,meta,segments) {
  const {land,water,waterLakes,key:face}=patch;
  if(wet.size!==water.length/9+2 || dry.size!==land.length/9+2 || waterLakes.some(i=>i!==waterLakes[0]))return;
  const ends=new Set(shared.map(i=>key(water[next(i)],water[next(i)+1])));
  const starts=shared.filter(i=>!ends.has(key(water[i],water[i+1])));
  if(starts.length!==1)return;
  const first=starts[0], last=shared.find(i=>!shared.includes(wet.get(key(water[next(i)],water[next(i)+1]))));
  if(last===undefined)return;
  const end=wet.get(key(water[next(last)],water[next(last)+1]));
  if(end===undefined)return;
  const run=trace(water,wet,first,end), offshore=trace(water,wet,end,first);
  const landStart=dry.get(key(water[first],water[first+1])),landEnd=dry.get(key(water[end],water[end+1]));
  if(!run || !offshore || run.length!==shared.length || landStart===undefined || landEnd===undefined)return;
  const inland=trace(land,dry,landStart,landEnd);
  if(!inland || inland.length+run.length!==dry.size || offshore.length+run.length!==wet.size)return;
  run.push(offshore[0]);
  let length=0;
  for(let i=1;i<run.length;i++){
    length+=Math.hypot(run[i][0]-run[i-1][0],run[i][1]-run[i-1][1])*meta.cell;
    run[i][3]=length;
  }
  if(length<3.2)return;
  const cell=face>>1,x=cell%(meta.nx-1),y=Math.floor(cell/(meta.nx-1));
  // Particularly fine relief around the expedition's two photo banks.
  const lakeInfo=meta.lakes[waterLakes[0]];
  const guided=lakeInfo.name==='Toreadora' || lakeInfo.name==='Unidas';
  const limit=Math.min(guided ? 1.38 : 5.4,.026*Math.sqrt(lakeInfo.area));
  if(!(limit>0))return;
  const path=contour(run,length,(x+y*8192)*3+face%2,limit,x,y,face%2,segments,meta.cell);
  if(!path || path.length<=2)return;
  const lake=[],soil=[];
  triangulateRings([[...path,...offshore.slice(1)]],lake,water[2]);
  triangulateRings([[...path].reverse().concat(inland.slice(1))],soil);
  // Ear clipping a self-intersecting chain loses area or adds overlaps.
  // Reject the whole pair, including slivers that invert after packing.
  if(lake.length!==9*(path.length+offshore.length-3) || soil.length!==9*(path.length+inland.length-3))return;
  if(!(Math.abs(area(lake)+area(soil)-area(water)-area(land))<1e-7))return;
  return { path, lake, soil, delta:area(lake)-area(water) };
}

export function fitLakeBanks(data,meta,lines=[]) {
  const fixed=channels(lines,meta,data.triangulatedPatches), edges=[];
  const balance=meta.lakes.map(()=>({original:0,delta:0,edits:[]}));
  function keep(water,waterLakes,shared) {
    for(const i of shared)edges.push(water[i],water[i+1],water[next(i)],water[next(i)+1],waterLakes[Math.floor(i/9)]);
  }
  for(const patch of data.triangulatedPatches){
    const {water,land,waterLakes}=patch;
    if(!water.length)continue;
    for(let j=0;j<water.length;j+=9) {
      const a=(water[j+3]-water[j])*(water[j+7]-water[j+1])-(water[j+4]-water[j+1])*(water[j+6]-water[j]);
      balance[waterLakes[j/9]].original+=a;
    }
    if(!land.length)continue;
    const wet=boundary(water),dry=boundary(land),shared=[];
    for(const [id,i] of wet){
      const b=next(i),j=dry.get(key(water[b],water[b+1]));
      if(j!==undefined && key(land[next(j)],land[next(j)+1])===id)shared.push(i);
    }
    const edit=reshape(patch,wet,dry,shared,meta,fixed.get(patch.key>>1));
    if(!edit){keep(water,waterLakes,shared);continue;}
    const group=balance[waterLakes[0]];
    group.delta+=edit.delta;
    group.edits.push({...edit,patch,shared});
  }
  // A few same-sided indentations could swallow a significant part of a
  // small tarn. Retain the baked faces with the largest excess first.
  for(const [id,{original,delta,edits}] of balance.entries()) {
    let change=delta;
    if(Math.abs(change)>.01*original)edits.sort((a,b)=>Math.sign(delta)*(b.delta-a.delta));
    const skip=new Set();
    for(const edit of edits) {
      if(Math.abs(change)<=.01*original)break;
      if(Math.abs(change-edit.delta)<Math.abs(change)){
        change-=edit.delta;
        skip.add(edit);
      }
    }
    // In a very small tarn every individual edit might exceed the budget.
    for(const edit of edits){
      const {path,lake,soil,patch,shared}=edit;
      if(skip.has(edit) || Math.abs(change)>.01*original){
        keep(patch.water,patch.waterLakes,shared);
        continue;
      }
      patch.land=new Float32Array(soil);
      patch.water=lake;
      patch.waterLakes=new Array(lake.length/9).fill(id);
      for(let i=1;i<path.length;i++)edges.push(path[i-1][0],path[i-1][1],path[i][0],path[i][1],id);
    }
  }
  return new Float32Array(edges);
}
