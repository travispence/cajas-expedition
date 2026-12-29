import * as T from '../vendor/three.module.js';
import {advanceFlight, flightSurfaceAt} from './flight-dynamics.js';
import {clamp,wrapAngle} from './motion.js';
import {thermalLift} from './soaring.js';

const TAU=Math.PI*2, PAIRS=5, VISITORS=12;
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const recordKey='cajas-flocks-v1';

// All the swallows share one draw. Bend each primary beyond the wrist a
// little later than the shoulder. The two forked tail feathers trail aft.
function buildBirds(root){
  const points=[],colours=[],colour=new T.Color();
  const ink='#152335', blue='#20608c', teal='#40c7cc', sun='#ffb946', white='#fff8db';
  function face(hue,...corners){
    for(const vertex of corners){
      points.push(vertex);
      colour.set(hue).toArray(colours,colours.length);
    }
  }
  const top=[0,.078,-.12], chest=[0,-.062,-.08], head=[0,.042,-.21];
  const rump=[0,.02,.16], tail=[0,0,.24], beak=[0,-.003,-.27];
  for(const s of [-1,1]){
    const eye=[s*.052,.008,-.19], shoulder=[s*.07,.012,-.1], hip=[s*.048,0,.085];
    face(ink,beak,head,eye);face(sun,beak,eye,chest);
    face(blue,eye,head,top);face(ink,eye,shoulder,top);
    face(sun,eye,shoulder,chest);face(white,chest,shoulder,hip);face(white,chest,hip,tail);
    face(blue,top,shoulder,hip);face(teal,top,hip,rump);face(white,rump,tail,hip);
    const fork=[s*.13,-.012,.39],split=[s*.064,0,.23];
    face(ink,hip,rump,fork);face(ink,rump,tail,fork);face(white,hip,split,fork);
    const wrist=[s*.285,.036,-.137], bar=[s*.29,.025,-.018], aft=[s*.266,.014,.06];
    const tip=[s*.61,.015,.128], outer=[s*.46,.025,.079], pale=[s*.398,.024,-.05];
    face(blue,shoulder,wrist,bar);face(teal,shoulder,bar,hip);
    face(white,hip,bar,aft);face(ink,hip,aft,[s*.18,0,.113]);
    face(ink,wrist,tip,pale);face(teal,wrist,pale,bar);
    face(white,bar,pale,outer);face(ink,aft,bar,outer);face(ink,pale,tip,outer);
    face(ink,aft,outer,[s*.52,0,.145]);
  }
  const geometry=new T.BufferGeometry(), total=VISITORS+2*PAIRS;
  const positions=new T.BufferAttribute(new Float32Array(points.length*total*3),3).setUsage(T.DynamicDrawUsage);
  const tints=new Float32Array(colours.length*total);
  for(let i=0;i<total;i++)tints.set(colours,i*colours.length);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new T.BufferAttribute(tints,3));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false}));
  mesh.name='Passing swallows';
  mesh.frustumCulled=false;
  root.add(mesh);
  const point=new T.Vector3(),rotation=new T.Quaternion(),angles=new T.Euler();
  let vertex=0;
  function draw(p,heading,pitch,bank,beat,size){
    rotation.setFromEuler(angles.set(pitch,-heading,bank,'YXZ'));
    const flap=.12+.61*Math.sin(beat),tip=flap+.39*Math.sin(beat-.93);
    const lift=Math.sin(flap),sweep=Math.cos(flap),flex=Math.sin(tip),reach=Math.cos(tip);
    for(const [x,y,z] of points){
      const span=Math.abs(x), arm=clamp(span-.07,0,.22), feather=Math.max(0,span-.29);
      point.set(Math.sign(x)*(Math.min(span,.07)+sweep*arm+reach*feather),y+lift*arm+flex*feather,z);
      point.multiplyScalar(size).applyQuaternion(rotation).add(p);
      positions.setXYZ(vertex++,point.x,point.y,point.z);
    }
  }
  function finish(){
    mesh.visible=vertex>0;
    geometry.setDrawRange(0,vertex);
    positions.needsUpdate=true;
    vertex=0;
  }
  return {draw,finish};
}

// Keep a short history in world space. A turn leaves a curved stroke and
// a fast dive cannot stretch it across the whole screen.
function wingTrails(root){
  const slots=2*PAIRS+3, steps=18;
  const previous=Array.from({length:slots},()=>[]);
  const geometry=new T.BufferGeometry(),indices=[],colours=[];
  const points=new T.BufferAttribute(new Float32Array(slots*steps*2*3),3).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<slots;i++)for(let j=0;j<steps;j++){
    const v=(i*steps+j)*2,t=j/(steps-1);
    for(let k=0;k<2;k++)colours.push(1,1-.39*t,.68-.58*t,.72*(1-t)**1.7);
    if(j)indices.push(v-2,v-1,v,v,v-1,v+1);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',points);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,4));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,
  }));
  mesh.frustumCulled=false;
  mesh.name='Flock wakes';
  root.add(mesh);
  const up=new T.Vector3();
  function start(camera){
    up.set(0,1,0).applyQuaternion(camera.quaternion);
    mesh.visible=false;
  }
  function stroke(i,bird,width,clock){
    const row=previous[i];
    if(!width){clear(i);return;}
    mesh.visible=true;
    const head=row[0];
    if(!head || clock>head.time){
      if(head && head.distanceToSquared(bird)>100)row.length=0;
      const vertex=row.length===steps ? row.pop() : new T.Vector3();
      vertex.copy(bird);vertex.time=clock;row.unshift(vertex);
    }
    const offset=i*steps*2;
    for(let j=0;j<steps;j++){
      const v=offset+j*2,p=row[Math.min(j,row.length-1)];
      const w=width*(1-j/steps)*clamp(1-p.distanceTo(bird)/7,0,1);
      points.setXYZ(v,p.x+w*up.x,p.y+w*up.y,p.z+w*up.z);
      points.setXYZ(v+1,p.x-w*up.x,p.y-w*up.y,p.z-w*up.z);
    }
    points.needsUpdate=true;
  }
  function clear(i){
    if(!previous[i].length)return;
    previous[i].length=0;
    points.array.fill(0,i*steps*6,(i+1)*steps*6);
    points.needsUpdate=true;
  }
  return {start,stroke,clear,reset(){mesh.visible=false;previous.forEach((_,i)=>clear(i));}};
}

// Project an unsteered glide once, including the same clearance assist as
// the condor. After that the flock crosses on its own course. Turning away
// really does leave it behind.
export function planCrossing(world,p,side,joined,input={}){
  // Keep earned wingmates and allow a crossing in progress to finish. Hold
  // back new swallows until the heaviest rain and hail have passed.
  const sky=world.livingSky;
  if(sky && (sky.rainHere>.56 || sky.hailHere>.18 || sky.day<.25))return null;
  const ghost={...p,flight:{...p.flight,roll:p.flight.roll?{...p.flight.roll}:null}},duration=3.8;
  const controls={thermalLift:p.flight.thermalLift,column:input.thermal,boost:input.boost,flap:input.flap};
  for(let i=0;i<38;i++){
    if(input.thermal)controls.thermalLift=thermalLift(input.thermal,ghost);
    advanceFlight(ghost,controls,.1,world);
  }
  const dx=Math.sin(p.heading),dz=-Math.cos(p.heading);
  const distance=Math.hypot(ghost.x-p.x,ghost.z-p.z);
  if(!ghost.cruising || distance<19)return null;
  const offset=joined ? clamp(distance*.21,11,32)*side : 0;
  const x=ghost.x-dz*offset, z=ghost.z+dx*offset;
  if(Math.abs(x - (world.centerX ?? 0))>world.width/2-45 || Math.abs(z)>world.depth/2-45)return null;
  const y=Math.max(ghost.y+1.8,flightSurfaceAt(world,x,z)+5);
  if(y-ghost.y>16)return null;
  const cross=clamp(distance*.072,3,11)*side;
  return {x,y,z,dx,dz,side,age:0,duration,vx:dz*cross,vz:-dx*cross,
    radius:clamp(distance*(joined?.105:.16),joined?8:12,joined?17:23)};
}

export function flockCentre(pass,world,point){
  const t=pass.age-pass.duration;
  const x=pass.x+pass.vx*t,z=pass.z+pass.vz*t;
  const y=Math.max(pass.y+.78*Math.sin(t*1.25),flightSurfaceAt(world,x,z)+3);
  return point.set(x,y,z);
}

// Closest relative position within the whole frame, even on a fast dive
// or a device drawing at a low frame rate.
export function crossedFlock(before,after,radius){
  const dx=after.x-before.x,dy=after.y-before.y,dz=after.z-before.z;
  const t=clamp(-(before.x*dx+before.y*dy+before.z*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);
  return Math.hypot(before.x+t*dx,before.y+t*dy,before.z+t*dz)<=radius;
}

export function createWindFlock({root,world,camera,reduced,chime}){
  const batch=buildBirds(root);
  const wakes=reduced?null:wingTrails(root);
  const guide=document.getElementById('flock-guide'),readout=guide.querySelector('dd');
  const medal=document.getElementById('flock-record');
  const previous=new T.Vector3(),relative=new T.Vector3(),centre=new T.Vector3();
  const bird=new T.Vector3(),heading=new T.Vector3();
  const incoming=Array.from({length:VISITORS},()=>new T.Vector3());
  let time,pass,untilNext,joined,side,responded,joinedAt,flap,roll,barrel,record=0;
  try{
    const saved=Number(localStorage.getItem(recordKey));
    if(Number.isSafeInteger(saved) && saved>0)record=saved;
  }catch{}
  function showRecord(){
    medal.textContent=record ? 'Best flight · '+record+(record===1?' flock':' flocks') : 'Best flight · No flocks yet';
  }
  showRecord();
  function reset(){
    pass=barrel=null;time=0;untilNext=1.2;joined=0;side=1;flap=false;roll=-10;joinedAt=-10;
    guide.hidden=true;
    wakes?.reset();
    batch.finish();
  }
  reset();
  function recruit(){
    responded=true;
    joined++;joinedAt=time;
    side*=-1;
    if(joined>record){
      record=joined;showRecord();
      try{localStorage.setItem(recordKey,String(record));}catch{}
    }
    chime(joined,true);
  }
  function moveFlock(p,dt,input){
    if(!pass && !p.flight?.roll && time>=untilNext){
      pass=planCrossing(world,p,side,joined,input);
      untilNext=time+2;
      if(pass){
        responded=false;
        flockCentre(pass,world,centre);
        previous.subVectors(centre,p);
      }
    }
    if(!pass)return;
    pass.age+=dt;
    flockCentre(pass,world,centre);
    relative.subVectors(centre,p);
    if(!responded && crossedFlock(previous,relative,pass.radius))recruit();
    previous.copy(relative);
    if(pass.age>pass.duration+2.4){
      if(!responded)side*=-1;
      untilNext=time+(responded?6.4+Math.min(joined,5):4.4);
      pass=null;
    }
  }
  function crossing(){
    const age=pass.age, t=age-pass.duration;
    const size=ease(age/.75)*(1-ease((t-1.15)/1.25));
    const yaw=Math.atan2(pass.vx,-pass.vz);
    for(let i=0;i<VISITORS;i++){
      const angle=i*2.4+time*.44;
      const across=5.1*Math.cos(angle)+1.9*Math.sin(i*2.1);
      const ahead=6*Math.sin(angle)+i*.6-3.5;
      const x=centre.x+across*pass.dx-ahead*pass.dz;
      const z=centre.z+across*pass.dz+ahead*pass.dx;
      const y=centre.y+1.6*Math.sin(i*1.7+time*.85)+.4*Math.cos(time*3+i);
      bird.set(x,Math.max(y,flightSurfaceAt(world,x,z)+1.45),z);
      if(!responded)incoming[i].copy(bird);
      if(responded && i<2 && joined<=PAIRS)continue;
      const far=clamp(relative.length()/95,0,1);
      batch.draw(bird,yaw+.42*Math.sin(angle),.11*Math.sin(angle*2),.48*Math.cos(angle),time*(reduced?6:16)+i*5,size*(1.22+far*.64));
      if(i>=2 && i<5 && !responded)wakes?.stroke(i-2,bird,size*.19*far,time);
    }
  }
  function formation(p){
    const count=Math.min(joined,PAIRS);
    // Keep the formation on the flight axis. Following the tangent of
    // the corkscrew would whip the entire flock across the camera.
    const yawAxis=barrel?.heading??p.heading;
    const dx=Math.sin(yawAxis),dz=-Math.cos(yawAxis);
    const baseX=p.x+dz*(barrel?.across??0),baseZ=p.z-dx*(barrel?.across??0);
    const baseY=p.y-(barrel?.up??0);
    // Spread successive pairs across the view even when the player flies in first person.
    const span=Math.min(1,camera.aspect*Math.tan(camera.fov*Math.PI/360));
    const behind=clamp((p.x-camera.position.x)*dx+(p.z-camera.position.z)*dz,0,9);
    const pitch=clamp(barrel?.trim??p.pitch,-.59,.58);
    for(let i=0;i<count*2;i++){
      const pair=Math.floor(i/2), s=i%2?1:-1;
      const a=time*1.2+i*2.7;
      const turn=clamp((time-roll-pair*.16)/1.45,0,1);
      const wave=reduced?0:Math.sin(turn*Math.PI)**2;
      const lead=3.9+Math.max(0,4.6-behind)+pair*2.85+.64*Math.sin(a*.8)+wave*.85;
      const lateral=s*span*((lead+behind)*(.295+.122*pair)+.2*Math.cos(a)+wave*1.25);
      const x=baseX+lead*dx-lateral*dz,z=baseZ+lead*dz+lateral*dx;
      const y=baseY+.45+pair*.32+Math.sin(pitch)*lead+.55*Math.sin(a*.86)+p.bank*lateral*.45+wave*3.2;
      bird.set(x,y,z);
      const entering=pair===joined-1 ? 1-ease((time-joinedAt)/1.15) : 0;
      if(entering){
        bird.lerp(incoming[i%2],entering);
        bird.y+=Math.sin(Math.PI*entering)*1.7;
      }
      bird.y=Math.max(bird.y,flightSurfaceAt(world,bird.x,bird.z)+1.3);
      const wingbeat=time*(reduced?7:14.2)+i*3.7;
      const yaw=yawAxis-entering*(pass?.side??1)*1.57+.069*Math.cos(a);
      const bank=p.bank*.78+.18*Math.sin(a)+s*(reduced?0:TAU*ease(turn));
      batch.draw(bird,yaw,pitch*.58+.073*Math.sin(a)+.23*Math.sin(turn*TAU),bank,wingbeat,1.05);
      const shine=Math.max(wave,Math.sin(entering*Math.PI));
      if(shine>.01)wakes?.stroke(3+i,bird,.065*shine,time);
      else wakes?.clear(3+i);
    }
  }
  function message(p,input){
    if(time-roll<1.8)return 'Wing wave  ·  '+2*Math.min(joined,PAIRS)+' wingmates';
    if(time-joinedAt<4.6){
      const key=input.pad?'bottom button':input.touch?'Flap':'F';
      return (joined===1?'Flock joined':joined+' flocks joined')+'  ·  Tap '+key+' for a wave';
    }
    if(!pass || responded || pass.age>pass.duration+.4)return '';
    camera.getWorldDirection(heading);
    if(relative.dot(heading)<=0)return '';
    const angle=wrapAngle(Math.atan2(pass.x-p.x,p.z-pass.z)-p.heading);
    const aligned=Math.abs(angle)<.12 || Math.abs(Math.sin(angle))*relative.length()<pass.radius*.76;
    const cue=aligned?'Glide through flock':angle<0?'←  Bank left to join':'Bank right to join  →';
    return cue+'  ·  '+Math.round(relative.length())+' m';
  }
  function frame(p,dt,input){
    if(p.cruising){
      time+=dt;
      moveFlock(p,dt,input);
      const rolling=p.flight?.roll;
      const joinRoll=!reduced && rolling && rolling!==barrel;
      barrel=rolling;
      if(joined && (joinRoll || !flap && input.flap) && time-roll>2.3){
        roll=time;chime(3+joined,false);
      }
    }
    flap=input.flap;
    wakes?.start(camera);
    if(!pass || responded)for(let i=0;i<3;i++)wakes?.clear(i);
    if(pass)crossing();
    if(joined)formation(p);
    batch.finish();
    const cue=p.cruising && input.visible && !barrel ? message(p,input) : '';
    guide.hidden=!cue;
    if(readout.textContent!==cue)readout.textContent=cue;
  }
  return {frame,reset,diagnostics:()=>({
    joined,best:record,wingmates:2*Math.min(joined,PAIRS),wave:time-roll<2.3,
    target:pass&&!responded ? {x:centre.x,y:centre.y,z:centre.z,radius:pass.radius,seconds:pass.duration-pass.age} : null,
  })};
}
