import * as THREE from '../../vendor/three.module.js';
import { makeHike, bearing } from '../expedition-route.js';
import { createBird, speciesCard } from '../birds.js';
import { plantSubject } from '../../botanical/plants.js';
import { courses, moment, perch } from './flight.mjs';
import { fitVisitor } from './cajas-visitor.mjs';
import { sample } from './watch.mjs';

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

function anchor(world,patch){
  const sites=world.shoreReedSites(patch).filter(s=>!world.plantCuts?.cutAt(s));
  if(!sites.length)return;
  // The tallest clump supplies a single exposed stem above the stand.
  const site=sites.reduce((a,b)=>a.height>b.height?a:b);
  return {x:site.x,y:site.y+site.height+.18,z:site.z,base:site.y,turn:site.turn,seed:patch.seed};
}

export function reedObservation(world,origin){
  const patches=world.shoreHabitat.patchesNear(origin.x,origin.z,1000);
  for(const patch of [...patches].sort((a,b)=>range(a,origin)-range(b,origin)).slice(0,100)){
    const top=anchor(world,patch);
    if(!top)continue;
    const eye=dryBank(world,{x:top.x,y:patch.y,z:top.z});
    if(!eye)continue;
    const target={x:top.x,y:top.y+.025,z:top.z};
    top.turn=Math.atan2(eye.x-top.x,eye.z-top.z);
    return {top,target,pose:aim(eye,target)};
  }
}

// Local +X faces the midge, +Y up, root at the six feet. Four independently
// hinged membranes share one material. Distances are illustrative metres.
export function makeSkimmer() {
  const group=new THREE.Group(), body=new THREE.Group(), hinges=[];
  group.add(body);
  const vertices=[], colours=[];
  function ellipsoid(x,y,z,rx,ry,rz,ink){
    const shape=new THREE.SphereGeometry(1,10,6);
    shape.scale(rx,ry,rz);shape.translate(x,y,z);
    const rgb=new THREE.Color(ink);
    const p=shape.attributes.position;
    for(const i of shape.index.array){
      vertices.push(p.getX(i),p.getY(i),p.getZ(i));
      colours.push(rgb.r,rgb.g,rgb.b);
    }
    shape.dispose();
  }
  ellipsoid(0,0,0,.013,.009,.009,0xcf391a);
  ellipsoid(.014,.002,0,.009,.008,.009,0x992b10);
  for(const side of [-1,1])ellipsoid(.016,.004,side*.006,.005,.006,.005,0x5d230c);
  for(let i=0;i<10;i++){
    const r=.0042-.00016*i;
    ellipsoid(-.012-i*.007,0,0,.0046,r,r,i%3?0xe34017:0x902413);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geo.computeVertexNormals();
  body.add(new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true})));
  const legs=[];
  const membrane=new THREE.MeshBasicMaterial({color:0xffe9ad,side:THREE.DoubleSide,transparent:true,opacity:.67,depthWrite:false});
  const veins=new THREE.LineBasicMaterial({color:0x664828});
  for(const side of [-1,1]){
    for(let i=-1;i<=1;i++){
      const mid=[i*.012+.003,-.006,side*.009];
      legs.push(i*.005,0,0,...mid,...mid,i*.005,-.016,side*.001);
    }
    for(const front of [true,false]){
      const hinge=new THREE.Group();
      hinge.position.set(front?.004:-.006,.004,0);
      body.add(hinge);
      const wing=new THREE.Shape();
      const lean=front?.017:-.031;
      wing.moveTo(0,0);wing.bezierCurveTo(.013,.02,lean+.012,.061,lean,.065);
      wing.bezierCurveTo(lean-.009,.064,-.014,.02,0,0);
      const film=new THREE.Mesh(new THREE.ShapeGeometry(wing,9),membrane);
      hinge.add(film,new THREE.Line(new THREE.BufferGeometry().setFromPoints(wing.getPoints(12)),veins));
      hinges.push({hinge,side,front});
    }
  }
  const wire=new THREE.BufferGeometry();
  wire.setAttribute('position',new THREE.Float32BufferAttribute(legs,3));
  body.add(new THREE.LineSegments(wire,veins));
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.002,.005,1,6),new THREE.MeshLambertMaterial({color:0xb19c50}));
  const root=new THREE.Group();
  root.add(group,stem);
  function setSite(site) {
    root.position.set(site.x,site.y,site.z);
    root.rotation.y=site.turn;
    stem.scale.y=site.y-site.base;
    stem.position.y=-stem.scale.y/2;
  }
  function pose(state) {
    const {x,y,pitch,flying,facing}=state.dragon;
    group.position.set((x-perch.x)*.00175,(perch.y-y)*.00175,.095*flying*Math.sin(state.elapsed*2.2));
    body.position.y=.016;
    body.rotation.set(0,Math.acos(Math.max(-1,Math.min(1,facing))),-pitch,'YXZ');
    for(const {hinge,side,front} of hinges){
      hinge.rotation.x=side*(1.37+.57*Math.sin(state.t*29+(front?0:-1.14))*flying);
    }
  }
  return {root,group,setSite,pose};
}

export function fieldEncounters(scene,world,routes){
  const site=puyaSite(world,routes);
  const roosts=[], targets=[];
  const group=new THREE.Group();
  group.name='Puya and reed encounters';
  scene.add(group);
  let observation, spike, loading, plantStatus='idle', t=0, refresh=0, last;
  function preparePlant(){
    if(!site || loading)return loading;
    plantStatus='loading';
    loading=import('./puya.js').then(mod=>mod.loadSpike(2611)).then(model=>{
      const root=new THREE.Group(), stalk=new THREE.Group();
      const flower=new THREE.Mesh(model.geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true}));
      flower.rotation.y=model.spec.rotation;
      stalk.add(flower);
      const bird=fitVisitor(createBird('metaltail'));
      root.add(stalk,bird.root);
      group.add(root);
      root.position.set(site.x,site.y,site.z);
      root.rotation.y=Math.atan2(site.pose.x-site.x,site.pose.z-site.z);
      spike={...model,root,stalk,bird};
      plantStatus='ready';
    }).catch(error=>{plantStatus='unavailable';console.warn('Puya field model unavailable',error);});
    return loading;
  }
  function prepareReeds(){
    observation=reedObservation(world,{x:2872.43,z:-2440.79});
    refresh=0;
    return observation;
  }
  let plantRevision=-1;
  function populate(eye) {
    plantRevision=world.plantCuts?.revision;
    const stands=world.shoreHabitat.patchesNear(eye.x,eye.z,24);
    const near=[];
    if(observation && !world.plantCuts?.cutAt(observation.top) && range(observation.top,eye)<24)near.push(observation.top);
    for(const patch of [...stands].sort((a,b)=>range(a,eye)-range(b,eye))){
      if(near.length>=3)break;
      if(Math.abs(patch.y-eye.y)>20 || near.some(top=>top.seed===patch.seed))continue;
      const top=anchor(world,patch);
      if(top)near.push(top);
    }
    while(roosts.length<near.length){
      const rig=makeSkimmer();
      roosts.push(rig);
      group.add(rig.root);
    }
    for(const [i,rig] of roosts.entries()){
      rig.site=near[i];rig.root.visible=!!rig.site;
      if(rig.site)rig.setSite(rig.site);
    }
  }
  function frame(eye,dt,enabled,reduced){
    targets.length=0;
    group.visible=enabled;
    if(!enabled){last=null;return;}
    t+=dt;
    const atPlant=site && eye.distanceToSquared(new THREE.Vector3(site.x,site.y,site.z))<35**2;
    if(atPlant && !loading)void preparePlant();
    if(spike){
      spike.root.visible=!!atPlant;
      if(atPlant) {
        const {root,stalk,bird,spec,route}=spike;
        const seconds=reduced?3.9:t*.74;
        const state=sample(spec,route[Math.floor(seconds/5)%route.length],seconds%5*60);
        stalk.rotation.z=state.bend;
        bird.pose(state);
        const center=root.localToWorld(new THREE.Vector3(...state.bill));
        targets.push({kind:'puya',species:speciesCard('metaltail'),objects:[bird.root],center,radius:.15,
          activity:state.contact!=null?'At the Puya':'Hovering by the Puya',origin:'Field'});
        targets.push({kind:'puya',species:plantSubject('puya-clava-herculis'),objects:[stalk],
          center:new THREE.Vector3(site.x,site.y+.98,site.z),radius:1,activity:'Flowering',origin:'Field'});
      }
    }
    refresh-=dt;
    if(!last || plantRevision!==world.plantCuts?.revision || last.distanceToSquared(eye)>25 || (refresh<=0 && last.distanceToSquared(eye)>.25)){
      populate(eye);last=eye.clone();refresh=.55;
    }
    for(const rig of roosts) {
      if(!rig.site)continue;
      const offset=rig.site===observation?.top?0:(rig.site.seed>>>0)%64/8;
      const state=moment(reduced?0:(t+offset)%8,3.4,courses[0]);
      rig.pose(state);
      targets.push({kind:'dragonfly',species:{id:'red-dragonfly',name:'Red dragonfly'},objects:[rig.group],
        center:rig.group.getWorldPosition(new THREE.Vector3()),radius:.112,
        activity:state.dragon.flying?'Patrolling the reeds':'Perched on a reed',origin:'Field'});
    }
  }
  function inView(camera){
    const point=new THREE.Vector3();
    for(const target of targets) {
      if(camera.position.distanceToSquared(target.center)>12**2)continue;
      point.copy(target.center).project(camera);
      if(Math.abs(point.x)<.8 && Math.abs(point.y)<.8 && Math.abs(point.z)<1)return target.kind;
    }
  }
  return {
    site,preparePlant,prepareReeds,frame,inView,targets,
    diagnostics:()=>({plantStatus,roosts:roosts.filter(r=>r.root.visible&&group.visible).length,
      subjects:targets.map(({kind,activity,center})=>({kind,activity,x:center.x,y:center.y,z:center.z}))}),
  };
}
