import * as T from '../../vendor/three.module.js';
import {makeGlove} from '../butterflies.js';
import {ahead,dry,range,toss,stepToss} from './land.js';
import {specimen} from './models.js';

export const names={stone:'Striped pebble',wood:'Wood cutting',grass:'Grass bundle',crystal:'Open geode'};
export const details={
  stone:'A pale seam circles the dark stone. Throw it low over the lake to see the splash.',
  wood:'The cross section shows a pale ring. Float this piece or take it to your tent for a bench.',
  grass:'Twisted blades hold the bundle together. The fishing kit now includes a grass fly.',
  crystal:'Pale tips grow from a purple cluster inside the broken rock.',
};

export function createHands({world,root,pilot,camera,hiker,notice,sound,record}){
  const group=new T.Group();
  const glove=makeGlove(true).group;
  const grip=new T.Vector3(),rotation=new T.Quaternion(),angles=new T.Euler();
  group.add(glove);
  root.add(group);
  const items=[],models=new Map();
  let held=null,inspect=false,spin=0,windup=0,grass=false;
  function model(kind){
    if(!models.has(kind))models.set(kind,specimen(kind));
    return models.get(kind).clone();
  }
  function remove(item){
    item.mesh.removeFromParent();
    items.splice(items.indexOf(item),1);
  }
  function spawn(kind,point,velocity){
    if(!dry(world,point))return;
    const item={kind,x:point.x,y:world.sampleHeight(point.x,point.z)+.075,z:point.z,
      mesh:model(kind),flight:velocity,age:0};
    item.mesh.position.copy(item);
    group.add(item.mesh);
    items.push(item);
    if(items.length>20)remove(items.find(p=>p!==held));
    return item;
  }
  function reachable(){
    let closest=null,best=Infinity;
    for(const item of items){
      if(item===held || item.flight)continue;
      const d=range(item,pilot);
      if(d>2.8 || Math.abs(item.y-pilot.y+1.85)>1.7)continue;
      const score=range(item,ahead(pilot,1.35))+.27*d;
      if(score<best){closest=item;best=score;}
    }
    return closest;
  }
  // Dress a patch close to the hiker with one loose prop. Existing large
  // rocks and the collision surface are never removed by an empty hand.
  function search(){
    if(reachable())return;
    for(const angle of [0,.36,-.36,1,-1,Math.PI]){
      const q=ahead(pilot,1.44,pilot.heading+angle);
      if(dry(world,q) && Math.abs(world.sampleHeight(q.x,q.z)-pilot.y+1.85)<.65){
        spawn('stone',q);
        return;
      }
    }
  }
  function collect(item){
    if(!item || held)return;
    held=item;
    spin=0;
    item.floating=false;
    item.age=0;
    record(item.kind);
    sound.chime(1,false);
    notice(names[item.kind]+' · Shift + Enter to inspect');
  }
  function action(gentle=false){
    if(!held){
      if(gentle || !reachable())search();
      const item=reachable();
      if(!item)return notice('Try a patch of dry ground.');
      collect(item);
      return;
    }
    // Release from the hiker, even with the follow camera behind them.
    const origin=ahead(pilot,.43);
    origin.y=pilot.y-.46;
    held.flight=toss(origin,pilot.heading,pilot.pitch,held.kind);
    // Set it by your boots, clear of the next specimen in front of you.
    if(gentle)Object.assign(held.flight,{vx:Math.sin(pilot.heading)*.25,vz:-Math.cos(pilot.heading)*.25,vy:0});
    held.mesh.scale.setScalar(1);
    held=null;
    inspect=false;
    windup=gentle?0:1;
  }
  function harvest(hit){
    const kind=hit.kind==='rock'?'crystal':hit.kind==='tree'?'wood':'grass';
    if(kind==='grass'){
      grass=true;
      record('grass');
      if(items.some(i=>i.kind==='grass' && (i===held || range(i,pilot)<4)))return false;
    }
    // Fragments tumble out from the actual contact position. A glancing
    // cut in a dense meadow still leaves just one bundle.
    const spot=[1.46,1.12,.78,.44,0].map(d=>ahead(pilot,d)).find(q=>dry(world,q));
    if(!spot)return false;
    const origin={...spot,y:world.sampleHeight(spot.x,spot.z)+.18};
    const v=toss(origin,pilot.heading+.75,0,kind);
    Object.assign(v,{vx:Math.cos(pilot.heading)*.53,vz:Math.sin(pilot.heading)*.53,vy:1.9});
    const item=spawn(kind,spot,v);
    if(item)record(kind);
    return !!item;
  }
  function frame(dt,{first,show,reduced,wind,rotating}){
    glove.visible=false;
    windup=Math.max(0,windup-dt*3.2);
    if(show && held){
      if(inspect)spin+=rotating*dt*2.25;
      const row=inspect?.03:Math.min(.266,camera.aspect*.16);
      if(first || inspect){
        glove.visible=true;
        glove.position.set(row,inspect?-.09:-.155,-.47).multiplyScalar(1.85)
          .applyQuaternion(camera.quaternion).add(camera.position);
        glove.quaternion.copy(camera.quaternion).multiply(rotation.setFromEuler(angles.set(.26,.5,.24,'YXZ')));
        glove.scale.setScalar(1.85);
        glove.localToWorld(grip.set(-.004,.069,-.056));
      }else hiker.skippingPose(1,0,grip);
      held.mesh.position.copy(grip);
      held.mesh.quaternion.copy(camera.quaternion).multiply(rotation.setFromEuler(angles.set(.18,spin,.14,'YXZ')));
      held.mesh.scale.setScalar(inspect?1.55:1);
    }else if(show && first && windup && !reduced){
      glove.visible=true;
      glove.position.set(.32*windup,-.19-.48*(1-windup),-.94).applyQuaternion(camera.quaternion).add(camera.position);
      glove.quaternion.copy(camera.quaternion).multiply(rotation.setFromEuler(angles.set(.37,1.02,.24,'YXZ')));
    }
    for(const item of [...items]){
      if(item===held){item.mesh.visible=show;continue;}
      item.mesh.visible=range(pilot,item)<76;
      item.age+=dt;
      if(item.age>165){remove(item);continue;}
      if(item.flight){
        const impact=stepToss(world,item.flight,dt);
        const {x,y,z}=item.flight;
        Object.assign(item,{x,y,z});
        if(!reduced)item.mesh.rotation.x+=dt*6;
        if(impact){
          item.flight=null;
          item.mesh.rotation.set(.09,spin,.07);
          if(impact==='splash'){
            world.disturbances?.splash(x,z,y,1);
            sound.plink(2);
            if(item.kind==='wood'||item.kind==='grass'){
              item.floating=true;
              record('drift');
              notice('Afloat · Watch the wind move it.');
            }else{
              record('splash');
              remove(item);
              continue;
            }
          }else if(impact==='lost'){remove(item);continue;}
          else item.y=world.sampleHeight(x,z)+.075;
        }
      }else if(item.floating){
        const x=item.x+dt*(wind?.x??.6)*.35,z=item.z+dt*(wind?.z??.4)*.35;
        if(world.sampleWaterLevel(x,z)===item.y && world.sampleHeight(x,z)<=item.y+.02){
          item.x=x;item.z=z;
        }
        if(!reduced)item.mesh.rotation.z=.085*Math.sin(item.age*2.7);
      }else item.y=world.sampleHeight(item.x,item.z)+.075;
      item.mesh.position.copy(item);
      if(item.floating)item.mesh.position.y+=.034;
    }
  }
  return {frame,action,harvest,search,reachable,
    inspect(){if(held)inspect=!inspect;},
    turn(amount){spin+=amount;},
    stow(){inspect=false;},
    useWood(){
      const item=held?.kind==='wood'?held:items.find(i=>i.kind==='wood' && !i.flight && !i.floating && range(i,pilot)<3);
      if(!item)return false;
      if(item===held){held=null;inspect=false;}
      remove(item);
      return true;
    },
    get grass(){return grass;},
    get held(){return held?.kind;},
    get inspecting(){return inspect;},
    stats:()=>items.map(({x,y,z,kind,floating,flight})=>({x,y,z,kind,floating:!!floating,moving:!!flight})),
  };
}
