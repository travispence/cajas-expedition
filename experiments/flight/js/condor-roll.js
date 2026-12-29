// A voluntary, short barrel around the line of flight. The flight model
// samples this curve both before committing and during the manoeuvre.
// Bank of the body is separate from attitude of the camera and the map.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
const smooth=t=>t*t*(3-2*t);
const intervals=64, dragLoss=2.3, gravity=9.8;

// The arc spends kinetic energy twice, on gaining height and on moving
// around the axis. Only the remaining component can advance the bird.
function velocity(r,t){
  const angle=TAU*smooth(t),sin=Math.sin(angle),cos=Math.cos(angle);
  const around=r.radius*TAU*6*t*(1-t)/r.duration;
  const height=r.radius*(1-cos);
  const speed2=(r.speed-dragLoss*t)**2-2*gravity*height*r.flat;
  const axial=Math.sqrt(Math.max(0,speed2-around**2));
  return {angle,sin,cos,around,height,axial,speed:Math.sqrt(speed2)};
}

// Integrate the axial speed once. Both preflight and playback sample the
// same immutable curve, including when a flock previews it at another Hz.
function distanceTable(r){
  const path=new Float64Array(intervals+1);
  let previous=r.speed;
  for(let i=1;i<=intervals;i++){
    const next=velocity(r,i/intervals).axial;
    path[i]=path[i-1]+(previous+next)*.5*r.duration/intervals;
    previous=next;
  }
  return path;
}

export function rollPose(r,t) {
  const {angle,sin,cos,around,height,axial,speed}=velocity(r,t);
  const i=Math.min(intervals-1,Math.floor(t*intervals));
  const run=r.path[i]+(r.path[i+1]-r.path[i])*(t*intervals-i);
  const along=run*r.flat-height*r.slope;
  // At each quarter turn the loaded wing points toward the axis.
  const across=-r.side*r.radius*sin;
  const up=height*r.flat;
  const lateral=-r.side*cos*around;
  const forward=axial*r.flat-sin*around*r.slope;
  const vertical=axial*r.slope+sin*around*r.flat;
  const pitch=Math.atan2(vertical,Math.hypot(forward,lateral));
  const heading=r.heading+Math.atan2(lateral,forward);
  return {
    x:r.x+r.fx*along-r.fz*across, z:r.z+r.fz*along+r.fx*across,
    y:r.y+run*r.slope+up, heading:Math.atan2(Math.sin(heading),Math.cos(heading)),
    pitch:pitch+(r.pitch-r.trim)*(1-smooth(Math.min(1,t*5))),
    bank:r.bank*(1-smooth(Math.min(1,t*4))),
    angle:-r.side*angle, tuck:Math.sin(Math.PI*t)**2,
    across,up,vertical,speed,
  };
}

const surface=(world,x,z)=>Math.max(world.sampleHeight(x,z),world.sampleWaterLevel?.(x,z)??-Infinity);
function clear(world,{x,y,z,heading,pitch,bank,angle}) {
  const span=1.71;
  if(Math.abs(x-(world.centerX??0))>=world.width/2-75-span || Math.abs(z)>=world.depth/2-75-span)return 'edge';
  if(y+span>11000-world.baseElevation)return 'ceiling';
  if(y<surface(world,x,z)+9)return 'clearance';
  // Rotate the spread wings in the same YXZ order as the bird. A
  // narrow ridge beside the body can pass through the low primary.
  const lateral=span*Math.cos(bank+angle),tilt=span*Math.sin(bank+angle);
  const forward=-tilt*Math.sin(pitch),dy=tilt*Math.cos(pitch);
  const dx=lateral*Math.cos(heading)+forward*Math.sin(heading);
  const dz=lateral*Math.sin(heading)-forward*Math.cos(heading);
  if(y+dy<surface(world,x+dx,z+dz)+4 || y-dy<surface(world,x-dx,z-dz)+4)return 'clearance';
  return null;
}

export function beginRoll(p,world,turn=0) {
  const f=p.flight;
  if(!p.cruising || p.mode!=='flight' || !f)return 'paused';
  if(f.roll)return 'rolling';
  if(f.airspeed<13)return 'slow';
  const side=Math.abs(turn)>.12 ? Math.sign(turn) : Math.abs(p.bank)>.09 ? -Math.sign(p.bank) : 1;
  const duration=clamp(2.22-(f.airspeed-18)*.009,1.44,2.25);
  // Spend a little momentum, use some of the rest for the curved path.
  const trim=clamp(p.pitch,-.18,.25);
  const cruise=f.airspeed-dragLoss*.5;
  const length=cruise*duration;
  const radius=Math.min(8.5,length*.065,cruise**2/(9*gravity));
  const r={x:p.x,y:p.y,z:p.z,heading:p.heading,pitch:p.pitch,trim,bank:p.bank,
    fx:Math.sin(p.heading),fz:-Math.cos(p.heading),flat:Math.cos(trim),slope:Math.sin(trim),
    side,duration,seconds:0,radius,speed:f.airspeed,angle:0,tuck:0,across:0,up:0};
  r.path=distanceTable(r);
  r.run=r.path[intervals]*r.flat;
  const steps=Math.ceil(length*1.3);
  for(let i=0;i<=steps;i++){
    const point=rollPose(r,i/steps);
    const reason=clear(world,point);
    if(reason)return reason;
  }
  f.roll=r;
  return null;
}

export function stepRoll(p,world,dt) {
  const f=p.flight,r=f.roll;
  const before=r.seconds;
  // A fractional remainder at 100 Hz must not add one stationary frame.
  r.seconds=before+dt>=r.duration-1e-8 ? r.duration : before+dt;
  const steps=Math.max(1,Math.ceil((r.seconds-before)*r.speed*1.3));
  let target;
  // A rising lake or a changed surface can invalidate the original path.
  // Stay at the last safe pose and let ordinary clearance recovery take over.
  for(let i=1;i<=steps;i++){
    target=rollPose(r,(before+(r.seconds-before)*i/steps)/r.duration);
    if(clear(world,target)){
      f.roll=null;
      f.turnBank=0;
      return false;
    }
  }
  const {x,y,z,heading,pitch,bank,angle,tuck,across,up,vertical}=target;
  f.groundSpeed=Math.hypot(x-p.x,z-p.z)/Math.max(1e-6,r.seconds-before);
  Object.assign(p,{x,y,z,heading,pitch,bank});
  Object.assign(r,{angle,tuck,across,up});
  f.phase='roll';
  f.airspeed=target.speed;
  f.climbRate=f.verticalSpeed=vertical;
  f.turnBank=f.flapAmount=f.thermalGain=f.skim=f.thermalLift=f.ridgeLift=0;
  f.circling=f.turnRate=f.windDrift=f.approachBrake=f.turbulence=0;
  f.tuck=f.pull=f.pressure=f.wingLoad=0;
  f.climbReserve=Math.max(0,(f.airspeed**2-(f.lessonTrim??p.speed)**2)/19.6);
  f.clearanceAssist=false;
  f.windTime+=r.seconds-before;
  if(r.seconds===r.duration){
    f.roll=null;
    f.phase='glide';
  }
  return true;
}
