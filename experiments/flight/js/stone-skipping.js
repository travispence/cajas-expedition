import * as T from '../vendor/three.module.js';
import {clamp,wrapAngle} from './motion.js';
import {makeGlove} from './butterflies.js';

const gravity=9.81;
const recordKey='cajas-stone-skips-v1';
const $=id=>document.getElementById(id);

// Find open water down the chosen line, leaving room for a second bounce.
// The walking ground includes boulders. Don't offer a cast over a tall lip.
export function skipTarget(world,p,heading=p.heading){
  const dx=Math.sin(heading), dz=-Math.cos(heading), y=p.y-.74;
  for(let d=1;d<=18;d++){
    const x=p.x+dx*d,z=p.z+dz*d;
    if(world.sampleHeight(x,z)>y-.16)return null;
    if(d<7)continue;
    const level=world.sampleWaterLevel(x,z);
    if(level===undefined || y-level>4.4 || level>y-.24)continue;
    if(world.sampleWaterLevel(x+3*dx,z+3*dz)!==level)continue;
    return {x,z,level,d,dx,dz,y};
  }
  return null;
}

// The stone spins fastest in the gold band. Outside it, the flatter face
// loses more horizontal momentum with each contact. Timing is optional.
export function castStone(target,power){
  const quality=clamp(1-Math.abs(power-.8)*3,0,1);
  const speed=13+9*quality, duration=target.d/speed;
  return {
    x:target.x-target.dx*target.d, z:target.z-target.dz*target.d, y:target.y,
    dx:target.dx,dz:target.dz,level:target.level,quality,speed,
    vy:(target.level-target.y)/duration+gravity*duration*.5,
    count:0,done:false,age:0,
  };
}

export function stepStone(stone,dt,world,impact){
  // A step is shorter than the small stones in the shallows. Resolve hits
  // at the exact water plane, carrying unused time into the next arc.
  while(!stone.done && dt>0){
    let step=Math.min(.01,dt);
    const hit=(stone.vy+Math.sqrt(stone.vy**2+2*gravity*Math.max(0,stone.y-stone.level)))/gravity;
    step=Math.min(hit,step);
    stone.x+=stone.dx*stone.speed*step;
    stone.z+=stone.dz*stone.speed*step;
    stone.y+=stone.vy*step-gravity*step*step*.5;
    stone.vy-=gravity*step;
    dt-=step;
    stone.age+=step;
    const level=world.sampleWaterLevel(stone.x,stone.z);
    const ground=world.sampleHeight(stone.x,stone.z);
    if(ground>stone.y+.025 || (stone.count>0 && level!==stone.level)){
      stone.done=true;
    }else if(step===hit){
      if(level!==stone.level){stone.done=true;break;}
      stone.y=level;
      stone.count++;
      impact(stone);
      stone.speed*=.69+.16*stone.quality;
      stone.vy=stone.count===1?1.55+.71*stone.quality:-stone.vy*(.71+.13*stone.quality);
      if(stone.speed<5.9 || stone.vy<.55 || stone.count>=9)stone.done=true;
    }
  }
}

function waterEffects(root,world,reduced){
  const geometry=new T.BufferGeometry();
  const white=new T.Color('#efffff'), dark=new T.Color('#236779');
  // Paired dark/light arcs read against both sky reflection and dark water.
  const slots=9,segments=32;
  const capacity=slots*(segments*2*6+12*3);
  const position=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const colour=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',position);geometry.setAttribute('color',colour);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    transparent:true,depthWrite:false,toneMapped:false}));
  mesh.frustumCulled=false;mesh.visible=false;
  mesh.name='Skipping stone ripples';
  root.add(mesh);
  const waves=[];
  let i=0;
  function dot(x,y,z,c,a){
    position.setXYZ(i,x,y,z);colour.setXYZW(i++,c.r,c.g,c.b,a);
  }
  function frame(dt){
    i=0;
    for(let k=waves.length-1;k>=0;k--){
      const wave=waves[k],{x,y,z}=wave;
      const t=wave.age+=dt;
      if(t>2){waves.splice(k,1);continue;}
      const fade=Math.min(1,(2-t)*.8)*(world.disturbances && !reduced ? .35 : 1);
      const radius=.09+Math.sqrt(t)*1.02;
      for(let s=0;s<segments;s++){
        const a=s*Math.PI*2/segments,b=(s+1)*Math.PI*2/segments;
        const ax=Math.cos(a),az=Math.sin(a),bx=Math.cos(b),bz=Math.sin(b);
        if(world.sampleWaterLevel(x+radius*ax,z+radius*az)!==wave.level)continue;
        for(let j=0;j<2;j++){
          const tint=j?dark:white, r=radius-j*.11, w=r+.047+.041*fade;
          dot(x+ax*r,y,z+az*r,tint,fade);
          dot(x+ax*w,y,z+az*w,tint,fade);
          dot(x+bx*r,y,z+bz*r,tint,fade);
          dot(x+bx*r,y,z+bz*r,tint,fade);
          dot(x+ax*w,y,z+az*w,tint,fade);
          dot(x+bx*w,y,z+bz*w,tint,fade);
        }
      }
      if(!reduced && t<.6)for(let j=0;j<12;j++){
        const h=(1.3+1.5*Math.sin(j*4.1)**2)*t-gravity*t*t*.5;
        if(h<=0)continue;
        const angle=j*2.4,u=Math.cos(angle),v=Math.sin(angle),width=.036+.015*(j%3);
        const px=x+u*t*1.36,pz=z+v*t*1.36;
        dot(px-v*width,y+h,pz+u*width,white,1);
        dot(px+v*width,y+h,pz-u*width,white,1);
        dot(px+u*.055,y+h+.13,pz+v*.055,white,1);
      }
    }
    geometry.setDrawRange(0,i);
    mesh.visible=i>0;
    if(i)position.needsUpdate=colour.needsUpdate=true;
  }
  return {frame,clear(){waves.length=0;mesh.visible=false;},
    land({x,y,z}){waves.push({x,y:y+.036,z,level:y,age:0});if(waves.length>slots)waves.shift();}};
}

export function createSkipping({root,world,camera,hiker,reduced,splash}){
  const group=new T.Group();
  group.name='Skipping stones';
  group.visible=false;
  root.add(group);
  const surface=new T.IcosahedronGeometry(.105,2);
  const vertices=surface.attributes.position,shades=[],tint=new T.Color();
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const vein=Math.abs(x+.23*z-.22*y-.02);
    tint.set(vein<.009?'#c6c7b8':vein<.018?'#7e8986':'#46545b');
    tint.toArray(shades,shades.length);
    vertices.setXYZ(i,x*1.14,y*(.94+.65*x),z*.91);
  }
  surface.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  const pebble=new T.Mesh(surface,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.56}));
  pebble.scale.y=.46;
  const aim=new T.Mesh(new T.RingGeometry(.47,.59,32),
    new T.MeshBasicMaterial({color:'#ffdb73',side:T.DoubleSide,toneMapped:false}));
  aim.rotation.x=-Math.PI/2;
  const glove=makeGlove(true).group;
  const grip=new T.Vector3(),launch=new T.Vector3(),turn=new T.Quaternion(),angles=new T.Euler();
  group.add(pebble,aim,glove);
  const effects=waterEffects(group,world,reduced);
  const button=$('stone-call'),meter=$('stone-meter'),score=$('stone-score'),record=$('stone-record');
  const shortcut=button.querySelector('kbd');
  const ray=new T.Vector3(),eye=new T.Vector3();
  let target=null,stone=null,source='',charge=0,linger=0,probe=0,available=false,high=0,newBest=false;
  let windup=0,swing=1;
  try{
    const saved=Number(localStorage.getItem(recordKey));
    if(Number.isInteger(saved) && saved>0 && saved<=9)high=saved;
  }catch{}
  function showRecord(){
    record.textContent=high?'Best throw · '+high+(high===1?' skip':' skips'):'Best throw · No skips yet';
  }
  showRecord();
  function cancel(){
    source='';charge=0;aim.visible=false;meter.hidden=true;
  }
  function reset(){
    cancel();effects.clear();group.visible=false;
    available=false;button.hidden=score.hidden=true;
    stone=target=null;probe=linger=windup=0;swing=1;
  }
  function begin(p,device){
    if(!available || source || stone && !stone.done)return false;
    target=skipTarget(world,p);
    if(!target)return false;
    source=device;charge=0;linger=0;stone=null;windup=0;swing=1;
    return true;
  }
  function power(){return reduced?.8:1-Math.abs(1-charge%2);}
  function release(device){
    if(device!==source || !source)return false;
    stone=castStone(target,power());
    newBest=false;linger=0;swing=0;
    cancel();
    return true;
  }
  function tap(p,clientX,clientY){
    if(!available || source || stone&&!stone.done || !target)return false;
    ray.set(2*clientX/innerWidth-1,1-2*clientY/innerHeight,.5).unproject(camera).sub(camera.position).normalize();
    if(ray.y>=-.001)return false;
    const t=(target.level-camera.position.y)/ray.y;
    if(t<=0 || t>85)return false;
    eye.copy(camera.position).addScaledVector(ray,t);
    if(world.sampleWaterLevel(eye.x,eye.z)!==target.level)return false;
    const angle=Math.atan2(eye.x-p.x,p.z-eye.z);
    if(Math.abs(wrapAngle(angle-p.heading))>1.1)return false;
    const towards=skipTarget(world,p,angle);
    if(!towards)return false;
    stone=castStone(towards,.64);newBest=false;linger=0;swing=0;
    return true;
  }
  function impact(s){
    effects.land(s);
    world.disturbances?.splash(s.x,s.z,s.level,1);
    splash(s.count);
    if(s.count>high){
      high=s.count;newBest=true;showRecord();
      try{localStorage.setItem(recordKey,String(high));}catch{}
    }
  }
  function throwPose(dt,first){
    const holding=!!source;
    if(holding)windup=clamp(windup+dt*4,0,1);
    else if(stone)swing=Math.min(1,swing+dt*(reduced?10:2.25));
    else windup=Math.max(0,windup-dt*5);
    const sweep=clamp(swing/.45,0,1);
    const amount=holding||!stone?windup:Math.max(windup,sweep)*(1-clamp((swing-.46)/.54,0,1));
    glove.visible=first && amount>0;
    if(amount>0 || stone?.age===0){
      const forward=holding?0:sweep;
      if(first){
        const x=Math.min(.29,camera.aspect*.195)+.035-.13*forward;
        glove.position.set(x,-.168-.3*(1-amount)+.071*forward,-.44-.12*forward)
          .multiplyScalar(1.85).applyQuaternion(camera.quaternion).add(camera.position);
        turn.setFromEuler(angles.set(.26,.5+forward*.52,.24,'YXZ'));
        glove.quaternion.copy(camera.quaternion).multiply(turn);
        glove.scale.setScalar(1.85);
        glove.localToWorld(grip.set(-.004,.053,-.056));
      }else hiker.skippingPose(amount,forward,grip);
      if(stone?.age===0)launch.copy(grip);
    }
    const inHand=holding || !!stone && swing<.32;
    if(inHand){
      pebble.position.copy(grip);
      if(first)pebble.quaternion.copy(glove.quaternion);
      else pebble.rotation.set(.12,0,-.15);
      pebble.scale.setScalar(first?.75:.48);pebble.scale.y*=.38;
    }
    return inHand;
  }
  function frame(p,dt,input){
    group.visible=true;
    available=input.visible && input.still && p.pitch<.31;
    probe-=dt;
    if(!source && probe<=0){
      target=available?skipTarget(world,p):null;
      probe=.19;
    }
    if(source && (!available || Math.abs(wrapAngle(p.heading-Math.atan2(target.dx,-target.dz)))>.18))cancel();
    if(source){
      charge+=dt;
      aim.position.set(target.x,target.level+.045,target.z);
      meter.style.setProperty('--power',(100*power()).toFixed(1)+'%');
    }
    const inHand=throwPose(dt,input.first);
    if(stone && !stone.done && !inHand){
      stepStone(stone,dt,world,impact);
      pebble.position.copy(stone).lerp(launch,Math.max(0,1-stone.age/.15));
      pebble.scale.set(1,.46,1);
      pebble.rotation.set(.22*Math.sin(stone.age*14),stone.age*19,.24);
      if(stone.done)linger=2.65;
    }else linger=Math.max(0,linger-dt);
    const moving=!!stone&&!stone.done;
    pebble.visible=moving||inHand;aim.visible=!!source;
    effects.frame(dt);
    const show=available && target && !moving;
    button.hidden=!show;
    if(show){
      const key=input.pad?'RB':'K';
      if(shortcut.textContent!==key)shortcut.textContent=key;
    }
    meter.hidden=!show || !source || reduced;
    score.hidden=!input.visible || !!source || !(linger>0 || moving && stone.count);
    if(!score.hidden){
      const count=stone.count;
      const message=count ? count+(count===1?' skip':' skips')+(moving?'':newBest?' · New best!':' · Best '+high) : 'Caught the bank';
      if(score.textContent!==message)score.textContent=message;
    }
  }
  return {frame,reset,begin,cancel,release,tap,get busy(){return !!source || !!stone&&!stone.done;},
    diagnostics:()=>({available:!button.hidden,charging:!!source,power:power(),moving:!!stone&&!stone.done,
      count:stone?.count??0,best:high})};
}
