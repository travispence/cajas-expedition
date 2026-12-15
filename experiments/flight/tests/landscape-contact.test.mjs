import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from '../vendor/three.module.js';
import { createRockGeometry, createRockSurface } from '../js/scenery.js';
import { readFile } from 'node:fs/promises';
import { fitLakeContacts, makeStreams } from '../js/field-landscape.js';
import { decodeFieldSites } from '../js/field-binary.js';
import { decodeShorelines } from '../js/shore-binary.js';
import { fitShorelines } from '../js/shoreline.js';
import { makeLakeMargin } from '../js/lake-margin.js';
import { seatRock } from '../js/field-props.js';

test('a rotated two-part slab keeps both lower rims buried without sinking on a gentle bank', () => {
  const shape = createRockGeometry('pavement');
  const matrix = new Matrix4().makeRotationY(.74).scale(new Vector3(3.8, 2, 2)).setPosition(13, 99.8, 16);
  seatRock(shape, matrix, () => 100);
  assert.equal(matrix.elements[13], Math.fround(99.8));
  const ground = (x,z) => 100 + .26*(x-13) - .18*(z-16);
  assert.ok(seatRock(shape, matrix, ground));
  const v = new Vector3(), points = shape.attributes.position;
  for (let i = 0; i < points.count; i++) {
    if (points.getY(i) > -.3) continue;
    v.fromBufferAttribute(points,i).applyMatrix4(matrix);
    assert.ok(v.y <= ground(v.x,v.z) + .001);
  }
  const surface = createRockSurface({nx:5,ny:5,cell:40});
  surface.add(shape,matrix);
  assert.ok(surface.heightAt(13,16,100) > 100);
});

test('reject a slab spanning a cliff instead of leaving the open base above the bank', () => {
  const shape = createRockGeometry('pavement');
  const matrix = new Matrix4().makeScale(4, 2, 2).setPosition(0, 99.8, 0);
  assert.equal(seatRock(shape, matrix, x => x < -2 ? 85 : 100), false);
});

test('the final stream triangles reach both shores without a ribbon across open water', () => {
  const line = [[-18,0],[-7,0],[1,0],[9,0],[17,0],[24,0]];
  const original = structuredClone(line);
  const field = { rivers: [{ name: 'Río', line }], channels: [], drainage: { outlets: [{}] } };
  const water = x => x >= 0 && x <= 10;
  // A gently raised bank must not tilt the surface of the last row.
  const streams = makeStreams(field, (x,z) => 100+Math.max(0,z)*.012, water, () => .5, {}, '');
  const {position} = streams.mesh.geometry.attributes;
  const xs = Array.from(streams.mesh.geometry.index.array, i => position.getX(i));
  assert.ok(Math.max(...xs.filter(x => x<=0)) > -.03);
  assert.ok(Math.min(...xs.filter(x => x>=10)) < 10.03);
  assert.ok(!xs.some(x => x>0 && x<10));
  assert.deepEqual(line, original);
  assert.equal(streams.lakeJoins.length, 2);
  for (const {center} of streams.lakeJoins) {
    assert.equal(position.getY(center-1),position.getY(center));
    assert.equal(position.getY(center+1),position.getY(center));
    assert.ok(Math.abs(position.getY(center)-100) < .036);
    assert.equal(streams.mesh.geometry.attributes.junction.getX(center),1);
  }
  assert.ok(streams.lakeJoins[0].inflow && !streams.lakeJoins[1].inflow);
});

test('each mapped dry/wet transition meets the current fitted lake mask within 3 cm', async () => {
  const bytes = async file => {
    const b = await readFile(new URL('../data/'+file,import.meta.url));
    return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  };
  const meta = JSON.parse(await readFile(new URL('../data/terrain.json',import.meta.url)));
  const field = decodeFieldSites(await bytes('field/sites.bin'));
  const shore = fitShorelines(decodeShorelines(await bytes('shorelines.bin')),meta,[],[]);
  const water = (x,z) => shore.waterAt(x/meta.cell+(meta.nx-1)/2,(meta.ny-1)/2-z/meta.cell)!==undefined;
  let crossings = 0;
  for (const line of field.drainage.lines) {
    const {points,wet} = fitLakeContacts(line,water);
    for (let i=1; i<points.length; i++) {
      if (wet[i]===wet[i-1]) continue;
      const [x,z] = points[wet[i] ? i-1 : i];
      const [a,b] = points[wet[i] ? i : i-1];
      const t = Math.min(1,.03/Math.hypot(a-x,b-z));
      assert.ok(water(x+t*(a-x),z+t*(b-z)), 'unjoined bank at '+[x,z]);
      crossings++;
    }
  }
  assert.ok(crossings>300);
});

test('the shoreline stays fixed across camera shifts, includes islands and clears on departure', () => {
  const meta = {nx:21,ny:21,cell:10,lakes:[{
    outline:[[6,6],[14,6],[14,14],[6,14]], islands:[[[9,9],[11,9],[11,11],[9,11]]],
  }]};
  const water = (x,z) => Math.max(Math.abs(x),Math.abs(z))<40 && Math.max(Math.abs(x),Math.abs(z))>10;
  const trail = (x,z) => z>20;
  const hash = (x,z) => .5+.5*Math.sin(x*5+z*13);
  const margin = makeLakeMargin(meta,[801.25],null,{
    ground:()=>801.25,water,trail,hash,noise:()=>.62,rocks:{heightAt:(x,z,h)=>h},
  });
  const {uniforms,gravel} = margin;
  const center = uniforms.uLakeWindow.value;
  function sample(x,z) {
    const {data,width} = uniforms.uLakeEdge.value.image;
    const pixel = d => Math.floor(width*(.5+d/144));
    const i = 4*(pixel(x-center.x)+width*pixel(z-center.y));
    return [data[i],(data[i+1]*256+data[i+2])/32-256,data[i+3]];
  }
  margin.update(new Vector3(0,804,0));
  const island=sample(10,0), rim=sample(40,0);
  assert.ok(island[0]>230 && rim[0]>230);
  assert.equal(island[1],801.25);
  assert.equal(sample(26,0)[0],0);
  assert.ok(gravel.count>0);
  const starts = gravel.instanceMatrix.array.slice(0,gravel.count*16);
  for(let i=0;i<gravel.count;i++){
    const [x,y,z]=starts.subarray(i*16+12,i*16+15);
    assert.ok(!trail(x,z) && y<=801.25 && y>801);
  }
  margin.update(new Vector3(18,804,0));
  assert.deepEqual(sample(10,0),island);
  assert.deepEqual(sample(40,0),rim);
  margin.update(new Vector3(0,1000,0));
  assert.equal(gravel.visible,false);
  assert.equal(center.z,0);
  margin.update(new Vector3(0,804,0));
  assert.deepEqual(gravel.instanceMatrix.array.slice(0,gravel.count*16),starts);
  margin.dispose();
});

test('shared river courses produce one mixing zone and follow the storm while the camera rests', () => {
  const site = {x:2, z:0, level:801, dx:1, dz:0, width:2, index:0, inflow:true};
  const levels = new Float32Array(20);
  const streams = {lakeJoins:[site,{...site}],climate:{levels,types:[2]}};
  const margin = makeLakeMargin({lakes:[]},[],streams,{ground:()=>801});
  const eye = new Vector3(0,803,0);
  margin.update(eye);
  const {uJoinCount,uJoinFlow} = margin.uniforms;
  assert.equal(uJoinCount.value,1);
  assert.deepEqual(uJoinFlow.value[0].toArray(),[1,0,1,0]);
  levels[8]=.75;
  margin.update(eye);
  assert.equal(uJoinFlow.value[0].w,.75);
  margin.update(eye.setX(1000));
  assert.equal(uJoinCount.value,0);
  margin.dispose();
});
