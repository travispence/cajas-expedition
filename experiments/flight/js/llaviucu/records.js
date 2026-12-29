// Plain data only. The index, notebook and map do not need to build a scene.
import {birdStops,inValley,visits} from './site.js';
import {valleyBirds,valleyBirdNote} from './birds-evidence.js';
import {valleyFlora} from './flora-list.js';
import {valleyAnimals,faunaNotes} from './fauna-list.js';
import {lakeIds,lakeNotes} from './lake-guide.js';

const plants=new Map(valleyFlora.filter(p=>p.kind!=='log').map(p=>['plant:'+p.id,p]));
const stopsById=new Map([
  ...Object.entries(birdStops),
  ...valleyAnimals.map(a=>[a.id,a.llaviucu]),
  ...lakeIds.map(id=>[id,'lake']),
  ...Array.from(plants,([id,p])=>[id,p.llaviucu]),
]);

export const valleyStop=id=>stopsById.get(id);
export function valleySearch(id){
  const key=valleyStop(id);
  if(!key && !valleyBirds.has(id))return '';
  const wood=['shade','log','paca'].includes(key);
  return 'Llaviucu Llaviuco Zorrocucho Zurucucho'+(wood?' Bosque de San Antonio':'');
}

export function valleyNote(id,point){
  if(!point || !inValley(point.x,point.z))return;
  if(Object.hasOwn(lakeNotes,id))return lakeNotes[id];
  if(Object.hasOwn(faunaNotes,id))return faunaNotes[id];
  const record=plants.get(id);
  if(!record)return valleyBirdNote(id);
  const text={
    local:'Recorded in the valley. The position of this individual is simulated.',
    regional:'Reported in the region. Its presence at this spot is inferred from the habitat.',
    inferred:'A study of the growth form. The exact species and its location here are uncertain.',
    simulated:'This example illustrates how an organism might use the habitat.',
  }[record.evidence];
  return [[record.place,text].filter(Boolean).join(' '),...record.source];
}

// Neighbours suggest flowers after hummingbirds, and the same places
// after dark. Never replace the saved location of an actual observation.
const pairs=[
  ['sword-billed-hummingbird','plant:passiflora'],['mountain-toucan','plant:miconia'],
  ['zurucucho-frog','priscula'],['red-bumblebee','tailless-bat'],
  ['brocket','mountain-paca'],['culpeo','mountain-coati'],
  ['plant:bromeliad','plant:orchid'],['plant:potamogeton-paramoanus','daphnia'],
];
export function nextValleyFind(point,pages,heard,after){
  if(!point || !inValley(point.x,point.z))return;
  const paired=pairs.find(pair=>pair.includes(after))?.find(id=>id!==after);
  let best,score=Infinity;
  for(const [id,key] of stopsById){
    if(id===after || pages.has(id))continue;
    if(id===paired)return id;
    const {x,z}=visits[key];
    const distance=Math.hypot(point.x-x,point.z-z)-(heard.has(id)?95:0);
    if(distance<score){best=id;score=distance;}
  }
  return best;
}
