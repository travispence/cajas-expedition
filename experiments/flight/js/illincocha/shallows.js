import { turn } from './plant-mesh.js';
import { aquaticPatch } from './aquatic.js';
import { matCoverAt } from './milfoil.js';
import { randomSequence } from './site.js';

export const milfoil='myriophyllum-quitense',buttercup='ranunculus-limoselloides';

// Keep the submerged area in the existing lake shader. The small
// patches are distant batches and Canvas, the near ones are individual
// photo subjects. Only one subject at a time needs inspection geometry.
export function waterSprig(type,seed,small=false,inspect=false,margin){
  return aquaticPatch(type===buttercup,seed,small?0:inspect?2:1,margin);
}

export function bedPlan(world,level) {
  const random=randomSequence(1852),beds=[];
  const inside=(x,z,r)=>world.sampleWaterLevel(x,z)===level &&
    world.sampleWaterLevel(x+r,z)===level && world.sampleWaterLevel(x-r,z)===level &&
    world.sampleWaterLevel(x,z+r)===level && world.sampleWaterLevel(x,z-r)===level;
  const place=(x,z,type,detail=false)=>{
    if(!inside(x,z,.43))return;
    beds.push({x,y:level,z,type,angle:random()*turn,size:.78+.49*random(),detail});
  };
  // Two openings in the sedges near the south bank. A close view here
  // still works from the shore without walking into the shallow water.
  for(const [x,z,type] of [[2115.5,-2274.4,buttercup],[2114.1,-2274.2,milfoil],
    [2116.8,-2275.5,milfoil],[2113.2,-2275.6,buttercup],[2117.4,-2275.9,buttercup],
    [2115,-2275.3,milfoil],[2118.6,-2276.8,milfoil],[2112.3,-2276.8,milfoil],
    [2128,-2274,milfoil],[2129.2,-2274.6,buttercup],[2126.7,-2275.1,milfoil]])place(x,z,type,true);
  for(let i=0;i<1280;i++){
    const x=2010+random()*218,z=-2460+random()*233;
    if(!inside(x,z,.6)||matCoverAt(x,z)<.58)continue;
    const shallow=!inside(x,z,7);
    if(!shallow && random()>.43)continue;
    const type=shallow && random()<.41?buttercup:milfoil;
    for(let j=0;j<(shallow?5:3);j++)place(x+random()*2-.92,z+random()*1.1,type);
  }
  return beds;
}
