import * as THREE from '../vendor/three.module.js';

// Linear filtering of two packed bytes keeps sub-metre heights available on
// WebGL devices without depending on floating point texture filtering.
export function mountainLight(meta,heights,base) {
  const data=new Uint8Array(heights.length*2);
  for(let i=0;i<heights.length;i++){
    const h=Math.round(heights[i]*8);
    data[i*2]=h>>8;
    data[i*2+1]=h&255;
  }
  const map=new THREE.DataTexture(data,meta.nx,meta.ny,THREE.RGFormat);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return {
    uMassif:{value:map},
    uMapScale:{value:new THREE.Vector2(1/(meta.nx*meta.cell),-1/(meta.ny*meta.cell))},
    uDatum:{value:base}, uMist:{value:.25}, uDetail:{value:1}
  };
}

// The same relief field casts distant shadows and traces reflected skylines.
// For the valley mist, integrate only the visible part of the view ray,
// with density concentrated above the ground and below the cloud ceiling.
export const horizonGLSL=`
uniform sampler2D uMassif;
uniform vec2 uMapScale;
uniform float uDatum,uMist,uDetail;
float mountain(vec2 p){
  return dot(texture2D(uMassif,p*uMapScale+.5).rg,vec2(256.,1.))*(255./8.)-uDatum;
}
float horizon(vec3 eye, vec3 ray){
  float slope=-2.;
  float stepLength=55.;
  vec2 heading=ray.xz/max(.001,length(ray.xz));
  for(int i=0;i<11;i++){
    if(i>=7 && uDetail<.5)break;
    float h=mountain(eye.xz+heading*stepLength);
    slope=max(slope,(h-eye.y-4.)/stepLength);
    stepLength*=uDetail<.5?1.91:1.53;
  }
  return slope*inversesqrt(1.+slope*slope);
}
`;
export const alpineGLSL=horizonGLSL+`
vec3 valleyLight(vec3 col,vec3 point,vec3 sun,float time){
  vec3 delta=point-cameraPosition;
  float d=length(delta);
  if(d<60. || uMist<=0.)return col;
  vec3 dir=delta/d;
  float viewLight=pow(max(0.,dot(dir,sun)),5.);
  float extent=min(d,5200.);
  float mist=0., rays=0.;
  float samples=uDetail<.5?3.:6.;
  for(int i=0;i<6;i++){
    if(float(i)>=samples)break;
    vec3 p=cameraPosition+dir*((float(i)+.5)*extent/samples);
    vec2 flow=p.xz*.0018+time*vec2(-.007,.004);
    float billow=n2(flow);
    float floorHeight=mountain(p.xz);
    float layer=1.-smoothstep(22.,265.,abs(p.y-floorHeight-65.-100.*(billow-.5)));
    float density=layer*smoothstep(.26,.77,billow)*(1.-smoothstep(1040.,1420.,p.y));
    mist+=density;
    vec2 cloudUV=(p.xz-sun.xz*p.y/max(.18,sun.y))*.003+time*vec2(-.009,.003);
    rays+=smoothstep(.48,.70,n2(cloudUV))*(.24+density);
  }
  float path=extent/samples;
  float veil=min(.77,1.-exp(-mist*path*.00155*uMist));
  vec3 ambient=mix(vec3(.38,.54,.65),vec3(.72,.55,.38),1.-smoothstep(.26,.61,sun.y));
  return mix(col,ambient,veil)+vec3(1.,.82,.56)*rays*path*.00023*viewLight*uMist;
}
`;

// A small moving shadow frustum resolves feet and feather tips without
// drawing the entire massif into a shadow map. Ridges use the DEM above.
export function playerShadows(renderer,scene,sun,world,condor,hiker) {
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  sun.castShadow=true;
  scene.add(sun.target);
  const shadow=sun.shadow;
  shadow.mapSize.set(512,512);
  Object.assign(shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:118});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias=.022;
  shadow.bias=-.00016;
  shadow.autoUpdate=false;
  shadow.needsUpdate=true;
  shadow.intensity=0;
  const direction=new THREE.Vector3();
  const focus=new THREE.Vector3();
  return (light,enabled,subject)=>{
    const actor=condor.group.visible?condor.group:hiker.group;
    const p=subject ? focus.set(subject.x,subject.y,subject.z) : actor.position;
    const altitude=p.y-world.sampleHeight(p.x,p.z);
    direction.copy(light).normalize();
    const casts=enabled && (subject || (actor.visible && actor.parent.visible)) && altitude<28 && direction.y>.15;
    shadow.intensity=casts ? .83*(1-THREE.MathUtils.smoothstep(altitude,16,28)) : 0;
    shadow.needsUpdate=casts || !shadow.map;
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(direction,44);
  };
}
