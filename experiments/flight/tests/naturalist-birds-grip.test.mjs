import test from 'node:test';
import assert from 'node:assert/strict';
import {Triangle,Vector3} from '../vendor/three.module.js';
import {createBird,neutralPose} from '../js/birds.js';
import {makeValleyPlant} from '../js/llaviucu/flora.js';
import {valleySeed} from '../js/llaviucu/forest.js';

// The feeding slot is the first spur on each of the two stop trees. Its
// fruit is directly along local +X. Compare the claws to the actual
// triangles at both close distances, in the pose's -Z frame.
function wood(detail){
  const {geometry:g,perches:[p]}=makeValleyPlant('miconia',valleySeed({stop:true}),detail);
  g.translate(-p.x,-p.y,-p.z).rotateY(Math.PI/2);
  const near=[];
  for(let i=0;i<g.index.count;i+=3){
    const points=[0,1,2].map(j=>new Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(i+j)));
    if(points.some(v=>v.length()<.065))near.push(new Triangle(...points));
  }
  g.dispose();
  const q=new Vector3();
  return v=>near.reduce((gap,t)=>Math.min(gap,v.distanceTo(t.closestPointToPoint(v,q))),Infinity);
}

function feet(bird){
  return bird.group.children.filter(o=>o.name==='Leg').map(o=>o.children[0]);
}
function claws(mesh){
  return mesh.geometry.userData.claws.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
}

test('the staggered Miconia grip transfers weight without sliding through the pluck',()=>{
  const distances=[2,3].map(wood);
  for(const seed of [29,41703]){
    const bird=createBird('mountain-toucan',0,undefined,seed);
    let rest;
    for(const reach of [0,.25,.6,1,.6,0,-.18]){
      bird.apply({...neutralPose(),fold:1,perch:1,fruitPerch:1,
        bodyPitch:.46-.794*reach,crouch:.25+.25*Math.max(0,reach)});
      bird.group.updateMatrixWorld(true);
      const digits=feet(bird).flatMap(claws);
      assert.equal(digits.length,8);
      rest??=digits;
      for(const [index,point] of digits.entries()){
        assert.ok(point.distanceTo(rest[index])<1e-7,'toe drift during a bite');
        for(const distance of distances)assert.ok(distance(point)<.00095,'claw missed the feeding spur');
      }
    }
  }
});

test('the contact feet reuse both draws and release cleanly to the ordinary flight rig',()=>{
  const bird=createBird('mountain-toucan');
  const pair=feet(bird),[a,b]=pair;
  const normal=a.geometry,material=a.material;
  const original=pair.map(o=>o.parent.position.clone());
  const stance={...neutralPose(),perch:1,fold:1,bodyPitch:.46};
  bird.apply({...stance,fruitPerch:1});
  const grip=a.geometry;
  assert.equal(grip.attributes.uv.count,grip.attributes.position.count);
  assert.equal(a.material,b.material);
  assert.equal(a.parent.children.length,1);
  assert.equal(b.parent.children.length,1);
  assert.notEqual(grip,b.geometry);
  assert.notEqual(grip,normal);
  assert.equal(a.morphTargetInfluences[0],0);
  bird.apply({...stance,fruitPerch:1,bodyPitch:-.334});
  assert.equal(a.morphTargetInfluences[0],1);
  assert.deepEqual(feet(bird),pair);
  bird.apply(neutralPose());
  for(const [i,mesh] of pair.entries()){
    assert.equal(mesh.geometry,normal);
    assert.equal(mesh.material,material);
    assert.equal(mesh.position.length(),0);
    assert.ok(mesh.parent.position.distanceTo(original[i])<1e-7);
  }
  bird.apply({...stance,fruitPerch:1});
  assert.equal(a.geometry,grip);
});
