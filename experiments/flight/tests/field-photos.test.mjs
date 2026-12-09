import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, PerspectiveCamera, Scene, Vector3 } from '../vendor/three.module.js';
import { makeFieldPhotos } from '../js/field-photos.js';

function stubDom() {
  const prev = globalThis.document;
  globalThis.document = { getElementById: () => null };
  return () => { globalThis.document = prev; };
}

test('3D photo markers peg every nearby site to its exact terrain spot without jumping', () => {
  const restore = stubDom();
  try {
    const scene = new Scene();
    const camera = new PerspectiveCamera(60, 16 / 9, 0.5, 5000);
    camera.position.set(0, 20, 40);
    camera.lookAt(0, 10, 0);
    camera.updateMatrixWorld();

    const field = {
      photos: [
        { x: 10, z: -20, file: 'a.webp', title: 'Site A', alt: 'A', credit: 'Test' },
        { x: -35, z: -45, file: 'b.webp', title: 'Site B', alt: 'B', credit: 'Test' },
        { x: 900, z: 900, file: 'c.webp', title: 'Far Site', alt: 'C', credit: 'Test' },
      ],
    };
    const world = {
      sampleHeight: (x, z) => 12 + x * 0.05 - z * 0.02,
    };
    const pilot = { x: 0, y: 12, z: 0, mode: 'walk', heading: 0 };

    const photos = makeFieldPhotos(field, world, pilot, camera, () => {}, scene, true);
    assert.equal(photos.sites.length, 3);
    assert.ok(photos.markersGroup, 'adds a 3D marker group to the scene');
    assert.equal(photos.markersGroup.parent, scene);

    photos.frame(1.5, true, true);
    const [ringMesh, stemMesh, coreMesh, haloMesh] = photos.markersGroup.children;
    assert.equal(ringMesh.count, 2, 'renders both nearby sites simultaneously instead of jumping one mote');
    assert.equal(stemMesh.count, 2);
    assert.equal(coreMesh.count, 2);
    assert.equal(haloMesh.count, 2);

    const m = new Matrix4();
    const pos = new Vector3();
    ringMesh.getMatrixAt(0, m);
    pos.setFromMatrixPosition(m);
    assert.equal(pos.x, 10);
    assert.equal(pos.z, -20);
    assert.ok(Math.abs(pos.y - (world.sampleHeight(10, -20) + 0.08)) < 1e-4);

    // Moving slightly keeps both sites pegged to the exact same world coordinates.
    pilot.x = -25;
    pilot.z = -30;
    photos.frame(2.0, true, true);
    ringMesh.getMatrixAt(0, m);
    pos.setFromMatrixPosition(m);
    assert.equal(pos.x, 10);
    assert.equal(pos.z, -20);

    // Orbit mode hides all markers cleanly.
    pilot.mode = 'orbit';
    photos.frame(2.5, true, true);
    assert.equal(ringMesh.count, 0);
    assert.equal(photos.markersGroup.visible, false);

    photos.dispose();
    assert.equal(photos.markersGroup.parent, null);
  } finally {
    restore();
  }
});
