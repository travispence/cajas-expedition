import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fishingBank } from '../js/fishing/bank.js';
import { CASTS, advance, fish, inFrame, newRound, press, records, skipPhoto } from '../js/fishing/round.js';
import { challengeState, observe, snapshot } from '../js/naturalist.js';
import { fitShorelines } from '../js/shoreline.js';

const fixed=()=>.5;
function until(s,phase,dt=1/60) {
  for(let i=0; i<Math.ceil(10/dt) && s.phase!==phase; i++)advance(s,dt);
  assert.equal(s.phase,phase);
}
function land(s,dt=1/60,rng=fixed) {
  press(s,rng);
  until(s,'bite',dt);
  press(s);
  assert.ok(s.held);
  // Follow the same release and reel prompts as the player.
  let switches=0;
  for(let i=0;i<20/dt && s.phase==='fight';i++) {
    advance(s,dt);
    if(s.phase!=='fight')break;
    if(s.held && s.ease) { s.held=false; switches++; }
    else if(!s.held && !s.ease)press(s);
  }
  assert.equal(s.phase,'landed');
  assert.ok(switches>=2 && switches<12);
  assert.equal(s.catches.at(-1).cast,s.casts);
}

test('both kinds of trout can be reeled in at different frame rates and lengths',()=>{
  for(const dt of [1/8,1/30,1/120])for(const lane of [0,1])for(const draw of [0,.5,.999]){
    const s=newRound();
    s.lane=lane;
    land(s,dt,()=>draw);
    const spec=fish[lane?'brown':'rainbow'];
    assert.equal(s.length,[spec.min,(spec.min+spec.max)/2,spec.max][[0,.5,.999].indexOf(draw)]);
    assert.equal(s.catches.length,1);
    assert.equal(s.score,s.points);
    assert.equal(s.precise,!lane);
    assert.equal(s.quick,true);
  }
});

test('a gold rise adds 30 points, a quick hook adds 20 and a missed cast breaks the streak',()=>{
  const first=newRound(), second=newRound();
  land(first);
  for(let i=0;i<13;i++)advance(second,.1);
  land(second);
  assert.equal(first.score,second.score+30);
  assert.equal(first.score,100+2*first.length+30+20+20);
  press(first);until(first,'spot');
  skipPhoto(first);
  assert.equal(first.lane,1);
  assert.equal(first.spotted,false);
  assert.equal(first.streak,1);
  press(first,fixed);until(first,'wait');press(first);
  assert.equal(first.streak,0);
  assert.equal(first.reason,'early');
});

test('the float can be struck too soon or too late, and a held or slack line can fail',()=>{
  for(const reason of ['early','late','snap','slack']){
    const s=newRound();
    press(s,fixed);
    press(s);
    assert.equal(s.phase,'cast');
    until(s,reason==='early'?'wait':'bite');
    if(reason!=='late')press(s);
    if(reason==='slack')s.held=false;
    until(s,'miss');
    assert.equal(s.reason,reason);
    assert.equal(s.score,0);
    assert.equal(s.casts,1);
    assert.equal(s.held,false);
    press(s);
    assert.equal(s.phase,'aim');
    assert.equal(s.reason,null);
  }
});

test('a paused or suspended frame cannot eat a bite, spoil a fight or skip the bonus',()=>{
  const s=newRound();
  press(s,fixed);
  until(s,'bite');
  advance(s,60);
  assert.equal(s.phase,'bite');
  for(const phase of ['bite','fight']){
    assert.equal(s.phase,phase);
    s.paused=true;
    const before=structuredClone(s);
    press(s); advance(s,30);
    assert.deepEqual(s,before);
    s.paused=false;
    press(s);
  }
});

test('first release offers one optional photo, repeat attempts are free, five casts end the outing',()=>{
  const s=newRound();
  land(s);
  press(s);
  until(s,'spot');
  const base=s.score;
  assert.equal(inFrame(s),false);
  press(s);
  assert.equal(s.phase,'spot');
  assert.equal(s.score,base);
  s.paused=true;
  skipPhoto(s);
  assert.equal(s.phase,'spot');
  s.paused=false;
  for(let i=0;i<30 && !inFrame(s);i++)advance(s,.05);
  press(s);
  assert.equal(s.phase,'portrait');
  assert.equal(s.casts,1);
  assert.equal(s.score,base+100);
  press(s);
  assert.equal(s.phase,'aim');
  for(let i=2;i<=CASTS;i++){
    land(s);
    assert.equal(s.streak,i);
    press(s);
    until(s,i===CASTS?'summary':'aim');
  }
  assert.equal(s.catches.length,CASTS);
  assert.equal(s.score,s.catches.reduce((sum,c)=>sum+c.points,100));
  press(s);
  assert.deepEqual(s,newRound());
});

test('a first catch on the last cast still permits a bonus and the round can also end without a catch',()=>{
  for(const lastCatch of [false,true]){
    const s=newRound();
    for(let i=0;i<CASTS-Number(lastCatch);i++){
      press(s,fixed);until(s,'wait');press(s);press(s);
    }
    if(lastCatch){
      land(s);press(s);until(s,'spot');skipPhoto(s);
    }
    assert.equal(s.phase,'summary');
    assert.equal(s.catches.length,Number(lastCatch));
  }
});

test('the badge needs two distinct trout together, and only saved species count for photographs',()=>{
  const s=challengeState();
  for(const trout of [['brown'],['rainbow'],['rainbow','rainbow'],['brown','catfish']])
    assert.deepEqual(observe(s,{kind:'fishing',trout}),[]);
  assert.deepEqual(observe(s,{kind:'fishing',trout:['brown','rainbow']}),['trout']);
  assert.equal(s.species.size,0);
  const ids=Object.values(fish).map(f=>f.id);
  observe(s,{kind:'photo',ids:[...ids,...ids]});
  const reloaded=challengeState(snapshot(s));
  assert.deepEqual([...reloaded.species],ids);
  assert.deepEqual([...reloaded.earned],['trout']);
  assert.deepEqual(observe(reloaded,{kind:'fishing',trout:['rainbow','brown']}),[]);
});

test('stored records reject damaged, non-numeric and impossible values',()=>{
  const clean={best:1204,rainbow:35,brown:54,catfish:true};
  assert.deepEqual(records(clean),clean);
  assert.deepEqual(records({best:'1204',rainbow:3,brown:98,catfish:'true'}),records(null));
  assert.deepEqual(records({best:Infinity,brown:35.5,rainbow:-1}),records(null));
});

test('both rises fit the actual Toreadora shoreline and reject rocks, cliffs, flight and dry land',async()=>{
  const data=async name=>JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url)));
  const meta=await data('terrain');
  const shore=fitShorelines(await data('shorelines'),meta,[],[]);
  const world={
    sampleWaterLevel(x,z){
      const level=shore.waterAt(x/meta.cell+(meta.nx-1)/2,(meta.ny-1)/2-z/meta.cell);
      if(level!==undefined)return level-3000;
    },
    sampleHeight:()=>917,
    sampleWater(x,z){return this.sampleWaterLevel(x,z)!==undefined;},
  };
  const pilot={x:2872.43,z:-2440.79,y:919.31,mode:'walk',heading:3.11};
  const bank=fishingBank(world,pilot);
  assert.ok(bank && bank.near<bank.mid && bank.mid<bank.far);
  for(const f of [bank.near,bank.mid,bank.far]){
    const d=f===bank.near?0:bank.spread;
    for(const side of [d,-d]){
      const {x,z}=bank.point(f,side);
      assert.equal(world.sampleWaterLevel(x,z),917);
    }
  }
  for(const changes of [{heading:0},{y:940},{mode:'flight'},{mode:'orbit'},bank.point(bank.mid,0)])
    assert.equal(fishingBank(world,{...pilot,...changes}),null);
  const rock=bank.point(bank.far,bank.spread);
  assert.equal(fishingBank({...world,sampleHeight:(x,z)=>Math.hypot(x-rock.x,z-rock.z)<1?919:917},pilot),null);
});
