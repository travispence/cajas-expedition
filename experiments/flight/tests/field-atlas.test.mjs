import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createAtlasProgress,ATLAS_KEY,nextLake} from '../js/atlas-progress.js';
import {sites,atlasRoutes} from '../js/atlas-stories.js';

const meta=JSON.parse(readFileSync(new URL('../data/terrain.json',import.meta.url)));
const width=(meta.nx-1)*meta.cell,depth=(meta.ny-1)*meta.cell;
const lakes=meta.lakes.map(l=>({...l,worldX:l.x*meta.cell-width/2,worldZ:depth/2-l.y*meta.cell}));
const world={width,depth,meta,lakes};
function shelf(raw=null) {
  return {getItem:()=>raw,setItem(key,value){assert.equal(key,ATLAS_KEY);raw=value;}};
}

test('all nine sites have distinct lake records and fit inside the playable terrain',()=>{
  assert.equal(new Set(sites.map(s=>s.id)).size,9);
  assert.equal(new Set(sites.map(s=>s.lakeId)).size,9);
  for(const site of sites){
    const lake=lakes.find(l=>l.sourceId===site.lakeId);
    assert.ok(lake?.name.includes(site.name),site.name);
    assert.ok(Math.abs(site.x)<width/2 && Math.abs(site.z)<depth/2);
  }
});

test('a whole lake can be charted from its visible bank even when its centre is outside the terrain',()=>{
  const atlas=createAtlasProgress(world,sites,shelf());
  assert.equal(atlas.water.length,307);
  const partial=atlas.water.filter(({lake})=>Math.abs(lake.worldX)>width/2||Math.abs(lake.worldZ)>depth/2);
  assert.equal(partial.length,6);
  for(const pool of partial){
    assert.ok(Math.abs(pool.x)<=width/2 && Math.abs(pool.z)<=depth/2);
    atlas.move({...pool,mode:'walk'},1);
    assert.equal(pool.charted,true,pool.lake.name);
  }
});

test('a jump uncovers both ends, leaves intervening terrain blank and survives a reload',()=>{
  const save=shelf(), atlas=createAtlasProgress(world,sites,save);
  const across=atlas.water.find(({lake})=>lake.name==='Toglla Cocha');
  atlas.move({mode:'flight',x:-7000,z:0},0);
  atlas.move({mode:'flight',x:7000,z:0},1);
  assert.equal(across.charted,false);
  assert.ok(atlas.count>0);
  atlas.flush();
  const restored=createAtlasProgress(world,sites,save);
  assert.deepEqual(restored.water.filter(w=>w.charted),atlas.water.filter(w=>w.charted));
  restored.move({mode:'flight',x:0,z:0},2);
  assert.ok(restored.count>atlas.count);
});

test('lake searches offer a new shoreline, exclude discoveries and can finish the entire crop',()=>{
  const atlas=createAtlasProgress(world,sites,shelf());
  const pilot={...sites[0],mode:'walk'};
  atlas.move(pilot,0);
  const first=nextLake(atlas.water,pilot);
  assert.ok(first.lake.name);
  const second=nextLake(atlas.water,pilot,new Set([first]));
  assert.notEqual(second,first);
  const third=nextLake(atlas.water,pilot,new Set([first,second]));
  assert.ok(!third.lake.name || third.lake.name==='S/N');
  for(let n=1;n<=atlas.water.length;n++){
    const next=nextLake(atlas.water,pilot);
    if(!next)break;
    assert.ok(!next.charted);
    const count=atlas.count;
    pilot.x=next.x;pilot.z=next.z;
    atlas.move(pilot,n);
    assert.ok(next.charted && atlas.count>count);
  }
  assert.equal(atlas.count,307);
  assert.equal(nextLake(atlas.water,pilot),null);
});

test('nicknames are local to charted, nameless lakes and clearing them survives a second trip',()=>{
  const save=shelf(),book=createAtlasProgress(world,sites,save);
  const pond=book.water.find(p=>!p.lake.name);
  const named=book.water.find(p=>p.lake.name==='Toreadora');
  assert.equal(book.nickname(pond,'Hidden'),false);
  book.move({...pond,mode:'walk'},0);
  book.move({...named,mode:'walk'},1);
  assert.equal(book.nickname(named,'Another Toreadora'),false);
  assert.equal(book.nickname(pond,'  Quiet water  '),true);
  const findPond=()=>createAtlasProgress(world,sites,save).water.find(p=>p.lake===pond.lake);
  assert.equal(findPond().nickname,'Quiet water');
  assert.ok(!pond.lake.name);
  const second=createAtlasProgress(world,sites,save);
  book.nickname(pond,'');
  second.visit(sites[0]);
  assert.ok(!findPond().nickname);
});

test('prints need a visit, widen the map once and light up only the earned routes',()=>{
  const book=createAtlasProgress(world,sites,shelf());
  const print=id=>{
    const site=sites.find(s=>s.id===id);
    assert.equal(book.ink(site),false);
    assert.equal(book.visit(site),true);
    assert.equal(book.visit(site),false);
    const before=book.count;
    assert.equal(book.ink(site),true);
    assert.ok(book.count>before);
    assert.equal(book.ink(site),false);
  };
  print('toreadora');
  assert.deepEqual(atlasRoutes(book.prints),[9]);
  print('mamamag');print('luspa');
  assert.deepEqual(atlasRoutes(book.prints),[9]);
  print('burines');
  assert.deepEqual(atlasRoutes(book.prints),[9,7]);
});

test('two trips merge prints and explored terrain without overwriting the guided save',()=>{
  const save=shelf(),a=createAtlasProgress(world,sites,save),b=createAtlasProgress(world,sites,save);
  a.visit(sites[0]);a.ink(sites[0]);
  const first=a.count;
  b.visit(sites.at(-1));b.ink(sites.at(-1));
  const restored=createAtlasProgress(world,sites,save);
  assert.deepEqual([...restored.prints].sort(),['ankas','toreadora']);
  assert.ok(restored.count>first);
});

test('blocked or damaged storage leaves the trip playable and preserves unreadable data',()=>{
  const damaged=shelf('invalid data');
  for(const storage of [damaged,{getItem:()=>null,setItem(){throw Error('quota');}}]){
    const book=createAtlasProgress(world,sites,storage);
    book.visit(sites[0]);book.ink(sites[0]);
    assert.equal(book.saved,false);
    assert.ok(book.prints.has('toreadora'));
  }
  assert.equal(damaged.getItem(ATLAS_KEY),'invalid data');
});
