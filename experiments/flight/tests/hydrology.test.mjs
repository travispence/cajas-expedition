import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decodeShorelines } from '../js/shore-binary.js';
import { fitShorelines } from '../js/shoreline.js';
import { extendTerrain } from '../js/terrain/east.js';
import { fitLakeBanks } from '../js/hydrology/banks.js';
import { lakeDisturbances } from '../js/hydrology/surface.js';
import { watercourses } from '../js/hydrology/drainage.js';
import { accumulation, createWetlands, mappedWetland } from '../js/hydrology/wetlands.js';
import { wetlandWays } from '../js/hydrology/wetland-shapes.js';
import { curves } from '../js/after-rain/memory.mjs';
import { channelField, fitMouth, settlePools, wetlandApproach, fitStormStage, stageHeight } from '../js/hydrology/channel.js';
import { spillSites, spillSheets } from '../js/hydrology/cascades.js';
import { riverClimate } from '../js/after-rain/reach-weather.js';
import { COVER } from '../js/scenery.js';
import { SoftwareRenderer, wetlandWindow } from '../js/software-renderer.js';
import { footingAt } from '../js/footing.js';
import { waterReading, waterStops } from '../js/hydrology/study.js';
import { limitIncision } from '../js/terrain/contact.js';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, PerspectiveCamera, Scene, Vector3 } from '../vendor/three.module.js';

async function data(name) {
  const bytes=await readFile(new URL('../data/'+name,import.meta.url));
  return name.endsWith('.json') ? JSON.parse(bytes) : bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
}
function sum(triangles,visit) {
  let total=0;
  for(let i=0;i<triangles.length;i+=9){
    const [x,y,,u,v,,p,q]=triangles.slice(i,i+9);
    const area=((u-x)*(q-y)-(v-y)*(p-x))*.5;
    visit?.(i/9,area);
    total+=area;
  }
  return total;
}

test('every extended basin stays within 1% of fitted area with dry and wet faces still sharing their bank',async()=>{
  const meta=await data('terrain.json'), shoreData=decodeShorelines(await data('shorelines.bin'));
  const field=await data('field/sites.json');
  field.zones=new Uint8Array(await data('field/zones.bin'));
  field.rivers.forEach((river,i)=>{river.line=field.drainage.lines[i];});
  extendTerrain({meta,shoreData,field,buffer:await data('terrain.bin'),lakeBuffer:await data('lake-surface.bin')},
    await Promise.all(['valley.json','cells.bin','shorelines.bin','lake-surface.bin'].map(s=>data('east/'+s))));
  const before=new Float64Array(meta.lakes.length),after=before.slice();
  const total=shoreData.triangulatedPatches.map(({land,water,waterLakes})=>
    sum(land)+sum(water,(j,a)=>before[waterLakes[j]]+=a));
  const {drainage}=watercourses(meta,field);
  const edges=fitLakeBanks(shoreData,meta,drainage.shoreContacts);
  assert.ok(edges.length/5>80000);
  assert.equal(before.length,325);
  for(const [i,{land,water,waterLakes}] of shoreData.triangulatedPatches.entries()){
    assert.equal(water.length,waterLakes.length*9);
    const filled=sum(land)+sum(water,(j,a)=>after[waterLakes[j]]+=a);
    assert.ok(Math.abs(filled-total[i])<1e-7,'Uncovered face '+i);
  }
  for(const [i,area] of before.entries())assert.ok(Math.abs(after[i]-area)<=area*.010001,'Lake '+i);
  const shore=fitShorelines(shoreData,meta,[],[]);
  for(const [i,site] of field.drainage.outlets.entries())if(site.type==='lake'){
    const [x,z]=field.drainage.lines[i].at(-1);
    assert.ok(Number.isFinite(shore.waterAt(x/meta.cell+meta.originX,(meta.ny-1)/2-z/meta.cell)),'Mouth '+i);
  }
  // Probe both normals of the bank. The water face has positive winding.
  let checked=0,matched=0;
  for(let i=0;i<edges.length;i+=115){
    const [x,y,u,v]=edges.subarray(i,i+4),length=Math.hypot(u-x,v-y);
    if(length<.015)continue;
    const dx=(y-v)/length*.0006,dy=(u-x)/length*.0006;
    const wet=shore.waterAt((x+u)/2+dx,(y+v)/2+dy);
    const dry=shore.waterAt((x+u)/2-dx,(y+v)/2-dy);
    if(Number.isFinite(wet)&&dry===undefined)matched++;
    checked++;
  }
  assert.ok(matched/checked>.997);
});

test('bog pools outlast the rain and give identical storage when a storm is rewound',()=>{
  const climate=riverClimate({},()=>0,()=>false);
  climate.setMinute(0);
  assert.equal(climate.wetlandWater(),0);
  climate.setMinute(9);
  assert.ok(climate.wetlandWater(.85)>.5);
  climate.setMinute(29);
  const held=climate.wetlandWater();
  assert.ok(held>.53 && held<=1);
  climate.setMinute(75);
  assert.equal(climate.wetlandWater(),0);
  climate.setMinute(29);
  assert.equal(climate.wetlandWater(),held);
});

test('moving rings follow the water clock, give priority to skips and clear on rewind, distance or reduced motion',()=>{
  const field=lakeDisturbances(),eye={x:0,y:2,z:0};
  const {uRingCount,uRings}=field.uniforms;
  field.add(1,0,0,1);
  const duck={};
  field.trail(duck,0,0,0);
  field.trail(duck,0,0,0);
  field.update(.4,eye,false);
  assert.equal(uRingCount.value,2);
  for(let i=0;i<50;i++)field.trail({},i*.1,0,0);
  field.update(.5,eye,false);
  assert.equal(uRingCount.value,16);
  assert.equal(uRings.value[0].w,1);
  field.update(.6,{...eye,x:100},false);
  assert.equal(uRingCount.value,0);
  field.update(.3,eye,false);
  assert.equal(uRingCount.value,0);
  field.add(1,0,0,1);
  field.update(.6,eye,true);
  assert.equal(uRingCount.value,0);
  const hits=[];
  field.onSplash=(...hit)=>hits.push(hit);
  field.add(4,0,0,.3);
  field.splash(2,3,0,1);
  assert.deepEqual(hits,[[2,3,0,1]]);
  assert.equal(uRingCount.value,0);
});

test('rendering keeps the raw network, route indices, wetland outlets and actual continuations',async()=>{
  const field=await data('field/sites.json'),meta=await data('terrain.json');
  const {lines,outlets}=field.drainage;
  const before=structuredClone(lines);
  const {drainage}=watercourses(meta,field);
  assert.deepEqual(lines,before);
  assert.equal(drainage.lines.length,373);
  assert.equal(drainage.diversions.size,10);
  assert.equal(drainage.outlets[138].target,7);
  assert.equal(outlets[138].target,139);
  assert.ok(drainage.springs.has(139));
  for(const [id,target] of drainage.diversions){
    const raw=outlets[id],from=raw.from;
    assert.deepEqual(drainage.lines[id].slice(0,from+1),before[id].slice(0,from+1));
    assert.ok(drainage.outlets[id].metres<raw.metres);
    const seen=new Set([id]);
    let j=target;
    while(drainage.outlets[j]?.type==='stream'){
      assert.ok(!seen.has(j),'cycle through reach '+j);
      seen.add(j);
      j=drainage.outlets[j].target;
    }
    const [x,z]=drainage.lines[id].at(-1);
    assert.ok(lines[target].some(([b,d],k,path)=>{
      if(!k)return false;
      const [a,c]=path[k-1];
      const length=Math.hypot(a-b,c-d);
      return Math.abs(Math.hypot(x-a,z-c)+Math.hypot(x-b,z-d)-length)<1e-5;
    }),'connector must meet a primary channel');
  }
  assert.equal(drainage.copies.size,35);
  assert.equal(drainage.loops.size,8);
  assert.equal(new Set(drainage.loops.values()).size,7);
  for(const [i,j] of drainage.copies){
    assert.deepEqual(lines[i],lines[j]);
    assert.deepEqual(drainage.lines[i],[]);
  }
  assert.deepEqual(drainage.lines[178],lines[178].slice(outlets[178].from));
  assert.equal(drainage.lines[178].length,43);
  const sites=network=>new Set(network.flatMap((line,i)=>line.length && outlets[i].type==='wetland'?[line.at(-1).join('/')]:[]));
  assert.equal(sites(lines).size,6);
  assert.deepEqual(sites(lines),sites(drainage.lines));
});

test('a skewed lake mouth fits its dry flanks separately and leaves the centreline unchanged',()=>{
  const site={x:0,z:0,dx:1,dz:0,level:40,center:1};
  const xyz=[0,40,1.2, 0,40,0, 0,40,-.8];
  const water=(x,z)=>x>Math.abs(z)*.25;
  fitMouth(site,xyz,water,()=>40);
  assert.equal(site.left,1.2);
  assert.equal(site.right,.8);
  assert.deepEqual(xyz.slice(3,6),[0,40,0]);
  for(const i of [0,6]) {
    assert.ok(!water(xyz[i],xyz[i+2]));
    assert.ok(water(xyz[i]+.001,xyz[i+2]));
  }
});

test('surface drainage counts only the catchment upstream of a sink and stops at open water',()=>{
  const meta={nx:5,ny:5};
  const basin=Float32Array.from({length:25},(_,i)=>Math.hypot(2-i%5,2-Math.floor(i/5)));
  const water=new Uint8Array(25);
  assert.equal(accumulation(meta,basin,water)[12],9);
  water[12]=1;
  basin[13]=-4;
  const routed=accumulation(meta,basin,water);
  assert.ok(routed[12]>0);
  assert.equal(routed[12]+routed[13],8);
  assert.equal(accumulation(meta,new Float32Array(25),water)[13],1);
});

test('wetland source labels are exact, even when a planting field feathers into the next cell',()=>{
  assert.equal(wetlandWays.length,32);
  assert.equal(new Set(wetlandWays.map(w=>w[0])).size,32);
  assert.equal(mappedWetland(10440,4742).id,1122465174);
  assert.equal(mappedWetland(-33,-188).id,715436408);
  assert.equal(mappedWetland(5574,-6929).id,715445229);
  assert.equal(mappedWetland(4141,-2444),undefined);
  const nx=11,ny=11,n=nx*ny,i=60;
  const x=4141,cell=40;
  // The central sample has an outlet, well away from a mapped OSM bog.
  const args={
    meta:{nx,ny,cell,originX:5-x/cell},heights:new Float32Array(n).fill(3920),water:new Uint8Array(n),
    cover:new Uint8Array(n),banks:{nearest:new Float32Array(n),owner:new Int16Array(n).fill(-1),rock:new Uint8Array(n)},
    levels:[3920],noise:()=>.5,
  };
  const stream={lines:[[[x-80,0],[x,0]]],outlets:[{type:'wetland'}]};
  const dry=createWetlands(args).at(x,0);
  const pond=createWetlands({...args,drainage:stream});
  assert.ok(pond.at(x,0)>dry+.28);
  assert.ok(pond.at(x,0)>.91);
  assert.ok(pond.at(x+120,0)<.1);
  assert.ok(pond.saturation(x,0,1)>pond.saturation(x,0,0));
  assert.equal(pond.describe(x,0).source,'Drainage outlet');
  assert.equal(pond.describe(x,0).mapped,false);
  args.cover[i]=COVER.pasture;
  const cover=createWetlands(args);
  assert.equal(cover.describe(x,0).source,'ESA WorldCover');
  assert.equal(cover.describe(x+cell,0).mapped,false);
  assert.ok(cover.at(x+cell,0)>.35);
  args.cover[i]=COVER.built;
  assert.equal(createWetlands(args).field[i],0);
  args.cover[i]=COVER.paramo;
  args.banks.owner[i]=0;
  const flat=createWetlands(args).field[i];
  args.heights[i+1]+=32;
  assert.ok(flat>80);
  assert.equal(createWetlands(args).field[i],0);
  assert.equal(createWetlands({...args,drainage:stream}).field[i],0);
  args.heights[i+1]-=32;
  args.water[i]=1;
  assert.equal(createWetlands(args).field[i],0);
  // The outlet sits on a narrow piece of dry ground in a lake cell.
  const edge=createWetlands({...args,drainage:stream,waterAt:px=>px<=x+2});
  assert.equal(edge.field[i],0);
  assert.ok(edge.grid[i]>225);
  assert.equal(edge.saturation(x+1,0),0);
  assert.ok(edge.saturation(x+3,0)>.89);
});

test('Canvas uses packed lake positions to refine the bank and carry the inlet through it',()=>{
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  const renderer=new SoftwareRenderer({getContext:()=>ctx,style:{}});
  const scene=new Scene(),camera=new PerspectiveCamera(70,1,.1,800);
  camera.position.y=3;
  camera.rotation.x=-Math.PI/2;
  // The centre texel of the 8 x 8 atlas is at the origin. A 5 m
  // sampling interval is much coarser than the nearby 25 cm tile.
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute([-5,0,-5,5,0,-5,0,0,5],3));
  geometry.setAttribute('lakeUv',new Float32BufferAttribute([.375,.625,.5,.625,.625,.5,.5,.375,.5],3));
  const lake=new Mesh(geometry);
  lake.material.uniforms={
    uBanks:{value:{image:{data:new Uint8Array(64).fill(82),width:8,height:8}}},
    uRidges:{value:{image:{data:new Uint8Array([128,0,140,255]),width:2,height:1}}},
    uWaves:{value:{image:{data:new Uint8Array(128*128*4).fill(120)}}},
  };
  lake.userData.atlasSpacing=5;
  const attributes={flowing:new Float32BufferAttribute([1],1),response:new Float32BufferAttribute([0],1)};
  renderer.setWorld({meta:{nx:1,ny:1,cell:40},summitGroup:new Group(),waterGroup:new Group().add(lake),
    streams:{mesh:{geometry:{attributes}},climate:{levels:[0],clocks:[0]}},
    windTime:0,sampleHeight:()=>0,nearbyBoulders:()=>[],rockSmash:{},digging:{},plantCuts:{}});
  const coast=new Uint8Array(256*256).fill(255);
  renderer.tread={x:0,z:0,data:new Uint8Array(512*512*4),coast};
  renderer.streamSurface={coords:[60,0,31],atlas:new Uint8Array(256*256).fill(255)};
  renderer.setSize(65,65);
  const sample=()=>{
    renderer.render(scene,camera,true);
    const i=32*65+32;
    assert.ok(renderer.depth[i]>0);
    return renderer.pixels[i];
  };
  const open=sample();
  const curve=renderer.waterSurface.curves[0];
  assert.equal(curve[32],0);
  assert.equal(curve[248],4);
  assert.ok(curve[82]>.92 && curve[82]<.93);
  const depth=curve[82];
  curve[82]=4;
  assert.notEqual(sample(),open,'bed is visible in shallow water');
  curve[82]=depth;
  assert.equal(sample(),open);
  coast.fill(0);
  const shallow=sample();
  assert.notEqual(shallow,open);
  const site={center:0,level:0,width:1,dx:0,dz:-1,inflow:true,left:.5,right:.5};
  renderer.tread.join={site,x:0,z:0};
  assert.notEqual(sample(),shallow);
  site.level=8;
  assert.equal(sample(),shallow,'a neighbouring lake at another level receives no foam');
  renderer.dispose();
  geometry.dispose();
  lake.material.dispose();
});

test('the Canvas bog tile reuses its overlap, clears vacated slots and restores wetland on return',()=>{
  let calls=0;
  const grid=new Uint8Array(41*41);
  const target={world:{meta:{nx:41,ny:41,cell:40},wetlands:{grid,saturation:(x,z)=>{
    calls++;
    return x<0 && z<0 ? .98 : .53;
  }}}};
  grid[20*41+20]=255;
  const home={x:-1,z:-2};
  const first=wetlandWindow(target,home);
  assert.equal(first.byteLength,65536);
  assert.equal(first[65535],250);
  assert.equal(first[0],135);
  const original=first.slice(),samples=calls;
  assert.ok(samples>0 && samples<65536);
  assert.equal(wetlandWindow(target,{x:28,z:-2}),first);
  assert.equal(calls,samples);
  assert.equal(wetlandWindow(target,{x:492,z:-427}),null);
  assert.ok(first.every(value=>!value));
  assert.deepEqual(wetlandWindow(target,home),original);
  assert.ok(calls>samples);
});

test('only a low, clear, inferred approach can bend into a bog',()=>{
  const line=[[-1,-3],...Array.from({length:21},(_,i)=>[2*i,0])];
  const outlet={type:'wetland',from:1,metres:40};
  const fixed=structuredClone(line),flat=()=>9,clear=()=>false;
  const shaped=wetlandApproach(line,outlet,flat,clear);
  assert.deepEqual(line,fixed);
  assert.deepEqual(shaped.slice(0,2),fixed.slice(0,2));
  assert.deepEqual(shaped.at(-1),fixed.at(-1));
  assert.ok(shaped[2][1]>1 && shaped.some(([,z],i)=>i>2 && z<-.2));
  assert.equal(wetlandApproach(line,{type:'wetland'},flat,clear),line);
  assert.equal(wetlandApproach(line,outlet,flat,clear,[[15,4]]),line);
  assert.equal(wetlandApproach(line,outlet,(x,z)=>9+z,clear),line);
  const cove=wetlandApproach(line,outlet,flat,(x,z)=>z>.1);
  assert.ok(cove.slice(1).every(([,z])=>z<=.1));
  const slope=(x,z)=>x<8 ? z*.17 : 0;
  const local=wetlandApproach(line,outlet,slope,clear);
  assert.ok(local.slice(1).every(p=>Math.abs(slope(...p))<.032));
  assert.ok(local.slice(8).some(([,z])=>Math.abs(z)>.3));
});

function profile(elevations,gap=-1){
  const positions=[],currents=[],wet=[],indices=[];
  for(const [i,y] of elevations.entries()){
    const a=i*5,b=a+5;
    for(const side of [-1,0,1,-1,1]){
      positions.push(i,y,side*3);
      wet.push(side);
      currents.push(side,i,0);
    }
    if(i!==gap && i<elevations.length-1)
      for(let j=0;j<2;j++)indices.push(a+j,b+j,a+j+1,a+j+1,b+j,b+j+1);
  }
  return {positions,currents,wet,indices};
}

function reach(ys,gap){
  const {positions,currents,wet,indices}=profile(ys,gap);
  const flow=new Float32Array(wet.length).fill(1);
  const fields=channelField(positions,indices,wet,flow);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('current',new Float32BufferAttribute(currents,3));
  geometry.setAttribute('junction',new Float32BufferAttribute(new Float32Array(flow.length),1));
  geometry.setAttribute('flowing',new Float32BufferAttribute(flow,1));
  geometry.setIndex(indices);
  fields.attach(geometry);
  return {mesh:{geometry},sections:ys.length};
}

test('packed channel state accelerates over a lip, digs a downstream pool and restarts across lake gaps',()=>{
  const streams=reach([9,9,9,7.8,7.75,7.74,7.74,7.74]);
  const {transit,hydraulic,river}=streams.mesh.geometry.attributes;
  assert.equal(transit.getX(1),0);
  for(let i=6;i<transit.count;i+=5) {
    assert.ok(transit.getX(i)>transit.getX(i-5));
    assert.equal(river.getX(i),1);
    assert.equal(transit.getX(i-1),transit.getX(i+1));
  }
  assert.ok(hydraulic.getY(11)>hydraulic.getY(6));
  assert.ok(hydraulic.getW(11)>.5);
  assert.ok(hydraulic.getZ(16)>.65);
  assert.ok(hydraulic.getX(16)>hydraulic.getX(11));
  assert.deepEqual(spillSites(streams),[{lip:11,foot:16}]);
  const split=reach([9,9,9,6,6,6],2);
  assert.equal(split.mesh.geometry.attributes.transit.getX(16),0);
  assert.deepEqual(spillSites(split),[]);
  const climb=reach([9,9,9.1,9.05,9]);
  assert.equal(climb.mesh.geometry.attributes.flowing.getX(6),0);
  assert.equal(climb.mesh.geometry.attributes.flowing.getX(11),0);
});

test('runoff follows the available drop at a lake head, a clipped gap, a ford and a change of catchment',()=>{
  const streams=reach([10,10,9.97,9.3,9.3,9.3,9.3,9.12],3);
  const geo=streams.mesh.geometry;
  const {position,junction}=geo.attributes;
  junction.setX(1,1);
  const response=new Float32BufferAttribute(new Float32Array(position.count),1);
  response.setX(31,2);
  geo.setAttribute('response',response);
  const cut=new Float32Array(position.count);
  cut[1]=cut[6]=.02;
  const chunk=new BufferGeometry();
  streams.chunks={children:[{geometry:chunk}]};
  const lift=fitStormStage(streams,cut);
  assert.equal(lift,chunk.attributes.stageLift);
  assert.equal(lift.getX(1),0);
  assert.equal(lift.getX(6),0);
  assert.ok(lift.getX(11)>0 && lift.getX(11)*stageHeight<=.0101);
  assert.equal(lift.getX(16),1);
  assert.equal(lift.getX(21),1);
  assert.ok(lift.getX(31)<1);
  for(let k=0;k<curves[0].length;k++)for(let i=6;i<position.count;i+=5){
    if(i===21)continue;
    const water=p=>position.getY(p)-cut[p]+stageHeight*lift.getX(p)*curves[response.getX(p)][k].level;
    assert.ok(water(i)<=water(i-5)+1e-6);
  }
  const fixed=fitStormStage(streams,cut,{cx:1,cz:0});
  assert.equal(fixed.getX(16),0);
  assert.equal(fixed.getX(21),0);
});

test('a falling sheet clears a convex step and only uploads when the nearby set changes',()=>{
  const streams=reach([10,10,10,9.59,7.75,7.74,7.74]);
  assert.deepEqual(spillSites(streams),[{lip:11,foot:21}]);
  const geo=streams.mesh.geometry;
  const group=new Group();
  const wet=profile([10,10,10,9.59,7.75,7.74,7.74]).wet;
  geo.setAttribute('wetSide',new Float32BufferAttribute(wet,1));
  geo.setAttribute('response',new Float32BufferAttribute(new Float32Array(wet.length),1));
  const uDetail={value:1};
  const place=spillSheets(group,streams,{uDetail});
  place(new Vector3(3,11,2));
  const [sheet]=group.children;
  assert.ok(sheet.visible);
  const {position}=sheet.geometry.attributes;
  const used=1+Math.max(...sheet.geometry.index.array.subarray(0,sheet.geometry.drawRange.count));
  assert.ok(used>20);
  for(let i=0;i<used;i++){
    const x=position.getX(i);
    const bed=x<3 ? 10-.41*(x-2) : 9.59-1.84*(x-3);
    assert.ok(position.getY(i)>bed+.015);
  }
  const version=position.version;
  place(new Vector3(8,11,2));
  assert.equal(position.version,version);
  place(new Vector3(101,1,1));
  assert.equal(sheet.visible,false);
  place(new Vector3(8,11,2));
  assert.ok(sheet.visible);
  uDetail.value=0;
  place(new Vector3(8,11,2));
  assert.equal(sheet.visible,false);
});

test('pooling stops at an authored feature and never lifts or buries a whole valley',()=>{
  const {positions,indices}=profile([10,9.85,9.96,9.8,9.91,9.69,9.69]);
  const before=positions.slice();
  settlePools(positions,indices,[],x=>x===3);
  assert.equal(positions[4],10);
  assert.equal(positions[19],positions[34]);
  assert.equal(positions[49],9.8);
  for(let k=1;k<positions.length;k+=3){
    assert.ok(positions[k]<=before[k]+.20601 && positions[k]>=before[k]-.02401);
  }
});

test('a stream eases out of a cut without climbing and cannot grade across a missing reach',()=>{
  const {mesh,sections}=reach([10,10,9,8,7.95,7.9],1);
  const depth=new Float32Array(sections*5).fill(.205);
  depth.fill(0,25);
  limitIncision(mesh.geometry,depth,sections);
  assert.ok(Math.abs(depth[21]-.05)<.001);
  assert.ok(Math.abs(depth[16]-.1)<.001);
  assert.equal(depth[1],Math.fround(.205));
  assert.equal(depth[16],depth[15]);
  assert.equal(depth[21],depth[22]);
  assert.equal(depth[25],0);
});

test('a change in storm stage or long frame can never run the drift clock backwards',()=>{
  const climate=riverClimate({},()=>0,()=>false);
  climate.levels.fill(1);
  climate.advance(60);
  const start=climate.clocks[0];
  climate.levels.fill(0);
  climate.advance(62);
  assert.ok(Math.abs(climate.clocks[0]-start-2)<.0001);
  climate.advance(62);
  assert.ok(Math.abs(climate.clocks[0]-start-2)<.0001);
  climate.advance(0);
  assert.ok(climate.clocks.every(t=>t===0));
});

test('a deeper pool slows wading while preserving the splash family, dry stones and the gravel bar',()=>{
  const cell={y:.14,speed:0};
  const world={streamBanks:{channel:()=>cell},sampleHeight:()=>0};
  const shallow=footingAt(world,0,0);
  cell.y=.56;
  const pool=footingAt(world,0,0);
  assert.equal(pool.id,'stream');
  assert.ok(pool.pace<shallow.pace && pool.stride<shallow.stride);
  cell.speed=3;
  assert.ok(footingAt(world,0,0).pace<pool.pace);
  world.sampleBase=()=>0;
  assert.equal(footingAt(world,0,0,.84).id,'rock');
  cell.shingle=true;
  assert.equal(footingAt(world,0,0).id,'gravel');
});

test('the water walk samples its actual channel and distinguishes wetland estimates from mapped sites',()=>{
  const [falls,,lake,bog]=waterStops;
  const frame={wetness:.7,wind:{x:5,z:-3}};
  const world={
    streamBanks:{channel:(x,z)=>x===falls.channel[0] && z===falls.channel[1] ? {depth:.423,speed:1.45,dx:0,dz:1} : null},
    lakes:[{name:'Luspa',waterLevel:3800,outline:[[0,0],[0,1],[1,1],[1,0]]}],
    wetlands:{describe:()=>({source:'Lake margin',saturation:.78}),saturation:()=>.78},
  };
  const stream=waterReading(world,falls,frame);
  assert.match(stream.title,/42 cm deep .* m\/s S$/);
  assert.match(waterReading(world,lake,frame).title,/Waves NE/);
  assert.match(waterReading(world,bog,frame).note,/Terrain estimate/);
  world.wetlands.describe=()=>({mapped:true,source:'OpenStreetMap',way:2345,saturation:.78});
  assert.equal(waterReading(world,bog,frame).way,2345);
  for(const view of [falls,lake,bog])assert.doesNotMatch(waterReading(world,view,frame).shape,/NaN|Infinity/);
});
