import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import * as T from '../vendor/three.module.js';
import {GLTFLoader} from '../vendor/addons/loaders/GLTFLoader.js';
import {plants,plantSubject,showsFlowers} from '../botanical/plants.js';
import {SPECIES_ORDER} from '../js/birds.js';
import {colonyContacts} from '../js/field-props.js';
import {createJay,perchedJay} from '../js/montane/jay.js';
import {forestPlants,forestPlant} from '../js/montane/plants.js';
import {forestBelt,forestTree,lookoutBranch,montaneStart} from '../js/montane/trees.js';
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
