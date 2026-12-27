import * as THREE from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';

// Stable, fictional thermals above dry ridges. One sits on the approach to
// Luspa so a new pilot can find the first column without searching the map.
export function makeThermals(world) {
  const columns=[];
  function add(x,z,radius){
    const y=world.sampleBase(x,z);
    // Give the training column enough headroom to reach the 5,000 m badge.
    const top=columns.length ? y+1100 : Math.max(y+1100,5350-(world.baseElevation??3000));
    columns.push({x,z,y,top,radius});
  }
  add(-1690,71,165);
  for(let z=-8100;z<=8100;z+=1800)for(let x=-8100;x<=8100;x+=1800){
    let best;
    for(let i=0;i<11;i++){
      const px=x+Math.cos(i*2.4)*i*61, pz=z+Math.sin(i*2.4)*i*61;
      if(Math.abs(px - (world.centerX ?? 0))>world.width/2-350 || Math.abs(pz)>world.depth/2-350 ||
         Math.hypot(px+1690,pz-71)<780 || world.sampleWater(px,pz))continue;
      const y=world.sampleBase(px,pz);
      if(!best || y>best.y)best={x:px,z:pz,y};
    }
    if(best)add(best.x,best.z,125+Math.abs(x+z)%53);
  }
  return columns;
}

export function nearestThermal(columns,pilot) {
  let closest=null, distance=Infinity;
  for(const column of columns){
    const dx=column.x-pilot.x,dz=column.z-pilot.z;
    const d2=dx*dx+dz*dz;
    if(d2<distance){closest=column;distance=d2;}
  }
  return closest;
}

export function thermalLift(column,pilot) {
  if(!column)return 0;
  const core=clamp(1-((column.x-pilot.x)**2+(column.z-pilot.z)**2)/column.radius**2,0,1);
  const base=clamp((pilot.y-column.y+10)/60,0,1);
  const top=clamp((column.top-pilot.y)/180,0,1);
  return 9*core*core*(3-2*core)*base*top;
}

// Each wisp widens as it rises. Separating height from azimuth keeps the
// thermal legible from any approach, including first person over Luspa.
function makeColumn(software) {
  const vertices=[], indices=[], colors=[];
  const count=16, steps=software ? 10 : 16;
  for(let i=0;i<count;i++){
    const angle=i*2.4+.27*Math.sin(i*3.75);
    const y=(i+.5+.25*Math.sin(i*4.7))*320/count;
    const radius=31+31*((i*Math.SQRT2+.31)%1);
    const arc=1.92*(1+.18*Math.cos(i*1.7)), rise=24*(1+.25*Math.sin(i*2.1));
    // A fine parallel thread falls below one pixel at Canvas resolutions.
    for(let thread=0;thread<=(software?0:1);thread++){
      const start=vertices.length/3;
      for(let j=0;j<=steps;j++){
        const t=j/steps, s=thread ? .29+.57*t : t;
        const a=angle+s*arc, r=radius*(.85+.3*s)+thread*2.8;
        const envelope=Math.sin(t*Math.PI);
        const width=.03+envelope*(thread ? .64 : 1.65);
        const x=Math.cos(a)*r,z=Math.sin(a)*r,cy=y+s*rise+(6-3*s)*thread;
        const g=.78+.2*t, b=.39+.56*t;
        vertices.push(x,cy-width,z, x,cy,z, x,cy+width,z);
        colors.push(1,g,b,0, 1,g,b,envelope*(thread ? .68 : 1), 1,g,b,0);
        const v=start+j*3;
        if(j)indices.push(v-3,v-2,v, v,v-2,v+1, v-2,v-1,v+1, v+1,v-1,v+2);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.48,depthWrite:false,toneMapped:false,
  }));
  return mesh;
}

// Sample the moving primaries, retaining the previous tip and velocity to
// curve each short slipstream through turns. Keep the strips in world space.
function wingWake(scene,condor) {
  const geometry=new THREE.BufferGeometry();
  const positions=new THREE.BufferAttribute(new Float32Array(2*15*2*3),3);
  const colors=[],indices=[];
  const tips=condor.wingtips.map(()=>new THREE.Vector3());
  const last=tips.map(()=>new THREE.Vector3());
  const velocity=tips.map(()=>new THREE.Vector3());
  for(let side=0;side<2;side++)for(let i=0;i<=14;i++){
    const v=side*30+i*2;
    for(let j=0;j<2;j++)colors.push(.78,.94,1,Math.sin(i*Math.PI/14)**.65);
    if(i)indices.push(v-2,v-1,v,v,v-1,v+1);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  const ribbon=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,
  }));
  ribbon.visible=false;
  ribbon.frustumCulled=false;
  scene.add(ribbon);
  return (dt,intensity)=>{
    const reset=!ribbon.visible;
    ribbon.visible=intensity>.01 && condor.group.visible;
    if(!ribbon.visible)return;
    ribbon.material.opacity=.65*intensity;
    condor.wingtips.forEach(({feather,tip},side)=>{
      const p=feather.localToWorld(tips[side].copy(tip));
      const v=velocity[side];
      if(!reset && dt>0 && last[side].distanceTo(p)<32)v.subVectors(last[side],p).normalize();
      else v.set(0,0,1).applyQuaternion(condor.group.quaternion);
      last[side].copy(p);
      for(let i=0;i<=14;i++){
        const t=i/14, length=t*(3.5+3*intensity), width=.009+.057*t;
        const j=side*30+i*2;
        const x=p.x+v.x*length,z=p.z+v.z*length,y=p.y+v.y*length+.14*t*t;
        positions.setXYZ(j,x-v.z*width,y,z+v.x*width);
        positions.setXYZ(j+1,x+v.z*width,y,z-v.x*width);
      }
    });
    positions.needsUpdate=true;
  };
}

export function createSoaring(scene,world,condor,reduced,{software=false}={}) {
  const columns=makeThermals(world), wind=new THREE.Group(), plume=makeColumn(software);
  wind.name='Thermal currents';
  scene.add(wind);
  wind.add(plume,plume.clone(),plume.clone());
  wind.visible=false;
  const wake=wingWake(scene,condor);
  const dayTint=new THREE.Color(1,.98,.94), nightTint=new THREE.Color(.42,.54,.74);
  let tower,clock=0;
  const hud=document.getElementById('lift-guide');
  const readout=hud.querySelector('dd');
  function frame(pilot,dt,visible,boost=0){
    const f=pilot?.flight;
    const speed=pilot?.cruising ? f?.airspeed??0 : 0;
    wake(dt,reduced ? 0 : Math.max(boost,clamp((speed-32)/28,0,1),Math.abs(pilot?.bank||0)*.85*(speed>25)));
    tower=pilot ? nearestThermal(columns,pilot) : null;
    const sky=world.livingSky;
    const distance=tower ? Math.hypot(tower.x-pilot.x,tower.z-pilot.z) : Infinity;
    const active=distance<1200 && pilot.y<tower.top;
    wind.visible=visible && active;
    hud.hidden=!visible || !pilot?.cruising;
    if(!reduced && pilot?.cruising)clock+=dt*(sky?.convection??1);
    if(wind.visible){
      wind.position.set(tower.x,clamp(pilot.y-150,tower.y+30,tower.top-330),tower.z);
      wind.rotation.y=-clock*.21;
      wind.children.forEach((layer,i)=>{layer.position.y=(clock*6)%320-480+i*320;});
      const daylight=world.nightSky ? .12 : sky ? .14+.86*sky.convection : 1;
      plume.material.color.copy(nightTint).lerp(dayTint,world.nightSky ? 0 : sky ? sky.day : 1);
      const fade=clamp((1200-distance)/300,0,1);
      plume.material.opacity=(.09+.47*clamp((distance-40)/300,0,1))*daylight*fade;
    }
    if(!hud.hidden){
      const bearing=wrapAngle(Math.atan2(tower.x-pilot.x,pilot.z-tower.z)-pilot.heading);
      const turn=Math.abs(bearing)<.14?'↑':bearing<0?'←':'→';
      const cue=f?.skim>0 ? 'Lake skim · '+Math.round(f.skim)+' m' :
        f?.phase==='dive' ? 'Pull up to climb' :
        f?.thermalLift>1 ? 'Circle to climb · +'+Math.round(f.thermalGain)+' m' :
        active ? turn+' Thermal · '+Math.round(distance)+' m' :
        sky?.wind ? 'SW wind · '+Math.round(sky.wind.speed*3.6)+' km/h' : 'Glide';
      const value=Math.round(speed*3.6)+' km/h   ·   '+cue;
      if(readout.textContent!==value)readout.textContent=value;
    }
  }
  return {columns,frame,nearest:p=>nearestThermal(columns,p),diagnostics:()=>tower?{...tower}:null};
}
