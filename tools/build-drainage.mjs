// Fit the mapped streams to the same ground and shoreline triangles as the player.
// Raw field inputs stay in sites.json. Only the drainage member is regenerated.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { Scene } from '../experiments/flight/vendor/three.module.js';
import { createWorld, noise } from '../experiments/flight/js/world.js';
import { BED_DIVISIONS, streambedSurface } from '../experiments/flight/js/scenery.js';
import { refineChannels } from './refine-contour-channels.mjs';
import { fitDetours } from './stream-detours.mjs';
import { streamPath } from '../experiments/flight/js/field-landscape.js';

const data = new URL('../experiments/flight/data/', import.meta.url);
const sitesFile = new URL('field/sites.json',data);
const sites = JSON.parse(process.argv.includes('--from-stdin') ? await text(process.stdin) : await readFile(sitesFile));
const trails = JSON.parse(await readFile(new URL('routes.json',data)));
globalThis.fetch = async url => new Response(await readFile(url));
const world = await createWorld(new Scene(), {trailData:trails,withPlantTextures:false});
const height = p => world.sampleBase(...p);
const wet = p => world.sampleWater(...p);
const marsh = p => world.sampleLandCover(...p) === 'Herbaceous wetland';
const dist = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
const mix = (a,b,t) => [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
const round = p => p.map(v=>Math.round(v*100)/100);
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
const raw = [...sites.rivers.map(r=>[r.line,r.name.startsWith('Río')?3.1:1.9]), ...sites.channels.map(line=>[line,1.05])];
const source = raw.map(([line,width])=>streamPath(line,width,world.sampleBase,noise).map(round));

function profile(line, ground=height, visit) {
  let low=ground(line[0]), previous=low, ascent=0, maxRise=0, peak=line[0];
  for(let i=1;i<line.length;i++) {
    const a=line[i-1], b=line[i], n=Math.max(1,Math.ceil(dist(a,b)/2));
    for(let j=1;j<=n;j++) {
      const point=mix(a,b,j/n), h=ground(point);
      ascent+=Math.max(0,h-previous); low=Math.min(low,h);
      if (h-low>maxRise) { maxRise=h-low; peak=point; }
      visit?.(point,h-low); previous=h;
    }
  }
  return {ascent,maxRise,peak};
}

// Index segments rather than vertices so a confluence can land between samples.
class SegmentIndex {
  tiles = new Map();
  visit(a,b,callback) {
    for(let x=Math.floor(a[0]/64);x<=Math.floor(b[0]/64);x++)
      for(let z=Math.floor(a[1]/64);z<=Math.floor(b[1]/64);z++) callback(x+','+z);
  }
  add(line,id) {
    for(let i=1;i<line.length;i++) {
      const a=line[i-1], b=line[i];
      const item={a,b,id,i};
      this.visit([Math.min(a[0],b[0]),Math.min(a[1],b[1])],
        [Math.max(a[0],b[0]),Math.max(a[1],b[1])],key=>{
          if(!this.tiles.has(key)) this.tiles.set(key,[]);
          this.tiles.get(key).push(item);
        });
    }
  }
  near(p,r) {
    const items=new Set();
    this.visit([p[0]-r,p[1]-r],[p[0]+r,p[1]+r],key=>{
      for(const item of this.tiles.get(key)??[])items.add(item);
    });
    return items;
  }
}
function closest(p,{a,b}) {
  const dx=b[0]-a[0], dz=b[1]-a[1], d=dx*dx+dz*dz;
  return mix(a,b,d?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/d,0,1):0);
}
const originalIndex=new SegmentIndex();
source.forEach((line,i)=>originalIndex.add(line,i));
const fixed=source.map(l=>new Set([0,l.length-1]));
source.forEach((line,id)=>{
  for(const p of [line[0],line.at(-1)]) for(const seg of originalIndex.near(p,7)) {
    if(seg.id!==id && dist(p,closest(p,seg))<=7) {fixed[seg.id].add(seg.i-1);fixed[seg.id].add(seg.i);}
  }
});

// Moving stations sideways preserves source order and bounds edits to a local corridor.
// Dynamic programming trades lateral movement against actual uphill vertical metres.
function fit(line,pins,before,maxOffset) {
  if(before.maxRise<=.5)return line;
  const stations=[line[0]], locked=[true];
  let length=0;
  for(let i=1;i<line.length;i++) {
    length+=dist(line[i-1],line[i]);
    const shore = wet(line[i]) || wet(line[i-1]);
    if(length<8 && !pins.has(i) && !shore)continue;
    if(dist(stations.at(-1),line[i])>.01) {stations.push(line[i]);locked.push(pins.has(i)||shore);}
    length=0;
  }
  let states=[{p:line[0],h:height(line[0]),off:0,cost:0}];
  const layers=[states];
  for(let i=1;i<stations.length;i++) {
    const p=stations[i], a=stations[i-1], b=stations[Math.min(i+1,stations.length-1)];
    const span=dist(a,b)||1, len=dist(a,p);
    const next=[];
    const limit=locked[i]?0:maxOffset;
    for(let off=-limit;off<=limit;off+=4) {
      const q=round([p[0]+off*(b[1]-a[1])/span,p[1]-off*(b[0]-a[0])/span]);
      if(off && (Math.abs(q[0])>world.width/2 || Math.abs(q[1])>world.depth/2 || wet(q)))continue;
      const h=height(q);let best=Infinity,parent=-1;
      for(let j=0;j<states.length;j++) {
        const s=states[j], shift=Math.abs(s.off-off);
        if(shift>Math.max(4,.82*len))continue;
        const mid=mix(s.p,q,.5), hm=height(mid);
        if((off || s.off) && wet(mid))continue;
        const uphill=Math.max(0,hm-s.h)+Math.max(0,h-hm);
        const cost=s.cost+75*uphill+shift*.20+len*.0018*Math.abs(off);
        if(cost<best){best=cost;parent=j;}
      }
      if(parent>=0)next.push({p:q,h,off,cost:best,parent});
    }
    if(!next.length)return line;
    states=next;layers.push(states);
  }
  const result=[];
  let index=0;
  for(let i=layers.length-1;i>=0;i--){const s=layers[i][index];result.push(s.p);index=s.parent;}
  result.reverse();
  const after=profile(result);
  return after.ascent<before.ascent-.15 && after.maxRise<=before.maxRise+.005 ? result : line;
}
function chooseFit(line,pins){
  const before=profile(line);
  const local=fit(line,pins,before,40);
  const fitted=profile(local);
  if(fitted.maxRise<=3)return local;
  // Try a second corridor only for a persistent ascent. Both alternatives
  // are measured from the original course, keeping offsets from accumulating.
  const wider=fit(line,pins,before,80);
  const alt=profile(wider);
  return alt.maxRise < fitted.maxRise-.25 && alt.ascent < fitted.ascent ? wider : local;
}
const lines=source.map((line,id)=>{
  const cuts=[...fixed[id]].sort((a,b)=>a-b);
  const chunks=[];
  let changed=false;
  for(let j=1;j<cuts.length;j++){
    const part=line.slice(cuts[j-1],cuts[j]+1);
    const fitted=chooseFit(part,new Set([0,part.length-1]));
    changed ||= fitted!==part;
    chunks.push(...(j===1 ? fitted : fitted.slice(1)));
  }
  return changed ? chunks : line;
});
const revised=lines.filter((l,i)=>l!==source[i]).length;
// Keep terrain-draped segments short and put a dry vertex at the last bank
// before the renderer masks the first lake vertex.
function renderLine(line) {
  const out=[line[0]];
  for(let i=1;i<line.length;i++) {
    const a=line[i-1], b=line[i], n=Math.max(1,Math.ceil(dist(a,b)/7));
    for(let j=1;j<=n;j++) {
      const q=round(mix(a,b,j/n)), prev=out.at(-1);
      if(wet(prev)!==wet(q)) {
        let dry=wet(prev)?q:prev, inside=wet(prev)?prev:q;
        while(dist(dry,inside)>.025) {
          const mid=mix(dry,inside,.5);
          if(wet(mid))inside=mid;else dry=mid;
        }
        const bank=round(dry);
        if(!wet(bank) && dist(prev,bank)>.02 && dist(q,bank)>.02)out.push(bank);
      }
      if(dist(out.at(-1),q)>.001)out.push(q);
    }
  }
  return out;
}
for(let i=0;i<lines.length;i++)lines[i]=renderLine(lines[i]);
const index=new SegmentIndex();
lines.forEach((l,i)=>index.add(l,i));
const outlets=[];
function edge(p) {
  return world.width/2-Math.abs(p[0])<.05 || world.depth/2-Math.abs(p[1])<.05;
}
function chooseOutlet(id) {
  const end=lines[id].at(-1), elev=height(end);
  if(edge(end))return {type:'boundary'};
  if(wet(end))return {type:'lake'};
  const candidates=[];
  const targets=new Map();
  for(const seg of index.near(end,85)) {
    if(seg.id===id)continue;
    const point=closest(end,seg), d=dist(point,end);
    // Follow a receiving channel that continues to lower terrain. This ordering
    // also prevents inferred A-to-B-to-A links at neighboring dead ends.
    if(d>85 || height(lines[seg.id].at(-1))>=elev-.05)continue;
    if(d<=.05)return {type:'stream',target:seg.id};
    if(!targets.has(seg.id) || d<targets.get(seg.id).d)targets.set(seg.id,{point,d,type:'stream',target:seg.id});
  }
  if(marsh(end))return {type:'wetland'};
  candidates.push(...targets.values());
  // Search the actual fitted water mask and the ESA herbaceous-wetland cells.
  // Sample to the first contact, including a point on each side of a lake bank.
  for(let k=0;k<48;k++){
    const angle=k*Math.PI/24, ux=Math.cos(angle), uz=Math.sin(angle);
    for(let d=3;d<=84;d+=3){
      const p=[end[0]+ux*d,end[1]+uz*d];
      if(Math.abs(p[0])>=world.width/2 || Math.abs(p[1])>=world.depth/2)break;
      const type=wet(p)?'lake':marsh(p)?'wetland':null;
      if(type){candidates.push({point:p,d,type});break;}
    }
  }
  candidates.sort((a,b)=>a.d-b.d);
  let best=null;
  for(const c of candidates) {
    if(best && c.d>=best.cost)break;
    if(height(c.point)>elev+.02)continue;
    const mid=mix(end,c.point,.5);
    for(const fraction of [0,.20,-.20,.4,-.4]) {
      const guide=[mid[0]+(c.point[1]-end[1])*fraction,mid[1]-(c.point[0]-end[0])*fraction];
      const way=[end]; let cost=0, low=elev,valid=true, arrived=c.type, target=c.target;
      for(const b of [guide,c.point]){
        const a=way.at(-1), n=Math.max(1,Math.ceil(dist(a,b)/2));
        for(let j=1;j<=n;j++){
          const q=round(mix(a,b,j/n)), h=height(q);
          if(Math.abs(q[0])>world.width/2 || Math.abs(q[1])>world.depth/2 || h>low+.15){valid=false;break;}
          low=Math.min(low,h);cost+=dist(way.at(-1),q);
          way.push(q);
          if(wet(q)||marsh(q)){arrived=wet(q)?'lake':'wetland';target=undefined;break;}
        }
        if(!valid || wet(way.at(-1)) || marsh(way.at(-1)))break;
      }
      if(!valid || cost>85 || height(way.at(-1))>elev+.02)continue;
      if(!best || cost<best.cost)best={cost,way,type:arrived,target};
    }
  }
  if(!best)return {type:'unresolved'};
  const link=renderLine(best.way);
  const added=link.slice(1);
  const start=lines[id].length-1;
  lines[id]=lines[id].concat(added);
  index.add(link,id);
  return {type:best.type,target:best.target,from:start,metres:Math.round(best.cost*10)/10};
}
const order=lines.map((_,i)=>i).sort((a,b)=>height(lines[a].at(-1))-height(lines[b].at(-1)));
for(const id of order)outlets[id]=chooseOutlet(id);

// Split receiving polylines at confluences so both ribbons sample the very
// same terrain height there, even when a tributary meets mid-segment.
const splits=lines.map(()=>new Map());
for(const [id,o] of outlets.entries()){
  if(o.type!=='stream')continue;
  const end=lines[id].at(-1), receiver=lines[o.target];
  let nearest=.061, segment=-1, joint=null;
  for(let i=1;i<receiver.length;i++){
    const q=closest(end,{a:receiver[i-1],b:receiver[i]}), d=dist(q,end);
    if(d<nearest){nearest=d;segment=i;joint=round(q);}
  }
  if(!joint)throw Error('Missing receiving reach at confluence '+id);
  if(dist(joint,receiver[segment-1])<.025 || dist(joint,receiver[segment])<.025)continue;
  if(!splits[o.target].has(segment))splits[o.target].set(segment,[]);
  splits[o.target].get(segment).push(joint);
}
for(const [id,extra] of splits.entries()){
  if(!extra.size)continue;
  const line=lines[id], o=outlets[id], linkStart=line[o.from], output=[line[0]];
  for(let i=1;i<line.length;i++){
    const points=extra.get(i) || [];
    points.sort((a,b)=>dist(a,line[i-1])-dist(b,line[i-1]));
    for(const p of points)if(dist(output.at(-1),p)>.015)output.push(p);
    output.push(line[i]);
  }
  if(linkStart)o.from=output.indexOf(linkStart);
  lines[id]=output;
}

function audit(network, ground=height) {
  const samples=network.map(line=>profile(line,ground));
  const pct=n=>Math.round(n*10)/10;
  return {reaches:network.length, netUphill:network.filter(l=>ground(l.at(-1))>ground(l[0])+.02).length,
    adverseOver1m:samples.filter(p=>p.maxRise>1).length, worstAdverseM:pct(Math.max(...samples.map(p=>p.maxRise))),
    totalAscentM:pct(samples.reduce((sum,p)=>sum+p.ascent,0))};
}
// Verify the actual endpoint of each connector against the published receiver.
// Follow every receiver chain to detect cycles and distinguish an immediate
// confluence from a network that reaches a known terminal sink.
function validateOutlet(id) {
  const o=outlets[id], line=lines[id], end=line.at(-1);
  if(o.type==='lake' && !wet(end))throw Error('Outlet misses lake: '+id);
  if(o.type==='wetland' && !marsh(end))throw Error('Outlet misses wetland: '+id);
  if(o.type==='boundary' && !edge(end))throw Error('Outlet misses crop edge: '+id);
  if(o.type==='stream') {
    const joins=[...index.near(end,.1)].some(seg=>seg.id===o.target && dist(end,closest(end,seg))<.06);
    if(!joins)throw Error('Outlet misses receiving stream: '+id);
  }
  if(o.from!==undefined) {
    const link=line.slice(o.from);
    if(profile(link).maxRise>.17 || height(end)>height(link[0])+.03)
      throw Error('Inferred connection climbs: '+id);
  }
  const seen=new Set();
  let node=id;
  while(outlets[node].type==='stream'){
    if(seen.has(node))throw Error('Drainage cycle: '+id);
    seen.add(node);node=outlets[node].target;
  }
  return outlets[node].type;
}
const counts={};
for(const o of outlets)counts[o.type]=(counts[o.type]||0)+1;
const terminalCounts={}, inferredInto={};
outlets.forEach((o,id)=>{
  const end=validateOutlet(id);
  terminalCounts[end]=(terminalCounts[end]||0)+1;
  if(o.from!==undefined)inferredInto[o.type]=(inferredInto[o.type]||0)+1;
});
// Work from the worst remaining rises. Lower only nodes close to a rising
// channel, with a flat bed through the water width and a smooth bank taper.
const n=BED_DIVISIONS, spacing=world.meta.cell/n, columns=(world.meta.nx-1)*n+1;
const toGrid=([x,z])=>[(x+world.width/2)/spacing,(world.depth/2-z)/spacing];
const toWorld=(u,v)=>[u*spacing-world.width/2,world.depth/2-v*spacing];
const blocked=new Set(), shoreCells=new Map();
function visitNodes(point,radius,visit) {
  const [gx,gy]=toGrid(point), r=radius/spacing;
  for(let v=Math.ceil(gy-r);v<=gy+r;v++) for(let u=Math.ceil(gx-r);u<=gx+r;u++) {
    if(u<=0 || v<=0 || u>=columns-1 || v>=(world.meta.ny-1)*n)continue;
    const d=Math.hypot(u-gx,v-gy)*spacing;
    if(d<=radius)visit(u,v,d);
  }
}
function touchesShore(u,v) {
  // Every fine triangle influenced by this node lies in its one-node box.
  // Protect that box wherever it intersects a fitted lake triangle.
  const left=(u-1)/n, right=(u+1)/n, bottom=(v-1)/n, top=(v+1)/n;
  for(let y=Math.floor(bottom);y<=Math.floor(top);y++)for(let x=Math.floor(left);x<=Math.floor(right);x++) {
    const key=y*world.meta.nx+x;
    if(!shoreCells.has(key)) {
      const bounds=[];
      for(const side of [0,1]) {
        const water=world.terrainPatch(x,y,side)?.water;
        for(let i=0;i<(water?.length||0);i+=9){
          const xs=[water[i],water[i+3],water[i+6]], ys=[water[i+1],water[i+4],water[i+7]];
          const axes=[[1,0],[0,1],...xs.map((_,k)=>[ys[(k+1)%3]-ys[k],xs[k]-xs[(k+1)%3]])];
          bounds.push(axes.map(([ax,ay])=>{
            const projection=xs.map((gx,k)=>ax*gx+ay*ys[k]);
            return [ax,ay,Math.min(...projection),Math.max(...projection),(Math.abs(ax)+Math.abs(ay))/n];
          }));
        }
      }
      shoreCells.set(key,bounds);
    }
    if(shoreCells.get(key).some(axes=>axes.every(([ax,ay,min,max,margin])=>{
      const center=(ax*u+ay*v)/n;
      return center+margin>=min && center-margin<=max;
    })))return true;
  }
  return false;
}
// Pin the entire footprint used to interpolate each endpoint and inferred link.
for(const [id,line] of lines.entries()) {
  const pin=p=>visitNodes(p,spacing*Math.SQRT2+1,(u,v)=>blocked.add(v*columns+u));
  pin(line[0]);pin(line.at(-1));
  if(outlets[id].from!==undefined)profile(line.slice(outlets[id].from),height,pin);
}
const profiles=lines.map(line=>profile(line));
const ranked=profiles.map((p,id)=>({id,...p})).filter(p=>p.maxRise>1)
  .sort((a,b)=>b.maxRise-a.maxRise).slice(0,32);
const maxCut=4, hillCells=new Map();
const makeBed=nodes=>streambedSurface(world.meta,nodes,(x,y)=>height(toWorld(x*n,y*n))+world.baseElevation,(x,y)=>{
  const key=y*world.meta.nx+x;
  if(!hillCells.has(key))hillCells.set(key,Boolean(world.terrainPatch(x,y,0)?.hill));
  return hillCells.get(key);
});
const afterCut=bed=>p=>{
  const [u,v]=toGrid(p);
  return height(p)-(bed?.depthAt(u/n,v/n)||0);
};
const samples=lines.map(line=>{
  const points=[];
  function add(p) {const [u,v]=toGrid(p);points.push([u/n,v/n,height(p)]);}
  add(line[0]);profile(line,height,add);return points;
});
function measure(points,bed) {
  let low=Infinity,previous=Infinity,maxRise=0,ascent=0;
  for(const [x,y,base] of points) {
    const h=base-(bed?.depthAt(x,y)||0);
    low=Math.min(low,h);maxRise=Math.max(maxRise,h-low);ascent+=Math.max(0,h-previous);previous=h;
  }
  return {maxRise,ascent};
}
let depths=new Map();
const current=profiles.slice();
for(const {id,peak} of ranked) {
  const inner=raw[id][1]*1.55+spacing, outer=inner+8, crest=height(peak);
  // Only shave the crest and adjacent high ground. Cutting the entire uphill
  // limb makes a new trough behind the crest, especially on a shared hillside.
  for(const radius of [100,45,20,12,160]) {
    const trial=new Map(depths);
    profile(lines[id],height,p=>{
      const dPeak=dist(p,peak);
      if(dPeak>=radius)return;
      const fade=clamp(2*(1-dPeak/radius),0,1);
      const cut=clamp(height(p)-crest+maxCut,0,maxCut)*fade*fade*(3-2*fade);
      if(cut<.01)return;
      visitNodes(p,outer,(u,v,d)=>{
        const key=v*columns+u;
        if(blocked.has(key) || touchesShore(u,v))return;
        const t=clamp((outer-d)/(outer-inner),0,1);
        const cm=Math.round(100*cut*t*t*(3-2*t));
        if(cm>(trial.get(key)||0))trial.set(key,cm);
      });
    });
    const bed=makeBed([...trial]);
    const affected=new Set();
    for(const seg of index.near(peak,radius+outer+2*spacing))affected.add(seg.id);
    const changed=new Map();
    for(const reach of affected)changed.set(reach,measure(samples[reach],bed));
    // An accepted cut must improve its target without creating a worse climb
    // or more total ascent on a tributary sharing the same terrain triangles.
    if(changed.get(id)?.maxRise<current[id].maxRise-.05 &&
      [...changed].every(([reach,p])=>p.maxRise<=current[reach].maxRise+1e-6 && p.ascent<=current[reach].ascent+1e-6)) {
      depths=trial;
      for(const [reach,p] of changed)current[reach]=p;
      break;
    }
  }
}
const bedCuts=[...depths].sort((a,b)=>a[0]-b[0]);
const carved=afterCut(makeBed(bedCuts));
const tenths=v=>Math.round(v*10)/10;
const carving={maxDepthM:maxCut, ranked:ranked.map(({id,maxRise,peak})=>({
  reach:id, peak:round(peak), before:tenths(maxRise), after:tenths(profile(lines[id],carved).maxRise)
}))};
const prior=audit(lines,carved), routed=audit(lines);
const previousProfiles=lines.map(line=>profile(line,carved));
const pins=lines.map((l,id)=>new Set([0,l.length-1]));
for(const [id,line] of lines.entries()) {
  for(const end of [line[0],line.at(-1)])for(const seg of index.near(end,1)) {
    if(seg.id===id || dist(end,closest(end,seg))>1)continue;
    // The confluence split can insert vertices after the index was built.
    const receiver=lines[seg.id];
    for(let j=0;j<receiver.length;j++)if(dist(end,receiver[j])<8)pins[seg.id].add(j);
  }
  for(let j=0;j<line.length;j++){
    if(outlets[id].from!==undefined && j>=outlets[id].from)pins[id].add(j);

  }
}
const rerouted=[], oldCourses=lines.slice();
for(const {id} of previousProfiles.map((p,id)=>({...p,id})).sort((a,b)=>b.maxRise-a.maxRise)) {
  const before=previousProfiles[id];
  if(before.maxRise<1)break;
  const old=lines[id], start=old[outlets[id].from];
  const newLine=fitDetours(old,pins[id],{ground:carved,wet,inside:p=>Math.abs(p[0])<=world.width/2 &&
    Math.abs(p[1])<=world.depth/2,profile,renderLine,dist,mix});
  const next=profile(newLine,carved);
  if(next.maxRise>before.maxRise+1e-6 || next.ascent>before.ascent-.04)continue;
  if(start) {
    const from=newLine.indexOf(start);
    if(from<0)throw Error('Lost a fixed connector');
    outlets[id].from=from;
  }
  lines[id]=newLine;rerouted.push(id);
}
index.tiles.clear();
lines.forEach((line,id)=>index.add(line,id));
const detourAudit=audit(lines,carved);
const newProfiles=lines.map(line=>profile(line,carved));
// Keep old crest cuts where the new network still uses them. The interpolation
// support of a 5 m node is less than 8 m, well inside this bank buffer.
for(const key of depths.keys()) {
  const p=toWorld(key%columns,Math.floor(key/columns));
  if(![...index.near(p,20)].some(s=>dist(p,closest(p,s))<=20))depths.delete(key);
}
const live=newProfiles.slice(), incised=[];
const fineSamples=lines.map(line=>{
  const list=[];
  function add(p){const [u,v]=toGrid(p);list.push([u/n,v/n,height(p)]);}
  add(line[0]);profile(line,height,add);return list;
});
function channelIncision(id,crestOnly=false) {
  const line=lines[id], width=raw[id][1], outer=11+width*2, stations=[];
  let chain=0,last=line[0];
  function add(p,rise) {
    chain+=dist(last,p);last=p;
    stations.push({p,chain,rise,h:height(p)});
  }
  add(line[0],0);profile(line,carved,add);
  // Include the whole rising limb and a length of approach and recovery on
  // either side. Where a detour cleared the crest, demonstrate the cross-
  // section along the replacement nearest the old crest instead.
  const activeBed=crestOnly?afterCut(makeBed([...depths])):carved;
  const crest=crestOnly?profile(line,activeBed):null;
  if(crestOnly && crest.maxRise<1)return;
  const targets=crestOnly ? [stations.reduce((a,b)=>dist(a.p,crest.peak)<dist(b.p,crest.peak)?a:b)] : stations.filter(s=>s.rise>.88);
  if(!targets.length && rerouted.includes(id)){
    const p=previousProfiles[id].peak;
    targets.push(stations.reduce((a,b)=>dist(a.p,p)<dist(b.p,p)?a:b));
  }
  if(!targets.length)return;
  const shaped=new Map(), affected=new Set([id]);
  let t=0;
  for(let i=1;i<stations.length;i++){
    const s=stations[i], prev=stations[i-1];
    while(t+1<targets.length && Math.abs(targets[t+1].chain-s.chain)<Math.abs(targets[t].chain-s.chain))t++;
    const offset=Math.abs(targets[t].chain-s.chain);
    if(offset>=55 || wet(s.p) || wet(prev.p))continue;
    const blend=clamp((55-offset)/35,0,1);
    const taper=blend*blend*(3-2*blend);
    // Keep a shallow trough in descending sections and increase incision at
    // adverse grades. The uphill bank erodes farther than the downhill bank.
    const bedDepth=crestOnly
      ? Math.max(0,height(s.p)-activeBed(crest.peak)+Math.min(maxCut,crest.maxRise-.40))*taper
      : (.48+.22*width+Math.max(0,s.rise-.30)*1.24)*taper;
    if(bedDepth<.01)continue;
    for(const seg of index.near(s.p,outer+2*spacing))affected.add(seg.id);
    visitNodes(s.p,outer+2,(u,v)=>{
      const key=v*columns+u;
      if(blocked.has(key))return;
      const node=toWorld(u,v), q=closest(node,{a:prev.p,b:s.p}), distance=dist(node,q);
      const previous=shaped.get(key);
      if(distance>=outer || previous && distance>=previous.distance)return;
      const side=clamp(height(node)-height(q),-1.0,1.8);
      const bank=clamp((outer-distance)/(outer-width),0,1);
      const cut=clamp(bedDepth+side*taper*Math.min(1,distance/(width+1)),0,maxCut)*bank*bank*(3-2*bank);
      shaped.set(key,{distance,cm:Math.round(cut*100)});
    });
  }
  const trial=new Map(depths);let added=0;
  for(const [key,{cm}] of shaped) {
    if(cm<=(depths.get(key)||0) || touchesShore(key%columns,Math.floor(key/columns)))continue;
    trial.set(key,cm);added++;
  }
  if(!added)return;
  const bed=makeBed([...trial]), changed=new Map();
  for(const reach of affected) {
    const p=measure(fineSamples[reach],bed), old=live[reach];
    // A bed already below the threshold has some room for small natural
    // undulations, but should stay below it. Cap ascent against its own
    // pre-detour baseline, including on adjacent tributaries.
    if(p.maxRise>Math.max(old.maxRise,.90)+1e-6 ||
       p.ascent>Math.max(old.ascent,Math.min(old.ascent+.35,previousProfiles[reach].ascent))+.002)return;
    changed.set(reach,p);
  }
  if(crestOnly && changed.get(id).maxRise>=live[id].maxRise-.04)return;
  depths=trial;if(!incised.includes(id))incised.push(id);
  for(const [reach,p] of changed)live[reach]=p;
}
for(const {id} of previousProfiles.map((p,id)=>({...p,id})).filter(p=>p.maxRise>=1).sort((a,b)=>b.maxRise-a.maxRise))
  channelIncision(id);
// Revisit residual peaks locally where excavating a whole limb would disturb
// another reach. Each accepted revision is assessed on the cumulative surface.
for(let pass=0;pass<2;pass++) {
  for(const {id} of live.map((p,id)=>({...p,id})).filter(p=>p.maxRise>=1).sort((a,b)=>b.maxRise-a.maxRise))
    channelIncision(id,true);
}
const finalCuts=[...depths].sort((a,b)=>a[0]-b[0]), finalHeight=afterCut(makeBed(finalCuts));
const finished=lines.map(line=>profile(line,finalHeight));
const underOne=finished.filter(p=>p.maxRise<1).length;
const newlyUnderOne=finished.filter((p,id)=>p.maxRise<1 && previousProfiles[id].maxRise>=1).length;
for(const [id,p] of finished.entries()){
  if(p.maxRise>Math.max(previousProfiles[id].maxRise,.9)+.002)throw Error('Worsened climb on reach '+id);
}
// Choose a walkable example on a newly incised, relocated named stream.
let example=null, exampleReach=null, direction=null, bestView=-Infinity;
for(const id of incised) {
  if(!rerouted.includes(id) || !sites.rivers[id]?.name)continue;
  const old=oldCourses[id], course=lines[id], improvement=previousProfiles[id].maxRise-finished[id].maxRise;
  for(let i=1;i+1<course.length;i++) {
    const p=course[i], cut=carved(p)-finalHeight(p);
    if(cut<.45 || wet(p))continue;
    const move=Math.min(...old.map(q=>dist(q,p)));
    if(move<10)continue;
    const score=Math.min(move,50)/10 + Math.min(cut,2)*2 + improvement + (finished[id].maxRise<1?10:0);
    if(score>bestView){
      bestView=score;example=p;exampleReach=id;
      const a=course[i-1],b=course[i+1],l=dist(a,b)||1;
      direction=[(b[0]-a[0])/l,(b[1]-a[1])/l];
    }
  }
}
const erosion={reaches:incised,underOne,newlyUnderOne,example,exampleReach,direction};
const beforeContours=audit(lines,finalHeight);
const reference=await refineChannels({lines,outlets,world,profile,height,wet,baseGround:finalHeight,makeBed,afterCut,
  baseCuts:new Map(finalCuts),touchesShore,columns,spacing,visitNodes,toWorld,dist,mix,renderLine});
// Rebuild from the final lines so the crossing and confluence checks use
// precisely the geometry that ships to the map and both renderers.
index.tiles.clear();
lines.forEach((line,id)=>index.add(line,id));
outlets.forEach((_,id)=>validateOutlet(id));
// Ambience follows the displayed streams wherever their centrelines intersect trails.
const crossings=new Map();
for(const route of [...trails.network,...trails.etapa])for(const trail of route.lines) {
  for(let i=1;i<trail.length;i++) {
    const a=trail[i-1], b=trail[i], mid=mix(a,b,.5);
    for(const s of index.near(mid,dist(a,b)/2+.1)) {
      const dx=b[0]-a[0], dz=b[1]-a[1], sx=s.b[0]-s.a[0], sz=s.b[1]-s.a[1];
      const denom=dx*sz-dz*sx;
      if(Math.abs(denom)<1e-8)continue;
      const x=s.a[0]-a[0], z=s.a[1]-a[1];
      const t=(x*sz-z*sx)/denom, u=(x*dz-z*dx)/denom;
      if(t<0||t>1||u<0||u>1)continue;
      const p=mix(a,b,t).map(Math.round);
      if(!wet(p))crossings.set(p.join(','),p);
    }
  }
}
const corrected=lines.map(l=>profile(l,reference.ground));
const llaviucu=sites.rivers.findIndex(r=>r.name==='Río Llaviucu');
const upper=lines[llaviucu].findIndex(p=>dist(p,lines[llaviucu][0])>400);
const contourAudit={tested:finished.filter(p=>p.maxRise>1).length,underOne:corrected.filter(p=>p.maxRise<1).length,
  newlyUnderOne:corrected.filter((p,id)=>p.maxRise<1 && finished[id].maxRise>1).length,
  improvements:corrected.flatMap((p,id)=>finished[id].maxRise-p.maxRise>.01?[{reach:id,
    before:+finished[id].maxRise.toFixed(3),after:+p.maxRise.toFixed(3)}]:[]).sort((a,b)=>b.before-a.before),
  llaviucu:{reach:llaviucu,startingElevation:height(lines[llaviucu][0])+world.baseElevation,
    before:finished[llaviucu].maxRise,after:corrected[llaviucu].maxRise,upperRise:profile(lines[llaviucu].slice(0,upper+1),reference.ground).maxRise}};
for(let id=0;id<lines.length;id++){
  if(corrected[id].maxRise>finished[id].maxRise+.0001)throw Error('Contour refinement worsened reach '+id);
}
const report={sampleSpacingM:2,inferredInto,terminalCounts, revised, inferred:outlets.filter(o=>o.from!==undefined).length, outlets:counts,
  before:audit(source),routed,prior,rerouted,detourAudit,erosion,beforeContours,contourAudit,after:audit(lines,reference.ground),carving};
console.log(JSON.stringify(report,null,2));
const drainage={lines,outlets,bedCuts:reference.cuts,contourOffsets:reference.offsets,crossings:[...crossings.values()],report};
if(process.argv.includes('--check')){
  if(JSON.stringify(sites.drainage)!==JSON.stringify(drainage))throw Error('Prepared drainage is stale.');
}else{
  sites.drainage=drainage;
  const pending=new URL('field/sites.drainage.'+process.pid+'.tmp',data);
  await writeFile(pending,JSON.stringify(sites)+'\n');
  await rename(pending,sitesFile);
}
