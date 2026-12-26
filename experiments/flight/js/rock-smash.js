import * as THREE from '../vendor/three.module.js';
import {createRockEffects} from './rock-effects.js';

const reach=2.65, returnAfter=75, repairAfter=15;
const hidden=new THREE.Matrix4().makeScale(0,0,0);

// Keep the placed transform intact. Both woodland banks and instanced trail
// stones must return to their original seat, even after a change of detail.
function setBroken(stone,broken){
  stone.broken=broken;
  const {mesh,slot}=stone;
  if(mesh?.isInstancedMesh){
    if(slot<0)return;
    mesh.setMatrixAt(slot,broken ? hidden : stone.matrix);
    mesh.instanceMatrix.addUpdateRange(slot*16,16);
    mesh.instanceMatrix.needsUpdate=true;
  }else if(mesh)mesh.visible=!broken;
  for(const part of stone.fringe??[])part.visible=!broken;
}

export function createRockSmash({surface,ground,loose,parent}){
  const strikes=new Map();
  const effects=parent && createRockEffects(parent,surface,ground);
  let revision=0, blows=0, smashed=0;
  let lastAim;

  // The renderer recycles loose scree slots. Match by the original world
  // position every time it refills, and never restore into a stranger's slot.
  function refill(){
    lastAim=null;
    if(!loose)return;
    const attr=loose.instanceMatrix;
    attr.clearUpdateRanges();
    if(loose.count)attr.addUpdateRange(0,loose.count*16);
    for(const [stone,{item}] of strikes){
      if(stone.mesh!==loose)continue;
      stone.slot=-1;
      for(let i=0;i<loose.count;i++){
        if(attr.getComponent(i,12)!==item.x || attr.getComponent(i,14)!==item.z)continue;
        stone.slot=i;
        if(stone.broken)loose.setMatrixAt(i,hidden);
        break;
      }
    }
  }
  function nearby(pose){
    const items=surface.itemsNear(pose.x,pose.z,reach);
    if(!loose?.visible)return items;
    const data=loose.instanceMatrix.array;
    for(let i=0;i<loose.count;i++){
      const j=i*16;
      if(Math.abs(data[j+12]-pose.x)>reach+1 || Math.abs(data[j+14]-pose.z)>reach+1)continue;
      if(!data[j+5])continue;
      const matrix=new THREE.Matrix4().fromArray(data,j);
      items.push(surface.describe(loose.geometry,matrix,{mesh:loose,slot:i,matrix,form:'scree'}));
    }
    return items;
  }
  function target(pose){
    const dx=Math.sin(pose.heading), dz=-Math.cos(pose.heading);
    let best=null, score=Infinity;
    for(const item of nearby(pose)){
      const stone=item.boulder;
      if(!stone || stone.broken)continue;
      if(stone.form==='crag' || stone.form==='shelf' || stone.setting==='stream-sill')continue;
      const {min,max}=item.box;
      if(pose.x<min.x-reach || pose.x>max.x+reach || pose.z<min.z-reach || pose.z>max.z+reach)continue;
      const a=item.x-pose.x, b=item.z-pose.z;
      const forward=a*dx+b*dz, side=Math.abs(b*dx-a*dz);
      if(forward<=0 || side>.32+forward*.33)continue;
      const d=Math.hypot(a,b);
      const width=Math.max(max.x-min.x,max.z-min.z);
      if(d>reach+width*.55 || width<.28 || width>10)continue;
      if(surface.heightOn(item,pose.x,pose.z)>ground(pose.x,pose.z)+.05)continue;
      // Work back toward the hiker from the crown to find an exposed point
      // they can reach, even when the centre of the rock is further away.
      for(let r=Math.min(d,reach);r>.18 && r>d-width*.58;r-=.16){
        const x=pose.x+a*r/d, z=pose.z+b*r/d;
        const y=surface.heightOn(item,x,z);
        if(y>pose.y+1.75 || y<pose.y-1.15 || y<ground(x,z)+.065)continue;
        const value=r+2*side*r/d;
        if(value<score){
          score=value;
          const required=stone.form==='scree' || width<1.45 ? 1 : width<2.8 ? 2 : 3;
          best={item,stone,x,y,z,width,required};
        }
        break;
      }
    }
    return best;
  }
  // Only re-scan for the prompt if the hiker moves or the scenery changes.
  // A button press always resolves against the current geometry.
  function inReach({x,y,z,heading}){
    if(!lastAim || lastAim.revision!==revision || lastAim.x!==x || lastAim.z!==z ||
        lastAim.y!==y || lastAim.heading!==heading){
      lastAim={x,y,z,heading,revision,ready:!!target({x,y,z,heading})};
    }
    return lastAim.ready;
  }
  function missingAt(x,z){
    for(const [stone,{item}] of strikes){
      if(!stone.broken)continue;
      const {min,max}=item.box;
      const scree=stone.mesh===loose;
      const px=scree ? item.x : (min.x+max.x)/2;
      const pz=scree ? item.z : (min.z+max.z)/2;
      if(Math.abs(px-x)<.002 && Math.abs(pz-z)<.002)return true;
    }
    return false;
  }
  function looseAt(x,z){
    if(!loose?.visible)return false;
    const data=loose.instanceMatrix.array;
    for(let i=0;i<loose.count;i++){
      const j=i*16;
      if(data[j+5] && (data[j+12]-x)**2+(data[j+14]-z)**2<.56**2)return true;
    }
    for(const [stone,{item}] of strikes){
      if(stone.mesh===loose && (item.x-x)**2+(item.z-z)**2<.56**2)return true;
    }
    return false;
  }

  function strike(pose,reduced=false,onImpact){
    // Keep the button in Smash mode during the downswing. A second input
    // cannot spend the same strike twice, even on a recycled scree slot.
    for(const state of strikes.values())if(!state.impacted)return null;
    const rock=target(pose);
    if(!rock)return null;
    const hits=(strikes.get(rock.stone)?.hits??0)+1;
    const delay=reduced ? 0 : .24;
    const hit={kind:'rock',x:rock.x,y:rock.y,z:rock.z,delay,hits,required:rock.required,smashed:hits>=rock.required};
    const state={...rock,...hit,reduced,age:-delay,onImpact:()=>onImpact?.({...hit,delay:0})};
    strikes.set(rock.stone,state);
    lastAim=null;
    blows++;
    if(reduced)update(0,pose);
    return hit;
  }

  function update(dt,walker){
    for(const [stone,state] of strikes){
      state.age+=dt;
      if(state.age<0)continue;
      if(!state.impacted){
        state.impacted=true;
        if(state.smashed){
          setBroken(stone,true);
          revision++;
          smashed++;
        }
        effects?.impact(state);
        state.onImpact();
        state.onImpact=null;
      }
      if(!state.smashed){
        if(state.age>=repairAfter){
          effects?.clear(stone);
          strikes.delete(stone);
        }
        continue;
      }
      if(state.age<returnAfter)continue;
      const {min,max}=state.item.box;
      if(walker && walker.y<max.y+2.4 && walker.x>=min.x-.3 && walker.x<=max.x+.3 && walker.z>=min.z-.3 && walker.z<=max.z+.3)continue;
      effects?.clear(stone);
      setBroken(stone,false);
      strikes.delete(stone);
      revision++;
    }
    effects?.update(dt);
  }
  // Restarting a practice walk restores its obstacles, including a
  // partially chipped rock or a hammer stroke still in progress.
  function restoreNear({x,z},radius){
    for(const [stone,state] of strikes){
      if(Math.hypot(state.x-x,state.z-z)>radius)continue;
      effects?.clear(stone);
      if(stone.broken){setBroken(stone,false);revision++;}
      strikes.delete(stone);
    }
    lastAim=null;
  }
  return {target,inReach,missingAt,looseAt,strike,update,refill,restoreNear,effects:effects?.group,dispose:()=>effects?.dispose(),
    get revision(){return revision;},
    stats:()=>({blows,smashed,broken:[...strikes.keys()].filter(s=>s.broken).length}),
  };
}
