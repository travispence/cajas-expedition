// The wet downpour in Taller del Páramo, lab/after-rain/basin.mjs.
// Minute samples of m³/s at the example gauge (315,315). The 40 m cells
// supply a response curve, not the geometry of the individual stones.
import {bedHeight, clamp, grade, ground, sample, smooth, rocks, steps} from './bed.mjs';
import {reach, unpack} from './fields.mjs';
import {carry, release} from './tracer.mjs';

export const discharge = [
  .105,.105,.105,.10908,.124436,.158425,.222189,.331993,.501496,.746225,
  1.07486,1.477884,1.929627,2.390928,2.811278,3.148494,3.378716,3.491853,3.489212,3.393117,
  3.22788,3.019105,2.785125,2.546135,2.312477,2.091891,1.887736,1.702026,1.534514,1.384185,
  1.249665,1.129291,1.021576,.925188,.838937,.761755,.692691,.630889,.575586,.526099,
  .481816,.442189,.40673,.375,.346607,.321199,.298464,.278119,.259914,.243623,
  .229045,.216,.204328,.193882,.184535,.176171,.168687,.16199,.155996,.150634,
  .145835,.141541,.137698,.134259,.131182,.128429,.125965,.123761,.121788,.120022,
  .118443,.117029,.115764,.114632,.113619,.112713,
];
const mix=(a,b,t)=>a+(b-a)*t;
export function flowAt(t) {
  const m=clamp(t,0,75);
  return mix(discharge[Math.floor(m)],discharge[Math.ceil(m)],m%1);
}

// Align the end of the shower to Living sky's clearing at second 65.
// The crest follows eight seconds later. The long tail drains before repeat.
export function stormMinute(seconds) {
  const t=seconds%135;
  if(t<=12)return t/12;
  if(t<=65)return 1+12*(t-12)/53;
  if(t<=73)return 13+(t-65)/2;
  return 17+58*(t-73)/62;
}
const stages={clear:0,rain:9,storm:11,hail:12,clearing:17};
export function weatherMinute(frame) {
  return frame ? stages[frame.front]??stormMinute(frame.seconds) : 0;
}
// Other reaches share the timing, without assigning the ford's discharge
// or channel dimensions to an unrelated catchment.
const peak=Math.max(...discharge),baseFlow=discharge[0];
export function streamRunoff(frame) {
  return clamp((flowAt(weatherMinute(frame))-baseFlow)/(peak-baseFlow));
}

export function stormSecond(m) {
  if(m<=1)return m*12;
  if(m<=13)return 12+(m-1)*53/12;
  if(m<=17)return 65+2*(m-13);
  return 73+62*(m-17)/58;
}

const half=18, middle=283;
export const joinLevel=z=>grade(z)+.108;
const route=x=>2.20-.15*x;
const onSteps=p=>Math.abs(p.z-route(p.x))<.36;
const tread=[[-2.25,ground(-2.25,route(-2.25))],...rocks.slice(0,steps.length).map(r=>[r.x,r.top]),
  [2.45,ground(2.45,route(2.45))]];
// Span a stride from one crown to the next. Sampling the riverbed in the
// gaps would make the walker plunge half a metre between consecutive steps.
function stride(x,z,floor) {
  const offset=Math.abs(z-route(x));
  if(offset>.74 || x<tread[0][0] || x>tread.at(-1)[0])return floor;
  for(let i=1;i<tread.length;i++) {
    const [a,y0]=tread[i-1],[b,y1]=tread[i];
    if(x>b)continue;
    const y=mix(y0,y1,smooth(.08,.92,(x-a)/(b-a)));
    return mix(y,floor,smooth(.36,.74,offset));
  }
}

// Straight run on the prepared Toreadora west line. Resolve by station,
// never by vertex ordinal. Decline a moved line instead of cutting a new site.
export function fitCrossing(lines,base) {
  const line=lines?.[235];
  if(!line || line[0][0]!==2273.5 || line[0][1]!==-2739.1)return null;
  function point(station) {
    for(let i=1;i<line.length;i++) {
      const [ax,az]=line[i-1],[bx,bz]=line[i],d=Math.hypot(bx-ax,bz-az);
      if(d && station<=d)return [mix(ax,bx,station/d),mix(az,bz,station/d)];
      station-=d;
    }
  }
  const a=point(middle-half), b=point(middle+half);
  if(!a || !b)return null;
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const tx=(b[0]-a[0])/d,tz=(b[1]-a[1])/d;
  const cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2;
  if(d<35.95 || Math.hypot(cx-2506.55,cz+2629.87)>.5)return null;
  const y0=(base(...a)+base(...b)-grade(-half)-grade(half))/2;
  const world=(x,z)=>[cx+x*tz+z*tx,cz-x*tx+z*tz];
  const local=(x,z)=>({x:(x-cx)*tz-(z-cz)*tx,z:(x-cx)*tx+(z-cz)*tz});
  const distance=(x,z)=>Math.hypot(x-cx,z-cz);
  const fade=s=>smooth(0,half-10.5,s)*smooth(0,half-10.5,2*half-s);
  const level=s=>y0+joinLevel(s-half);
  function terrain(s,x,old) {
    const z=s-half;
    const bed=ground(x,z);
    const connector=grade(z)+.12*x*x;
    const transition=smooth(8.9,10.5,Math.abs(z));
    const bank=1-smooth(3.5,6.95,Math.abs(x));
    return mix(old,y0+mix(bed,Math.min(connector,grade(z)+.89),transition),fade(s)*bank);
  }
  const reach={
    key:'after-rain',index:235,start:middle-half,length:2*half,stairs:false,lips:[],
    at:(s,x=0)=>world(x,s-half),
    project(x,z){const p=local(x,z);return {station:half+p.z,cross:p.x};},
    bounds:[a[0]-7,b[0]+7,a[1]-7,b[1]+7],
    fade,terrain,level,surface:level,width:()=>1.12,
    clearance:s=>Math.abs(s-half)<10.5?3.42:1.12,
    substrate:(s,x)=>fade(s)*(1-smooth(1.55,3.08,Math.abs(x))),
    bar:()=>0,foam:()=>.08,
    // Keep a small overlap under the ends of the fine water mesh.
    replaces:s=>Math.abs(s-half)<10.23,
  };
  return {cx,cz,y0,yaw:Math.atan2(tx,tz),world,local,distance,reach};
}

export function makeCrossing(site,bytes) {
  const field=reach(unpack(bytes));
  const {local,y0,cx,cz}=site;
  // Retain the crest for the receding wet line, independent of whether the
  // player watched the whole storm or jumped directly to a later minute.
  field.setFlow(discharge[17]);
  const peak={y:field.y.slice(),depth:field.depth.slice()};
  let minute=-1, q, state, leaf=null;
  function setMinute(t) {
    const next=clamp(t,0,75);
    if(next===minute)return;
    minute=next;
    q=flowAt(minute);
    state=field.setFlow(q);
    leaf=null;
  }
  setMinute(0);
  const reference=release(field);
  carry(field,reference,37);
  function floor(x,z) {
    if(Math.abs(x-cx)>12 || Math.abs(z-cz)>12)return -Infinity;
    const p=local(x,z);
    if(Math.abs(p.x)>3.6 || Math.abs(p.z)>9)return -Infinity;
    return y0+stride(p.x,p.z,bedHeight(p.x,p.z));
  }
  function closed(p) {
    if(Math.abs(p.x)>4 || Math.abs(p.z)>10.5)return false;
    if(onSteps(p) && p.x>=-2.25 && p.x<=2.45) {
      if(state.exposed===steps.length)return false;
      if(p.x>=-1.25 && p.x<=1.75)return true;
    }
    return sample(field.depth,p.x,p.z)>.035;
  }
  function blocks(px,pz,x,z) {
    if(Math.abs(x-cx)>12 || Math.abs(z-cz)>12)return false;
    const next=local(x,z);
    if(!closed(next))return false;
    // Retreat along the steps can cross a dry hummock and then the flooded
    // side channel. Never allow progress toward the middle on a wet step.
    const prev=local(px,pz);
    const outward=Math.abs(next.x)>Math.abs(prev.x);
    return !outward || !(closed(prev) || (onSteps(prev) && onSteps(next)));
  }
  function view(key) {
    const above=key==='above', aligned=key==='steps';
    const [x,z]=above?site.world(-1.4,5.4):aligned?site.world(-3.54,route(-3.54)):site.world(2.03,4.96);
    const [tx,tz]=aligned?site.world(0,route(0)):site.world(.10,above?-.75:.10);
    return {x,z,heading:Math.atan2(tx-x,z-tz),pitch:above?-1.025:aligned?-.65:-.34,mode:above?'flight':'walk'};
  }
  function stoneAt(x,z) {
    if(Math.abs(x-cx)>5 || Math.abs(z-cz)>5) return false;
    const p=local(x,z);
    return onSteps(p) && p.x>=-2.25 && p.x<=2.45;
  }
  return {...site,field,peak,floor,blocks,stoneAt,view,setMinute,reference,
    float(){leaf=release(field);},
    clearLeaf(){leaf=null;},
    tick(dt){carry(field,leaf,dt);},
    get minute(){return minute;},get q(){return q;},get state(){return state;},get leaf(){return leaf;},
    diagnostics(){return {minute,q,exposed:state.exposed,branch:state.branch,
      leaf:leaf && {side:leaf.side,ford:leaf.ford,t:leaf.t,status:leaf.status}};},
  };
}
