import * as THREE from '../vendor/three.module.js';

// One continuous body contact and up to three recovering footfalls. Shared
// uniforms let every patch, including new detail tiles, respond identically.
const points=()=>Array.from({length:4},()=>new THREE.Vector4(0,0,0,0));
const dormant={value:points()};

export function createBrushContact() {
  const pressure=points();
  let next=1;
  function clear() {
    for(const p of pressure) p.w=0;
    next=1;
  }
  function update(pilot,landing,dt) {
    const p=pressure[0];
    if(p.w && Math.hypot(p.x-pilot.x,p.z-pilot.z)>2) clear();
    p.set(pilot.x,pilot.y-1.85,pilot.z,Math.min(1,p.w+dt*6));
    for(let i=1;i<pressure.length;i++) pressure[i].w=Math.max(0,pressure[i].w-dt*.86);
    if(landing) {
      pressure[next].set(landing.x,landing.y,landing.z,1);
      next=next%3+1;
    }
  }
  // A height change per near clump is enough for the Canvas stamps.
  function compression(x,y,z) {
    let weight=0;
    for(const p of pressure){
      if(!p.w || Math.abs(p.y-y)>.65)continue;
      const d=(x-p.x)**2+(z-p.z)**2;
      weight=Math.max(weight,p.w*(1-d/.47));
    }
    return 1-.61*weight;
  }
  return {uniform:{value:pressure},clear,update,compression};
}

export function addBrushContact(shader,brush) {
  shader.uniforms.uFootpath=brush?.uniform ?? dormant;
  shader.vertexShader=`
    uniform vec4 uFootpath[4];
    vec3 bendForHiker(vec3 p, vec3 root, mat3 axes, float flex) {
      vec2 offset=root.xz-uFootpath[0].xz;
      if (uFootpath[0].w==0. || dot(offset,offset)>12.25) return p;
      vec3 blade=axes*p;
      float tip=max(0.,blade.y);
      vec2 push=vec2(0.);
      float pressure=0.;
      for(int i=0;i<4;i++){
        vec4 foot=uFootpath[i];
        vec2 d=root.xz+blade.xz*.44-foot.xz;
        float r2=dot(d,d);
        float weight=foot.w*(1.-smoothstep(.0,i==0?.49:.26,r2))*
          (1.-smoothstep(.32,.86,abs(foot.y-root.y)));
        push+=d*(weight*inversesqrt(.01+r2));
        pressure=max(pressure,weight);
      }
      // Deflect the exposed tips in world space. Keep roots buried and
      // respect nonuniform instance scale and yaw when returning to local.
      float lean=flex*min(.58,tip)*smoothstep(.0,.14,tip);
      push*=lean*inversesqrt(.64+dot(push,push));
      vec3 drift=vec3(push.x,-.58*lean*pressure,push.y);
      return p+vec3(dot(drift,axes[0]),dot(drift,axes[1]),dot(drift,axes[2]))/
        max(vec3(.0001),vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
    }
  `+shader.vertexShader;
}
