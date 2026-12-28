import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from '../vendor/three.module.js';
import { GUIDE_IDS, SPECIES, createBird, neutralPose } from '../js/birds.js';
import { birdById, fitsRange } from '../js/avifauna/guide.js';

const rows = [7, 8, 9, 10, 11, 12, 14, 15, 16, 31, 32, 33, 34, 35, 36, 37, 109];

test('aerial birds and owls use one identity per guide entry, including changed names', () => {
  assert.equal(GUIDE_IDS[13], 'caracara');
  const taxa = rows.map(index => {
    const sp = SPECIES[GUIDE_IDS[index]];
    assert.equal(sp.guide, index);
    assert.ok(sp.local && sp.name && sp.notes && sp.latin);
    return sp.latin;
  });
  assert.equal(new Set(taxa).size, rows.length);
  assert.equal(SPECIES[GUIDE_IDS[32]].latin, 'Bubo nigrescens');
  assert.equal(SPECIES[GUIDE_IDS[12]].latin, 'Geranoaetus polyosoma');
  assert.deepEqual(rows.filter(i => SPECIES[GUIDE_IDS[i]].nocturnal), [31,32,34,35,36]);
});

test('Cajas site names, western forest and dusk constraints survive the guide lookup', () => {
  const fits = (id, elevation, x, dusk) =>
    fitsRange(birdById.get(id), { elevation, x }, { dusk });
  const hawk = birdById.get('variable-hawk');
  assert.ok(hawk.sites.some(site => site.includes('Toreadora')));
  assert.equal(fits(hawk.id, 3800, 2900, false), true);
  assert.equal(fits('white-throated-screech-owl', 3200, -2000, true), true);
  assert.equal(fits('white-throated-screech-owl', 3200, 2000, true), false);
  assert.equal(fits('white-throated-screech-owl', 3200, -2000, false), false);
  assert.equal(fits('andean-pygmy-owl', 3200, 2000, false), true);
  assert.equal(fits('rufous-bellied-nighthawk', 3200, -2000, true), false);
  assert.equal(fits('black-vulture', 3800, 2900, false), false);
});

function bounds(model, pose) {
  model.apply({ ...neutralPose(), ...pose });
  model.group.updateMatrixWorld(true);
  const box = new Box3(), point = new Vector3();
  model.group.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const { position, color, normal } = mesh.geometry.attributes;
    assert.equal(position.count, color.count);
    assert.equal(position.count, normal.count);
    assert.ok(normal.array.every(Number.isFinite));
    assert.ok(color.array.every(Number.isFinite));
    for (let k = 0; k < position.count; k++) {
      point.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld);
      box.expandByPoint(point);
    }
  });
  return box;
}

test('all 19 plumages retain their scale and touch the perch in a resting pose', () => {
  for (const row of rows) {
    const id = GUIDE_IDS[row], sp = SPECIES[id];
    for (let i = 0; i < (sp.variants?.length ?? 1); i++) {
      const bird = createBird(id, i);
      const open = bounds(bird, { fold: 0, hideLegs: 1, dihedral: 0 });
      const size = open.getSize(new Vector3());
      const span = 2 * (sp.halfSpan + sp.body[0] * .72);
      assert.ok(Math.abs(size.x / span - 1) < .025, id + ' wingspan');
      assert.ok(Math.abs(size.z / sp.length - 1) < .045, id + ' length');
      const resting = bounds(bird, { bodyPitch: sp.stance, tailPitch: sp.tailPitch || 0 });
      assert.ok(Math.abs(resting.min.y) < .001, id + ' foot height');
      assert.ok(resting.getSize(new Vector3()).x < .4 * span, id + ' tucked wings');
      assert.equal(bird.group.userData.species, id);
    }
  }
});

test('real meshes show the kite fork, striped hawk tail and two Variable Hawk plumages', () => {
  const geometry = (id, part, variant = 0) => createBird(id, variant).group.getObjectByName(part).children[0].geometry;
  const kite = geometry('swallow-tailed-kite', 'Tail').attributes.position;
  let center = 0, outer = 0;
  for (let i = 0; i < kite.count; i++) {
    if (Math.abs(kite.getX(i)) < .001) center = Math.max(center, kite.getZ(i));
    else outer = Math.max(outer, kite.getZ(i));
  }
  assert.ok(center < outer * .4);
  const tail = geometry('variable-hawk','Tail');
  const { position, color } = tail.attributes;
  const length = SPECIES['variable-hawk'].tail.length;
  const band = [];
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i)) > .001 || position.getZ(i) < .6 * length) continue;
    const dark = color.getX(i) < .1;
    if (band.at(-1) !== dark) band.push(dark);
  }
  assert.deepEqual(band, [false, true, false]);
  assert.equal(geometry('variable-hawk','Tail'), tail);
  assert.notDeepEqual(geometry('variable-hawk','Body',1).attributes.color.array,
    geometry('variable-hawk','Body').attributes.color.array);
});
