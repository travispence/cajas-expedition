import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera,Matrix4,Group,Mesh,Scene} from '../vendor/three.module.js';
import {createHabitatOptics} from '../js/habitat-optics.js';
import {behindPortrait} from '../js/photo-wildlife.js';
import {flowerDistance,portraitPlane} from '../js/telephoto.js';

const camera=new PerspectiveCamera(10,1.6,.01,180);
camera.updateMatrixWorld();
const subject=(d=10,r=.3)=>({objects:[{}],center:new Vector3(0,0,-d),radius:r});
function aim(zoom=12,s=subject()){
  return {frame:{width:.8,height:.8},zoom,examined:{ready:true,subject:s}};
}
function step(v,n=24,t=0){
  for(let i=1;i<=n;i++)v.plane=portraitPlane(v,camera,t+16*i);
  return v.plane;
}

test('only a silhouette verified by the finder can select a plane in a free telephoto view',()=>{
  for(const v of [null,aim(2),aim(4),{...aim(),examined:null},
      {...aim(),examined:{ready:false,subject:subject()}},{...aim(),marked:{}},
      {...aim(),track:()=>{}},{...aim(),focusPoint:new Vector3()},
      aim(12,{...subject(),backgroundPlant:true}),aim(12,subject(-2)),aim(12,subject(111)),
      aim(12,subject(1,2)),aim(12,{...subject(),radius:NaN})]){
    assert.equal(portraitPlane(v,camera,80),null);
  }
  const v=aim();
  const first=step(v,1);
  assert.ok(first.amount>0&&first.amount<.25);
  const settled=step(v,22,16);
  assert.ok(settled.amount>.98);
  assert.equal(settled.focus,10);
  assert.equal(settled.band,.16);
  const six=step(aim(6));
  assert.ok(six.amount>.4&&six.amount<.5);
});

test('a near hunt separates from the water only when the finder can see the animal',()=>{
  const insect=subject(2.45,.112);
  const v=aim(3.4,insect);
  v.examined.ready=false;
  assert.equal(step(v),null);
  v.examined.ready=true;
  const start=step(v);
  assert.ok(start.amount>.56&&start.amount<.69);
  assert.equal(start.focus,2.45);
  assert.equal(step(aim(2,insect)),null);
  assert.equal(step(aim(3.4,subject(9,.112))),null);
  // A second animal passing in front still needs to be legible.
  const mixed=aim(3.4,insect);
  mixed.companions=[subject(1.64,.1)];
  assert.equal(step(mixed),null);
  const edge=aim(3.4,insect);
  edge.examined.subject.center.x=1.2;
  assert.equal(step(edge),null);
});

test('open the depth interval for a moving face, a second animal or a paired blossom',()=>{
  const face=aim();
  face.examined.subject.head=new Vector3(.1,.3,-8.9);
  const paired=aim();
  paired.companions=[subject(11.8),paired.examined.subject];
  assert.ok(step(face).band>.24);
  assert.ok(step(paired).band>.31);
  const wide=aim();
  wide.companions=[subject(7)];
  assert.equal(step(wide),null);
  const wood=aim();
  wood.companions=[{...subject(7),backgroundPlant:true}];
  assert.equal(step(wood).band,.16);
});

test('focus holds a visitor and its flower even with another shrub behind both',()=>{
  const insect={...subject(7.8,.23),animal:{}};
  const plant=d=>({...subject(d),species:{id:'plant:axinaea'}});
  const single=aim(24,insect);
  single.companions=[insect,plant(32.56)];
  assert.equal(step(single).band,.16);
  const pair=aim(24,insect);
  pair.companions=[insect,plant(8.85),plant(32.56)];
  assert.ok(step(pair).band>.24);
  for(const other of [plant(4),{...subject(32.56),animal:{}}]){
    const group=aim(24,insect);
    group.companions=[insect,other];
    assert.equal(step(group),null);
  }
});

test('the Llaviucu shutter rejects only fully blurred background plants in a settled exposure',()=>{
  const bird={...subject(7.83,.235),animal:{}};
  const exposure=step(aim(24,bird));
  const shrub=(depth,r)=>({...subject(depth,r),species:{id:'plant:axinaea'},backgroundPlant:true});
  const bush=shrub(24.414,1.171),lichen=shrub(12.068,.217);
  const outside=(s,plane=exposure)=>behindPortrait(s,camera,plane,bird.animal);
  assert.ok(outside(bush));
  assert.ok(outside(lichen));
  assert.ok(!outside(shrub(8.85,.32)));
  assert.ok(!outside(shrub(9.98,.94)),'the crown reaches into the sharp interval');
  assert.ok(!outside(shrub(7.1,.2)));
  assert.ok(!outside({...bush,animal:bird.animal}));
  assert.ok(!outside({...bush,species:{id:'white-throated-tyrannulet'}}));
  assert.ok(!outside(bush,{...exposure,amount:.61}));
  assert.ok(!outside(bush,{...exposure,id:{}}),'do not borrow a previous reading');
  assert.ok(!outside(bush,null),'no depth pass');
  assert.ok(!outside(lichen,{...exposure,band:.4}),'a wider depth of field includes the bark');
});

test('preparing a live portrait compiles each visible object once at 1 × 1 without reparenting',()=>{
  const scene=new Scene(),parent=new Group(),first=new Mesh(),second=new Mesh(),hidden=new Mesh();
  parent.add(first,second,hidden);scene.add(parent);
  const list={opaque:[{object:first},{object:first}],transmissive:[],transparent:[{object:second}]};
  const previous={name:'prior'};
  let target=previous,parallel=false,compiles=0;
  const renderer={
    domElement:{width:390,height:844},capabilities:{maxSamples:4},
    extensions:{has:name=>name==='EXT_color_buffer_float'||parallel},
    renderLists:{get:(source,depth)=>{assert.equal(source,scene);assert.equal(depth,0);return list;}},
    getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},
    compile(batch,lens,source){
      compiles++;
      assert.equal(lens,camera);assert.equal(source,scene);
      assert.deepEqual([target.width,target.height,target.samples],[1,1,4]);
      assert.ok(target.depthTexture);
      assert.deepEqual(batch.children,compiles===1?[first]:[second]);
      assert.equal(first.parent,parent);
    },
  };
  const optics=createHabitatOptics(renderer);
  optics.prepare(scene,camera);
  assert.equal(compiles,0);
  parallel=true;
  optics.prepare(scene,camera);
  assert.equal(compiles,1);
  optics.prepare(scene,camera);
  optics.prepare(scene,camera);
  assert.equal(compiles,2);
  assert.equal(target,previous);
  assert.deepEqual(parent.children,[first,second,hidden]);
  optics.dispose();
  const retry=createHabitatOptics(renderer);
  renderer.compile=()=>{throw Error('interrupted');};
  assert.throws(()=>retry.prepare(scene,camera),/interrupted/);
  assert.equal(target,previous);
  retry.dispose();
  assert.equal(createHabitatOptics({isSoftwareRenderer:true}),undefined);
});

test('a rapid turn releases the old subject without sweeping through intermediate depths',()=>{
  const v=aim();
  step(v);
  v.examined.subject=subject(18);
  const old=step(v,1,384);
  assert.equal(old.focus,10);
  assert.ok(old.amount>.5&&old.amount<.95);
  for(let t=400;t<1160;t+=16){
    const p=step(v,1,t);
    if(p)assert.ok(p.focus===10||p.focus===18);
  }
  assert.equal(v.plane.focus,18);
  assert.ok(v.plane.amount>.98);
  v.examined.subject.center.x=12;
  assert.equal(step(v,28,1160),null);
});

test('a guided crop can retain an outer blossom with the bush centre outside the frame',()=>{
  const c=new PerspectiveCamera(2,1.6,.03,120);
  c.position.set(43,10,-29);c.updateMatrixWorld();
  const flowers=[new Vector3(.37,.15,.4),new Vector3(.404,.13,-.25)];
  const bush={matrixWorld:new Matrix4().makeTranslation(42.6,9.87,-31.4),
    geometry:{userData:{organs:{Flowers:flowers}}}};
  const v={...aim(24),studyId:'plant:fuchsia-vulcanica',track:()=>{},trackedAnimal:bush};
  const distance=patch=>flowerDistance({...v,...patch},c,new Vector3());
  assert.ok(Math.abs(distance({})-2.65)<1e-5);
  assert.ok(Math.abs(distance({marked:bush,focusPoint:new Vector3()})-2.65)<1e-5);
  bush.visible=false;
  assert.ok(Math.abs(distance({})-2.65)<1e-5);
  for(const patch of [{zoom:2},{marked:{}},{focusPoint:new Vector3()},{track:null},
    {studyId:'unknown'},{trackedAnimal:{}}])assert.equal(distance(patch),0);
  c.rotation.y=.18;c.updateMatrixWorld();
  assert.equal(distance({}),0);
});

test('a full train can put its flower near a corner and a pan releases it',()=>{
  const c=new PerspectiveCamera(14,1.6,.03,120);
  c.updateMatrixWorld();
  const flower=new Vector3(.094,.091,-.961);
  const bush={matrixWorld:new Matrix4(),geometry:{userData:{organs:{Flowers:[flower]}}}};
  const v={...aim(4.12),studyId:'plant:ribes-lehmannii',track:()=>{},trackedAnimal:bush};
  const scratch=new Vector3();
  assert.equal(flowerDistance(v,c,scratch),.961);
  flower.y=.116;
  assert.equal(flowerDistance(v,c,scratch),0);
});
