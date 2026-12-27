import {sip, catchMidge, sheltered} from '../habitat-cycle.js';
import {nextVisit, sample} from './watch.mjs';
import {courses, cue, moment, returnTime, strike} from './flight.mjs';

const bound=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
const mix=(a,b,k)=>a+(b-a)*k;

// A bird can change its mind while approaching, but a photograph, a slow
// frame or an interrupted visit must never charge the same contact twice.
export function flowerVisits(spec){
  const visitor={};
  let round, previous=null, age=0, clock=0, probed=false, rest=0, idle=false;
  return function advance(p,sky,dt,reduced=false){
    const sleeping=sheltered(sky);
    const wind=sky?.wind;
    const flow=wind ? Math.max(-1,Math.min(1,(wind.gust-.5)*wind.gain*2)) : Math.sin(clock*.43);
    if(!round)round=nextVisit(spec,p.nectar,previous,flow);
    clock+=dt;
    if(idle && p.nectar.some((n,i)=>i!==previous && n>.38)) {
      idle=false;
      round=nextVisit(spec,p.nectar,previous,flow);
    }
    rest=bound(rest+dt*(sleeping||idle?1.2:-1.2));
    if(!sleeping && !idle && rest===0)age+=dt*(reduced?.61:.92);
    if(age>=5){
      previous=round.target;
      round=nextVisit(spec,p.nectar,previous,flow);
      age-=5;
      probed=false;
      idle=p.nectar[round.target]<.26;
    }
    const state=sample(spec,round,age*60);
    if(rest>0){
      // Fold onto a side bract during a squall. Keep the interrupted route
      // and ease back to the same point when light returns.
      const k=ease(rest);
      const shelter=[.045,1.183,.194];
      state.bill=state.bill.map((n,i)=>mix(n,shelter[i],k));
      state.direction=mix(state.direction,-1.27,k);
      state.pitch=mix(state.pitch,.045,k);
      state.rest=ease(bound((rest-.4)/.6));
      state.contact=null;
      state.bend*=1-k;
    }
    if(dt>0 && !probed && state.contact===round.target && !sleeping && !idle){
      probed=true;
      sip(p,round.target,visitor);
    }
    state.wingTime=clock*(reduced?.23:1);
    state.carrying=visitor.from!=null;
    state.target=round.target;
    state.action=sleeping?'shelter':idle?'waiting':rest>0?'leaving':state.contact===round.target?'sip':age>3.5 && probed?'carrying':'hover';
    return state;
  };
}

// The midge crosses the same hunting line used in the reed patrol lesson.
// This time a real emergence is spent only if the legs intercept it.
export function reedVisits(offset=0){
  let age=-offset, course=courses[0], caught=false, launched=false, t=0, hiding=0;
  return function advance(p,sky,dt,reduced=false,cut=false){
    const sleep=sheltered(sky)||cut;
    const step=dt*(reduced?.54:1);
    t+=step;
    hiding=bound(hiding+(sleep?1:-1)*dt*2);
    if(age<=0 && !sleep && p.midges>=1){
      const gain=sky?.wind?.gain??1;
      course=courses[gain>1.26?2:gain<.69?1:0];
    }
    const launch=(932-cue(course))/course.speed;
    if (!sleep && hiding===0 && (p.midges>=1 || launched))age+=step;
    const state=moment(Math.max(0,age),launch,course);
    if (age>=launch)launched=true;
    if (!sleep && !caught && state.result?.caught && dt>0 && hiding===0) {
      caught=catchMidge(p);
    }
    const before=age<0 || (p.midges<1 && !launched);
    state.captured=caught;
    state.midgeVisible=!before && !sleep && hiding===0 && age<launch+strike+.24;
    state.action=sleep?'shelter':before?'waiting':state.dragon.flying?(caught?'caught':'hunt'):'perch';
    state.conceal=ease(hiding);
    state.t=t;
    state.emerge=ease(bound(age/.75));
    if (age>launch+returnTime+.6 || hiding===1) {
      age=0;
      launched=caught=false;
    }
    return state;
  };
}
