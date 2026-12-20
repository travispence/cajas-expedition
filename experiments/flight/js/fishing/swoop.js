import { clamp } from '../motion.js';
import { fish } from './round.js';

// Fictional fishing runs over two open strips of the fitted lakes. Heading
// uses the Explorer's convention, clockwise from -Z. Distances are metres.
export const flights = [
  {name:'Toreadora',x:3102,z:-2190,heading:Math.PI*1.5,speed:15,rate:11.5,first:62,spacing:74,
    lanes:[0,7,-6,9,-5],drift:1.2,radius:2.85},
  {name:'Luspa',x:-1330,z:265,heading:169*Math.PI/180,speed:20,rate:14.5,first:90,spacing:103,
    lanes:[-4,10,-9,6,-8],drift:3,radius:2.35},
];
export const LIMIT = 14;
export const CRUISE = 5.5;
export const SKIM = .52;
export const FINISH = 2.7;
export const LOW_START=.82, LOW_END=1.48, CLIMB=1.03;
export const RECOVER=LOW_END+CLIMB;
export const RELEASE=1.05, REVEAL=1.8;
const ramp=x=>.5-.5*Math.cos(Math.PI*clamp(x,0,1));
const EPS=1e-8;

// Offer a run over the lake being explored. Both the fitted water level
// and proximity matter since distant lakes can have the same elevation.
export function courseBelow(world,pilot) {
  if(pilot.mode!=='flight')return;
  const level=world.sampleWaterLevel(pilot.x,pilot.z);
  if(level===undefined || pilot.y-level>150)return;
  return flights.find(route=>Math.hypot(pilot.x-route.x,pilot.z-route.z)<950 &&
    world.sampleWaterLevel(route.x,route.z)===level);
}

export function position(course,distance,lane) {
  const dx=Math.sin(course.heading),dz=-Math.cos(course.heading);
  return {x:course.x+dx*distance-dz*lane,z:course.z+dz*distance+dx*lane};
}

export function newFlight(course=flights[0],rng=Math.random) {
  const targets=course.lanes.map((lane,index)=>{
    const kind=index%2===0?'rainbow':'brown', spec=fish[kind];
    return {kind, lane, distance:course.first+index*course.spacing,
      wave:rng()*Math.PI*2, length:Math.round(spec.min+rng()*(spec.max-spec.min))};
  });
  return {phase:'ready',paused:false,course,targets,time:0,lane:0,lateral:0,
    distance:0,index:0,score:0,streak:0,catches:[],last:null,diveAt:-10};
}

export function laneAt(s,target,time=s.time) {
  const offset=s.course.drift*(target.kind==='brown'?1.25:.85);
  return target.lane+offset*Math.sin(time*1.45+target.wave);
}

// A single tap commits to a shallow arc. The feet stay at the water for a
// short glide, then the condor pulls up and releases the fish on the climb.
export function arc(s) {
  const age=s.time-s.diveAt;
  const drop=ramp(age/LOW_START)-ramp((age-LOW_END)/CLIMB);
  const height=CRUISE*(1-drop)+SKIM*drop;
  const reach=ramp((age-.41)/.39)-ramp((age-LOW_END)/.86);
  return {age,height,drop,reach,climbing:age>LOW_END && age<RECOVER};
}
export function targetInfo(s) {
  const target=s.targets[s.index];
  if(!target)return null;
  const distance=target.distance-s.distance;
  const eta=distance/s.course.speed;
  const lane=laneAt(s,target), gap=lane-s.lane;
  const aligned=Math.abs(gap)<=s.course.radius;
  const window=eta>=LOW_START-EPS && eta<=LOW_END+EPS;
  return {target,distance,eta,lane,gap,aligned,window,glowing:window && aligned && s.time-s.diveAt>=RECOVER};
}

export function canSwoop(s) {
  return s.phase==='run' && !s.paused && s.index<s.targets.length &&
    s.time-s.diveAt>=RECOVER && (!s.last || s.time-s.last.time>=REVEAL);
}

export function swoop(s) {
  if(!canSwoop(s))return false;
  s.diveAt=s.time;
  return true;
}

function cross(s) {
  const {gap,aligned,target}=targetInfo(s);
  const {age,height}=arc(s);
  const low=height<=.84;
  const hit=aligned && low;
  const perfect=hit && Math.abs(gap)<1.05 && Math.abs(age-1.15)<.25;
  const reason=hit?'':!aligned?'Wide of the ripple':age<LOW_START?'Too late':age<3?'Too early':'Too high';
  s.streak=hit?s.streak+1:0;
  const points=hit?100+target.length*2+(perfect?65:0)+25*(s.streak-1):0;
  s.score+=points;
  s.index++;
  s.last={time:s.time,cast:s.index,hit,perfect,reason,points,kind:target.kind,length:target.length,
    lane:s.lane,distance:target.distance};
  if(hit)s.catches.push(s.last);
}

// Integrate lateral velocity and split exactly at each trout. The window
// used for scoring stays the same even when a frame straddles a catch.
export function advanceFlight(s,seconds,turn=0) {
  if(s.paused || s.phase!=='run')return;
  const route=s.course;
  let remaining=Math.min(.2,seconds);
  while(remaining>EPS) {
    const target=s.targets[s.index];
    const until=target?(target.distance-s.distance)/route.speed:Infinity;
    const dt=Math.min(remaining,until);
    const desired=clamp(turn,-1,1)*route.rate;
    // Bank smoothly into a turn but brake quickly when a thumb lifts.
    const response=desired===0?16:7;
    const lag=(s.lateral-desired)*(1-Math.exp(-dt*response));
    s.lane=clamp(s.lane+dt*desired+lag/response,-LIMIT,LIMIT);
    s.lateral=Math.abs(s.lane)===LIMIT?0:s.lateral-lag;
    s.time+=dt;
    s.distance+=dt*route.speed;
    remaining-=dt;
    if(until<=dt){
      s.distance=target.distance;
      cross(s);
    }
    if(!target && s.time-s.last.time>=FINISH)s.phase='summary';
  }
}
