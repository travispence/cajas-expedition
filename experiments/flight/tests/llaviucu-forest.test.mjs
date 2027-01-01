import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Matrix4,PerspectiveCamera,ShaderLib,Texture} from '../vendor/three.module.js';
import {crownWindGLSL} from '../js/landscape-weather.js';
import {createPlantQuality} from '../js/vegetation/quality.js';
import {createValleyForest} from '../js/llaviucu/forest.js';
import {plantLookouts,createValleyPlots,valleySightline} from '../js/llaviucu/forest-plan.js';
import {valleyFlora} from '../js/llaviucu/flora-list.js';
import {stops} from '../js/llaviucu/site.js';

function ground() {
  const base=(x,z)=>160+.05*(x-9200)+.02*(z-4500);
  return {
    sampleBase:base,sampleHeight:base,vegetationEnabled:true,vegetationGroup:new Group(),
    sampleWater:(x,z)=>x>9200&&x<9215&&z>4480&&z<4490,
    sampleCoverClass:()=>1,onTrail:(x,z)=>z>4450&&z<4453,
    lightPlants:m=>m,vegetation:createPlantQuality(),
  };
}
function lens(world,key){
  const camera=new PerspectiveCamera(64,16/9,.02,500);
  const {x,z,look:[tx,tz],height}=stops[key];
  camera.position.set(x,world.sampleHeight(x,z)+1.63,z);
  camera.lookAt(tx,world.sampleHeight(tx,tz)+height,tz);
  camera.updateMatrixWorld();
  return camera;
}

test('the flora index and the feeding and frog studies all have physical hosts',()=>{
  const w=ground(),layout=plantLookouts(w,stops);
  for(const p of valleyFlora){
    assert.ok(layout[p.llaviucu].some(site=>site.id===p.id),p.id);
  }
  for(const key of ['fruit','shade','flock','nectar','meadow','stream','marsh']){
    const p=layout[key][0],s=stops[key];
    assert.ok(Math.hypot(p.aim.x-s.look[0],p.aim.z-s.look[1])<.001,key);
  }
  assert.ok(layout.fruit.filter(t=>t.fruit.length).length>=2);
  assert.ok(layout.flock.filter(t=>t.perches.length>=3).length>=3);
  assert.ok(layout.nectar.filter(t=>t.flowers.length>=2&&t.perches.length).length>=2);
  for(const p of layout.epiphyte.slice(1)) {
    assert.equal(p.host,layout.epiphyte[0]);
    assert.ok(p.host.forks.some(q=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.001));
  }
});

test('tiles unload, reseed exactly and leave water, paths and existing watches open',()=>{
  const w=ground();
  const plots=createValleyPlots(w,stops,plantLookouts(w,stops));
  function visit(x,z) {
    const points=[];
    plots.visit({x,z},[81,34,23],p=>{
      if(p.host)return;
      assert.ok(!w.onTrail(p.x,p.z)&&!w.sampleWater(p.x,p.z));
      assert.ok(Math.hypot(p.x-9226,p.z-4509)>8);
      assert.ok(Math.abs(p.y-w.sampleHeight(p.x,p.z))<.1);
      points.push([p.x,p.y,p.z,p.id,p.turn,p.size]);
    });
    assert.ok(plots.size<110);
    return points;
  }
  const first=visit(9225,4484);
  assert.ok(first.length>100);
  visit(10963,4873);
  visit(11855,4567);
  assert.deepEqual(visit(9225,4484),first);
  plots.clear();
  assert.equal(plots.size,0);
});

test('the gaps in existing woodland stay local to the five observation windows',()=>{
  for(const key of ['fruit','flock','nectar','litter','twigs']){
    const {x,z,look:[tx,tz]}=stops[key];
    assert.ok(valleySightline(x,z));
    assert.ok(valleySightline((x+tx)/2,(z+tz)/2));
    assert.ok(valleySightline(tx,tz));
    assert.ok(!valleySightline(tx+30,tz+30));
  }
  for(const [x,z] of [[8298,4121],[8808,4250],[8809,4262],[9226,4509],[9244,4522]]){
    assert.ok(!valleySightline(x,z,3));
  }
});

test('the camera identifies a mounted orchid before the foliage behind it',()=>{
  const w=ground(),forest=createValleyForest(w,false);
  const camera=lens(w,'epiphyte');
  const plants=forest.prepare().epiphyte;
  camera.lookAt(plants[0].aim);
  camera.fov=12;
  camera.updateProjectionMatrix();
  forest.update(camera.position,true,w.vegetation.current,camera);
  const [nearest]=forest.photoTargets(camera);
  assert.equal(nearest.species.id,'plant:orchid');
  assert.ok(plants[0].mesh.visible);
  w.vegetation.apply({density:{wood:0}});
  forest.update(camera.position,true,w.vegetation.current,camera);
  assert.ok(![...forest.photoTargets(camera)].some(p=>p.species.id==='plant:orchid'));
});

test('streaming new crowns leaves the ground litter in place across a still exposure',()=>{
  const w=ground(),camera=lens(w,'litter'),atlas=new Texture();
  w.barkMaps={bark:new Texture(),moss:new Texture()};
  w.vegetation.apply({profile:'high'});
  const forest=createValleyForest(w,false,atlas,()=>{});
  camera.fov=2.54;
  camera.updateProjectionMatrix();
  const tick=t=>{
    const q=w.vegetation.current;
    forest.update(camera.position,true,q,camera);
    forest.leafBed(camera,q,t,{},false);
    return forest.diagnostics().fallenLeaves;
  };
  const first=tick(1);
  assert.ok(first>20);
  const batch=forest.group.getObjectByName('Llaviucu · fallen leaves');
  const version=batch.instanceMatrix.version;
  for(let i=1;i<=15;i++){
    camera.rotateY(.003);
    assert.equal(tick(1+i/24),first);
    assert.equal(batch.instanceMatrix.version,version);
  }
  forest.update(camera.position,false,w.vegetation.current,camera);
  forest.leafBed(camera,w.vegetation.current,2,{},false);
  assert.equal(forest.diagnostics().fallenLeaves,0);
  assert.ok(tick(3)>20);
  assert.equal(forest.group.getObjectByName(batch.name),batch);
});

test('a single weather material and the existing shadow channels serve all active trees',()=>{
  const w=ground(),atlas=new Texture();
  w.barkMaps={bark:new Texture(),moss:new Texture()};
  const forest=createValleyForest(w,false,atlas,shader=>{shader.vertexShader=crownWindGLSL+shader.vertexShader;});
  const camera=lens(w,'shade');
  const update=()=>forest.update(camera.position,true,w.vegetation.current,camera);
  update();
  const materials=new Set(forest.group.children.map(m=>m.material));
  assert.equal(materials.size,1);
  const shader={...ShaderLib.basic,uniforms:{}};
  [...materials][0].onBeforeCompile(shader);
  assert.match(shader.vertexShader,/void swayCrown/);
  assert.match(shader.vertexShader,/swayCrown\(crown,/);
  assert.equal(shader.uniforms.valleyBark.value,w.barkMaps.bark);
  assert.equal(shader.uniforms.valleyMoss.value,w.barkMaps.moss);
  const crowns=()=>{
    const points=[];
    forest.roots((x,z,r,s,d,channel)=>{if(channel===2)points.push([x,z]);});
    return points;
  };
  const tree=forest.prepare().shade[0];
  const uv=tree.mesh.geometry.attributes.uv;
  for(let i=1;i<uv.count;i++){
    if(uv.getX(i)>.1875&&uv.getY(i)===uv.getY(i-1))assert.notEqual(uv.getX(i),uv.getX(i-1));
  }
  assert.ok(crowns().some(([x,z])=>x===tree.x&&z===tree.z));
  w.vegetation.apply({density:{wood:0}});
  update();
  assert.deepEqual(crowns(),[]);
});

test('a walk through a stand reuses the same pools, with bounded draw work',t=>{
  const world=ground(),camera=lens(world,'shade'),forest=createValleyForest(world,false);
  const update=()=>forest.update(camera.position,true,world.vegetation.current,camera);
  const peak={tiles:0,instances:0,triangles:0,draws:0};
  function walk(){
    for(let i=0;i<100;i++){
      const x=9160+i*.71,z=4420;
      camera.position.set(x,world.sampleBase(x,z)+1.63,z);
      camera.lookAt(x+7,camera.position.y,z-2);
      update();
      const current=forest.diagnostics();
      for(const k in peak)peak[k]=Math.max(peak[k],current[k]);
    }
    return forest.group.children.length;
  }
  walk();
  const warmed=walk();
  assert.equal(walk(),warmed);
  t.diagnostic('Balanced · component maxima '+JSON.stringify(peak));
  assert.ok(peak.instances>100&&peak.draws<100&&peak.tiles<100&&peak.triangles<115000);
});

for(const software of [false,true])test((software?'Canvas':'WebGL')+' exposes only drawn plants and isolates the photographed stem',()=>{
  const w=ground(),forest=createValleyForest(w,software);
  const camera=lens(w,'nectar'),quality=w.vegetation.current;
  const update=(enabled=true)=>forest.update(camera.position,enabled,quality,camera);
  assert.equal(forest.group.children.length,0);
  update();
  const {instances,draws,triangles}=forest.diagnostics();
  assert.ok(triangles>0&&instances>=2);
  assert.ok(software?draws===instances:draws<instances);
  const subjects=()=>[...forest.photoTargets(camera)];
  const pair=forest.prepare().nectar.filter(p=>p.id==='passiflora');
  assert.ok(subjects().length<=6);
  const flower=subjects().find(p=>p.species.id==='plant:passiflora');
  const p=flower.objects[0],q=pair.find(t=>t!==p);
  assert.ok(p.mesh.visible&&q.mesh.visible);
  const matrix=s=>{
    if(software)return s.mesh.visible;
    const actual=new Matrix4();
    s.mesh.getMatrixAt(s.slot,actual);
    return actual.toArray();
  };
  const initial=matrix(p),other=matrix(q);
  const restore=flower.hide();
  assert.notDeepEqual(matrix(p),initial);
  assert.deepEqual(matrix(q),other);
  restore();
  assert.deepEqual(matrix(p),initial);
  w.vegetation.apply({density:{shrub:0}});
  update();
  assert.ok(!subjects().some(s=>s.species.id==='plant:passiflora'));
  update(false);
  assert.equal(forest.diagnostics().tiles,0);
  assert.equal(subjects().length,0);
  camera.position.set(0,800,0);
  update();
  assert.equal(forest.group.visible,false);
});
test('optical tissue stays local to its stem and returns exactly after a shutter probe',()=>{
  const w=ground(),forest=createValleyForest(w,false);
  const layout=forest.prepare(),site=layout.stream.find(p=>p.id==='piper');
  const camera=lens(w,'stream');
  camera.lookAt(site.perches[0]);
  camera.fov=3;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  forest.update(camera.position,true,w.vegetation.current,camera);
  assert.ok(forest.diagnostics().inspection.includes('piper'));
  const {mesh,slot}=site;
  const actual=new Matrix4();
  mesh.getMatrixAt(slot,actual);
  const local=actual.toArray();
  assert.ok(local.slice(12,15).every(v=>Math.abs(v)<.001));
  const world=mesh.matrix.clone().multiply(actual);
  assert.ok(world.toArray().every((v,i)=>Math.abs(v-site.matrix.elements[i])<.0000001));
  const subject=[...forest.photoTargets(camera)].find(s=>s.objects[0]===site);
  const restore=subject.hide();
  mesh.getMatrixAt(slot,actual);
  assert.equal(actual.determinant(),0);
  restore();
  mesh.getMatrixAt(slot,actual);
  assert.deepEqual(actual.toArray(),local);
});
