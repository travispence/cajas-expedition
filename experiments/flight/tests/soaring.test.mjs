import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene, PerspectiveCamera, Mesh, MeshBasicMaterial, PlaneGeometry, Group, Float32BufferAttribute} from '../vendor/three.module.js';
import {SoftwareRenderer} from '../js/software-renderer.js';
import {createSoaring,makeThermals,nearestThermal,thermalLift} from '../js/soaring.js';
import {advancePilot,createPilot} from '../js/motion.js';

const world={width:20000,depth:20000,baseElevation:3000,sampleHeight:()=>800,sampleBase:()=>800,sampleWater:()=>false};
const columns=makeThermals(world);
const start=()=>({...createPilot(),mode:'flight',cruising:true,x:-1800,z:-60,y:1070,heading:140*Math.PI/180,pitch:0});

test('Canvas and WebGL both keep a continuous centre and feather the edges of each thermal',t=>{
  const previous=globalThis.document;
  t.after(()=>{globalThis.document=previous;});
  globalThis.document={getElementById:()=>({querySelector:()=>({})})};
  function plume(software){
    const scene=new Scene();
    createSoaring(scene,world,{wingtips:[]},false,{software});
    return scene.getObjectByName('Thermal currents').children[0].geometry;
  }
  const canvas=plume(true), webgl=plume(false);
  assert.ok(canvas.index.count<webgl.index.count);
  for(const mesh of [canvas,webgl]){
    assert.equal(mesh.attributes.position.count,mesh.attributes.color.count);
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count));
    const color=mesh.attributes.color;
    assert.equal(color.itemSize,4);
    let peak=0;
    for(let i=0;i<color.count;i+=3){
      assert.equal(color.getW(i),0);
      peak=Math.max(peak,color.getW(i+1));
      assert.equal(color.getW(i+2),0);
    }
    assert.ok(peak>.95);
    // The training approach sees the whole column. A single diagonal band
    // leaves half the column empty at most heights.
    const p=mesh.attributes.position;
    const sectors=Array.from({length:4},()=>new Set());
    for(let i=0;i<p.count;i++){
      const band=Math.floor(p.getY(i)/80);
      sectors[band]?.add((p.getX(i)>0?2:0)+(p.getZ(i)>0?1:0));
    }
    assert.deepEqual(sectors.map(s=>s.size),[4,4,4,4]);
    mesh.dispose();
  }
});

test('Canvas blends thermals against the sky and behind the player without writing depth',()=>{
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  const renderer=new SoftwareRenderer({getContext:()=>ctx,style:{}});
  renderer.setSize(60,48);
  renderer.setWorld({meta:{nx:1,ny:1,cell:40},summitGroup:new Group(),waterGroup:new Group(),
    windTime:0,sampleHeight:()=>-500,rockSmash:{},digging:{},plantCuts:{}});
  const camera=new PerspectiveCamera(65,60/48,.1,100);
  const scene=new Scene();
  const current=new Mesh(new PlaneGeometry(7,7),new MeshBasicMaterial({color:0xffc747,transparent:true,depthWrite:false}));
  current.name='Thermal currents';
  current.position.z=-4;
  const player=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({color:0x294b35}));
  player.name='Player characters';
  player.position.z=-2;
  scene.add(current,player);
  function sample(opacity) {
    current.material.opacity=opacity;
    renderer.render(scene,camera,true);
    return renderer.pixels.slice();
  }
  current.visible=false;
  const background=sample(0);
  const depth=renderer.depth.slice();
  current.visible=true;
  assert.deepEqual(sample(0),background);
  const faint=sample(.25), bright=sample(.5);
  const sky=9*60+15, hiker=24*60+30;
  for (const [i,colour] of [255,199,71].entries()) {
    const component=p=>(p[sky]>>>(8*i))&255;
    for(const [alpha,frame] of [[.25,faint],[.5,bright]]){
      const expected=component(background)*(1-alpha)+colour*alpha;
      assert.ok(Math.abs(component(frame)-expected)<=1);
    }
  }
  // Vertex alpha attenuates the material at every sample. Dropping entire
  // triangles, as on the edges of moss colonies, would leave visible holes.
  current.geometry.setAttribute('color',new Float32BufferAttribute(Array(4).fill([1,1,1,.5]).flat(),4));
  current.material.vertexColors=true;
  assert.deepEqual(sample(.5),faint);
  assert.ok(depth[sky]===0 && depth[hiker]>0);
  assert.equal(bright[hiker],background[hiker]);
  assert.deepEqual(renderer.depth,depth);
  renderer.dispose();
  for(const obj of [current,player]){obj.geometry.dispose();obj.material.dispose();}
});

test('Luspa approach and a sustained turn climb without flapping, then taper at cloud base',()=>{
  const p=start(), column=nearestThermal(columns,p);
  assert.equal(thermalLift(column,p),0);
  for(let i=0;i<500;i++){
    const lift=thermalLift(column,p);
    advancePilot(p,{turn:i>=119 ? 1:0,thermalLift:lift},.04,world);
  }
  assert.ok(p.y>1120 && p.flight.thermalGain>50);
  assert.equal(p.flight.phase,'thermal');
  assert.equal(thermalLift(column,{...p,y:column.top}),0);
  assert.equal(thermalLift(column,{...p,y:column.y-50}),0);
  const y=p.y;
  p.cruising=false;
  advancePilot(p,{thermalLift:8},.04,world);
  assert.equal(p.y,y);
});

test('dive carries speed into the level glide and the skim assist clears water',()=>{
  const p={...start(),pitch:-.61};
  const lake={...world,sampleWaterLevel:()=>840};
  for(let i=0;i<120;i++)advancePilot(p,{thermalLift:0},.04,lake);
  assert.ok(p.flight.airspeed>38);
  assert.equal(p.flight.phase,'dive');
  p.pitch=0;
  for(let i=0;i<30;i++)advancePilot(p,{thermalLift:0},.04,lake);
  assert.ok(p.flight.airspeed>34);
  p.pitch=-.51;
  for(let i=0;i<390;i++){
    advancePilot(p,{thermalLift:0},.04,lake);
    assert.ok(p.y>=843);
  }
  assert.ok(p.flight.skim>50);
  assert.equal(p.flight.phase,'skim');
});
