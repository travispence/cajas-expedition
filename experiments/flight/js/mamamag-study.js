import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

// A modeled step on the fitted outlet of upper Mamamag / Taitachugo.
// It is a game anchor, not a pin for the photographed ford or cascade.
const MODELED_STEP = [7834.65,3322.57];
const assetNames = ['cobble','boulder','ledge','shelf','puffballs'];
export const mamamagAssetURL = name => new URL(`../data/mamamag/${name}.glb`,import.meta.url);
const range = (n, seed) => {
  const k = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return k - Math.floor(k);
};

export function mamamagLayout(world) {
  const drainage = world.field?.drainage;
  const course = drainage?.lines[drainage.report?.contourAudit?.llaviucu?.reach];
  const near = ({x,z}) => Math.hypot(x-MODELED_STEP[0],z-MODELED_STEP[1]);
  const anchor = world.streams?.ledges.filter(p => near(p)<.5 &&
    course?.slice(0,150).some(([x,z])=>Math.hypot(x-p.x,z-p.z)<7))[0];
  if (!anchor) return null;
  const {x,z,tx,tz} = anchor;
  const at = (along,across) => ({x:x+tx*along+tz*across,z:z+tz*along-tx*across});
  const dry = p => !world.sampleWater(p.x,p.z) && !world.streams.contains(p.x,p.z);
  const ground = p => world.sampleHeight(p.x,p.z);
  const bed = p => world.sampleBase(p.x,p.z);
  const rows = Object.fromEntries(assetNames.map(name => [name,[]]));
  function rock(name,along,across,scale,yaw,{seat=.06, bank=true}={}) {
    const p = at(along,across);
    if (world.sampleWater(p.x,p.z) || (bank && !dry(p))) return;
    // Rocks straddle small slopes; sink the foot rather than float uphill.
    const size = {cobble:.44,boulder:2.6,ledge:2.1}[name] * scale;
    const r = size*.22;
    const lower = Math.min(...[[0,0],[0,r],[r,0],[0,-r],[-r,0]].map(([a,b])=>bed({x:p.x+a,z:p.z+b})));
    rows[name].push({...p,y:lower-seat*scale,yaw,scale,kind:name});
  }
  for(let i=0;i<32;i++){
    const cluster = Math.floor(i/8);
    const center = [[-26,-4.6],[-23,-5.8],[-19,-3.8],[-12,4.8]][cluster];
    rock('cobble',center[0]+(range(i,1)-.5)*4.9,center[1]+(range(i,2)-.5)*2.15,
      .24+1.25*range(i,3)**1.8,range(i,4)*Math.PI*2,{seat:.035,bank:false});
  }
  for(const [u,v,s,a] of [[-24,-2.2,.81,.2],[-20,-.7,.70,1.5],[-17,1.5,1.02,2.4],[-5,-10.2,.93,1.2],[2,-7.3,1.11,.6],[8,7.9,.72,2.9]]) {
    rock('boulder',u,v,s,a,{seat:.075});
  }
  for(const [u,v,s,a] of [[-4,-9.5,1.02,.6],[-1,-5.9,.91,2.8],[2,-4.8,.80,.8],[6,-5.2,.89,1.4],[8,6.7,.82,.3]]) {
    rock('ledge',u,v,s,a,{seat:.105});
  }

  // Deadwood is off the open line of travel. Mount brackets to bark, not rock.
  const logs = [];
  for(const [u,v,length,radius,angle] of [[-24,3.25,2.55,.18,.84],[-17,4.15,1.75,.13,1.14]]) {
    const p = at(u,v);
    const sx = Math.sin(angle), sz = Math.cos(angle);
    const a = {x:p.x-sx*length/2,z:p.z-sz*length/2};
    const b = {x:p.x+sx*length/2,z:p.z+sz*length/2};
    if (![a,p,b].every(dry)) continue;
    const ay = ground(a)+radius*.62, by = ground(b)+radius*.62;
    logs.push({a:{...a,y:ay},b:{...b,y:by},radius});
    for(const t of [.34,.65]){
      // Bark's near face looks upstream across the hiker's arrival line.
      const nx=-sz,nz=sx;
      rows.shelf.push({x:a.x+(b.x-a.x)*t+nx*radius*.92,z:a.z+(b.z-a.z)*t+nz*radius*.92,
        y:ay+(by-ay)*t+.045,yaw:Math.atan2(nx,nz),scale:t<.5?1.0:.82,kind:'shelf'});
    }
  }
  for(const [u,v,s,a] of [[-25.35,2.6,1.03,1.4],[-21.7,4.75,.85,2.7],[-19.7,4.25,.73,.7]]){
    const p=at(u,v);
    if(dry(p))rows.puffballs.push({...p,y:ground(p)-.018,yaw:a,scale:s,kind:'puffballs'});
  }
  const walk=at(-29,.15), walkTarget=at(-16,-2.5);
  const condor=at(-34,-11), airTarget=at(-4,-1.5);
  if(!dry(walk))return null;
  const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
  return {anchor,rows,logs,poses:{
    walk:{...walk,y:ground(walk)+1.85,heading:heading(walk,walkTarget),pitch:-.14,mode:'walk'},
    condor:{...condor,y:ground(condor)+9.5,heading:heading(condor,airTarget),pitch:-.59,mode:'flight'},
  }};
}

function deadwood(log) {
  const A=new THREE.Vector3(log.a.x,log.a.y,log.a.z),B=new THREE.Vector3(log.b.x,log.b.y,log.b.z);
  const axis=B.clone().sub(A), geometry=new THREE.CylinderGeometry(log.radius*.81,log.radius,axis.length(),12,4);
  const p=geometry.attributes.position, colors=new Float32Array(p.count*3);
  const deep=new THREE.Color('#3e2d24'), pale=new THREE.Color('#8e7452'), cut=new THREE.Color('#ac8863');
  const tint=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const bark=Math.atan2(p.getZ(i),p.getX(i));
    const t = .25+.25*Math.sin(bark*4.0)+.15*Math.cos(bark*7.0+p.getY(i)*8);
    if(geometry.attributes.normal.getY(i)>.9 || geometry.attributes.normal.getY(i)<-.9){
      tint.copy(pale).lerp(cut,.6+.25*Math.cos(Math.hypot(p.getX(i),p.getZ(i))*140));
    }else{
      tint.copy(deep).lerp(pale,t);
      const ridge=1+.10*Math.sin(bark*5+p.getY(i)*1.4);
      p.setX(i,p.getX(i)*ridge);p.setZ(i,p.getZ(i)*ridge);
    }
    tint.toArray(colors,i*3);
  }
  p.needsUpdate=true; geometry.computeVertexNormals();
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.position.copy(A).add(B).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  return mesh;
}

export async function buildMamamagStudy(layout, {loader = new GLTFLoader()} = {}) {
  const group=new THREE.Group(); group.name='Mamamag outlet · optional scenery study';
  const model=await Promise.all(assetNames.map(name=>loader.loadAsync(mamamagAssetURL(name).href)));
  const marker=new THREE.Object3D();
  for(const [i,name] of assetNames.entries()){
    const rows=layout.rows[name];
    if(!rows.length)continue;
    const source=model[i].scene.children[0];
    if(!source?.isMesh)throw Error('Expected one baked mesh for '+name);
    const instances=new THREE.InstancedMesh(source.geometry,source.material,rows.length);
    instances.name='Mamamag '+name;
    for(const [j,p] of rows.entries()){
      marker.position.set(p.x,p.y,p.z);marker.rotation.set(0,p.yaw,0);marker.scale.setScalar(p.scale);
      marker.updateMatrix();instances.setMatrixAt(j,marker.matrix);
    }
    instances.instanceMatrix.needsUpdate=true;
    instances.computeBoundingSphere();
    group.add(instances);
  }
  for(const log of layout.logs)group.add(deadwood(log));
  return group;
}
