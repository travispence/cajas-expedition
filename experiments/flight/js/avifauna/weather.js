// A storm is a local event. The eye may be above a bank of cloud while
// the duck below it is still in rain. Nothing here changes an observation
// point, adds a sighting or advances the population's random sequence.
import {groundWeather} from '../habitat-cycle.js';
import {FLOW} from '../weather-field.js';
import {gravityAt} from '../hydrology/surface.js';
import {gustAt} from '../landscape-weather.js';
import {matCoverAt,matShelter} from '../illincocha/milfoil.js';

const ramp=n=>{const t=Math.min(1,Math.max(0,n));return t*t*(3-2*t);};
export const leeAt=(x,z)=>matShelter(matCoverAt(x,z),matCoverAt(x-1.42*FLOW.x,z-1.42*FLOW.z));

export function squallAt(world,b){
  const sky=world.livingSky;
  if(!sky)return 0;
  const air=groundWeather(sky,b);
  // A few authored visits specify just a cover fraction. Where rain is
  // available, dry overcast alone should never send all the birds away.
  if(air.rain==null && air.hail==null)return air.cover??0;
  const rain=air.rain??0,hail=air.hail??0;
  if(rain<.02 && hail<.02)return 0;
  const {x,z}=b,plants=world.vegetation;
  const canopy=b.mode==='water'?0:plants?.windCanopy?.(x,z)??0;
  const exposed=plants?.windExposure?.(x,z)??1;
  const gust=gustAt(x,z,world.windTime??0,sky.wind?.gain??1);
  const lee=b.home.illincocha && b.mode==='water'?leeAt(x,z):0;
  const sway=Math.min(1,exposed*gust*(1-.65*lee));
  return Math.min(1,rain*(.89+.21*sway)*(1-.27*canopy)+1.24*hail);
}

// Game thresholds with hysteresis. A dabbling duck may continue to
// feed in a light shower. A small bird on an exposed tip crouches sooner.
export function refugeThreshold(b){
  const base=b.mode==='water'?.74:b.brain==='hummer'?.61:b.slot?.bark?.63:.49;
  const spread=Math.sin(.73*(b.home.x??b.x)+.67*(b.home.z??b.z)+(b.airSeed??0));
  return base+.043*spread;
}

// Choose one reachable place near the edge of a bed, once on entering
// a squall. Test every metre of the approach and stay in this lake.
export function leePocket(b,open){
  const {x,z,home}=b;
  if(leeAt(x,z)>.52)return;
  let best,score=.25;
  for(let i=0;i<14;i++){
    const a=b.heading+i*(2*Math.PI/14),dx=Math.sin(a),dz=-Math.cos(a);
    for(let j=1;j<=12;j++){
      const u=x+j*dx,v=z+j*dz;
      if((u-home.x)**2+(v-home.z)**2>home.r**2 || !open(u,v))break;
      if(j<2 || j%2)continue;
      const cover=matCoverAt(u,v),lee=leeAt(u,v);
      if(cover>.86 || lee<.36)continue;
      const crowd=b.flock?.some(other=>{
        if(other===b)return false;
        const p=other.aux?.refuge&&other.target?other.target:other;
        return (u-p.x)**2+(v-p.z)**2<1.45**2;
      });
      const rank=lee-.7*Math.abs(cover-.51)-.018*j+.06*Math.cos(a-b.heading)-(crowd?.57:0);
      if(rank>score){score=rank;best={x:u,z:v};}
    }
  }
  return best;
}

// A visual correction must never feed back into the next frame. Some
// optional channels (notably the nectar visitor's tail) are not present
// on other profiles, so reset them when reusing a scratch pose.
export function fieldPose(b,p){
  const pose=Object.assign(b.balanced??={},p);
  pose.tailRoll=p.tailRoll??0;
  pose.shakeHead=pose.shakeWing=0;
  return pose;
}

// Long waves lift a swimming bird more than crossing ripples. The
// waterline uses the same wave numbers, clock and downwind shelter.
// Settle out of the motion before an upend or a bill-to-feather pose.
export function rideWater(b,p,world,distance){
  if(distance>=75 || !['swim','rest','look','watch','retreat'].includes(b.act))return;
  const {x,z,heading}=b,t=world.windTime??0;
  const along=x*FLOW.x+z*FLOW.z,across=z*FLOW.x-x*FLOW.z;
  const wave=gravityAt(along,across,t,.52);
  const lee=b.home.illincocha?leeAt(x,z):0;
  const gust=gustAt(x,z,t,world.livingSky?.wind?.gain??1);
  const load=(.29+.78*gust)*(1-.64*lee)*(1-ramp((distance-40)/35))*ramp(b.actT/.31);
  // The body faces local -Z. Convert the actual two water slopes to
  // rise towards its right wing (+X) and its bill (-Z).
  const c=Math.cos(heading),s=Math.sin(heading);
  const right=FLOW.x*c+FLOW.z*s,forward=FLOW.x*s-FLOW.z*c;
  const pitch=load*(forward*wave.along-right*wave.across);
  p.bodyLift+=load*wave.height;
  p.bodyRoll+=load*(right*wave.along+forward*wave.across);
  p.bodyPitch+=pitch;
  if(b.act!=='rest')p.headPitch-=.47*pitch;
}

// A perched hummingbird sheds water once during or just after a shower. Use
// the order of observed motions, slowed for legibility at game frame rates.
// The original pitch solver and foot contacts remain in charge.
export function shedWater(p,age,height){
  const stretch=ramp(age/.13)*(1-ramp((age-.54)/.32));
  const u=(age-.105)/.56;
  const shake=ramp(u*6)*(1-ramp((u-.71)/.29));
  const first=ramp((u-.065)*8);
  const twist=shake*Math.sin(u*8*Math.PI);
  p.crouch*=1-.82*stretch;
  p.bodyLift+=height*.096*stretch;
  p.headPitch+=.13*stretch;
  p.headYaw*=1-.94*stretch;
  p.shakeHead=.54*twist;
  p.bodyRoll+=.19*twist;
  p.tailRoll=(p.tailRoll??0)+.31*twist;
  p.tailSpread=Math.max(p.tailSpread,.38*shake);
  p.fold-=.34*shake*first;
  p.shakeWing=-.41*twist*first;
}
