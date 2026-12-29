import * as THREE from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';

import { FAIR_WIND, makeThermals, nearestThermal, nextThermal, thermalSection } from './mountain-air.js';
import { createFlightNavigation } from './flight-navigation.js';

export { makeThermals, nearestThermal, thermalLift } from './mountain-air.js';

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

// Leave a short pair of traces in space behind the outer primaries.
// Sample by distance, not by frame. A slow roll leaves two helices and a
// boosted flight still gets a short wake even at a low frame rate.
function wingWake(scene,condor) {
  const segments=16, stride=(segments+1)*2, step=.52;
  const geometry=new THREE.BufferGeometry();
  const positions=new THREE.BufferAttribute(new Float32Array(2*stride*3),3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const colors=[],indices=[];
  const sides=condor.wingtips.map(({feather,tip},side)=>{
    for(let i=0;i<=segments;i++){
      const v=side*stride+i*2,t=i/segments;
      const alpha=Math.min(1,8*t)*(1-t)**1.45;
      for(let j=0;j<2;j++)colors.push(.82,.94,1,alpha);
      if(i)indices.push(v-2,v-1,v,v,v-1,v+1);
    }
    return {feather,tip,point:new THREE.Vector3(),cursor:0,
      samples:Array.from({length:segments},()=>new THREE.Vector3())};
  });
  geometry.setIndex(indices);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  const ribbon=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,
  }));
  ribbon.name='Wingtip wakes';
  ribbon.visible=ribbon.frustumCulled=false;
  scene.add(ribbon);
  const axis=new THREE.Vector3();
  let strength=0;
  return (dt,intensity)=>{
    const reset=!ribbon.visible;
    strength=intensity<0 ? 0 : Math.max(intensity,strength*Math.exp(-7*dt));
    ribbon.visible=strength>.025 && condor.group.visible;
    if(!ribbon.visible)return;
    ribbon.material.opacity=.48*strength;
    for(let side=0;side<sides.length;side++){
      const trail=sides[side];
      const {point,feather,tip,samples}=trail;
      const p=feather.localToWorld(point.copy(tip));
      let cursor=trail.cursor;
      const previous=samples[cursor];
      const gap=previous.distanceTo(p);
      if(reset || gap>32){
        for(const v of samples)v.copy(p);
      }else if(gap>=step){
        axis.subVectors(p,previous).multiplyScalar(step/gap);
        const count=Math.floor(gap/step);
        for(let i=Math.max(1,count-segments+1);i<=count;i++){
          cursor=(cursor+1)%segments;
          samples[cursor].copy(p).addScaledVector(axis,i-gap/step);
        }
        trail.cursor=cursor;
      }
    }
    for(let side=0;side<sides.length;side++){
      const {point:p,samples,cursor}=sides[side],other=sides[1-side];
      for(let i=0;i<=segments;i++){
        const v=i ? samples[(cursor+segments-i+1)%segments] : p;
        // Widen in the plane of the wing at the point of emission.
        const opposite=i ? other.samples[(other.cursor+segments-i+1)%segments] : other.point;
        const t=i/segments,j=side*stride+i*2;
        axis.subVectors(v,opposite).normalize().multiplyScalar(.01+.038*t);
        const y=v.y+.12*t*t;
        positions.setXYZ(j,v.x-axis.x,y-axis.y,v.z-axis.z);
        positions.setXYZ(j+1,v.x+axis.x,y+axis.y,v.z+axis.z);
      }
    }
    positions.needsUpdate=true;
  };
}

const degrees=a=>a*180/Math.PI;
const distanceLabel=d=>d<1000 ? Math.round(d)+' m' : (d/1000).toFixed(1)+' km';
const range=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z);
const setLabel=(node,label)=>{if(node.textContent!==label)node.textContent=label;};

// Anchor the cue to the actual preflighted site. Hide it behind a ridge
// and release the last few metres to the bird's flare and feet.
function landingMark(world){
  const mark=document.getElementById('landing-mark'),label=mark.querySelector('span');
  const point=new THREE.Vector3();
  function place(camera,p,site){
    const eye=camera.position;
    const distance=Math.hypot(site.x-p.x,site.z-p.z,p.y-site.y);
    if(distance<17)return false;
    point.set(site.x,site.y+.25,site.z).project(camera);
    if(Math.abs(point.z)>1)return false;
    const x=(point.x+1)*innerWidth*.5,y=(1-point.y)*innerHeight*.5;
    if(x<72 || x>innerWidth-72 || y<108 || y>innerHeight-86)return false;
    for(let i=1;i<12;i++){
      const t=i/12;
      if(world.sampleHeight(eye.x+(site.x-eye.x)*t,eye.z+(site.z-eye.z)*t)>
         eye.y+(site.y-eye.y)*t+1)return false;
    }
    mark.style.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    mark.toggleAttribute('data-below',y>innerHeight*.65 && y<innerHeight-125);
    mark.style.opacity=clamp((distance-17)/18,0,1);
    setLabel(label,'Landing · '+distanceLabel(distance));
    return true;
  }
  return (camera,p,site)=>{
    const on=!!site && place(camera,p,site);
    if(mark.hidden===on)mark.hidden=!on;
  };
}

function flightDial(navigation,reduced){
  const get=id=>document.getElementById(id);
  const hud=get('lift-guide'),dial=get('flight-dial'),controls=get('flight-navigation');
  const course=get('flight-course'),routeLabel=course.querySelector('span');
  const marker=get('flight-marker'),wind=get('flight-wind'),speech=get('flight-direction');
  const arc=get('flight-roll-arc');
  const velocity=get('flight-speed'),advice=get('flight-advice'),distance=get('flight-range');
  function update(p,visible,tower,sky){
    hud.hidden=dial.hidden=controls.hidden=!visible || !p?.cruising;
    if(hud.hidden)return;
    const f=p.flight,goal=navigation.goal;
    if(f.roll && !reduced){
      arc.setAttribute('visibility','visible');
      arc.setAttribute('transform',`scale(${f.roll.side} 1) rotate(-90)`);
      arc.setAttribute('stroke-dashoffset',String(1-Math.abs(f.roll.angle)/(2*Math.PI)));
    }else if(arc.getAttribute('visibility')==='visible')arc.setAttribute('visibility','hidden');
    const target=goal??tower;
    const d=target?range(p,target):Infinity;
    const axis=f.roll?.heading??p.heading;
    const bearing=target?wrapAngle(Math.atan2(target.x-p.x,p.z-target.z)-axis):0;
    const direction=Math.abs(bearing)<.13?'Ahead':bearing<0?'Left':'Right';
    const relative=direction==='Ahead'?'Ahead':direction+' '+Math.round(Math.abs(degrees(bearing)))+'°';
    // Heading up. In a thermal the gold mark moves inside the dial so an
    // off-centre circle is readable even while the landscape turns.
    const r=goal ? 17 : tower ? clamp(d/tower.radius*19,0,18) : 0;
    marker.setAttribute('visibility',target?'visible':'hidden');
    marker.setAttribute('transform',`translate(${(Math.sin(bearing)*r).toFixed(2)} ${(-Math.cos(bearing)*r).toFixed(2)})`);
    const flow=sky?.wind??FAIR_WIND;
    const from=Math.atan2(-flow.x,flow.z);
    const windName=['N','NE','E','SE','S','SW','W','NW'][(Math.round(from*4/Math.PI)+8)%8];
    const windLabel=windName+' wind · '+Math.round(flow.speed*3.6)+' km/h';
    wind.setAttribute('transform','rotate('+degrees(from-axis).toFixed(1)+')');
    const active=String(navigation.enabled);
    if(course.getAttribute('aria-pressed')!==active)course.setAttribute('aria-pressed',active);
    const name=navigation.name;
    setLabel(routeLabel,!navigation.enabled ? 'Lakes' : navigation.isPinned ? 'Pin' :
      navigation.count>=7 ? navigation.count+' lakes' : navigation.count+' / 7');
    const gain='+'+Math.round(f.thermalGain)+' m';
    let hint='',gap='';
    if(f.roll)hint=f.roll.side>0?'Rolling right':'Rolling left';
    else if(goal){
      hint=name;
      gap=navigation.climb>30 ? '↑ ~'+navigation.climb+' m' : distanceLabel(d);
    }else if(navigation.enabled)hint='All lakes visited';
    else if(f.phase==='skim'){hint='Lake skim';gap=distanceLabel(f.skim);}
    else if(f.phase==='dive')hint='Pitch up to climb';
    else if(f.phase==='pull-out')hint='Level out to glide';
    else if(f.thermalLift>1 && tower && d<tower.radius*1.08){
      hint=f.circling>.36?'Circling':d>tower.radius*.42?'Fly to the core':'Hold a turn';
      gap=gain;
    }else if(tower && (d<340 || d<=1700 && !['ridge-lift','lee-sink'].includes(f.phase))){
      hint=direction==='Ahead'?'Thermal ahead':'Thermal '+direction.toLowerCase();
      gap=distanceLabel(d);
    }else if(f.phase==='lee-sink')hint='Turn into wind';
    else if(f.phase==='ridge-lift')hint='Follow the ridge';
    else hint=windLabel;
    const climb=goal && navigation.climb>30 ? 'Gain about '+navigation.climb+' m · ' : '';
    const status=(target?(name||'Thermal')+' · '+relative+' · '+distanceLabel(d)+' · ':'')+climb+windLabel;
    if(dial.title!==status)dial.title=status;
    setLabel(speech,status);
    setLabel(velocity,Math.round(f.airspeed*3.6)+' km/h');
    setLabel(advice,hint||'Glide');
    setLabel(distance,gap);
  }
  return update;
}

export function createSoaring(scene,world,condor,reduced,{software=false,visited=new Set()}={}) {
  const columns=makeThermals(world),wind=new THREE.Group(),plume=makeColumn(software);
  wind.name='Thermal currents';
  scene.add(wind);
  wind.add(plume,plume.clone(),plume.clone());
  wind.visible=false;
  const wake=software || reduced ? null : wingWake(scene,condor);
  const navigation=createFlightNavigation(world,visited);
  const dial=flightDial(navigation,reduced);
  const dayTint=new THREE.Color(1,.98,.94), nightTint=new THREE.Color(.42,.54,.74);
  let tower,clock=0,choice,course=null;
  function nearest(p){
    return thermalSection(nearestThermal(columns,p),p.y,world.livingSky);
  }
  function frame(pilot,dt,visible,boost=0,pin=null){
    const f=pilot?.flight;
    const speed=pilot?.cruising ? f?.airspeed??0 : 0;
    wake?.(dt,!speed && !boost ? -1 : Math.max(boost,clamp((speed-32)/28,0,1),Math.sqrt(f?.roll?.tuck??0),
      Math.abs(pilot?.bank||0)*.85*(speed>25),.55*(f?.pull??0)));
    const sky=world.livingSky;
    tower=pilot ? nearest(pilot) : null;
    let target=null;
    if(pilot){
      const local=tower && range(pilot,tower)<tower.radius && pilot.y<tower.top-32;
      target=local?tower:nextThermal(columns,pilot,sky,choice);
      choice=target?.source;
      navigation.update(pilot,dt,pin);
    }
    const distance=target ? range(pilot,target) : Infinity;
    const active=distance<1200 && pilot.y<target.top;
    wind.visible=visible && active;
    if(!reduced && pilot?.cruising)clock+=dt*(sky?.convection??1);
    if(wind.visible){
      const y=clamp(pilot.y-150,target.y+30,target.top-330);
      const scale=target.radius/155;
      wind.position.set(target.x,y,target.z);
      wind.children.forEach((layer,i)=>{
        const h=(clock*6)%320-480+i*320;
        const band=thermalSection(choice,y+h+160,sky);
        layer.position.set(band.x-target.x,h,band.z-target.z);
        layer.rotation.y=-clock*.21;
        layer.scale.set(scale,1,scale);
      });
      const daylight=world.nightSky ? .12 : sky ? .14+.86*sky.convection : 1;
      plume.material.color.copy(nightTint).lerp(dayTint,world.nightSky ? 0 : sky ? sky.day : 1);
      const fade=clamp((1200-distance)/300,0,1)*clamp((target.top-pilot.y)/125,0,1);
      plume.material.opacity=(.12+.44*clamp((distance-40)/260,0,1))*daylight*fade;
    }
    dial(pilot,visible,target,sky);
    const goal=navigation.goal;
    course=visible && pilot?.cruising && goal ? degrees(Math.atan2(goal.x-pilot.x,pilot.z-goal.z)) : null;
  }
  return {columns,frame,nearest,navigation,landing:landingMark(world),get course(){return course;},
    diagnostics:()=>tower?{...tower,guide:choice,goal:navigation.name,
      climb:navigation.climb,course}:null};
}
