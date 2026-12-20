import { createCondorFishing } from './condor.js';
import { canSwoop, courseBelow } from './swoop.js';
import { fishingBank } from './bank.js';
import { createView, printLog } from './view.js';
import { CASTS, GREEN, advance, fish, inFrame, newRound, press, records, skipPhoto, trout, underwaterPhase } from './round.js';
import { encodePhoto, savePhoto } from '../photo-storage.js';

const recordKey = 'cajas-fishing-v1';
const tapKey = 'cajas-fishing-tap-v1';
const misses = {
  early:['Just a nibble', 'Wait for the float to disappear before you hook.'],
  late:['It got away', 'Press as soon as the float dives.'],
  snap:['The line snapped', 'Let go sooner when the fish pulls hard.'],
  slack:['The hook slipped', 'Hold to reel before the line goes slack.'],
};
function readRecords() {
  try { return records(JSON.parse(localStorage.getItem(recordKey))); }
  catch { return records(); }
}

export function createFishing({world, camera, pilot, condor, hiker, reduced, place, clear, challenge, sound, androidTv}) {
  const dialog=document.getElementById('fishing');
  const $=id=>document.getElementById('fish-'+id);
  const call=$('call'), fly=$('flight'), canvas=$('view'), lanes=[...$('lanes').children];
  const flight=createCondorFishing({world,camera,condor,hiker,canvas,reduced,sound});
  let airborne=false,bankRound,firstFlight;
  const action=$('action'), extra=$('extra'), pauseButton=$('pause');
  const track=$('gauges').querySelector('.fish-track'), progress=$('gauges').querySelector('progress');
  track.style.setProperty('--low',100*GREEN[0]+'%');
  track.style.setProperty('--high',100*GREEN[1]+'%');
  const defaultDevice=androidTv?'remote':'local';
  let view,bank,s,owner,device=defaultDevice,probeIn=0,layoutWidth=0,layoutHeight=0;
  const coarse=matchMedia('(pointer:coarse)');
  let tapReel=false;
  try { tapReel=localStorage.getItem(tapKey)==='true'; } catch {}
  const book=readRecords();
  let saved=true, record=false, longest=false, badge='', photo='';
  const label=(node,value)=>{if(node.textContent!==value)node.textContent=value;};

  function showRecords() {
    const detail=[
      (saved?'Best':'Session best')+' '+book.best+' pts',
      ...trout.filter(k=>book[k]).map(k=>fish[k].name+' '+book[k]+' cm'),
      book.catfish?'Preñadilla spotted':'',
    ].filter(Boolean).join(' · ');
    label($('field-record'),book.best?'Fishing · '+detail:'Fishing · Land both kinds of trout in five casts.');
    label($('record'),book.best?detail:'Try casting into gold ripples for extra points.');
  }
  showRecords();
  function keepRecord() {
    const other=readRecords();
    book.best=Math.max(book.best,other.best);
    record ||= s.score>book.best;
    book.best=Math.max(book.best,s.score);
    for(const kind of trout)book[kind]=Math.max(book[kind],other[kind]);
    if(s.phase==='landed') {
      longest=s.length>book[s.kind];
      book[s.kind]=Math.max(s.length,book[s.kind]);
    }
    book.catfish ||= s.spotted || other.catfish;
    try { localStorage.setItem(recordKey,JSON.stringify(book)); }
    catch { saved=false; }
    showRecords();
  }

  function changed(from) {
    if(from===s.phase)return;
    photo=badge='';
    owner=null;
    switch(s.phase) {
      case 'aim': if(!s.casts)record=false; break;
      case 'wait': sound.plink(1); break;
      case 'bite': sound.plink(4); sound.fishing('splash'); break;
      case 'fight': sound.plink(2); break;
      case 'landed':
        sound.chime(s.streak,s.clean);
        keepRecord();
        badge=challenge.record({kind:'fishing',trout:s.catches.map(c=>c.kind)},false).join(' · ');
        break;
      case 'portrait':
        sound.chime(3,true);
        keepRecord();
        break;
      case 'release': sound.plink(3); break;
      case 'summary': printLog($('log'),CASTS,s.catches); break;
    }
    if(dialog.open && (document.activeElement===extra || lanes.includes(document.activeElement)))action.focus({preventScroll:true});
  }

  function copy(phase) {
    const next=s.casts===CASTS?'See results':'Next cast';
    switch(phase) {
      case 'aim': return ['Catch & release', 'Cast for '+fish[trout[s.lane]].name.toLowerCase(),
        (device==='remote'?'← → aim. ↓ pauses. ':device==='pad'?'D-pad to aim. ':coarse.matches?'Tap a ripple. ':'Click a ripple or use ← →. ')+'Gold adds 30 points.', 'Cast'];
      case 'cast': return [fish[s.kind].name,'Line out','Watch the red float.','Casting…'];
      case 'wait': return [fish[s.kind].name,'Wait for the dive','Ignore little taps. Hook when the float goes under.', 'Wait…'];
      case 'bite': return [fish[s.kind].name,'Hook now!',tapReel?'Tap to hook and start reeling.':'Press and hold to start reeling.', 'Hook!'];
      case 'fight': {
        const high=s.ease;
        if(tapReel) {
          const cue=s.held?(high?'Stop reeling!':'Reeling in'):(high?'Let the line out':'Tap to reel');
          return [fish[s.kind].name,cue,'Tap to start or stop. Stay in green.',s.held?'Stop':'Reel'];
        }
        const cue=high?(s.held?'Let go!':'Let the line out'):s.tension<GREEN[0]?'Reel now!':s.held?'Reeling in':'Hold to reel';
        return [fish[s.kind].name,cue,'Hold in green. Let go before red.',high?'Ease off':s.held?'Reeling':'Hold'];
      }
      case 'miss': return ['Cast '+s.casts+' of '+CASTS,...misses[s.reason],next];
      case 'landed': return ['+'+s.points+' pts'+(longest?' · Personal best':'')+(s.streak>1?' · '+s.streak+' in a row':''),
        fish[s.kind].name+' · '+s.length+' cm',s.kind==='rainbow'?'Look for the pink stripe and spotted tail.':'Look for red spots with pale rings.', 'Release','Save photo'];
      case 'release': return ['Catch & release','Back into the lake','Watch it swim away.', 'Released'];
      case 'spot': return ['Native climbing catfish · Bonus',inFrame(s)?'Snap now!':'Spot the preñadilla',
        s.time-s.missedAt<.6?'Almost! Try again when the frame turns gold.':'Snap when its eye is inside the frame for 100 points.', 'Snap photo','Skip'];
      case 'portrait': return ['Native climbing catfish · +100 pts','Preñadilla','Its sucker mouth helps it cling to rocks in fast water.',next,'Save photo'];
      case 'summary': return [record?'New high score':'Five casts',s.score+' points',
        (s.catches.length===CASTS?'Perfect round!':s.catches.length+' of '+CASTS+' trout landed')+(s.spotted?' · Preñadilla photographed':''), 'Play again','Back to walk'];
      case 'paused': return ['Catch & release','Fishing paused',
        tapReel?'Tap once to reel. Tap again to stop.':'Hold to reel. Release to let the line out.',
        'Resume',tapReel?'Switch to hold':'Switch to tap'];
    }
  }
  function render() {
    layoutWidth=innerWidth;layoutHeight=innerHeight;
    const phase=s.paused?'paused':s.phase;
    const [stage,title,hint,primary,secondary]=airborne?flight.description(device,coarse.matches):copy(phase);
    const switchable=!!bank && ['aim','ready','summary','paused'].includes(phase);
    $('mode').hidden=!switchable;
    label($('mode').querySelector('span'),airborne?'Bank fishing':'Condor');
    $('steer').hidden=phase!=='run' || s.index>=s.targets.length;
    if(airborne) {
      label($('location'),s.course.name);
      label($('record'),flight.record);
      const ready=String(phase==='run' && flight.glowing);
      if(dialog.dataset.swoop!==ready)dialog.dataset.swoop=ready;
    }
    if(dialog.dataset.phase!==phase)dialog.dataset.phase=phase;
    label($('stage'),stage);
    label($('task'),title);
    label($('hint'),hint);
    label($('count'),airborne?'Pass '+flight.pass+' / '+s.targets.length:
      'Cast '+(s.phase==='aim'?s.casts+1:s.casts)+' / '+CASTS);
    label($('score'),s.score+' pts');
    label(action.firstElementChild,primary);
    // Keep focus on the action through the dive without prompting players
    // to press it again while the bird is already catching a fish.
    const waiting=String(phase==='run' && !canSwoop(s));
    if(action.ariaDisabled!==waiting)action.ariaDisabled=waiting;
    if(dialog.dataset.device!==device){
      dialog.dataset.device=device;
      const hints=device==='pad'?['Bottom face','Right face','Left face']:device==='remote'?['OK','Back','↑']:['Space','Esc','C'];
      [action,$('exit'),extra].forEach((button,i)=>label(button.lastElementChild,hints[i]));
      label($('mode').lastElementChild,device==='pad'?'Top face':'F');
    }
    if(device==='remote')label($('mode').lastElementChild,phase==='aim'?'↑':'→');
    label($('notice'),airborne?'':[badge && 'Badge earned · '+badge,photo].filter(Boolean).join(' · '));
    pauseButton.hidden=s.paused || phase==='summary';
    extra.hidden=!secondary;
    if(secondary)label(extra.firstElementChild,secondary);
    extra.disabled=!airborne && !!photo && !s.paused && phase!=='spot';
    $('lanes').hidden=phase!=='aim';
    if(phase==='aim')lanes.forEach((button,i)=>{
      const pos=view.position(bank,i);
      button.style.left=pos.x+'px';
      button.style.top=pos.y+'px';
      button.ariaPressed=String(i===s.lane);
    });
    $('gauges').hidden=phase!=='fight';
    const easing=String(phase==='fight' && s.ease);
    if(action.dataset.ease!==easing)action.dataset.ease=easing;
    if(phase==='fight') {
      label($('force'),Math.floor(s.progress*100)+'% reeled in');
      track.style.setProperty('--tension',s.tension*100+'%');
      track.ariaValueNow=String(Math.round(s.tension*100));
      progress.value=s.progress;
    }
    $('record').hidden=phase!=='summary' && phase!=='paused' && !(phase==='ready' && flight.high);
    $('log').hidden=phase!=='summary';
  }

  // The illustration is only saved on request. A late write still belongs
  // to the original picture, even if the player has started another cast.
  async function photograph() {
    if(photo || !['landed','portrait'].includes(s.phase))return;
    const round=s, phase=s.phase, cast=s.casts, takenAt=Date.now(), location=place();
    const cat=phase==='portrait', spec=fish[cat?'catfish':s.kind];
    const subject={speciesId:spec.id,name:spec.name,latin:spec.latin,place:location,origin:'Fishing illustration',
      activity:cat?'Among the rocks':'Catch and release · '+s.length+' cm'};
    // Move focus before disabling Save. Otherwise the next key can go to
    // the document body instead of the game.
    action.focus({preventScroll:true});
    photo='Saving…';
    render();
    let result;
    try {
      const images=await encodePhoto(view.photograph(s));
      await savePhoto({...images,takenAt,place:spec.name+' · '+location,zoom:1,subjects:[subject]});
      const newBadges=challenge.record({kind:'photo',ids:[spec.id]},false);
      result='Saved to gallery and notebook'+(newBadges.length?' · Badge earned · '+newBadges.join(' · '):'');
    } catch(error) {
      result=error.name==='GalleryFullError'?'Gallery full · Free a space in the journal.':'Photo storage unavailable on this device.';
    }
    if(dialog.open && bankRound===round && phase===round.phase && cast===round.casts){
      photo=result;
      if(!airborne)render();
    }
  }

  function applyCamera() {
    camera.position.set(pilot.x,bank.eye,pilot.z);
    // On shorter screens, frame the float higher to clear the reel meter.
    camera.rotation.set(bank.pitch+(innerHeight>=700?.105:.045),-bank.heading,0,'YXZ');
    camera.fov=58;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function frame(dt) {
    if(!dialog.open)return;
    if(airborne) {
      flight.frame(dt);
      render();
      return;
    }
    const from=s.phase, wasTight=s.ease, step=Math.floor(s.progress*24);
    advance(s,dt);
    if(s.phase==='fight' && !s.paused) {
      if(!wasTight && s.ease)sound.fishing('drag');
      else if(Math.floor(s.progress*24)>step)sound.fishing('click');
    }
    changed(from);
    view.draw(bank,s,s.paused?0:dt);
    if(from!==s.phase || dt===0 || s.phase==='fight' || s.phase==='spot' ||
       layoutWidth!==innerWidth || layoutHeight!==innerHeight || device!==dialog.dataset.device)render();
  }
  function probe(enabled,dt,pad) {
    if(!enabled || dialog.open) {
      if(!call.hidden || !fly.hidden)call.hidden=fly.hidden=true;
      probeIn=0;
      return;
    }
    device=pad?'pad':defaultDevice;
    if((probeIn-=dt)>0)return;
    probeIn=.18;
    const flying=pilot.mode==='flight';
    fly.hidden=!flying || !courseBelow(world,pilot);
    call.hidden=flying || !fishingBank(world,pilot);
    if(!fly.hidden)label(fly.querySelector('kbd'),pad?'D-pad ↓':'K');
    if(!call.hidden)label(call.querySelector('kbd'),pad?'LB':'E');
  }
  function showMode() {
    dialog.dataset.mode=airborne?'condor':'bank';
    dialog.setAttribute('aria-label',airborne?'Condor fishing':'Catch and release fishing');
    action.focus({preventScroll:true});
    frame(0);
  }
  function switchMode() {
    if(!dialog.open || $('mode').hidden)return;
    owner=null;
    clear();
    if(airborne){
      flight.stop();
      s=bankRound;
      showRecords();
      if(s.phase==='summary')printLog($('log'),CASTS,s.catches);
      label($('location'),place());
      view.resize();
      applyCamera();
    }else{
      bankRound=s;
      s=firstFlight?flight.start():flight.resume();
      firstFlight=false;
    }
    airborne=!airborne;
    showMode();
  }
  function open(asCondor=false) {
    if(dialog.open)return false;
    const route=courseBelow(world,pilot);
    bank=fishingBank(world,pilot);
    if(!bank && !route)return false;
    clear();
    call.hidden=fly.hidden=true;
    airborne=!!route || asCondor;
    firstFlight=!airborne;
    bankRound=bank?newRound():null;
    s=airborne?flight.start(route):bankRound;
    showRecords();
    record=false;
    owner=null;
    photo=badge='';
    $('exit').firstChild.textContent=route?'‹ Fly ':'‹ Walk ';
    $('exit').title=route?'Return to free flight':'Return to the trail';
    if(bank){
      label($('location'),place());
      view??=createView(canvas,camera,reduced);
      if(!airborne)applyCamera();
    }
    dialog.showModal();
    showMode();
    return true;
  }
  function exit() {
    if(!dialog.open)return;
    owner=null;
    if(airborne){flight.stop();view?.resize();airborne=false;}
    dialog.close();
    clear();
  }
  function pause(value=true) {
    if(!dialog.open || s.phase==='summary')return;
    owner=null;
    if(airborne)flight.clear();
    else s.held=false;
    s.paused=value;
    action.focus({preventScroll:true});
    render();
  }
  function act(input) {
    if(!dialog.open || owner!==null)return;
    if(s.paused){pause(false);return;}
    if(airborne){s=flight.act();render();return;}
    // Assistive button activation has no corresponding pointer-up.
    if(input==='click' && (s.phase==='bite' || s.phase==='fight'))tapReel=true;
    const from=s.phase;
    if(tapReel && from==='fight' && s.held)s.held=false;
    else press(s);
    changed(from);
    if(s.held && !tapReel)owner=input;
    render();
  }
  function release(input) {
    if(owner!==input)return;
    owner=null;
    s.held=false;
  }
  function secondary() {
    if(airborne){
      if(!extra.hidden){s=flight.other();action.focus({preventScroll:true});frame(0);}
      return;
    }
    if(s.paused) {
      tapReel=!tapReel;
      try {localStorage.setItem(tapKey,String(tapReel));} catch {}
      action.focus({preventScroll:true});
      render();
      return;
    }
    if(s.phase==='summary')return exit();
    if(s.phase==='spot'){
      skipPhoto(s);
      changed('spot');
      render();
    }else void photograph();
  }
  function aim(index) {
    if(s.phase==='aim' && !s.paused){s.lane=index;render();}
  }
  function control({pressed,actions,move}) {
    if(!dialog.open)return;
    if(device!=='pad' && Object.values(pressed).some(Boolean))device='pad';
    if(pressed.back)return exit();
    if(pressed.pause)return pause(!s.paused);
    if(pressed.toggleMode)return switchMode();
    if(airborne)flight.steer('pad',move?.x || Number(!!actions?.right)-Number(!!actions?.left));
    else if(pressed.left || pressed.right)aim(pressed.left?0:1);
    if(pressed.cycleCamera)secondary();
    else if(pressed.flap)act('pad');
    if(actions && !actions.flap)release('pad');
  }

  function remote(key,down) {
    device='remote';
    if(!down) {
      if(airborne)flight.steer(key,0);
      if(key==='flap')release('remote');
      return;
    }
    if(key==='back')exit();
    else if(key==='flap')act('remote');
    else if(!$('mode').hidden && key===(!s.paused && s.phase==='aim'?'up':'right'))switchMode();
    else if(key==='left' || key==='right') {
      if(airborne)flight.steer(key,key==='left'?-1:1);
      else aim(key==='left'?0:1);
    }
    else if(key==='up')secondary();
    else if(key==='down')pause(!s.paused);
  }

  call.onclick=fly.onclick=()=>open();
  $('mode').onclick=switchMode;
  $('exit').onclick=exit;
  pauseButton.onclick=()=>pause();
  extra.onclick=secondary;
  lanes.forEach((button,i)=>button.onclick=()=>{aim(i);act('lane');});
  dialog.oncancel=e=>{e.preventDefault();exit();};
  dialog.addEventListener('keydown',e=>{
    if(e.metaKey || e.ctrlKey || e.altKey || e.isComposing)return;
    device='local';
    if((e.code==='Enter' || e.code==='Space') && e.target!==action && e.target.closest('button'))return;
    if(airborne && ['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code)){
      e.preventDefault();
      flight.steer(e.code,e.code==='KeyA' || e.code==='ArrowLeft'?-1:1);
      return;
    }
    const command={
      KeyF:switchMode,Escape:exit,KeyP:()=>pause(!s.paused),KeyC:secondary,
      ArrowLeft:()=>aim(0),ArrowRight:()=>aim(1),KeyA:()=>aim(0),KeyD:()=>aim(1),
      Space:()=>act('Space'),Enter:()=>act('Enter'),
    }[e.code];
    if(!command)return;
    e.preventDefault();
    // Let the Explorer's trusted-gesture sound unlock run. Its gameplay
    // handler already ignores defaultPrevented events and open dialogs.
    if(!e.repeat)command();
  });
  window.addEventListener('keyup',e=>{
    if(airborne)flight.steer(e.code,0);
    release(e.code);
  });
  canvas.addEventListener('pointermove',e=>{
    if(airborne && e.pointerType==='mouse')flight.point(e.clientX,e.clientY);
  });
  window.addEventListener('blur',()=>pause());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  for(const surface of [canvas,action]) {
    surface.addEventListener('pointerdown',e=>{
      if(e.button!==0 || !e.isPrimary && !airborne)return;
      if(surface===canvas && (s.paused || !['aim','wait','bite','fight','spot','run'].includes(s.phase)))return;
      e.preventDefault();
      device='local';
      action.focus({preventScroll:true});
      surface.setPointerCapture(e.pointerId);
      if(surface===canvas && airborne && !flight.glowing)flight.point(e.clientX,e.clientY);
      if(surface===canvas && s.phase==='aim')aim(e.clientX<canvas.clientWidth/2?0:1);
      act(e.pointerId);
    });
    for(const end of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(end,e=>release(e.pointerId));
  }
  action.onclick=e=>{if(!e.detail)act('click');};
  return {open,probe,frame,applyCamera,control,remote,pause,
    get active(){return dialog.open;},
    get airborne(){return airborne;},
    get speed(){return airborne && s.phase==='run' && !s.paused?s.course.speed:0;},
    get underwater(){return dialog.open && underwaterPhase(s.phase);},
    get available(){return !call.hidden || !fly.hidden;},
    diagnostics:()=>({active:dialog.open,mode:airborne?'condor':'bank',available:!call.hidden || !fly.hidden,tapReel,records:{...book},
      ...(airborne?flight.diagnostics():dialog.open?{...s,catches:s.catches.map(c=>({...c}))}:{})}),
  };
}
