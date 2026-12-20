import { clamp } from '../motion.js';
import { fish } from './round.js';
import { advanceFlight, arc, flights, LIMIT, LOW_START, newFlight, RECOVER, RELEASE, REVEAL, swoop, targetInfo } from './swoop.js';
import { createSwoopView } from './swoop-view.js';
import { printLog } from './view.js';

export function createCondorFishing(options) {
  const {canvas,sound}=options;
  const $=id=>document.getElementById('fish-'+id);
  const inputs=new Map(), scores=new Map(), rail=$('rail');
  let view,run,goal=null,high=0,newBest=false,saved=true,glowing=false;
  const recordKey=()=> 'cajas-fishing-flight-'+run.course.name.toLowerCase()+'-v1';

  function clear() {
    inputs.clear();
    goal=null;
  }
  function start(course=flights[0]) {
    clear();
    run=newFlight(course);
    newBest=glowing=false;
    high=scores.get(course)??0;
    try {
      const score=Number(localStorage.getItem(recordKey()));
      if(Number.isInteger(score) && score>high && score<=1800)high=score;
    }catch {saved=false;}
    view??=createSwoopView(options);
    view.start(course);
    return run;
  }
  function resume() {
    if(!run)return start();
    view.resume();
    if(run.phase==='summary')printLog($('log'),run.targets.length,run.catches,true);
    return run;
  }
  function stop() {
    view.stop();
    clear();
  }
  function feedback() {
    return run.last && run.time-run.last.time<REVEAL;
  }
  function steer(input,value) {
    if(!value){inputs.delete(input);return;}
    if(run.phase!=='run' || run.paused)return;
    goal=null;
    inputs.set(input,value);
  }
  // The whole strip between the arrows can be tapped or scrubbed.
  // Use the same extent as the white marker and the coloured band.
  function pickLane(e) {
    if(run.phase!=='run' || run.paused || !targetInfo(run))return;
    const {left,width}=rail.getBoundingClientRect();
    goal=clamp((2*(e.clientX-left)/width-1)*(LIMIT+run.course.radius),-LIMIT,LIMIT);
  }
  rail.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();
    rail.setPointerCapture(e.pointerId);
    pickLane(e);
  });
  rail.addEventListener('pointermove',e=>{
    if(rail.hasPointerCapture(e.pointerId))pickLane(e);
  });
  function point(x,y) {
    const next=targetInfo(run);
    if(run.phase!=='run' || run.paused || !next || inputs.size || next.distance<6 ||
        run.last?.hit && feedback())return;
    // Project the pointer onto the row of the next rise. A mouse can aim
    // at the actual trout without dragging a virtual stick.
    const lane=run.lane+(x-canvas.clientWidth/2)*view.metresPerPixel;
    const near=Math.abs(lane-next.lane)<1.2;
    // Crossing open water on the way down to the Swoop button should
    // not dislodge an aligned bird. Tracking the trout still fine-tunes aim.
    if(next.aligned && !near && (next.window || y>canvas.clientHeight*.54))return;
    goal=clamp(near?next.lane:lane,-LIMIT,LIMIT);
  }
  function act() {
    if(run.phase==='summary')start(run.course);
    if(run.phase==='ready')run.phase='run';
    else if(swoop(run)){
      glowing=false;
      sound.fishing('swoop');
    }
    return run;
  }
  function other() {
    if(run.paused)return start(run.course);
    const next=run.course===flights[0]?flights[1]:flights[0];
    return start(next);
  }

  function frame(dt) {
    const flying=run.phase==='run' && !run.paused;
    const before=run.index;
    if(flying) {
      const turn=goal===null?[...inputs.values()].reduce((sum,n)=>sum+n,0):clamp((goal-run.lane)*.36,-1,1);
      advanceFlight(run,dt,turn);
      if(before!==run.index){
        const {hit,perfect}=run.last;
        if(hit) {
          sound.fishing('splash');
          sound.chime(run.streak,perfect);
        }else sound.plink(1);
        goal=null;
      }
      if(run.phase==='summary'){
        clear();
        printLog($('log'),run.targets.length,run.catches,true);
        if(run.score>high){
          newBest=true;
          high=run.score;
          scores.set(run.course,high);
          try {localStorage.setItem(recordKey(),String(high));} catch {saved=false;}
        }
      }
    }
    view.draw(run,flying?dt:0);
    const info=targetInfo(run);
    const now=!!info?.glowing;
    if(flying && now && !glowing)sound.plink(4);
    glowing=now;
    if(info && flying) {
      const pct=n=>50+n*50/(LIMIT+run.course.radius)+'%';
      rail.style.setProperty('--bird',pct(run.lane));
      rail.style.setProperty('--rise',pct(info.lane));
      rail.style.setProperty('--width',run.course.radius*100/(LIMIT+run.course.radius)+'%');
    }
  }

  function description(device,touch) {
    const course=run.course.name, next=run.course===flights[0]?'Luspa':'Toreadora';
    if(run.paused)return [course+' · Fantasy flight','Flight paused',
      'Line up with the fish. Swoop when the ripple turns gold.','Resume','Restart'];
    if(run.phase==='summary'){
      const perfect=run.catches.filter(c=>c.perfect).length;
      return [course+(newBest?' · New high score':' · Five passes'),
        run.score+' points',run.catches.length+' of 5 trout released'+(perfect?' · '+perfect+' perfect':''),'Fly again','Try '+next];
    }
    if(run.phase==='ready'){
      const controls=device==='pad'?'Steer with the left stick.':device==='remote'?'← → steer. ↓ pauses.':
        touch?'Hold an arrow or drag the bar.':'Steer with A/D or the mouse.';
      return ['Fantasy flight · '+course+(course==='Luspa'?' · Fast':' · Easy'),'Condor fishing',
        controls+' Swoop when the ripple turns gold.','Fly','Try '+next];
    }
    const info=targetInfo(run),last=run.last;
    if(feedback()) {
      if(last.hit)return [(last.perfect?'Perfect catch':'Caught')+' · +'+last.points+' pts'+(run.streak>1?' · '+run.streak+' in a row':''),
        fish[last.kind].name+' · '+last.length+' cm',run.time-last.time<RELEASE?'Climbing out of the water…':'Released back into the lake.','Climbing'];
      return ['Missed · '+fish[last.kind].name,last.reason,'Aim for the centre and swoop on gold.','Gliding'];
    }
    if(!info)return ['Five passes','Flight complete','Counting your catches…','Gliding'];
    const stage=fish[info.target.kind].name+' · '+Math.ceil(info.distance)+' m';
    const {age}=arc(run);
    const steer=info.gap<0?'Steer left':'Steer right';
    if(age<RECOVER)return [stage,!info.aligned?steer:age<1.5?'Wings back!':'Pulling up','Keep the white marker in the band.','Diving'];
    const title=glowing?'Swoop now!':!info.aligned?steer:info.eta<LOW_START?'Too close':'On course';
    return [stage,title,'Keep the white marker in the band. Swoop on gold.','Swoop'];
  }
  for(const [id,direction] of [['left',-1],['right',1]]) {
    const button=$(id);
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      steer(e.pointerId,direction);
    });
    for(const end of ['pointerup','pointercancel','lostpointercapture'])
      button.addEventListener(end,e=>inputs.delete(e.pointerId));
    button.onclick=e=>{
      if(!e.detail)goal=clamp(run.lane+3*direction,-LIMIT,LIMIT);
    };
  }
  return {start,resume,stop,steer,point,clear,act,other,frame,description,
    get pass(){return Math.min(run.index+(feedback()?0:1),run.targets.length);},
    get high(){return high;},
    get glowing(){return glowing;},
    get record(){return run.course.name+' · '+(saved?'Best':'Session best')+' '+high+' pts';},
    diagnostics:()=>({course:run.course.name,phase:run.phase,paused:run.paused,time:run.time,lane:run.lane,
      index:run.index,score:run.score,streak:run.streak,high,...arc(run),glowing,
      target:structuredClone(targetInfo(run)),catches:structuredClone(run.catches),last:run.last && {...run.last}}),
  };
}
