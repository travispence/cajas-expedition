import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Matrix4,PerspectiveCamera,Vector3} from '../vendor/three.module.js';
import {createPlantQuality} from '../js/vegetation/quality.js';
import {createLeafBed,fallenLeaf,leafPatch,leafPlane} from '../js/llaviucu/leaf-bed.js';
import {fernFloor} from '../js/llaviucu/forest-plan.js';
import {stops} from '../js/llaviucu/site.js';

const [tx,tz]=stops.litter.look;
const surface=(x,z)=>132+.034*(x-tx)-.091*(z-tz);
const field=()=>({sampleBase:surface,sampleHeight:surface,sampleWater:()=>false,
  onTrail:{clearance:()=>Infinity},vegetation:createPlantQuality(),lightPlants:m=>m});

test('short grass stays between the ferns and leads back to intact cover',()=>{
  assert.ok(fernFloor(tx,tz)>.95);
  assert.ok(fernFloor(tx+.4,tz-1.2)>.6);
  let cover=0;
  for(let i=-64;i<=64;i++)for(let j=-64;j<=64;j++){
    const result=fernFloor(tx+i*.05,tz+j*.05);
    assert.ok(result>=0&&result<=1);
    if(Math.abs(i)===64||Math.abs(j)===64)assert.equal(result,0);
    assert.ok(Math.abs(result-fernFloor(tx+i*.05,tz+j*.05+.01))<.055);
    cover+=result*.0025;
  }
  assert.ok(cover>4&&cover<9);
  for(const site of Object.values(stops))if(site!==stops.litter)assert.equal(fernFloor(...site.look),0);
});

test('lying leaves inherit the same triangle and slope as the trail, even across a diagonal',()=>{
  const patch={positions:Float32Array.of(tx,2,tz, tx+2,2.5,tz, tx,2.125,tz+2, tx+2,2.125,tz+2),
    ids:[0,0,2,0,1,2,3,1,2]};
  const world={...field(),fittedPatch:()=>patch};
  assert.deepEqual(leafPlane(world,tx+.5,tz+1),{y:2.1875,dx:.25,dz:.0625});
  const upper=leafPlane(world,tx+1.5,tz+1);
  assert.equal(upper.y,2.3125);
  assert.equal(Math.abs(upper.dx),0);
  assert.equal(upper.dz,-.1875);
  assert.equal(leafPlane(world,tx+1,tz+1).y,2.3125);
  const bare=leafPlane(world,tx-1,tz-.2);
  assert.equal(bare.y,surface(tx-1,tz-.2));
  assert.ok(Math.abs(bare.dx-.034)<1e-8&&Math.abs(bare.dz+.091)<1e-8);
});

test('the leaf patches repeat on a return walk and leave the wet bank, boulders and the worn strip alone',()=>{
  const w=field(),i=Math.floor(tx/2),j=Math.floor(tz/2);
  const plot=()=>leafPatch(w,i,j);
  const first=plot();
  assert.ok(first.length>12);
  assert.deepEqual(plot(),first);
  for(const leaf of first){
    assert.equal(leaf.y,surface(leaf.x,leaf.z));
    assert.ok(leaf.width<.30*leaf.length&&leaf.length<.20&&leaf.length>.032);
    if(leaf.length<.052)assert.ok(fernFloor(leaf.x,leaf.z)>0);
  }
  w.onTrail.clearance=()=>-1.2;
  assert.ok(plot().length<first.length*.45);
  w.onTrail.clearance=()=>0;
  assert.ok(plot().length>first.length);
  w.sampleWater=()=>true;
  assert.deepEqual(plot(),[]);
  w.sampleWater=()=>false;
  w.streams={contains:()=>true};
  assert.deepEqual(plot(),[]);
  w.streams=null;w.sampleHeight=(x,z)=>surface(x,z)+.058;
  assert.deepEqual(plot(),[]);
  const g=fallenLeaf();
  assert.ok(g.index.count/3<=32);
  assert.ok(g.attributes.uv.count===g.attributes.position.count);
  for(const j of g.index.array)assert.ok(j<g.attributes.position.count);
  g.dispose();
});

test('one local draw shares static contacts across a pan and weather changes, and respects the plant settings',()=>{
  const group=new Group(),world=field(),camera=new PerspectiveCamera(62,1.6,.025,500);
  const bed=createLeafBed(world,group);
  const {x,z}=stops.litter;
  camera.position.set(x,surface(x,z)+1.65,z);
  camera.lookAt(tx,surface(tx,tz),tz);
  const trees=[{x:tx,z:tz,size:1,form:{radius:3}}];
  const tick=(time=2,rain=0,reduced=false)=>bed.update(camera,world.vegetation.current,
    time,{wetness:rain},reduced,trees);
  assert.equal(group.children.length,0);
  world.vegetation.apply({profile:'high'});
  tick();
  const mesh=group.children[0];
  assert.ok(bed.count>100&&bed.count<=1900&&group.children.length===1);
  const stamp=mesh.instanceMatrix.version;
  tick(3,1);tick(4,1,true);
  assert.equal(mesh.instanceMatrix.version,stamp);
  function anchors(){
    const m=new Matrix4(),p=new Vector3(),set=new Set();
    for(let n=0;n<mesh.count;n++){
      mesh.getMatrixAt(n,m);
      p.setFromMatrixPosition(m.premultiply(mesh.matrix));
      assert.ok(Math.abs(p.y-surface(p.x,p.z)-.0009)<.00001);
      set.add(p.x.toFixed(4)+'/'+p.z.toFixed(4));
    }
    return set;
  }
  const a=anchors();
  function lens(fov){
    camera.fov=fov;camera.updateProjectionMatrix();tick();
    return anchors();
  }
  const tight=lens(3);
  assert.ok(tight.size>15&&tight.size<a.size*.67);
  assert.ok([...tight].every(id=>a.has(id)));
  assert.deepEqual(lens(62),a);
  camera.rotateY(.5);tick();
  assert.ok([...anchors()].filter(x=>a.has(x)).length>a.size*.45);
  camera.rotateY(-.5);tick();
  assert.deepEqual(anchors(),a);
  for(const options of [{profile:'low'},{method:'original'},{density:{understory:0}},{density:{wood:0}}]){
    world.vegetation.apply(options);tick();assert.equal(bed.count,0);
  }
  world.vegetation.apply({profile:'high'});tick();
  assert.equal(group.children.length,1);
  assert.deepEqual(anchors(),a);
  group.visible=false;tick();assert.equal(bed.count,0);
  mesh.geometry.dispose();mesh.material.dispose();
});
