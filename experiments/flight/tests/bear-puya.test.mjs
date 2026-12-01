import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Scene } from '../vendor/three.module.js';
import { createFauna } from '../js/fauna/fauna.js';
import { createPuya } from '../js/fauna/bear-puya/puya.js';
import { startMeal } from '../js/fauna/bear-puya/field.js';

test('the game bear breaks a flowering puya, takes six bites and leaves the rooted plant and scraps', async t => {
  const base = new URL('../data/fauna/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('models.json', base), 'utf8'));
  const config = manifest.bear.providers[manifest.bear.default];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(String(url), new URL(config.baked, base).href);
    return new Response(await readFile(new URL(url)));
  });
  const world = { width: 600, depth: 600, sampleHeight: () => 0, sampleWater: () => false };
  const fauna = createFauna(new Scene(), world, { base, manifest, roster: false });
  t.after(() => fauna.dispose());
  const bytes = await readFile(new URL('models/puya-clava-herculis.glb', base));
  const flower = await createPuya({ buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), height: 1.35 });
  const plant = fauna.food.addFlower(40, 20, flower, startMeal);
  const { animal } = await fauna.spawn('bear', { x: 40, z: 24, wait: true });
  assert.equal(animal.visual.animal?.species.id, 'spectacled-bear');
  assert(fauna.request(animal, 'feed'));
  const phases = new Set();
  for (let frame = 0; frame < 2400 && !plant.scraps; frame++) {
    fauna.update(1 / 30, {});
    if (animal.meal) phases.add(animal.meal.state.phase);
  }
  assert.deepEqual([...phases], ['approach', 'inspect', 'grasp', 'bend', 'break', 'lift', 'sit', 'eat', 'finish']);
  assert.equal(plant.food, 0);
  assert.equal(plant.reservedBy, null);
  assert.equal(flower.lower.parent, flower.root);
  assert.equal(flower.top.visible, false);
  assert.deepEqual(plant.scraps.diagnostics().emittedBites, [0, 1, 2, 3, 4, 5]);
  await fauna.reset();
  assert.equal(flower.top.parent, flower.root);
  assert.equal(flower.top.visible, true);
  assert.equal(plant.scraps, null);
  assert.equal(plant.food, 1);
});
