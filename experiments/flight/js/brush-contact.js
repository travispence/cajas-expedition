import * as THREE from '../vendor/three.module.js';

// One continuous body contact and up to three recovering footfalls. Shared
// uniforms let every patch, including new detail tiles, respond identically.
const points=()=>Array.from({length:4},()=>new THREE.Vector4(0,0,0,0));
const dormant={value:points()};
const bearings=()=>Array.from({length:4},()=>new THREE.Vector2());
const noTread={value:bearings()};
const recover=1.24;
// The boot holds for a fraction of a stride, then releases the culm.
// The footprint has faded by the time the slot can be reused.
export function bootWeight(age){
  const t=Math.min(1,Math.max(0,(age-.14)/(recover-.14)));
  return 1-t*t*(3-2*t);
}
const herdPoints=()=>Array.from({length:8},()=>new THREE.Vector4(0,0,0,0));
const emptyHerd={value:herdPoints()};
const noRange={value:new THREE.Vector4()};

export function createBrushContact() {
  const pressure=points();
  const along=bearings(),ages=new Float32Array(4);
  let next=1,echo=4,clock=0;
  const herd=herdPoints(),region=new THREE.Vector4(),near=[];
  // Four nearby bodies and a bounded, decaying wake. Updating these uniforms
  // costs the same in a meadow of a hundred plants as in a meadow of 50,000.
  function animals(list,eye,dt,reduced=false,visitors){
    for(let i=4;i<8;i++)herd[i].w=Math.max(0,herd[i].w-1.14*dt);
    near.length=0;
    if(reduced){
      for(const p of herd)p.w=0;
      region.w=0;
      return;
    }
    function consider(a){
      if(a.removed||a.staging||a.providerId==='placeholder'||a.profile.plan==='flying')return;
      const d2=(a.x-eye.x)**2+(a.z-eye.z)**2+(a.y-eye.y)**2;
      if(d2>18**2)return;
      let i=0;
      while(i<near.length && near[i].d2<d2)i++;
      if(i<4){near.splice(i,0,{a,d2});if(near.length>4)near.pop()}
    }
    if(list)for(const a of list)consider(a);
    if(visitors)for(const a of visitors)consider(a);
    clock+=dt;
    const leave=clock>=.21;
    if(leave)clock=0;
    for(let i=0;i<4;i++){
      const p=herd[i],a=near[i]?.a;
      if(!a){p.w=0;continue}
      const body=Math.min(1,Math.max(.24,a.profile.body*.59))*(a.member?.role==='Fawn'?.74:1);
      p.set(a.x,a.y,a.z,body);
      if(leave && a.speed>.1){
        herd[echo].set(a.x-Math.sin(a.heading)*body*.54,a.y,a.z+Math.cos(a.heading)*body*.54,body*.83);
        echo=4+(echo-3)%4;
      }
    }
    region.set(eye.x,eye.y,eye.z,herd.some(p=>p.w>.001)?1:0);
  }
  function clear() {
    for(const p of pressure) p.w=0;
    ages.fill(recover);
    next=1;
  }
  function update(pilot,landing,dt) {
    const p=pressure[0];
    if(p.w && Math.hypot(p.x-pilot.x,p.z-pilot.z)>2) clear();
    p.set(pilot.x,pilot.y-1.85,pilot.z,Math.min(1,p.w+dt*6));
    for(let i=1;i<pressure.length;i++){
      if(pressure[i].w>0)pressure[i].w=bootWeight(ages[i]+=dt);
    }
    if(landing) {
      pressure[next].set(landing.x,landing.y,landing.z,1);
      const yaw=landing.heading??pilot.heading??0;
      along[next].set(Math.sin(yaw),-Math.cos(yaw));
      ages[next]=0;
      next=next%3+1;
    }
  }
  // A height change per near clump is enough for the Canvas stamps.
  function compression(x,y,z) {
    let weight=0;
    for(let i=0;i<pressure.length;i++){
      const p=pressure[i];
      if(!p.w || Math.abs(p.y-y)>.65)continue;
      const dx=x-p.x,dz=z-p.z;
      const across=dx*along[i].y-dz*along[i].x;
      const d=(dx*dx+dz*dz+1.85*across*across)/(i===0?.34:.19);
      weight=Math.max(weight,p.w*Math.max(0,1-d*d*(3-2*Math.min(1,d))));
    }
    for(const p of herd){
      if(!p.w || Math.abs(p.y-y)>.7)continue;
      weight=Math.max(weight,p.w*(1-((x-p.x)**2+(z-p.z)**2)/(.09+p.w*p.w*.72)));
    }
    return 1-.61*weight;
  }
  return {uniform:{value:pressure},along:{value:along},herd:{value:herd},region:{value:region},clear,update,animals,compression};
}

export function addBrushContact(shader,brush) {
  shader.uniforms.uFootpath=brush?.uniform ?? dormant;
  shader.uniforms.uTread=brush?.along ?? noTread;
  shader.uniforms.uHerd=brush?.herd??emptyHerd;
  shader.uniforms.uHerdRegion=brush?.region??noRange;
  shader.vertexShader=`
    uniform vec4 uFootpath[4],uHerd[8],uHerdRegion;
    uniform vec2 uTread[4];
    vec3 bendForHiker(vec3 p, vec3 root, mat3 axes, float flex) {
      vec2 offset=root.xz-uFootpath[0].xz;
      bool boot=uFootpath[0].w>0. && dot(offset,offset)<=12.25;
      bool hoof=uHerdRegion.w>0. && distance(root.xz,uHerdRegion.xz)<20.;
      if(!boot && !hoof)return p;
      vec3 blade=axes*p;
      float tip=max(0.,blade.y);
      vec2 push=vec2(0.);
      float pressure=0.;
      if(boot)for(int i=0;i<4;i++){
        vec4 foot=uFootpath[i];
        vec2 d=root.xz+blade.xz*.44-foot.xz;
        vec2 toe=uTread[i];
        float across=d.x*toe.y-d.y*toe.x;
        float r2=dot(d,d)+1.85*across*across;
        float weight=foot.w*(1.-smoothstep(.0,i==0?.34:.19,r2))*
          (1.-smoothstep(.32,.86,abs(foot.y-root.y)));
        // A shin parts the grass to either side. A boot combs a narrow
        // strip forward and the distal leaves straighten first.
        push+=(d*inversesqrt(.01+r2)+toe*(.88-.32*min(tip,1.)))*weight;
        pressure=max(pressure,weight);
      }
      if(hoof)for(int i=0;i<8;i++){
        vec4 body=uHerd[i];
        vec2 d=root.xz+blade.xz*.36-body.xz;
        float r2=dot(d,d);
        float weight=body.w*(1.-smoothstep(.0,.09+.72*body.w*body.w,r2))*
          (1.-smoothstep(.25,.81,abs(body.y-root.y)));
        push+=d*(weight*inversesqrt(.018+r2));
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
