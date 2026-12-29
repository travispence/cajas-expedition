// Pairs share a clearing or a plant. A change of light changes the visitor.
// No sown terrain cells, scene reloads or new notebook save keys are needed.
import {Group,Vector3} from '../../vendor/three.module.js';
import {valleyAnimals} from './fauna-list.js';
import {makeValleyAnimal} from './fauna-models.js';
import {rig,sides} from './fauna-shapes.js';
import {visits} from './site.js';

const reach={log:58,pasture:58,meadow:18,stream:12};
const shape={
  // Aim above the feet, camera radius, stride length, wariness in metres.
  brocket:[.36,.52,1.04,5.2], 'mountain-paca':[.17,.31,.49,4.2],
  culpeo:[.33,.74,.98,6.8], 'mountain-coati':[.17,.36,.4,4.5],
  'red-bumblebee':[0,.023], 'tailless-bat':[0,.165],
  'zurucucho-frog':[.015,.043], priscula:[0,.044],
};
const tau=Math.PI*2;
function smooth(f){return f*f*(3-2*f);}

export function activeAt({start,end},hour){
  return start<end?hour>=start&&hour<end:hour>=start||hour<end;
}

// Split wood and an irregular tangle spanning its shaded centre. Keep the
// silk and the wood independent of the animal for the camera visibility test.
function hollow(){
  const {part,finish}=rig('Llaviucu · Under the bank');
  const wood=part();
  wood.oval(0,-.141,-.045,.235,.313,.13,0x38241c,0,12,7);
  wood.oval(0,.02,.017,.105,.136,.081,0x100f11,0,10,6);
  for(const s of sides){
    for(let i=0;i<5;i++){
      const a=-.27+.13*i;
      wood.oval(s*(.078+i*.024),-.073,.085-i*.018,.055,.215-i*.016,.046,
        [0x56351e,0x856149,0x3f2515,0x62381b,0x40291c][i],a*s,8,6);
    }
    for(let i=0;i<10;i++){
      wood.oval(s*(.076+.044*Math.sin(i*4.3)),-.09+i*.02,.104+.025*Math.cos(i*3.9),
        .019,.014,.017,i%2?0x63723f:0x727c47,i,6,4);
    }
    for(let i=0;i<6;i++){
      const a=i*.014;
      wood.rod([s*.052,.13,.056+a],[s*.041,.13,.164-a],.00018,.00011,0xad9f8b,3);
      wood.rod([s*.056,.13,.056+a],[-s*.059,.13,.147-a*.5],.00013,.00012,0x978576,3);
    }
  }
  return finish();
}

// A handful of fallen fruits and young shoots in the gap. Use the
// sampled bank at each stem rather than projecting a level carpet.
function feedingPatch(world,station,fruit) {
  const {part,finish}=rig('Llaviucu · Leaf litter');
  const m=part();
  const [x,z]=station.look,y=world.sampleHeight(x,z);
  for(let i=0;i<33;i++){
    const a=i*2.39996,r=.04+i*.008;
    const u=Math.cos(a)*r,v=Math.sin(a)*r;
    const h=world.sampleHeight(x+u,z+v)-y;
    if(fruit&&i%5===0){
      m.oval(u,h+.025,v,.035,.029,.031,i%2?0xa34329:0xcc7626,a,7,4);
      m.rod([u,h+.049,v],[u+.01,h+.067,v],.003,.002,0x523329,4);
    }
    const start=[u,h-.006,v],end=[u+.1*Math.cos(a+.4),h+.018,v+.11*Math.sin(a+.4)];
    const mid=[(u+end[0])*.5,h+.018,(v+end[2])*.5];
    for(const s of sides)m.triangle(start,end,[mid[0]+s*.028*Math.sin(a),mid[1],mid[2]-s*.028*Math.cos(a)],s>0?0x77522f:0xa1713c);
    if(fruit&&i>=18&&i%3===0){
      const top=[u,h+.15,v];
      m.rod(start,top,.004,.002,0x6d7c41,4);
      for(let j=0;j<6;j++){
        const b=j*2.4;
        m.triangle([u,top[1]-.02*j,v],[u+.08*Math.cos(b),top[1]-.018*j+.04,v+.08*Math.sin(b)],
          [u+.04*Math.cos(b+.65),top[1]-.02*j+.04,v+.04*Math.sin(b+.65)],j%2?0x7b954e:0x96aa53);
      }
    }
  }
  const patch=finish();
  patch.group.position.set(x,y,z);
  return patch;
}

function actor(species){
  const model=makeValleyAnimal(species.id);
  const [height,radius,stride,alert]=shape[species.id];
  // Keep the thin appendages legible in the reduced-resolution renderer.
  if(species.id==='priscula')model.group.scale.multiplyScalar(1.64);
  if(species.id==='red-bumblebee')model.group.scale.multiplyScalar(1.18);
  return {species,id:species.id,model,objects:[model.group],height,radius,stride,alert,
    center:new Vector3(),effort:0,activity:'',time:0,withdrawal:0,route:null,phase:0};
}

// Prefer real cover on the side away from the observer. Check likely
// routes once, on alarm, so a startled animal never flees across a pool.
function escapeRoute(world,focus,plants,fromX,fromZ,yaw){
  let best,score=-Infinity;
  for(const p of plants){
    if(p.id==='fallen-log')continue;
    const dx=p.x-fromX,dz=p.z-fromZ,len=Math.hypot(dx,dz);
    if(len<1||len>6)continue;
    const shelter=Math.min(1,p.form?.height??0);
    const value=Math.hypot(p.x-focus.x,p.z-focus.z)+shelter;
    if(value<score)continue;
    let dry=true,h=world.sampleHeight(fromX,fromZ);
    const steps=Math.ceil(len/.25);
    for(let j=1;j<=steps;j++){
      const x=fromX+dx*j/steps,z=fromZ+dz*j/steps;
      const next=world.sampleHeight(x,z);
      if(world.sampleWater?.(x,z)||world.streams?.contains(x,z)||Math.abs(next-h)>.24){
        dry=false;break;
      }
      h=next;
    }
    if(dry){
      best={fromX,fromZ,dx,dz,yaw};score=value;
    }
  }
  return best;
}

function terrestrial(a,world,focus,dt,station,forest,key){
  const {look:[x,z]}=station;
  const mesh=a.model.group;
  const dx=x-station.x,dz=z-station.z,d=Math.hypot(dx,dz);
  const distance=Math.hypot(focus.x-x,focus.z-z);
  const pendulum=(a.time%24)/12;
  const leg=Math.floor(pendulum),u=pendulum-leg;
  const turn=smooth(Math.min(1,Math.max(0,(u-.81)/.16)));
  const dir=leg===0?1:-1;
  const shift=smooth(Math.min(1,Math.max(0,(u-.47)/.25)));
  const span=a.stride*.89;
  const side=dir*(shift-.5)*span;
  // Start offset is a fraction of a body length so the animal remains
  // in the frame at a moderate zoom. Turning always faces the observer.
  let yaw=Math.atan2(-dx,-dz)-.24-(Math.PI-.48)*(leg+dir*turn);
  let activity=u<.32?0:u>.47&&u<.72||u>.81&&u<.97?2:1;
  let px=x-dz*side/d,pz=z+dx*side/d;
  // A startled animal runs to cover. Keep the route until the observer
  // backs off, then walk it back to the same feeding patch.
  if(!a.route&&distance<a.alert){
    if(a.time>=a.nextAlarm){
      a.route=escapeRoute(world,focus,forest?.prepare()[key]??[],px,pz,yaw);
      a.nextAlarm=a.time+1;
    }
    if(!a.route)activity=1;
  }
  if(a.route){
    const p=a.route;
    if(distance>a.alert+1.7)a.recovery+=dt;
    else a.recovery=0;
    const returning=a.recovery>3.5;
    a.withdrawal=Math.max(0,Math.min(1,a.withdrawal+(returning?-.43:.76)*dt));
    if(a.withdrawal===0){
      a.route=null;a.recovery=0;a.nextAlarm=0;
    }else{
      const f=smooth(a.withdrawal);
      px=p.fromX+p.dx*f;
      pz=p.fromZ+p.dz*f;
      const away=Math.atan2(-p.dz,p.dx)+(returning?Math.PI:0);
      yaw=p.yaw+Math.atan2(Math.sin(away-p.yaw),Math.cos(away-p.yaw))*Math.min(1,a.withdrawal*5);
      activity=returning?2:3;
      a.time-=dt;
      if(f===1){mesh.visible=false;return;}
    }
  }
  if(world.sampleWater?.(px,pz)){mesh.visible=false;return;}
  const py=world.sampleHeight(px,pz);
  const speed=(!a.placed?0:Math.hypot(px-mesh.position.x,pz-mesh.position.z))/Math.max(dt,.001);
  a.phase+=dt*tau*Math.min(3.4,speed/a.stride);
  a.placed=true;
  const run=a.stride*.21;
  const rx=run*Math.cos(yaw),rz=-run*Math.sin(yaw);
  const front=world.sampleHeight(px+rx,pz+rz),back=world.sampleHeight(px-rx,pz-rz);
  const slope=Math.atan2(front-back,run*2);
  mesh.position.set(px,py,pz);
  mesh.rotation.set(0,yaw,slope,'YXZ');
  a.activity=a.species.behaviors[activity];
}

function blossom(a,flowers){
  const {group}=a.model,t=a.time;
  // A Baccharis head carries a tight spray of florets. Brief searching
  // arcs remain inside that spray even under the 12× lens.
  const loop=t%9,u=tau*Math.max(0,(loop-6)/3);
  const lift=.5-.5*Math.cos(u),flight=lift>.03;
  group.position.copy(flowers[0]);
  group.position.x+=.031*Math.sin(u);
  group.position.y+=.022+.034*lift+.001*Math.sin(12*t);
  group.position.z+=.004+.016*lift;
  group.rotation.y=-.28+.19*Math.sin(3*t)+u;
  group.rotation.z=-.23+.12*lift;
  a.activity=a.species.behaviors[flight?1:0];
}

function nectarBat(a,station,world){
  const [x,z]=station.look;
  const t=a.time,loop=Math.max(0,(t%13-9.5)/3.5),u=tau*loop;
  const lift=.5-.5*Math.cos(u);
  const y=world.sampleHeight(x,z)+station.height;
  const mesh=a.model.group;
  const hover=1-lift;
  mesh.position.set(x+1.51*Math.sin(u)*lift+.057*Math.sin(t*3.1)*hover,
    y+.65*lift+.027*Math.sin(t*5.1),z-2*lift-.044*Math.sin(t*4)*hover);
  mesh.rotation.set(.38*Math.sin(u),-.24+u,.14*Math.cos(t*2.3)-.53*(1-lift),'YXZ');
  a.activity=a.species.behaviors[lift>.07?1:0];
}

function onLeaf(a,p){
  const mesh=a.model.group,t=a.time;
  mesh.position.copy(p);
  mesh.position.y+=.007;
  mesh.rotation.y=-.67+.09*Math.sin(t*1.65);
  a.activity=a.species.behaviors[t%6<4?0:1];
}

function onSilk(a,p){
  const mesh=a.model.group,t=a.time;
  mesh.position.copy(p);
  mesh.position.y+=.00045*Math.sin(t*6);
  mesh.rotation.set(Math.PI-.27,.36,.21);
  a.activity=a.species.behaviors[t%5<3.2?0:1];
}

export function createValleyFauna(world,{stops=visits,forest=world.valleyForest}={}){
  const group=new Group(),cache=new Map();
  group.name='Llaviucu · Mammals and small visitors';group.visible=false;
  let shelter;
  const patches=new Map();
  const web=stops.web??visits.web;
  const webPoint=new Vector3();
  const sites=valleyAnimals.map(species=>{
    const station=visits[species.llaviucu];
    const key=station.base??species.llaviucu;
    return {species,station:stops[species.llaviucu]??station,key};
  });
  function update(focus,dt,hour,enabled=true){
    group.visible=false;
    if(shelter)shelter.group.visible=false;
    for(const patch of patches.values())patch.group.visible=false;
    for(const a of cache.values())a.model.group.visible=false;
    if(!enabled)return;
    for(const {species,station,key} of sites){
      const [x,z]=station.look;
      const r=reach[key];
      const close=(focus.x-x)**2+(focus.z-z)**2<=r*r;
      let a=cache.get(species.id);
      if(!close || !activeAt(species,hour) || Math.abs(focus.y-world.sampleHeight(x,z))>r){
        if(a)a.present=false;
        continue;
      }
      if(!a){
        a=actor(species);
        group.add(a.model.group);cache.set(species.id,a);
      }
      if(!a.present){
        a.time=0;a.phase=0;a.withdrawal=0;a.placed=false;a.effort=0;a.route=null;a.recovery=0;a.nextAlarm=0;
        a.present=true;
      }
      a.time+=dt;
      const mesh=a.model.group;
      mesh.visible=true;
      if(key==='stream' && world.vegetationEnabled!==false){
        if(!shelter){
          shelter=hollow();
          group.add(shelter.group);
          const [wx,wz]=web.look;
          webPoint.set(wx,world.sampleHeight(wx,wz)+web.height,wz);
          shelter.group.position.copy(webPoint);
          shelter.group.position.y-=.137;
          shelter.group.position.z-=.1;
        }
        shelter.group.visible=true;
        group.visible=true;
      }
      if(a.stride){
        if(world.vegetationEnabled!==false){
          let patch=patches.get(key);
          if(!patch){
            patch=feedingPatch(world,station,key==='log');
            group.add(patch.group);patches.set(key,patch);
          }
          patch.group.visible=true;group.visible=true;
        }
        terrestrial(a,world,focus,dt,station,forest,key);
      }
      else if(a.id==='tailless-bat')nectarBat(a,station,world);
      else if(a.id==='priscula'&&shelter?.group.visible)onSilk(a,webPoint);
      else {
        const plant=world.vegetationEnabled!==false&&forest?.prepare()[key]?.[0];
        if(!plant || world.vegetation?.current?.share?.[plant.layer]===0)mesh.visible=false;
        else if(a.id==='red-bumblebee' && plant.flowers?.length)blossom(a,plant.flowers);
        else if(a.id==='zurucucho-frog' && plant.perches?.length)onLeaf(a,plant.perches[0]);
        else mesh.visible=false;
      }
      if(!mesh.visible)continue;
      const want=a.activity===a.species.behaviors[0]?1:0;
      a.effort+=(want-a.effort)*(1-Math.exp(-dt*5));
      a.model.animate(a.time,a.activity,a.phase,a.effort);
      a.center.copy(mesh.position);
      a.center.y+=a.height;
      group.visible=true;
    }
  }
  function* photoTargets(){
    if(!group.visible)return;
    for(const a of cache.values()){
      if(!a.model.group.visible)continue;
      yield {animal:a,species:a.species,objects:a.objects,center:a.center.clone(),radius:a.radius,
        activity:a.activity,behaviors:[a.activity],origin:'Field'};
    }
  }
  function diagnostics(){
    return Array.from(photoTargets(),({species,activity,center:{x,y,z}})=>({id:species.id,activity,x,y,z}));
  }
  function dispose(){
    for(const a of cache.values())a.model.dispose();
    for(const p of patches.values())p.dispose();
    patches.clear();cache.clear();
    shelter?.dispose();shelter=undefined;
    group.removeFromParent();group.visible=false;
  }
  return {group,update,photoTargets,diagnostics,dispose,
    get fox(){
      const a=cache.get('culpeo');
      return group.visible && a?.model.group.visible && a.activity!=='Retreating' ? a.center : null;
    }};
}
