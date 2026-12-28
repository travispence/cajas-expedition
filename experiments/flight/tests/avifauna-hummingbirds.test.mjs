import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../vendor/three.module.js';
import { GUIDE_IDS, SPECIES, createBird, neutralPose } from '../js/birds.js';

const entries = Object.entries(SPECIES).filter(([, sp]) => sp.guide >= 38 && sp.guide <= 61);
const species = entries.map(([, sp]) => sp);

test('the original baroni and the 23 other ETAPA hummingbirds have separate identities', () => {
  assert.equal(SPECIES.metaltail.latin, 'Metallura baroni');
  assert.equal(GUIDE_IDS[57], 'metaltail');
  assert.equal(new Set([...species, SPECIES.metaltail].map(sp => sp.latin)).size, 24);
  assert.deepEqual(species.map(sp => sp.guide).sort((a,b) => a - b),
    Array.from({ length: 24 }, (_, i) => i + 38).filter(n => n !== 57));
  for (const [id, sp] of entries) {
    assert.equal(GUIDE_IDS[sp.guide], id);
    assert.equal(sp.zone, 'flowers', id);
    assert.equal(sp.brain, 'hummer', id);
    assert.ok(sp.name && sp.local && sp.notes, id);
    assert.ok(sp.length >= .065 && sp.length <= .24, id);
  }
});

function measure(bird) {
  bird.group.updateMatrixWorld(true);
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  const tip = new Vector3(0, 0, Infinity);
  const point = new Vector3();
  bird.group.traverse(node => {
    if (!node.isMesh) return;
    const { position, color } = node.geometry.attributes;
    assert.ok(color.array.every(Number.isFinite));
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      min.min(point);
      max.max(point);
      if (node.name === 'Head' && point.z < tip.z) tip.copy(point);
    }
  });
  return { length: max.z - min.z, tip };
}

test('every plumage keeps the intended scale and reaches the flower with its bill tip', () => {
  for (const [id, sp] of entries) {
    for (let i = 0; i < (sp.variants?.length ?? 1); i++) {
      const bird = createBird(id, i);
      const { length } = measure(bird);
      assert.ok(Math.abs(length - bird.profile.length) < .001, id + ' length ' + length);
      bird.apply({ ...neutralPose(), hover: 1, fold: 0, bodyPitch: .85, legTuck: .7, tailSpread: .5 });
      const { tip } = measure(bird);
      assert.ok(Math.abs(tip.y - sp.probe.height) < .001, id + ' vertical');
      const entry = -tip.z + .020 - sp.probe.reach;
      assert.ok(entry > .002 && entry < .004, id + ' entry ' + entry);
    }
  }
});

test('long bills, leg ornaments and tail streamers modify the actual meshes', () => {
  const mesh = (id, name, variant = 0) => {
    const bird = createBird(id, variant);
    return bird.group.getObjectByName(name).children[0].geometry;
  };
  const sword = SPECIES['sword-billed-hummingbird'];
  assert.ok(sword.beak.length > .09 && sword.probe.reach > .13);
  const puffs = mesh('glowing-puffleg', 'Leg').attributes;
  const bare = mesh('shining-sunbeam', 'Leg').attributes;
  assert.ok(puffs.position.count > bare.position.count);
  assert.ok(puffs.color.array.some(c => c === 1));
  for (const id of ['black-tailed-trainbearer', 'green-tailed-trainbearer']) {
    const long = mesh(id, 'Tail'), short = mesh(id, 'Tail', 1);
    long.computeBoundingBox();
    short.computeBoundingBox();
    assert.ok(long.boundingBox.max.z > 2 * short.boundingBox.max.z);
    assert.equal(long, mesh(id, 'Tail'));
  }
});
