// Pairs share a clearing or a plant. A change of light changes the visitor.
// No sown terrain cells, scene reloads or new notebook save keys are needed.
import {Group,Vector3} from '../../vendor/three.module.js';
import {valleyAnimals} from './fauna-list.js';
import {makeValleyAnimal} from './fauna-models.js';
import {rig,sides} from './fauna-shapes.js';
import {hanging,tangle} from './micro-spider.js';
import {visits} from './site.js';
import {feedingPatch} from './mammal-forage.js';
import {windAt} from '../landscape-weather.js';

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
  // Splits follow the grain down the recess behind the tangle. Keep
  // the darkest cuts broad enough to survive the high-contrast bank.
  wood.sheet(12,24,(u,v,i,j)=>{
    const x=(v-.5)*.206+.005*Math.sin(u*9+v*5);
    const y=-.079+.203*u+.004*Math.cos(30*v);
    const cut=.88*Math.sin(j*2.56+.23*i)+.38*Math.sin(j*1.2-.12*i);
    const z=.059-.033*(1-u)**2-.016*u**6+.2*Math.abs(x)+.005*cut;
    const color=cut<-.76?0x1a1313:cut<.14?0x30211b:cut<.72?0x412e24:0x50382d;
    return [x,y,z,color];
  });
  for(const s of sides){
    for(let i=0;i<5;i++){
      const a=-.27+.13*i;
      wood.oval(s*(.078+i*.024),-.073,.085-i*.018,.055,.215-i*.016,.046,
        [0x56351e,0x856149,0x3f2515,0x62381b,0x40291c][i],a*s,8,6);
    }
    // Short mats follow the wood grain. Break the near margins into
    // small overlapping sprays, each with leaves along a shared axis.
    for(let i=0;i<7;i++){
      const seed=i*8.61+s*1.17;
      const x=s*(.08+.027*Math.sin(seed));
      const y=-.092+i*.026;
      const z=.114+.012*Math.cos(seed*.9);
      wood.oval(x,y,z,.019,.008,.014,i%2?0x36452a:0x485534,seed,6,4);
      const shoots=2;
      for(let j=0;j<shoots;j++){
        const a=seed+j*2.4,dx=Math.cos(a),dz=Math.sin(a);
        const u=x+dx*.014*Math.sqrt(j/shoots),v=z+dz*.01*Math.sqrt(j/shoots);
        const h=.011+.003*Math.cos(a*4.3);
        wood.rod([u,y,v],[u+.005*dx,y+h,v+.005*dz],.00051,.00028,0x6b7142,3);
        for(let k=0;k<6;k++){
          const t=.33+.119*k,p=u+.005*dx*t,q=y+h*t,r=v+.005*dz*t;
          const b=a+k*2.37,l=.0067-.0022*t;
          const left=[p-.0012*Math.sin(b),q+.002,r+.0012*Math.cos(b)];
          const right=[p+.0012*Math.sin(b),q+.002,r-.0012*Math.cos(b)];
          const tip=[p+l*Math.cos(b),q+.004+.0014*Math.sin(a),r+l*Math.sin(b)];
          const tone=[0x6b7743,0x707d4c,0x586332,0x7d844a][(i+j+k)%4];
          wood.triangle([p,q,r],left,right,0x45522a);
          wood.triangle(left,right,tip,tone);
        }
      }
    }
    // The two sprays nearest the high-power lens extend from the bank
    // edge. Curved pointed leaves unfurl in alternating pairs.
    for(let j=0;j<2;j++){
      const a=2.61*j+1.3*s;
      const axis=t=>[
        s*(.069-(.035+.007*Math.sin(a))*t),
        .061+.015*j+.034*t+.004*Math.sin(2.42*t+a),
        .103+.007*s+.007*Math.cos(a+t*2.1)+.009*j
      ];
      wood.sweep(Array.from({length:6},(_,i)=>[...axis(i*.2),
        .00057-i*.000084,.00066-i*.0001,0x595631]),4);
      for(let i=0;i<11;i++){
        const t=.34+.063*i,side=i%2?1:-1;
        const [x,y,z]=axis(t),length=.0078-.0037*t+.0017*Math.cos(i*2.41+a);
        wood.sheet(5,2,(u,v)=>{
          const span=(v-.5)*.0028*Math.sin(u*Math.PI)**.86*(1.27-.74*u);
          const curl=length*u*(1.31-.46*u);
          const p=x-s*(u*length*.72+span*side);
          const q=y+u*length+span-side*.00071*u;
          const r=z+side*curl-span+Math.abs(span)*.52;
          return [p,q,r,u<.1?0x273523:u>.92?0x8e9454:
            v===.5?(u>.4?0x738144:0x616f38):i%2?0x485630:0x334224];
        });
      }
    }
  }
  tangle(wood);
  return finish();
}

function actor(species){
  // A stable individual at each clearing, independent of creation order.
  const [x,z]=visits[species.llaviucu].look;
  const seed=Math.imul(Math.round(100*x),0x9e3779b1)^Math.imul(Math.round(100*z),0x45d9f3b);
  const model=makeValleyAnimal(species.id,seed);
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

// A landing has a direction even if the sound channel is muted. Sample
// the real boot slots, skipping the hiker's permanent body impression.
// Positive yaw points towards local -Z in these forward-X animal rigs.
export function attend(a,world,x,y,z,yaw,dt,searching){
  const {drive}=a;
  if(!a.placed || a.route || !(world.windTime>0))drive.cue=null;
  if(a.route || !(world.windTime>0))return;
  const cue=drive.cue??={ear:0,bearing:0,heard:-2,air:0,across:0,lift:-10};
  const t=drive.time,c=Math.cos(yaw),s=Math.sin(yaw);
  const steps=world.brush?.uniform.value;
  const radius=a.alert*1.85+.9;
  let latest=0;
  for(let i=1;i<(steps?.length??0);i++){
    const p=steps[i];
    if(p.w<.98||p.w<=latest||Math.abs(p.y-y)>2.6)continue;
    const dx=p.x-x,dz=p.z-z,r2=dx*dx+dz*dz;
    if(r2>radius*radius)continue;
    latest=p.w;
    cue.heard=t;
    cue.bearing=Math.atan2(-s*dx-c*dz,c*dx-s*dz);
    cue.level=1-.42*r2/(radius*radius);
  }
  const orient=t-cue.heard<.52;
  cue.ear+=((orient?cue.level:0)-cue.ear)*(1-Math.exp(-dt*(orient?16:4)));
  if(a.id!=='culpeo')return;

  // A fresh sweep can reach the muzzle while the fox is following
  // the ground. Hold that bearing briefly instead of chasing flutter.
  if(searching && t-cue.lift>6 && cue.ear<.1 && a.time%12<3.03){
    const plants=world.vegetation;
    const w=windAt(x,z,world.windTime,world.livingSky?.wind?.gain??1,
      plants?.windCanopy?.(x,z)??0,plants?.windExposure?.(x,z)??1);
    const speed=Math.hypot(w.x,w.z);
    if(speed>.27 && (s*w.z-c*w.x)>-.44*speed){
      cue.lift=t;
      cue.across=(s*w.x+c*w.z)/speed;
      cue.strength=Math.min(1,.48+speed*.79);
    }
  }
  const up=t-cue.lift<.89 && searching && cue.ear<.18;
  cue.air+=((up?cue.strength:0)-cue.air)*(1-Math.exp(-dt*(up?6.4:4.6)));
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
  a.drive=a.model.advance(a,px,pz,yaw,dt,activity===3,focus);
  attend(a,world,px,py,pz,yaw,dt,activity===0);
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
  // arcs leave headroom for a full upstroke in the 24× finder.
  const loop=t%9,u=tau*smooth(Math.max(0,(loop-6)/3));
  const lift=.5-.5*Math.cos(u),flight=loop>5.86&&loop<8.87;
  // Lift the tarsi before travelling sideways. Close the wings only
  // after returning to the same set of florets. A quiet thorax lets
  // the head and tongue probe without sliding the feet across the head.
  const airborne=smooth(Math.min(1,Math.max(0,Math.min(loop-5.86,8.87-loop)*4.8)));
  group.position.copy(flowers[0]);
  // The 10 mm floret crown meets the pitched tarsi, with about 2 mm
  // of extra reach for the proboscis. The legs stay quiet while probing.
  group.position.x+=-.0013+.031*Math.sin(u)*Math.min(1,lift*4);
  group.position.y+=.0176+.0264*lift+.008*airborne;
  group.position.z+=.001+.019*lift;
  group.rotation.set(.24*lift*Math.sin(u-.53),-.28+.14*Math.sin(3*t)*lift+u,-.23+.21*lift,'YXZ');
  a.activity=a.species.behaviors[flight?1:0];
}

function nectarBat(a,station,world,plant,dt){
  const [x,z]=station.look;
  const t=a.time,loop=Math.max(0,(t%13-9.5)/3.5),u=tau*loop;
  const lift=.5-.5*Math.cos(u);
  const y=world.sampleHeight(x,z)+station.height;
  const mesh=a.model.group;
  const hover=1-lift;
  mesh.position.set(x+1.51*Math.sin(u)*lift+.025*Math.sin(t*3.1)*hover,
    y+.65*lift+(.006*Math.sin(t*5.1)-.009)*hover,z-2*lift-(.012*Math.sin(t*4)+.031)*hover);
  // Hover across the flower, opening the nearer wing away from the face.
  // On leaving, align the snout with the tangent of the excursion.
  const turn=smooth(Math.min(1,lift*5));
  const tangent=Math.atan2(Math.sin(u),.755*(Math.cos(u)-Math.cos(2*u)))+(u>Math.PI?tau:0);
  const bearing=-.86+.19*Math.sin(1.87*t)+(u>Math.PI?tau:0);
  const head=plant?.id==='baccharis'&&world.vegetation?.current?.share?.[plant.layer]!==0
    &&plant.flowers?.[5];
  // The sixth spray is raised behind the low central flower and has
  // room on either side for the hands. Brief inspection, no landing.
  const pulse=Math.max(0,1-Math.abs(t%13-3.14)/1.56);
  if(head)a.spray=head;
  const target=head?smooth(Math.min(1,pulse*1.23)):0;
  // Releasing or restoring the host mid-hover must not teleport the
  // visitor. The normal approach is slower than this recovery limit.
  const approach=a.phase+Math.max(-dt*1.3,Math.min(dt*1.3,target-a.phase));
  const yaw=bearing*(1-turn)+tangent*turn;
  mesh.rotation.set(.33*Math.sin(u),yaw+approach*(-.75+.13*Math.sin(3*t)-yaw),
    .10*Math.cos(t*2.3)-.32*hover-.24*approach,'YXZ');
  if(approach){
    const v=mesh.position;
    v.x+=approach*(a.spray.x-.048+.006*Math.sin(t*7)-v.x);
    v.y+=approach*(a.spray.y+.087+.004*Math.sin(t*5.1)-v.y);
    v.z+=approach*(a.spray.z-.042+.005*Math.cos(t*6)-v.z);
  }
  a.phase=approach;
  a.activity=a.species.behaviors[lift>.07?1:0];
}

// Ignore the continuously occupied hiker slot. A nearby landing gives
// the animal a moment of stillness, followed by a look towards the boot.
// A turn of the camera alone should never surprise it.
function onLeaf(a,plant,world,dt){
  const seat=plant.perches[0];
  a.model.onLeaf(seat,plant.turn??0);
  const pressure=world.brush?.uniform.value;
  const pose=a.drive??={until:-4,still:0,bearing:0,look:0};
  let closest=1.62**2;
  for(let i=1;i<(pressure?.length??0);i++){
    const p=pressure[i];
    if(p.w<.96 || Math.abs(p.y-seat.y)>1.65)continue;
    const dx=p.x-seat.x,dz=p.z-seat.z,d2=dx*dx+dz*dz;
    if(d2>closest)continue;
    closest=d2;
    pose.until=a.time+.62;
    const yaw=a.model.group.rotation.y;
    pose.bearing=-(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/Math.max(.1,Math.sqrt(d2));
  }
  const delay=a.time-pose.until;
  pose.still+=(Number(delay<0)-pose.still)*(1-Math.exp(-dt*(delay<0?16:5)));
  const orient=delay>0 && delay<1.77;
  pose.look+=(Number(orient)-pose.look)*(1-Math.exp(-dt*(orient?7:3)));
  const scan=Math.cos(.98*a.time+.81*Math.sin(.41*a.time))<-.47;
  a.activity=a.species.behaviors[(delay<1.98 || scan)?1:0];
}

function onSilk(a,p){
  const mesh=a.model.group,t=a.time;
  mesh.position.copy(p);
  mesh.rotation.copy(hanging);
  a.activity=a.species.behaviors[t%5<3.2?0:1];
}

export function createValleyFauna(world,{stops=visits,forest=world.valleyForest}={}){
  const group=new Group(),cache=new Map();
  group.name='Llaviucu · Mammals and small visitors';group.visible=false;
  let shelter;
  const patches=new Map(),contacts=[];
  // Only the four terrestrial visitors touch the grass. The bat, bee,
  // frog and spider each keep the contact on their own host instead.
  function brush(a,dt){
    const mesh=a.model.group,{x,y,z}=mesh.position;
    const body=a.contact??={profile:{body:1.64*a.radius,plan:'ground'}};
    const dx=x-body.x,dz=z-body.z;
    const travel=Math.hypot(dx,dz);
    body.speed=dt>0&&travel<1?travel/dt:0;
    body.heading=body.speed>.1?Math.atan2(dx,-dz):Math.PI/2-mesh.rotation.y;
    body.x=x;body.y=y;body.z=z;
    contacts.push(body);
  }
  const web=stops.web??visits.web;
  const webPoint=new Vector3();
  const sites=valleyAnimals.map(species=>{
    const station=visits[species.llaviucu];
    const key=station.base??species.llaviucu;
    return {species,station:stops[species.llaviucu]??station,key};
  });
  function update(focus,dt,hour,enabled=true){
    contacts.length=0;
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
        if(a){a.present=false;a.contact=null;}
        continue;
      }
      if(!a){
        a=actor(species);
        group.add(a.model.group);cache.set(species.id,a);
      }
      if(!a.present){
        a.time=0;a.phase=0;a.withdrawal=0;a.placed=false;a.effort=0;a.route=null;a.recovery=0;a.nextAlarm=0;
        a.present=true;
        if(a.id==='zurucucho-frog')a.drive=null;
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
      else if(a.id==='tailless-bat')nectarBat(a,station,world,
        world.vegetationEnabled!==false&&forest?.prepare()[key]?.[0],dt);
      else if(a.id==='priscula'&&shelter?.group.visible)onSilk(a,webPoint);
      else {
        const plant=world.vegetationEnabled!==false&&forest?.prepare()[key]?.[0];
        if(!plant || world.vegetation?.current?.share?.[plant.layer]===0)mesh.visible=false;
        else if(a.id==='red-bumblebee' && plant.flowers?.length){
          blossom(a,plant.flowers);
          // Vegetation can be re-enabled during a flight. Fit the legs
          // only when the body is in its registered landing pose.
          if(a.time%9<5.86)a.model.onFlower(plant);
        }
        else if(a.id==='zurucucho-frog' && plant.perches?.length)onLeaf(a,plant,world,dt);
        else mesh.visible=false;
      }
      if(!mesh.visible)continue;
      const want=a.activity===a.species.behaviors[0]?1:0;
      a.effort+=(want-a.effort)*(1-Math.exp(-dt*5));
      a.model.animate(a.drive?.time??a.time,a.activity,a.phase,a.effort,world,a.drive);
      if(a.stride&&world.vegetationEnabled!==false){
        patches.get(key)?.brush(a.model);
        brush(a,dt);
      }
      a.center.copy(mesh.position);
      a.center.y+=a.height;
      group.visible=true;
    }
  }
  function* photoTargets(camera){
    if(!group.visible)return;
    for(const a of cache.values()){
      if(!a.model.group.visible)continue;
      const center=a.center.clone();
      let head;
      if(camera?.isPerspectiveCamera&&a.model.portrait){
        // At 24× the face can fill the photograph while the centre of
        // the rib cage is off-screen. Use the actual posed eye midpoint
        // as the alternate anchor. The shutter still tests exposed pixels.
        head=a.model.portrait(new Vector3());
        const torso=center.clone().project(camera);
        if(Math.max(Math.abs(torso.x),Math.abs(torso.y))>.65){
          const face=head.clone().project(camera);
          if(face.z>=-1&&face.z<=1&&
             Math.max(Math.abs(face.x),Math.abs(face.y))<Math.max(Math.abs(torso.x),Math.abs(torso.y))){
            center.copy(head);
          }
        }
      }
      yield {animal:a,species:a.species,objects:a.objects,center,head,radius:a.radius,
        activity:a.activity,behaviors:[a.activity],origin:'Field'};
    }
  }
  function diagnostics(){
    return Array.from(photoTargets(),({species,activity,center:{x,y,z}})=>({id:species.id,activity,x,y,z}));
  }
  function dispose(){
    for(const a of cache.values())a.model.dispose();
    for(const p of patches.values())p.dispose();
    patches.clear();cache.clear();contacts.length=0;
    shelter?.dispose();shelter=undefined;
    group.removeFromParent();group.visible=false;
  }
  return {group,update,photoTargets,diagnostics,dispose,contacts,
    get fox(){
      const a=cache.get('culpeo');
      return group.visible && a?.model.group.visible && a.activity!=='Retreating' ? a.center : null;
    }};
}
