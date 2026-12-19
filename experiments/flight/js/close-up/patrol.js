import { courses, cue, moment, resolve, strike } from './flight.mjs';
import { createPlate } from './plate.mjs';
import { photoFailure } from './encounters.js';

export const dragonfly = { id:'red-dragonfly', name:'Red dragonfly', latin:'' };

export function create(ui) {
  const { canvas, button, transport, actions, record, feedback, signal } = ui;
  const paint = createPlate(canvas);
  const saved = ui.load();
  const scores = courses.map((_,i) => Number.isInteger(saved?.best?.[i]) ? Math.min(100,Math.max(0,saved.best[i])) : 0);
  const trial=ui.workshop;
  let index=0, course, t, launch, paused, guide=true, result, savedShot=false, pending=false;
  const main=button('Launch',act,actions,true);
  const again=button('Retry',()=>start(index),actions);
  const photo=button('Save catch photo',keep,actions);
  const play=button('Pause',()=>setPause(!paused),transport);
  const step=button('Step',()=>{setPause(true);advance(.1);},transport);
  const guides=button('Guide',()=>{
    guide=!guide;
    guides.setAttribute('aria-pressed',String(guide));
    describe();
    draw();
  },transport);
  guides.setAttribute('aria-pressed','true');
  const clock=document.createElement('output');
  transport.append(clock);
  main.setAttribute('aria-keyshortcuts','Space');
  play.setAttribute('aria-keyshortcuts','P');
  step.setAttribute('aria-keyshortcuts','N');
  canvas.setAttribute('aria-label','A dragonfly on the left waits for a midge flying in from the right. Tap to launch.');
  canvas.onclick=()=>{if(launch===null)act();};
  function setPause(value) {
    paused=value;
    play.textContent=value?'Play':'Pause';
  }
  function describe() {
    ui.hint.textContent=guide ?
      'Launch as the midge enters the gold brackets. Pause and step through the flight for a closer look.' :
      'Watch the midge fly left. Launch before it reaches the middle. Switch on Guide for the timing mark.';
  }
  function draw() {
    const state=moment(t,launch,course);
    paint(state,course,{guide:guide && launch==null});
    clock.value=t.toFixed(2)+' s';
    if(launch==null){
      const x=state.prey.x-cue(course);
      const cueText=Math.abs(x)<=course.reach?'Launch now':x>0?'Approaching':'Passed';
      const label=guide && cueText==='Launch now'?'Launch now':'Launch';
      if(main.textContent!==label)main.textContent=label;
      if(guide)clock.setAttribute('aria-label',cueText);
    }
  }
  function board() {
    ui.progress.textContent=index===3?'Practice':scores.filter(Boolean).length+' / 3 caught';
    record.replaceChildren();
    for(const [i,c] of courses.entries()){
      const b=button(c.name+' · '+(scores[i] || '—'),()=>start(i),record);
      b.setAttribute('aria-pressed',String(i===index));
      b.disabled=pending;
    }
  }
  function start(i) {
    if(pending)return;
    index=i;
    course=index===3?{...courses[trial.course],name:'Taller flight',wind:trial.wind}:courses[index];
    ui.study({course:index===3?trial.course:index,wind:course.wind,launch:index===3?trial.launch:((932-cue(course))/course.speed).toFixed(2)});
    t=0;launch=null;result=null;savedShot=false;
    setPause(ui.reduced);
    ui.scene.textContent=i===3?'Taller · Drift '+course.wind:'Flight '+(i+1)+' of 3 · '+course.name;
    ui.task.textContent='Catch the midge';
    describe();
    feedback.textContent=ui.reduced?'Choose Play or Step to bring the midge into view.':'';
    if(i===3)feedback.textContent='Taller launch · '+trial.launch.toFixed(2)+' s · '+resolve(trial.launch,course).timing+'. Try your own timing.';
    main.textContent='Launch';
    main.disabled=false;
    again.hidden=photo.hidden=true;
    step.disabled=play.disabled=guides.disabled=false;
    board();
    draw();
    main.focus({preventScroll:true});
  }
  function act() {
    if(pending)return;
    if(result) {start(index===3?3:result.caught?(index+1)%courses.length:index);return;}
    if(launch!=null)return;
    launch=t;
    ui.study({course:index===3?trial.course:index,wind:course.wind,launch:launch.toFixed(2)});
    main.disabled=true;
    main.textContent='In flight…';
    feedback.textContent='';
    guides.disabled=true;
    // A stopped frame stays stopped. In reduced motion skip directly to
    // the instant of capture, preserving the user's chosen launch time.
    if(paused)advance(strike);
    else draw();
  }
  function advance(dt) {
    if(result)return;
    t+=dt;
    if(launch==null && t>850/course.speed)t=0;
    if(launch!=null && t-launch>=strike-1e-8){
      t=launch+strike;
      result=moment(t,launch,course).result;
      main.disabled=false;
      play.disabled=step.disabled=true;
      let stored=true;
      if(result.caught && index!==3){
        scores[index]=Math.max(scores[index],result.points);
        stored=ui.save({best:scores});
        if(scores.every(Boolean))ui.award({kind:'dragonfly',courses:3});
      }
      const all=index!==3 && scores.every(Boolean);
      ui.task.textContent=result.caught ? (all?'Three catches!':'Caught in flight!') : 'Too '+result.timing.toLowerCase();
      ui.hint.textContent=result.caught ? result.points+' points this flight. '+(all?
        'Best total '+scores.reduce((a,b)=>a+b,0)+' / 300. Can you improve it without the brackets?':
        'Closer to the centre earns more points. Keep this moment for your notebook.') :
        (result.offset>0?'The midge was still to the right. Wait a little longer before launching.':
          'The midge had already flown past. Launch a little earlier.');
      main.textContent=index===3?'Retry this wind':result.caught?(index===2?'Back to still water':'Next flight'):'Try again';
      feedback.textContent=index===3?'Your launch · '+launch.toFixed(2)+' s. Taller · '+trial.launch.toFixed(2)+' s. Practice keeps course scores unchanged.':stored?'':'Scores will last only for this visit.';
      again.hidden=!result.caught || index===3;
      photo.hidden=!result.caught;
      photo.disabled=false;
      photo.textContent='Save catch photo';
      board();
      main.focus({preventScroll:true});
    }
    draw();
  }
  async function keep(){
    if(!result?.caught || savedShot || pending)return;
    pending=true;photo.disabled=main.disabled=again.disabled=true;
    board();
    feedback.textContent='Saving…';
    try {
      await ui.photograph({ place:'Reed patrol · '+course.name,
        subjects:[{...dragonfly,activity:'Catching a midge'}] });
      if(signal.aborted)return;
      savedShot=true;
      photo.textContent='Photo kept';
      feedback.textContent='Saved to Gallery and the dragonfly page.';
    } catch(error) {
      if(!signal.aborted)feedback.textContent=photoFailure(error);
    } finally {
      pending=false;
      if(!signal.aborted){
        photo.disabled=savedShot;
        main.disabled=again.disabled=false;
        board();
      }
    }
  }
  start(trial?3:Math.max(0,scores.findIndex(n=>!n)));
  return {
    resize(w,h){canvas.width=w;canvas.height=h;draw();},
    tick(dt){if(!paused && !result)advance(dt);},
    pause(){if(!result)setPause(true);},
    keys:{Space:()=>main.click(),KeyP:()=>play.click(),KeyC:()=>{if(!photo.hidden)photo.click();},KeyR:()=>start(index),KeyN:()=>step.click()},
    species:()=>dragonfly.id,
    state:()=>({index,t,launch,paused,guide,scores:[...scores],result:result && {...result}}),
  };
}
