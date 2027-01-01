import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../vendor/three.module.js';
import { habitatCells, flowerOpenings, meadowInView } from '../js/vegetation/cells.js';
import { createViewBatches } from '../js/landscape-visibility.js';
import { createGroundLayers, extraShare, tuftLift } from '../js/vegetation/ground.js';

test('the meadow reuses sampled ground across negative coordinates and restores evicted patches exactly', () => {
  const sample = (ix, iz) =>
    (ix + iz) % 5 ? { x: (ix + 0.4) * 0.44, z: (iz + 0.37) * 0.44, key: ix + ',' + iz } : null;
  const grid = habitatCells({ name: 'Blades', spacing: 0.44, side: 6, limit: 96, sample });
  function read(x, z) {
    const keys = [];
    grid.visit(x, z, 9, p => keys.push(p.key));
    const reference = [];
    for (let i = Math.floor((x - 9) / 0.44); i <= (x + 9) / 0.44; i++)
      for (let j = Math.floor((z - 9) / 0.44); j <= (z + 9) / 0.44; j++) {
        const p = sample(i, j);
        if (p && (p.x - x) ** 2 + (p.z - z) ** 2 <= 81) reference.push(p.key);
      }
    assert.deepEqual(keys.sort(), reference.sort());
    return keys;
  }
  const first = read(-0.14, 3.3);
  const before = grid.stats();
  grid.warm(0.4, 4.2, 11, 3);
  assert.ok(grid.stats().built - before.built <= 3);
  read(0.4, 4.2);
  assert.ok(grid.stats().reused > first.length * 0.75);
  for (let i = 1; i < 9; i++) read(-100 * i, i * 26);
  assert.deepEqual(read(-0.14, 3.3), first);
  assert.ok(grid.stats().evicted > 0 && grid.stats().resident <= 96);
  grid.clear();
  assert.equal(grid.stats().roots, 0);
  assert.deepEqual(read(-0.14, 3.3), first);
});

test('filled terrain cells skip whole hidden blocks, preserve per-slot attributes and avoid stationary uploads', () => {
  const source = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 320);
  const camera = new T.PerspectiveCamera(67, 1, 0.1, 800),
    batches = createViewBatches();
  const kinds = new T.InstancedBufferAttribute(new Float32Array(320), 1);
  source.geometry.setAttribute('plantKind', kinds);
  for (let i = 0; i < 320; i++) {
    const block = i >> 5;
    source.setMatrixAt(i, new T.Matrix4().makeTranslation(block % 2 ? -250 : 0, 0, -16 - (i % 32)));
    source.setColorAt(i, new T.Color(i / 320, 0, 0));
    kinds.setX(i, i % 5);
  }
  const end = { value: 80 };
  const display = batches.add(source, { end, travel: 2 });
  function look(x) {
    camera.position.x = x;
    camera.updateMatrixWorld();
    batches.update(camera);
  }
  look(0);
  assert.equal(display.count, 160);
  assert.equal(batches.summary()[0].skipped, 160);
  const rev = display.instanceMatrix.version;
  look(0.4);
  look(2.15);
  assert.equal(display.instanceMatrix.version, rev);
  look(-250);
  assert.equal(display.count, 160);
  assert.equal(display.geometry.attributes.plantKind.getX(0), 2);
  assert.ok(Math.abs(display.instanceColor.getX(0) - 0.1) < 1e-6);
  end.value = 24;
  look(-250);
  assert.ok(display.count < 160);
  source.setColorAt(319, new T.Color(0.27, 0, 0));
  source.instanceColor.needsUpdate = true;
  look(-250);
  end.value = 80;
  look(-250);
  assert.ok(Math.abs(display.instanceColor.getX(159) - 0.27) < 1e-6);
  source.setMatrixAt(319, new T.Matrix4().makeTranslation(-235, 0, -45));
  source.instanceMatrix.needsUpdate = true;
  look(-250);
  assert.equal(display.instanceMatrix.array[159 * 16 + 12], -235);
});

import { createBrushContact } from '../js/brush-contact.js';
import { baseSettings, plantSettings, createPlantQuality } from '../js/vegetation/quality.js';
import { createGrassBlades } from '../js/vegetation/blades.js';

test('nearby wildlife presses the same vegetation as boots and leaves a recovering wake', () => {
  const brush = createBrushContact(),
    eye = new T.Vector3(0, 2, 0);
  const animal = { x: 1, y: 0, z: 1, profile: { body: 1.5, plan: 'quadruped' }, speed: 1, heading: 0 };
  brush.animals([animal], eye, 0.25);
  assert.ok(brush.compression(1, 0, 1) < 0.6);
  assert.equal(brush.compression(1, 5, 1), 1);
  assert.ok(brush.region.value.w);
  brush.animals([], eye, 0.05);
  assert.ok(brush.compression(1, 0, 1.45) < 0.8);
  brush.animals([], eye, 1);
  assert.equal(brush.compression(1, 0, 1.45), 1);
  for (const other of [
    { profile: { plan: 'flying', body: 1 } },
    { x: 42 },
    { removed: true },
    { staging: true },
    { providerId: 'placeholder' },
  ]) {
    brush.animals([{ ...animal, ...other }], eye, 0.25);
    assert.equal(brush.region.value.w, 0);
  }
  brush.animals([animal], eye, 0.25, true);
  assert.equal(brush.region.value.w, 0);
});
test('a dormant tablet does not shed detail at 30 Hz and fixed presets stay put', () => {
  const v = createPlantQuality(),
    baseline = v.current.density.meadow;
  for (let i = 0; i < 40; i++) v.adapt(30, 1);
  assert.equal(v.current.budget, 1);
  for (let i = 0; i < 4; i++) v.adapt(22, 1);
  assert.ok(v.current.budget > 0.9 && v.current.budget < 1);
  assert.equal(v.current.density.meadow, baseline);
  v.apply({ profile: 'photo', density: { flower: 0 } });
  const settings = v.settings();
  settings.density.flower = 1;
  v.follow('low');
  v.adapt(13, 10);
  assert.equal(v.current.name, 'photo');
  assert.equal(v.current.budget, 1);
  assert.equal(v.current.density.flower, 0);
  assert.deepEqual(plantSettings({ profile: 'constructor', density: { meadow: NaN } }), baseSettings());
});
test('grass, seed heads, rushes and ferns share a shader with finite indexed blades', () => {
  const keys = new Set();
  for (const form of ['meadow', 'fringe', 'tussock', 'fine', 'stand', 'short', 'rush', 'fern', 'thread', 'young']) {
    const { geometry, material } = createGrassBlades({ value: 0 }, { value: new T.Vector4() }, form);
    keys.add(material.customProgramCacheKey());
    assert.ok(geometry.attributes.color.normalized);
    const plume = geometry.attributes.plume;
    assert.equal(plume.count, geometry.attributes.position.count);
    if (form === 'fringe') {
      assert.equal(geometry.index.count, 112 * 3);
      assert.ok(plume.array.includes(0) && plume.array.includes(1));
      // All three vertices of a glume must follow the same ripening stem.
      const index = geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        assert.equal(plume.getX(index[i]), plume.getX(index[i + 1]));
        assert.equal(plume.getX(index[i]), plume.getX(index[i + 2]));
      }
    } else assert.ok(!plume.array.includes(1));
    const ends = geometry.userData.bladeEnds;
    assert.equal(ends[0], 0);
    assert.equal(ends.at(-1), geometry.index.count);
    assert.ok(ends.every((n, i) => n % 3 === 0 && (i === 0 || n > ends[i - 1])));
    assert.equal(geometry.index.count % 3, 0);
    assert.ok(geometry.index.array.every(i => i < geometry.attributes.position.count));
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  }
  assert.equal(keys.size, 1);
});

import { createPlantLead } from '../js/vegetation/cells.js';
import { packSward } from '../js/vegetation/hillside.js';
import { createWetlandFringe, createReedSites, createShoreReeds } from '../js/shore-reeds.js';
import { rootRank } from '../js/vegetation/quality.js';
import { createPlantCuts } from '../js/plant-cuts.js';
import { createLandscapePlants, fillTussocks, PLANT } from '../js/plant-art.js';

test('prefetch follows fast travel, turns and stops without shifting the actual planting coordinates', () => {
  const lead = createPlantLead(),
    eye = new T.Vector3(0, 8, 0);
  let plan;
  const grid = { warm: (...a) => (plan = a) };
  for (let i = 0; i < 30; i++) lead.update(eye.set(i * 3, 8, 0), 1 / 60);
  lead.warm(grid, 91, 4, 10);
  assert.deepEqual(plan, [97, 0, 91, 4]);
  for (let i = 0; i < 30; i++) lead.update(eye.set(87, 8, -i * 0.5), 1 / 60);
  lead.warm(grid, 91, 4, 10);
  assert.ok(plan[1] < eye.z - 6 && plan[0] < eye.x + 1);
  lead.update(eye.set(-980, 7, 9), 1 / 60);
  lead.warm(grid, 45, 3, 15);
  assert.deepEqual(plan, [-980, 9, 45, 3]);
  assert.equal(lead.reading().speed, 0);
  lead.update(eye.set(29, 4, -72), 0);
  assert.equal(lead.reading().speed, 0);
});

test('the distant sward occupies only the otherwise unused fourth channel of the existing tile', () => {
  const seed = new Uint8Array(4 * 128 ** 2).fill(87);
  const tile = packSward(seed.slice(), 128);
  assert.deepEqual(packSward(seed.slice(), 128), tile);
  const alpha = tile.filter((_, i) => i % 4 === 3);
  assert.ok(new Set(alpha).size > 128);
  assert.ok(tile.every((n, i) => i % 4 === 3 || n === 87));
  assert.equal(createLandscapePlants(false).ground(false).index.count, 33);
});

test('root thinning agrees across detail levels and preserves the stored positions of mixed species', () => {
  const v = createPlantQuality(),
    batches = createViewBatches(v.current);
  const camera = new T.PerspectiveCamera(67, 1, 0.1, 800);
  const source = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 50);
  const kinds = new T.InstancedBufferAttribute(new Uint8Array(50), 1);
  source.geometry.setAttribute('plantKind', kinds);
  for (let i = 0; i < 50; i++) {
    kinds.setX(i, i % 5);
    source.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, -8 - i));
  }
  const original = source.instanceMatrix.array.slice();
  const all = batches.add(source, { mixed: true }),
    copy = batches.add(source, { mixed: true });
  const shore = batches.add(source, { mixed: true, layer: 'shore' });
  const trees = batches.add(source, { layer: 'wood' });
  camera.updateMatrixWorld();
  v.apply({ profile: 'high', density: { tussock: 0, shrub: 0, puya: 0.47, wood: 0 } });
  batches.update(camera);
  assert.equal(trees.visible, false);
  assert.ok(all.count >= 10 && all.count < 20);
  assert.equal(all.count, copy.count);
  assert.equal(shore.count, all.count);
  assert.deepEqual(all.instanceMatrix.array, copy.instanceMatrix.array);
  assert.ok(all.geometry.attributes.plantKind.array instanceof Uint8Array);
  for (let i = 0; i < all.count; i++) {
    const kind = all.geometry.attributes.plantKind.getX(i);
    assert.ok(kind === PLANT.cushion || kind === PLANT.puya);
    if (kind === PLANT.puya) assert.ok(rootRank(0, all.instanceMatrix.array[i * 16 + 14]) < 0.47);
  }
  v.apply({ density: { shore: 0, puya: 0.2 } });
  batches.update(camera);
  assert.equal(shore.visible, false);
  v.apply({ method: 'original', density: { shore: 0.5, puya: 0.2 } });
  batches.update(camera);
  assert.ok(shore.visible && shore.count < all.count);
  for (let i = 0; i < shore.count; i++) {
    const kind = shore.geometry.attributes.plantKind.getX(i);
    assert.ok(rootRank(0, shore.instanceMatrix.array[i * 16 + 14]) < (kind === PLANT.puya ? 0.2 : 0.5));
  }
  v.apply(baseSettings());
  batches.update(camera);
  assert.equal(all.count, 50);
  assert.equal(trees.count, 50);
  assert.deepEqual(source.instanceMatrix.array, original);
});

test('growth at a single root only uploads that slot and the detail tuft can idle between steps', () => {
  const field = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 45);
  field.geometry.setAttribute('plantKind', new T.InstancedBufferAttribute(new Uint8Array(45), 1));
  for (let i = 0; i < 45; i++) field.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, i === 8 ? -1 : -10 - i));
  const cuts = createPlantCuts({ groundLayers: () => [[field]] });
  const batches = createViewBatches(),
    display = batches.add(field);
  const close = new T.InstancedMesh(field.geometry, field.material, 45);
  const camera = new T.PerspectiveCamera(65, 1, 0.1, 180);
  camera.updateMatrixWorld();
  batches.update(camera);
  display.instanceMatrix.clearUpdateRanges();
  field.instanceMatrix.clearUpdateRanges();
  const view = () => fillTussocks(close, [display], camera.position);
  view();
  const rev = close.instanceMatrix.version;
  view();
  assert.equal(close.instanceMatrix.version, rev);
  cuts.graze({ x: 0, y: 0, z: -1 });
  batches.update(camera);
  assert.deepEqual(display.instanceMatrix.updateRanges, [{ start: 8 * 16, count: 16 }]);
  view();
  assert.equal(close.instanceMatrix.version, rev + 1);
  assert.ok(display.instanceMatrix.array[8 * 16 + 5] < 0.5);
  cuts.update(70);
  batches.update(camera);
  assert.equal(display.instanceMatrix.array[8 * 16 + 5], 1);
});

test('a distant reed clump opens into six rooted sheaves within the original 18 triangles',()=>{
  const patch={x:0,y:4,z:-5,ux:1,uz:0,halfLength:5,halfWidth:1.6,seed:99,density:.6};
  const sites=createReedSites(()=>4);
  const stand=createShoreReeds(new T.Group(),{patches:[patch],patchesNear:()=>[patch]},sites,{value:0});
  stand.update(new T.Vector3(0,5,-3),'high',2200);
  const tile=stand.tileFor(patch),g=tile.geometry,{position,sheaf}=g.attributes;
  assert.equal(tile.count,sites(patch).length);
  assert.equal(position.count,54);
  assert.equal(sheaf.count,position.count);
  assert.equal(tile.material.side,T.DoubleSide);
  for(let i=0;i<position.count;i+=9){
    const tip=position.getY(i+8);
    assert.ok(tip>.49&&tip<1.15);
    assert.equal(position.getY(i),0);
    assert.equal(position.getY(i+1),0);
    for(let j=i;j<i+9;j++){
      assert.equal(sheaf.getZ(j),sheaf.getZ(i));
      assert.ok(Math.abs(sheaf.getY(j)*tip-position.getY(j))<1e-6);
    }
  }
  // The same root and yaw carry through the distance blend.
  const roots=[],m=new T.Matrix4(),x=new T.Vector3();
  const sample=(mesh,i)=>{
    mesh.getMatrixAt(i,m);
    const yaw=x.setFromMatrixColumn(m,0).normalize().toArray().map(v=>v.toFixed(5));
    return [m.elements[12],m.elements[13],m.elements[14],...yaw].join('/');
  };
  for(let i=0;i<tile.count;i++)roots.push(sample(tile,i));
  assert.equal(stand.nearMesh.count,roots.length);
  for(let i=0;i<stand.nearMesh.count;i++)assert.ok(roots.includes(sample(stand.nearMesh,i)));
  const shader={...T.ShaderLib.lambert,uniforms:{}};
  tile.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/reedPigment\(vSheaf\)/);
  assert.doesNotMatch(shader.fragmentShader,/sampler2D/);
});

test('emergent shoreline roots stay on the mapped water, keep the old perch and bind to cut recovery', () => {
  const patch = { x: 0, y: 4, z: -5, ux: 1, uz: 0, halfLength: 5, halfWidth: 1.6, seed: 99, density: 0.6 };
  const level = (x, z) => (x > 0 && z < 0 ? 4 : undefined),
    sites = createReedSites(level);
  const primary = structuredClone(sites(patch));
  const fringe = createWetlandFringe(level, sites);
  const plants = fringe(patch);
  assert.ok(plants.length > 3);
  assert.deepEqual(primary, sites(patch));
  assert.deepEqual(createWetlandFringe(level, sites)(patch), plants);
  assert.ok(plants.every(p => p.x >= 0.23 && p.z < -0.23 && p.y < 4 && p.height + p.y > 4));
  const q = createPlantQuality();
  q.apply({ profile: 'high' });
  const shore = createShoreReeds(
    new T.Group(),
    { patches: [patch], patchesNear: () => [patch] },
    sites,
    { value: 0 },
    undefined,
    undefined,
    { fringe, qualityState: q.current },
  );
  const eye = new T.Vector3(2, 5, -3);
  shore.update(eye, 'high', 2200);
  const count = shore.youngMesh.count;
  assert.ok(count > 1);
  const first = plants.find(p => p.rank < 3),
    a = shore.youngMesh.instanceMatrix.array;
  const initial = a[5];
  const cuts = createPlantCuts({ visitNearby: (p, fn) => fn(first, 'reed'), otherLayers: () => [shore.youngMesh] });
  assert.ok(cuts.trimReed(first));
  assert.ok(a[5] < initial * 0.4);
  q.apply({ method: 'original' });
  shore.update(eye, 'high', 2200);
  cuts.update(0.1);
  assert.equal(shore.youngMesh.count, 0);
  q.apply({ profile: 'high' });
  shore.update(eye, 'high', 2200);
  cuts.update(0.1);
  assert.equal(shore.youngMesh.count, count);
  assert.ok(a[5] < initial * 0.4);
  cuts.update(60);
  assert.equal(a[5], initial);
});

import { readFileSync } from 'node:fs';
import { woodlandDetail } from '../js/polylepis.js';
import { windAt } from '../js/landscape-weather.js';
import {
  describePlant,
  plantID,
  surveyView,
  triangles,
  rankedSquares,
  nearestSquare,
} from '../js/vegetation/survey.js';
import { frameStats, validView, surveyPath, surveyMeter } from '../js/vegetation/replay.js';
import { sanitizePreferences } from '../js/preferences.js';
import { sceneryQuality } from '../js/auto-quality.js';

test('all three Taller trees keep their original roots, UVs and faces, with fewer shadow faces', () => {
  const dir = new URL('../data/polylepis/', import.meta.url);
  const data = JSON.parse(readFileSync(new URL('trees.gltf', dir)));
  const raw = readFileSync(new URL(data.buffers[0].uri, dir));
  function attribute(index) {
    const a = data.accessors[index],
      v = data.bufferViews[a.bufferView];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const View = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    return new T.BufferAttribute(
      new View(raw.buffer, raw.byteOffset + (a.byteOffset ?? 0) + (v.byteOffset ?? 0), a.count * width),
      width,
    );
  }
  const trees = data.meshes.map(m => {
    const p = m.primitives[0],
      g = new T.BufferGeometry();
    for (const [key, id] of Object.entries(p.attributes)) {
      g.setAttribute(key === 'TEXCOORD_0' ? 'uv' : key.toLowerCase(), attribute(id));
    }
    g.setIndex(attribute(p.indices));
    return g;
  });
  assert.equal(trees.length, 6);
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  for (let t = 0; t < trees.length; t += 2) {
    const original = trees.slice(t, t + 2),
      shapes = woodlandDetail(original);
    for (const [i, shape] of shapes.entries()) {
      assert.notEqual(shape, original[i]);
      assert.ok(triangles(shape) > triangles(original[i]));
      const n = shape.attributes.position.count;
      for (const [key, a] of Object.entries(shape.attributes)) {
        assert.equal(a.count, n);
        assert.ok(a.array.every(Number.isFinite));
        if (original[i].attributes[key]) {
          const saved = original[i].attributes[key].array;
          assert.deepEqual(a.array.slice(0, saved.length), saved);
        }
      }
      assert.ok(shape.index.array.every(index => index < n));
      assert.ok(shape.userData.shadowCount > 0 && shape.userData.shadowCount < shape.index.count);
      const views = createViewBatches();
      const source = new T.InstancedMesh(original[i], new T.MeshBasicMaterial(), 1);
      source.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -6));
      const display = views.add(source, { shape, focus: { value: new T.Vector3() } });
      display.castShadow = true;
      views.update(camera);
      display.onBeforeShadow();
      assert.equal(display.count, 1);
      assert.equal(triangles(display.geometry) * 3, shape.userData.shadowCount);
      display.onAfterShadow();
      assert.equal(triangles(display.geometry), triangles(shape));
      assert.equal(display.count, 1);
    }
  }
});

test('fixed detail, graphics settings and local saved views are validated independently', () => {
  for (const [profile, geometry] of Object.entries({
    low: 'low',
    balanced: 'medium',
    high: 'high',
    ultra: 'high',
    photo: 'high',
  })) {
    const prefs = sanitizePreferences({ vegetationDetail: profile, waterDetail: 'photo' });
    assert.equal(prefs.vegetationDetail, profile);
    assert.equal(prefs.waterDetail, 'auto');
    assert.equal(sceneryQuality('low', prefs).vegetation, geometry);
  }
  const view = {
    name: 'Ridge',
    route: 'glide',
    position: 0.3,
    clock: 22,
    camera: { x: 43, y: 5, z: -1, yaw: 1, pitch: 0, near: 0.15, fov: 65 },
    sky: { time: 0.1, hour: 15.4, origin: { x: 0, z: 10 }, front: 'auto' },
    light: 'living',
  };
  assert.ok(validView(view));
  for (const [key, value] of [
    ['route', 'secret'],
    ['position', -1],
    ['camera', { ...view.camera, y: NaN }],
    ['sky', { ...view.sky, time: Infinity }],
    ['light', 'custom'],
  ])
    assert.ok(!validView({ ...view, [key]: value }));
});

test('survey rails repeat the exact straight passes and keep the camera above the local ground', () => {
  const world = { sampleBase: (x, z) => 225 + x / 100 - z / 100, sampleHeight: () => 43 };
  for (const [route, speed] of Object.entries({ sprint: 49.5, glide: 120, boost: 300, top: 450 })) {
    const path = surveyPath(route, world, {}, {}),
      a = path.pose(0),
      b = path.pose(1);
    assert.equal(path.speed, speed);
    assert.equal(path.duration, route === 'top' ? 2 : 3);
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - speed * path.duration) < 1e-8);
    assert.equal(b.yaw, a.yaw);
    const mid = path.pose(0.5, true);
    assert.equal(mid.y, route === 'sprint' ? 44.64 : world.sampleBase(mid.x, mid.z) + (route === 'glide' ? 19 : 71));
    if (route === 'top') {
      const boost = surveyPath('boost', world, {}, {});
      for (const t of [0, 0.15, 0.5, 0.75, 1]) assert.deepEqual(path.pose(t), boost.pose(t));
    }
  }
});

test('the survey distinguishes two submitted passes from a single rooted plant and does not edit growth', () => {
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const parent = new T.Group();
  for (const n of ['Seed heads', 'Blades']) {
    const m = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 1);
    m.name = n;
    m.userData.vegetationLayer = 'meadow';
    m.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -6));
    parent.add(m);
  }
  const world = {
    vegetationGroup: parent,
    vegetation: { habitat: () => ({ moisture: 0.32, canopy: 0, exposure: 1, elevation: 3800, slope: 21 }) },
    plantCuts: { at: () => ({ scale: 0.25, grazed: true }) },
  };
  const view = surveyView(world, camera, {
    focus: { x: 320, y: 320, width: 640, height: 640, right: 500, bottom: 640 },
    plan: true,
  });
  assert.equal(view.picks.length, 1);
  assert.equal(view.picks[0].id, plantID(0, -6));
  assert.equal(view.entries, 2);
  assert.equal(view.faces, 24);
  assert.equal([...view.tiles.values()][0].faces, 24);
  assert.match(describePlant(world, view.picks[0], false).rows[0][1], /Grazed.*25%/);
  const facts = () => Object.fromEntries(describePlant(world, view.picks[0], false).rows);
  assert.equal(facts()['Site moisture'], 'Damp');
  assert.equal(facts()['Wind shelter'], 'Open ground');
  assert.equal(facts()['Rain wetness'], undefined);
  world.vegetation.habitat = () => ({ moisture: 0.09, canopy: 0.94, exposure: 1, elevation: 3800, slope: 21 });
  world.livingSky = { wetness: 0.91 };
  assert.equal(facts()['Site moisture'], 'Dry');
  assert.equal(facts()['Wind shelter'], '57% less sway');
  assert.equal(facts()['Rain wetness'], '91%');
  world.livingSky.wetness = 0.28;
  assert.equal(facts()['Rain wetness'], '28%');
  const shelter = windAt(23, -47, 5, 1, 1),
    open = windAt(23, -47, 5, 1, 0);
  assert.ok(Math.abs(shelter.x / open.x - 0.39) < 1e-6);
});

test('recordings omit lost GPU queries and compute the 1% low from the slowest frames', () => {
  const frames = Array.from({ length: 200 }, () => ({ cpu: 3, interval: 10 }));
  frames[0].interval = 30;
  frames[1].interval = 50;
  frames[2].gpu = 5;
  const stats = frameStats(frames);
  assert.equal(stats.gpu, 5);
  assert.equal(stats.gpuSamples, 1);
  assert.equal(stats.low, 25);
  assert.equal(stats.p99, 10);
  const meter = surveyMeter({ isSoftwareRenderer: true });
  meter.begin(true);
  assert.equal(frameStats([meter.end(10)]).gpu, null);
  meter.dispose();
});

test('culling preserves each sedge’s four flood coefficients and refreshes independent changes', () => {
  const camera = new T.PerspectiveCamera(65, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const g = new T.BoxGeometry(),
    views = createViewBatches();
  const flow = new T.InstancedBufferAttribute(new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 4);
  g.setAttribute('bend', flow);
  const mesh = new T.InstancedMesh(g, new T.MeshBasicMaterial(), 3);
  for (const [i, x] of [100, 0, 0.5].entries()) mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, -5));
  const shown = views.add(mesh, { attribute: 'bend', end: { value: 24 } });
  views.update(camera);
  const bend = shown.geometry.attributes.bend;
  assert.equal(shown.count, 2);
  assert.notEqual(bend, flow);
  assert.deepEqual([...bend.array.slice(0, 8)], [5, 6, 7, 8, 9, 10, 11, 12]);
  flow.setXYZW(2, 13, 14, 15, 16);
  flow.needsUpdate = true;
  views.update(camera);
  assert.deepEqual([...bend.array.slice(4, 8)], [13, 14, 15, 16]);
});

test('a new stroke on a freshly streamed buffer keeps older cuts outside the stroke', () => {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 2);
  const cuts = createPlantCuts({ groundLayers: () => [[mesh, 'grass']] });
  const move = () => {
    for (const [i, x] of [0, 95].entries()) mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, -1));
    mesh.instanceMatrix.needsUpdate = true;
  };
  move();
  cuts.swing({ x: 0, y: 0, z: 0, heading: 0 }, true);
  assert.ok(mesh.instanceMatrix.array[5] < 0.3);
  assert.equal(mesh.instanceMatrix.array[21], 1);
  move();
  cuts.swing({ x: 95, y: 0, z: 0, heading: 0 }, true);
  assert.ok(mesh.instanceMatrix.array[5] < 0.3);
  assert.ok(mesh.instanceMatrix.array[21] < 0.3);
  cuts.update(55);
  assert.equal(mesh.instanceMatrix.array[5], 1);
  assert.equal(mesh.instanceMatrix.array[21], 1);
});

import { scaleCushionDetail } from '../js/llaviucu-boulders.js';
import { makeGrowthMeshes } from '../js/taller-boulders/contact-meshes.js';

test('a moss cushion keeps its Taller colours and location across zoom and rotating host transforms', () => {
  const studio = makeGrowthMeshes();
  const mesh = studio.cushions([
    { point: [1, 0, 0], normal: [0, 1, 0], radius: 0.016, tone: 0.6, angle: 0, spread: 1, thickness: 0.4 },
  ]);
  const original = mesh.geometry;
  mesh.position.set(0, 0, -9);
  mesh.rotation.y = Math.PI * 0.5;
  mesh.name = 'Moss cushions';
  mesh.userData.vegetationLayer = 'understory';
  const group = new T.Group();
  group.add(mesh);
  group.updateMatrixWorld();
  scaleCushionDetail(mesh);
  assert.equal(original.index, null);
  assert.equal(mesh.geometry.attributes.color, original.attributes.color);
  const camera = new T.PerspectiveCamera(65, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const render = { getRenderTarget: () => null, getDrawingBufferSize: size => size.set(1280, 720) };
  function sample(fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    mesh.onBeforeRender(render, null, camera, mesh.geometry);
    const { start, count } = mesh.geometry.drawRange;
    const indices = mesh.geometry.index.array.slice(start, start + count);
    assert.ok(indices.every(i => i < original.attributes.position.count));
    const result = surveyView({ vegetationGroup: group }, camera, {
      focus: { x: 320, y: 320, width: 640, height: 640, right: 500, bottom: 640 },
    });
    assert.equal(result.picks[0].id, plantID(0, -10));
    assert.equal(result.faces, count / 3);
    return result.faces;
  }
  assert.equal(sample(65), 20);
  assert.ok(sample(28) >= 80);
  assert.equal(sample(6), original.attributes.position.count / 3);
  assert.equal(sample(65), 20);
});

test('packed plants rebuild a close tuft with lossless axes, root coordinates and recovering cuts', () => {
  const shape = new T.BoxGeometry(),
    material = new T.MeshBasicMaterial({ vertexColors: true });
  shape.setAttribute('plantKind', new T.InstancedBufferAttribute(new Uint8Array(3), 1));
  const field = new T.InstancedMesh(shape, material, 3);
  const a = new T.Matrix4();
  for (let i = 0; i < 3; i++) {
    a.makeRotationY(-0.64 + i * 0.39).scale(new T.Vector3(1.63, 0.9 + i, 1.63));
    a.setPosition(3467.143 + i, 3, -2116.423 - i);
    field.setMatrixAt(i, a);
    field.setColorAt(i, new T.Color(0.6, 0.7, 0.8));
  }
  const original = field.instanceMatrix.array.slice();
  const cuts = createPlantCuts({ groundLayers: () => [[field]] });
  const batches = createViewBatches(),
    display = batches.add(field, { upright: 'tinted', mixed: true });
  const close = new T.InstancedMesh(shape, material, 3);
  const camera = new T.PerspectiveCamera(74, 1, 0.1, 100);
  camera.position.set(3467.143, 3, -2115.423);
  camera.updateMatrixWorld();
  function compare() {
    batches.update(camera);
    fillTussocks(close, [display], camera.position);
    assert.equal(close.count, 3);
    assert.equal(display.geometry.instanceCount, close.count);
    assert.deepEqual(close.instanceMatrix.array, field.instanceMatrix.array);
  }
  compare();
  const { stemRoot, stemAxis, instanceColor } = display.geometry.attributes;
  assert.deepEqual(instanceColor.array, field.instanceColor.array);
  assert.equal(stemRoot.array.byteLength + stemAxis.array.byteLength, 3 * 24);
  const revision = stemRoot.version;
  compare();
  assert.equal(stemRoot.version, revision);
  stemRoot.clearUpdateRanges();
  stemAxis.clearUpdateRanges();
  cuts.graze({ x: 3467.143, y: 3, z: -2116.423 });
  compare();
  assert.ok(stemRoot.getW(0) < 0.5);
  assert.deepEqual(stemRoot.updateRanges, [{ start: 0, count: 4 }]);
  assert.deepEqual(stemAxis.updateRanges, [{ start: 0, count: 2 }]);
  cuts.update(70);
  compare();
  assert.deepEqual(field.instanceMatrix.array, original);
  camera.position.z += 9;
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  batches.update(camera);
  assert.equal(display.geometry.instanceCount, 0);
  camera.position.z -= 9;
  camera.rotation.y = 0;
  camera.updateMatrixWorld();
  compare();
});
test('automatic reach changes preserve the placement revision and fixed presets never adapt', () => {
  const p = createPlantQuality();
  const { version, density, share } = p.current;
  let reach = 1;
  for (let i = 0; i < 40; i++) {
    p.adapt(60, 1);
    assert.ok(p.current.budget - reach < 0.033);
    reach = p.current.budget;
  }
  assert.ok(reach > 1.12);
  for (let i = 0; i < 18; i++) p.adapt(19, 1);
  assert.ok(p.current.budget < 0.84);
  assert.equal(p.current.version, version);
  p.resetBudget();
  assert.equal(p.current.budget, 1);
  assert.equal(p.current.version, version);
  assert.equal(p.current.share, share);
  assert.equal(p.current.density, density);
  const budget = p.current.budget;
  p.apply({ profile: 'ultra' });
  p.adapt(16, 20);
  assert.equal(p.current.budget, 1);
  p.apply(baseSettings(), budget);
  assert.equal(p.current.budget, budget);
  p.apply({ method: 'original', density: { meadow: 2, flower: 2 } });
  assert.equal(p.current.density.flower, 1);
  assert.equal(p.current.density.meadow, 1);
});

test('extra close growth uses stable sites past the high preset and stays bound to field cuts', () => {
  const plants = createPlantQuality();
  const views = createViewBatches(plants.current);
  const group = new T.Group(),
    eye = new T.Vector3(0, 1, 0);
  const reads = new Map();
  const bands = createGroundLayers({
    quality: plants.current,
    views,
    parent: group,
    light: () => {},
    painted: [],
    sunTint: new T.MeshBasicMaterial(),
    lead: { warm() {} },
    plots(name, spacing) {
      return {
        clear() {},
        visit(x, z, r, accept) {
          reads.set(name, (reads.get(name) || 0) + 1);
          for (let i = 0; i < 10; i++)
            accept({
              x: i * 0.24,
              y: 0,
              z: -spacing,
              cos: 1,
              sin: 0,
              rank: i * 0.1 + 0.02,
              size: 0.83,
              h: 1,
              r: 0.61,
              g: 0.5,
              b: 0.38,
              group: '',
              variation: i / 10,
            });
        },
      };
    },
  });
  const show = (profile, scale = 1) => {
    plants.apply({ profile, density: { meadow: scale, tussock: scale } });
    bands.update(eye, 1, true);
  };
  show('high');
  assert.equal(bands.draws.thread, undefined);
  assert.equal(bands.draws.young, undefined);
  const stable = bands.draws.fine.buffer.instanceMatrix.array.slice(0, 16);
  plants.current.budget = 0.97;
  bands.update(eye, 1, true);
  assert.equal(reads.get('Hummocks'), 1);
  assert.equal(reads.get('Shoots'), 1);
  show('ultra');
  const a = bands.draws.thread.buffer,
    b = bands.draws.young.buffer;
  const first = [a.count, b.count];
  assert.ok(first[0] > 0 && first[1] > 0);
  assert.equal(extraShare('thread', 14), 1);
  assert.equal(extraShare('young', 8), 1);
  show('photo');
  assert.ok(a.count > first[0] && b.count > first[1]);
  assert.deepEqual(stable, bands.draws.fine.buffer.instanceMatrix.array.slice(0, 16));
  const cuts = createPlantCuts({ groundLayers: () => bands.sources });
  const old = b.instanceMatrix.array[5];
  cuts.graze({ x: 0, y: 0, z: -0.455 });
  assert.ok(b.instanceMatrix.array[5] < old * 0.5);
  show('balanced');
  cuts.update(0.1);
  assert.equal(a.count + b.count, 0);
  show('photo', 2);
  cuts.update(0.1);
  assert.equal(b.count, 10);
  assert.equal(a.count, 10);
  assert.ok(b.instanceMatrix.array[5] < old * 0.5);
  cuts.update(90);
  assert.equal(b.instanceMatrix.array[5], old);
});

test('radial culling retains every upright root through its final visible tip and the next motion interval', () => {
  const f = Math.fround,
    fract = x => x - Math.floor(x);
  const end = { value: 105 },
    n = 1024,
    travel = 5;
  for (const cards of [true, false]) {
    const geometry = new T.BoxGeometry();
    if (cards) geometry.setAttribute('plantKind', new T.InstancedBufferAttribute(new Uint8Array(n), 1));
    const source = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), n);
    const camera = new T.PerspectiveCamera(74, 1, 0.1, 200);
    const views = createViewBatches(),
      shown = views.add(source, { end, travel, upright: true, fade: true });
    for (const [x, z] of [
      [3360, -2709],
      [-3400, -1980],
      [12209, 14633],
      [-12, 40],
    ]) {
      camera.position.set(x, 1, z);
      camera.updateMatrixWorld();
      const expected = [];
      for (let i = 0; i < n; i++) {
        const u = f(x - 12 + (i % 40) * 0.59),
          v = f(z - 65 - i * 0.045);
        source.setMatrixAt(i, new T.Matrix4().makeTranslation(u, 1, v));
        const r = fract(f(f(fract(f(u * f(0.371))) * f(31.85)) + f(fract(f(v * f(0.163))) * f(19.74))));
        const band = 0.5 + 0.28 * Math.sin(0.069 * u + 0.083 * v) + 0.22 * Math.sin(-0.211 * u + 0.137 * v);
        const phase = cards ? 0.67 + 0.33 * (0.64 * r + 0.36 * band) : 0.78 + 0.22 * r;
        if (Math.hypot(u - x, v - z) < end.value * phase + travel) expected.push(v);
      }
      source.instanceMatrix.needsUpdate = true;
      views.update(camera);
      const roots = shown.geometry.attributes.stemRoot;
      const made = new Set(Array.from({ length: shown.count }, (_, i) => roots.getZ(i)));
      for (const v of expected) assert.ok(made.has(v), [x, z, v]);
      assert.ok(made.size < 0.86 * n);
      const version = roots.version;
      camera.position.z -= travel;
      camera.updateMatrixWorld();
      views.update(camera);
      assert.equal(roots.version, version);
    }
  }
});

test('grazing a single blade in a pending scatter updates one display slot, including regrowth', () => {
  const n = 220;
  const src = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), n);
  const camera = new T.PerspectiveCamera(90, 1, 0.1, 200);
  camera.updateMatrixWorld();
  for (let i = 0; i < n; i++)
    src.setMatrixAt(i, new T.Matrix4().makeTranslation((i % 22) - 11, 0, -20 - Math.floor(i / 22)));
  src.instanceMatrix.addUpdateRange(0, n * 16);
  src.instanceMatrix.needsUpdate = true;
  const views = createViewBatches();
  const field = views.add(src, { end: { value: 80 }, upright: true, fade: true });
  const grass = createPlantCuts({ groundLayers: () => [[src, 'grass']] });
  views.update(camera);
  assert.equal(field.count, n);
  const attr = field.geometry.attributes.stemRoot;
  const original = attr.array.slice(),
    i = 123;
  for (const tick of [0, 30, 40]) {
    attr.clearUpdateRanges();
    if (!tick) grass.graze({ x: attr.getX(i), y: 0, z: attr.getZ(i) });
    else grass.update(tick);
    views.update(camera);
    assert.deepEqual(attr.updateRanges, [{ start: i * 4, count: 4 }]);
    assert.equal(views.summary()[0].blocks, 7);
    if (tick < 40) assert.ok(attr.getW(i) < 1);
  }
  assert.deepEqual(attr.array, original);
});

test('grass keeps deterministic gaps around flowering sites through eviction and negative coordinates', () => {
  const spacing = 4.1;
  function hash(x, z) {
    const t = Math.sin(x * 83.73 + z * 17.219) * 39343.817;
    return t - Math.floor(t);
  }
  const height = flowerOpenings(
    {
      plotX: (i, j, p) => (i + hash(i + 161, j + 73)) * p,
      plotZ: (i, j, p) => (j + hash(i + 97, j + 193)) * p,
      plotRoll: (i, j) => hash(i + 59, j + 277),
    },
    spacing,
  );
  function reference(x, z) {
    let dist = 1.46;
    const i = Math.floor(x / spacing),
      j = Math.floor(z / spacing);
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) {
        if (hash(a + 59, b + 277) > 0.48) continue;
        const dx = (a + hash(a + 161, b + 73)) * spacing - x;
        const dz = (b + hash(a + 97, b + 193)) * spacing - z;
        dist = Math.min(dist, Math.hypot(dx, dz));
      }
    const t = Math.max(0, (dist - 0.27) / 1.19);
    return 0.08 + 0.92 * t * t * (3 - 2 * t);
  }
  let short = 0,
    open = 0;
  for (let k = -100; k < 100; k++) {
    const x = k * 0.088,
      z = (k % 31) * 0.183;
    const a = height(x, z);
    assert.ok(Math.abs(a - reference(x, z)) < 1e-10);
    assert.ok(a >= 0.08 && a <= 1);
    if (a < 0.5) short++;
    if (a === 1) open++;
    for (let dir of [64, -64, 128]) {
      const xx = x + dir * spacing,
        zz = z - dir * spacing;
      assert.ok(Math.abs(height(xx, zz) - reference(xx, zz)) < 1e-10);
    }
    assert.equal(height(x, z), a);
  }
  assert.ok(short > 0 && open > short);
});

test('the species picker follows notebook identity across artwork and models and excludes distant, covered or anonymous centres', () => {
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const parent = new T.Group();
  parent.name = 'Wild páramo flora';
  const sites = [];
  for (const [name, positions] of [
    ['cards', [0, 0.42, 8]],
    ['models', [-0.33, 0.94]],
  ]) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshBasicMaterial({ alphaTest: name === 'cards' ? 0.25 : 0 }),
      positions.length,
    );
    mesh.name = name;
    positions.forEach((x, instance) => {
      mesh.setMatrixAt(instance, new T.Matrix4().makeTranslation(x, 0, -4));
      const id = x === 0.42 ? 'eryngium-humile' : x === 0.94 ? 'unknown-asset' : 'lupine-shrub';
      sites.push({ mesh, instance, x, y: 0, z: -4, scale: 1, form: { id, side: 0.5 } });
    });
    parent.add(mesh);
  }
  const world = {
    vegetationGroup: parent,
    wildFlora: { visible: sites },
    vegetation: {},
    trailPlantTiles: [],
    shoreHabitat: { patchesNear: () => [] },
  };
  const focus = { x: 320, y: 320, width: 640, height: 640, right: 600, bottom: 640, barX: 0, barY: 0 };
  for (const software of [false, true]) {
    const a = surveyView(world, camera, { focus, software, batch: 'plant:lupine-shrub' });
    assert.deepEqual(
      a.subjects.map(s => [s.name, s.roots]),
      [
        ['Eryngium humile', 1],
        ['Lupinus', 2],
      ],
    );
    assert.equal(a.entries, 5);
    assert.equal(a.picks.length, 2);
    assert.ok(a.picks.every(p => p.site.form.id === 'lupine-shrub'));
    const b = surveyView(world, camera, { focus: { ...focus, right: 315 }, software, batch: 'plant:lupine-shrub' });
    assert.equal(b.picks.length, 1);
    assert.equal(b.subjects.length, 1);
    const c = surveyView(world, camera, { focus, software, batch: software ? 'Plant artwork' : 'Flower atlas' });
    assert.equal(c.picks.length, software ? 4 : 2);
    assert.deepEqual(c.subjects, a.subjects);
  }
});

test('a flat glide skips hidden grass, while a foreground bank, a turn and a steep dive keep the blades', () => {
  const eye = new T.PerspectiveCamera(66, 16 / 9, 0.18, 2500),
    normal = new T.Vector3();
  const flat = () => 0;
  eye.rotation.set(-0.195, 0, 0, 'YXZ');
  eye.position.set(0, 19, 0);
  const view = surface => meadowInView(eye, 0, surface, normal);
  assert.equal(view(flat), false);
  const rise = (x, z) => Math.max(0, -z * 0.49);
  assert.equal(view(rise), true);
  eye.rotation.y = Math.PI;
  assert.equal(view(rise), false);
  eye.rotation.x = -0.9;
  assert.equal(view(flat), true);
  eye.rotation.set(-0.195, 0.4, 1.57, 'YXZ');
  assert.equal(view(flat), true);
  eye.position.y = 2;
  assert.ok(
    view(() => {
      throw Error('Terrain queries unnecessary at walking height');
    }),
  );
});

test('the ground plan ranks heavy, dense and rotated squares and finds a visible root in the contributing batch', () => {
  const camera = new T.PerspectiveCamera(65, 1, 0.18, 600);
  camera.updateMatrixWorld();
  const group = new T.Group();
  const add = (name, points, shape) => {
    const m = new T.InstancedMesh(shape, new T.MeshBasicMaterial(), points.length);
    m.name = name;
    m.userData.vegetationLayer = 'meadow';
    m.frustumCulled = false; // The view batch has already culled its blocks.
    for (const [i, [x, z]] of points.entries()) m.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z));
    group.add(m);
  };
  add(
    'Five tufts',
    [
      [0.2, -7],
      [0.35, -6.1],
      [-2, -16],
      [-1, -17],
      [-3, -17],
    ],
    new T.PlaneGeometry(),
  );
  add('Tall seed head', [[1.5, -9]], new T.BoxGeometry());
  // A submitted root can lie behind the view. It must not hijack selection.
  add('Behind', [[0, 3]], new T.BoxGeometry());
  const focus = { x: 321, y: 321, width: 640, height: 640, right: 600, bottom: 640 };
  const read = (plan, batch, pin) =>
    surveyView({ vegetationGroup: group }, camera, { focus: { ...focus, ...pin }, plan, batch });
  const rank = (mode, view = read(mode, 'Five tufts'), angle = 0) =>
    rankedSquares(view.tiles, mode, camera.position, angle, 640, 272, 150, 0.78);
  const byCost = rank('cost'),
    byDensity = rank('density');
  assert.equal(byCost[0].value, 16);
  assert.equal(byCost[0].leader.key, 'Tall seed head');
  assert.equal(byCost[0].leader.faces, 12);
  assert.equal(byCost.find(s => s.leader.key === 'Behind').leader.pin, undefined);
  assert.equal(byDensity[0].leader.key, 'Five tufts');
  assert.equal(byDensity[0].value, 3);
  // Equal counts use the nearer cell.
  assert.ok(byDensity[0].distance < byDensity[1].distance);
  const spot = byCost[0],
    lead = spot.leader;
  const view = read('cost', lead.key, lead.pin);
  assert.equal(view.picks[0].id, plantID(1.5, -9));
  assert.equal(view.picks[0].id, lead.pin.root);
  const facingEast = rank('cost', view, Math.PI / 2);
  const rotated = facingEast.find(s => s.key === spot.key);
  assert.ok(spot.px > 320 && rotated.px < 320 && rotated.py < 0.78 * 272);
  assert.equal(nearestSquare(facingEast, rotated.px - 1, rotated.py + 1, 10), rotated);
  assert.equal(nearestSquare(facingEast, 0, 0, 5), undefined);
  assert.equal(read('cells').tiles.values().next().value.groups, undefined);
});

test('delayed GPU samples stay on the right plant frames and disjoint or cancelled readings are discarded', () => {
  const checks = [];
  let disjoint = false,
    available = false;
  const gl = {
    getExtension: () => ({ GPU_DISJOINT_EXT: 9, TIME_ELAPSED_EXT: 1 }),
    getParameter: code => code === 9 && disjoint,
    QUERY_RESULT_AVAILABLE: 2,
    QUERY_RESULT: 3,
    createQuery() {
      const query = { closed: false, deleted: false };
      checks.push(query);
      return query;
    },
    beginQuery(code, query) {
      assert.equal(code, 1);
      assert.equal(query, checks.at(-1));
    },
    endQuery() {
      checks.at(-1).closed = true;
    },
    deleteQuery(query) {
      assert.ok(query.closed && !query.deleted);
      query.deleted = true;
    },
    isContextLost: () => false,
    getQueryParameter(query, code) {
      assert.ok(!disjoint && !query.deleted && query.closed);
      if (code === 2) return available;
      assert.ok(available && code === 3);
      return 500000 + 100000 * checks.indexOf(query);
    },
  };
  const renderer = { getContext: () => gl, info: { render: { calls: 13, triangles: 3411 } } };
  const timer = surveyMeter(renderer);
  const next = () => {
    timer.begin(true);
    return timer.end(16);
  };
  const first = next(),
    second = next();
  assert.equal(timer.waiting(), 2);
  assert.equal(first.gpu, undefined);
  available = true;
  timer.collect();
  assert.deepEqual([first.gpu, second.gpu], [0.5, 0.6]);
  available = false;
  const invalid = next();
  disjoint = true;
  timer.collect();
  disjoint = false;
  const cancelled = next();
  timer.dispose();
  available = true;
  timer.collect();
  assert.equal(frameStats([invalid, cancelled]).gpu, null);
  assert.equal(timer.waiting(), 0);
  assert.ok(checks.every(q => q.deleted));
});

import { plantBuffer, moreSlots } from '../js/vegetation/buffers.js';

test('growing artwork and packed grass keep root order, colours, camera selection and the existing mesh', () => {
  const camera = new T.PerspectiveCamera(66, 1.7, 0.1, 300);
  camera.updateMatrixWorld();
  for (const packed of [true, false]) {
    const limit = 1401;
    const scene = new T.Group();
    const source = plantBuffer(new T.BoxGeometry(), new T.MeshBasicMaterial(), limit, 96);
    if (packed)
      source.instanceColor = new T.InstancedBufferAttribute(new Uint8Array(source.instanceMatrix.count * 3), 3, true);
    const first = source.instanceMatrix;
    const start = first.count;
    const view = createViewBatches();
    const mesh = view.add(source, { upright: packed ? 'tinted' : false, fade: packed, end: { value: 120 } });
    scene.add(mesh);
    const geometry = mesh.geometry;
    let releases = 0;
    (packed ? geometry : mesh).addEventListener('dispose', () => releases++);
    const shape = geometry.attributes.position;
    const root = i => new T.Matrix4().makeRotationY(i / 7).setPosition(i * 0.004, i / 1000, -12);
    function fill(n) {
      for (let i = source.count; i < n; i++) {
        if (i === first.count) assert.ok(moreSlots(source));
        assert.equal(first.array[i * 16 + 15], 1);
        source.setMatrixAt(i, root(i));
        if (packed) source.instanceColor.setXYZ(i, (i % 256) / 255, 0.5, 1);
      }
      source.count = n;
      first.needsUpdate = true;
      if (packed) source.instanceColor.needsUpdate = true;
      view.update(camera);
      assert.equal(source.instanceMatrix, first);
      assert.equal(mesh.geometry, geometry);
      assert.equal(mesh.count, n);
      assert.equal(geometry.attributes.position, shape);
      const colors = geometry.attributes.instanceColor;
      if (packed) {
        assert.equal(geometry.instanceCount, n);
        assert.equal(colors.normalized, true);
      }
      for (let i = 0; i < n; i++) {
        const data = first.array,
          axes = geometry.attributes.stemAxis;
        assert.equal(data[i * 16 + 12], Math.fround(i * 0.004));
        if (packed) {
          assert.equal(geometry.attributes.stemRoot.getX(i), data[i * 16 + 12]);
          assert.equal(axes.getY(i), data[i * 16 + 2]);
          assert.equal(colors.array[i * 3], i % 256);
        } else {
          assert.equal(mesh.instanceMatrix.getW(i), data[i * 16 + 3]);
          assert.equal(mesh.instanceMatrix.array[i * 16 + 12], data[i * 16 + 12]);
        }
      }
    }
    fill(start);
    assert.equal(releases, 0);
    fill(start + 1);
    assert.equal(releases, 1);
    fill(limit);
    assert.equal(releases, 2);
    assert.equal(first.count, limit);
    assert.equal(moreSlots(source), false);
    const held = first.array;
    fill(9);
    fill(limit);
    assert.equal(first.array, held);
    assert.equal(releases, 2);
  }
});
test('dense colonies at both ends of the planting disk keep their roots across motion, browsing and revisits', () => {
  const plants = createPlantQuality();
  const views = createViewBatches(plants.current);
  const eye = new T.Vector3(0, 1, 0);
  let place = 0;
  const reads = new Map();
  const bands = createGroundLayers({
    quality: plants.current,
    views,
    parent: new T.Group(),
    light() {},
    painted: [],
    sunTint: new T.MeshBasicMaterial(),
    lead: { warm() {} },
    plots(name) {
      return {
        clear() {},
        visit(x, z, radius, accept) {
          reads.set(name, (reads.get(name) || 0) + 1);
          if (name !== 'Shoots') return;
          const clump = { y: 0, sin: 0, cos: 1, size: 1, variation: 0.016, h: 1, rank: 0 };
          for (const group of ['fern', 'rush']) {
            const n = group === 'fern' ? 1250 : 4280;
            const count = place === 0 ? 36 : place === 1 ? n : place === 2 ? 200 : n + 7;
            for (let i = 0; i < count; i++) {
              const row = Math.floor(i / 88);
              accept({
                ...clump,
                group,
                x: x + ((i % 88) - 44) * 0.184,
                z: z + row * 0.184 - (group === 'fern' ? 2.6 : 11.9),
              });
            }
          }
        },
      };
    },
  });
  plants.apply({ profile: 'high' });
  const camera = new T.PerspectiveCamera(71, 1.7, 0.01, 200);
  const cuts = createPlantCuts({ groundLayers: () => bands.sources });
  function show(at, x, y = 1) {
    place = at;
    eye.set(x, y, 0);
    camera.position.copy(eye);
    camera.updateMatrixWorld();
    bands.update(eye, y, true);
    cuts.update(0.001);
    views.update(camera);
    return ['fern', 'rush'].map(key => bands.draws[key]);
  }
  const initial = show(0, -18).map(d => d.buffer.instanceMatrix.count);
  const [fern, rush] = show(1, 0);
  assert.equal(fern.buffer.count, 1250);
  assert.equal(rush.buffer.count, 4280);
  assert.ok(fern.buffer.count > initial[0] && rush.buffer.count > initial[1]);
  const end = rush.buffer.count - 1;
  const at = (m, index) =>
    new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(m.instanceMatrix.array, index * 16));
  const last = at(rush.buffer, end);
  const shown = () => {
    const a = rush.mesh.geometry.attributes.stemRoot;
    for (let i = 0; i < rush.mesh.geometry.instanceCount; i++)
      if (a.getX(i) === last.x && a.getZ(i) === last.z) return a.getW(i);
  };
  const before = shown();
  assert.ok(before > 0);
  cuts.graze(last, 0.18);
  views.update(camera);
  assert.ok(shown() < before * 0.5);
  show(2, 25);
  show(3, 50);
  show(1, 0);
  assert.deepEqual(at(rush.buffer, end), last);
  assert.ok(shown() < before * 0.5);
  const prior = reads.get('Shoots');
  show(1, 0, 6);
  assert.equal(reads.get('Shoots'), prior, 'ascending above one disk need not reseed it');
});

test('grazing a ridge skips nearly invisible tufts while a long lens preserves their shape', () => {
  assert.equal(tuftLift(26, 1.5), 1);
  assert.ok(tuftLift(64, 1.5) < 0.001);
  assert.ok(tuftLift(64, 4) > 0.01);
  assert.equal(tuftLift(68, 8), 0);
  for (const scale of [0.9, 1.5, 2.5, 5, 10]) {
    let previous = 1;
    for (let i = 280; i <= 685; i++) {
      const lift = tuftLift(i / 10, scale);
      assert.ok(lift >= 0 && lift <= previous);
      assert.ok(previous - lift < 0.013);
      previous = lift;
    }
  }
});
