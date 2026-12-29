import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3} from '../vendor/three.module.js';
import {SPECIES,createBird,neutralPose} from '../js/birds.js';

const hummers=Object.keys(SPECIES).filter(k=>SPECIES[k].blurWings);

test('individual flight feathers keep distinct roots and flex beyond the wrist',()=>{
  assert.equal(hummers.length,24);
  for(const id of hummers){
    const bird=createBird(id);
    for(const side of ['Right wing','Left wing']){
      const wing=bird.group.getObjectByName(side);
      const hand=wing.getObjectByName('Outer wing'),arm=wing.getObjectByName('Inner wing');
      for(const [mesh,count] of [[hand,10],[arm,6]]){
        const g=mesh.geometry;
        assert.equal(g.userData.shafts.length,count);
        assert.equal(g.attributes.position.count,g.attributes.vane.count);
        assert.ok(g.attributes.normal.array.every(Number.isFinite));
        assert.ok(mesh.material.depthWrite);
      }
      const [forward,reverse]=hand.geometry.morphAttributes.position;
      for(let i=0;i<5;i++){
        assert.equal(forward.getY(i),0);
        assert.ok(Math.abs(reverse.getZ(i))<1e-8);
      }
      const i=hand.geometry.userData.shafts.at(-1)+5*7+2;
      assert.ok(forward.getY(i)>.001 && reverse.getY(i)<-.001,id);
    }
  }
});

test('both hands clear the midline on the backstroke and the face on the forward stroke',()=>{
  const local=new Vector3(),point=new Vector3(),toFace=new Matrix4();
  for(const id of hummers){
    const bird=createBird(id);
    const {head:{r,up,forward}}=bird.profile;
    const head=bird.group.getObjectByName('Head');
    const hand=bird.group.getObjectByName('Right wing').getObjectByName('Outer wing');
    for(let i=0;i<96;i++){
      const wingPhase=i*Math.PI/48;
      bird.apply({...neutralPose(),bodyPitch:.85,headPitch:.165,hover:1,fold:0,legTuck:.7,wingPhase});
      bird.group.updateMatrixWorld(true);
      toFace.copy(head.matrixWorld).invert().multiply(hand.matrixWorld);
      for(let k=0;k<hand.geometry.attributes.position.count;k++){
        hand.getVertexPosition(k,local);
        point.copy(local).applyMatrix4(hand.matrixWorld);
        assert.ok(point.x>0,id+' primary crossed at '+i);
        point.copy(local).applyMatrix4(toFace);
        const radius=Math.hypot(point.x/.925,point.y-up,(point.z+forward)/1.1);
        assert.ok(radius>r,id+' hand reached face at '+i);
      }
    }
  }
});

test('trainbearer feathers remain separate at the tip, spread from fixed roots and show their upper faces',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(const id of ['green-tailed-trainbearer','black-tailed-trainbearer'])for(const form of [0,1]){
    const bird=createBird(id,form);
    const tail=bird.group.getObjectByName('Tail').children[0];
    const {index,attributes:g}=tail.geometry;
    const p=g.position;
    assert.equal(g.underwing.count,p.count);
    assert.equal(g.uv.count,p.count);
    for(const spread of [0,.5,1])for(const pitch of [-.28,.29]){
      bird.apply({...neutralPose(),tailSpread:spread,tailPitch:pitch});
      for(let i=0;i<index.count;i+=3){
        tail.getVertexPosition(index.getX(i),a);
        tail.getVertexPosition(index.getX(i+1),b);
        tail.getVertexPosition(index.getX(i+2),c);
        assert.ok(b.sub(a).cross(c.sub(a)).y>0,id+' vane inversion at '+i);
      }
      let roots=0,ends=0;
      for(let i=0;i<p.count;i++)if(!p.getZ(i)){
        tail.getVertexPosition(i,a);
        assert.equal(a.distanceToSquared(b.fromBufferAttribute(p,i)),0);
        roots++;
      }else if(p.getZ(i)>.995*bird.profile.tail.length){
        tail.getVertexPosition(i,a);
        assert.ok(Math.abs(a.x)>.003);
        ends++;
      }
      assert.equal(roots,5*10);assert.equal(ends,5*2);
    }
  }
});
