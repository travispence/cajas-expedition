import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {mireTurf} from '../js/hydrology/hummocks.js';
import {createViewBatches} from '../js/landscape-visibility.js';
import {createGrassBlades,focusGrass,grassLens} from '../js/vegetation/blades.js';
import {rosetteFloor,herbLayer} from '../js/vegetation/litter.js';
import {portraitMeadow} from '../js/photo-wildlife.js';

test('a narrow lens culls wet ground only on the display, without changing peat contacts, tint or plant slots',()=>{
  const quality={share:{shore:.6},lod:1},views=createViewBatches(quality),parent=new T.Group();
  const camera=new T.PerspectiveCamera(4,1.6,.05,100);
  const eye=camera.position.set(0,1.3,0);
  const sites=[];
  for(let i=0;i<360;i++){
    const a=i*2*Math.PI/360;
    const r=5+i%13;
    sites.push({x:r*Math.cos(a),y:0,z:r*Math.sin(a),angle:a,radius:.18+(i%29)/42,
      dx:.1,dz:-.109,h:.19,shade:.48+(i%71)/80,russet:i%2,order:i%10*.1});
  }
  const turf=mireTurf({parent,views,quality,light:m=>m,plots:()=>({visit(x,y,r,accept){sites.forEach(accept);}})});
  assert.equal(turf.update(eye,1.3),true);
  const {mesh,display}=turf;
  const source=mesh.instanceMatrix.array.slice(),tints=mesh.instanceColor.array.slice();
  assert.equal(mesh.count,216);
  assert.notEqual(mesh,display);
  assert.deepEqual(parent.children,[display]);
  const contact=()=>{const roots=[];turf.roots((...d)=>roots.push(d));return roots;};
  const before=contact();
  const slots=Array.from({length:mesh.count},(_,i)=>i);
  const v=new T.Vector3(),clip=new T.Matrix4(),frustum=new T.Frustum();
  const check=angle=>{
    camera.lookAt(Math.cos(angle)*10,0,Math.sin(angle)*10);
    camera.updateMatrixWorld();views.update(camera);
    const used=new Set();
    for(let j=0;j<display.count;j++){
      const k=16*j;
      const to=display.instanceMatrix.array;
      const match=slots.find(n=>source[16*n+12]===to[k+12]&&source[16*n+14]===to[k+14]);
      assert.ok(match!=null);
      assert.deepEqual(to.subarray(k,k+16),source.subarray(16*match,16*match+16));
      assert.deepEqual(display.instanceColor.array.subarray(j*3,j*3+3),tints.subarray(match*3,match*3+3));
      used.add(match);
    }
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(let i=0;i<mesh.count;i++){
      v.fromArray(source,16*i+12);
      const radius=Math.hypot(source[16*i],source[16*i+2]);
      if(frustum.intersectsSphere(new T.Sphere(v,1.99*radius)))assert.ok(used.has(i),'Lost a visible rim');
    }
    assert.ok(display.count>0&&display.count<mesh.count*.45);
    assert.deepEqual(contact(),before);
    assert.deepEqual(mesh.instanceMatrix.array,source);
  };
  for(let i=0;i<29;i++)check(i*2.4);
  assert.equal(turf.update(eye,30),true);
  views.update(camera);assert.equal(display.visible,false);
  assert.equal(contact().length,0);
});

test('each grass density stops after a whole blade in the walking and optical ranges',()=>{
  assert.equal(grassLens(1.8),0);
  assert.equal(grassLens(12),1);
  for(const form of ['meadow','fringe','tussock','short','fine','thread','young','fern','rush']){
    const {geometry:g,blades,material}=createGrassBlades({value:0},{value:new T.Vector4()},form,undefined,undefined,undefined,true);
    const {meadow,bladeEnds}=g.userData;
    const plain=createGrassBlades({value:0},{value:new T.Vector4()},form);
    assert.deepEqual(g.index.array.slice(0,meadow.start),plain.geometry.index.array,form);
    for(let i=0;i<=blades;i++){
      focusGrass(g,g,2,i);
      assert.deepEqual(g.drawRange,{start:0,count:bladeEnds[i]});
      focusGrass(g,g,13,i);
      assert.deepEqual(g.drawRange,{start:meadow.start,count:meadow.ends[i]});
      assert.equal(g.drawRange.count%3,0);
      if(i>0)assert.ok(meadow.ends[i]>meadow.ends[i-1]);
    }
    assert.equal(g.drawRange.start+g.drawRange.count,g.index.count);
    assert.ok(g.index.array.slice(meadow.start).every(k=>k>=meadow.offset&&k<g.attributes.position.count));
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    g.dispose();material.dispose();plain.geometry.dispose();plain.material.dispose();
  }
});

test('a single deterministic mat follows the actual ground slope, reuses its patch and releases the old one',()=>{
  const scene=new T.Group(),camera=new T.PerspectiveCamera();
  const ground=(x,z)=>.21*x-.32*z;
  camera.position.set(1,1,1);
  const layer=herbLayer(scene,ground);
  const small={height:.11,x:1,y:ground(1,1),z:1};
  layer.update(small,camera,true);
  const [plant]=scene.children;
  const old=plant.geometry;
  assert.ok(old.userData.straws>0&&old.userData.sprays>0);
  assert.ok(old.attributes.position.array.every(Number.isFinite));
  const independent=rosetteFloor(1,small.y,1,ground,old.userData.radius);
  assert.deepEqual(independent.attributes.position.array,old.attributes.position.array);
  let disposed=0;
  old.addEventListener('dispose',()=>disposed++);
  layer.update(small,camera,true);assert.equal(plant.geometry,old);
  layer.update({...small,height:.6},camera,true);assert.equal(plant.visible,false);
  layer.update({...small,x:2,y:ground(2,1)},camera,true);
  assert.equal(disposed,1);assert.equal(scene.children.length,1);assert.equal(plant.visible,true);
  layer.update(small,camera,false);assert.equal(plant.visible,false);
  layer.dispose();assert.equal(scene.children.length,0);independent.dispose();
});

test('an optical sightline is bounded by terrain, field of view and the visible individual',()=>{
  const camera=new T.PerspectiveCamera(6,1.5,.05,100);
  camera.position.y=.6;camera.updateMatrixWorld();
  const world={sampleHeight:()=>0};
  const a={x:0,y:0,z:-9,profile:{plan:'ground',body:.64},heading:.2,visual:{object:{visible:true}}};
  const fauna={animals:[a],watch:{viewing:()=>({height:.6})}};
  const pick=()=>portraitMeadow(camera,world,fauna);
  assert.equal(pick().pressure,1);
  a.visual.object.visible=false;assert.equal(pick(),null);a.visual.object.visible=true;
  world.sampleHeight=()=>2;assert.equal(pick(),null);world.sampleHeight=()=>0;
  camera.fov=56;camera.updateProjectionMatrix();assert.equal(pick(),null);
});

