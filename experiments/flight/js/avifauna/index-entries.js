import { birdById, birdGuide } from './guide.js';
import { ranges } from './ranges.js';
import { birdStops } from '../illincocha/site.js';
import { valleySearch } from '../llaviucu/records.js';
import { localWatchSite, clueFor, discovery, isMystery } from './journal.js';

const normalize = value => String(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[^a-z0-9]/g,'');
const siteName=entry=>[birdStops[entry.id] || entry.illincocha ? 'Illincocha Izhincocha' : '',valleySearch(entry.id)].join(' ');
const serial = b=>String(b.number).padStart(3,'0');
const birdSearch = new Map(birdGuide.map(b=>[b.id,normalize([
  serial(b), b.name, b.local, b.latin, ranges[b.number][0], b.habitat, ...b.sites, siteName(b),
].join(' '))]));

// Lookups include historic names so the printed 2012 guide is searchable
// even where the identification on the current notebook page has changed.
export function matchingEntries({pages,mine,query,zone,missing,personal=false,hearings,heardOnly=false,group=birdGuide}) {
  const search=normalize(query);
  const list=mine ? [...pages.values()].sort((a,b)=>(b.last??b.first).takenAt-(a.last??a.first).takenAt) : group;
  return list.filter(entry=>{
    if (!mine && ((zone && (entry.zone??entry.habitat)!==zone) || (missing && pages.has(entry.id)))) return false;
    if (!mine && !entry.number) {
      const text=[entry.title,entry.hint,entry.habitat,siteName(entry)];
      if (pages.has(entry.id)) text.push(entry.name,entry.local,entry.latin);
      return !search || normalize(text.join(' ')).includes(search);
    }
    if (!mine && personal && isMystery(discovery(entry,pages,hearings))) {
      const call=hearings.get(entry.id);
      if (heardOnly && !call) return false;
      return !search || normalize([serial(entry),entry.habitat,...entry.sites,siteName(entry),call?.place,
        clueFor(entry).title,clueFor(entry).hint].join(' ')).includes(search);
    }
    if (heardOnly) return false;
    if (!search || birdSearch.get(entry.id)?.includes(search)) return true;
    const page=pages.get(entry.id);
    return !!page && normalize([page.name,page.latin,page.first.place,page.last?.place,page.featured.place,page.note].join(' ')).includes(search);
  }).map(entry=>birdById.get(entry.id)??entry);
}

const month = ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export function rangeHint(b) {
  const range=b.min>0 ? b.min.toLocaleString('en-US')+'–'+b.max.toLocaleString('en-US')+' m' :
    'up to '+b.max.toLocaleString('en-US')+' m';
  return [b.habitat, range, b.sector && (b.sector==='east'?'eastern slopes':'western slopes'),
    b.nocturnal && 'at dusk', b.months?.length && b.months.map(n=>month[n]).join(', ')].filter(Boolean).join(' · ');
}

export function entryLabel(b) { return b ? 'Nº '+serial(b) : ''; }

// Map only game coordinates. A study cell is an area to try and never
// substitutes for a missing position in an older photograph.
export function notebookPoint(world,bird,shot) {
  const point=shot?.gamePoint ?? (bird && localWatchSite(world,bird));
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z) ||
      Math.abs(point.x-world.centerX)>world.width/2 || Math.abs(point.z)>world.depth/2) return;
  return {x:point.x,z:point.z,photographed:!!shot?.gamePoint && !shot.file,heard:!!shot?.gamePoint && !!shot.file};
}

export function directionTo(point,observer) {
  const dx=point.x-observer.x, dz=point.z-observer.z, distance=Math.hypot(dx,dz);
  if (distance<10) return 'At your position';
  const bearing=Math.round(Math.atan2(dx,-dz)*4/Math.PI);
  const compass=['N','NE','E','SE','S','SW','W','NW'][(bearing+8)%8];
  const length=distance<1000 ? Math.round(distance/10)*10+' m' : (distance/1000).toFixed(1)+' km';
  return length+' '+compass+' of you';
}

// Share the terrain relief and the DEM projection of the exploration map.
// The notebook never updates the walker's position or route selection.
export function drawNotebookMap(canvas,{world,base,observer},point) {
  const ctx=canvas.getContext('2d');
  canvas.width=base.width*2;
  canvas.height=base.height*2;
  ctx.scale(2,2);
  ctx.drawImage(base,0,0);
  const project=p=>[((p.x-world.centerX)/world.width+.5)*base.width,(p.z/world.depth+.5)*base.height];
  const [x,y]=project(point),[ox,oy]=project(observer);
  const circle=(x,y,r,fill,stroke,width)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=fill;ctx.fill();
    ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();
  };
  const ink='#17281e',paper='#fffbe7',gold='#ffca58';
  ctx.lineJoin='round';
  ctx.font='600 20px system-ui';
  ctx.lineWidth=5;ctx.strokeStyle=ink;ctx.fillStyle=paper;
  function label(text,a,b) {
    const left=Math.max(8,Math.min(base.width-ctx.measureText(text).width-8,a));
    const top=Math.max(23,Math.min(base.height-9,b));
    ctx.strokeText(text,left,top); ctx.fillText(text,left,top);
  }
  for (const [name,site] of [['Toreadora',{x:2890,z:-2260}],['Llaviucu',{x:10940,z:4860}]]) {
    const [u,v]=project(site),width=ctx.measureText(name).width;
    const below=[y,oy].some(h=>h<v && v-h<62);
    label(name,u-width/2,v+(below?47:-31));
  }
  const ruler=2000*base.width/world.width;
  ctx.fillStyle='rgba(8,24,17,.8)';ctx.fillRect(12,base.height-41,ruler+85,32);
  ctx.fillStyle=paper;ctx.fillRect(21,base.height-26,ruler,3);
  ctx.fillText('2 km',ruler+31,base.height-18);
  label('↑ N',base.width-54,35);
  circle(ox,oy,7,paper,ink,3);
  const r=point.photographed?13:18;
  circle(x,y,r,'#ffc8471a',ink,7);
  if (!point.photographed) ctx.setLineDash([8,5]);
  circle(x,y,r,'transparent',gold,4);
  ctx.setLineDash([]);
  if (Math.hypot(ox-x,oy-y)>14) circle(x,y,3.5,gold,ink,1);
}
