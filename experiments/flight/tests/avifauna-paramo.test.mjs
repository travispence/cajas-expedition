import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../vendor/three.module.js';
import { createBird, GUIDE_IDS, neutralPose, SPECIES } from '../js/birds.js';
import profiles from '../js/avifauna/paramo.js';

const ids = Object.keys(profiles());
const entries = ids.map(id => [id,SPECIES[id]]);

test('the 46 páramo and understory birds each have their own notebook ID and ETAPA row', () => {
  const rows = [[68,91],[93,103],[110,113],[136,138],[140,143]]
    .flatMap(([a,b]) => Array.from({length:b-a+1},(_,i) => i+a));
  assert.deepEqual(entries.map(([,sp]) => sp.guide), rows);
  assert.equal(new Set(entries.map(([,sp]) => sp.latin)).size, 46);
  for (const [id,sp] of entries) {
    assert.equal(GUIDE_IDS[sp.guide],id);
    assert.ok(sp.name && sp.local && sp.notes,id);
    assert.ok(sp.brain === 'percher' || sp.brain === 'ground',id);
    assert.ok(sp.stride > 0 && sp.walkSpeed > 0 && sp.wingbeat > 0,id);
  }
  assert.equal(GUIDE_IDS[67],'cinclodes');
  assert.equal(GUIDE_IDS[139],'finch');
  assert.equal(SPECIES['tawny-antpitta'].zone,'grass');
  assert.equal(SPECIES['chestnut-bellied-chat-tyrant'].zone,'stream');
  assert.equal(SPECIES['white-throated-tyrannulet'].zone,'polylepis');
});

function dimensions(bird, pose) {
  bird.apply({...neutralPose(), ...pose});
  bird.group.updateMatrixWorld(true);
  const min = new Vector3(Infinity,Infinity,Infinity);
  const max = new Vector3(-Infinity,-Infinity,-Infinity);
  const point = new Vector3();
  let triangles = 0;
  const parts = new Set();
  bird.group.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    parts.add(mesh.name);
    const {position,normal,color} = mesh.geometry.attributes;
    assert.ok(color.array.every(Number.isFinite) && normal.array.every(Number.isFinite),bird.species);
    triangles += mesh.geometry.index.count/3;
    for (let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      min.min(point);
      max.max(point);
    }
  });
  return {width:max.x-min.x,length:max.z-min.z,feet:min.y,triangles,parts};
}

test('perched birds have ground contact, then expose the flight feathers at guide scale', () => {
  for (const [id,sp] of entries) {
    for (let variant=0; variant<(sp.variants?.length ?? 1); variant++) {
      const bird = createBird(id,variant);
      const standing = dimensions(bird,{bodyPitch:sp.stance});
      assert.ok(Math.abs(standing.feet)<.001,id+' foot height '+standing.feet);
      assert.ok(standing.parts.has('Folded wings') && !standing.parts.has('Outer wing'),id);
      assert.ok(standing.triangles<5000,id+' triangles '+standing.triangles);
      const flying = dimensions(bird,{fold:0,legTuck:1,tailSpread:.4});
      assert.ok(flying.parts.has('Outer wing') && !flying.parts.has('Folded wings'),id);
      assert.ok(flying.width>standing.width*2,id);
      assert.ok(Math.abs(flying.length-sp.length)<.001,id+' length '+flying.length);
    }
  }
});

test('the pilot birds are recognizable by shape and the three seedeaters have separate plumages', () => {
  const antpitta = SPECIES['tawny-antpitta'];
  const spinetail = SPECIES['andean-tit-spinetail'];
  const stout = SPECIES['stout-billed-cinclodes'];
  assert.ok(antpitta.legHeight > spinetail.legHeight * 1.8);
  assert.ok(spinetail.tail.length > antpitta.tail.length * 4);
  assert.ok(stout.beak.curve > 0 && stout.beak.r > SPECIES.cinclodes.beak.r);
  for (const row of [136,137,138]) {
    const id = GUIDE_IDS[row];
    const male = createBird(id,0), female = createBird(id,1);
    assert.equal(female.species,male.species);
    assert.notEqual(male.profile.bodyColor(0,1,0).getHex(),female.profile.bodyColor(0,1,0).getHex());
    assert.notEqual(male.profile.beak.color,female.profile.beak.color);
  }
});
