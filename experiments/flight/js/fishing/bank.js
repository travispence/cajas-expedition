import { skipTarget } from '../stone-skipping.js';

// A cast needs more than one wet point. Keep both feeding lanes and the
// returning float in a strip of the same lake, clear of shoreline rocks.
export function fishingBank(world, pilot, afloat=false) {
  if (!afloat && (pilot.mode !== 'walk' || world.sampleWater(pilot.x,pilot.z))) return null;
  if (afloat) pilot={...pilot,y:pilot.level+1.22};
  const target = skipTarget(world,pilot);
  if (!target || (afloat && target.level!==pilot.level)) return null;
  const {dx,dz,level,d} = target;
  // Keep this frame fixed in the lake when the walker or kayak moves on.
  const {x:originX,z:originZ}=pilot;
  const point = (forward,side) => ({
    x:originX + dx*forward - dz*side,
    z:originZ + dz*forward + dx*side,
    y:level,
  });
  function clear(forward,side) {
    const {x,z} = point(forward,side);
    return world.sampleWaterLevel(x,z) === level && world.sampleHeight(x,z) < level+.06;
  }
  const eye = afloat?pilot.level+.94:pilot.y-.12;
  const far = d+3;
  const mid = d+1.5;
  const spread = mid*.36;
  for (let step=0;step<=4;step++) {
    for (let side=-4;side<=4;side++) {
      if (!clear(d+step*.75,spread*side/4)) return null;
    }
  }
  // Come in as close as the fitted bank and the lower edge of the view allow.
  let near=d;
  const limit=Math.max(2.8,(eye-level)/((eye-level)/mid+.14));
  while (near-.5>=limit && [-1,0,1].every(i=>clear(near-.5,i*spread/2))) near-=.5;
  return {point, originX, originZ, eye, level, near, far, mid, spread, heading:pilot.heading,
    pitch:-Math.atan2(eye-level,mid)-.025};
}
