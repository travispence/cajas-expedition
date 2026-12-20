import * as THREE from '../vendor/three.module.js';
import { ease } from './plant-cuts.js';

const reach=1.6, radius=.57, restoreAfter=50;
const tau=2*Math.PI;

// Check the whole spadeful, including the lip. A spot on the waterline
// or the edge of a rock can have a perfectly ordinary centre sample.
function spot(pose,ground,obstacle){
  const x=pose.x+Math.sin(pose.heading)*reach, z=pose.z-Math.cos(pose.heading)*reach;
  const y=ground(x,z);
  const blocked=obstacle(x,z,y,true);
  if(blocked)return {blocked};
  if(!Number.isFinite(y) || Math.abs(y-pose.y)>1)return {blocked:'slope'};
  for(let i=0;i<8;i++){
    const a=i*tau/8, px=x+Math.sin(a)*radius, pz=z+Math.cos(a)*radius;
    const py=ground(px,pz);
    const edge=obstacle(px,pz,py);
    if(edge)return {blocked:edge};
    if(!Number.isFinite(py) || Math.abs(py-y)>.39)return {blocked:'slope'};
  }
  return {kind:'soil',x,y,z};
}

export function createDigging({ground,obstacle=()=>null,clearGrass,parent}){
  const holes=[];
  const art=parent && soilEffects(parent,ground);
  let pending, digs=0;
  function start(pose,reduced=false,onScoop){
    if(pending)return {blocked:'busy'};
    const site=spot(pose,ground,obstacle);
    if(site.blocked)return site;
    if(holes.some(h=>(h.x-site.x)**2+(h.z-site.z)**2<1.1**2))return {blocked:'dug'};
    const delay=reduced ? 0 : .39;
    pending={site,heading:pose.heading,reduced,onScoop,remaining:delay};
    if(reduced)update(0,pose);
    return {...site,delay};
  }
  function update(dt,walker){
    for(let i=holes.length-1;i>=0;i--){
      const hole=holes[i];
      hole.age+=dt;
      if(hole.age>=restoreAfter){
        art?.clear(hole);
        holes.splice(i,1);
      }else if(art){
        const {mesh,x,z}=hole;
        mesh.visible=!walker || (x-walker.x)**2+(z-walker.z)**2<55**2;
        if(!hole.reduced)mesh.scale.setScalar(1-ease((hole.age-43)/7));
      }
    }
    if(pending && (pending.remaining-=dt)<=0){
      const {site,heading,reduced,onScoop}=pending;
      pending=null;
      const hole={...site,age:0,reduced};
      holes.push(hole);
      digs++;
      clearGrass?.(site);
      art?.scoop(hole,heading);
      onScoop?.({...site,delay:0});
    }
    art?.update(dt);
  }
  return {start,update,effects:art?.group,stats:()=>({digs,open:holes.length}),
    dispose(){for(const hole of holes)art?.clear(hole);art?.dispose();}};
}

// Fit a cut bank, a dark floor and a loose collar of earth to the slope.
// The hollow is shallow and walkable. It never changes the terrain source.
function excavated(site,ground){
  const points=[],colors=[], ink=new THREE.Color();
  const n=28;
  function face(a,b,c,tone,light=1){
    points.push(...a,...b,...c);
    ink.set(tone).multiplyScalar(light);
    for(let i=0;i<3;i++)colors.push(ink.r,ink.g,ink.b);
  }
  function at(x,z,h){
    return [x,ground(site.x+x,site.z+z)-site.y+h,z];
  }
  const profile=[
    [0,.018],[.16,.022,0x241b16],[.278,.03,0x33251b],[.312,.066,0x473023],
    [.338,.09,0x66472f],[.359,.112,0x503321],[.397,.119,0x88603d],
    [.466,.073,0x725337],[radius,.012,0x5c482f],
  ];
  const rings=profile.map(([r,h],level)=>Array.from({length:n},(_,i)=>{
    const a=i*tau/n, ragged=.046*Math.cos(i*17+level*4+site.z);
    const d=r*(1+.084*Math.sin(a*5+site.x)+.069*Math.sin(a*9+site.z)+ragged);
    const ripple=level>=3 && level<=7 ? .021*Math.cos(a*7)+.018*Math.sin(a*3)+ragged*.47 : 0;
    return at(Math.sin(a)*d,Math.cos(a)*d,h+ripple);
  }));
  for(let k=1;k<rings.length;k++)for(let i=0;i<n;i++){
    const j=(i+1)%n, inner=rings[k-1], outer=rings[k], tone=profile[k][2];
    const light=.93+.24*Math.cos(i*1.7+k*3)+.17*Math.cos(i*tau/n);
    face(inner[i],outer[i],outer[j],tone,light);
    if(k>1)face(inner[i],outer[j],inner[j],tone,light*.92);
  }
  for(let i=0;i<47;i++){
    const a=i*2.4+site.z, d=.386+.32*Math.sin(i*23+site.x)**2, r=.02+.072*Math.cos(i*7)**2;
    const x=Math.sin(a)*d, z=Math.cos(a)*d, h=Math.max(.011,.103-(d-.41)*.78);
    const peak=at(x,z,h+r*.92);
    const base=Array.from({length:5},(_,j)=>at(x+r*Math.cos(j*tau/5),z+r*.8*Math.sin(j*tau/5),h-.012));
    for(let j=0;j<5;j++)face(peak,base[j],base[(j+1)%5],i%7 ? 0x765236 : 0x958367,.79+.46*Math.sin(j));
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return geometry;
}

function soilEffects(parent,ground){
  const group=new THREE.Group(), earth=[], chunks=new THREE.DodecahedronGeometry(1);
  group.name='Dug ground';
  parent.add(group);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const colors=[];
  const ink=new THREE.Color();
  for(let i=0;i<chunks.attributes.position.count;i++){
    ink.set(0x765138).multiplyScalar(.84+.32*Math.sin(Math.floor(i/3)));
    colors.push(ink.r,ink.g,ink.b);
  }
  chunks.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  function scoop(hole,heading){
    const {x,y,z}=hole;
    const mesh=hole.mesh=new THREE.Mesh(excavated(hole,ground),material);
    mesh.position.set(x,y,z);
    group.add(mesh);
    if(hole.reduced)return;
    for(let i=0;i<18;i++){
      const clod=new THREE.Mesh(chunks,material);
      group.add(clod);
      const a=heading+i*2.4, dx=Math.sin(a), dz=-Math.cos(a);
      const speed=.44+Math.random()*1.28;
      clod.position.set(x+dx*.21,y+.14,z+dz*.21);
      const v=new THREE.Vector3(dx*speed,1.2+Math.random()*2.32,dz*speed);
      earth.push({clod,v,age:0,life:.62+.36*Math.random(),size:.02+.075*Math.random()});
    }
  }
  function update(dt){
    for(let i=earth.length-1;i>=0;i--){
      const p=earth[i],{clod,v,life}=p;
      p.age+=dt;
      if(p.age>=life){clod.removeFromParent();earth.splice(i,1);continue;}
      const size=p.size*(1-ease((p.age/life-.61)/.39));
      clod.scale.set(size*1.26,size*.81,size);
      const pos=clod.position;
      pos.addScaledVector(v,dt);
      pos.y-=dt*dt*6;
      v.y-=dt*12;
      const floor=ground(pos.x,pos.z)+size*.52;
      if(pos.y<floor){pos.y=floor;v.y*=-.21;v.x*=.61;v.z*=.61;}
      clod.rotation.set(p.age*8,p.age*13,i*.83);
    }
  }
  return {group,scoop,update,
    clear({mesh}){mesh.removeFromParent();mesh.geometry.dispose();},
    dispose(){group.removeFromParent();chunks.dispose();material.dispose();}};
}
