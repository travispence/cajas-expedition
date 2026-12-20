import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { contactField, fitWidth, refineCell } from '../js/terrain/contact.js';

const ground = (x,z) => 10 + x*.5 + z*.12;
const trail = [[0,-30],[0,30]];
const routes = (...lines) => ({ network: [{ width: 1.6, surface: 'dirt', lines }], etapa: [] });
const dry = () => false;

test('the tread retains the uphill grade, benches across it and fades back into dry land', () => {
  const source = { trails: routes(trail), ground, water: dry };
  const field = contactField(source, {trails:true});
  const {height} = field;
  assert.ok(Math.abs(height(.55,0)-height(-.55,0))<.065);
  assert.ok(Math.abs(height(0,10)-height(0,0)-1.2)<.1);
  assert.ok(height(0,0)<ground(0,0));
  assert.equal(height(3,0),ground(3,0));
  assert.equal(height(200,0),ground(200,0));
  assert.equal(contactField(source,{}).height(.3,0),ground(.3,0));
  const wet = contactField({...source,water:()=>true},{trails:true});
  assert.equal(wet.height(0,2),ground(0,2));
  assert.equal(wet.sample(0,2,10).tread,0);
});

test('trail layers and route guides change wear without moving the walker', () => {
  const trails = routes(trail);
  const extra = [[10,-30],[10,30]];
  trails.etapa = [{ width:1.6, surface:'gravel', lines:[extra,trail],extraLines:[extra] }];
  const field = contactField({trails,ground,water:dry},{trails:true});
  const heights = [field.height(0,0),field.height(10,0)];
  const wear = () => [0,10].map(x=>field.sample(x,0,ground(x,0)).tread);
  assert.deepEqual(wear(),[2,2]);
  field.showTrails({osm:true,etapa:false});
  assert.deepEqual(wear(),[2,0]);
  field.showTrails({etapa:true,osm:false});
  assert.deepEqual(wear(),[2,2]);
  field.showTrails({guides:true,osm:true,etapa:true});
  assert.deepEqual(wear(),[0,0]);
  field.showTrails({osm:false,etapa:false});
  assert.deepEqual(wear(),[0,0]);
  assert.deepEqual([field.height(0,0),field.height(10,0)],heights);
  field.showTrails({osm:true,etapa:true});
  assert.deepEqual(wear(),[2,2]);
});

test('two equally close trails share a continuous junction on a slope', () => {
  const trails = routes(trail,[[-30,0],[30,0]]);
  const field = contactField({trails,ground,water:dry},{trails:true});
  const left = field.height(.599,.6), right = field.height(.601,.6);
  assert.ok(Math.abs(left-right)<.005);
  assert.equal(field.sample(0,0,10).tread,2);
});

function streamFixture() {
  // Two rows of a 1 m wide channel, falling 1 m over 4 m of run.
  // The two outer vertices in each row are the gravel apron.
  const geometry = new T.BufferGeometry();
  const positions = [], flow = [], margin = [];
  for (const z of [-2,2]) for (const x of [-1,-.5,0,.5,1]) {
    positions.push(x,10-z*.25,z);
    flow.push(Math.sign(x),z+2,0);
    margin.push(+(Math.abs(x)===1));
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('current',new T.Float32BufferAttribute(flow,3));
  geometry.setAttribute('margin',new T.Float32BufferAttribute(margin,1));
  for (const attr of ['junction','bedrock']) geometry.setAttribute(attr,new T.Float32BufferAttribute(new Float32Array(10),1));
  geometry.setIndex([0,5,1, 1,5,6, 1,6,2, 2,6,7, 2,7,3, 3,7,8, 3,8,4, 4,8,9]);
  return { mesh:{geometry}, lakeJoins:[] };
}

test('the same wet triangles drive the cut, both banks and the taper into a lake', () => {
  const streams = streamFixture();
  const source = {streams, water:dry, ground:(x,z)=>10-z*.25+.32*x};
  const field = contactField(source,{streams:true});
  const water = 10-field.incision[2];
  assert.ok(water<9.9);
  const p = field.sample(.25,1,10);
  assert.equal(p.level,water-.25);
  assert.ok(p.y<p.level);
  assert.ok(field.height(-1.05,0)>water && field.height(1.05,0)>water);
  assert.ok(field.sample(.92,0,10).edge>0,'aprons must not count as open water');
  assert.equal(field.height(4,0),source.ground(4,0));
  const crossing = contactField({...source,ford:{cx:0,cz:0}},{streams:true});
  assert.equal(crossing.height(0,0),10);
  assert.equal(crossing.incision[2],0);
  streams.lakeJoins.push({x:0,z:0});
  const mouth = contactField(source,{streams:true});
  assert.equal(mouth.incision[2],0);
  assert.equal(mouth.sample(0,0,10).level,10);
  assert.equal(mouth.sample(100,100,9).level,undefined);
});

test('fitting respects the mapped span, wide reaches, and water at a trail crossing', () => {
  assert.ok(fitWidth(10,0,1,.08,1.1,.28)>.15);
  assert.equal(fitWidth(10,0,1,.07,.12,.28),.12);
  assert.equal(fitWidth(10,0,1,1.1,2,.28),1.1);
  const streams = streamFixture();
  const field = contactField({trails:routes(trail),ground,streams,water:dry},{streams:true,trails:true});
  const bed = field.sample(0,0,10);
  assert.equal(bed.tread,0);
  assert.ok(bed.y<bed.level);
});

test('adjacent refined faces have identical edge splits and positions with no doubled terrain', () => {
  const field = contactField({trails:routes(trail),ground,water:dry},{trails:true});
  const geometry = new T.BufferGeometry();
  const corners = [[-5,-5],[-5,5],[5,-5],[5,5]];
  const attr = values => new T.Float32BufferAttribute(values,3);
  geometry.setAttribute('position',attr(corners.flatMap(([x,z])=>[x,ground(x,z),z])));
  geometry.setAttribute('normal',attr(corners.flatMap(()=>[0,1,0])));
  geometry.setAttribute('color',attr(corners.flatMap(()=>[.2,.4,.3])));
  geometry.setIndex([0,1,2, 2,1,3]);
  const edge = start => {
    const {positions,ids,profile} = refineCell(geometry,start,start+3,field);
    const points = [], vertices = new Set(ids);
    let area = 0;
    for (let i=0;i<ids.length;i+=3) {
      const a=3*ids[i], b=3*ids[i+1], c=3*ids[i+2];
      const twice = (positions[b+2]-positions[a+2])*(positions[c]-positions[a])
        - (positions[b]-positions[a])*(positions[c+2]-positions[a+2]);
      assert.ok(twice>0);
      area+=twice/2;
    }
    assert.equal(area,50);
    for (const i of vertices) {
      const [x,y,z] = positions.subarray(3*i,3*i+3);
      assert.ok(Number.isFinite(y));
      assert.ok(Math.abs(y-profile[4*i]-ground(x,z))<.0001);
      if (x+z===0) points.push([x,y,z]);
    }
    return points.sort((a,b)=>a[0]-b[0]);
  };
  const first = edge(0);
  assert.ok(first.length>10);
  assert.deepEqual(first,edge(3));
});
