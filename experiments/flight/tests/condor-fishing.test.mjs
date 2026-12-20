import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fitShorelines } from '../js/shoreline.js';
import { advanceFlight, arc, courseBelow, CRUISE, FINISH, flights, LIMIT, newFlight, position, REVEAL,
  SKIM, swoop, targetInfo } from '../js/fishing/swoop.js';

function fly(course=flights[0],wave=.25) {
  const s=newFlight(course,()=>wave);
  s.phase='run';
  return s;
}

function glide(s,seconds,turn=0) {
  while(seconds>1e-8){
    const step=Math.min(.116,seconds);
    advanceFlight(s,step,turn);
    seconds-=step;
  }
}

test('each condor course stays over one fitted lake, including wide turns, camera and finish',async()=>{
  const data=async name=>JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url)));
  const meta=await data('terrain');
  const shore=fitShorelines(await data('shorelines'),meta,[],[]);
  const world={sampleWaterLevel:(x,z)=>shore.waterAt(x/meta.cell+(meta.nx-1)/2,(meta.ny-1)/2-z/meta.cell)};
  for(const course of flights) {
    const end=course.first+(course.lanes.length-1)*course.spacing+course.speed*(FINISH+.2);
    const water=(d,lane)=>{
      const {x,z}=position(course,d,lane);
      return world.sampleWaterLevel(x,z);
    };
    const level=water(0,0);
    assert.ok(Number.isFinite(level));
    const pilot={mode:'flight',y:level+18,...position(course,course.first,0)};
    assert.equal(courseBelow(world,pilot),course);
    assert.equal(courseBelow(world,{...pilot,y:level+151}),undefined);
    assert.equal(courseBelow(world,{...pilot,mode:'walk'}),undefined);
    assert.equal(courseBelow({sampleWaterLevel:()=>undefined},pilot),undefined);
    for(let d=-14;d<=end;d+=2)for(let lane=-LIMIT-4;lane<=LIMIT+4;lane+=2)
      assert.equal(water(d,lane),level,course.name+' at '+d+' m, offset '+lane);
  }
});

test('ready, pause and a second button press cannot consume or restart a dive',()=>{
  const s=newFlight();
  assert.ok(!swoop(s));
  advanceFlight(s,30,1);
  assert.equal(s.time,0);
  assert.equal(arc(s).height,CRUISE);
  s.phase='run';
  assert.ok(swoop(s));
  glide(s,1,1);
  assert.equal(arc(s).height,SKIM);
  assert.equal(arc(s).reach,1);
  assert.ok(!swoop(s));
  s.paused=true;
  const frozen=structuredClone(s);
  advanceFlight(s,60,-1);
  assert.ok(!swoop(s));
  assert.deepEqual(s,frozen);
  s.paused=false;
  glide(s,1.6,1);
  assert.equal(s.lane,LIMIT);
  assert.equal(arc(s).height,CRUISE);
  assert.ok(swoop(s));
});

test('a catch is scored at the ripple even across a slow frame, with wider timing than a perfect dive',()=>{
  for(const [age,expected] of [[.17,'Too late'],[.82,'Caught'],[1.15,'Perfect'],[1.48,'Caught'],[2.18,'Too early']]){
    const s=fly();
    glide(s,targetInfo(s).eta-age);
    assert.equal(targetInfo(s).glowing,age>=.82 && age<=1.48);
    assert.ok(swoop(s));
    glide(s,age-.02);
    assert.equal(s.index,0);
    advanceFlight(s,.2,0);
    assert.equal(s.index,1);
    assert.equal(s.last.perfect?'Perfect':s.last.hit?'Caught':s.last.reason,expected);
    assert.equal(s.catches.length,Number(s.last.hit));
    assert.equal(s.score,s.last.hit?100+s.last.length*2+(s.last.perfect?65:0):0);
    assert.ok(Math.abs(s.last.time-s.course.first/s.course.speed)<1e-7);
  }
});

test('a miss explains steering or timing, ends a streak and leaves the other passes playable',()=>{
  const s=fly();
  glide(s,targetInfo(s).eta-1.2);
  swoop(s);
  glide(s,1.3);
  assert.equal(s.streak,1);
  assert.ok(!swoop(s),'tapping during the catch cannot waste the next dive');
  glide(s,1.45);
  assert.ok(!swoop(s),'the catch camera still has control after the wings recover');
  const points=s.score;
  glide(s,targetInfo(s).eta-1.2);
  assert.ok(targetInfo(s).window && !targetInfo(s).glowing);
  swoop(s);
  glide(s,1.3);
  assert.equal(s.last.reason,'Wide of the ripple');
  assert.equal(s.streak,0);
  assert.equal(s.score,points);
  glide(s,35);
  assert.equal(s.phase,'summary');
  assert.equal(s.index,5);
  assert.equal(s.score,points);
  assert.equal(targetInfo(s),null);
  assert.ok(!swoop(s));
  const high=fly();
  glide(high,4.2);
  assert.equal(high.last.reason,'Too high');
});

test('both courses can be cleared from the visible steering and gold cues at different frame rates',()=>{
  for(const course of flights)for(const dt of [1/8,1/30,1/60])for(const wave of [0,.33,.67]){
    const s=fly(course,wave);
    for(let i=0;i<35/dt && s.phase==='run';i++){
      const target=targetInfo(s);
      const revealed=!s.last || s.time-s.last.time>=REVEAL;
      if(target?.glowing && target.eta<=1.25)swoop(s);
      const turn=target && revealed && Math.abs(target.gap)>1.5?Math.sign(target.gap):0;
      advanceFlight(s,dt,turn);
    }
    assert.equal(s.phase,'summary');
    assert.equal(s.catches.length,5,course.name+' wave '+wave+' at '+1/dt+' fps');
    assert.equal(s.streak,5);
    assert.deepEqual(s.catches.map(c=>c.kind),['rainbow','brown','rainbow','brown','rainbow']);
    assert.equal(s.score,s.catches.reduce((total,c,i)=>total+100+c.length*2+25*i+(c.perfect?65:0),0));
  }
});

test('the widest alternating turns leave time for a gold cue after seeing the next trout',()=>{
  // Start in the middle of the previous ripple. Allow a quarter second
  // to react after the camera returns and follow the marker with the bar.
  for(const route of flights)for(let index=1;index<route.lanes.length;index++){
    for(let first=0;first<8;first++)for(let next=0;next<8;next++){
      const s=fly(route);
      const previous=s.targets[index-1];
      previous.wave=first*Math.PI/4;
      s.targets[index].wave=next*Math.PI/4;
      s.index=index-1;
      s.distance=previous.distance;
      s.time=s.distance/route.speed;
      s.lane=targetInfo(s).lane;
      s.index=index;
      glide(s,REVEAL+.25);
      let cue=false;
      while(s.index===index){
        const m=targetInfo(s);
        if(m.glowing && m.eta>=1.15)cue=true;
        advanceFlight(s,.05,m.gap*.36);
      }
      assert.ok(cue,route.name+' pass '+(index+1)+', phases '+first+' and '+next);
    }
  }
});
