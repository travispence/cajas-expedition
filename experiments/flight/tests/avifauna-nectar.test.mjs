import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Scene, Vector3 } from '../vendor/three.module.js';
import { createNectarPlant, disposeNectarPlants } from '../js/avifauna/nectar.js';
import { createWildlife } from '../js/wildlife.js';
import { world } from '../js/bird-valley.js';

const woods = { elevation: 3170, forest: true };
const high = { elevation: 3760, scrub: true };

test('elevation constrains plant forms and a long bill favours the longer forest flower', () => {
  const types = habitat => new Set(Array.from({ length: 24 }, (_, i) =>
    createNectarPlant(i + 1, habitat).mesh.userData.nectarPlant));
  assert.deepEqual(types(woods), new Set(['oreocallis', 'fuchsia']));
  assert.deepEqual(types({ ...woods, kind: 'sword-billed-hummingbird' }), new Set(['fuchsia']));
  assert.deepEqual(types({ ...woods, bill: .031 }), new Set(['fuchsia']));
  assert.deepEqual(types(high), new Set(['brachyotum', 'ribes']));
  assert.deepEqual(types({ ...high, bill: .031 }), types(high));
});

test('each plant has one mesh, a twig surface underfoot, and reachable flowers with actual openings', () => {
  const seen = new Set();
  for (const habitat of [woods, high]) for (let i = 1; i <= 20; i++) {
    const { mesh, flowers, perch } = createNectarPlant(i, habitat);
    if (seen.has(mesh.geometry)) continue;
    seen.add(mesh.geometry);
    const { position, color, normal } = mesh.geometry.attributes;
    assert.ok(mesh.isMesh && !mesh.children.length && mesh.material.vertexColors);
    assert.ok(mesh.geometry.index.count / 3 < 4600);
    for (const array of [position, color, normal]) assert.ok(array.array.every(Number.isFinite));
    assert.ok(flowers.length >= 3);
    const vertices = Array.from({ length: position.count }, (_, k) => new Vector3().fromBufferAttribute(position, k));
    assert.ok(vertices.some(v => v.distanceTo(perch) < .00001));
    assert.ok(!vertices.some(v => v.y > perch.y + .001 && v.distanceTo(perch) < .07));
    for (const flower of flowers) {
      assert.ok(flower.y > .12 && Math.hypot(flower.x,flower.z) > .14);
      assert.ok(flower.distanceTo(perch) > .09);
      const rim = vertices.filter(v => v.distanceTo(flower) < .0085);
      assert.ok(rim.length >= 4);
      assert.ok(rim.every(v => v.distanceTo(flower) > .001));
      const outward = new Vector3(flower.x, 0, flower.z).normalize();
      outward.y = -.45;
      for (const yaw of [-.5, 0, .5]) {
        const path = outward.clone().normalize().applyAxisAngle(new Vector3(0, 1, 0), yaw);
        const ray = new Raycaster(flower, path, .0006, .135);
        assert.equal(ray.intersectObject(mesh).length, 0, mesh.name + ' blocked feeding path');
      }
    }
  }
  assert.equal(seen.size, 8);
});

test('geometry is shared while transforms, perches and targets remain local', () => {
  const first = createNectarPlant(3, woods), other = createNectarPlant(3, woods);
  assert.equal(first.mesh.geometry, other.mesh.geometry);
  assert.equal(first.mesh.material, other.mesh.material);
  first.mesh.position.set(10, 0, 3);
  first.mesh.localToWorld(first.flowers[0]);
  assert.ok(other.flowers[0].distanceTo(first.flowers[0]) > 9);
  assert.notEqual(first.perch, other.perch);
  assert.equal(other.mesh.position.length(), 0);
  disposeNectarPlants();
  const fresh = createNectarPlant(3, woods);
  assert.notEqual(fresh.mesh.geometry, other.mesh.geometry);
  assert.deepEqual(fresh.flowers, other.flowers);
});

test('wildlife starts on the twig, flies to a flower and uses the species bill offset', () => {
  for (const [kind, baseElevation] of [['sword-billed-hummingbird', 3170], ['blue-mantled-thornbill', 3790]]) {
    const wildlife = createWildlife(new Scene(), { ...world, baseElevation, perchesNear: () => [] },
      { autoPopulate: false, condors: false });
    try {
      wildlife.setCalm(true);
      const [bird] = wildlife.spawnGroup(kind, -60, 10, { r: 7, spots: [{ x: -60, z: 10 }] });
      assert.equal(bird.mode, 'perch');
      assert.equal(bird.perch, bird.home.shrubs[0].perch);
      const expected = kind === 'sword-billed-hummingbird' ? ['fuchsia'] : ['ribes', 'brachyotum'];
      assert.ok(bird.home.shrubs.every(s => expected.includes(s.mesh.userData.nectarPlant)));
      assert.ok(wildlife.trigger(bird, 'hover'));
      const target = bird.target;
      assert.ok(target.shrub.flowers.includes(target.flower));
      assert.ok(Math.abs(target.flower.y - target.y - bird.sp.probe.height) < 1e-6);
      const reach = Math.hypot(target.flower.x - target.x, target.flower.z - target.z);
      assert.ok(Math.abs(reach - bird.sp.probe.reach) < 1e-6);
      const ctx = { observer: { x: -50, y: 3, z: 12 }, camera: { position: new Vector3(-50, 3, 12) } };
      for (let i = 0; i < 200 && bird.mode !== 'hover'; i++) wildlife.update(.04, i * .04, ctx);
      assert.equal(bird.mode, 'hover');
      assert.ok(wildlife.trigger(bird, 'perch'));
    } finally {
      wildlife.dispose();
    }
  }
});
