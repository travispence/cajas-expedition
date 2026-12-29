// Only a saved photograph earns a full journal page.
// Keep the first audible recording, including its actual location in the game.
import { birdById, birdGuide, regionAt } from './guide.js';
import { clues } from './clues.js';
import { stops, birdStops } from '../illincocha/site.js';
import { studySites } from './study-sites.js';
import { valleyStop } from '../llaviucu/records.js';
import { areaOf, visits } from '../llaviucu/site.js';

const heardKey='cajas.bird-hearings.1';
export function loadHearings(storage) {
  const entries=new Map();
  try {
    const rows=JSON.parse((storage??localStorage).getItem(heardKey)??'[]');
    if (Array.isArray(rows)) for (const row of rows) {
      if (birdById.has(row?.id) && typeof row.file==='string' && row.file && Number.isFinite(row.at)) entries.set(row.id,row);
    }
  } catch { /* A notebook without storage can still be browsed. */ }
  return entries;
}
export function rememberHearing(heard,event,storage) {
  if (!birdById.has(event?.id) || heard.has(event.id) || !Number.isFinite(event.at) ||
      typeof event.file!=='string' || !event.file) return false;
  heard.set(event.id,event);
  try {
    // Merge with a second game window, retaining its first encounter too.
    const saved=loadHearings(storage);
    for (const [id,row] of heard) {
      const prior=saved.get(id);
      if (!prior || row.at<prior.at) saved.set(id,row);
      else heard.set(id,prior);
    }
    (storage??localStorage).setItem(heardKey,JSON.stringify([...saved.values()]));
  } catch { /* Keep session-only access when browser storage is unavailable. */ }
  return true;
}

export function clueFor(bird) {
  const [title,hint]=clues[bird.number];
  return {title,hint};
}
export function discovery(bird,pages,hearings) {
  if (pages.has(bird.id)) return 'recorded';
  return hearings.has(bird.id)?'heard':'unknown';
}
export function indexName(bird,state) {
  return isMystery(state) ? (bird.number?clueFor(bird).title:bird.title) : bird.name;
}
export function isMystery(state) {return state==='heard' || state==='unknown';}

export function valleyAt(point,world,place) {
  const {x,z}=point,region=regionAt(x,z);
  const elevation=Math.round(world.baseElevation+(world.sampleWaterLevel(x,z)??world.sampleHeight(x,z)));
  const name=world.valleyForest && areaOf(x,z);
  if(name){
    const bank=name==='Laguna Llaviucu';
    const scrub=name.includes('pasture') || name.includes('Cervecería') || name.includes('Stream');
    const habitat=bank?'Lakeshore and marsh':scrub?'Pasture and regrowth':'Upper montane forest';
    const plates=bank?(z<4650 && x>11600?[48,115,132,122,104]:[4,5,17,63,104]):
      scrub?[70,94,140,123,48]:[63,62,104,17,115];
    return {valley:'Llaviucu',region:'Llaviucu',forest:true,elevation,title:name,habitat,plates};
  }
  const forest=region==='Llaviucu' || (!region && (elevation<3400 || world.vegetation?.habitat(x,z)?.forestBelt==='montane'));
  const ruta7=place?.startsWith('Ruta 7');
  const valley=region || (ruta7 ? 'Ruta 7' : place?.startsWith('Near ') ? place.slice(5):'Cajas');
  return {valley,forest,elevation,region,
    title:region?'Laguna '+region:ruta7?'Ruta 7 · Llaviucu':valley==='Cajas'?'Parque Nacional Cajas':place,
    habitat:region==='Illincocha'?'Lakeshore and quinua woodland':forest?'Montane forest':'High páramo'};
}

// Five nearby plates anchor a spread. Keep personally photographed or
// heard species near the front when returning from a walk in that valley.
export function valleyBirds(context,pages,heard,latest) {
  const {valley,forest,region}=context;
  const preferred=context.plates??(region==='Illincocha'?[121,60,73,120,41]:region==='Llaviucu'?[4,17,104,63,5]:region==='Toreadora'?[2,67,81,57,13]:
    forest?[24,25,63,104,110]:[2,67,81,57,13]);
  const close=row=>{
    if (!row) return false;
    const p=row.gamePoint;
    return !!(region && p && regionAt(p.x,p.z)===region || row.place?.includes(valley) ||
      valley==='Llaviucu' && row.place?.includes('Ruta 7'));
  };
  const recent=[];
  for (const b of birdGuide) {
    const page=pages.get(b.id), row=page?.last??page?.first??heard.get(b.id);
    if (!row || preferred.includes(b.number)) continue;
    if (close(row) || (!region && latest===b.id)) recent.push({b,time:row.takenAt??row.at});
  }
  recent.sort((a,b)=>b.time-a.time);
  const row=preferred.map(n=>birdGuide[n-1]);
  for (const {b} of recent.slice(0,5)) {
    const rank=t=>pages.has(t.id)?2:heard.has(t.id)?1:0;
    // Replace a blank first. Keep recognisable neighbours on each visit.
    const slots=preferred.map((n,i)=>i).filter(i=>preferred.includes(row[i].number));
    slots.sort((a,b)=>rank(row[a])-rank(row[b]) || b-a);
    if (slots.length) row[slots[0]]=b;
  }
  return row;
}

export function localWatchSite(world,bird) {
  const stop=stops[birdStops[bird.id]??bird.illincocha];
  if (world.illincocha && stop) return {x:stop.x,z:stop.z};
  const valley=visits[valleyStop(bird.id)];
  if (world.valleyForest && valley) return {x:valley.x,z:valley.z};
  const cell=studySites[bird.number]?.[0];
  if (cell) return {x:(cell[0]+.5)*150,z:(cell[1]+.5)*150};
  if (bird.id==='turquoise-jay') return world.jayTree;
  if (bird.id==='andean-guan') return world.guanSite?.forks[0]?.rest;
}

export function behaviorList(entry,observed=[]) {
  const typical=entry.behaviors??{
    water:['Swimming','Feeding','In flight'],shore:['On the ground','Feeding','In flight'],
    stream:['Perched','Feeding','In flight'],grass:['On the ground','Feeding','In flight'],
    sky:['Gliding','In flight','Perched'],cliff:['Perched','Gliding','In flight'],
    flowers:['Perched','Feeding','In flight'],
  }[entry.zone]??['Perched','Feeding','In flight'];
  const logged=new Set(observed.filter(Boolean));
  return [...new Set([...typical,...logged])].map(label=>({label,observed:logged.has(label)}));
}

// The color plates are painted in checklist order, with a separate large
// study for the mountain-toucan. Decode only the sheets that come into view.
export function sheetFor(number) {
  if (number===63) return {name:'toucan',row:0,col:0,side:1};
  const i=number-(number>63?2:1);
  return {name:'plate'+(1+Math.floor(i/9)),row:Math.floor(i%9/3),col:i%3,side:3};
}

const paper=new Map();
function loadPaper(name) {
  if (paper.has(name)) {
    const pending=paper.get(name);
    paper.delete(name);paper.set(name,pending);
    return pending;
  }
  const img=new Image();
  img.src=new URL('../../data/avifauna/'+name+'.webp',import.meta.url).href;
  const pending=img.decode().then(()=>img);
  paper.set(name,pending);
  if (paper.size>7) paper.delete(paper.keys().next().value);
  return pending;
}

export function illustrationArea(bird) {
  if (bird.area) return bird.area;
  const {name,row,col,side}=sheetFor(bird.number);
  return {name,l:col/side,t:row/side,width:1/side,height:1/side};
}

// Paper on the bird sheets is white. The other sheets have real alpha.
// Flood only the surrounding paper so white markings inside stay in silhouette.
function silhouette(data,w,h,paper) {
  if (paper) {
    const stack=new Int32Array(w*h);
    let end=0;
    function clear(i) {
      const k=4*i;
      if (data[k+3] && Math.min(data[k],data[k+1],data[k+2])>235) {
        stack[end++]=i;
        data[k+3]=0;
      }
    }
    for (let x=0;x<w;x++) {clear(x);clear(w*(h-1)+x);}
    for (let y=0;y<h;y++) {clear(y*w);clear(y*w+w-1);}
    while (end) {
      const i=stack[--end];
      if (i%w) clear(i-1);
      if (i%w<w-1) clear(i+1);
      if (i>=w) clear(i-w);
      if (i<w*(h-1)) clear(i+w);
    }
  }
  for (let k=0;k<data.length;k+=4) {
    data[k]=39;data[k+1]=67;data[k+2]=56;
    if (data[k+3]<42) data[k+3]=0;
  }
}
// A call earns a pencil study, preserving the first audible phrase.
function pencil(context,width,height) {
  const pixels=context.getImageData(0,0,width,height), {data}=pixels;
  const gray=new Uint8Array(width*height);
  for(let i=0;i<gray.length;i++){
    const k=i*4;
    gray[i]=255-((255-(data[k]*.25+data[k+1]*.61+data[k+2]*.14))*data[k+3]/255);
  }
  const step=Math.max(1,Math.round(width/350));
  for(let i=0;i<gray.length;i++){
    const k=i*4, x=i%width, y=Math.floor(i/width), val=gray[i];
    let lead=0;
    if (x>=step && x<width-step && y>=step && y<height-step) {
      const ix=i+step, iy=i+width*step, jx=i-step, jy=i-width*step;
      const edge=Math.hypot(gray[ix]-gray[jx],gray[iy]-gray[jy]);
      const outline=val<222 && (gray[jx]>238 || gray[jy]>238 || gray[ix]>238 || gray[iy]>238);
      const hatch=((x+2*y)%7)<2?.68:.35;
      lead=.39*(255-val)+Math.min(95,edge*.76)+(255-val)*hatch*.45;
      if (outline) lead=Math.max(128,lead);
    }
    data[k]=45;data[k+1]=43;data[k+2]=36;data[k+3]=Math.min(225,lead);
  }
  context.putImageData(pixels,0,0);
}

export async function paintPlate(canvas,bird,state,drawModel) {
  const {name,l,t,width,height}=illustrationArea(bird);
  const key=canvas.dataset.plate=bird.id+'-'+state;
  canvas.hidden=false;
  const sketch=isMystery(state) || state==='silhouette';
  const ctx=canvas.getContext('2d',{willReadFrequently:sketch});
  try {
    const image=await loadPaper(name);
    if (canvas.dataset.plate!==key || !canvas.isConnected) return;
    const w=width*image.width,h=height*image.height;
    const ratio=(bird.area ? .89:1)*Math.min(canvas.width/w,canvas.height/h);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,l*image.width,t*image.height,w,h,
      (canvas.width-w*ratio)/2,(canvas.height-h*ratio)/2,w*ratio,h*ratio);
  } catch {
    if (canvas.dataset.plate!==key || !canvas.isConnected) return;
    if (bird.number) drawModel?.(canvas,bird.id,{flying:bird.id==='condor'});
    else canvas.hidden=true;
  }
  if (state==='heard') pencil(ctx,canvas.width,canvas.height);
  else if (sketch) {
    const {width:w,height:h}=canvas,frame=ctx.getImageData(0,0,w,h);
    silhouette(frame.data,w,h,!!bird.number);
    ctx.putImageData(frame,0,0);
  }
  canvas.dataset.ready='true';
}

// Close encounters and fishing share the camera's illustrated slip, without
// covering their controls or including any artwork in the saved photograph.
export function showFindStamp(host,entry) {
  host.querySelector(':scope > .find-stamp')?.remove();
  if (!entry) return;
  const paper=document.createElement('span');
  paper.className='find-stamp';
  const plate=document.querySelector('#photo-discovery .discovery-plate').cloneNode(true);
  const [ink,color]=plate.querySelectorAll('canvas');
  ink.removeAttribute('id');
  color.removeAttribute('id');
  ink.hidden=color.hidden=false;
  paper.append(plate);
  host.append(paper);
  // A missing illustration must never turn a successful save into an error.
  void Promise.all([paintPlate(ink,entry,'silhouette'),paintPlate(color,entry,'recorded')])
    .then(()=>{
      if (!paper.isConnected || color.hidden) {paper.remove();return;}
      paper.dataset.painted='true';
      setTimeout(()=>paper.remove(),5200);
    }).catch(()=>paper.remove());
}
