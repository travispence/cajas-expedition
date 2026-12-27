import * as THREE from '../vendor/three.module.js';
import {footingAt} from './footing.js';

const maxPrints=12, maxFragments=36;
const waterColours=[0xb0d6d6,0x7eb2b4,0xf3f8ee,0x8bbbbb].map(c=>new THREE.Color(c));
const soilColours=[0x63462d,0x896a44,0x574335,0x9b8156].map(c=>new THREE.Color(c));
const tread=new THREE.Color(0x453831);

// All flying droplets and crumbling soil use one small dynamic batch.
// Canvas, and worlds without a bank shader, also draw simplified prints.
function effects(scene,fallback) {
  const geometry=new THREE.BufferGeometry();
  const vertices=maxFragments*12+(fallback ? maxPrints*12 : 0);
  const attribute=()=>new THREE.BufferAttribute(new Float32Array(vertices*3),3).setUsage(THREE.DynamicDrawUsage);
  const position=attribute(),color=attribute();
  geometry.setAttribute('position',position);
  geometry.setAttribute('color',color);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mesh.name='Trail contacts';
  mesh.frustumCulled=false;
  mesh.visible=false;
  scene.add(mesh);
  let index=0;
  function vertex(x,y,z,c) {
    position.setXYZ(index,x,y,z);
    color.setXYZ(index++,c.r,c.g,c.b);
  }
  function fragment(f) {
    const age=f.age, x=f.x+f.dx*age, y=f.y+f.dy*age-4.905*age*age, z=f.z+f.dz*age;
    const radius=f.radius*Math.min(1,12*(f.life-age));
    const high=radius*(f.water ? 1.8 : .8);
    const c=f.color;
    for(let i=0;i<4;i++){
      const dx=i===0 ? radius : i===2 ? -radius : 0;
      const dz=i===1 ? radius : i===3 ? -radius : 0;
      vertex(x+dx,y,z+dz,c);
      vertex(x-dz,y,z+dx,c);
      vertex(x,y+high,z,c);
    }
  }
  function print(m) {
    if(m.ring)return;
    const c=Math.cos(m.heading), s=Math.sin(m.heading);
    const width=.058*Math.min(1,3*m.strength*(1-m.age/m.life));
    function stamp(x,z) {
      // Local +Z points towards the toe.
      const y=m.y+.018+x*Math.tan(m.roll)/Math.cos(m.pitch)+z*Math.tan(m.pitch);
      vertex(m.x+x*c+z*s,y,m.z+x*s-z*c,tread);
    }
    for(const center of [-.082,.063]){
      const h=center<0?.048:.082;
      stamp(-width,center-h);stamp(width,center-h);stamp(width,center+h);
      stamp(-width,center-h);stamp(width,center+h);stamp(-width,center+h);
    }
  }
  function draw(fragments,prints) {
    index=0;
    for(const f of fragments) fragment(f);
    if(fallback) for(const m of prints) print(m);
    mesh.visible=index>0;
    geometry.setDrawRange(0,index);
    if(mesh.visible) position.needsUpdate=color.needsUpdate=true;
  }
  return {draw,dispose(){mesh.removeFromParent();geometry.dispose();mesh.material.dispose();}};
}

export function createTrailContact(world,scene,{software=false,onStep=()=>{}}={}) {
  const banks=world.streamBanks;
  const batch=effects(scene,software || !banks);
  const marks=[], fragments=[];
  let moisture=0, steps=0, last=null, active=false;
  function reset() {
    active=false;
    marks.length=fragments.length=0;
    steps=moisture=0;
    last=null;
    banks?.showTracks(marks);
    world.brush?.clear();
    batch.draw(fragments,marks);
  }
  function scatter(boot,y,water,weight) {
    const amount=software ? 3 : water ? 9 : 5;
    for(let i=0;i<amount;i++){
      const angle=i*2.4+steps*1.37;
      const speed=(.49+.29*Math.sin(1.74*i+steps))*weight;
      const dy=(water?1.45:.82)*(.78+.31*Math.cos(i*3.6+steps))*weight;
      const dx=Math.sin(angle),dz=Math.cos(angle);
      fragments.push({x:boot.x+.084*dx,y:y+.013,z:boot.z+.084*dz,age:0,
        dx:dx*speed,dy,dz:dz*speed,life:2*dy/9.81,water,
        radius:(water?.019:.014)*(.8+.28*Math.cos(i*2.8)),
        color:(water?waterColours:soilColours)[i%4]});
    }
    if(fragments.length>maxFragments)fragments.splice(0,fragments.length-maxFragments);
  }
  function contact(boot,running,reduced) {
    const floor=world.sampleHeight(boot.x,boot.z);
    // A toe overhanging an edge should not strike the floor far below.
    if(!Number.isFinite(floor) || Math.abs(floor-boot.y)>.24 || world.sampleWater(boot.x,boot.z))return;
    const surface=footingAt(world,boot.x,boot.z,floor);
    const id=surface.id,ring=id==='stream';
    const wet=id==='peat'||id==='mud';
    if(ring || wet)moisture=ring?1:.89;
    else if((world.livingSky?.wetness??0)>.48 && id!=='rock')moisture=Math.max(moisture,.48);
    const weight=boot.impact ? 1.38 : running ? 1.16 : 1;
    steps++;
    last={...boot,surface:id,label:surface.label,running,step:steps,wet:moisture>.1};
    onStep(last);
    if((ring && !reduced && banks) || (!ring && moisture>.1 && id!=='rock')) {
      if(marks.length===maxPrints)marks.shift();
      marks.push({...boot,y:floor,ring,age:0,life:ring?1.25:10,strength:moisture});
    }
    if(!reduced && (ring || wet || id==='gravel' || ((running || boot.impact) && (id==='earth' || id==='trail')))){
      const water=ring && (banks?.channel(boot.x,boot.z) ?? world.shallowsAt?.(boot.x,boot.z));
      const puddle=id==='peat' && world.wetlands?.saturation(boot.x,boot.z,world.wetlands.charge)>.965;
      if(puddle)world.disturbances?.add(boot.x,boot.z,floor,.3*weight);
      scatter(boot,water ? water.y : floor,ring || puddle,puddle ? weight*.68 : weight);
    }
    if(!ring && !wet)moisture*=.72;
  }
  function update(pilot,dt,{landing,running=false,reduced=false,walking=pilot.mode==='walk'}={}) {
    if(!walking) {
      if(active)reset();
      return;
    }
    active=true;
    moisture=Math.max(0,moisture-.11*dt);
    for(const list of [marks,fragments]){
      for(let i=list.length-1;i>=0;i--){
        const item=list[i];
        item.age+=dt;
        if(item.age>=item.life || (reduced && (item.ring || list===fragments)))list.splice(i,1);
      }
    }
    if(landing)contact(landing,running,reduced);
    if(reduced)world.brush?.clear();
    else world.brush?.update(pilot,landing,dt);
    banks?.showTracks(marks);
    batch.draw(fragments,marks);
  }
  function diagnostics() {
    const rings=marks.filter(m=>m.ring).length;
    return {steps,last:last && {...last},moisture,prints:marks.length-rings,rings,fragments:fragments.length};
  }
  return {update,reset,diagnostics,dispose(){reset();batch.dispose();}};
}
