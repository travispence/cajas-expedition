import test from 'node:test';
import assert from 'node:assert/strict';
import { LoadingManager, Scene } from '../vendor/three.module.js';
import { parseLocalModel, previewClips } from '../js/fauna/local-model.js';
import { createFauna } from '../js/fauna/fauna.js';

test('a local glTF maps embedded buffers to temporary object URLs scoped to one import', async () => {
  const file = new Blob(['local fixture']);
  const manager = new LoadingManager();
  let url;
  const loader = {
    manager,
    async parseAsync(bytes, path) {
      assert.equal(path, '');
      assert.equal(new TextDecoder().decode(bytes), 'local fixture');
      const data = 'data:application/octet-stream;base64,AQID';
      url = manager.resolveURL(data);
      assert.match(url, /^blob:/);
      assert.equal(manager.resolveURL(data), url);
      assert.deepEqual([...new Uint8Array(await (await fetch(url)).arrayBuffer())], [1, 2, 3]);
      assert.throws(() => manager.resolveURL('horse.bin'), /self-contained/);
      return 'parsed';
    },
  };
  assert.equal(await parseLocalModel(loader, file), 'parsed');
  await assert.rejects(fetch(url));
});

test('a failed preview releases its resources without changing the regular asset loader', async () => {
  const manager = new LoadingManager(), normal = new LoadingManager();
  let url;
  await assert.rejects(parseLocalModel({
    manager,
    async parseAsync() {
      url = manager.resolveURL('data:image/png;base64,AQID');
      throw new Error('Incomplete model');
    },
  }, new Blob(['invalid'])), /Incomplete/);
  await assert.rejects(fetch(url));
  assert.equal(normal.resolveURL('horse.bin'), 'horse.bin');
});

test('name matching distinguishes slow walking and does not fabricate missing clips', () => {
  const result = previewClips(['Idle', 'WalkSlow', 'Walk', 'Gallop'].map(name => ({ name })));
  assert.deepEqual(result.clips, { idle: 'Idle', walk: 'Walk', walkSlow: 'WalkSlow', run: 'Gallop' });
  assert.equal(result.clipSpeeds.WalkSlow, .5);
  assert.equal(result.clipSpeeds.Gallop, 3);
});

test('a disturbed bear releases the only food source for a different bear', async t => {
  const world = { width: 600, depth: 600, sampleHeight: () => 0, sampleWater: () => false };
  const manifest = { bear: { default: 'test', providers: { test: { type: 'articulated', shape: 'bear' } } } };
  const fauna = createFauna(new Scene(), world, { manifest, roster: false });
  t.after(() => fauna.dispose());
  const plant = fauna.food.add(40, 20);
  const { animal: first } = await fauna.spawn('bear', { x: 40, z: 24, wait: true });
  const { animal: second } = await fauna.spawn('bear', { x: 40, z: 16, wait: true });
  assert(fauna.request(first, 'feed'));
  assert.equal(plant.reservedBy, first.id);
  assert.equal(fauna.request(second, 'feed'), false);
  fauna.disturb(first);
  assert.equal(first.state, 'alert');
  assert(!plant.reservedBy);
  assert(fauna.request(second, 'feed'));
  assert.equal(plant.reservedBy, second.id);
});

test('a swimmer can move on flat lake terrain without leaving the water', async t => {
  const world = {
    width: 600, depth: 600, sampleHeight: () => 917,
    sampleWater: (x, z) => Math.hypot(x, z) < 48,
    sampleWaterLevel(x, z) { return this.sampleWater(x, z) ? 917 : undefined; },
  };
  const fauna = createFauna(new Scene(), world, { manifest: {}, roster: false });
  t.after(() => fauna.dispose());
  const { animal } = await fauna.spawn('fish', { x: 0, z: 0, wait: true });
  assert.equal(animal.providerId, 'procedural', animal.loadError);
  assert.match(fauna.watch.describe(animal).activity, /water/);
  assert(fauna.watch.behaviours(animal).some(b => b.label === 'Swim'));
  assert(fauna.request(animal, 'walk'));
  animal.manual.target = { x: 12, z: 0 };
  const camera = fauna.watch.viewing(animal);
  for (let i = 0; i < 180; i++) {
    fauna.update(1 / 30, {});
    assert(world.sampleWater(animal.x, animal.z));
    assert(animal.y <= 917);
    assert(Math.abs(animal.y + camera.height - 917.04) < .001);
  }
  assert(Math.hypot(animal.x, animal.z) > 1);
  assert(animal.y < 917);
  assert.equal(animal.visual.position.y + animal.visual.object.position.y, 917);
  assert.equal(world.sampleHeight(0, 0), 917);
});
