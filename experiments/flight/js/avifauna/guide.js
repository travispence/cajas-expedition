// Stable observation IDs keep previously saved photographs valid across
// taxonomic revisions. Site associations refer to valleys, never to perches.
import { atIllincocha } from '../illincocha/site.js';
import { valleyWeight } from '../llaviucu/birds-evidence.js';
import { inValley } from '../llaviucu/site.js';
import { GUIDE_IDS, SPECIES } from '../birds.js';
import { jayCard } from '../montane/jay-encounter.js';
import { guanCard } from '../montane/guan-encounter.js';
import { ranges } from './ranges.js';

export const condorCard = { id:'condor', name:'Andean condor', local:'Cóndor andino', latin:'Vultur gryphus',
  notes:'Look for the white collar and broad wings. It climbs in rising air above ridges and glides between thermals with few wingbeats.' };
const special = {condor:condorCard,'turquoise-jay':jayCard,'andean-guan':guanCard};
const original = {
  1:'water',2:'water',6:'sky',13:'grass',17:'forest',22:'grass',23:'water',57:'flowers',67:'shore',104:'forest',139:'grass',
};
export const habitats = {
  water:'Open water', shore:'Lake margins', stream:'Running water', grass:'Páramo grassland',
  scrub:'Shrubland', forest:'Montane forest', polylepis:'Polylepis woodland', flowers:'Flowering shrubs',
  sky:'Open sky', cliff:'Rocky slopes',
};
const named = [
  ['Laguna Llaviucu',[2,4,5,18,23]],
  ['Llaviucu forest',[17,62,63,104]], ['Llaviucu valley',[47,43,48]], ['Llaviucu scrub',[70,94,140,123]],
  ['Llaviucu · occasional visitor',[26,28,6]],
  ['Toreadora grassland',[81,101,68,139]], ['Toreadora shrubs',[74,93]], ['Toreadora crags',[12]],
  ['Toreadora sky',[13]], ['Toreadora woodland',[98,86,57]], ['Illincocha',[121,60,41,57,120,73]],
];
// CERO 2026 (5,28,62,103,104), ETAPA accounts (48,101) and a conservative local
// Polylepis belt for 120. The printed ranges remain in the reference data.
const limits = {5:[0,3300],28:[2700,3500],48:[2500,3300],62:[1200,3400],101:[3000,4000],103:[2500,3500],104:[1700,3500],120:[3500,4200]};
const west = new Set([27,30,31,35,38,40,46,49,59,66,83,90,97,105,112,124,129,141]);
const east = new Set([26,28,51,52,56]);
const plate = (n) => n<=32 ? 52 : n<=63 ? 53 : n<=93 ? 54 : n<=123 ? 55 : 56;
export const birdGuide = Object.values(GUIDE_IDS).map((id,index)=>{
  const number=index+1, sp=SPECIES[id] ?? special[id];
  const [historical,lo,hi,codes,abundance]=ranges[number];
  const [min,max]=limits[number]??[lo,hi];
  const zone=sp.zone ?? original[number];
  const sites=named.filter(([,list])=>list.includes(number)).map(([name])=>name);
  const sector=sp.sector ?? (west.has(number)||sp.west ? 'west' : east.has(number)?'east':null);
  const book=number===67?'ETAPA 2012 · '+historical+' (regional match)':historical===sp.latin?'ETAPA 2012':'ETAPA 2012 · '+historical;
  return {id,number,name:sp.name,local:sp.local,latin:sp.latin,notes:sp.notes,length:sp.length??({6:1.2,17:.56,104:.32})[number],
    page:plate(number),book,zone,habitat:habitats[zone],codes:codes.split('|'),min,max,abundance,sector,sites,
    adjusted:!!limits[number],nocturnal:!!sp.nocturnal,months:sp.months};
});
export const birdById = new Map(birdGuide.map(b=>[b.id,b]));
export const birdZones = Object.fromEntries(Object.keys(habitats).map(zone=>[zone,birdGuide.filter(
  b=>b.zone===zone && SPECIES[b.id])]));
// These two woodland generalists were also observed at Llaviucu. Their
// primary atlas sites remain in Polylepis, including the Toreadora record.
const valleyForest=[...birdZones.forest,birdById.get('pearled-treerunner'),birdById.get('white-throated-tyrannulet')];

export function regionAt(x,z){
  if (atIllincocha(x,z)) return 'Illincocha';
  if (Math.hypot((x-10940)*.68,z-4860)<1250) return 'Llaviucu';
  if (Math.hypot(x-2890,z+2260)<1150) return 'Toreadora';
  return '';
}

// A hard exclusion should have a reason we can give the player. The eastern
// and western halves and the size of each site are simulation choices.
export function fitsRange(b,point,period){
  if (!Number.isFinite(point.elevation) || point.elevation<b.min || point.elevation>b.max) return false;
  if (b.sector && b.sector!==(point.x>0?'east':'west')) return false;
  if (b.number===5 && point.region!=='Llaviucu') return false;
  if (b.nocturnal && !period.dusk) return false;
  if (b.months?.length && !b.months.includes(period.month)) return false;
  if (b.id==='teal' && point.lagoon) return false;
  if (b.zone==='flowers') {
    if (point.forest && !b.codes.some(code=>code==='B'||code==='Bq'||code==='Ma')) return false;
    if (!point.forest && !point.scrub && !b.codes.includes('P')) return false;
  }
  return true;
}
export function selectResident(zone,point,period,rng,avoid) {
  const weighted=[];
  let total=0;
  // Extend encounters up the San Antonio trail without changing the
  // canonical atlas grid used to generate the park-wide study sites.
  const valley=point.region==='Llaviucu' || inValley(point.x,point.z);
  for(const b of valley && zone==='forest'?valleyForest:birdZones[zone]){
    if (!fitsRange(b,point,period)) continue;
    // Relative game weights, never probabilities inferred from sighting counts.
    let weight=[.35,.8,1.5,2.25][b.abundance];
    if(valley)weight*=valleyWeight(b.id);
    else if (point.region && b.sites.some(s=>s.includes(point.region))) weight*=3;
    if (b.nocturnal) weight*=5;
    if (avoid?.has(b.id)) weight*=.22;
    weighted.push([b.id,total+=weight]);
  }
  const selected=rng()*total;
  return weighted.find(([,end])=>selected<end)?.[0];
}
