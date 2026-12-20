// Coordinates in metres, measured from the centre of the bundled DEM.
// Each fictional course has a fixed flight profile across the full ±43 m lane.
function course(id, name, x, z, degrees, spacing, radius, altitude, lanes) {
  const gates=lanes.map((lane,i)=>({lane,distance:90+spacing*i}));
  return {id,name,x,z,heading:degrees*Math.PI/180,radius,altitude,gates,length:gates.at(-1).distance};
}

const heading=140*Math.PI/180;
export const courses=[
  course('luspa','Luspa',-1800+220*Math.sin(heading),-60-220*Math.cos(heading),140,113,12,
    // Clear the raised bank near the finish without shifting earlier gates.
    d=>798+72*Math.exp(-d/490)+4*Math.max(0,(d-1080)/250)**2,[0,21,-12,-28,7,30,-18,13,-30,-6,31,0]),
  course('toreadora','Toreadora',3005,-2885,193,91,10,
    d=>952+238*Math.max(0,1-d/590)**1.4+Math.max(0,d-765)*.32,
    [0,-24,15,33,-8,-32,9,32,-12,22,-22,8]),
  course('mamamag','Mamamag',7010,2590,216,105,8,
    d=>850-d*.217+.00092*Math.max(0,d-1030)**2,
    [0,32,-18,24,-26,12,-35,10,36,-14,30,-20]),
];

export function medal(score) {
  return score>=2750?'Gold':score>=1850?'Silver':score>=900?'Bronze':'';
}

export function raceKey(course) { return 'cajas-'+course.id+'-slalom-v1'; }

// Record regular samples in simulation time, independent of the render rate.
// Distances and lane offsets are integer decimetres. The final sample sits at
// the exact finish time, which need not be a multiple of the sampling period.
export function recordFrame(trace,before,after,finished) {
  const span=after.time-before.time;
  if(span<=0)return;
  for(let i=trace.length/2;i/10<after.time;i++){
    const t=(i/10-before.time)/span;
    trace.push(Math.round(10*(before.distance+t*(after.distance-before.distance))),
               Math.round(10*(before.lane+t*(after.lane-before.lane))));
  }
  if(finished)trace.push(Math.round(after.distance*10),Math.round(after.lane*10));
}

export function validGhost(value,course) {
  if(!value || !Number.isFinite(value.time) || value.time<course.length/51-.01 ||
     value.time>course.length/34+.01 || !Array.isArray(value.trace))return false;
  const trace=value.trace;
  if(trace.length!==2*(Math.ceil(value.time*10)+1) || trace[0]!==0 || trace.at(-2)!==course.length*10)return false;
  return trace.every((n,i)=>Number.isInteger(n) && (i%2 ? Math.abs(n)<=430 :
    n>=0 && n<=course.length*10 && (!i || n>=trace[i-2])));
}

export function ghostAt({trace,time},seconds) {
  const i=Math.min(Math.floor(seconds*10),trace.length/2-2);
  const t=Math.min(1,(seconds-i/10)/Math.max(.00001,Math.min(.1,time-i/10)));
  const sample=j=>(trace[j]+(trace[j+2]-trace[j])*t)/10;
  return {distance:sample(i*2),lane:sample(i*2+1),bank:(trace[i*2+3]-trace[i*2+1])/31};
}
