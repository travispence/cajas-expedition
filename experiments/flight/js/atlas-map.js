import { GRID, lakeName } from './atlas-progress.js';
import { sites, atlasRoutes } from './atlas-stories.js';
import { clamp } from './motion.js';

const gold='#ffda87', ink='#102e2d', cream='#fff1ca';
const metres = n => n >= 1000 ? n/1000+' km' : n+' m';
const sheet = (w,h=w) => {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas;
};

// Bake two editions from the same fitted surface. The uncharted sheet has
// only contour lines and hillshade. Explored ground picks up water and colour.
function relief(world) {
  const w=GRID*6, h=Math.round(w*world.depth/world.width);
  const under=sheet(w,h), land=sheet(w,h);
  const cold=under.getContext('2d'), warm=land.getContext('2d');
  const fog=cold.createImageData(w,h), clear=warm.createImageData(w,h);
  const sx=world.width/w,sz=world.depth/h;
  const field=new Float32Array((w+2)*(h+2));
  for(let y=0;y<=h+1;y++)for(let x=0;x<=w+1;x++){
    const u=(world.centerX??0)+(x-.5)*sx-world.width/2,v=(y-.5)*sz-world.depth/2;
    field[y*(w+2)+x]=world.sampleBase(u,v)+world.baseElevation;
  }
  let seed=4172;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y+1)*(w+2)+x+1, height=field[i];
    const dx=(field[i+1]-field[i-1])/(2*sx), dz=(field[i+w+2]-field[i-w-2])/(2*sz);
    const light=(.52*dx+.62*dz+.62)/Math.sqrt(1+dx*dx+dz*dz);
    const step=Math.max(2,Math.sqrt(dx*dx+dz*dz)*sx);
    const contour=clamp(1.2-Math.abs((height+50)%100-50)/step,0,1);
    const t=clamp((height-3500)/850,0,1);
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain=(seed/4294967296-.5)*12;
    const shade=light*19+contour*23+grain;
    const sun=light*64-contour*28+grain;
    const k=4*(y*w+x);
    fog.data[k]=11+shade; fog.data[k+1]=38+shade; fog.data[k+2]=38+shade*.92;
    clear.data[k]=64+98*t+sun; clear.data[k+1]=103+27*t+sun; clear.data[k+2]=74+8*t+sun*.75;
    fog.data[k+3]=clear.data[k+3]=255;
  }
  cold.putImageData(fog,0,0);
  warm.putImageData(clear,0,0);
  warm.beginPath();
  for(const {line} of world.field.rivers){
    for(let i=0;i<line.length;i++){
      const x=w*.5+(line[i][0]-(world.centerX??0))/sx, y=h*.5+line[i][1]/sz;
      if(i)warm.lineTo(x,y);else warm.moveTo(x,y);
    }
  }
  warm.strokeStyle='#a2e2d1';warm.lineWidth=1.25;warm.stroke();
  warm.fillStyle='#197784';warm.strokeStyle='#c4efe0';warm.lineWidth=1.7;
  for(const lake of world.lakes){
    warm.beginPath();
    for(const ring of [lake.outline,...(lake.islands??[])]){
      ring.forEach(([u,v],i)=>{
        const x=u*w/(world.meta.nx-1),y=(1-v/(world.meta.ny-1))*h;
        if(i)warm.lineTo(x,y);else warm.moveTo(x,y);
      });
      warm.closePath();
    }
    warm.fill('evenodd');warm.stroke();
  }
  return {under,land};
}

// Soft ink edges hide the coarse persistence grid without changing which
// lakes count. The mask is rebuilt on opening the atlas, never in flight.
function expose(land,progress) {
  const w=land.width, h=land.height;
  const dots=sheet(progress.columns,GRID), mask=dots.getContext('2d');
  mask.fillStyle=gold;
  for(let i=0;i<progress.columns*GRID;i++)if(progress.visible(i))mask.fillRect(i%progress.columns,Math.floor(i/progress.columns),1,1);
  const out=sheet(w,h),ctx=out.getContext('2d');
  ctx.save();ctx.filter='blur(5px)';ctx.drawImage(dots,0,0,w,h);ctx.restore();
  ctx.globalCompositeOperation='source-in';ctx.drawImage(land,0,0);
  return out;
}

function disc(ctx,x,y,r,fill,stroke,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}

function rose(ctx,x,y) {
  ctx.save();ctx.translate(x,y);
  ctx.textAlign='center';ctx.font='bold 12px Georgia,serif';ctx.fillStyle=cream;
  ctx.fillText('N',0,-24);
  disc(ctx,0,0,14,ink+'ab',cream);
  for(let i=0;i<8;i++){
    ctx.rotate(Math.PI/4);
    const span=i%2?20:10;
    for(const s of [-1,1]){
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-span);ctx.lineTo(s*3,-3);
      ctx.fillStyle=s>0?'#be8240':cream;ctx.fill();
    }
  }
  ctx.restore();
}

function route(ctx,lines,project) {
  ctx.beginPath();
  for(const line of lines)line.forEach(([x,z],i)=>{
    const [u,v]=project({x,z});
    if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v);
  });
  ctx.lineWidth=5;ctx.strokeStyle='#242d22';ctx.stroke();
  ctx.lineWidth=2.3;ctx.strokeStyle=gold;ctx.stroke();
}

export function createAtlasMap(canvas,world,progress,pilot,routes,select) {
  const ctx=canvas.getContext('2d');
  let base, known, revision=-1, selected, tracked, all=false, reveal;
  const bySize=[...progress.water].sort((a,b)=>b.lake.area-a.lake.area);
  let w,h,unit,zoom=1,centerX=0,centerZ=0;
  let marks=[],lakes=[],labels=[],frame;
  let pocketRevision=-1, lastDraw=-Infinity;
  const coverage=sheet(progress.columns,GRID);
  const pt=p=>[w/2+(p.x-centerX)*unit,h/2+(p.z-centerZ)*unit];
  // Crop both cached relief layers around the moving player, then composite
  // just the small glass. The large atlas can stay closed during a flight.
  function pocket(glass,goal,t) {
    if(t-lastDraw<.1 && progress.revision===pocketRevision)return;
    lastDraw=t;
    base??=relief(world);
    if(pocketRevision!==progress.revision){
      const paint=coverage.getContext('2d');
      const cells=paint.createImageData(progress.columns,GRID);
      for(let i=0;i<progress.columns*GRID;i++)if(progress.visible(i))cells.data[i*4+3]=255;
      paint.putImageData(cells,0,0);
      pocketRevision=progress.revision;
    }
    const g=glass.getContext('2d');
    const radius=glass.width/2;
    const scale=radius/(pilot.mode==='flight'?2380:1510);
    const dx=goal.x-pilot.x,dz=goal.z-pilot.z;
    const turn=Math.atan2(dz,dx);
    const dist=Math.min(radius-18,Math.hypot(dx,dz)*scale);
    const bounds=[radius-(pilot.x-(world.centerX??0)+world.width/2)*scale,radius-(pilot.z+world.depth/2)*scale,
      world.width*scale,world.depth*scale];
    g.clearRect(0,0,glass.width,glass.height);
    g.save();
    g.drawImage(base.land,...bounds);
    g.globalCompositeOperation='destination-in';g.drawImage(coverage,...bounds);
    g.globalCompositeOperation='destination-over';g.drawImage(base.under,...bounds);
    g.fillStyle=ink;g.fillRect(0,0,glass.width,glass.height);
    g.restore();
    g.save();
    g.translate(radius,radius);
    g.fillStyle=cream;g.textAlign='center';g.font='bold 20px Georgia,serif';g.fillText('N',0,24-radius);
    for(let j=0;j<32;j++){
      g.rotate(Math.PI/16);
      g.fillRect(-1,radius-10,2,j%4?6:11);
    }
    g.save();g.rotate(turn);
    g.beginPath();g.moveTo(10,0);g.lineTo(dist,0);g.strokeStyle=ink;g.lineWidth=4;g.stroke();
    g.setLineDash([6,6]);g.lineWidth=2;g.strokeStyle=gold;g.stroke();
    disc(g,dist,0,10,gold,ink,3);
    g.restore();
    g.rotate(pilot.heading);
    g.beginPath();g.moveTo(0,-19);g.lineTo(11,14);g.lineTo(0,9);g.lineTo(-11,14);g.closePath();
    g.fillStyle=cream;g.strokeStyle=ink;g.lineWidth=4;g.stroke();g.fill();
    g.restore();
  }
  function constrain(){
    unit=Math.min(w/world.width,h/world.depth)*zoom;
    const limitX=Math.max(0,(world.width-w/unit)/2),limitZ=Math.max(0,(world.depth-h/unit)/2);
    centerX=clamp(centerX,(world.centerX??0)-limitX,(world.centerX??0)+limitX);
    centerZ=clamp(centerZ,-limitZ,limitZ);
  }
  function terrain(){
    base??=relief(world);
    if(revision!==progress.revision){known=expose(base.land,progress);revision=progress.revision;}
  }
  // Keep the actual previous sheet until the player turns the print over.
  // A circular wipe exposes only the newly charted terrain. Already visited
  // ground and the player's position stay put throughout the transition.
  function beforePrint(site) {
    terrain();
    reveal={site,previous:known};
  }
  function drawSheet(bounds) {
    ctx.drawImage(base.under,...bounds);
    const current=all?base.land:known;
    const now=performance.now();
    if(reveal)reveal.start??=now;
    const t=reveal?(now-reveal.start)/(all?1580:1020):1;
    if(t>=1){reveal=null;ctx.drawImage(current,...bounds);return;}
    ctx.drawImage(reveal.previous,...bounds);
    const [x,y]=pt(reveal.site);
    const edge=all?Math.hypot(Math.max(w-x,x),Math.max(h-y,y)):unit*2650;
    const start=unit*900;
    ctx.save();
    ctx.beginPath();ctx.arc(x,y,start+(edge-start)*(1-(1-t)**2),0,Math.PI*2);
    ctx.clip();
    ctx.drawImage(current,...bounds);
    ctx.lineWidth=4;ctx.strokeStyle=gold;ctx.globalAlpha=1-t;ctx.stroke();
    ctx.restore();
    schedule();
  }
  function redraw() {
    if(!canvas.clientWidth || !selected)return;
    const dpr=Math.min(2,devicePixelRatio||1);
    w=canvas.clientWidth;h=canvas.clientHeight;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.lineCap=ctx.lineJoin='round';
    ctx.fillStyle=ink;ctx.fillRect(0,0,w,h);
    constrain();
    terrain();
    const [left,top]=pt({x:(world.centerX??0)-world.width/2,z:-world.depth/2});
    const sw=unit*world.width,sh=unit*world.depth;
    drawSheet([left,top,sw,sh]);
    ctx.strokeStyle='#c0e4c522';ctx.lineWidth=1;
    ctx.beginPath();
    for(let j=1;j<10;j++){
      ctx.moveTo(left+sw*j/10,top);ctx.lineTo(left+sw*j/10,top+sh);
      ctx.moveTo(left,top+sh*j/10);ctx.lineTo(left+sw,top+sh*j/10);
    }
    ctx.stroke();
    for(const number of atlasRoutes(progress.prints)){
      const entry=routes.etapa.find(r=>r.id==='etapa-route-'+number);
      if(entry)route(ctx,entry.lines,pt);
    }
    const [px,py]=pt(pilot);
    if(tracked){
      ctx.save();ctx.setLineDash([4,6]);ctx.strokeStyle=cream;ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(...pt(tracked));ctx.stroke();ctx.restore();
    }
    const bar=[5000,2000,1000,500,200,100].find(d=>d*unit<Math.min(w*.25,92))||100;
    const bx=16, by=h-18;
    ctx.fillStyle=ink+'df';ctx.fillRect(bx-6,by-23,Math.max(49,bar*unit+14),32);
    ctx.fillStyle=cream;ctx.font='600 11px system-ui';ctx.textAlign='left';
    ctx.fillRect(bx,by,bar*unit,2);ctx.fillText(metres(bar),bx,by-5);
    rose(ctx,33,45);

    // Separate adjacent numbers on phones without shifting their geographic
    // anchors. Player and selected place retain their true positions.
    const small=w<440, r=small?11:14;
    const taken=[[px,py,12,12],[33,40,23,32],[48,h-22,48,18],[w-30,68,26,65]];
    if(selected.lake)taken.push([...pt(selected),11,11]);
    const overlaps=(x,y,a,b)=>taken.some(([u,v,c,d])=>Math.abs(x-u)<a+c && Math.abs(y-v)<b+d);
    marks=[];
    for(const site of sites) {
      const [u,v]=pt(site);
      if(u<0||u>w||v<0||v>h)continue;
      let x=u,y=v;
      const inside=(x,y)=>x>r+3&&y>r+3&&x<w-r-3&&y<h-r-3;
      if(!inside(x,y)||overlaps(x,y,r+2,r+2)){
        outer:for(let n=1;n<=4;n++) for(let i=0;i<12;i++){
          const a=i*Math.PI/6;
          const tx=u+Math.cos(a)*n*(r*2+6),ty=v+Math.sin(a)*n*(r*2+6);
          if(inside(tx,ty)&&!overlaps(tx,ty,r+2,r+2)){x=tx;y=ty;break outer;}
        }
        ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(x,y);ctx.strokeStyle=cream;ctx.lineWidth=1.2;ctx.stroke();
        disc(ctx,u,v,2,cream);
      }
      taken.push([x,y,r+3,r+3]);marks.push({x,y,site});
    }
    labels=[];
    const label=(s,x,y,r,target)=>{
      const active=target===selected;
      ctx.font=active?'bold 15px Georgia,serif':'italic 13px Georgia,serif';
      const half=ctx.measureText(s).width*.5+7;
      for(const [dx,dy] of [[0,r+14],[0,-r-14],[r+half+3,0],[-r-half-3,0]]){
        const xx=x+dx,yy=y+dy;
        if(xx-half<3||xx+half>w-3||yy<12||yy>h-12||overlaps(xx,yy,half,10))continue;
        ctx.fillStyle=active?ink:'#082527dc';ctx.fillRect(xx-half,yy-11,half*2,22);
        ctx.textAlign='center';ctx.fillStyle=active?gold:'#c6f5f0';ctx.fillText(s,xx,yy+5);
        labels.push({x:xx,y:yy,half,target});
        taken.push([xx,yy,half,12]);return;
      }
    };
    for(const {x,y,site} of marks){
      const active=selected===site, done=progress.prints.has(site.id), ready=progress.visited.has(site.id);
      if(active)disc(ctx,x,y,r+4,'#2338298c',gold,1.4);
      disc(ctx,x,y,r,done?'#9e462d':ready?gold:ink,active?gold:cream,1.6);
      ctx.fillStyle=ready&&!done?ink:cream;
      ctx.textAlign='center';ctx.font='bold '+(small?12:15)+'px Georgia,serif';
      ctx.fillText(sites.indexOf(site)+1,x,y+(small?4:5));
      if(done)disc(ctx,x+r*.7,y-r*.7,3.5,gold,ink);
    }
    const active=marks.find(m=>m.site===selected);
    if(active)label(selected.name,active.x,active.y,r+3,selected);
    if(selected.lake){
      const [x,y]=pt(selected);
      disc(ctx,x,y,10,'#f4ffce44',gold,2);
      label(selected.charted||all?lakeName(selected.lake)||selected.nickname||'Unnamed lake':'Mystery lake',x,y,12,selected);
    }
    lakes=[];
    for(const pool of bySize){
      if(!pool.nickname || pool===selected)continue;
      const [x,y]=pt(pool);
      if(x<0||x>w||y<0||y>h)continue;
      disc(ctx,x,y,4.5,gold,ink,1.5);
      label('✦ '+pool.nickname,x,y,6,pool);
    }
    for(const pool of bySize){
      if(!(pool.charted||all))continue;
      const [x,y]=pt(pool);
      if(x<0||x>w||y<0||y>h)continue;
      lakes.push({x,y,site:pool});
      if(lakeName(pool.lake) && pool!==selected && !reveal && (pool.lake.area*unit*unit>110 || zoom>2.3)) {
        if(!sites.some(s=>s.lakeId===pool.lake.sourceId && (s===selected||!pool.charted)))label(pool.lake.name,x,y,5,pool);
      }
    }
    ctx.save();ctx.translate(px,py);ctx.rotate(pilot.heading);
    ctx.fillStyle='#ffdf9088';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,24,-2.08,-1.06);ctx.fill();
    ctx.strokeStyle=ink;ctx.fillStyle='#fff';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7,8);ctx.lineTo(0,5);ctx.lineTo(-7,8);ctx.closePath();ctx.stroke();ctx.fill();
    ctx.restore();
  }
  function schedule() {
    if(!frame)frame=requestAnimationFrame(()=>{frame=null;redraw();});
  }
  function show(item,pin,openAll,recenter=false) {
    if(reveal && reveal.site!==item)reveal=null;
    if(reveal && openAll)zoom=1;
    // Frame a search with both ends visible. On arrival, move closer so
    // small lakes show their distinctive shorelines and island rings.
    if(recenter && item.lake){
      if(item.charted || openAll){
        centerX=item.x;centerZ=item.z;zoom=4.5;
      }else{
        centerX=(pilot.x+item.x)/2;centerZ=(pilot.z+item.z)/2;
        const span=Math.max(Math.abs(pilot.x-item.x),Math.abs(pilot.z-item.z));
        zoom=clamp(Math.min(world.width,world.depth)/(span*1.6+1800),1,3.8);
      }
    }else if(recenter && selected?.lake)zoom=1;
    else if(recenter && zoom>1){centerX=item.x;centerZ=item.z;}
    selected=item;tracked=pin;all=openAll;
    redraw();
  }
  function magnify(factor,x=w/2,y=h/2) {
    const prev=unit;
    zoom=clamp(zoom*factor,1,6);
    unit=zoom*Math.min(w/world.width,h/world.depth);
    centerX+=(x-w/2)*(1/prev-1/unit);centerZ+=(y-h/2)*(1/prev-1/unit);
    constrain();schedule();
  }
  function reset() {centerX=centerZ=0;zoom=1;schedule();}
  function pick(x,y,range=22) {
    // Labels often sit farther from a tiny lake than its picking radius.
    for(const label of labels)if(Math.abs(label.x-x)<=label.half && Math.abs(label.y-y)<=11)return label.target;
    let target=null;
    for(const list of [marks,lakes]){
      for(const mark of list){
        const d=Math.hypot(mark.x-x,mark.y-y);
        if(d<range){range=d;target=mark.site;}
      }
      if(target)return target;
      range=14;
    }
  }
  const contacts=new Map();
  let origin;
  const local=e=>{
    const r=canvas.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  };
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const {x,y}=local(e);
    magnify(Math.exp(-clamp(e.deltaY,-120,120)*.003),x,y);
  },{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0 || contacts.size>1)return;
    canvas.setPointerCapture(e.pointerId);
    const p=local(e);
    contacts.set(e.pointerId,p);
    origin=contacts.size===1?p:null;
  });
  canvas.addEventListener('pointermove',e=>{
    const old=contacts.get(e.pointerId),p=local(e);
    if(!old){canvas.style.cursor=pick(p.x,p.y)?'pointer':zoom>1?'grab':'default';return;}
    if(origin && Math.hypot(p.x-origin.x,p.y-origin.y)>6)origin=null;
    if(contacts.size===2){
      const other=[...contacts.values()].find(q=>q!==old);
      const span=q=>Math.hypot(q.x-other.x,q.y-other.y);
      if(span(old)>3)magnify(span(p)/span(old),(p.x+other.x)/2,(p.y+other.y)/2);
    }else if(!origin){
      centerX-=(p.x-old.x)/unit;centerZ-=(p.y-old.y)/unit;constrain();schedule();
    }
    contacts.set(e.pointerId,p);
  });
  canvas.addEventListener('pointerup',e=>{
    if(contacts.has(e.pointerId) && origin){
      const p=local(e), hit=pick(p.x,p.y);
      if(hit && Math.hypot(p.x-origin.x,p.y-origin.y)<8)select(hit);
    }
    contacts.delete(e.pointerId);origin=null;
  });
  canvas.addEventListener('lostpointercapture',e=>{contacts.delete(e.pointerId);origin=null;});
  new ResizeObserver(schedule).observe(canvas);
  return {show,magnify,reset,pocket,beforePrint};
}
