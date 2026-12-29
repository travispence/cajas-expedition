// The journal follows the same IDs as the camera and saved notebook pages.
// Library previews stay in My records but never inflate the Cajas checklist.
import {birdGuide, birdById} from './avifauna/guide.js';
import {clueFor} from './avifauna/journal.js';
import {journalPlants,illincochaPlants} from '../botanical/plants.js';
import {FAUNA} from './fauna/species.js';
import {fish} from './fishing/round.js';
import {lakeAnimals,lakePlants} from './llaviucu/lake-guide.js';
import {llaviucuPlants} from './llaviucu/flora-list.js';
import {valleyAnimals} from './llaviucu/fauna-list.js';

const animalClues = [
  ['rabbit','Ears above the grass','Scan the short grass in the Toreadora meadow for a pair of ears. Keep still when they turn.'],
  ['deer','A pause in the meadow','Watch the edge of the Toreadora meadow. Look for a head rising above the grass between bites.'],
  ['horse','A dark mane','In Wildlife, try placing a grazing animal with a flowing mane. Frame its whole profile.'],
  ['llama','Above the herd','Look across the pasture for a long neck and two curved ears. Try the Wildlife tool to place a herd.'],
  ['bear','A broken rosette','Watch the tall flower spikes for a dark visitor with a pale face. Look for a split rosette nearby.'],
  ['red-dragonfly','Four glass wings','Try Reed patrol. Follow the red streak over the reeds and save a catch photo.'],
  ['rainbow-trout','A stripe of pink','Try catch and release. Save a photo when you see a bright stripe along the flank.'],
  ['brown-trout','Spots like embers','Look for red spots on golden flanks during catch and release. Save a photo before release.'],
  ['prenadilla','Among the stones','After the first release, time a photo of the dark fish among the rocks.'],
];
const waterLife = {
  'red-dragonfly':{name:'Red dragonfly',notes:'In Reed patrol, watch the four wings as the red body changes direction.'},
  ...Object.fromEntries(Object.values(fish).map(f=>[f.id,f])),
};
const fishMarks = {
  'rainbow-trout':'Look for the pink band and small dark spots on the flanks in the catch illustration.',
  'brown-trout':'Look for red and dark spots on the golden sides of the fish in the catch illustration.',
  prenadilla:'In the underwater portrait, look for the broad head and the fins spread over the stones.',
};

function cell(sheet,index,rows=3) {
  const row=Math.floor(index/3),col=index%3;
  // Painted plates have slightly different page breaks between rows.
  const cuts=sheet==='plants1' ? [0,416/1254,808/1254,1] :
    sheet==='plants2' ? [0,410/1254,827/1254,1] : null;
  const t=cuts?.[row]??row/rows;
  const bottom=cuts?.[row+1]??(row+1)/rows;
  return {name:sheet,l:col/3,t,width:1/3,height:bottom-t};
}

export const animals=animalClues.map(([id,title,hint],index)=>{
  const source=FAUNA[id]??waterLife[id];
  return {id,title,hint,name:source.name,local:source.local,latin:source.latin,
    notes:source.notes??fishMarks[id],area:cell('animals',index),group:'animals',mammal:!!FAUNA[id],
    habitat:FAUNA[id]?'Páramo grassland':id==='red-dragonfly'?'Reed bed':'Catch and release'};
});

animals.push({
  id:'hyalella-cajasi',name:'Cajas amphipod',latin:'Hyalella cajasi',group:'animals',
  habitat:'Illincocha shallows',illincocha:'shallows',behaviors:['Clinging','Swimming'],
  area:{name:'hyalella-cajasi',l:0,t:0,width:1,height:1},
  title:'A comma in the current',
  hint:'Look beneath the watermilfoil at Illincocha. Magnify a curved, dark speck until you can see moving legs.',
  notes:'This freshwater crustacean has a dark, curved body and two pairs of antennae. The upper pair is shorter. Males can reach 9 mm.',
},...valleyAnimals,...lakeAnimals);

// Same order as the botanical walk, followed by the forest, wetland and
// bird-habitat models. Keep the field marks for the unlocked page.
const plantTitles=[
  'A woolly tower','Orange cones','Violet spires','A fan of blue','A silver star','Golden globes',
  'A spiral of pink','Berries and bells','A spray of yellow','Hanging lanterns','Paper bark','A pink brush',
  'Blossoms on canes','Tiny urns','A cluster of clouds','Buds tipped in red','Lavender cups','A pink rosette',
  'Leaves like hearts','Blue spires','A tightly wound frond','Thorns and tassels','A living cushion',
  'Forked red tips','Tubes of scarlet','A string of salmon bells','A white canopy','Narrow paired leaves','Fruit among thorns',
];
// These shrubs grow as part of an existing bird watch. The world checks
// the plant at the actual perch before the camera opens.
const shrubs={
  'fuchsia-vulcanica':['sword-billed-hummingbird','Follow a long bill to the hanging red tubes at the forest edge.'],
  'ribes-lehmannii':['black-tailed-trainbearer','Look below a hovering bird for short strings of pink bells.'],
  'viburnum-triphyllum':['azaras-spinetail','Look beneath a small, long-tailed bird for a low crown of pale flowers.'],
  'miconia-salicifolia':['cinereous-conebill','Above 3,400 m, check the branch below a small bird for pairs of slender leaves.'],
  'hesperomeles-obtusifolia':['brown-backed-chat-tyrant','Look along a high lookout branch for tiny fruits between the thorns.'],
};
export const plants=journalPlants.map((plant,i)=>{
  if (plant.llaviucu) {
    const n=llaviucuPlants.indexOf(plant);
    return {...plant,id:'plant:'+plant.id,notes:plant.mark,group:'plants',
      habitat:plant.kind==='wetland'?'Llaviucu marsh':plant.kind==='epiphyte'?'Forest canopy':'Llaviucu valley',
      area:cell('llaviucu-plants'+(1+Math.floor(n/12)),n%12,4)};
  }
  if (plant.illincocha) return {...plant,id:'plant:'+plant.id,notes:plant.mark,group:'plants',
    habitat:'Illincocha',area:cell('illincocha-plants',illincochaPlants.indexOf(plant),1)};
  const stop=Number.isFinite(plant.metres);
  const habitat=stop?'Ruta 1':i<22?'Montane forest':i<24?'High wetland':i<26?'Flowering shrubs':'Fruiting shrubs';
  const hint=stop?'On the Botanical walk, look at stop '+(i+1)+', '+plant.metres+' m from the start of Ruta 1.':
    i<22?'Explore the forest on the Llaviucu descent. Check the leafy edges of the trail.':
    i<24?'Search close to the ground among the cushions in a high wetland.':shrubs[plant.id][1];
  return {id:'plant:'+plant.id,name:plant.name,local:plant.local,notes:plant.mark,habitat,
    title:plantTitles[i],hint,group:'plants',stop:stop?plant.id:null,shrubWatch:shrubs[plant.id]?.[0],
    area:i<18?cell(i<9?'plants1':'plants2',i%9):cell('plants3',i-18,4)};
});

plants.push(...lakePlants);
export const groups={birds:birdGuide,animals,plants};
export const groupNames={birds:'Birds',animals:'Animals',plants:'Plants'};
export const species=new Map(Object.values(groups).flat().map(entry=>[entry.id,entry]));
export const category=id=>birdById.has(id)?'birds':species.get(id)?.group;
export const fieldClue=entry=>entry.number?clueFor(entry):entry;
export function progress(records) {
  const counts={birds:0,animals:0,plants:0,total:0};
  for (const id of records.keys()) {
    const group=category(id);
    if (group) {counts[group]++;counts.total++;}
  }
  return counts;
}

// All four ways of taking a photo use the same committed discoveries.
// Finishing a section is celebrated only on the exposure that completes it.
export function photoReward(added,known) {
  const finds=added.filter(id=>species.has(id));
  const counts=progress(known);
  const total=counts.total, tally=total+' / '+species.size+' found';
  const finished=[...new Set(finds.map(category))].filter(key=>counts[key]===groups[key].length);
  const stage=!finds.length?'':total===species.size?'Life list complete':
    finished.length?finished.map(key=>groupNames[key]).join(' & ')+' complete':
    finds.length>1?finds.length+' new field records':'New field record';
  return {finds,total,stage,tally,message:stage?stage+' · '+tally:''};
}

// Heard birds and nearby subjects are leads, never awarded discoveries.
export function nextFind(records,hearings,nearby,after,{mammals=true}={}) {
  const group=category(after);
  const remaining=entry=>entry && (mammals || !entry.mammal) && entry.id!==after && !records.has(entry.id);
  const same=groups[group]??[];
  const current=species.get(after);
  const index=same.indexOf(current);
  const local=nearby.filter(remaining);
  return (group!=='animals' && group!=='plants' && (
    local.find(entry=>hearings.has(entry.id)) ||
    [...hearings.keys()].map(id=>birdById.get(id)).find(remaining) ||
    local.find(entry=>entry.zone===current?.zone) || local[0]
  )) || same.slice(index+1).find(remaining) || same.find(remaining) ||
    local[0] || [...species.values()].find(remaining);
}
