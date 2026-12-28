import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from '../vendor/three.module.js';
import { createForagingCover, createThicket } from '../js/avifauna/thickets.js';

test('tussocks, leaf litter and shingle leave room for the forager and reuse a bounded set of meshes',()=>{
  const unique=new Set();
  for(const zone of ['grass','shore','forest','scrub','polylepis']) for(let seed=0;seed<14;seed++) {
    const {geometry}=createForagingCover(seed,zone);
    unique.add(geometry);
    assert.ok(geometry.index.count/3<700);
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    const a=geometry.attributes.position;
    for(let i=0;i<a.count;i++) {
      if (a.getY(i)>.025) assert.ok(Math.hypot(a.getX(i),a.getZ(i))>.045);
    }
  }
  assert.equal(unique.size,12);
});

const sites=[
  {elevation:3140,forest:true},
  {elevation:3550,scrub:true},
  {elevation:3890,scrub:true},
];

test('forest, transitional scrub and open páramo have distinct silhouettes', () => {
  const [forest,margin,high]=sites.map(site=>createThicket(1,site));
  assert.match(forest.mesh.name,/Viburnum/);
  assert.match(margin.mesh.name,/Miconia/);
  assert.match(high.mesh.name,/Hesperomeles/);
  assert.equal(createThicket(1,{elevation:3890,forest:true}).mesh.geometry,margin.mesh.geometry);
  assert.ok(forest.perch.y>margin.perch.y && margin.perch.y>high.perch.y);
  const breadth=plant=>plant.mesh.geometry.boundingBox.getSize(new Vector3()).x;
  assert.ok(breadth(margin)<breadth(high));
});

test('instances share at most nine geometries and a material, never a mutable perch', () => {
  const geometries=new Set(), materials=new Set();
  for (const site of sites) for (let seed=0;seed<64;seed++) {
    const {mesh,perch}=createThicket(seed,site);
    assert.ok(mesh.isMesh && !mesh.children.length);
    geometries.add(mesh.geometry);
    materials.add(mesh.material);
    const again=createThicket(seed,site);
    assert.equal(mesh.geometry,again.mesh.geometry);
    assert.ok(mesh.scale.equals(again.mesh.scale) && mesh.rotation.equals(again.mesh.rotation));
    assert.notEqual(mesh,again.mesh);
    assert.notEqual(perch,again.perch);
    assert.ok(perch.equals(again.perch));
  }
  assert.equal(geometries.size,9);
  assert.equal(materials.size,1);
  for(const g of geometries) {
    assert.ok(g.index.count<3000*3);
    assert.ok(g.boundingBox.min.y<0 && g.boundingBox.max.y>1);
    for(const name of ['position','normal','color'])
      assert.ok(g.attributes[name].array.every(Number.isFinite));
  }
});

test('both feet land on wood after the plant is translated, rotated and scaled', () => {
  for(const site of sites) for(let seed=1;seed<=3;seed++) {
    const {mesh,perch}=createThicket(seed,site);
    mesh.position.set(-300,27,425);
    mesh.updateMatrixWorld();
    for(const dx of [-.024,0,.024]) {
      const feet=mesh.localToWorld(perch.clone().add(new Vector3(dx,0,0)));
      const ray=new Raycaster(feet.clone().add(new Vector3(0,.3,0)),new Vector3(0,-1,0));
      const [hit]=ray.intersectObject(mesh);
      assert.ok(hit && hit.point.distanceTo(feet)<.0005,mesh.name+' unsupported feet');
    }
    // Eye-level sightlines clear the plant from every bearing.
    const center=mesh.localToWorld(perch.clone().add(new Vector3(0,.06,0)));
    for(let i=0;i<12;i++){
      const direction=new Vector3(Math.cos(i*Math.PI/6),0,Math.sin(i*Math.PI/6));
      assert.equal(new Raycaster(center,direction).intersectObject(mesh).length,0);
    }
  }
});
