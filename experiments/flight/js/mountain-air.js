// Game air, in the same east (+x), south (+z) metres as the weather field.
// Sources live on the ground. A pilot, a soaring bird and the visible wisps
// all intersect the *same* rising column at their own height.
const unit = v => Math.min(1,Math.max(0,v));
const ease = v => {const t=unit(v);return t*t*(3-2*t);};
export const FAIR_WIND = {x:.8,z:-.6,speed:12,gust:.5};

export function makeThermals(world) {
  const sources=[];
  function add(x,z,radius,lesson=false){
    const y=world.sampleBase(x,z);
    const top=lesson ? Math.max(y+1100,5350-(world.baseElevation??3000)) : y+1100;
    const aspect=lesson ? 0 : Math.max(-1,Math.min(1,
      (world.sampleBase(x-65,z)-world.sampleBase(x+65,z))/65));
    sources.push({x,z,y,top,radius,aspect,lesson});
  }
  // Keep the learnable approach at Luspa and the 5,000 m naturalist stamp.
  add(-1690,71,165,true);
  const left=(world.centerX??0)-world.width/2, right=left+world.width;
  // Anchor the lattice independently of expansions to the survey boundary.
  for(let z=-Math.ceil(world.depth/3600)*1800+900;z<world.depth/2;z+=1800){
    for(let x=Math.floor(left/1800)*1800+900;x<right;x+=1800){
      let best;
      for(let i=0;i<11;i++){
        const px=x+Math.cos(i*2.4)*i*61, pz=z+Math.sin(i*2.4)*i*61;
        if(px<left+350 || px>right-350 || Math.abs(pz)>world.depth/2-350 ||
           Math.hypot(px+1690,pz-71)<780 || world.sampleWater(px,pz))continue;
        const y=world.sampleBase(px,pz);
        if(!best || y>best.y)best={x:px,z:pz,y};
      }
      if(best)add(best.x,best.z,125+Math.abs(x+z)%53);
    }
  }
  return sources;
}

// Wind carries heat downwind with height. Use the large-scale wind for
// bending so individual gusts don't slide the whole core sideways. Rain,
// slope exposure and the solar clock set the strength and condensation cap.
// Convection itself is applied once, by the flight/soarer integrator.
export function thermalSection(source,y,sky) {
  if(!source)return null;
  const wind=sky?.wind??FAIR_WIND;
  const cloud=sky?.cover??0;
  const height=Math.max(0,Math.min(y,source.top)-source.y);
  const top=source.top-cloud*(source.lesson?160:370);
  const drift=Math.min(height,1300)*(source.lesson ? .022 : .045)*(1+.95*cloud);
  const sun=sky ? Math.cos(sky.angle??Math.PI/2) : 0;
  const heat=source.lesson ? 1 : (.92+.2*sun*(source.aspect??0))*(1-.24*(sky?.wetness??0));
  const radius=source.radius*(1+.16*ease(height/1000));
  return {x:source.x+wind.x*drift,z:source.z+wind.z*drift,y:source.y,top,radius,heat,source};
}

export function nearestThermal(sources,p) {
  let closest=null,best=Infinity;
  for(const source of sources){
    const d2=(source.x-p.x)**2+(source.z-p.z)**2;
    if(d2<best){closest=source;best=d2;}
  }
  return closest;
}

export function thermalLift(column,p) {
  if(!column)return 0;
  const core=1-((column.x-p.x)**2+(column.z-p.z)**2)/column.radius**2;
  return 9*(column.heat??1)*ease(core)*unit((p.y-column.y+10)/60)*unit((column.top-p.y)/180);
}

// Prefer a reachable column ahead over the one left behind. Never let a
// bearing or a pinned destination change the air actually under the wings.
export function nextThermal(sources,p,sky,previous) {
  const fx=Math.sin(p.heading), fz=-Math.cos(p.heading);
  let pick=null,score=Infinity;
  for(const source of sources){
    const dx=source.x-p.x,dz=source.z-p.z,d2=dx*dx+dz*dz;
    if(d2>2400**2 || source.top<p.y || source.y>p.y+220)continue;
    const section=thermalSection(source,p.y,sky);
    if(section.top-p.y<38)continue;
    const range=Math.sqrt(d2);
    const cos=(dx*fx+dz*fz)/Math.max(range,1);
    const penalty=range<source.radius ? 0 : (1-cos)*Math.min(540,range*.85);
    const cost=range+penalty+Math.max(0,source.y+55-p.y)*3-(source===previous?95:0);
    if(cost<score){score=cost;pick=section;}
  }
  return pick;
}

// A short lateral baseline approximates the lift gradient encountered as
// the two wings enter a rising column. No extra terrain queries per feather.
export function wingPressure(column,p) {
  if(!column)return 0;
  const dx=column.x-p.x,dz=column.z-p.z;
  const t=(dx*dx+dz*dz)/column.radius**2;
  if(t>=1)return 0;
  const side=(dx*Math.cos(p.heading)+dz*Math.sin(p.heading))/column.radius;
  return side*4*t*(1-t)*unit((p.y-column.y+10)/60)*unit((column.top-p.y)/180);
}

// Unlike a flock wingmate the scout has its own turn radius and climb.
// A tangent to a circle cuts smoothly into the approach line. The radius
// error then works as a small correction to the tangent on each step.
export function scoutStep(s,source,sky,dt,ground) {
  const core=thermalSection(source,s.y,sky);
  const dx=core.x-s.x,dz=core.z-s.z;
  const distance=Math.hypot(dx,dz);
  const radius=core.radius*.27;
  const tangent=Math.min(2.33,Math.max(0,Math.PI/2+(radius-distance)/radius));
  const desired=Math.atan2(dx,-dz)-s.dir*tangent;
  const yaw=Math.atan2(Math.sin(desired-s.heading),Math.cos(desired-s.heading));
  const turn=Math.max(-.79,Math.min(.79,yaw*2.8));
  s.heading+=turn*dt;
  const speed=18+7*ease((distance-radius)/85);
  s.x+=Math.sin(s.heading)*speed*dt;
  s.z-=Math.cos(s.heading)*speed*dt;
  const lift=thermalLift(core,s)*(sky?.convection??1);
  const climb=lift-1.18-.75*Math.abs(turn);
  s.y=Math.max(ground(s.x,s.z)+13,s.y+climb*dt);
  s.pitch+=(Math.atan2(climb,speed)*.57-s.pitch)*(1-Math.exp(-2.9*dt));
  s.bank+=(-turn*.87-s.bank)*(1-Math.exp(-4*dt));
  s.mode=lift>1.8 && distance<radius*1.8?'soar':'glide';
  s.t+=dt;
  return {pressure:wingPressure(core,s),wingLoad:unit(lift/8),tuck:0};
}
