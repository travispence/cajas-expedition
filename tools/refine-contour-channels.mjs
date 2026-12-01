// Refit adverse spans against a local elevation source that can resolve gorges
// narrower than the 40 m landscape grid. The field file keeps measured relief
// corrections separate from illustrative erosion.
import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {fitDetours} from './stream-detours.mjs';

export async function refineChannels(ctx) {
  const {lines,outlets,world,profile,height,wet,baseGround,makeBed,afterCut,baseCuts,
    touchesShore,columns,spacing,visitNodes,toWorld,dist,mix,renderLine}=ctx;
  const bytes=inflateSync(await readFile(new URL('data/channel-contours.bin',import.meta.url)));
  const side=32, stride=Math.floor(world.width/(spacing*side))+1, tiles=new Map();
  for(let i=0;i<bytes.length;i+=4+side*side*2)tiles.set(bytes.readUInt32LE(i),i+4);
  if(bytes.length%(4+side*side*2))throw Error('Inconsistent channel contour tile length');
  const reference=new Map();
  function offset(key,u,v) {
    if(reference.has(key))return reference.get(key);
    const tile=tiles.get(Math.floor(v/side)*stride+Math.floor(u/side));
    const dm=tile===undefined?65535:bytes.readUInt16LE(tile+2*((v%side)*side+u%side));
    const p=toWorld(u,v), delta=height(p)+world.baseElevation-dm/10;
    const cm=dm!==65535 && Math.abs(delta)<80 && !touchesShore(u,v) ? Math.max(0,Math.round(100*delta)):null;
    reference.set(key,cm);
    return cm;
  }
  const clamp=x=>Math.max(0,Math.min(1,x));
  const fade=x=>{const t=clamp(x);return t*t*(3-2*t);};
  const original=lines.map(l=>profile(l,baseGround));
  const rank=original.map((v,id)=>({...v,id})).filter(v=>v.maxRise>1).sort((a,b)=>b.maxRise-a.maxRise);
  const controls=lines.map(l=>new Set([l[0],l.at(-1)]));
  // Preserve the actual coordinate on either side of every confluence, even
  // when the tributary meets a receiving segment between two of its vertices.
  for(const [id,line] of lines.entries()){
    for(const p of [line[0],line.at(-1)])for(let j=0;j<lines.length;j++){
      if(j===id)continue;
      const receiver=lines[j];
      for(let k=1;k<receiver.length;k++){
        const a=receiver[k-1],b=receiver[k],dx=b[0]-a[0],dz=b[1]-a[1];
        if(p[0]<Math.min(a[0],b[0])-.07 || p[0]>Math.max(a[0],b[0])+.07 ||
          p[1]<Math.min(a[1],b[1])-.07 || p[1]>Math.max(a[1],b[1])+.07)continue;
        const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1));
        if(dist(p,mix(a,b,t))<=.07){controls[j].add(a);controls[j].add(b);}
      }
    }
    if(outlets[id].from!==undefined)for(const p of line.slice(outlets[id].from))controls[id].add(p);
  }
  function windows(line,ground) {
    const along=[0],ranges=[];
    for(let i=1;i<line.length;i++)along.push(along[i-1]+dist(line[i-1],line[i]));
    let low=ground(line[0]),start=0,rise=0;
    for(let i=1;i<=line.length;i++) {
      const h=i<line.length?ground(line[i]):-Infinity;
      if(h>low){rise=Math.max(rise,h-low);continue;}
      if(rise>.7){
        let a=start,b=Math.min(i,line.length-1);
        while(a>0 && along[start]-along[a]<100)a--;
        while(b+1<line.length && along[b]-along[Math.min(i,line.length-1)]<100)b++;
        if(ranges.length && a<=ranges.at(-1)[1])ranges.at(-1)[1]=Math.max(b,ranges.at(-1)[1]);
        else ranges.push([a,b]);
      }
      low=h;start=i;rise=0;
    }
    return ranges;
  }
  const connectors=lines.map((line,j)=>line[outlets[j].from]);
  function descends(id,course,ground) {
    if(ground(course.at(-1))>ground(course[0])+.02)return false;
    const start=connectors[id];
    if(!start)return true;
    const i=course.indexOf(start);
    if(i<0)return false;
    return ground(course.at(-1))<=ground(start)+.03 && profile(course.slice(i),ground).maxRise<=.17;
  }
  const present=new Map(baseCuts), offsets=new Map();
  let active=baseGround;
  const metrics=original.slice();
  const inside=p=>Math.abs(p[0])<=world.width/2 && Math.abs(p[1])<=world.depth/2;
  const bounds=line=>line.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]);
  const boxes=lines.map(bounds);
  // Search a broad contour-informed valley first. Bake only the narrow bank
  // around the accepted course. Ground is lowered toward its upstream low to
  // the extent supported by the contours and the remaining 4 m erosion budget.
  function corridor(line,wide,keep) {
    const samples=new Map(), floors=new Map(), radius=wide?125:42;
    let low=active(line[0]);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],dx=b[0]-a[0],dz=b[1]-a[1],len2=dx*dx+dz*dz;
      if(!len2)continue;
      const upstream=low;low=Math.min(low,active(b));
      visitNodes(mix(a,b,.5),radius+Math.sqrt(len2)/2,(u,v)=>{
        const key=v*columns+u, p=toWorld(u,v);
        const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/len2),d=dist(p,mix(a,b,t));
        if(d>=radius || d>=(samples.get(key)??Infinity))return;
        samples.set(key,d);floors.set(key,upstream+t*(low-upstream));
      });
    }
    const patch=new Map(), combined=new Map(present);
    for(const [key,d] of samples){
      if(keep?.has(key))continue;
      const u=key%columns,v=Math.floor(key/columns), cm=offset(key,u,v);
      if(cm===null)continue;
      const width=wide?125:Math.min(42,16+Math.abs(cm)/95);
      const remainingCut=Math.max(0,Math.round(100*(baseGround(toWorld(u,v))-floors.get(key)-.30)));
      const value=Math.round(Math.min(cm+400-(baseCuts.get(key)||0),remainingCut)*fade((width-d)/(width-(wide?80:8))));
      if(!value || offsets.has(key) && Math.abs(offsets.get(key))>=Math.abs(value))continue;
      patch.set(key,value);combined.set(key,(baseCuts.get(key)||0)+value);
    }
    return {ground:afterCut(makeBed([...combined])),patch};
  }
  function trimCrest(id) {
    const course=lines[id], before=profile(course,active);
    if(before.maxRise<.72)return false;
    const peak=before.peak,nearby=[];
    for(let j=0;j<lines.length;j++) {
      const box=boxes[j];
      if(box[0]<peak[0]+70 && box[1]<peak[1]+70 && box[2]>peak[0]-70 && box[3]>peak[1]-70)nearby.push(j);
    }
    for(const radius of [36,18,55,11]){
      const combined=new Map(present),patch=[];
      visitNodes(peak,radius,(u,v,d)=>{
        const key=v*columns+u, measured=offset(key,u,v);
        if(measured===null)return;
        const available=measured+400-(present.get(key)||0);
        const lower=Math.round(100*Math.min(before.maxRise-.4,2.5)*fade((radius-d)/(radius-5)));
        const cm=Math.min(lower,available);
        if(cm>0){combined.set(key,(present.get(key)||0)+cm);patch.push([key,cm]);}
      });
      if(!patch.length)continue;
      const ground=afterCut(makeBed([...combined])),changed=[];
      const next=profile(course,ground);
      if(next.maxRise>=before.maxRise-.03 || next.ascent>before.ascent+.001)continue;
      for(const j of nearby){
        const score=j===id?next:profile(lines[j],ground);
        if(score.maxRise>metrics[j].maxRise+.00001 || score.ascent>metrics[j].ascent+.002 || !descends(j,lines[j],ground))break;
        changed.push([j,score]);
      }
      if(changed.length!==nearby.length)continue;
      active=ground;
      for(const [key,cm] of patch){present.set(key,combined.get(key));offsets.set(key,(offsets.get(key)||0)+cm);}
      for(const [j,score] of changed)metrics[j]=score;
      return true;
    }
    return false;
  }
  // A shallow peak can fall between stations. Slide the nearby bend or its
  // preceding low smoothly, keeping the contacts at either end of the arc.
  function moveCrest(id) {
    const line=lines[id], before=profile(line,active);
    if(before.maxRise<.70)return false;
    let summit=0;
    for(let i=1;i<line.length;i++)if(dist(line[i],before.peak)<dist(line[summit],before.peak))summit=i;
    let bottom=0;
    for(let i=1;i<=summit;i++)if(active(line[i])<active(line[bottom]))bottom=i;
    const along=[0];
    for(let i=1;i<line.length;i++)along.push(along[i-1]+dist(line[i-1],line[i]));
    let best=before,winner;
    for(const center of [summit,bottom])for(const radius of [16,48]){
      if(controls[id].has(line[center]) || wet(line[center]))continue;
      let a=center,b=center;
      while(a>0 && !controls[id].has(line[a]) && !wet(line[a]) && along[center]-along[a]<radius)a--;
      while(b<line.length-1 && !controls[id].has(line[b]) && !wet(line[b]) && along[b]-along[center]<radius)b++;
      if(a===center || b===center)continue;
      for(const scale of [1.5,4,10])for(let bearing=0;bearing<8;bearing++){
        const angle=bearing*Math.PI/4, dx=scale*Math.cos(angle), dz=scale*Math.sin(angle);
        const trial=line.slice();
        let ok=true;
        for(let j=a+1;j<b;j++){
          const fraction=j<=center?(along[j]-along[a])/(along[center]-along[a]):(along[b]-along[j])/(along[b]-along[center]);
          const f=fade(fraction), q=line[j].map((v,k)=>Math.round(100*(v+f*(k?dz:dx)))/100);
          if(!inside(q)||wet(q)){ok=false;break;}
          trial[j]=q;
        }
        if(!ok)continue;
        for(let j=a+1;j<=b && ok;j++){
          const u=trial[j-1],v=trial[j],n=Math.ceil(dist(u,v));
          for(let k=1;k<n;k++)if(wet(mix(u,v,k/n))){ok=false;break;}
        }
        if(!ok)continue;
        const next=profile(trial,active);
        if(next.maxRise<best.maxRise-.012 && next.ascent<=before.ascent+.00001){winner=trial;best=next;}
      }
    }
    if(!winner)return false;
    lines[id]=winner;metrics[id]=best;boxes[id]=bounds(winner);
    return true;
  }
  for(const {id} of rank) {
    const con=controls[id], old=lines[id], link=old[outlets[id].from];
    for(let sweep=0;sweep<3;sweep++) {
      const previous=lines[id], ranges=windows(previous,active).reverse();
      if(sweep===2 && metrics[id].maxRise<.80)break;
      if(sweep===1){
        for(let k=ranges.length-1;k>=0;k--){
          const [a,b]=ranges[k],split=[a];
          for(let j=a+1;j<b;j++)if(con.has(previous[j]))split.push(j);
          split.push(b);ranges.splice(k,1,...split.slice(1).map((end,i)=>[split[i],end]).reverse());
        }
      }
      for(const [a,b] of ranges) {
        const course=lines[id],span=course.slice(a,b+1);
        if(span.length<3 || profile(span,active).maxRise<.8)continue;
        const keep=new Set();
        let accepted=false;
        for(let attempt=0;attempt<3 && !accepted;attempt++){
          const trouble=new Set();
          const trial=corridor(span,true,keep);
          if(!trial.patch.size)break;
          const pins=new Set([0,span.length-1]);
          span.forEach((p,i)=>{if(con.has(p))pins.add(i);});
          const fitted=fitDetours(span,pins,{ground:trial.ground,wet,inside,profile,renderLine,dist,mix});
          let best=null;
          for(const shape of [fitted,span]) {
            const {ground,patch}=corridor(shape,false,keep);
            if(!patch.size)continue;
            const revised=course.slice(0,a).concat(shape,course.slice(b+1));
            const next=profile(revised,ground);
            if(next.maxRise>metrics[id].maxRise+.00001 || next.ascent>=metrics[id].ascent-.025 ||
              !descends(id,revised,ground) || best && next.maxRise>=best.next.maxRise-.001)continue;
            const box=bounds(shape), touched=new Map([[id,next]]);
            let valid=true;
            for(let j=0;j<lines.length;j++) {
              const r=boxes[j];if(j===id || r[2]<box[0]-52 || r[0]>box[2]+52 || r[3]<box[1]-52 || r[1]>box[3]+52)continue;
              const p=profile(lines[j],ground);
              if(p.maxRise>metrics[j].maxRise+.00001 || p.ascent>metrics[j].ascent+.002 || !descends(j,lines[j],ground)){valid=false;trouble.add(j);}
              else touched.set(j,p);
            }
            if(valid)best={next,patch,ground,revised,touched};
          }
          if(!best){
            if(!trouble.size)break;
            for(const j of trouble)profile(lines[j],active,p=>visitNodes(p,spacing*Math.SQRT2+2,(u,v)=>keep.add(v*columns+u)));
            continue;
          }
          accepted=true;
          for(const [key,cm] of best.patch){offsets.set(key,cm);present.set(key,(baseCuts.get(key)||0)+cm);}
          active=best.ground;lines[id]=best.revised;boxes[id]=bounds(best.revised);
          for(const [j,p] of best.touched)metrics[j]=p;
        }
      }
    }
    if(link){outlets[id].from=lines[id].indexOf(link);if(outlets[id].from<0)throw Error('Lost connector '+id);}
    for(let pass=0;pass<8;pass++)if(!trimCrest(id))break;
    for(let pass=0;pass<5;pass++)if(!moveCrest(id))break;
  }
  const source=[], cuts=new Map(baseCuts);
  for(const [key,total] of [...offsets].sort((a,b)=>a[0]-b[0])){
    const measured=Math.min(total,reference.get(key));
    if(measured)source.push([key,measured]);
    if(total>measured)cuts.set(key,(cuts.get(key)||0)+total-measured);
  }
  return {ground:active,offsets:source,cuts:[...cuts].sort((a,b)=>a[0]-b[0])};
}
