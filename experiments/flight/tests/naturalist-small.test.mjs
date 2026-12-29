import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Box3} from '../vendor/three.module.js';
import {makeValleyAnimal} from '../js/llaviucu/fauna-models.js';

function meshes(model){
  const parts=[];
  model.group.traverse(o=>{if(o.isMesh)parts.push(o);});
  return parts;
}

test('the frog pulse and head turn deform one continuous skin while the feet stay planted',()=>{
  const frog=makeValleyAnimal('zurucucho-frog',1);
  const [legs,skin]=meshes(frog);
  const grip=new Vector3(10624,159,4800);
  frog.onLeaf(grip,-.496);
  assert.ok(frog.group.position.distanceTo(grip)<.012);
  assert.equal(meshes(frog).length,3);
  const box=new Box3().setFromObject(legs,true);
  for(const [t,state,rest] of [[.2,'Resting',1],[4.42,'Watching',0]]){
    frog.animate(t,state,0,rest);
    assert.ok(new Box3().setFromObject(legs,true).equals(box));
    assert.ok(skin.morphTargetInfluences.every(Number.isFinite));
    assert.ok(skin.morphTargetInfluences[0]>=0);
    assert.ok(rest?skin.morphTargetInfluences[1]<.1:skin.morphTargetInfluences[1]>.7);
    frog.onLeaf(grip,-.496);
    assert.equal(meshes(frog).length,3,'one shade per leaf visitor');
  }
  assert.ok(meshes(frog).reduce((n,m)=>n+m.geometry.index.count/3,0)<7000);
  const same=makeValleyAnimal('zurucucho-frog',1),other=makeValleyAnimal('zurucucho-frog',607);
  const texture=skin.material.map;
  assert.deepEqual(texture.image.data,meshes(same)[1].material.map.image.data);
  assert.notDeepEqual(texture.image.data,meshes(other)[1].material.map.image.data);
  for(const mesh of [legs,skin]){
    const {position,uv}=mesh.geometry.attributes;
    assert.equal(uv.count,position.count);
    assert.ok(uv.array.every(Number.isFinite));
  }
  let disposed=0;
  texture.addEventListener('dispose',()=>disposed++);
  for(const m of [frog,same,other])m.dispose();
  assert.equal(disposed,1);
});

test('smoky bee wings couple the clear film to real veins and release one shared material',()=>{
  const bee=makeValleyAnimal('red-bumblebee',18),parts=meshes(bee);
  const films=parts.filter(o=>o.material.transparent);
  assert.equal(films.length,2);
  assert.equal(films[0].material,films[1].material);
  let released=0;
  films[0].material.addEventListener('dispose',()=>released++);
  bee.animate(.18,'Visiting flowers');
  const parked=films.map(wing=>wing.parent.rotation.y);
  bee.animate(.56,'In flight');
  assert.ok(films.every((wing,i)=>Math.abs(wing.parent.rotation.y-parked[i])>.5));
  assert.equal(films[0].parent.rotation.y,-films[1].parent.rotation.y);
  bee.dispose();
  assert.equal(released,1);
});

test('silk testing flexes eight legs toward fixed tarsal ends',()=>{
  const spider=makeValleyAnimal('priscula');
  const legs=meshes(spider).filter(o=>o.morphTargetInfluences?.length===1);
  assert.equal(legs.length,8);
  spider.animate(1.17,'Testing silk');
  for(const leg of legs){
    const g=leg.geometry,morph=g.morphAttributes.position[0];
    const p=g.attributes.position;
    let far=0,tip=-1;
    for(let i=0;i<p.count;i++){
      const radius=Math.hypot(p.getX(i),p.getY(i),p.getZ(i));
      if(radius>far){far=radius;tip=i;}
    }
    assert.ok(far>10);
    assert.ok(new Vector3().fromBufferAttribute(morph,tip).length()<.001);
    assert.ok(morph.array.some(v=>Math.abs(v)>.6));
    assert.ok(Number.isFinite(leg.morphTargetInfluences[0]));
  }
  spider.dispose();
});

test('the bat hand lags the wrist and narrows while both shoulder hinges stay planted',()=>{
  const bat=makeValleyAnimal('tailless-bat',87);
  const wings=meshes(bat).filter(o=>o.morphTargetInfluences?.length===3);
  assert.equal(wings.length,2);
  let rise=-Infinity,dip=Infinity;
  const v=new Vector3();
  for(let i=0;i<16;i++){
    bat.animate(i/74,'Hovering');
    assert.deepEqual(wings[0].morphTargetInfluences,wings[1].morphTargetInfluences);
    for(const mesh of wings){
      const p=mesh.geometry.attributes.position;
      for(let j=0;j<p.count;j++){
        mesh.getVertexPosition(j,v);
        if(Math.abs(p.getZ(j))<10)assert.ok(v.distanceTo(new Vector3().fromBufferAttribute(p,j))<.0001);
        if(Math.abs(p.getZ(j))>145){rise=Math.max(rise,v.y);dip=Math.min(dip,v.y);}
      }
    }
  }
  assert.ok(rise>65&&dip<-65);
  bat.dispose();
});

test('the skimmer’s four netted films move in mirrored, phase-offset pairs',async()=>{
  const {makeSkimmer}=await import('../js/close-up/field.js');
  const {perch}=await import('../js/close-up/flight.mjs');
  const dragon=makeSkimmer();
  dragon.setSite({x:2,y:1.26,z:3,base:0,turn:.21});
  const films=meshes(dragon).filter(m=>m.material.transparent);
  assert.equal(films.length,4);
  for(const film of films){
    const p=film.geometry.attributes.position;
    assert.ok(p.array.every(Number.isFinite));
    assert.ok(p.count>110);
    assert.ok(film.parent.children.some(c=>c.isLineSegments));
  }
  // At one quarter span the hindwing opens into the broad anal field.
  const wings=films.slice(0,2).map(({geometry})=>{
    const p=geometry.attributes.position;
    const span=new Box3().setFromBufferAttribute(p).max.y;
    const section=Array.from({length:p.count},(_,i)=>i)
      .filter(i=>Math.abs(p.getY(i)-span/4)<1e-6).map(i=>p.getX(i));
    assert.ok(section.length>1);
    return {span,width:Math.max(...section)-Math.min(...section)};
  });
  assert.ok(wings[0].span>wings[1].span);
  assert.ok(wings[1].width>wings[0].width*1.6);
  const pitch=.27;
  for(const t of [0,.084,.22,.48]){
    dragon.pose({dragon:{...perch,pitch,flying:1,facing:1},t,elapsed:t,conceal:0},{midges:0},null);
    assert.ok(films[0].parent.rotation.x!==films[1].parent.rotation.x);
    assert.equal(films[0].parent.rotation.x,-films[2].parent.rotation.x);
  }
});

test('the triangle-only renderer retains four open vein fans and the same wing reach',async()=>{
  const {makeSkimmer}=await import('../js/close-up/field.js');
  const spread=software=>meshes(makeSkimmer(software))
    .filter(m=>m.material.isMeshBasicMaterial)
    .map(({geometry:g})=>{
      const p=g.attributes.position;
      assert.ok(p.array.every(Number.isFinite));
      const reach=new Box3().setFromBufferAttribute(p).max.y;
      const a=new Vector3(),b=new Vector3(),c=new Vector3();
      let area=0;
      for(let i=0;i<g.index.count;i+=3){
        a.fromBufferAttribute(p,g.index.getX(i));
        b.fromBufferAttribute(p,g.index.getX(i+1)).sub(a);
        c.fromBufferAttribute(p,g.index.getX(i+2)).sub(a);
        area+=b.cross(c).length()/2;
      }
      return {area,reach};
    });
  const web=spread(false),open=spread(true);
  assert.equal(web.length,4);assert.equal(open.length,4);
  open.forEach(({area,reach},i)=>{
    assert.ok(Math.abs(reach-web[i].reach)<.00025);
    assert.ok(area>web[i].area*.04&&area<web[i].area*.58);
  });
});

test('skimmer feet close around the actual reed, unfold and leave a cut stem',async()=>{
  const {makeSkimmer}=await import('../js/close-up/field.js');
  const {courses,hunter}=await import('../js/close-up/flight.mjs');
  const model=makeSkimmer();
  model.setSite({x:2,y:1.26,z:3,base:0,turn:.21});
  const legs=meshes(model).find(m=>m.morphTargetInfluences?.length===1);
  const pose=(t,cut,dt=0)=>model.pose({
    t,elapsed:t,conceal:0,midgeVisible:false,dragon:hunter(t,courses[0]),
  },{midges:0},cut,dt);
  pose(0,null);
  model.root.updateMatrixWorld(true);
  const v=new Vector3(),sectors=new Set();
  const p=legs.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    legs.getVertexPosition(i,v);
    model.root.worldToLocal(legs.localToWorld(v));
    if(v.y<0&&Math.abs(Math.hypot(v.x,v.z)-.00256)<.0003)
      sectors.add((v.z>0?10:-10)+Math.round(v.x/.0022));
  }
  assert.equal(sectors.size,6);
  assert.equal(legs.morphTargetInfluences[0],0);
  pose(.55,null);
  assert.equal(legs.morphTargetInfluences[0],1);
  pose(0,null);
  assert.equal(legs.morphTargetInfluences[0],0);
  pose(0,{scale:.21},1);
  const stem=model.root.getObjectByName('Reed perch');
  assert.ok(Math.abs(stem.position.y+stem.scale.y/2+1.26*.79)<.000001);
  assert.equal(model.group.visible,false);
});

test('a close butterfly unrolls its tongue only in the feeding pose',async()=>{
  const {makeButterflies,patterns}=await import('../js/butterflies.js');
  const [butterfly]=makeButterflies(1);
  const tip=new Vector3();
  for(let i=0;i<patterns.length;i++){
    butterfly.fold(.42,i,true);
    const parts=meshes(butterfly);
    assert.equal(parts.length,4);
    const probe=parts.find(o=>o.morphTargetInfluences?.length===1);
    const id=probe.geometry.attributes.position.count-1;
    const rest=probe.getVertexPosition(id,tip).clone();
    butterfly.fold(.42,i,true,1);
    assert.ok(probe.getVertexPosition(id,tip).distanceTo(rest)>8);
    const wings=parts.filter(p=>p.geometry.attributes.uv);
    assert.equal(wings.length,2);
    assert.equal(wings[0].geometry,wings[1].geometry);
    butterfly.fold(.46,i,false);
    assert.ok(!probe.parent.parent.visible);
    assert.equal(probe.morphTargetInfluences[0],0);
  }
});

test('an amphipod turn preserves one opaque articulated body throughout the yaw arc',async()=>{
  const {drawAmphipod}=await import('../js/illincocha/amphipod.js');
  const check=(...values)=>{
    for(const x of values)if(typeof x==='number')assert.ok(Number.isFinite(x));
  };
  for(const turn of [-1,-.85,-.74,-.5,-.01,0,.01,.48,.75,1]){
    let depth=0;
    const c=new Proxy({
      save(){depth++;},restore(){depth--;assert.ok(depth>=0);},
      createLinearGradient(...args){check(...args);return {addColorStop:check};},
      set globalAlpha(value){assert.equal(value,1);},
      get globalAlpha(){return 1;},
    },{get:(o,k)=>k in o?o[k]:check});
    drawAmphipod(c,1.18,.002,false,turn);
    assert.equal(depth,0);
  }
});

test('the bee lifts its tongue between florets without shifting its rear feet',async()=>{
  const {createValleyFauna}=await import('../js/llaviucu/fauna.js');
  const {visits}=await import('../js/llaviucu/site.js');
  const {x,z,look,hour}=visits.meadow;
  const eye=new Vector3(x,1.7,z),bloom=new Vector3(look[0],1,look[1]);
  const patch={meadow:[{flowers:[bloom]}]};
  const fauna=createValleyFauna({sampleHeight:()=>0,valleyForest:{prepare:()=>patch}});
  function station(m,offset){
    const p=m.geometry.attributes.position,v=new Vector3(),sum=new Vector3();
    for(let i=offset;i<offset+6;i++)sum.add(m.localToWorld(v.fromBufferAttribute(p,i)));
    return sum.multiplyScalar(1/6).sub(bloom).multiplyScalar(1000);
  }
  let low=Infinity,high=-Infinity,departed=false,returned=false;
  for(let i=0;i<246;i++){
    fauna.update(eye,1/24,hour);
    const [{animal,activity}]=fauna.photoTargets();
    const body=animal.model.group.children[0];
    const tip=station(body.children[0].children[0],18);
    if(activity==='In flight')departed=true;
    else if(departed&&i>238)returned=true;
    if((i>=32&&i<=135)||returned){
      low=Math.min(low,tip.y);high=Math.max(high,tip.y);
      assert.ok(Math.hypot(tip.x,tip.z)<11);
      const feet=body.children.filter(o=>o.position.y< -1);
      assert.equal(feet.length,2);
      for(const foot of feet)assert.ok(Math.abs(station(foot,42).y-10)<.12);
    }
  }
  assert.ok(returned&&low>8&&low<9&&high>10&&high<12.5);
  fauna.dispose();
});

test('the butterfly probe follows actual bell and tube apertures through pollen transfer',async()=>{
  const {Group}=await import('../vendor/three.module.js');
  const {flowerVisitor}=await import('../js/flower-visitors.js');
  const {montaneNectar}=await import('../js/montane/plants.js');
  for(const id of ['vallea','salvia'])for(const variant of [0,1]){
    const site={form:{id,variant},x:12,y:8,z:6,scale:.87,turn:1.17};
    const scene=new Group(),up=new Vector3(0,1,0),eye=new Vector3(12,9,9);
    const access=montaneNectar(id,variant).slice(0,3).map(({mouth})=>
      mouth.multiplyScalar(site.scale).applyAxisAngle(up,site.turn).add(site));
    const memory={nectar:[1,1,1],pollen:[0,0,0],visits:0,transfers:0};
    const world={
      plantCuts:{cutAt:()=>false},habitats:{site:()=>memory},
      nearbyBoulders:()=>[],sampleWater:()=>false,sampleBase:()=>0,baseElevation:3200,
      wildFlora:{flowers:()=>access.map(p=>p.clone().addScaledVector(up,.004)),flowerNear:()=>site},
    };
    const visit=flowerVisitor(scene,world),reduced=variant===1;
    let last;
    for(let i=0;i<(reduced?263:169);i++){
      visit.frame(eye,.05,{enabled:true,reduced});
      const model=scene.children[0].children[0];
      const probe=meshes({group:model}).find(m=>m.morphTargetInfluences?.length===1);
      const p=new Vector3(),mean=new Vector3();
      if(visit.action==='sip'&&probe.morphTargetInfluences[0]>.99999){
        for(let j=0;j<5;j++){
          const tip=probe.getVertexPosition(probe.geometry.attributes.position.count-1-j,p);
          mean.add(probe.localToWorld(tip));
        }
        const delta=mean.multiplyScalar(.2).sub(access[visit.target]);
        if(id==='vallea'){
          // Nominal opening on arrival and withdrawal. A fully braced
          // hanging visitor can also probe deeper inside the open bell.
          assert.ok(delta.y>=-.000002&&delta.y<=.0022*site.scale);
          assert.ok(Math.hypot(delta.x,delta.z)<.000043);
        }else assert.ok(delta.length()<.000002);
      }
      if(last)assert.ok(last.distanceTo(visit.position)<.037);
      last=visit.position.clone();
    }
    assert.equal(memory.visits,2);
    assert.equal(memory.transfers,1);
  }
});

test('a bat turns toward its departure path without a jump at the hover transition',async()=>{
  const {createValleyFauna}=await import('../js/llaviucu/fauna.js');
  const {visits}=await import('../js/llaviucu/site.js');
  const {x,z,hour}=visits.bat;
  const eye=new Vector3(x,1.7,z),actor=createValleyFauna({sampleHeight:()=>0,vegetationEnabled:true});
  let last,orientation,checked=0;
  for(let i=0;i<830;i++){
    actor.update(eye,1/60,hour);
    const [{center,activity,animal}]=actor.photoTargets();
    const q=animal.model.group.quaternion;
    if(last){
      const travel=center.clone().sub(last);
      assert.ok(travel.length()<.05&&q.angleTo(orientation)<.145);
      if(activity==='In flight'&&travel.length()>.023){
        const ahead=new Vector3(1,0,0).applyQuaternion(q).setY(0).normalize();
        assert.ok(ahead.dot(travel.setY(0).normalize())>.76);
        checked++;
      }
    }
    last=center;orientation=q.clone();
  }
  assert.ok(checked>60);
  actor.dispose();
});

test('the amphipod leaves five alternating footholds planted through a pivot',async()=>{
  const {drawAmphipod}=await import('../js/illincocha/amphipod.js');
  function grips(progress){
    let chain=[];
    const result=[];
    const noop=()=>{};
    const ctx=new Proxy({
      beginPath(){chain=[];},moveTo(x,y){chain.push([x,y]);},lineTo(x,y){chain.push([x,y]);},
      createLinearGradient(){return {addColorStop:noop};},
      stroke(){
        if(chain.length===3&&Math.abs(chain[2][1]-chain[1][1]-.035)<1e-7)result.push(chain[1]);
      },
    },{get:(obj,key)=>key in obj?obj[key]:noop});
    drawAmphipod(ctx,.75,0,false,-Math.cos(progress*Math.PI/4));
    assert.equal(result.length,10);
    return result.filter(([,y])=>Math.abs(y-2.32)<1e-5);
  }
  assert.equal(grips(0).length,10);
  for(const offset of [0,.5,1,1.5]){
    const planted=grips(offset+.16);
    assert.equal(planted.length,5);
    const later=grips(offset+.38);
    assert.equal(later.length,5);
    planted.forEach(([x],i)=>assert.ok(Math.abs(later[i][0]-x)<1e-7));
  }
});

test('all six tarsi meet distinct floret rims and the tongue enters two other flowers',async()=>{
  const {createValleyFauna}=await import('../js/llaviucu/fauna.js');
  const {plantLookouts}=await import('../js/llaviucu/forest-plan.js');
  const {compositeTip}=await import('../js/llaviucu/flora-bloom.js');
  const {visits}=await import('../js/llaviucu/site.js');
  const {x,z,hour}=visits.meadow,eye=new Vector3(x,1.7,z);
  const world={sampleBase:()=>0,sampleHeight:()=>0,onTrail:()=>false,sampleWater:()=>false,sampleCoverClass:()=>0};
  const patch=plantLookouts(world,{meadow:visits.meadow}),host=patch.meadow[0];
  const tips=Array.from({length:25},(_,i)=>compositeTip(i).applyAxisAngle(new Vector3(0,1,0),host.turn).add(host.flowers[0]));
  world.valleyForest={prepare:()=>patch};
  const fauna=createValleyFauna(world);
  const footSites=new Set(),visited=new Set();
  let rising=false,returning=false,back=false;
  function nearest(m,offset){
    const v=new Vector3(),mean=new Vector3();
    for(let i=0;i<6;i++)mean.add(m.localToWorld(m.getVertexPosition(offset+i,v)));
    mean.divideScalar(6);
    const gaps=tips.map(q=>q.distanceToSquared(mean));
    const i=gaps.indexOf(Math.min(...gaps)),tip=tips[i];
    return {i,dy:1000*(mean.y-tip.y),r:1000*Math.hypot(mean.x-tip.x,mean.z-tip.z)};
  }
  for(let i=0;i<306;i++){
    fauna.update(eye,1/30,hour);
    const [{animal}]=fauna.photoTargets(),t=animal.time;
    const body=animal.model.group.children[0],head=body.children[0];
    const feet=body.children.filter(m=>m.position.y< -1);
    if(t>6&&t<8.5){rising||=Math.abs(feet[0].rotation.x)>.35;continue;}
    if(t>8.77&&t<8.85)returning||=Math.abs(feet[0].rotation.x)<.01;
    if(t>5.55&&t<9.05)continue;
    for(const foot of feet)for(const offset of [42,235,316]){
      const {i,dy,r}=nearest(foot,offset);
      assert.ok(Math.abs(dy)<.01&&r>1.15&&r<1.2);
      footSites.add(i);
    }
    const q=nearest(head.children[0],18);
    if(q.r<.01&&q.dy<-.81&&q.dy>-.87){
      visited.add(q.i);
      back||=t>9;
    }
  }
  assert.ok(back&&rising&&returning);
  assert.equal(visited.size,2);
  assert.equal(footSites.size,6);
  assert.equal(new Set([...visited,...footSites]).size,8);
  fauna.dispose();
});

test('the three iris targets support all six feet on both close-up meshes',async()=>{
  const {readFileSync}=await import('node:fs');
  const T=await import('../vendor/three.module.js');
  const {flowerVisitor}=await import('../js/flower-visitors.js');
  const {loadPlantGeometry}=await import('../js/plant-geometry.js');
  const root=new URL('../data/flora/',import.meta.url);
  const {forms}=JSON.parse(readFileSync(new URL('forms.json',root)));
  const variants=forms.filter(f=>f.id==='orthrosanthus-fan');
  assert.equal(variants.length,2);
  for(const form of variants){
    const data=readFileSync(new URL('optical/'+form.id+'-'+form.variant+'.glb',root));
    const plant=await loadPlantGeometry('data:application/octet-stream;base64,'+data.toString('base64'));
    const site={form,x:0,y:0,z:0,turn:0,scale:1};
    const scene=new T.Group(),eye=new Vector3(0,1,1);
    const memory={nectar:[1,1,1],pollen:[0,0,0],visits:0,transfers:0};
    const world={
      plantCuts:{cutAt:()=>false},habitats:{site:()=>memory},
      nearbyBoulders:()=>[],sampleWater:()=>false,sampleBase:()=>0,baseElevation:3200,
      wildFlora:{flowers:()=>[new Vector3(),new Vector3(),new Vector3()],flowerNear:()=>site},
    };
    const visit=flowerVisitor(scene,world);
    function gap(v){
      const p=plant.attributes.position,idx=plant.index.array;
      const tri=new T.Triangle(),q=new Vector3();
      let best=Infinity;
      for(let i=0;i<idx.length;i+=3){
        tri.a.fromBufferAttribute(p,idx[i]);
        tri.b.fromBufferAttribute(p,idx[i+1]);
        tri.c.fromBufferAttribute(p,idx[i+2]);
        best=Math.min(best,tri.closestPointToPoint(v,q).distanceTo(v));
      }
      return best;
    }
    for(let n=0;n<300;n++){
      visit.frame(eye,.05,{enabled:true,reduced:false,focus:site});
      if(n%100!==77)continue;
      assert.equal(visit.action,'sip');
      const model=scene.children[0].children[0],body=model.children[0].children[0];
      const grip=body.geometry.morphAttributes.position[2];
      const [tuck,bow,cup]=body.morphTargetInfluences;
      assert.deepEqual([tuck,cup],[0,1]);
      assert.ok(bow>=1&&bow<=1.41);
      assert.equal(body.children[0].morphTargetInfluences[0],1);
      // Locate the end of each deformed leg strip and average its last ring.
      let feet=0;
      for(let i=0;i<grip.count;i++){
        if(grip.getX(i)===0||(i<grip.count-1&&grip.getX(i+1)!==0))continue;
        const mean=new Vector3();
        for(let j=i-4;j<=i;j++)mean.add(body.localToWorld(body.getVertexPosition(j,new Vector3())));
        assert.ok(gap(mean.divideScalar(5))<.00001);
        // On the long forelegs, measure four stations from the knee
        // to the tibial tip. Only the claw belongs on the tepal.
        if(feet===2||feet===5)for(let ring=9;ring<=12;ring++){
          mean.set(0,0,0);
          const end=i-ring*5;
          for(let j=end-4;j<=end;j++)mean.add(body.localToWorld(body.getVertexPosition(j,new Vector3())));
          assert.ok(gap(mean.divideScalar(5))>.00235);
        }
        feet++;
      }
      assert.equal(feet,6);
    }
    assert.equal(memory.visits,3);
    plant.dispose();
  }
});
