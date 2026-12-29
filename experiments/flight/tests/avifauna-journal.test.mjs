import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { birdGuide, birdById } from '../js/avifauna/guide.js';
import { clueFor, discovery, indexName, isMystery, valleyAt, valleyBirds, behaviorList,
  loadHearings, rememberHearing, illustrationArea, sheetFor } from '../js/avifauna/journal.js';
import { matchingEntries, directionTo, notebookPoint } from '../js/avifauna/index-entries.js';
import { observedBehaviors } from '../js/photo-wildlife.js';

import {groups, species, progress, photoReward, nextFind, fieldClue, category} from '../js/nature-guide.js';
import {FAUNA} from '../js/fauna/species.js';
import {fish} from '../js/fishing/round.js';
import {journalPlants, plantSubject} from '../botanical/plants.js';
import {valleyAnimals} from '../js/llaviucu/fauna-list.js';
import {lakeAnimals,lakePlants} from '../js/llaviucu/lake-guide.js';

const toucan=birdById.get('mountain-toucan');
const played={id:toucan.id,at:7312,place:'Laguna Llaviucu',file:'avifauna/call.mp3',
  gamePoint:{x:10985,z:4752,elevation:3151}};
const world={centerX:0,width:50000,depth:42000,baseElevation:3000,
  sampleWaterLevel:()=>undefined,sampleHeight:()=>149};
const storage=()=>({
  rows:null, getItem(){return this.rows;}, setItem(key,value){this.rows=value;},
});
test('every numbered bird has one unique, shippable illustration and an individual field clue',()=>{
  const files=JSON.parse(readFileSync(new URL('../../../files.json',import.meta.url)));
  const cells=new Set(),titles=new Set(),hints=new Set();
  for(const bird of birdGuide) {
    const {title,hint}=clueFor(bird);
    assert.ok(title.length>5 && hint.length>24,title);
    titles.add(title);hints.add(hint);
    assert.ok(!hint.includes(bird.latin));
    const {name,row,col,side}=sheetFor(bird.number);
    cells.add([name,row,col].join('-'));
    const {l,t,width,height}=illustrationArea(bird);
    assert.ok(l>=0 && t>=0 && l+width<=1.00001 && t+height<=1.00001);
    assert.ok(row<side && col<side && width>=.25 && height>=.25);
    const path='/experiments/flight/data/avifauna/'+name+'.webp';
    assert.ok(files.includes(path),path);
    const data=readFileSync(new URL('../data/avifauna/'+name+'.webp',import.meta.url));
    assert.equal(data.toString('ascii',8,12),'WEBP');
  }
  assert.equal(cells.size,145);
  assert.equal(hints.size,145);
  assert.equal(titles.size,145);
});

test('journal masks identities until a photo, including searches, guide links and unphotographed calls',()=>{
  const pages=new Map(),hearings=new Map(),input={pages,hearings,personal:true};
  const find=query=>matchingEntries({...input,query});
  assert.equal(discovery(toucan,pages,hearings),'unknown');
  assert.equal(indexName(toucan,'unknown'),'Call in the canopy');
  for(const query of ['Tucán',toucan.latin,'mountain-toucan'])assert.equal(find(query).length,0);
  assert.deepEqual(find('063'),[toucan]);
  assert.equal(matchingEntries({...input,query:'',heardOnly:true}).length,0);
  assert.equal(discovery(toucan,pages,hearings,true),'unknown');
  assert.equal(indexName(toucan,'recorded'),toucan.name);
  assert.deepEqual(matchingEntries({...input,personal:false,query:'tucan'}),[toucan]);
  assert.equal(pages.size+hearings.size,0);
  hearings.set(played.id,played);
  const state=discovery(toucan,pages,hearings);
  assert.ok(isMystery(state));
  assert.equal(indexName(toucan,state),'Call in the canopy');
  assert.deepEqual(find('canopy').filter(e=>e===toucan),[toucan]);
  assert.equal(find('Tucán').length,0);
  assert.deepEqual(matchingEntries({...input,heardOnly:true,query:''}),[toucan]);
  pages.set(toucan.id,{...toucan,first:{place:'Llaviucu'},featured:{place:'Llaviucu'},note:'bright yellow flank'});
  assert.equal(discovery(toucan,pages,hearings),'recorded');
  assert.deepEqual(find('bright yellow flank'),[toucan]);
  assert.deepEqual(find(toucan.latin),[toucan]);
  assert.equal(matchingEntries({...input,heardOnly:true,query:''}).length,0);
  assert.equal(matchingEntries({...input,missing:true,query:''}).length,144);
});

test('earliest clip and location survive replay, concurrent windows, storage failure and malformed saves',()=>{
  const store=storage(),windowA=loadHearings(store),windowB=loadHearings(store);
  assert.ok(!rememberHearing(windowA,{...played,id:'not-a-bird'},store));
  assert.ok(rememberHearing(windowA,played,store));
  assert.ok(!rememberHearing(windowA,{...played,at:8888},store));
  const other={...played,at:9050,id:'teal',file:'different.mp3'};
  assert.ok(rememberHearing(windowB,other,store));
  assert.deepEqual([...loadHearings(store).values()],[played,other]);
  assert.deepEqual(loadHearings({getItem:()=>'{'}),new Map());
  const expired={getItem(){throw Error('unavailable');},setItem(){throw Error('unavailable');}};
  const tab=loadHearings(expired);
  assert.ok(rememberHearing(tab,played,expired));
  assert.equal(tab.get(played.id),played);
});

test('the opening landscape and nearby birds respond to game position without creating observations',()=>{
  const forest=valleyAt({x:10940,z:4860},world);
  assert.equal(forest.title,'Laguna Llaviucu');
  assert.equal(forest.elevation,3149);
  const trail=valleyAt({x:8298,z:4116},world,'Ruta 7 · Upper montane forest');
  assert.equal(trail.title,'Ruta 7 · Llaviucu');
  assert.ok(trail.forest);
  const high=valleyAt({x:2890,z:-2260},{...world,sampleWaterLevel:()=>917.6});
  assert.equal(high.title,'Laguna Toreadora');
  assert.equal(high.elevation,3918);
  const pages=new Map(),heard=new Map();
  const row=context=>valleyBirds(context,pages,heard);
  assert.ok(row(forest).includes(toucan));
  assert.ok(!row(high).includes(toucan));
  assert.equal(pages.size+heard.size,0);
  heard.set('teal',{...played,id:'teal'});
  assert.ok(row(forest).some(b=>b.id==='teal'));
  assert.equal(new Set(row(forest)).size,5);
});

test('the atlas distinguishes a habitat suggestion, a sound, a photo and an out-of-bounds position',()=>{
  const habitat=notebookPoint(world,toucan,null);
  assert.ok(!habitat.heard && !habitat.photographed);
  const call=notebookPoint(world,toucan,played);
  assert.ok(call.heard && !call.photographed);
  const photo=notebookPoint(world,toucan,{gamePoint:played.gamePoint});
  assert.ok(!photo.heard && photo.photographed);
  assert.equal(photo.x,played.gamePoint.x);
  assert.deepEqual(notebookPoint(world,toucan,{place:'old gallery'}),habitat);
  assert.equal(notebookPoint(world,null,{gamePoint:{x:10940,z:89000}}),undefined);
  const home={x:0,z:0};
  for (const [x,z,expect] of [[-21,-20,'30 m NW of you'],[0,12,'10 m S of you'],
    [2280,0,'2.3 km E of you'],[1,1,'At your position']]) {
    assert.equal(directionTo({x,z},home),expect);
  }
});

test('behavior marks reflect the movement and activity in the actual exposure',()=>{
  const perched=observedBehaviors({animal:{mode:'perch'},activity:'Preening on a branch'});
  const flight=observedBehaviors({animal:{mode:'air'},activity:'Gliding above the lake'});
  const seen=behaviorList(toucan,[...perched,...flight,...perched]);
  assert.deepEqual(seen.filter(row=>row.observed).map(row=>row.label).sort(),['Gliding','In flight','Perched','Preening']);
  assert.equal(seen.find(row=>row.label==='Feeding').observed,false);
  assert.deepEqual(observedBehaviors({animal:{mode:'water'},activity:'Dabbling in the shallows'}),['Swimming','Feeding']);
});

test('life list matches the camera identities and all illustrations fit their sheets',()=>{
  assert.equal(species.size,225);
  const files=JSON.parse(readFileSync(new URL('../../../files.json',import.meta.url)));
  const all=[...birdGuide.map(b=>b.id),...Object.keys(FAUNA),'red-dragonfly','hyalella-cajasi',
    ...Object.values(fish).map(f=>f.id),...journalPlants.map(p=>plantSubject(p.id).id),
    ...[...valleyAnimals,...lakeAnimals,...lakePlants].map(e=>e.id)];
  assert.deepEqual(new Set(species.keys()),new Set(all));
  const cells=new Set();
  for(const [id,item] of species) {
    assert.ok(item.name && item.notes?.length>10 && item.habitat,id);
    const clue=fieldClue(item);
    assert.ok(clue.title && clue.hint.length>20,id);
    const area=illustrationArea(item);
    const {name,l,t,width,height}=area;
    assert.ok(files.includes('/experiments/flight/data/avifauna/'+name+'.webp'),id);
    assert.ok(l>=0 && t>=0 && l+width<=1.00001 && t+height<=1.00001,id);
    cells.add(JSON.stringify(area));
  }
  assert.equal(cells.size,all.length);
  assert.equal(groups.plants.filter(item=>item.stop).length,18);
  const shrubs=groups.plants.filter(item=>item.shrubWatch);
  assert.equal(shrubs.length,5);
  for (const item of shrubs) {
    assert.ok(['flowers','scrub'].includes(birdById.get(item.shrubWatch)?.zone),item.id);
  }
  assert.deepEqual(progress(species),{birds:145,animals:23,plants:57,total:225});
});

test('prior photos count once across groups, preview models and calls do not, and clues run to completion',()=>{
  const pages=new Map([['teal',{observations:4}],['plant:vallea',{}],['rabbit',{}],['shark',{}]]);
  const heard=new Map([[toucan.id,played]]);
  assert.deepEqual(progress(pages),{birds:1,plants:1,animals:1,total:3});
  assert.equal(category('shark'),undefined);
  assert.equal(nextFind(pages,heard,[toucan]).id,toucan.id);
  assert.equal(nextFind(pages,heard,[],'rabbit').id,'deer');
  assert.equal(nextFind(pages,heard,[],'plant:vallea').id,'plant:salvia');
  let after;
  for(let i=3;i<species.size;i++){
    const find=nextFind(pages,heard,[toucan],after);
    assert.ok(find && !pages.has(find.id));
    after=find.id;
    pages.set(after,{});
  }
  assert.equal(nextFind(pages,heard,[toucan],after),undefined);
  assert.equal(progress(pages).total,species.size);
});

test('a name becomes searchable after a photo while undiscovered plants and animals are found by clue or habitat',()=>{
  for(const id of ['deer','plant:puya-clava-herculis','rainbow-trout']) {
    const item=species.get(id),pages=new Map(),hearings=new Map();
    const find=(query,zone,missing)=>matchingEntries({pages,hearings,personal:true,group:groups[category(id)],query,zone,missing});
    assert.ok(!find(item.name).includes(item));
    assert.ok(find(item.title).includes(item));
    assert.ok(find('',item.habitat).includes(item));
    pages.set(id,{});
    assert.ok(find(item.name).includes(item));
    assert.ok(!find(item.name,'',true).includes(item));
  }
});

test('first exposures can complete individual sections or the full list, once',()=>{
  const known=new Set(['library-model']);
  assert.equal(photoReward(['library-model'],known).message,'');
  for (const key of ['animals','plants','birds']) {
    const added=groups[key].map(e=>e.id);
    for (const id of added) known.add(id);
    const award=photoReward([added.at(-1)],known);
    assert.equal(award.stage,{animals:'Animals complete',plants:'Plants complete',birds:'Life list complete'}[key]);
    assert.equal(photoReward([],known).message,'');
    assert.equal(award.total,known.size-1);
  }
  assert.equal(photoReward([],known).tally,species.size+' / '+species.size+' found');
  assert.equal(photoReward(['rabbit','deer'],new Set(['rabbit','deer'])).message,'2 new field records · 2 / '+species.size+' found');
});

test('suggestions skip unrendered mammals in Canvas without counting them as found',()=>{
  const known=new Set([...species.values()].filter(e=>!e.mammal).map(e=>e.id));
  assert.equal(progress(known).total,species.size-Object.keys(FAUNA).length);
  assert.equal(nextFind(known,new Map(),[],null,{mammals:false}),undefined);
  assert.equal(nextFind(known,new Map(),[]).id,'rabbit');
  known.delete('red-dragonfly');
  assert.equal(nextFind(known,new Map(),[],null,{mammals:false}).id,'red-dragonfly');
});
