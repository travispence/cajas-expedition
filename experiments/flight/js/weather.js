import * as THREE from '../vendor/three.module.js';

const {smoothstep,lerp,euclideanModulo:wrap}=THREE.MathUtils;
// A short, repeatable afternoon squall. The clock and storm track can be
// explored independently, so scrubbing time never jumps between storms.
const fronts={
  clear:[0,0,0,0], rain:[.55,.72,0,0], storm:[1,1,0,0],
  hail:[.88,.32,1,0], clearing:[.13,0,0,1]
};
const sequence=[[0,'clear'],[12,'clear'],[27,'rain'],[38,'storm'],[46,'hail'],[52,'rain'],
  [65,'clearing'],[80,'clearing'],[104,'clear'],[135,'clear']];

export function sampleWeather(hour,seconds,override='auto'){
  hour=wrap(hour,24);
  const t=wrap(seconds,135);
  const i=sequence.findIndex(([end])=>end>t);
  const [start,from]=sequence[i-1], [end,to]=sequence[i];
  const f=smoothstep(t,start,end);
  const [cover,rain,hail,bow]=Object.hasOwn(fronts,override)?fronts[override]:
    fronts[from].map((v,j)=>lerp(v,fronts[to][j],f));
  const angle=(hour-6)*Math.PI/12, height=Math.sin(angle);
  const day=smoothstep(height,-.20,.12);
  const gold=(1-smoothstep(Math.abs(height),.04,.46))*day;
  const rainbow=bow*smoothstep(height,0,.08)*(1-smoothstep(height,.47,.66));
  // The clearing part of the weather cycle stays wet even at noon or in
  // darkness, when its rainbow cannot be seen. Scrubbing is deterministic.
  const wetness=Math.min(1,rain*1.23+hail*.83+bow*.66);
  return {hour,seconds,front:override,cover,rain,hail,rainbow,wetness,day,gold,angle,
    sunset:hour>12 && height>0 && height<.35 && cover<.4};
}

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
    uniforms:{clock:{value:0},strength:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying float fade;
      void main(){
        vec3 speed=vec3(3.8,${hail?'-14.':'-10.'},-2.28);
        vec3 p=mod(position+speed*clock-cameraPosition+18.,36.)-18.;
        ${hail?'':'p+=speed*.024*float(gl_VertexID%2);'}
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
  function paint(key,night,noon,dusk,storm){
    const color=out[key]??=new THREE.Color();
    return color.setHex(night).lerp(tint.setHex(noon),day).lerp(tint.setHex(dusk),gold).lerp(tint.setHex(storm),cover*day);
  }
  paint('top',0x07132b,0x205886,0x48406e,0x354555);
  paint('horizon',0x273451,0xc4dce3,0xffb377,0x819199);
  paint('cloud',0x293655,0xfff6e4,0xfda777,0x84919f);
  paint('water',0x091528,0x164b4e,0x473746,0x203c46);
  paint('plants',0x28364d,0xffffff,0xffdfaf,0xbecdd3);
  paint('sun',0x97bcff,0xffedcf,0xffa05e,0xcedae6);
  paint('ground',0x141824,0x665a43,0x5c4734,0x454949);
  return out;
}

export function livingWeather({scene,hemi,sun,ambient,sunDirection,reduced,software}){
  const $=id=>document.getElementById(id);
  const range=$('weather-clock'), label=$('weather-hour'), pause=$('weather-pause');
  let hour=15.25, seconds=0, frame=null, drops=[];
  const duration=32;
  const sunRay=new THREE.Vector3(), palette={
    top:new THREE.Color(),horizon:new THREE.Color(),cloud:new THREE.Color(),
    water:new THREE.Color(),plants:new THREE.Color(),sun:sun.color,ground:hemi.groundColor,
  };
  pause.checked=reduced;
  range.oninput=()=>{hour=+range.value/60;pause.checked=true;};
  function reset(){
    for(const d of drops)d.visible=false;
    frame=null;
  }
  function update(world,dt,distance,replay){
    if(!pause.checked && !replay){seconds+=dt;hour=wrap(hour+dt/duration,24);}
    const minutes=Math.floor(hour*60);
    if(+range.value!==minutes)range.value=minutes;
    const clock=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    if(label.textContent!==clock)label.textContent=clock;
    // Field walks can replay the squall without changing the player's clock.
    frame=replay ? sampleWeather(replay.hour,replay.seconds) : sampleWeather(hour,seconds,$('weather-front').value);
    const {day,cover,rain,hail,angle}=frame;
    const strength=day*(1-.86*cover);
    const {top,horizon,cloud,water,plants}=paintWeatherColours(frame,palette);
    sunRay.set(Math.cos(angle),Math.sin(angle),-.14).normalize();
    sunDirection.copy(sunRay).multiplyScalar(sunRay.y<0?-9000:9000);
    sun.position.copy(sunDirection);
    sun.intensity=2.85*strength+.32*(1-day);
    hemi.color.copy(horizon);
    hemi.intensity=.48+1.26*day;
    ambient.intensity=.045+.105*day;
    scene.fog.far=distance*(1-.78*cover);
    scene.fog.near=scene.fog.far*(.34-.28*cover);
    scene.fog.color.copy(horizon);
    scene.background.copy(horizon);
    world.setLivingSky(frame,{top,horizon,cloud,water,plants,sunRay,strength});
    if(reduced || software)return;
    if(!drops.length && rain+hail>0){
      drops=[precipitation(false),precipitation(true)];
      scene.add(...drops);
    }
    drops.forEach((d,i)=>{
      const level=i?hail:rain;
      d.visible=level>.015;
      d.material.uniforms.clock.value=replay?.clock??seconds;
      d.material.uniforms.strength.value=level*(i ? .87 : .39)*(.35+.65*day);
    });
  }
  return {update,reset,get frame(){return frame;}};
}
