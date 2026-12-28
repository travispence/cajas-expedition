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
  function nearby(pose){
    const x=pose.x+Math.sin(pose.heading)*reach,z=pose.z-Math.cos(pose.heading)*reach;
    return holes.find(h=>(h.x-x)**2+(h.z-z)**2<.78**2 && !h.filled);
  }
  function backfill(pose){
    const hole=nearby(pose);
    if(!hole || pending)return false;
    // Keep the original find cooldown even when the player fills the hole.
    hole.filled=true;
    art?.clear(hole);
    return true;
  }
  function drain(pose){
    const hole=nearby(pose);
    if(!hole || hole.layer!==3 || pending)return false;
    if(hole.drain){
      hole.drain=false;
      art?.outlet(hole);
      return true;
    }
    // Pick a short downhill path around this single hole. Keep each
    // segment inside soft ground and out of any other excavation.
    if(!hole.channel){
      let best=null;
      for(let i=0;i<16;i++){
        const a=pose.heading+i*tau/16;
        const path=[];
        let previous=hole.y+.03;
        for(let j=0;j<=15;j++){
          const d=.22+.1*j,x=hole.x+Math.sin(a)*d,z=hole.z-Math.cos(a)*d;
          const y=ground(x,z);
          if(!Number.isFinite(y)|| y>previous+.007 || previous-y>.105 || obstacle(x,z,y,true) ||
              holes.some(h=>h!==hole && !h.filled && (h.x-x)**2+(h.z-z)**2<.54**2))break;
          previous=y;
          path.push({x,y,z});
        }
        if(path.length>=8 && previous<hole.y-.018 && (!best || best.at(-1).y>previous))best=path;
      }
      if(!best)return false;
      hole.channel=best;
    }
    hole.drain=true;
    art?.outlet(hole);
    return true;
  }
  function start(pose,reduced=false,onScoop,layered=false){
    if(pending)return {blocked:'busy'};
    const site=spot(pose,ground,obstacle);
    if(site.blocked)return site;
    const existing=layered && nearby(pose);
    if(existing?.layer===3)return {blocked:'bottom'};
    if(!existing && holes.some(h=>(h.x-site.x)**2+(h.z-site.z)**2<1.1**2))return {blocked:'dug'};
    if(existing)Object.assign(site,{x:existing.x,y:existing.y,z:existing.z});
    const delay=reduced ? 0 : .39;
    pending={site,existing,heading:pose.heading,reduced,onScoop,remaining:delay};
    if(reduced)update(0,pose);
    return {...site,delay};
  }
  function update(dt,walker,rain=0){
    for(let i=holes.length-1;i>=0;i--){
      const hole=holes[i];
      hole.age+=dt;
      if(hole.age>=restoreAfter && pending?.existing!==hole){
        if(!hole.filled)art?.clear(hole);
        holes.splice(i,1);
      }else if(!hole.filled){
        // A small simulated seep in the bottom layer. Rain can fill either
        // subsoil layer. Only the local illustration changes, never the DEM.
        if(hole.layer>1)hole.water=Math.max(0,Math.min(1,hole.water+
          dt*((hole.layer===3?.14:-.025)+Math.max(0,rain)*.31-(hole.drain?.41:0))));
        if(!art)continue;
        const {mesh,x,z}=hole;
        if(hole.pool){
          hole.pool.visible=hole.water>.03;
          hole.pool.scale.setScalar(Math.sqrt(hole.water));
          hole.pool.position.y=.031+hole.water*.041;
        }
        if(hole.run?.visible){
          const n=hole.channel.length;
          hole.flow=Math.min(n-1,hole.flow+dt*8);
          hole.run.geometry.setDrawRange(0,24*Math.floor(hole.flow));
          hole.run.material.opacity=.69+.27*hole.water;
          if(!hole.reduced && mesh.visible)art.current(hole);
        }
        mesh.visible=!walker || (x-walker.x)**2+(z-walker.z)**2<55**2;
        if(!hole.reduced)mesh.scale.setScalar(1-ease((hole.age-43)/7));
      }
    }
    if(pending && (pending.remaining-=dt)<=0){
      const {site,existing,heading,reduced,onScoop}=pending;
      pending=null;
      const hole=existing || {...site,age:0,reduced,layer:0,water:0};
      if(existing)art?.clear(hole);
      else holes.push(hole);
      hole.age=0;
      hole.layer++;
      digs++;
      if(!existing)clearGrass?.(site);
      art?.scoop(hole,heading);
      onScoop?.({...site,delay:0,layer:hole.layer});
    }
    art?.update(dt);
  }
  return {start,update,nearby,backfill,drain,effects:art?.group,stats:()=>({digs,open:holes.filter(h=>!h.filled).length}),
    dispose(){for(const hole of holes)if(!hole.filled)art?.clear(hole);art?.dispose();}};
}

// Fit a cut bank, a dark floor and a loose collar of earth to the slope.
// The hollow is shallow and walkable. It never changes the terrain source.
function excavated(site,ground){
  const points=[],colors=[], ink=new THREE.Color();
  const n=28;
  const end=site.drain && site.channel.at(-1);
  const dir=end && Math.atan2(end.x-site.x,end.z-site.z);
  // Lower the collar where the channel leaves it, so the trickle never
  // climbs the rim. Closing the outlet rebuilds the earthen dam.
  function gap(x,z){
    if(!end || x*Math.sin(dir)+z*Math.cos(dir)<=0)return 0;
    const side=Math.abs(x*Math.cos(dir)-z*Math.sin(dir));
    return 1-ease((side-.078)/.13);
  }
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
  if(site.layer>=2){
    profile[1][2]=0x421d14;
    profile[2][2]=0x9e492c;
    profile[3][2]=0xcb8252;
    if(site.layer===3){
      profile[1][2]=0x243134;
      profile[2][2]=0x4f5e60;
      profile[3][2]=0x809193;
    }
  }
  const rings=profile.map(([r,h],level)=>Array.from({length:n},(_,i)=>{
    const a=i*tau/n, ragged=.046*Math.cos(i*17+level*4+site.z);
    const d=r*(1+.084*Math.sin(a*5+site.x)+.069*Math.sin(a*9+site.z)+ragged);
    const ripple=level>=3 && level<=7 ? .021*Math.cos(a*7)+.018*Math.sin(a*3)+ragged*.47 : 0;
    const x=Math.sin(a)*d,z=Math.cos(a)*d;
    return at(x,z,h+ripple-gap(x,z)*Math.max(0,h+ripple-.012));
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
    if(gap(x,z)>.15)continue;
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
    if(hole.layer>1){
      const pool=new THREE.RingGeometry(0,.298,36,5);
      pool.rotateX(-Math.PI/2);
      const position=pool.attributes.position,colors=[];
      const deep=new THREE.Color(0x225761),shallows=new THREE.Color(0x83bfb6);
      for(let i=0;i<position.count;i++){
        const u=position.getX(i),v=position.getZ(i),a=Math.atan2(v,u),r=Math.hypot(u,v)/.298;
        const shape=1+.08*Math.cos(5*a+x)+.055*Math.sin(9*a+z);
        position.setXYZ(i,u*shape,ground(x+u*shape,z+v*shape)-y,v*shape);
        ink.copy(deep).lerp(shallows,r);
        if(v<0 && r>.24 && r<.86)ink.multiplyScalar(1.35+.58*Math.sin(a*14));
        colors.push(ink.r,ink.g,ink.b);
      }
      pool.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      hole.pool=new THREE.Mesh(pool,new THREE.MeshBasicMaterial({
        vertexColors:true,transparent:true,opacity:.89,side:THREE.DoubleSide,
      }));
      hole.pool.visible=false;
      mesh.add(hole.pool);
    }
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
  function outlet(hole){
    hole.mesh.geometry.dispose();
    hole.mesh.geometry=excavated(hole,ground);
    hole.flow=hole.reduced?hole.channel.length-1:0;
    if(hole.run){hole.run.visible=hole.drain;return;}
    const verts=[],indices=[], {channel}=hole;
    const dx=channel[1].x-channel[0].x,dz=channel[1].z-channel[0].z;
    const colors=new THREE.Float32BufferAttribute(new Float32Array(channel.length*15),3);
    for(let i=0;i<channel.length;i++){
      const p=channel[i],bend=i<4?0:.34*Math.sin(i*1.3);
      const width=.4+.094*Math.sin(i*4.2);
      for(let j=0;j<5;j++){
        const s=bend+(j-2)*width;
        const x=p.x+s*dz-(i?0:1.9*dx),z=p.z-s*dx-(i?0:1.9*dz);
        const lift=(i<4?.042:.027)-.006*Math.abs(j-2);
        verts.push(x-hole.x,ground(x,z)-hole.y+lift,z-hole.z);
        if(i && j){
          const k=i*5+j;
          indices.push(k-6,k-5,k-1,k-5,k,k-1);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    geometry.setIndex(indices);
    geometry.setAttribute('color',colors);
    hole.run=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide}));
    current(hole);
    hole.mesh.add(hole.run);
  }
  function current(hole){
    const colors=hole.run.geometry.attributes.color;
    for(let i=0;i<hole.channel.length;i++){
      const wave=.5+.5*Math.sin(i*1.45-hole.age*8);
      for(let j=0;j<5;j++){
        const side=Math.abs(j-2);
        ink.set(side===2?0x4c3c27:side===1?0x2d787d:0x9fd4cf);
        if(side<2)ink.multiplyScalar(.62+wave*.74);
        colors.setXYZ(5*i+j,ink.r,ink.g,ink.b);
      }
    }
    colors.needsUpdate=true;
  }
  return {group,scoop,update,outlet,current,
    clear({mesh,pool,run}){
      mesh.removeFromParent();mesh.geometry.dispose();
      for(const part of [pool,run])if(part){part.material.dispose();part.geometry.dispose();}
    },
    dispose(){group.removeFromParent();chunks.dispose();material.dispose();}};
}
