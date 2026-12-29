import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Scene, Vector3 } from '../vendor/three.module.js';
import { SPECIES, createBird, neutralPose } from '../js/birds.js';

function pose(bird, values = {}) {
  bird.apply({...neutralPose(), ...values});
  bird.group.updateMatrixWorld(true);
}
const vertex=(mesh,index)=>mesh.localToWorld(mesh.getVertexPosition(index,new Vector3()));

test('plumage variation shares the rig and keeps the bill anchor and feet fixed',()=>{
  const id='sword-billed-hummingbird';
  const flock=[29,29,314].map(seed=>createBird(id,0,undefined,seed));
  const torsos=flock.map(bird=>{
    pose(bird,{bodyPitch:.85,hover:1,fold:0,headPitch:.9275});
    return bird.group.getObjectByName('Body').children[0];
  });
  const v=t=>vertex(t,6*25+12);
  assert.ok(torsos[0].geometry===torsos[2].geometry);
  assert.ok(torsos[0].material===torsos[2].material);
  assert.ok(v(torsos[0]).distanceTo(v(torsos[1]))<1e-8);
  assert.ok(v(torsos[0]).distanceTo(v(torsos[2]))>.0003);
  const faces=flock.map(b=>b.group.getObjectByName('Head').matrixWorld);
  assert.ok(faces[0].equals(faces[2]));
  for(const bird of flock){
    pose(bird,{bodyPitch:bird.profile.stance,crouch:.53});
    const foot=new Box3().setFromObject(bird.group.getObjectByName('Leg'),true);
    assert.ok(Math.abs(foot.min.y)<.0001);
  }
});

test('matching wrist vertices follow the changing hand through flapping and hovering',()=>{
  for(const id of ['sword-billed-hummingbird','mountain-toucan','variable-hawk','chestnut-crowned-antpitta']){
    const bird=createBird(id);
    for(const wingPhase of [0,.9,1.57,3.3,4.72]){
      for(const fold of [0,.47,.78]){
        const h=bird.profile.blurWings?1:0;
        pose(bird,{wingPhase,fold,flapAmp:.8,bodyPitch:h ? .85:.14,hover:h});
        for(const name of ['Left wing','Right wing']){
          const wing=bird.group.getObjectByName(name);
          const arm=wing.getObjectByName('Inner wing');
          const hand=wing.getObjectByName('Outer wing');
          // The leading patch has seven bays and five chord stations.
          const step=bird.profile.primaries??1;
          for(let j=0;j<5;j++){
            const gap=vertex(arm,35+j).distanceTo(vertex(hand,j*step));
            assert.ok(gap<.00001,id+' wrist gap '+gap);
          }
        }
      }
    }
  }
});

test('the perch bends claws while the bill and torso stay put',()=>{
  const bird=createBird('mountain-toucan');
  const legs=bird.group.children.filter(p=>p.name==='Leg');
  pose(bird,{bodyPitch:.4,crouch:.24});
  const head=bird.group.getObjectByName('Head'),rest=head.matrixWorld.clone();
  for(const leg of legs)assert.ok(Math.abs(new Box3().setFromObject(leg,true).min.y)<.0001);
  pose(bird,{bodyPitch:.4,crouch:.24,perch:1});
  for(const leg of legs){
    const y=new Box3().setFromObject(leg,true).min.y;
    assert.ok(y<-.005&&y>-.017,'curved claw tip '+y);
  }
  assert.ok(rest.equals(head.matrixWorld));
});

test('one foot supports a walker while the other clears the ground',()=>{
  for(const id of ['lapwing','cinclodes','caracara','bairds-sandpiper']){
    const bird=createBird(id),s=SPECIES[id];
    const legs=bird.group.children.filter(p=>p.name==='Leg');
    let mark;
    for(let i=0;i<20;i++){
      const t=i*Math.PI/10;
      pose(bird,{bodyPitch:s.stance,legSwing:.55,legPhase:t,bodyLift:Math.abs(Math.sin(t))*s.length*.025});
      const [low,high]=legs.map(leg=>new Box3().setFromObject(leg,true).min.y).sort((a,b)=>a-b);
      assert.ok(Math.abs(low)<.0003,id+' support '+low);
      if(i%10===0)assert.ok(high>s.legHeight*.17,id+' clearance '+high);
      if(i>=5&&i<=15){
        // Ground advances by a full stride throughout stance. The ankle
        // should travel backwards exactly that far in the moving frame.
        const foot=legs[0].children[0];
        const pad=vertex(foot,foot.geometry.attributes.position.count-1);
        const relative=pad.z-(i-5)*s.stride/10;
        mark??=relative;
        assert.ok(Math.abs(mark-relative)<.00005,id+' stance slipped '+(relative-mark));
      }
    }
  }
});

test('removing one member releases its joint textures without disposing flock assets',()=>{
  const a=createBird('mountain-toucan'),b=createBird('mountain-toucan');
  const scene=new Scene();
  scene.add(a.group,b.group);
  const jointMeshes=[];
  a.group.traverse(mesh=>{
    if(mesh.isSkinnedMesh){
      mesh.skeleton.computeBoneTexture();
      jointMeshes.push(mesh);
    }
  });
  assert.equal(jointMeshes.length,3);
  const torso=b.group.getObjectByName('Body').children[0];
  torso.skeleton.computeBoneTexture();
  scene.remove(a.group);
  for(const mesh of jointMeshes)assert.ok(mesh.skeleton.boneTexture===null);
  assert.ok(torso.skeleton.boneTexture);
  assert.ok(torso.geometry===jointMeshes[0].geometry);
  scene.remove(b.group);
});
