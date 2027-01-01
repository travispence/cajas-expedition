import { vec, ray, offset, plantMesh } from '../illincocha/plant-mesh.js';
import { valleyFlora } from './flora-list.js';
import { canopyTree, fallenLog } from './flora-canopy.js';
import { passionVine, shrub } from './flora-bloom.js';
import { lowPlant } from './flora-floor.js';

export { valleyFlora, llaviucuPlants } from './flora-list.js';

const models = new Map(valleyFlora.map(p=>[p.id,p]));
const golden = 2.399963229728653;

// In local metres. The camera, animals and both renderers use these same
// contact points, even if a plant is culled or changes level of detail.
export function floraAnchors(id) {
  const plant=models.get(id);
  if(!plant)throw new RangeError('Unknown valley plant '+id);
  const {kind,height:h,radius:r}=plant;
  const perches=[],flowers=[],fruit=[],forks=[];
  if(kind==='tree'){
    perches.push(vec(1.22,2.67,.69),vec(-1.28,3.24,.45),vec(.72,3.68,-1.14));
    forks.push(vec(-.42,1.63,.29),vec(.43,2.13,.24),vec(.32,2.84,-.45));
    if(id==='miconia')fruit.push(offset(perches[0],.25,.1,0),offset(perches[1],-.07,.045,0));
    if(id==='vallea')flowers.push(offset(perches[0],.29,-.13,0),offset(perches[1],-.24,-.1,0));
  } else if(id==='passiflora'){
    flowers.push(vec(.55,1.64,.42),vec(-.42,1.53,.38),vec(.14,1.98,.31));
    perches.push(vec(.68,1.39,.25));
  } else if(id==='piper'){
    perches.push(vec(.34,.79,.36));
  } else if(kind==='shrub'){
    for(let j=0;j<7;j++)flowers.push(ray(vec(0,0,0),j*golden+.66,r*(.71-.055*j),h*(.76+.037*j)));
  } else if(id==='bromeliad')flowers.push(vec(.08,.54,.07));
  else if(id==='orchid')for(let i=0;i<5;i++)flowers.push(vec(.14-.046*i,.31+.028*i,.13+.028*(i%2)));
  else if(id==='orthrosanthus-fan')flowers.push(vec(.09,.49,.06),vec(-.055,.38,.09));
  else if(id==='totora'||id==='uncinia')for(let i=0;i<8;i++)flowers.push(ray(vec(0,0,0),i*golden,r*(.75-.08*i),h*(.62+.045*i)));
  return {perches,flowers,fruit,forks};
}

// 0 = silhouette, 1 = walking distance, 2 = close-up, 3 = lens inspection.
// Return fresh geometry to the forest's batch cache. Shared materials only.
export function makeValleyPlant(id,seed=1,detail=1,software=false,woodland=false){
  const contacts=floraAnchors(id),plant=models.get(id);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const m=plantMesh(random);
  if(software&&plant.kind==='tree')m.sprays=[];
  const build=({tree:canopyTree,shrub,vine:passionVine,log:fallenLog})[plant.kind]??lowPlant;
  build(m,plant,contacts,random,detail,software,woodland);
  const geometry=m.geometry();
  if(m.ripe)geometry.userData.ripe=m.ripe;
  if(m.sprays?.length){
    const mask=new Uint8Array(geometry.attributes.position.count);
    const colours=m.sprays[0].c.slice(1,4).map(hex=>[hex>>16,hex>>8&255,hex&255]);
    const tips=m.sprays.map(({p,w,h,a,first,count})=>{
      mask.fill(1,first,first+count);
      const f=Math.max(0,Math.min(1,(p.y-4)/Math.max(1,plant.height-4)));
      const reach=.025*plant.height*(f*f*(3-2*f))**2;
      return {p,w,h,a,reach,seed:Math.floor(13*Math.abs(a))%6};
    });
    geometry.userData.sprays={mask,colours,tips};
  }
  return {geometry,...contacts};
}
