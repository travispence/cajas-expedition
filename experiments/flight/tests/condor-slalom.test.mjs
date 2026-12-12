import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, ghostAt, medal, recordFrame, validGhost } from '../js/race-courses.js';
import { advanceRun, gates, newRun } from '../js/condor-slalom.js';

function fly(dt, boost) {
  const run=newRun();
  while(run.index<gates.length){
    // Release the stick early enough to let lateral momentum carry the bird.
    const turn=(gates[run.index].lane-run.lane-run.lateral/6)/10;
    advanceRun(run,{turn,boost},dt);
  }
  return run;
}

test('every gate is reachable with and without boost at 10 and 60 Hz',()=>{
  for(const dt of [.1,1/60]){
    const cruise=fly(dt,false), sprint=fly(dt,true);
    for(const run of [cruise,sprint]){
      assert.equal(run.perfect,12);
      assert.equal(run.longest,12);
      assert.equal(run.score-run.bonus,3000);
      assert.equal(run.distance,gates.at(-1).distance);
    }
    assert.equal(cruise.bonus,0);
    assert.ok(sprint.bonus>0 && sprint.time<cruise.time);
  }
});

test('a miss breaks the streak and the next gate stays playable',()=>{
  const run=newRun();
  const first=advanceRun(run,{},2.7);
  assert.equal(first.points,175);
  assert.equal(advanceRun(run,{},3.3).hit,false);
  assert.equal(run.streak,0);
  const next=advanceRun(run,{},3.4);
  assert.equal(next.points,100);
  assert.equal(run.hits,2);
  assert.equal(run.perfect,1);
});

test('gate crossings are independent of frame boundaries and finish only once',()=>{
  const a=newRun(), b=newRun();
  const input={boost:true,turn:.14};
  advanceRun(a,input,4.3);
  for(let i=0;i<43;i++)advanceRun(b,input,.1);
  assert.equal(a.score,b.score);
  assert.ok(Math.abs(a.lane-b.lane)<1e-6);
  advanceRun(a,input,40);
  const final={...a};
  assert.equal(advanceRun(a,input,1),null);
  assert.deepEqual(a,final);
  assert.equal(newRun().score,0);
});

test('medals and course unlock scores have distinct thresholds',()=>{
  assert.deepEqual([0,899,900,1849,1850,2749,2750].map(medal),['','','Bronze','Bronze','Silver','Silver','Gold']);
});

test('all three courses allow a perfect boosted run and replay at varying frame rates',()=>{
  for(const course of courses){
    const run=newRun(), trace=[];
    let i=0;
    while(run.index<course.gates.length){
      const turn=(course.gates[run.index].lane-run.lane-run.lateral/6)/8;
      const before={...run};
      advanceRun(run,{turn,boost:true},[.03,.04,.1,.027][i++%4],course);
      recordFrame(trace,before,run,run.index===course.gates.length);
    }
    assert.equal(run.perfect,12);
    const ghost={trace,time:run.time};
    assert.ok(validGhost(ghost,course));
    assert.equal(ghostAt(ghost,0).distance,0);
    assert.equal(ghostAt(ghost,run.time).distance,course.length);
    assert.ok(Math.abs(ghostAt(ghost,4.15).distance-51*4.15)<.2);
    assert.equal(validGhost({...ghost,trace:trace.slice(0,-2)},course),false);
    assert.equal(validGhost({...ghost,time:Infinity},course),false);
  }
});
