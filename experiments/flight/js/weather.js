import * as THREE from '../vendor/three.module.js';

import { FLOW, PERIOD, START_HOUR, SECONDS_PER_HOUR, clockMinutes, strikesFor, weatherAt, wrap } from './weather-field.js';
import { sampleSequence, DURATION } from './satellite-weather.js';
import { gustAt } from './landscape-weather.js';
import { createLightning } from './lightning.js';
export { sampleWeather } from './weather-field.js';

// World-space drops wrap around the eye in a 36 m cube. Depth testing lets
// nearby trees and animals occlude the precipitation. No per-drop CPU updates.
function precipitation(hail){
  const count=hail?1700:3400;
  const points=new Float32Array(count*(hail?3:6));
  let seed=12345;
  for(let i=0;i<count;i++){
    const at=i*(hail?3:6);
    for(let j=0;j<3;j++){
      seed=seed*16807%2147483647;
      points[at+j]=seed/2147483647*36;
    }
    if(!hail)points.copyWithin(at+3,at,at+3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
  const material=new THREE.ShaderMaterial({
    uniforms:{clock:{value:0},strength:{value:0},gust:{value:1}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,gust;
      varying float fade;
      void main(){
        vec2 flow=vec2(${FLOW.x},${FLOW.z});
        float fall=${hail?'14.':'10.'};
        // Shear each falling column over its short descent. Applying gust to
        // the entire elapsed time would teleport drops whenever wind changes.
        float y=mod(position.y-fall*clock-cameraPosition.y+18.,36.)-18.;
        float drift=5.83*(clock-(gust-1.)*y/fall);
        vec3 p=vec3(0.,y,0.);
        p.xz=mod(position.xz+flow*drift-cameraPosition.xz+18.,36.)-18.;
        ${hail?'':'p+=vec3(flow.x*5.83*gust,-fall,flow.y*5.83*gust)*.024*float(gl_VertexID%2);'}
        float d=length(p);
        fade=smoothstep(1.,3.,d)*(1.-smoothstep(11.,18.,d));
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
        gl_PointSize=clamp(22./max(1.,d),1.,5.);
      }`,
    fragmentShader:`
      uniform float strength;
      varying float fade;
      void main(){
        ${hail?'if(distance(gl_PointCoord,vec2(.5))>.5)discard;':''}
        gl_FragColor=vec4(.83,.92,1.,fade*strength);
      }`
  });
  const drops=hail?new THREE.Points(geometry,material):new THREE.LineSegments(geometry,material);
  drops.frustumCulled=false;
  drops.visible=false;
  drops.name=hail?'Hail':'Rain';
  return drops;
}

const tint=new THREE.Color();
export function paintWeatherColours(frame,out={}){
  const {day,gold,cover}=frame;
  function paint(key,night,noon,dusk,storm,amount=cover){
    const color=out[key]??=new THREE.Color();
    return color.setHex(night).lerp(tint.setHex(noon),day).lerp(tint.setHex(dusk),gold).lerp(tint.setHex(storm),amount*day);
  }
  const skyCover=cover*(1-(frame.aloft??0));
  paint('top',0x07132b,0x1e588c,0x283a74,0x203449,skyCover);
  paint('horizon',0x273451,0xc4dce3,0xff955e,0x4c6277,skyCover);
  paint('cloud',0x293655,0xfff6e4,0xffac75,0x95a9bf);
  paint('water',0x091528,0x164b4e,0x473746,0x203c46);
  paint('plants',0x28364d,0xffffff,0xffdfaf,0xa7bac4);
  paint('sun',0x97bcff,0xffedcf,0xffa05e,0xb4d1e6);
  paint('ground',0x141824,0x665a43,0x5c4734,0x454949);
  return out;
}

export function weatherLighting({scene,hemi,sun,ambient,sunDirection,reduced,software}){
  let drops=[],bolt=null;
  const sunRay=new THREE.Vector3(), palette={
    top:new THREE.Color(),horizon:new THREE.Color(),cloud:new THREE.Color(),
    water:new THREE.Color(),plants:new THREE.Color(),sun:sun.color,ground:hemi.groundColor,
  };
  function clear(){
    for(const d of drops)d.visible=false;
    bolt?.update(null);
  }
  function apply(world,frame,distance,scans,eye){
    const {day,cover,rain,hail,angle,flash}=frame;
    const strength=day*(1-.91*cover);
    const {top,horizon,cloud,water,plants}=paintWeatherColours(frame,palette);
    if(frame.sunVector)sunRay.fromArray(frame.sunVector);
    else sunRay.set(Math.cos(angle),Math.sin(angle),-.14).normalize();
    sunDirection.copy(sunRay).multiplyScalar(sunRay.y<0?-9000:9000);
    sun.position.copy(sunDirection);
    sun.intensity=2.85*strength+.32*(1-day);
    // Diffuse cloud light keeps a sheltered animal readable as the direct
    // sun disappears behind the storm.
    hemi.color.copy(horizon).lerp(cloud,.36*cover*day);
    hemi.intensity=.48+1.26*day+flash*.61;
    ambient.intensity=.045+.105*day+flash*.085;
    scene.fog.far=distance*(1-.675*cover);
    scene.fog.near=scene.fog.far*(.34-.28*cover);
    scene.fog.color.copy(horizon);
    scene.background.copy(horizon);
    world.setLivingSky(frame,{top,horizon,cloud,water,plants,sunRay,strength,scans});
    if(software)return;
    if(!bolt && frame.strike){
      bolt=createLightning();
      scene.add(bolt.mesh);
    }
    bolt?.update(frame.strike,frame.aloft);
    if(reduced)return;
    if(!drops.length && rain+hail>0){
      drops=[precipitation(false),precipitation(true)];
      scene.add(...drops);
    }
    drops.forEach((d,i)=>{
      const level=i?frame.hailHere:frame.rainHere;
      d.visible=level>.015;
      const u=d.material.uniforms;
      // The light can be held while a player frames a photograph.
      // Falling drops stay in the same local air as the leaves.
      const local=frame.replay?frame.clock:world.windTime??frame.clock;
      u.clock.value=local;
      u.gust.value=frame.wind.gain*(.83+.32*gustAt(eye.x,eye.z,local));
      u.strength.value=level*(i ? .93 : .32)*(.35+.65*day)*(1-.68*frame.shelter);
    });
  }
  return {clear,apply};
}

export function livingWeather({scene,hemi,sun,ambient,sunDirection,reduced,software,observer}){
  const $=id=>document.getElementById(id);
  const range=$('weather-clock'), label=$('weather-hour'), pause=$('weather-pause'), front=$('weather-front');
  let hour=START_HOUR, time=0, frame=null, archive=null, origin=null, strikes=null;
  let revision=0, lightning=!reduced, reference=false, beforeArchive=null;
  const light=weatherLighting({scene,hemi,sun,ambient,sunDirection,reduced,software});
  pause.checked=reduced;
  function releaseArchive(){
    if(!archive)return;
    archive.dispose();
    archive=null;
    beforeArchive=null;
    reference=false;
    if(front.value==='satellite')front.value='auto';
    front.querySelector('[value=satellite]')?.remove();
  }
  function snapshot(){
    return {time,hour,archive,reference,beforeArchive,origin:origin&&{...origin},front:front.value,paused:pause.checked};
  }
  function bindArchive(sequence){
    if(sequence===archive)return;
    const previous=beforeArchive??snapshot();
    releaseArchive();
    if(!sequence)return;
    beforeArchive=previous;
    archive=sequence;
    // A visit can restore a previously released GPU texture from its retained bytes.
    archive.map.needsUpdate=true;
    const option=new Option('Satellite replay','satellite');
    option.disabled=true;
    front.add(option);
    front.value='satellite';
  }
  function restore(state){
    bindArchive(state.archive);
    ({time,hour,reference,beforeArchive}=state);
    origin=state.origin&&{...state.origin};
    strikes=null;front.value=state.front;pause.checked=state.paused;revision++;
  }
  range.oninput=()=>{releaseArchive();hour=+range.value/60;pause.checked=true;revision++;};
  front.onchange=()=>{releaseArchive();revision++;};
  function reset(){
    light.clear();
    frame=origin=strikes=null;
    revision++;
  }
  function anchor({x,z}){
    origin={x,z};
    strikes=null;
  }
  // The strip runs on the storm's clock, so its strike marks stay accurate
  // even as the observer flies downwind into a different local phase.
  function seek(second,{sunHour,play=false,recenter=false}={}){
    // Capture the eye on the input event. Another viewpoint can be chosen
    // before the next paint, even when the storm itself has been paused.
    if(recenter)anchor(observer());
    releaseArchive();
    time=second;
    if(sunHour!==undefined)hour=wrap(sunHour,24);
    front.value='auto';
    pause.checked=!play;
    revision++;
  }
  function update(world,dt,distance,replay){
    const active=replay?null:archive;
    if(!pause.checked && !replay){
      time+=dt;
      if(!active)hour=wrap(hour+dt/SECONDS_PER_HOUR,24);
      else if(time>=DURATION){time=DURATION;pause.checked=true;}
    }
    const eye=observer();
    if(active){
      frame=sampleSequence(active,time,eye,reference);
      hour=frame.hour;
    }
    const minutes=clockMinutes(hour);
    if(+range.value!==minutes)range.value=minutes;
    const clock=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    if(label.textContent!==clock)label.textContent=clock;
    if(!origin)anchor(eye);
    strikes??=strikesFor(origin,(x,z)=>world.sampleHeight(x,z));
    // The ford and river lessons author their own gauge times. They can
    // borrow the sky without moving the storm or sun in the player's session.
    if(!active)frame=weatherAt(replay
      ? {hour:replay.hour,time:replay.seconds,origin:{x:eye.x,z:eye.z},eye,clock:replay.clock,lightning:false}
      : {hour,time,origin,eye,front:front.value,strikes,lightning});
    if(!replay)frame.seconds=wrap(frame.seconds,PERIOD);
    frame.revision=revision;
    frame.playing=!pause.checked && !replay && dt>0;
    frame.replay=Boolean(replay);
    const canopy=world.canopyCover?.(eye.x,eye.z)??0;
    frame.shelter=canopy ? canopy*(1-THREE.MathUtils.smoothstep(eye.y-world.sampleHeight(eye.x,eye.z),3,10)) : 0;
    light.apply(world,frame,distance,reference?null:active?.map,eye);
  }
  return {
    update,reset,seek,
    observe(sequence,second,play=false){
      bindArchive(sequence);
      time=Math.min(DURATION,Math.max(0,second));
      pause.checked=!play;
      revision++;
    },
    get archive(){return archive;},
    recenter(){anchor(observer());revision++;},
    snapshot,restore,
    returnToWeather(){if(beforeArchive)restore(beforeArchive);},
    get reference(){return reference;},
    set reference(value){reference=Boolean(archive && value);revision++;},
    get frame(){return frame;},
    get lightning(){return lightning;},set lightning(value){lightning=value;revision++;},
  };
}
