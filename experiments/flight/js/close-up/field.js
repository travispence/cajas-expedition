import {puyaFleece} from '../optical-puya.js';
import {windAt} from '../landscape-weather.js';
import {skimmer,reedTip,bendReed,midgeModel,beatMidge} from '../llaviucu/micro-dragonfly.js';
import * as THREE from '../../vendor/three.module.js';
import { shoreStudy } from '../llaviucu/site.js';
import { makeHike, bearing } from '../expedition-route.js';
import { createBird, speciesCard } from '../birds.js';
import { plantSubject } from '../../botanical/plants.js';
import { perch, returnTime, strike } from './flight.mjs';
import { fitVisitor } from './cajas-visitor.mjs';
import { flowerVisits, reedVisits } from './visits.js';

const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const aim=(eye,target)=>({
  mode:'walk',x:eye.x,y:eye.y,z:eye.z,heading:bearing(eye,target),
  pitch:Math.atan2(target.y-eye.y,range(eye,target)),
});

// Find a dry shoulder near the first botanical stop. Stand off the path and
// turn the face of the actual exported spike towards the initial observer.
export function puyaSite(world,routes){
  const trail=makeHike(routes), eye=trail.at(12), angle=bearing(eye,trail.at(16));
  const base=world.sampleHeight(eye.x,eye.z);
  if(world.sampleWater(eye.x,eye.z))return;
  eye.y=base+1.85;
  const options=[];
  for(const sign of [-1,1])for(const distance of [1.75,2.1,2.6]){
    const x=eye.x+distance*Math.sin(angle+sign*1.08), z=eye.z-distance*Math.cos(angle+sign*1.08);
    const y=world.sampleHeight(x,z);
    if(world.sampleWater(x,z) || Math.abs(y-base)>.85)continue;
    const target={x,y:y+1.23,z};
    options.push({ x,y,z, target, pose:aim(eye,target), cost:Math.abs(y-base)+distance*.16 });
  }
  return options.sort((a,b)=>a.cost-b.cost)[0];
}

function dryBank(world,site) {
  const options=[];
  for(let i=0;i<12;i++)for(const d of [1.8,2.4,3,3.7,4.5,5]){
    const a=i*Math.PI/6, x=site.x+d*Math.sin(a), z=site.z+d*Math.cos(a);
    if(world.sampleWater(x,z))continue;
    const height=world.sampleHeight(x,z);
    if(Math.abs(height-site.y)>.9 || [[.4,0],[-.4,0],[0,.4],[0,-.4]].some(([dx,dz])=>
      world.sampleWater(x+dx,z+dz) || Math.abs(world.sampleHeight(x+dx,z+dz)-height)>.28))continue;
    const eye={x,y:height+1.85,z};
    options.push({eye,cost:d+Math.abs(height-site.y)*2});
    break;
  }
  return options.sort((a,b)=>a.cost-b.cost)[0]?.eye;
}

function anchor(world,patch,includeCut=false){
  const sites=world.shoreReedSites(patch).filter(s=>includeCut || !world.plantCuts?.cutAt(s));
  if(!sites.length)return;
  // The tallest clump supplies a single exposed stem above the stand.
  const site=sites.reduce((a,b)=>a.height>b.height?a:b);
  return {x:site.x,y:site.y+site.height+.18,z:site.z,base:site.y,turn:site.turn,seed:patch.seed};
}

export function reedObservation(world,origin,{includeCut=false,radius=1000}={}){
  const patches=world.shoreHabitat.patchesNear(origin.x,origin.z,radius);
  for(const patch of [...patches].sort((a,b)=>range(a,origin)-range(b,origin)).slice(0,100)){
    const top=anchor(world,patch,includeCut);
    if(!top)continue;
    const eye=dryBank(world,{x:top.x,y:patch.y,z:top.z});
    if(!eye)continue;
    const target={x:top.x,y:top.y+.025,z:top.z};
    top.turn=Math.atan2(eye.x-top.x,eye.z-top.z);
    return {top,target,pose:aim(eye,target)};
  }
}

// The perch sits on the left of the opening photograph. Allow room
// for the wider tailwind turn and the long abdomen on the way home.
// Hold this composition through the chase, with no automatic pan.
export function reedFraming({top,pose},aspect){
  const run=.365,depth=range(pose,top);
  const aimAt={x:top.x+Math.cos(top.turn)*run,y:top.y+.171,z:top.z-Math.sin(top.turn)*run};
  const fitZoom=ratio=>Math.max(1,Math.min(7,Math.floor(10*Math.min(1.81,.90*ratio)*depth)/10));
  return {aimAt,zoom:fitZoom(aspect),fitZoom};
}

// This stem grows above the stand. Keep the base in lake coordinates
// and express the lean in the local frame of the staged hunting line.
// A short regrowing stem bends much less than a full-height perch.
function perchBend(world,root,stem,tip,axis,elapsed){
  const h=stem.scale.y;
  let x=0,z=0,pressure=0;
  if(Number.isFinite(world?.windTime) && h>.01){
    const {x:east,z:south}=root.position,plants=world.vegetation,sky=world.livingSky;
    const time=world.windTime-.25-.10*(sky?.wetness??0);
    const air=windAt(east,south,time,sky?.wind?.gain??1,
      plants?.windCanopy?.(east,south)??0,plants?.windExposure?.(east,south)??1);
    pressure=air.x*air.x+air.z*air.z;
    const reach=.061*h*Math.min(h*h,1)/Math.sqrt(1+.65*pressure);
    const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y);
    x=(c*air.x-s*air.z)*reach;
    z=(s*air.x+c*air.z)*reach;
    // Leave a short, damped oscillation in the stalk after takeoff and
    // landing. Neither motion follows the animal through the air.
    if(elapsed>0){
      const landed=elapsed>=returnTime,age=landed?elapsed-returnTime:elapsed;
      x+=(landed?.086:-.063)*reach*Math.sin(25*age)*Math.exp(-6.8*age);
    }
  }
  bendReed(stem,x,z,tip,axis);
  return pressure;
}

// A small moving target elicits a quick tip, a short hold and a return.
// Once airborne, the head follows the bearing of the approaching midge.
// All angles are relative to the thorax, never accumulated frame to frame.
function trackMidge(head,prey,state,group,active){
  const {clamp,smoothstep}=THREE.MathUtils;
  let pitch=0,roll=0,yaw=0;
  if(active && prey.visible){
    const t=state.elapsed;
    const glance=smoothstep(t,-.69,-.60)*(1-smoothstep(t,-.21,-.10));
    const hunt=smoothstep(t,-.095,.13)*(1-smoothstep(t,strike-.24,strike));
    const weight=(glance+hunt)*state.emerge;
    const dx=prey.position.x-group.position.x,dy=prey.position.y-group.position.y;
    const elevate=Math.atan2(dy-.019,Math.max(.033,dx-.01))+state.dragon.pitch;
    pitch=weight*clamp(elevate,-.29,.33);
    roll=.235*glance*state.emerge;
    yaw=.087*glance*smoothstep(t,-.58,-.19);
  }
  head.rotation.set(roll-.63*group.rotation.x,yaw,pitch-.63*group.rotation.z,'ZXY');
}

// Local +X faces the midge, +Y up, root at the six feet. Four independently
// hinged membranes share one material. Distances are illustrative metres.
export function makeSkimmer(software=false,world) {
  const group=new THREE.Group(), body=new THREE.Group();
  group.add(body);
  const {hinges,flex,head}=skimmer(body,software,world?.wingLight);
  const tip=new THREE.Vector3(),axis=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const departure=new THREE.Quaternion(),level=new THREE.Quaternion();
  const stem=reedTip();
  const root=new THREE.Group();
  const swarm=new THREE.Group(), insects=[];
  let height=1, flight=0, wasCut, crossing;
  const start=new THREE.Vector3(),away=new THREE.Vector3(1.42,.42,-.87);
  const fly=midgeModel(software);
  for(let i=0;i<6;i++){
    const insect=i===0?fly:fly.clone();
    insects.push(insect);swarm.add(insect);
  }
  root.add(group,stem,swarm);
  function setSite(site,sameStand=false) {
    const moved=site.x!==root.position.x || site.z!==root.position.z;
    if(moved){
      crossing=null;
      // When a standing neighbour replaces the lost perch, start where
      // the insect actually was. A different stand gets a fresh visitor.
      if(sameStand && group.visible){
        const position=group.getWorldPosition(new THREE.Vector3());
        const attitude=new THREE.Quaternion().setFromAxisAngle(up,root.rotation.y-site.turn)
          .multiply(group.quaternion);
        crossing={position,attitude,yaw:body.rotation.y,age:0};
      }
      wasCut=sameStand?false:undefined;
      if(crossing)flight=0;
    }
    root.position.set(site.x,site.y,site.z);
    root.rotation.y=site.turn;
    height=site.y-site.base;
    if(moved && crossing){
      const p=root.worldToLocal(crossing.position),d=p.length();
      crossing.duration=.41+d/3.6;
      crossing.height=Math.min(.64,.125+d*.13);
      crossing.turn=Math.atan2(p.z,-p.x);
    }
  }
  function pose(state,patch,cut,dt=0,reduced=false) {
    const {x,y,pitch,flying,facing}=state.dragon;
    const k=1-state.conceal;
    // The perch is rooted even when cropped. On a live cut, depart from
    // the actual point in the chase. A restored cut starts vacated.
    stem.scale.y=height*(cut?.scale??1);
    stem.position.y=stem.scale.y/2-height;
    if(reduced || cut)crossing=null;
    if(wasCut===undefined || reduced)flight=cut?1:0;
    if(cut && wasCut===false && !reduced){
      flight=0;
      start.copy(group.position);
      departure.copy(group.quaternion);
    }
    wasCut=!!cut;
    flight=THREE.MathUtils.clamp(flight+dt*(cut?1.32:-.68),0,1);
    group.visible=flight<1;
    group.position.set((x-perch.x)*.00175*k,(perch.y-y)*.00175*k,.095*flying*Math.sin(state.elapsed*2.2)*k);
    const pressure=perchBend(reduced?null:world,root,stem,tip,axis,cut?0:state.elapsed);
    // The claws follow the moving cut face as long as they carry weight.
    // Leave the flight course and strike point in the original frame.
    const seated=1-flying*k;
    group.position.addScaledVector(tip,seated);
    group.quaternion.setFromUnitVectors(up,axis).slerp(level,1-seated);
    const lift=THREE.MathUtils.smoothstep(flight,0,1);
    if(cut || flight>0){
      if(cut){
        group.position.copy(start);
        group.quaternion.copy(departure);
      }
      group.quaternion.slerp(level,lift);
      group.position.lerp(away,lift);
      group.position.y+=.16*Math.sin(lift*Math.PI);
    }
    const {smoothstep,lerp,clamp}=THREE.MathUtils;
    let depart=smoothstep(flight,0,.19);
    let direction=lerp(Math.acos(clamp(facing,-1,1)),cut ? .55 : Math.PI+.55,depart);
    if(crossing){
      const {duration,height,position,attitude,yaw,turn}=crossing;
      const t=Math.min(1,(crossing.age+=dt)/duration),arc=smoothstep(t,0,1);
      group.position.lerp(position,1-arc);
      group.position.y+=height*Math.sin(Math.PI*t);
      group.quaternion.slerp(attitude,1-arc);
      const lift=smoothstep(t,0,.23),settle=smoothstep(t,.68,1);
      const from=turn+Math.atan2(Math.sin(yaw-turn),Math.cos(yaw-turn));
      direction=lerp(from,turn,lift)*(1-settle);
      depart=lift*(1-settle);
      if(t>=1)crossing=null;
    }
    const flap=Math.max(flying*k,depart);
    // Rotate around the claws on the stem, then around the thorax in air.
    const offset=.016*(1-flap)*Math.sin(pitch);
    body.position.set(offset*Math.cos(direction),.016*(flap+(1-flap)*Math.cos(pitch)),-offset*Math.sin(direction));
    body.rotation.set(0,direction,-pitch+.13*(cut?1:-1)*depart,'YXZ');
    flex(flap);
    // The front pair hang a little lower at rest. The exposed wings
    // rise in the same breeze that bends this reed. Open a fraction
    // before the feet let go and lower them after the claws return.
    const ready=reduced?0:smoothstep(state.elapsed,-.17,0)*
      (1-smoothstep(state.elapsed,returnTime,returnTime+.34));
    const breeze=.19*smoothstep(pressure,.01,.73);
    for(const {hinge,side,front} of hinges){
      const rest=(front?1.68:1.50)-breeze;
      const spread=lerp(rest,1.37,Math.max(ready,flap));
      const beat=.57*Math.sin(state.t*29+(front?0:-1.14))*flap;
      hinge.rotation.x=side*lerp(spread+beat,.76,state.conceal*(1-depart));
    }
    const inFlight=Math.floor(patch.midges)+(state.captured?1:0);
    for(const [i,midge] of insects.entries()){
      midge.visible=i===0 ? state.midgeVisible : i<inFlight && k>.1 && !cut;
      if(!midge.visible)continue;
      const spin=state.t*(1+i*.15)+i*7.33;
      if(i===0){
        midge.position.set((state.prey.x-perch.x)*.00175,(perch.y-state.prey.y)*.00175-.35*(1-state.emerge),group.position.z);
      }else{
        midge.position.set(.18+.27*Math.sin(spin)+i*.072,.05+.16*Math.cos(spin)+.035*Math.sin(spin*6),.20*Math.cos(spin*1.7)-.16);
      }
      midge.scale.setScalar(.001*(i===0?state.emerge:.65*k));
      // The target flies towards the reed. Others turn along the
      // tangent to their own circuits, keeping the same emergence count.
      const yaw=i===0?Math.PI+.11*Math.sin(spin*3):Math.atan2(.34*Math.sin(spin*1.7),.27*Math.cos(spin));
      midge.rotation.set(.17*Math.sin(spin*4),yaw,.12*Math.sin(spin*5),'YXZ');
      beatMidge(midge,spin,reduced,i===0 && state.captured);
    }
    trackMidge(head,insects[0],state,group,!reduced && !cut && !flight);
  }
  return {root,group,setSite,pose,get returning(){return !!crossing || wasCut!==undefined && flight>0;}};
}

// Both visitors leave a cluster on the bloom that received the pollen.
// Batch all eight grains into one geometry, shared by the three flowers
// and the carrier. The grains and liquid are enlarged for the field lens.
export function flowerSigns(plant,traveller,small=false){
  // Five shaded grains on a butterfly use the same triangle budget as
  // the eight larger marks in the Puya study.
  const grain=small?new THREE.OctahedronGeometry(1,1):new THREE.IcosahedronGeometry(1,0);
  const v=grain.attributes.position,positions=[],colors=[],normals=[];
  const gold=new THREE.Color(0xffba28),light=new THREE.Color(0xffed95);
  for(let i=0;i<(small?5:8);i++){
    const r=.0019+.0007*Math.sin(i*7.2);
    const x=.004*Math.cos(i*2.4),y=.004*Math.sin(i*2.4),z=.007*i/8;
    const ink=i%3 ? gold : light;
    for(let j=0;j<v.count;j++){
      positions.push(x+r*v.getX(j),y+r*v.getY(j),z+r*v.getZ(j));
      if(small)normals.push(v.getX(j),v.getY(j),v.getZ(j));
      colors.push(ink.r,ink.g,ink.b);
    }
  }
  const cluster=new THREE.BufferGeometry();
  cluster.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  cluster.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  if(small)cluster.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  const dust=small?new THREE.MeshLambertMaterial({vertexColors:true}):new THREE.MeshBasicMaterial({vertexColors:true});
  const droplet=small?new THREE.SphereGeometry(1,10,7):grain;
  const liquid=small?new THREE.MeshLambertMaterial({color:0xf1bd51,transparent:true,opacity:.78,depthWrite:false}):new THREE.MeshBasicMaterial({color:light});
  const carrier=new THREE.Mesh(cluster,dust);
  if(small)carrier.scale.setScalar(.17);
  traveller.add(carrier);
  const marks=Array.from({length:3},()=>{
    const bloom=new THREE.Mesh(cluster,dust), nectar=new THREE.Mesh(droplet,liquid);
    plant.add(bloom,nectar);
    return {bloom,nectar};
  });
  function update(memory,carrying){
    carrier.visible=carrying;
    for(const [i,{bloom,nectar}] of marks.entries()){
      bloom.visible=memory.pollen[i]>.03;
      bloom.scale.setScalar((small?.29:1.75)*Math.sqrt(memory.pollen[i]));
      nectar.visible=memory.nectar[i]>.15;
      const size=(small?.00159:.006)*memory.nectar[i];
      nectar.scale.set(size,size*(small?.78:1),size);
    }
  }
  return {marks,carrier,update};
}

function pollenMarks(stalk,spec,root){
  const {marks,carrier,update}=flowerSigns(stalk,root);
  for(const [i,{bloom,nectar}] of marks.entries()){
    bloom.position.fromArray(spec.sites[i].mouth);
    nectar.position.copy(bloom.position).addScaledVector(new THREE.Vector3(...spec.sites[i].outward),.006);
  }
  return (state,memory)=>{
    carrier.position.fromArray(state.bill);
    carrier.rotation.y=state.direction;
    update(memory,state.carrying);
  };
}

export function fieldEncounters(scene,world,routes,{software=false}={}){
  const site=puyaSite(world,routes);
  const roosts=[], targets=[];
  const group=new THREE.Group();
  group.name='Puya and reed encounters';
  scene.add(group);
  let observation, spike, loading, plantStatus='idle', refresh=0, last;
  function preparePlant(){
    if(!site || loading)return loading;
    plantStatus='loading';
    loading=import('./puya.js').then(mod=>mod.loadSpike(2611,undefined,!software)).then(model=>{
      const root=new THREE.Group(), stalk=new THREE.Group();
      const flower=new THREE.Mesh(model.geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:!model.optical}));
      if(model.optical)puyaFleece(flower.material);
      flower.rotation.y=model.spec.rotation;
      stalk.add(flower);
      const bird=fitVisitor(createBird('metaltail'));
      root.add(stalk,bird.root);
      group.add(root);
      root.position.set(site.x,site.y,site.z);
      root.rotation.y=Math.atan2(site.pose.x-site.x,site.pose.z-site.z);
      spike={...model,root,stalk,bird,visit:flowerVisits(model.spec),dust:pollenMarks(stalk,model.spec,root)};
      plantStatus='ready';
    }).catch(error=>{plantStatus='unavailable';console.warn('Puya field model unavailable',error);});
    return loading;
  }
  function prepareReeds(near){
    observation=near ?? reedObservation(world,{x:2872.43,z:-2440.79},{includeCut:true});
    last=null;
    return observation;
  }
  let plantRevision=-1;
  function populate(eye) {
    plantRevision=world.plantCuts?.revision;
    const stands=world.shoreHabitat.patchesNear(eye.x,eye.z,24);
    const near=[];
    if(observation && range(observation.top,eye)<24)near.push(observation.top);
    for(const patch of [...stands].sort((a,b)=>range(a,eye)-range(b,eye))){
      if(near.length>=(software?1:3))break;
      if(Math.abs(patch.y-eye.y)>20 || near.some(top=>top.seed===patch.seed))continue;
      // The guided camera stays at its chosen root. In an ordinary
      // stand prefer the tallest intact stem. When none is left, keep
      // the previous root long enough to show the departure.
      const top=anchor(world,patch)??roosts.find(r=>r.site?.seed===patch.seed)?.site;
      if(top)near.push(top);
    }
    while(roosts.length<near.length){
      const rig=makeSkimmer(software,world);
      roosts.push(rig);
      group.add(rig.root);
    }
    // Walking between two patches can reverse their order by distance.
    // Match the old residents before filling any vacant places.
    const occupants=near.map(site=>roosts.find(r=>r.site && r.site.seed===site.seed));
    const free=roosts.filter(r=>!occupants.includes(r));
    for(const [i,site] of near.entries()){
      const rig=occupants[i]??free.shift();
      if(!occupants[i] || range(site,rig.site)>.01)rig.visit=reedVisits(i*.61);
      rig.root.visible=true;
      rig.setSite(site,!!occupants[i]);
      rig.site=site;
    }
    for(const rig of free){rig.site=null;rig.root.visible=false;}
  }
  function frame(eye,dt,enabled,reduced){
    targets.length=0;
    group.visible=enabled;
    if(!enabled){last=null;return;}
    const atPlant=site && eye.distanceToSquared(new THREE.Vector3(site.x,site.y,site.z))<35**2;
    if(atPlant && !loading)void preparePlant();
    if(spike){
      spike.root.visible=!!atPlant;
      if(atPlant) {
        const {root,stalk,bird}=spike;
        const patch=world.habitats.site('flowers',site);
        const state=spike.state=spike.visit(patch,world.livingSky,dt,reduced);
        stalk.rotation.z=state.bend;
        bird.pose(state);
        spike.dust(state,patch);
        const center=root.localToWorld(new THREE.Vector3(...state.bill));
        targets.push({kind:'puya',species:speciesCard('metaltail'),objects:[bird.root],center,radius:.15,
          activity:({shelter:'Sheltering on the Puya',waiting:'Waiting for nectar',sip:'Drinking nectar',carrying:'Carrying pollen'})[state.action]??'Hovering by the Puya',origin:'Field'});
        // At macro distances a photograph can include the inflorescence
        // while the midpoint of the long stem sits below the frame.
        const bloom=root.localToWorld(new THREE.Vector3(0,1.24,.065));
        targets.push({kind:'puya',species:plantSubject('puya-clava-herculis'),objects:[stalk],
          center:bloom,radius:1,activity:'Flowering',origin:'Field'});
      }
    }
    refresh-=dt;
    if(!last || plantRevision!==world.plantCuts?.revision || last.distanceToSquared(eye)>25 || (refresh<=0 && last.distanceToSquared(eye)>.25)){
      populate(eye);last=eye.clone();refresh=.55;
    }
    for(const rig of roosts) {
      if(!rig.site)continue;
      const cut=world.plantCuts.cutAt(rig.site);
      const patch=world.habitats.site('reeds',rig.site);
      const state=rig.state=rig.visit(patch,world.livingSky,dt,reduced,!!cut||rig.returning);
      rig.pose(state,patch,cut,dt,reduced);
      if(cut)continue;
      targets.push({kind:'dragonfly',species:{id:'red-dragonfly',name:'Red dragonfly'},objects:[rig.group],
        center:rig.group.getWorldPosition(new THREE.Vector3()),radius:.112,
        activity:rig.returning?'Returning to a reed':({shelter:'Sheltering on a reed',hunt:'Hunting a midge',caught:'Returning with a midge'})[state.action]??'Perched on a reed',origin:'Field'});
    }
  }
  function inView(camera){
    const point=new THREE.Vector3();
    if(world.illincocha?.shallowsInView(camera,point))return 'shallows';
    const study=world.valleyForest && shoreStudy(world,camera,point);
    if(study)return study;
    for(const target of targets) {
      if(camera.position.distanceToSquared(target.center)>12**2)continue;
      point.copy(target.center).project(camera);
      if(Math.abs(point.x)<.8 && Math.abs(point.y)<.8 && Math.abs(point.z)<1)return target.kind;
    }
  }
  return {
    site,preparePlant,prepareReeds,frame,inView,targets,
    get spike(){return spike;},get plantStatus(){return plantStatus;},
    get skimmer(){return roosts.find(r=>r.site===observation?.top);},
    diagnostics:()=>({plantStatus,roosts:roosts.filter(r=>r.root.visible&&group.visible).length,
      subjects:targets.map(({kind,activity,center})=>({kind,activity,x:center.x,y:center.y,z:center.z}))}),
  };
}
