import * as T from '../vendor/three.module.js';
import {bankSubstrate} from './bank-substrate.js';
import {mountAtHit} from './fungi-mount.js';
import {random} from './taller-boulders/placement.js';

// One small colony at most per bank. The wood is modeled stranded debris;
// moss forms require vegetated ground and are excluded from bare gravel.
export function findBankColony(bank,{ground,dry,cover,trailClearance,surface}) {
  const rng=random(bank.seed^0x7a5491);
  if(rng()>(bank.kind==='steep-bank'?.20:.62)) return null;
  const along=Math.atan2(-bank.tz,bank.tx);
  for(let i=0;i<9;i++) {
    const s=(rng()-.5)*4, t=1.6+rng()*1.5;
    const x=bank.x+s*bank.tx+t*bank.nx,z=bank.z+s*bank.tz+t*bank.nz;
    const land=cover(x,z), wooded=/forest|wood|shrub/i.test(land);
    const vegetation=wooded||/grass|herb/i.test(land);
    const wood=(wooded || bank.kind==='inside-bend') && rng()<.63;
    if(!wood && !vegetation) continue;
    const radius=wood?.65:.32;
    if(bank.poses.some(p=>Math.hypot(p.x-x,p.z-z)<p.size*.72+radius)) continue;
    const clear=(wx,wz)=>dry(wx,wz) && trailClearance(wx,wz)>.55 &&
      surface.heightAt(wx,wz,ground(wx,wz))<=ground(wx,wz)+.035;
    if(!clear(x,z) || !Array.from({length:8},(_,n)=>n*Math.PI/4).every(a=>clear(x+radius*Math.cos(a),z+radius*Math.sin(a)))) continue;
    const preset=wood?'pale-wood':rng()<.5?'brown-ground':'red-litter';
    return {x,z,y:ground(x,z),yaw:along+(rng()-.5)*.8,preset,seed:bank.seed};
  }
  return null;
}

export function createBankColony(site,ground,groundColor,fieldProps,material,floorMaterial) {
  const {x,y,z,yaw,preset,seed}=site,wood=preset==='pale-wood',rng=random(seed^4127);
  const localHeight=(dx,dz)=>ground(x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z-dx*Math.sin(yaw)+dz*Math.cos(yaw))-y;
  const group=new T.Group();
  group.name=preset;
  const [r,g,b]=groundColor(x,z);
  const bankColor=new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace);
  const logTilt=wood?Math.atan2(localHeight(.55,0)-localHeight(-.55,0),1.1):0;
  const count=wood?4+Math.floor(rng()*4):preset==='red-litter'?2+Math.floor(rng()*3):1;
  const sites=[];
  for(let i=0;i<count;i++){
    const dx=wood?(i-(count-1)/2)*.082+(rng()-.5)*.033:(rng()-.5)*.11;
    const dz=wood?.35:(rng()-.5)*.13;
    const dy=wood?.10+dx*Math.tan(logTilt)+(rng()-.5)*.054:.4;
    const scale=(preset==='red-litter' && i>0?.50:.85)+rng()*.35;
    sites.push({dx,dy,dz,scale});
  }
  const stems=sites.map(({dx,dz})=>[dx,wood?.123:dz]);
  const geometry=bankSubstrate(wood?'log':'floor',seed,localHeight,'game',{preset,bankColor,logTilt,stems});
  const substrate=new T.Mesh(geometry,wood?material:floorMaterial);
  substrate.rotation.z=logTilt;
  group.add(substrate);substrate.updateMatrixWorld(true);
  const ray=new T.Raycaster(),dir=new T.Vector3(0,wood?0:-1,wood?-1:0);
  for(const {dx,dy,dz,scale} of sites) {
    ray.set(new T.Vector3(dx,dy,dz),dir);
    const hit=ray.intersectObject(substrate).find(h=>h.faceIndex<substrate.geometry.userData.hostFaces);
    if(!hit) continue;
    const body=new T.Mesh(fieldProps[preset],material);
    mountAtHit(hit,wood?'log':'floor',dir).decompose(body.position,body.quaternion,body.scale);
    body.scale.setScalar(scale);
    group.add(body);
  }
  if(group.children.length===1){substrate.geometry.dispose();return null;}
  group.position.set(x,y,z);group.rotation.y=yaw;
  return group;
}
