import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import * as T from '../vendor/three.module.js';
import {GLTFLoader} from '../vendor/addons/loaders/GLTFLoader.js';
import {plants,plantSubject,showsFlowers} from '../botanical/plants.js';
import {SPECIES_ORDER} from '../js/birds.js';
import {colonyContacts} from '../js/field-props.js';
import {createGuanEncounter} from '../js/montane/guan-encounter.js';
import {guanPerches} from '../js/montane/guan-perch.js';
import {guanModel} from '../js/montane/guan.js';
import {createJayEncounter} from '../js/montane/jay-encounter.js';
import {createJay,perchedJay} from '../js/montane/jay.js';
import {forestPlants,forestPlant} from '../js/montane/plants.js';
import {forestBelt,forestTree,jayBoughs,lookoutBranch,montaneStart} from '../js/montane/trees.js';
import {cushionHabitat,wetlandPlant,wetlandPlants} from '../js/montane/wetland.js';
import {closeTree} from '../js/plant-art.js';
import {COVER} from '../js/scenery.js';
import {createWildFlora} from '../js/wild-flora.js';
import {forestSites,trail,tread,pathDistance,seamGrowth} from '../llaviucu/forest.js';
import {makeLandscape,terrainPatch} from '../llaviucu/landscape.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url));
const json=path=>JSON.parse(read(path));
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);

test('Ruta 7 leads to an eastern tree-cover cell in the mapped upper montane forest',()=>{
  const {x,z}=montaneStart;
  const route=json('data/routes.json').etapa.find(r=>r.number===7);
  assert.ok(route.lines.some(line=>line.some(([px,pz])=>px===x && pz===z)));
  const {cell,nx,ny}=json('data/terrain.json');
  const i=Math.round((ny-1)/2-z/cell)*nx+Math.round((nx-1)/2+x/cell);
  const altitude=(read('data/terrain.bin').readUInt16LE(2*i)&0x7fff)*.25;
  const zone=read('data/field/zones.bin')[i],cover=read('data/land-cover.bin')[i];
  assert.equal(forestBelt(x,altitude,zone,cover),'montane');
  assert.equal(forestBelt(x,altitude,zone,COVER.shrubAndHerb),'margin');
  for(const land of [COVER.water,COVER.pasture,COVER.plantation,COVER.bare,COVER.paramo,COVER.built,undefined]){
    assert.equal(forestBelt(x,altitude,zone,land),null);
  }
  for(const sample of [[-x,altitude,zone],[x,3401,zone],[x,2899,zone],[x,altitude,3],[x,altitude,undefined]]){
    assert.equal(forestBelt(...sample,cover),null);
  }
});

function checkMesh(geometry) {
  const count=geometry.attributes.position.count;
  for(const a of Object.values(geometry.attributes)){
    assert.equal(a.count,count);
    assert.ok(a.array.every(Number.isFinite));
  }
  assert.ok(geometry.index.count>0 && geometry.index.count%3===0);
  assert.ok(geometry.index.array.every(i=>i<count));
}
test('two canopy habits share the same rooted dimensions at walking, middle and Canvas detail',()=>{
  const trees=[forestTree(0),forestTree(1)];
  for(const {parts,model} of trees){
    const [wood,crown,epiphytes]=parts;
    for(const part of parts)checkMesh(part);
    assert.ok(wood.boundingBox.min.y<0);
    close(crown.boundingBox.max.y,1);
    assert.ok(wood.attributes._cover.array.every(x=>x>=0&&x<=1));
    assert.ok(wood.attributes._light.array.every(x=>x>0));
    assert.ok(crown.attributes.uv.array.every(x=>x>=0&&x<=1));
    assert.ok(epiphytes.boundingBox.min.y>0 && epiphytes.boundingBox.max.y<1);
    for(const textures of [false,true]){
      const mid=closeTree(model,textures);
      checkMesh(mid);mid.computeBoundingBox();
      assert.ok(mid.boundingBox.min.y<0 && mid.boundingBox.max.y>.75 && mid.boundingBox.max.y<1.09);
      assert.ok(mid.index.count<wood.index.count);
    }
  }
  assert.notEqual(trees[0].model.stems.length,trees[1].model.stems.length);
  assert.deepEqual(trees[0].parts[1].attributes.position.array,forestTree(0).parts[1].attributes.position.array);
});

test('the field notebook and local launcher know both bakes of each new plant without extending Ruta 1',()=>{
  const manifest=new Set(json('../../files.json'));
  const {forms,columns,rows}=json('data/flora/forms.json');
  assert.equal(plants.length,18);
  assert.ok(forms.length<=columns*rows);
  for(const plant of [...forestPlants,...wetlandPlants]){
    const {id,name}=plant;
    assert.deepEqual(plantSubject(id),{id:'plant:'+id,name});
    for(const variant of [0,1]){
      const mesh=(wetlandPlants.includes(plant)?wetlandPlant:forestPlant)(id,variant);
      checkMesh(mesh);
      const form=forms.find(f=>f.id===id && f.variant===variant);
      assert.equal(form.triangles,mesh.index.count/3);
      const file='data/flora/'+form.file;
      assert.ok(manifest.has('/experiments/flight/'+file));
      const glb=read(file);
      assert.equal(glb.toString('ascii',0,4),'glTF');
      const data=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
      const primitive=data.meshes[0].primitives[0];
      assert.equal(data.accessors[primitive.indices].count,mesh.index.count);
    }
  }
  checkMesh(forestPlant('bromeliad'));
});

test('high-elevation cushions and firmoss stay out of montane woods and the pollen simulation',()=>{
  assert.ok(cushionHabitat(3800,3,1));
  for(const sample of [[3250,3,4],[3300,6,1],[3500,4,4],[4000,18,1],[4600,8,3],[3800,3,0]]){
    assert.equal(cushionHabitat(...sample),false);
  }
  for(const {id} of wetlandPlants){
    assert.equal(showsFlowers(id),false);
    const {boundingBox}=wetlandPlant(id);
    assert.ok(boundingBox.min.y<0 && boundingBox.max.y<.25);
  }
  assert.equal(showsFlowers('barnadesia'),true);
});

function mockAssets(t){
  const image=globalThis.Image;
  globalThis.Image=class {async decode(){}};
  t.after(()=>{if(image)globalThis.Image=image;else delete globalThis.Image;});
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
}

test('the wetland pair keeps both roots across detail changes and rejects unsafe neighbouring ground',async t=>{
  mockAssets(t);
  const camera=new T.PerspectiveCamera(54,1.6,.08,200);
  const qualityState={version:0,lod:.58,density:{flower:1}};
  let cell={},surface=.35;
  const flora=createWildFlora({
    parent:new T.Scene(),ground:()=>.35,habitatAt:()=>'cushions',qualityState,
    scatter(x,z,r,spacing,put){put(0,-2,0,.1,.35,cell);},
    hash:(x,z)=>x===61&&z===972?.4:.21,
    colonyGround:(x,z,belt)=>{assert.equal(belt,'cushions');return surface;},
  });
  t.after(()=>flora.dispose());
  async function roots(){
    qualityState.version++;
    for(let i=0;i<3;i++){
      flora.update(camera,true,qualityState.lod<1?'low':'high');
      await setImmediate();
    }
    return flora.visible.map(s=>[s.form.id,s.x,s.y,s.z]).sort();
  }
  const low=await roots();
  assert.deepEqual(low.map(s=>s[0]),['firmoss','plantago-rigida']);
  assert.ok(flora.visible.every(s=>s.mesh.geometry.index.count>6));
  assert.equal(flora.flowerNear(camera.position),undefined);
  qualityState.lod=1;qualityState.density.flower=3;
  assert.deepEqual(await roots(),low);
  for(surface of [undefined,1.2]){
    cell={};
    assert.deepEqual(await roots(),[low[0]]);
  }
});

test('plants can be photographed under the canopy but a fern never attracts a flower visitor',async t=>{
  mockAssets(t);
  const camera=new T.PerspectiveCamera(54,1.6,.08,200);
  const flora=createWildFlora({
    parent:new T.Scene(),ground:()=>0,habitatAt:()=>'montane',
    scatter(x,z,r,spacing,put){put(0,-4,0,.1,0);put(0,-15,0,.1,0);},
    hash:(x,z)=>x===61 && z===971?.4:.1,
  });
  t.after(()=>flora.dispose());
  for(let i=0;i<3;i++){
    flora.update(camera,true,'high');
    await setImmediate();
  }
  assert.deepEqual(Array.from(flora.photoTargets(camera),target=>target.species.id),['plant:forest-fern','plant:vallea']);
  assert.equal(flora.flowerNear(camera.position,6),undefined);
  const visitor=flora.flowerNear(camera.position,20);
  assert.equal(visitor.form.id,'vallea');
  assert.ok(flora.flowers(visitor).every(p=>Number.isFinite(p.length()) && p.y>0));
});

test('Llaviucu retains open valley floor between two wooded slopes, with both subjects attached to living trees',()=>{
  const terrain=makeLandscape(json('llaviucu/terrain.json'));
  const sites=forestSites(terrain),trees=sites.filter(s=>s.id==='tree');
  assert.ok(trees.some(s=>s.z<-150) && trees.some(s=>s.z>195));
  assert.ok(trees.every(s=>s.z<-70 || s.z>120));
  assert.equal(new Set(trees.map(s=>s.detail)).size,3);
  for(const [i,host] of [[1,'jay'],[2,'bromeliad']]){
    const [x,z]=trail[i],hosts=trees.filter(s=>s.host===host);
    assert.equal(hosts.length,1);
    const tree=hosts[0];
    assert.equal(tree.detail,'close');
    assert.ok(Math.hypot(tree.x-x,tree.z-z)<4);
    close(tree.y,terrain.height(tree.x,tree.z));
  }
  for(const plant of forestPlants)assert.ok(sites.some(s=>s.id===plant.id));
  for(const {id,x,z} of sites)assert.ok(pathDistance(x,z)>.7,`${id} on the tread at ${x},${z}`);
});

test('the inset terrain meets the outer grid on every edge, including between samples',()=>{
  const height=(x,z)=>x*x*.02+z*z*.013;
  const patch=terrainPatch(height,[-10,-10,10,10],[.5,.25],[5,5]);
  for(const alongX of [true,false])for(const side of [0,1]){
    const n=alongX?patch.cols:patch.rows;
    const at=t=>alongX?patch.point(t,side):patch.point(side,t);
    for(let i=0;i<n;i++){
      const t=i/n,a=Math.floor(4*t)/4,f=(t-a)*4;
      close(at(t)[1],at(a)[1]*(1-f)+at(a+.25)[1]*f);
    }
  }
});

test('the meadow path skirts the moss host and the gravel apron ends on the inside bank',async()=>{
  const {barPoint,gravelAt,channel}=makeLandscape(json('llaviucu/terrain.json'));
  assert.ok(pathDistance(-158.2,63.4)>1.9);
  for(const [x,z] of tread)assert.ok(channel(x,z).edge>0);
  for(let i=0;i<6;i++){
    assert.ok(gravelAt(...barPoint(i,.5,.4)));
    assert.ok(!gravelAt(...barPoint(i,.5,1.35)));
  }
  assert.ok(!gravelAt(-156,40));
  const bytes=read('data/field-props/moraine.glb');
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const geometry=scene.children[0].geometry,contact=colonyContacts(geometry,false)[0];
  const mat=seamGrowth(geometry,contact.point);
  checkMesh(mat);
  assert.ok(mat.boundingSphere.radius<1.2);
  assert.ok(mat.index.count/3<100000);
});

test('the staged jay looks around while keeping both feet on its branch, outside the resident roster',()=>{
  const {geometry,perch}=lookoutBranch();
  checkMesh(geometry);
  const pos=geometry.attributes.position;
  assert.ok(Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i)).some(p=>p.equals(perch)));
  const {bird,scan}=createJay();
  assert.ok(!SPECIES_ORDER.includes(bird.species));
  const mantle=bird.group.getObjectByName('Mantle');
  assert.ok(mantle.isSkinnedMesh);
  assert.deepEqual(mantle.skeleton.bones.map(joint=>joint.name),['Body','Head']);
  const weights=mantle.geometry.attributes.skinWeight;
  let blended=0;
  for(let i=0;i<weights.count;i++){
    close(weights.getX(i)+weights.getY(i),1);
    if(weights.getY(i)>.1 && weights.getY(i)<.9)blended++;
  }
  assert.ok(blended>0,'the neck must bend between the two pivots');
  bird.group.traverseVisible(m=>{if(m.isMesh)checkMesh(m.geometry);});
  const wings=bird.group.getObjectByName('Folded wings').geometry.boundingBox;
  assert.ok(wings.max.x<.06 && wings.min.x>-.06,'closed vanes must follow the flanks');
  const bounds=new T.Box3().setFromObject(bird.group,true);
  close(bounds.min.y,0,.011);
  const head=bird.group.getObjectByName('Head'),start=head.quaternion.clone();
  const legs=bird.group.children.filter(g=>g.name==='Leg');
  assert.equal(legs.length,2);
  const rest=legs.map(g=>g.getWorldPosition(new T.Vector3()));
  scan(3.1);
  assert.ok(head.quaternion.angleTo(start)>.1);
  bird.group.updateMatrixWorld(true);
  const top=weights.count-1;
  const crown=mantle.getVertexPosition(top,new T.Vector3()).applyMatrix4(mantle.matrixWorld);
  const restCrown=new T.Vector3().fromBufferAttribute(mantle.geometry.attributes.position,top)
    .applyMatrix4(mantle.skeleton.boneInverses[1]).applyMatrix4(head.matrixWorld);
  close(crown.distanceTo(restCrown),0,.0001);
  legs.forEach((g,i)=>close(rest[i].distanceTo(g.getWorldPosition(new T.Vector3())),0,.001));
});

test('a zoomed jay keeps the pose, foothold and silhouette across three levels of detail',()=>{
  const {group,update}=perchedJay(),seen=new Map();
  group.position.set(8,3,12);
  group.rotation.y=2.1;
  let first;
  for(const [fov,key,limit] of [[75,'distant',1600],[36,'branch',5000],[12,'close',36000],[75,'distant',1600]]){
    assert.equal(update(2.73,4,fov,800),key);
    assert.equal(group.children.length,1);
    if(seen.has(key))assert.equal(group.children[0],seen.get(key));
    seen.set(key,group.children[0]);
    group.updateMatrixWorld(true);
    const head=group.getObjectByName('Head').matrixWorld;
    const face=group.getObjectByName('Mantle');
    assert.ok(face.material.map?.isDataTexture && face.geometry.attributes.uv);
    const toes=[],bounds=new T.Box3(),v=new T.Vector3();
    let triangles=0;
    group.traverseVisible(m=>{
      if(!m.isMesh)return;
      checkMesh(m.geometry);
      triangles+=m.geometry.index.count/3;
      for(let i=0;i<m.geometry.attributes.position.count;i++)bounds.expandByPoint(m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld));
      if(m.name==='Leg')toes.push(m.matrixWorld.clone());
    });
    assert.ok(triangles>0 && triangles<=limit);
    assert.equal(toes.length,2);
    first??={head:head.clone(),toes,bounds,markings:face.material.map};
    assert.equal(face.material.map,first.markings);
    assert.ok(first.head.equals(head));
    assert.deepEqual(toes,first.toes);
    for(const corner of ['min','max'])assert.ok(bounds[corner].distanceTo(first.bounds[corner])<.009);
  }
});

test('each jay springs between its own grips, with both feet on the bark at rest',t=>{
  const tree={x:8298,z:4121,h:7.67,trunkAt:u=>new T.Vector3(8298,370+7.67*u,4121)};
  const jayTree=jayBoughs(tree,new T.MeshBasicMaterial({side:T.DoubleSide}));
  jayTree.inRange=()=>true;
  const pair=createJayEncounter(new T.Group(),{jayTree});
  t.after(()=>pair.dispose());
  const camera=new T.PerspectiveCamera(50,1.6,.075,500);
  const step=dt=>pair.update(dt,camera,900,true,null);
  camera.position.copy(jayTree.limbs[0].grips[0]).add(new T.Vector3(0,.1,.7));
  step(.01);
  const ray=new T.Raycaster(undefined,new T.Vector3(0,-1,0));
  function planted(b){
    b.model.group.updateMatrixWorld(true);
    const hips=b.model.group.children[0].children.filter(c=>c.name==='Leg');
    assert.equal(hips.length,2);
    for(const hip of hips){
      const side=Math.sign(hip.position.x);
      const pad=hip.localToWorld(new T.Vector3(side*.001,-.038,side*.0015));
      ray.ray.origin.copy(pad);ray.ray.origin.y+=.01;
      const [bark]=ray.intersectObject(b.limb.branch);
      assert.ok(bark,'both toes over wood');
      close(bark.point.y,pad.y,.003);
    }
    assert.ok(b.limb.feet.equals(b.model.group.position));
  }
  for(const b of pair.residents){
    camera.position.copy(b.limb.grips[0]);camera.position.z+=.7;
    step(.04);
    assert.equal(b.detail,'close');
    for(let i=0;i<2;i++){
      const from=b.limb.grips[b.index],to=b.limb.grips[1-b.index];
      planted(b);
      assert.ok(pair.hop(b));
      const actions=new Set();
      let high=0;
      for(let frame=0;frame<60;frame++){
        step(1/50);
        actions.add(b.act);
        high=Math.max(high,b.y-from.y);
        if(b.mode==='perch')planted(b);
        assert.ok(pair.residents.filter(t=>t.mode==='air').length<=1);
      }
      assert.deepEqual([...actions],['push','hop','settle','look']);
      assert.ok(high>.18 && high<.23);
      assert.ok(b.model.group.position.equals(to));
    }
  }
  for(const b of pair.residents)assert.equal(b.hop,null);
  const hopped=new Set();
  for(let i=0;i<420;i++){
    pair.update(.05,camera,900,false,null);
    for(const b of pair.residents)if(b.mode==='air')hopped.add(b);
    assert.ok(pair.residents.filter(t=>t.hop!==null).length<=1);
  }
  assert.equal(hopped.size,2);
});

test('camera zoom preserves the guan’s pose, plumage and footholds at all three resolutions',t=>{
  const model=guanModel(),seen=new Map(),p=new T.Vector3();
  t.after(()=>model.dispose());
  let first;
  for(const [fov,key,limit] of [[70,'distant',1600],[36,'branch',5000],[10,'close',43000],[70,'distant',1600]]){
    assert.equal(model.update(1.95,7.2,fov,800,{}),key);
    const {group,mouth,legs}=model.active;
    if(seen.has(key))assert.equal(group,seen.get(key));
    seen.set(key,group);
    group.updateMatrixWorld(true);
    let triangles=0;
    const bounds=new T.Box3();
    group.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      const g=mesh.geometry;
      checkMesh(g);
      triangles+=g.index.count/3;
      for(const [attr,targets] of Object.entries(g.morphAttributes)){
        assert.equal(targets[0].count,g.attributes[attr].count);
        assert.ok(targets[0].array.every(Number.isFinite));
      }
      for(let i=0;i<g.attributes.position.count;i++)
        bounds.expandByPoint(mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld));
    });
    assert.ok(triangles>0 && triangles<=limit);
    const length=bounds.max.z-bounds.min.z;
    assert.ok(length>.53 && length<.59,'resting bill-to-tail length in metres');
    const coat=group.getObjectByName('Mantle');
    assert.ok(coat.isSkinnedMesh && coat.material.map?.isDataTexture);
    const pose=[mouth,...legs.map(l=>l.toes)].map(m=>m.matrixWorld.clone());
    first??={pose,coat:coat.material.map,bounds};
    assert.deepEqual(pose,first.pose);
    assert.equal(coat.material.map,first.coat);
    for(const key of ['min','max'])assert.ok(bounds[key].distanceTo(first.bounds[key])<.01);
  }
});

function guanFixture(t){
  const host=(x,y,z)=>({x,z,h:12,trunkAt:()=>new T.Vector3(x,y,z),
    wood:new T.MeshBasicMaterial({side:T.DoubleSide})});
  const site=guanPerches(host(8,11,5),host(9,10.5,16),false);
  const [home,shelter]=site.forks;
  const encounter=createGuanEncounter(new T.Group(),{guanSite:site});
  t.after(()=>encounter.dispose());
  const camera=new T.PerspectiveCamera(50,1.6,.075,500);
  const tick=dt=>{
    camera.position.copy(encounter.residents[0]?.model.group.position??home.rest);
    camera.position.x-=.89;
    encounter.update(dt,camera,800,true,null);
  };
  tick(.01);
  const [b]=encounter.residents;
  const ray=new T.Raycaster(undefined,new T.Vector3(0,-1,0));
  function gaps(fork){
    return b.model.active.legs.map(({toes},i)=>{
      const pad=toes.getWorldPosition(new T.Vector3());
      assert.ok(pad.distanceTo(fork.feet[i])<.0001);
      ray.ray.origin.copy(pad);ray.ray.origin.y+=.04;
      const [hit]=ray.intersectObject(fork.branch);
      assert.ok(hit,'the grip is over a real branch');
      return pad.y-hit.point.y;
    });
  }
  return {b,encounter,home,shelter,tick,gaps};
}

test('the guan takes two steps, grips the flexing branch and eats only fruit it can reach',t=>{
  const {b,encounter,home,tick,gaps}=guanFixture(t);
  assert.equal(encounter.remaining(),3);
  for(const [i,fruit] of home.fruit.entries()){
    assert.ok(encounter.trigger(b,'feed'));
    assert.ok(!encounter.trigger(b,'feed'));
    const steps=new Set();
    for(let frame=1;frame<=260;frame++){
      tick(.02);
      const feet=gaps(home);
      assert.ok(Math.abs(Math.min(...feet))<.004,'one foot stays planted');
      if(b.act==='step' && Math.max(...feet)>.025)steps.add(feet.indexOf(Math.max(...feet)));
      if(frame===96 || frame===98){
        const tip=b.model.active.mouth.getWorldPosition(new T.Vector3());
        assert.ok(tip.distanceTo(fruit.getWorldPosition(new T.Vector3()))<.0001);
        assert.equal(fruit.visible,frame===96);
        const mouthful=b.model.group.getObjectByName('Plucked berry');
        assert.equal(mouthful.visible,!fruit.visible);
        if(mouthful.visible)assert.ok(mouthful.getWorldPosition(new T.Vector3()).distanceTo(tip)<.0001);
      }
    }
    assert.equal(steps.size,2);
    assert.equal(encounter.remaining(),2-i);
    assert.equal(b.task,null);
    assert.ok(!b.model.group.getObjectByName('Plucked berry').visible);
  }
  assert.ok(!encounter.trigger(b,'feed'));
  encounter.clear();
  assert.ok(home.fruit.every(f=>f.visible));
});

test('a queued glide waits for the berry, flares at the opposite tree and returns to the feeding fork',t=>{
  const {b,encounter,home,shelter,tick,gaps}=guanFixture(t);
  assert.ok(encounter.trigger(b,'feed'));
  assert.ok(encounter.trigger(b,'glide'));
  assert.ok(!encounter.trigger(b,'glide'));
  for(const [target,index] of [[shelter,1],[home,0]]){
    if(!index)assert.ok(encounter.trigger(b,'return'));
    const phases=new Set();
    for(let i=0;i<320 && b.task;i++){
      tick(.02);
      phases.add(b.act);
      if(b.mode==='air'){
        assert.equal(encounter.remaining(),2);
        assert.deepEqual(encounter.actions(b),[]);
        for(const fork of [home,shelter])assert.ok(fork.feet.every(p=>!p.lengthSq()));
      }
      if(b.act==='glide'){
        assert.equal(b.model.group.getObjectByName('Left wing').morphTargetInfluences[0],1);
        for(const {toes} of b.model.active.legs)assert.ok(toes.position.y>.08);
      }
    }
    for(const act of ['launch','glide','brake','land'])assert.ok(phases.has(act));
    assert.ok(phases.has(index?'swallow':'turn'));
    assert.equal(b.index,index);
    assert.equal(b.task,null);
    assert.ok(b.model.group.position.distanceTo(target.at())<.001);
    for(const gap of gaps(target))assert.ok(Math.abs(gap)<.004);
  }
});
