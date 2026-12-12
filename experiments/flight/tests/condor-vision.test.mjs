import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, MeshDepthMaterial, PerspectiveCamera, Scene, Vector3 } from '../vendor/three.module.js';
import { behindRidge, createCondorVision, visionSubjects } from '../js/condor-vision.js';
import { createWildlife } from '../js/wildlife.js';
import { world } from '../js/bird-valley.js';

test('vision follows live bird rigs, loaded animals and teals without revealing hidden subjects', () => {
  const scene = new Scene();
  const wildlife = createWildlife(scene, world, { autoPopulate: false, condors: false });
  const [bird] = wildlife.spawnGroup('cinclodes', 30, 14);
  const deer = { x: 0, y: 0, z: -4, visual: { object: new Group() }, profile: { body: 1 } };
  const teal = { center: new Vector3(1,0,-8), objects: [new Group()], radius: .5 };
  const fauna = { animals: [deer, { ...deer, providerId: 'placeholder' }, { ...deer, removed: true }] };
  const lagoon = { photoTargets: () => [teal] };
  const list = () => [...visionSubjects({ wildlife, fauna, lagoon })].flatMap(s => s.objects);
  for (const b of wildlife.birds) b.model.group.visible = b === bird;
  assert.deepEqual(list(), [bird.model.group, deer.visual.object, ...teal.objects]);
  bird.mode = 'under';
  deer.visual.object.visible = false;
  assert.deepEqual(list(), teal.objects);
  bird.mode = 'ground';
  wildlife.setEnabled(false);
  assert.deepEqual(list(), teal.objects);
  wildlife.dispose();
});

test('procedural coats follow the live body deformation and release the mask material with the rig', () => {
  const base = new Mesh();
  base.customDepthMaterial = new MeshDepthMaterial();
  base.customDepthMaterial.onBeforeCompile = shader => { shader.skinning = 'coat'; };
  const visual = { object: new Group(), animal: { render: { base } } };
  const fauna = { animals: [{ visual, x: 0, y: 0, z: -4, profile: { body: 1 } }] };
  const surface = () => visionSubjects({ fauna, lagoon: { photoTargets: () => [] } }).next().value.objects[0];
  const mask = surface();
  assert.equal(mask.geometry, base.geometry);
  assert.equal(mask.material.allowOverride, false);
  const shader = {};
  mask.material.onBeforeCompile(shader);
  assert.equal(shader.skinning, 'coat');
  base.matrixWorld.makeTranslation(14, 5, -3);
  assert.equal(surface(), mask);
  assert.deepEqual(mask.matrixWorld, base.matrixWorld);
  let disposed = false;
  mask.material.addEventListener('dispose', () => { disposed = true; });
  base.geometry.dispose();
  assert.equal(disposed, true);
});

test('near ground does not obscure a bird but an intervening ridge does', () => {
  const eye = new Vector3(0, 2, 0), bird = new Vector3(20, .2, 0);
  assert.equal(behindRidge(eye, bird, .2, () => 0), false);
  assert.equal(behindRidge(eye, bird, .2, x => x === 10 ? 5 : 0), true);
});

test('the mask pass uses current transforms without taking ownership of the model or renderer', () => {
  const old = [globalThis.innerWidth, globalThis.innerHeight];
  globalThis.innerWidth = 800;
  globalThis.innerHeight = 600;
  try {
    const camera = new PerspectiveCamera(60, 4/3, .5, 1000);
    const parent = new Group(), rig = new Group();
    parent.add(rig);
    const lagoon = { photoTargets: () => [{ objects: [rig], center: new Vector3(0,0,-15), radius: .12 }] };
    let target = null, mask;
    const renderer = {
      domElement: { width: 800, height: 600 }, autoClear: true, info: { autoReset: true },
      getRenderTarget: () => target, setRenderTarget(value) { target = value; },
      render(scene) {
        if (target) {
          mask = scene;
          assert.equal(mask.children[0], rig);
          assert.equal(mask.children[1].isPoints, true);
          assert.equal(mask.matrixWorldAutoUpdate, false);
        } else {
          assert.equal(this.autoClear, false);
          throw new Error('interrupted composite');
        }
      },
    };
    const draw = createCondorVision(renderer, { sampleHeight: () => -10 }, { lagoon });
    assert.throws(() => draw(camera), /interrupted composite/);
    assert.equal(rig.parent, parent);
    assert.equal(mask.children.length, 0);
    assert.equal(target, null);
    assert.equal(renderer.autoClear, true);
    assert.equal(renderer.info.autoReset, true);
  } finally {
    [globalThis.innerWidth, globalThis.innerHeight] = old;
  }
});
