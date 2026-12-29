import {bearing, distance, followHike, trailSegment} from './expedition-route.js';
import {HIKER_PACE, clamp, wrapAngle, advancePilot, resetWalkMotion} from './motion.js';

// Anchors on the shared trail, in game metres. The junction leaves the
// named Ruta 7 way for the mapped paths along the southern lake shore.
export function valleyTrail(routes) {
  const ridge=routes.etapa.find(r=>r.number===7).lines[0];
  const bank=routes.osm.find(r=>r.id==='llaviucu-loop').lines[0];
  const start=ridge.findIndex(([x,z])=>x===7455.86 && z===4008.03);
  const finish=bank.findIndex(([x,z])=>x===11406.74 && z===4931.77);
  if (start<0 || finish<0 || ridge.at(-1).join()!==bank[0].join()) throw Error('The Llaviucu descent is incomplete.');
  return trailSegment([...ridge.slice(start),...bank.slice(1,finish+1)]);
}

// Flight control points above the outlet of Mamamag, the wooded ravine,
// the inlet bends and the lagoon. The flight model handles the journey
// between them including banking, sink, wind and terrain clearance.
const glide = [
  [5460,2870,1140],[6400,3260,959],[7430,3670,837],[8050,3850,698],
  [8540,4090,570],[9270,4445,440],[10050,4590,373],[10760,4720,305],
  [11250,4770,241],[11518,4760,208],
];
const flightPath=trailSegment(glide);
const lookAtLake=.29;

export function valleyPose(mode,world,trail) {
  if (mode==='flight') {
    const [x,z,y]=glide[0];
    return {mode,x,z,y,heading:bearing({x,z},flightPath.points[1]),pitch:-.22};
  }
  if(mode==='guan'){
    const point=trail.at(1850.8),{x,z}=point,ground=world.sampleHeight(x,z);
    const perch=world.guanSite?.forks[0].at(.085);
    return {mode:'walk',x,z,y:ground+1.85,heading:perch?bearing(point,perch):1.83,
      pitch:perch?Math.atan2(perch.y+.15-ground-1.63,distance(point,perch)):.07};
  }
  if (mode==='jay') {
    const point=trail.at(1086.4),{x,z}=point,ground=world.sampleHeight(x,z);
    const grips=world.jayTree?.limbs[0].grips;
    const mid=grips?.[0].clone().lerp(grips[1],.5);
    // The first-person lens sits 1.63 m above the path, below the pilot anchor.
    return {mode:'walk',x,z,y:ground+1.85,heading:mid?bearing(point,mid):2.79,
      pitch:mid?Math.atan2(mid.y+.08-ground-1.63,distance(point,mid)):-.10};
  }
  const bank=mode==='lake', point=bank ? trail.end : trail.points[0];
  const {x,z}=point;
  return {mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,
    heading:bank?lookAtLake:bearing(point,trail.at(13)),pitch:bank?-.09:-.15};
}

function glideInput(pilot,near,boost) {
  const speed=pilot.flight?.airspeed??pilot.speed;
  const lead=Math.min(flightPath.end.s,near.s+clamp(speed*4.4,170,600));
  const goal=flightPath.at(lead);
  const i=flightPath.points.findIndex(p=>p.s>=lead);
  const t=(lead-flightPath.points[i-1].s)/(flightPath.points[i].s-flightPath.points[i-1].s);
  const altitude=glide[i-1][2]*(1-t)+glide[i][2]*t;
  const yaw=wrapAngle(bearing(pilot,goal)-pilot.heading);
  const slope=(altitude-pilot.y)/Math.max(90,distance(pilot,goal));
  const desired=clamp(Math.atan((slope+.015+.72/Math.max(speed,8))/.85),-.4,.17);
  return {turn:clamp(yaw*2.05,-1,1),pitch:clamp((desired-pilot.pitch)*3.4,-1,1),boost};
}

export function createDescent(world, pilot, routes) {
  const trail=valleyTrail(routes);
  let walk,leg=trail;
  let mode=null, cursor=null, complete=false, manual=false;
  function pause() {
    if (cursor) resetWalkMotion(pilot);
    cursor=null;
  }
  function close() {
    pause();
    walk=null;leg=trail;
    mode=null;
    complete=manual=false;
  }
  function start(next,outing) {
    close();
    mode=next;
    walk=outing;
  }
  function follow() {
    if (mode!=='walk' || pilot.jump || complete) return false;
    if (cursor) { pause(); return true; }
    const near=(walk?.path??trail).nearest(pilot);
    if (near.distance>9) return false;
    if(walk){
      leg=walk.next(near.s);
      if(!leg)return false;
    }
    cursor={index:near.next,direction:1,join:near};
    manual=false;
    return true;
  }
  function step(dt,input) {
    if (!mode || complete || !dt) return false;
    if (pilot.mode!==mode) { close(); return false; }
    if (mode==='flight') {
      if (input.turn || input.pitch || input.lift || input.flap) {
        close();
        return false;
      }
      if (!pilot.cruising) return false;
      const p=flightPath.nearest(pilot);
      if (p.distance>460) { close(); return false; }
      if (flightPath.end.s-p.s<Math.max(12,(pilot.flight?.airspeed??0)*.14)) {
        pilot.cruising=false;
        pilot.actualSpeed=0;
        complete=true;
        return true;
      }
      advancePilot(pilot,glideInput(pilot,p,input.boost),dt,world);
      return true;
    }
    if (!cursor) return false;
    if (input.turn || input.forward || input.strafe || input.pitch || pilot.jump) {
      pause();
      return false;
    }
    const heading=pilot.heading;
    // Shorten the final strides even when Run and 12× pace are combined.
    // The input and the route's step budget must use the same fraction.
    const speed=pilot.walkPace*(input.boost?HIKER_PACE.run:HIKER_PACE.walk);
    const approach=Math.max(.62,2.8*distance(pilot,leg.end));
    const moving=followHike(pilot,dt,world,leg,cursor,!!input.boost,Math.min(1,approach/speed));
    if (!moving && pilot.walkingBlocked) {
      pause();manual=true;return true;
    }
    const waypoint=leg.points[cursor.index]??leg.end;
    const s=clamp(waypoint.s-distance(pilot,waypoint),0,leg.end.s);
    // Look farther around switchbacks as pace increases. The feet stay
    // on the mapped bends, even at 12× with Run held.
    const lead=clamp(8+speed*.72,10,44);
    const ahead=leg.at(s+lead);
    const shore=clamp(1-(leg.end.s-s-speed*.35)/Math.max(21,lead*1.6),0,1);
    const direction=bearing(leg.at(s-lead*.32),ahead);
    const desired=direction+wrapAngle((leg.view?.heading??lookAtLake)-direction)*shore;
    const turn=wrapAngle(desired-heading)*-Math.expm1(-dt*4);
    pilot.heading=wrapAngle(heading+clamp(turn,-1.42*dt,1.42*dt));
    const slope=(world.sampleHeight(ahead.x,ahead.z)+1.85-pilot.y)/lead;
    const pitch=(1-shore)*clamp(Math.atan(slope)*.66-.105,-.46,.19)+shore*(leg.view?.pitch??-.09);
    pilot.pitch+=(pitch-pilot.pitch)*-Math.expm1(-dt*2.5);
    if (!moving) {
      complete=!walk || walk.arrive(leg);
      pause();pilot.actualSpeed=0;
    }
    return true;
  }
  function status() {
    if (!mode) return null;
    const flying=mode==='flight', path=flying?flightPath:walk?.path??trail;
    const p=path.nearest(pilot);
    if(walk)return {mode,complete,manual,active:!!cursor,offset:p.distance,...walk.status(p,complete)};
    const remaining=Math.max(0,path.end.s-p.s);
    const stage = pilot.x<7200?'Mamamag':pilot.x<7860?'Páramo':pilot.x<8270?'Forest edge':
      pilot.x<(flying?9900:9690)?'Montane forest':pilot.x<11260?'Wet meadow':'Laguna Llaviucu';
    return {mode,stage,remaining,complete,manual,offset:p.distance,active:flying?pilot.cruising:!!cursor};
  }
  return {trail, start, close, pause, follow, step, status,
    get mode(){return mode;}, get following(){return !!cursor;},
    get guidingFlight(){return mode==='flight' && !complete;},
    get atShore(){return !walk && mode==='walk' && complete && distance(pilot,trail.end)<.05;}};
}
