import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from '../vendor/three.module.js';
import { GUIDE_IDS, SPECIES, createBird, neutralPose } from '../js/birds.js';

const range = (a,b) => Array.from({length:b-a+1}, (_,i) => a+i);
const rows = [...range(24,30), ...range(62,66), ...range(105,107), ...range(114,135),144,145];

test('woodland profiles use 39 distinct guide identities through the shared registry', () => {
  const names = new Set();
  for (const row of rows) {
    const id = GUIDE_IDS[row], sp = SPECIES[id];
    assert.equal(sp.guide,row);
    assert.ok(sp.local && sp.name && sp.latin && sp.notes, id);
    assert.ok(['forest','polylepis','grass','scrub'].includes(sp.zone), id);
    assert.ok(['ground','percher'].includes(sp.brain), id);
    names.add(sp.latin);
  }
  assert.equal(names.size,39);
  assert.equal(SPECIES[GUIDE_IDS[120]].latin,'Conirostrum binghami');
  assert.equal(SPECIES[GUIDE_IDS[121]].latin,'Xenodacnis petersi');
  assert.equal(SPECIES[GUIDE_IDS[120]].zone,'polylepis');
  assert.equal(SPECIES[GUIDE_IDS[121]].zone,'polylepis');
});

test('forest birds retain scale, foot contact, finite attributes and distinct plumages', () => {
  for (const row of rows) {
    const id = GUIDE_IDS[row], sp = SPECIES[id];
    let first;
    for (let i=0; i<(sp.variants?.length ?? 1); i++) {
      const bird = createBird(id,i);
      const box = new Box3().setFromObject(bird.group,true);
      assert.ok(Math.abs(box.max.z-box.min.z-sp.length) < .001, id+' axial length');
      bird.apply({...neutralPose(),bodyPitch:sp.stance,headYaw:.44});
      box.setFromObject(bird.group,true);
      assert.ok(Math.abs(box.min.y)<.001,id+' stance');
      let count = 0;
      const plumage = [];
      bird.group.traverse(obj => {
        if (!obj.isMesh) return;
        const {position,color,normal} = obj.geometry.attributes;
        assert.equal(position.count,color.count);
        for (const data of [position,color,normal]) assert.ok(data.array.every(Number.isFinite),id);
        plumage.push(color.array);
        count += obj.geometry.index.count / 3;
      });
      assert.ok(count<5000,id+' moving model');
      if (i) assert.notDeepEqual(plumage,first,id+' female variation');
      else first = plumage;
      bird.apply({...neutralPose(),fold:0, wingPhase:.5, flapAmp:.8, legTuck:1});
      assert.ok(bird.group.getObjectByName('Outer wing').visible,id);
      assert.ok(!bird.group.getObjectByName('Leg').visible,id);
    }
  }
});

test('the toucan has a multicolored blade and the flowerpiercer hook bends below the bill', () => {
  function bill(id) {
    const bird = createBird(id);
    const {head} = bird.profile;
    const {position,color} = bird.group.getObjectByName('Head').children[0].geometry.attributes;
    const samples = [];
    for(let i=0; i<position.count; i++) {
      const reach = (-position.getZ(i)-head.forward-.86*head.r)/bird.profile.beak.length;
      if (reach>.30) samples.push({reach, y:position.getY(i), r:color.getX(i), g:color.getY(i)});
    }
    return samples;
  }
  const toucan = bill('mountain-toucan');
  assert.ok(toucan.some(c => c.r>.7 && c.g<.08));
  assert.ok(toucan.some(c => c.r>.7 && c.g>.40));
  assert.ok(toucan.some(c => c.r<.05 && c.g<.05));
  for (const id of ['black-flowerpiercer','white-sided-flowerpiercer','masked-flowerpiercer']) {
    const samples = bill(id);
    const maxY = min => Math.max(...samples.filter(c=>c.reach>min).map(c=>c.y));
    assert.ok(maxY(.30)-maxY(.97)>SPECIES[id].beak.r,id);
  }
});
