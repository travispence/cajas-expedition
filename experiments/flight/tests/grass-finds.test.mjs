import test from 'node:test';
import assert from 'node:assert/strict';
import {plantCollection} from '../js/grass-finds.js';

const pose={x:0,y:100,z:0,heading:0};
const root={x:.2,y:100,z:-1.8,delay:.14};
const hits=[{x:1,y:100,z:-.5,delay:.04},root];

test('only fresh cuts roll and the first keepsake surfaces within three productive swings',()=>{
  let rolls=0;
  const bag=plantCollection(null,()=>{rolls++;return .99;});
  assert.equal(bag.roll([],pose),null);
  assert.equal(rolls,0);
  assert.equal(bag.roll(hits,pose),null);
  assert.equal(rolls,1);
  assert.equal(bag.roll([root],pose),null);
  assert.equal(bag.roll([],pose),null);
  const drop=bag.roll(hits,pose);
  assert.equal(drop.root,root);
  assert.equal(drop.item.id,'star');
  assert.deepEqual(bag.counts('grass'),[0,0,0,1]);
  bag.tick(2);
  for(let i=0;i<4;i++)assert.equal(bag.roll(hits,pose),null);
  assert.equal(bag.roll(hits,pose).count,2);
});

test('the pickup has time to play and duplicate finds still count after a reload',()=>{
  const data=new Map();
  const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const bag=plantCollection(store,()=>0);
  assert.equal(bag.roll(hits,pose).count,1);
  bag.tick(1.3);
  assert.equal(bag.roll(hits,pose),null);
  bag.tick(.5);
  assert.equal(bag.roll(hits,pose).count,2);
  const restored=plantCollection(store);
  assert.deepEqual(restored.counts('grass'),[2,0,0,0]);
  assert.equal(data.size,1);
});

test('unavailable storage leaves a playable collection and long duplicate runs resolve',()=>{
  const denied=()=>{throw Error('private profile');};
  const bag=plantCollection({getItem:denied,setItem:denied},()=>0);
  for(let i=0;i<13;i++) {
    bag.tick(2);
    bag.roll(hits,pose);
  }
  const counts=bag.counts('grass');
  assert.ok(counts.every(n=>n>0));
  assert.equal(counts.reduce((a,b)=>a+b),13);
});

test('the same roll favours a different keepsake immediately after a find',()=>{
  const bag=plantCollection(null,()=>.25);
  assert.equal(bag.roll(hits,pose).item.id,'sun');
  bag.tick(2);
  assert.equal(bag.roll(hits,pose).item.id,'lake');
});

test('bushes, reeds and trees have separate pools and a mixed sweep awards only the priority plant',()=>{
  const data=new Map([['cajas-grass-finds-v1-star','4']]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  let rolls=0;
  const bag=plantCollection(storage,()=>{rolls++;return 0;});
  const bush={...root,kind:'bush'}, reed={...root,kind:'reed'}, grass={...root,kind:'grass'};
  const tree={...root,kind:'tree',felled:false};
  assert.equal(bag.roll([tree],pose),null);
  assert.equal(rolls,0);
  assert.equal(bag.roll([grass],pose).item.id,'sun');
  const berries=bag.roll([grass,bush,grass],pose);
  assert.equal(berries.item.id,'berry');
  assert.equal(berries.root,bush);
  const pearl=bag.roll([bush,grass,reed],pose);
  assert.equal(pearl.item.id,'pearl');
  assert.equal(pearl.root,reed);
  tree.felled=true;
  assert.equal(bag.roll([tree],pose).item.id,'amber');
  const saved=plantCollection(storage);
  assert.deepEqual(saved.counts('grass'),[1,0,0,4]);
  for(const kind of ['bush','reed','tree'])assert.deepEqual(saved.counts(kind),[1,0]);
});

test('each plant can miss, but rare finds are attainable even with a long unlucky streak',()=>{
  for(const [kind,id] of [['bush','bloom'],['reed','skimmer'],['tree','owl']]){
    const bag=plantCollection(null,()=>.99);
    const plant={...root,kind,felled:true};
    assert.equal(bag.roll([plant],pose),null);
    if(kind!=='tree')assert.equal(bag.roll([plant],pose),null);
    assert.equal(bag.roll([plant],pose).item.id,id);
    for(let i=0;i<21;i++){bag.tick(2);bag.roll([plant],pose);}
    assert.ok(bag.counts(kind).every(Boolean));
  }
});

test('only a broken rock can reveal a gem, gold or a fossil and the four finds persist separately',()=>{
  const data=new Map([['cajas-grass-finds-v1-amber','2']]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const rock={...root,kind:'rock',smashed:false};
  const bag=plantCollection(storage,()=>0);
  assert.equal(bag.roll([rock],pose),null);
  rock.smashed=true;
  for(let i=0;i<13;i++) {
    const find=bag.roll([rock],pose);
    assert.ok(['emerald','amethyst','gold','fossil'].includes(find.item.id));
    bag.tick(2);
  }
  const restored=plantCollection(storage);
  assert.ok(restored.counts('rock').every(n=>n>0));
  assert.equal(restored.counts('rock').reduce((sum,n)=>sum+n),13);
  assert.deepEqual(restored.counts('tree'),[2,0]);
  const unlucky=plantCollection(null,()=>.98);
  assert.equal(unlucky.roll([rock],pose),null);
  assert.equal(unlucky.roll([rock],pose),null);
  assert.equal(unlucky.roll([rock],pose).item.id,'fossil');
});
