import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera,Matrix4} from '../vendor/three.module.js';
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
