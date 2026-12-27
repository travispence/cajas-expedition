import test from 'node:test';
import assert from 'node:assert/strict';
import { setLakeLevels, shapeBasins, gradeDivides, bankAtlas } from '../js/terrain/ground.js';

const square = (x,y) => [[x-1,y-1],[x+1,y-1],[x+1,y+1],[x-1,y+1]];
function basinData() {
  const nx = 20, ny = 10, cell = 40;
  const meta = { nx, ny, cell, lakes: [{ outline: square(4,4) }, { outline: square(9,4) }] };
  const heights = new Float32Array(nx*ny).fill(70);
  const samples = new Float32Array((2*nx-1)*(2*ny-1));
  const water = new Uint8Array(nx*ny), levels = [100,80];
  function waterAt(x,y) {
    if (Math.abs(4-y)>1) return;
    if (Math.abs(4-x)<=1) return levels[0];
    if (Math.abs(9-x)<=1) return levels[1];
  }
  for (let y=0; y<ny; y++) for (let x=0; x<nx; x++) {
    const h = waterAt(x,y);
    if (h === undefined) continue;
    heights[y*nx+x] = h;
    water[y*nx+x] = 1;
  }
  heights[4*nx+2] = 155;
  // The fixture starts with no split edges. Midpoints and centres lie
  // on the same triangles as the zero-relief Cajas terrain.
  for (let y=0; y<2*ny-1; y++) for (let x=0; x<2*nx-1; x++) {
    const k = (y>>1)*nx+(x>>1);
    const a = k+(x%2 && y%2 ? 1 : 0), b = k+(y%2 ? nx : x%2);
    samples[y*(2*nx-1)+x] = (heights[a]+heights[b])/2;
  }
  const shoreData = { triangulatedPatches: [{ land: [6,4,70, 5,4,100, 5,4.2,100] }] };
  return { meta, heights, water, shore: { levels, waterAt }, shoreData,
    hills: { samples, cellFlags: new Uint8Array((nx-1)*(ny-1)) } };
}

test('low lake approaches rise inland, preserve high slopes and respect adjacent levels', () => {
  const data = basinData();
  const { heights, meta, shoreData } = data;
  const snapshot = structuredClone(meta);
  const at = x => heights[4*meta.nx+x];
  const { raised } = shapeBasins(data);
  assert.ok(raised>0);
  assert.deepEqual(meta,snapshot);
  assert.equal(at(4),100);
  assert.equal(at(9),80);
  assert.equal(at(2),155);
  assert.ok(at(6)>100 && at(6)<104);
  assert.ok(at(7)>80 && at(7)<84);
  assert.equal(at(19),70);
  assert.ok(Math.abs(shoreData.triangulatedPatches[0].land[2]-at(6))<1e-4);
  assert.deepEqual(shoreData.triangulatedPatches[0].land.slice(3),[5,4,100, 5,4.2,100]);
  const midpoint = data.hills.samples[2*(4*(2*meta.nx-1)+5.5)];
  assert.ok(Math.abs(midpoint-(at(5)+at(6))/2)<1e-4);
});

test('a mapped wetland supports a low inlet instead of a raised mountain bank', () => {
  const normal=basinData(), wet=basinData();
  wet.lowland=new Uint8Array(wet.heights.length);
  const inlet=6*wet.meta.nx+4;
  wet.lowland[inlet]=255;
  shapeBasins(normal);
  shapeBasins(wet);
  assert.ok(wet.heights[inlet]>100 && wet.heights[inlet]<100.5);
  assert.ok(normal.heights[inlet]>wet.heights[inlet]+.5);
  for(let i=0;i<wet.heights.length;i++) if(i!==inlet) assert.equal(wet.heights[i],normal.heights[i]);
});

test('a lower level moves every copy of the waterline, leaving its neighbour and outline alone', () => {
  const meta = { nx:3, lakes:[{sourceId:2844,level:100},{sourceId:42,level:100}] };
  const heights = new Float32Array(9).fill(100);
  const wet = { water:[0,0,100, 1,0,100, 0,1,100], waterLakes:[0], waterHeight:100, land:[] };
  const shared = {
    water:[1,0,100, 1.25,0,100, 1,.25,100, 1.5,0,100, 2,0,100, 2,.25,100], waterLakes:[0,1],
    land:[1.25,0,100, 1.5,0,100, 2,1,120],
  };
  const shoreData = { levels:[100,100], nodes:[[0,100,1],[1,100,1],[2,100,1]], triangulatedPatches:[wet,shared] };
  setLakeLevels({meta,heights,shoreData},{lakeOffsets:{2844:-30}});
  assert.deepEqual(shoreData.levels,[70,100]);
  assert.deepEqual(shoreData.nodes,[[0,70,1],[1,70,1],[2,100,1]]);
  assert.deepEqual(Array.from(heights),[70,70,100,70,100,100,100,100,100]);
  assert.equal(wet.waterHeight,70);
  assert.equal(meta.lakes[0].mappedLevel,100);
  assert.deepEqual(shared.land,[1.25,0,70, 1.5,0,100, 2,1,120]);
  assert.deepEqual(shared.water,[1,0,70, 1.25,0,70, 1,.25,70, 1.5,0,100, 2,0,100, 2,.25,100]);
});

test('raising a lake carries dry island nodes and fractional crowns with it, once per vertex', () => {
  const meta = { nx:3, lakes:[{sourceId:72,level:89,islands:[[[.5,.5],[1.5,.5],[1.5,1.5],[.5,1.5]]]}] };
  const heights = new Float32Array(9).fill(100);
  const land = [.5,.5,100, 1,1,102, 1.2,.7,101, 1,1,102, 0,0,108];
  const shoreData = { levels:[100], nodes:[[4,102,0]], triangulatedPatches:[
    {water:[.5,.5,100, 1.5,.5,100, 1,0,100],waterLakes:[0],land},
  ] };
  setLakeLevels({meta,heights,shoreData},{lakeOffsets:{72:12.5}});
  assert.equal(shoreData.levels[0],112.5);
  assert.equal(meta.lakes[0].mappedLevel,100);
  assert.deepEqual(shoreData.nodes,[[4,114.5,0]]);
  assert.equal(heights[4],114.5);
  assert.deepEqual(land,[.5,.5,112.5, 1,1,114.5, 1.2,.7,113.5, 1,1,114.5, 0,0,108]);
  assert.throws(()=>setLakeLevels({meta,heights,shoreData},{lakeOffsets:{999:-1}}),/missing/);
});

test('an artificial hump is graded along a channel only where the basin changed', () => {
  const meta = { nx:5,ny:3,cell:40,lakes:[] };
  const shore = { waterAt:()=>undefined,patchAt:()=>null };
  const profile = [105,102,100,104,101,99,97];
  const cutGrid = x=>profile[Math.round(x*8)-8];
  const lines = [profile.map((_,i)=>[-40+5*i,0])];
  const lifts = new Float32Array(9*5);
  const data = {meta,shore,divisions:8,cutGrid,build(nodes) {
    if (!nodes.length) return null;
    const heights = new Map(nodes);
    return {has:()=>true,depthAt:(x,y)=>(heights.get(8*y*33+8*x) || 0)/100};
  }};
  assert.equal(gradeDivides(data,{lines,lifts}),null);
  lifts[2*9+3] = 4;
  const result = gradeDivides(data,{lines,lifts});
  const corrected = profile.map((h,i)=>h-result.depthAt(1+i/8,1));
  assert.ok(corrected.every((h,i)=>!i || h<=corrected[i-1]+.1));
  assert.equal(result.depthAt(1,0),0);
  assert.equal(corrected[0],105);
  assert.equal(corrected.at(-1),97);
});

test('a tributary constrains a shared station inside the receiving channel', () => {
  const meta = { nx:5,ny:3,cell:40,lakes:[] };
  const shore = { waterAt:()=>undefined,patchAt:()=>null };
  const lines = [[[-40,0],[-20,0],[0,0],[20,0]], [[0,20],[0,0]]];
  const lifts = new Float32Array(9*5).fill(2);
  const cutGrid = (x,y)=>y<1 ? 100 : x<2 ? 110 : 102;
  const data = {meta,shore,divisions:8,cutGrid,build(nodes) {
    if (!nodes.length) return null;
    const depths = new Map(nodes);
    return {has:()=>true,depthAt:(x,y)=>(depths.get(8*y*33+8*x) || 0)/100};
  }};
  const shelf=gradeDivides(data,{lines,lifts});
  const ground=(x,y)=>cutGrid(x,y)-shelf.depthAt(x,y);
  assert.equal(ground(1,1),110);
  assert.equal(ground(2,.5),100);
  assert.ok(ground(2,1)<=ground(2,.5)+.02);
  assert.ok(ground(2.5,1)<=ground(2,1)+.02);
});

test('a clipped shelf stays pinned at its wet vertices and has a matching sampled height', () => {
  const meta = { nx:3, ny:2, cell:40, lakes:[{outline:[[0,0],[.5,0],[.5,1],[0,1]]}] };
  const shore = { levels:[10], waterAt:x=>x<=.5 ? 10 : undefined, patchAt:()=>true };
  const patch = { land:[.5,0,11, .625,0,10, .5,.125,11],bed:true };
  const shelf = gradeDivides({ meta,shore,divisions:8,originalGrid:()=>9,cutGrid:()=>9,
    build(nodes) {
      assert.ok(nodes.length>0);
      assert.ok(nodes.every(([i,depth])=> (i%17)/8>.5 && depth<0));
      return { patchAt:()=>patch, has:()=>true, depthAt:()=>-1 };
    },
  });
  assert.equal(shelf.depthAt(.5,0),0);
  assert.equal(shelf.depthAt(.5625,.02),-.5);
  assert.deepEqual(shelf.patchAt(0,0,0).land,[.5,0,10, .625,0,10, .5,.125,10]);
  assert.equal(shelf.patchAt(0,0,0).land[2],10,'repeated patch reads must be idempotent');
});

test('a narrow divide supports the upper level on dry triangles between two lakes', () => {
  const meta = { nx:2,ny:2,cell:40,lakes:[] };
  const water = [.28,.1,100, .28,.4,100, .1,.2,100, .4,.1,90, .4,.4,90, .5,.2,90];
  const shore = { patchAt:()=>({water}),waterAt:x=>x<=.28 ? 100 : x>=.4 ? 90 : undefined };
  const patch = {land:[.3,.3,95, .31,.3,97, .3,.33,94]};
  const surface = gradeDivides({meta,shore,divisions:8,build:()=>({
    has:()=>true,depthAt:()=>0,patchAt:()=>patch,
  })});
  assert.equal(surface.depthAt(.28,.3),0);
  assert.equal(surface.depthAt(.4,.3),0);
  assert.ok(Math.abs(surface.depthAt(.3,.3)+5)<1e-5);
  assert.equal(surface.patchAt(0,0,0).land[2],100);
});

test('lake and channel textures use the same map axes and agree across tile borders', () => {
  const meta = { nx:9, ny:9, cell:40, lakes:[{outline:square(2.2,3)}] };
  const map = bankAtlas(meta,[[[-160,20],[160,20]]],4096);
  const { values,lookup,pitch,side,width,size,step } = map;
  function texels(x,y,dx=0) {
    const u = x/step, v = y/step;
    const i = Math.floor(u/side)+dx, j = Math.floor(v/side);
    const id = 2*(j*width+i);
    const a = (lookup[id]-1)*pitch+u-i*side+1, b = (lookup[id+1]-1)*pitch+v-j*side+1;
    return Array.from(values.slice(2*(b*size+a),2*(b*size+a)+2));
  }
  assert.deepEqual(texels(48,120),[255,0]);
  assert.deepEqual(texels(48,120,-1),texels(48,120));
  assert.deepEqual(texels(48,140),[255,255]);
  assert.deepEqual(texels(248,140),[0,255]);
  assert.ok(bankAtlas(meta,[],104).size<=104);
});
