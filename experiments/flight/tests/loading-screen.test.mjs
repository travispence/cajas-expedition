import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {birdGuide} from '../js/avifauna/guide.js';
import {CONTOUR,contourTracer,elevationScale,estimate,pace} from '../js/loading/contours.js';
import {animals,lineup} from '../js/loading/tips.js';

const root=new URL('../../../',import.meta.url), flight=new URL('../',import.meta.url);
const text=path=>readFileSync(new URL(path,flight),'utf8');
const terrain=()=>{
  const {nx:width,ny:height}=JSON.parse(text('data/terrain.json')), raw=readFileSync(new URL('data/terrain.bin',flight));
  const samples=new Uint16Array(raw.buffer,raw.byteOffset,width*height);
  return {width,height,heights:Float32Array.from(samples,v=>(v&0x7fff)*.25)};
};

test('loading animals show the same elevations as the bird guide',()=>{
  const guide=new Map(birdGuide.map(card=>[card.id,card]));
  const birds=animals.filter(animal=>animal.lives);
  assert.ok(birds.length>=8);
  for(const animal of birds) {
    const card=guide.get(animal.guide??animal.id);
    assert.ok(card,animal.id+' is missing from the bird guide');
    assert.deepEqual(animal.lives,[card.min,card.max],animal.id);
  }
});

test('every loading animal has its picture and a tip for every way to play',()=>{
  for(const animal of animals) {
    assert.ok(existsSync(new URL('data/loading/'+animal.id+'.webp',flight)),animal.id);
    assert.ok(animal.tips.length);
    for(const tip of animal.tips) for(const device of ['keyboard','touch','controller']) {
      assert.ok(tip[device]?.length>20,animal.id+' '+device);
      assert.equal(tip[device].split('[').length,tip[device].split(']').length);
      if(device==='controller') assert.doesNotMatch(tip[device],/\[|\bTap\b/,animal.id);
    }
  }
});

test('the condor opens and no animal repeats in one loading screen',()=>{
  for(let seed=0;seed<50;seed++) {
    let n=seed;const random=()=>(n=(n*16807+11)%2147483647)/2147483647;
    const slides=lineup('touch',{count:7,random}), ids=slides.map(slide=>slide.id);
    assert.equal(ids[0],'condor');
    assert.equal(new Set(ids).size,7);
    assert.ok(slides.every(slide=>typeof slide.tip==='string'));
  }
});

test('contours close into loops so the ground below them can be filled',()=>{
  const {width,height,heights}=terrain(), trace=contourTracer(heights,width,height), scale=elevationScale(heights);
  assert.ok(scale.low<scale.high);
  let loops=0;
  for(let level=Math.ceil(scale.low/CONTOUR)*CONTOUR;level<scale.high;level+=CONTOUR*4) for(const loop of trace(level)) {
    loops++;
    assert.ok(loop.length>=6,'a loop needs an area');
    assert.ok(Array.from(loop).every(Number.isFinite));
  }
  assert.ok(loops>20);
});

test('the climb never runs backwards or claims a step that has not finished',()=>{
  const {heights}=terrain(), scale=elevationScale(heights);
  for(let percent=1;percent<=100;percent++) {
    assert.ok(pace(percent)>=pace(percent-1));
    assert.ok(scale.at(percent/100)>=scale.at((percent-1)/100));
    let last=pace(percent);
    for(let seconds=0;seconds<=120;seconds+=2) {
      const now=estimate(percent,seconds);
      assert.ok(now>=last-1e-9,`${percent}% at ${seconds}s`);
      assert.ok(now<=1);
      last=now;
    }
    if(percent<100) assert.ok(last<1,'only a finished load reaches the summit');
  }
  assert.equal(estimate(100,0),1);
});

test('the server and Android package receive every loading file',()=>{
  const listed=new Set(JSON.parse(readFileSync(new URL('files.json',root),'utf8')));
  const folder=path=>readdirSync(new URL(path,flight)).filter(name=>!name.startsWith('.')).map(name=>'/experiments/flight/'+path+name);
  for(const path of [...folder('js/loading/'),...folder('data/loading/'),...folder('fonts/')]) assert.ok(listed.has(path),path);
});
