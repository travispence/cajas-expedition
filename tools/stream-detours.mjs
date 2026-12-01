// Search cross-sections of a local valley between fixed upstream and downstream
// controls. The cost strongly penalizes each uphill metre and gently penalizes
// leaving the old bed. Final acceptance uses the independently sampled terrain.
export function fitDetours(line, pins, {ground, wet, inside, profile, renderLine, dist, mix}) {
  function outsideCorridor(point, path) {
    return path.every(p=>dist(point,p)>100);
  }
  function seek(span,limit) {
    const first=span[0], last=span.at(-1), length=dist(first,last);
    if(length<4 || length>1400)return null;
    const dx=(last[0]-first[0])/length, dz=(last[1]-first[1])/length;
    const rows=Math.max(2,Math.ceil(length/7)), step=3;
    let states=[{point:first,h:ground(first),off:0,cost:0}];
    for(let row=1;row<=rows;row++) {
      const mid=mix(first,last,row/rows), next=[];
      const reach=Math.min(limit,step*Math.floor(2.3*(length/rows)*Math.min(row,rows-row)/step));
      for(let off=-reach;off<=reach;off+=step) {
        const point=row===rows?last:[mid[0]+dz*off,mid[1]-dx*off];
        if(!inside(point) || wet(point) || outsideCorridor(point,span))continue;
        const h=ground(point);
        let parent,cost=Infinity;
        for(const s of states) {
          if(Math.abs(s.off-off)>2.3*length/rows+step)continue;
          const midpoint=mix(point,s.point,.5);
          if(wet(midpoint))continue;
          const mh=ground(midpoint);
          const ascent=Math.max(0,mh-s.h)+Math.max(0,h-mh);
          const lengthCost=dist(point,s.point);
          const bend=s.parent ? Math.abs(off-2*s.off+s.parent.off) : 0;
          const price=s.cost+ascent*150+lengthCost*(1+.0015*Math.abs(off))+.15*bend;
          if(price<cost){cost=price;parent=s;}
        }
        if(parent)next.push({point,h,off,cost,parent});
      }
      if(!next.length)return null;
      states=next;
    }
    const path=[];
    for(let s=states[0];s;s=s.parent)path.push(s.point);
    return path.reverse();
  }
  // A winding pass or peninsula can require sideways or upstream travel that
  // longitudinal cross-sections cannot represent. Search a local 8-way grid.
  function valleyPath(span,inLake=false,lakeLevel,radius=inLake?125:135) {
    const a=span[0], b=span.at(-1), spacing=inLake?3:7;
    const length=span.reduce((v,p,i)=>v+(i?dist(p,span[i-1]):0),0);
    if(length<4 || length>2400)return null;
    const left=Math.min(...span.map(p=>p[0]))-radius, top=Math.min(...span.map(p=>p[1]))-radius;
    const columns=Math.ceil((Math.max(...span.map(p=>p[0]))+radius-left)/spacing)+2;
    const rows=Math.ceil((Math.max(...span.map(p=>p[1]))+radius-top)/spacing)+2;
    const point=id=>[left+(id%columns)*spacing,top+Math.floor(id/columns)*spacing];
    const allowed=new Float32Array(rows*columns).fill(Infinity);
    for(const p of span) {
      const gx=(p[0]-left)/spacing, gy=(p[1]-top)/spacing, r=radius/spacing;
      for(let j=Math.max(0,Math.ceil(gy-r));j<=gy+r && j<rows;j++)for(let i=Math.max(0,Math.ceil(gx-r));i<=gx+r && i<columns;i++) {
        const d=(gx-i)**2+(gy-j)**2, id=j*columns+i;
        if(d<=r*r && d<allowed[id])allowed[id]=d;
      }
    }
    const ys=new Map();
    const sample=p=>{
      if(!inside(p))return NaN;
      const water=wet(p), h=ground(p);
      return lakeLevel===undefined ? (water===inLake?h:NaN) : (!water || Math.abs(h-lakeLevel)<.03 ? h:NaN);
    };
    const cost=new Float64Array(allowed.length).fill(Infinity), parent=new Int32Array(allowed.length).fill(-1);
    const heap=[];
    function push(id,price) {
      const p=point(id), priority=price+dist(p,b)+120*Math.max(0,ground(b)-ys.get(id));
      let k=heap.length;
      while(k && heap[(k-1)>>1].priority>priority){heap[k]=heap[(k-1)>>1];k=(k-1)>>1;}
      heap[k]={id,price,priority};
    }
    function pop(){
      const top=heap[0], tail=heap.pop();
      if(heap.length){
        let k=0;
        while(2*k+1<heap.length){
          let j=2*k+1;
          if(j+1<heap.length && heap[j+1].priority<heap[j].priority)j++;
          if(heap[j].priority>=tail.priority)break;
          heap[k]=heap[j];k=j;
        }
        heap[k]=tail;
      }
      return top;
    }
    function travel(p,q,h,k) {
      const mid=mix(p,q,.5), hm=sample(mid);
      return Number.isFinite(hm)? dist(p,q)+120*(Math.max(0,hm-h)+Math.max(0,k-hm)) : Infinity;
    }
    const sx=Math.round((a[0]-left)/spacing),sy=Math.round((a[1]-top)/spacing);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const id=(sy+dy)*columns+sx+dx, p=point(id), h=sample(p);
      if(!Number.isFinite(h))continue;
      const price=travel(a,p,ground(a),h);
      if(!Number.isFinite(price))continue;
      ys.set(id,h);cost[id]=price;push(id,price);
    }
    while(heap.length){
      const {id,price}=pop();
      if(price!==cost[id])continue;
      const p=point(id), h=ys.get(id);
      if(dist(p,b)<spacing*1.7 && Number.isFinite(travel(p,b,h,ground(b)))){
        const path=[b];
        for(let pos=id;pos>=0;pos=parent[pos])path.push(point(pos));
        path.push(a);path.reverse();
        const len=path.reduce((v,q,i)=>v+(i?dist(q,path[i-1]):0),0);
        return len<=1.8*length+20 ? path : null;
      }
      for(const delta of [-columns-1,-columns,-columns+1,-1,1,columns-1,columns,columns+1]){
        const j=id+delta;
        if(!Number.isFinite(allowed[j]))continue;
        const q=point(j);
        if(!ys.has(j))ys.set(j,sample(q));
        const k=ys.get(j);
        if(!Number.isFinite(k))continue;
        const trial=price+travel(p,q,h,k)+spacing*.1*allowed[j]/((radius/spacing)**2);
        if(trial>=cost[j])continue;
        cost[j]=trial;parent[j]=id;push(j,trial);
      }
    }
    return null;
  }
  function roundedPath(path) {
    const smooth=[path[0]];
    for(let k=1;k<path.length;k++)smooth.push(mix(path[k-1],path[k],.25),mix(path[k-1],path[k],.75));
    smooth.push(path.at(-1));
    return smooth;
  }
  function staysOnShore(path,level,lakeStart,lakeEnd) {
    let prior=lakeStart,transitions=0;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],steps=Math.ceil(dist(a,b)/.75);
      for(let j=1;j<=steps;j++){
        const p=mix(a,b,j/steps), water=wet(p);
        if(water && (level===undefined || Math.abs(ground(p)-level)>.03))return false;
        if(water!==prior){transitions++;prior=water;}
      }
    }
    return transitions===Number(lakeStart!==lakeEnd);
  }
  function tryWindow(span) {
    let best=span, score=profile(span,ground);
    if(score.maxRise<.85)return span;
    for(const size of [36,99,0]) {
      if(score.maxRise<=Math.max(0,ground(span.at(-1))-ground(span[0]))+.05)break;
      const path=size ? seek(span,size) : valleyPath(span);
      if(!path)continue;
      // Round turns inside the search corridor. Keep the controls exactly.
      for(const shape of [roundedPath(path),path]) {
        const candidate=renderLine(shape);
        candidate[0]=span[0];candidate[candidate.length-1]=span.at(-1);
        if(span.some(p=>outsideCorridor(p,candidate)))continue;
        let inLake=false;
        const check=profile(candidate,ground,p=>{if(wet(p))inLake=true;});
        if(inLake || check.ascent>score.ascent+1e-6 || check.maxRise>=score.maxRise-.025)continue;
        score=check;best=candidate;
        if(score.maxRise<.75)return best;
      }
    }
    return best;
  }
  function fitDry(part) {
    if(part.length<3 || profile(part,ground).maxRise<.95)return part;
    // Frame each rise with enough of the descending approach and exit to find
    // a pass around it. Overlapping windows are solved together.
    const ranges=[], along=[0];
    let low=ground(part[0]),base=0,peak=0;
    for(let i=1;i<part.length;i++)along.push(along[i-1]+dist(part[i-1],part[i]));
    for(let i=1;i<=part.length;i++) {
      const h=i===part.length?-Infinity:ground(part[i]);
      if(h>low){peak=Math.max(peak,h-low);continue;}
      if(peak>.65) {
        let left=base, right=Math.min(i,part.length-1);
        while(left>0 && along[base]-along[left]<40)left--;
        while(right+1<part.length && along[right]-along[Math.min(i,part.length-1)]<40)right++;
        const prev=ranges.at(-1);
        if(prev && left<=prev[1] && along[right]-along[prev[0]]<850)prev[1]=right;
        else ranges.push([Math.max(left,prev?.[1]??0),right]);
      }
      base=i;low=h;peak=0;
    }
    if(!ranges.length)ranges.push([0,part.length-1]);
    const result=[];let cursor=0;
    for(const [a,b] of ranges) {
      result.push(...part.slice(cursor,a),...tryWindow(part.slice(a,b+1)).slice(0,-1));cursor=b;
    }
    return result.concat(part.slice(cursor));
  }
  function adjustShore(part) {
    // At a lake inlet or outlet the fitted bank itself can be the obstacle.
    // Try a nearby crossing of the same level shore, retaining the lake-side
    // anchor and allowing exactly one water/land transition along the path.
    const wetStart=wet(part[0]), wetEnd=wet(part.at(-1));
    if(wetStart===wetEnd)return part;
    const before=profile(part,ground);
    if(before.maxRise<1)return part;
    const level=ground(wetStart?part[0]:part.at(-1));
    const path=valleyPath(part,false,level);
    if(!path || part.some(p=>path.every(q=>dist(p,q)>135)))return part;
    let result=part,best=before;
    for(const shape of [roundedPath(path),path]){
      const candidate=renderLine(shape);
      if(!staysOnShore(candidate,level,wetStart,wetEnd))continue;
      candidate[0]=part[0];candidate[candidate.length-1]=part.at(-1);
      const next=profile(candidate,ground);
      if(next.maxRise<best.maxRise-.05 && next.ascent<=best.ascent){result=candidate;best=next;}
    }
    return result;
  }
  function fitLakeExits(line) {
    const result=[line[0]];let start=0;
    for(let i=1;i<line.length;i++) {
      if(wet(line[i])===wet(line[i-1]))continue;
      let a=i-1,b=i;
      const leaving=wet(line[a]);
      const shore=line[i];
      while(a>start && wet(line[a-1])===leaving && dist(line[a-1],shore)<(leaving?60:380))a--;
      while(b+1<line.length && wet(line[b+1])!==leaving && dist(line[b+1],shore)<(leaving?380:60))b++;
      result.push(...line.slice(start+1,a+1),...adjustShore(line.slice(a,b+1)).slice(1));
      start=b;i=b;
    }
    return result.concat(line.slice(start+1));
  }
  function broadPass(course,original) {
    const score=profile(course,ground);
    if(score.maxRise<1 || course.length<3)return course;
    let peak=0;
    for(let i=1;i<course.length;i++)if(dist(course[i],score.peak)<dist(course[peak],score.peak))peak=i;
    let base=0;
    for(let i=1;i<=peak;i++)if(ground(course[i])<=ground(course[base]))base=i;
    const crestH=ground(course[peak]), floorH=ground(course[base]);
    let a=base,b=peak,approach=0,exit=0;
    while(a>0 && (approach<90 || (ground(course[a])<crestH && approach<550))){
      approach+=dist(course[a],course[a-1]);a--;
    }
    while(b+1<course.length && (exit<90 || (ground(course[b])>floorH && exit<550))){
      exit+=dist(course[b],course[b+1]);b++;
    }
    const span=course.slice(a,b+1);
    if(span.length<3)return course;
    const lakeA=wet(span[0]),lakeB=wet(span.at(-1));
    if(lakeA && lakeB || !lakeA && !lakeB && span.some(wet))return course;
    const level=(lakeA||lakeB)?ground(lakeA?span[0]:span.at(-1)):undefined;
    const path=valleyPath(span,false,level,200);
    if(!path)return course;
    const nearOriginal=p=>original.some(q=>dist(p,q)<=200);
    let result=course,best=score;
    for(const shape of [roundedPath(path),path]){
      const candidate=renderLine(shape);
      candidate[0]=span[0];candidate[candidate.length-1]=span.at(-1);
      if(!candidate.every(nearOriginal) || span.some(p=>candidate.every(q=>dist(p,q)>200)))continue;
      if(!staysOnShore(candidate,level,lakeA,lakeB))continue;
      const trial=course.slice(0,a).concat(candidate,course.slice(b+1)), check=profile(trial,ground);
      if(check.maxRise<best.maxRise-.06 && check.ascent<=best.ascent){result=trial;best=check;}
    }
    return result;
  }
  const sorted=[...pins].sort((a,b)=>a-b), output=[line[0]];
  for(let k=1;k<sorted.length;k++) {
    const part=line.slice(sorted[k-1],sorted[k]+1);
    const dry=[];
    for(let j=0;j<part.length;) {
      if(wet(part[j])){dry.push(part[j++]);continue;}
      const begin=j;
      while(j<part.length && !wet(part[j]))j++;
      if(begin>0 && j<part.length && Math.abs(ground(part[begin-1])-ground(part[j]))<.03){
        const crossing=part.slice(begin-1,j+1);
        if(profile(crossing,ground).maxRise>1){
          const path=valleyPath(crossing,true);
          if(path && path.every((b,i)=>{
            if(!i)return true;
            const a=path[i-1],steps=Math.ceil(dist(a,b)/.5);
            for(let k=1;k<=steps;k++)if(!wet(mix(a,b,k/steps)))return false;
            return true;
          })){
            const lakeLine=renderLine(path);
            if(lakeLine.every(wet)){dry.push(...lakeLine.slice(1,-1));continue;}
          }
        }
      }
      dry.push(...fitDry(part.slice(begin,j)));
    }
    output.push(...broadPass(fitLakeExits(dry),part).slice(1));
  }
  return output;
}
