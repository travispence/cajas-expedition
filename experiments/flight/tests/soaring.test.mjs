import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from '../vendor/three.module.js';
import {createSoaring,makeThermals,nearestThermal,thermalLift} from '../js/soaring.js';
import {advancePilot,createPilot} from '../js/motion.js';

const world={width:20000,depth:20000,baseElevation:3000,sampleHeight:()=>800,sampleBase:()=>800,sampleWater:()=>false};
const columns=makeThermals(world);
const start=()=>({...createPilot(),mode:'flight',cruising:true,x:-1800,z:-60,y:1070,heading:140*Math.PI/180,pitch:0});

test('Canvas keeps continuous thermal strips while WebGL feathers the edges',t=>{
  const previous=globalThis.document;
  t.after(()=>{globalThis.document=previous;});
  globalThis.document={getElementById:()=>({querySelector:()=>({})})};
  function plume(software){
    const scene=new Scene();
    createSoaring(scene,world,{wingtips:[]},false,{software});
    return scene.getObjectByName('Thermal currents').children[0].geometry;
  }
  const canvas=plume(true), webgl=plume(false);
  assert.equal(canvas.attributes.color.itemSize,3,'RGBA triggers whole-face dithering on Canvas');
  assert.equal(webgl.attributes.color.itemSize,4);
  assert.ok(canvas.index.count<webgl.index.count);
  for(const mesh of [canvas,webgl]){
    assert.equal(mesh.attributes.position.count,mesh.attributes.color.count);
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count));
    mesh.dispose();
  }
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
