import { createCondorFishing } from './condor.js';
import { canSwoop, courseBelow } from './swoop.js';
import { fishingBank } from './bank.js';
import { createView, printLog } from './view.js';
import { CASTS, GREEN, advance, fish, inFrame, newRound, press, records, skipPhoto, trout, underwaterPhase } from './round.js';
import { showFindStamp } from '../avifauna/journal.js';
import { species, photoReward } from '../nature-guide.js';
import { encodePhoto, savePhoto } from '../photo-storage.js';
import { currentPad, fillPadHints } from '../pad-labels.js';
import { conditions, recordCatch, readAnglerLog, catchHighlight } from '../wilderness/angler.js';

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

export function createFishing({world, scene, camera, renderer, pilot, condor, hiker, reduced, place, clear, challenge, sound, androidTv, openRecord,
    software, sky, grass, guided, canStart, toast, rumble, lineFeedback}) {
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
  let live=null,view,bank,s,owner,platform,device=defaultDevice,probeIn=0,layoutWidth=0,layoutHeight=0;
  let load,water,pending=false,lookIn=0;
  function install(factory){
    return water??=factory({world,scene,camera,renderer,software,reduced,sky,sound});
  }
  // Warm the tackle at a fishable shore. Walkers elsewhere and pilots
  // only need the shared lake surface, never a fish simulation.
  function prepare(){
    return load??=import('./pool/session.js').then(module=>install(module.createTroutWater)).catch(error=>{
      console.warn('Could not load Trout rises',error);
      return null;
    });
  }
  const coarse=matchMedia('(pointer:coarse)');
  let touch=coarse.matches;
  // A plugged-in but idle controller must not take the prompts back from
  // a keyboard player. A touch on a hybrid screen is a different input.
  function input(kind) {
    const source=kind??(coarse.matches?'touch':defaultDevice);
    const nextDevice=source==='touch'?'local':source;
    if(device===nextDevice && touch===(source==='touch'))return;
    device=nextDevice;
    if(live && device!=='pad')lineFeedback?.(null);
    touch=source==='touch';
    probeIn=0;
    live?.resetPointer();
  }
  window.addEventListener('keydown',e=>{
    if(!androidTv && !e.metaKey && !e.altKey && !e.ctrlKey)input('local');
  },true);
  window.addEventListener('pointerdown',e=>input(e.pointerType==='touch'?'touch':'local'),true);
  function bindings(){
    return device==='pad'?currentPad():null;
  }
  let rodButton='boost',rodCode='Space';
  function rodKey(){
    // A keyboard player may still be holding Space when a stick is
    // moved to turn a fish. Say which control actually needs releasing.
    if(owner==='Space' || owner==='Enter')return owner;
    if(owner==='trigger' || owner==='pad')return currentPad()[owner==='trigger'?'boost':'flap'];
    if(typeof owner==='number' && !touch)return 'Mouse';
    const pad=bindings();
    return pad?pad[rodButton] || pad.boost || pad.flap:device==='remote'?'OK':rodCode;
  }
  function shortcut(button,key) {
    const cap=button.lastElementChild;
    label(cap,key);
    const hidden=touch || !key;
    if(cap.hidden!==hidden)cap.hidden=hidden;
  }
  function rodGuide(pad,remote){
    const key=pad?pad.boost || pad.flap:remote?'OK':'Space';
    const rows=[
      [[key],pad && !tapReel && ['RT','LT','R2','L2'].includes(key)?'Cast · hook · squeeze lightly for a slow reel':'Hold for range · hook · reel'],
      pad && pad.flap!==key && [[pad.flap],'Alternate rod button'],
      [[pad?'Left stick':remote?'← →':'Arrows'],'Aim · angle · steer'],
      [[pad?pad.cycleCamera:remote?'↑':'C'],'Lure · retrieve · save'],
    ];
    fillPadHints($('bindings'),touch?null:rows.filter(row=>row && row[0][0]));
    $('gestures').hidden=!touch;
    if(touch)label($('gestures'),'Tap a trout or drag and lift. Hold Cast and slide to aim. '+(tapReel?
      'Tap Hook when the float dives. Drag on the water to steer.':
      'Hold Hook when the float dives. Slide a second finger on the water to steer.'));
  }
  let tapReel=false;
  try { tapReel=localStorage.getItem(tapKey)==='true'; } catch {}
  const book=readRecords();
  let saved=true, record=false, longest=false, badge='', photo='',photoEntry;
  const label=(node,value)=>{if(node.textContent!==value)node.textContent=value;};

  function showRecords() {
    const detail=[
      (saved?'Best':'Session best')+' '+book.best+' pts',
      ...trout.filter(k=>book[k]).map(k=>fish[k].name+' '+book[k]+' cm'),
      book.catfish?'Preñadilla spotted':'',
    ].filter(Boolean).join(' · ');
    label($('field-record'),book.best?'Five casts · '+detail:'Five casts · Land both kinds of trout.');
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
    if(photoEntry)showFindStamp(dialog);
    photo=badge='';photoEntry=null;
    owner=null;
    switch(s.phase) {
      case 'aim': if(!s.casts)record=false; break;
      case 'wait': sound.plink(1); break;
      case 'bite':
        sound.plink(4);
        if(device==='pad')rumble?.('bite');
        if(!live)sound.fishing('splash');
        break;
      case 'fight': if(!live)sound.plink(2); break;
      case 'landed':
        if(live){
          sound.chime(1,true);
          // Continuous outings never compete with a five-cast score.
          const previous=readAnglerLog();
          badge=recordCatch(s,previous)?catchHighlight(s,previous):'In your backpack for this session';
          longest=false;
          break;
        }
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
    if(dialog.open && (document.activeElement===extra || lanes.includes(document.activeElement)))
      action.focus({preventScroll:true});
  }

  function copy(phase) {
    if(live)return live.describe(device,tapReel,touch,rodKey());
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
    const switchable=!!bank && !live && ['aim','ready','summary','paused'].includes(phase);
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
    const playing=!!live && phase==='fight';
    const announce=playing?'polite':'off';
    if($('hint').ariaLive!==announce)$('hint').ariaLive=announce;
    label($('hint'),hint);
    label($('count'),airborne?'Pass '+flight.pass+' / '+s.targets.length:
      'Cast '+(['aim','load'].includes(s.phase)?s.casts+1:s.casts)+(s.angler?'':' / '+CASTS));
    label($('score'),s.angler?s.angler.count+' landed':s.score+' pts');
    label(action.firstElementChild,primary);
    // Keep focus on the action through the dive without prompting players
    // to press it again while the bird is already catching a fish.
    const waiting=phase==='run' && !canSwoop(s) || !!live && ['retrieve','release','cast'].includes(phase);
    const resting=!!live && phase==='fight' && s.ease && !s.held;
    if(action.ariaDisabled!==String(waiting))action.ariaDisabled=String(waiting);
    const pad=bindings(),remote=device==='remote';
    const source=touch?'touch':device;
    if(dialog.dataset.device!==source)dialog.dataset.device=source;
    const usingRod=live && ['aim','load','wait','bite','fight'].includes(phase);
    const main=usingRod?rodKey():pad?pad.flap:remote?'OK':'Space';
    $('help').hidden=!live || phase!=='paused';
    if(!$('help').hidden)rodGuide(pad,remote);
    shortcut(action,waiting || resting?'':main);
    shortcut($('exit'),pad?pad.back:remote?'Back':'Esc');
    shortcut(extra,pad?pad.cycleCamera:remote?'↑':'C');
    shortcut(pauseButton,pad?pad.pause:remote?'↓':'P');
    shortcut($('mode'),pad?pad.toggleMode:remote?phase==='aim'?'↑':'→':'F');
    label($('notice'),airborne?'':[badge && (live?badge:'Badge earned · '+badge),photo].filter(Boolean).join(' · '));
    pauseButton.hidden=s.paused || phase==='summary';
    extra.hidden=!secondary;
    if(secondary)label(extra.firstElementChild,photoEntry && !airborne && !s.paused?'View entry':secondary);
    extra.disabled=!airborne && !!photo && !photoEntry && !s.paused && phase!=='spot';
    $('lanes').hidden=!!live || phase!=='aim';
    if(!$('lanes').hidden)lanes.forEach((button,i)=>{
      const pos=view.position(bank,i);
      button.style.left=pos.x+'px';
      button.style.top=pos.y+'px';
      button.ariaPressed=String(i===s.lane);
    });
    $('gauges').hidden=phase!=='fight';
    $('energy').hidden=!live;
    const easing=String(phase==='fight' && s.ease);
    if(action.dataset.ease!==easing)action.dataset.ease=easing;
    const loadState=!playing?'':s.ease?s.held?'strain':'ease':s.recovery>0?'turn':s.tension<.12?'slack':s.tension>.77?'tight':'steady';
    if(dialog.dataset.line!==loadState)dialog.dataset.line=loadState;
    if(!$('gauges').hidden){
      const load=Math.min(100,Math.round(s.tension*100));
      track.style.setProperty('--tension',load+'%');
      track.ariaValueNow=String(load);
      if(live){
        const force=s.ease?(s.held?'High':'Easing'):s.tension<.12?'Slack':s.tension>.77?'Tight':'Steady';
        label($('force'),force);
        if(track.ariaValueText!==force)track.ariaValueText=force;
        label($('stamina'),Math.round(s.stamina*100)+'%');
        progress.ariaLabel='Fish energy';
        progress.value=s.stamina;
      }else{
        track.removeAttribute('aria-valuetext');
        label($('force'),Math.floor(s.progress*100)+'% reeled in');
        progress.ariaLabel='Reeled in';
        progress.value=s.progress;
      }
    }
    $('record').hidden=!!live || phase!=='summary' && phase!=='paused' && !(phase==='ready' && flight.high);
    $('log').hidden=phase!=='summary';
  }

  // The illustration is only saved on request. A late write still belongs
  // to the original picture, even if the player has started another cast.
  async function photograph() {
    if(photo || !['landed','portrait'].includes(s.phase))return;
    const round=s, phase=s.phase, cast=s.casts, takenAt=Date.now(), location=s.angler?.place??place();
    const cat=phase==='portrait', spec=fish[cat?'catfish':s.kind];
    const subject={stars:3,speciesId:spec.id,name:spec.name,latin:spec.latin,place:location,origin:'Fishing illustration',
      activity:cat?'Among the rocks':'Catch and release · '+s.length+' cm'};
    // Move focus before disabling Save. Otherwise the next key can go to
    // the document body instead of the game.
    action.focus({preventScroll:true});
    photo='Saving…';
    render();
    let result,recorded,first;
    try {
      const images=await encodePhoto(view.photograph(s));
      const {added,known,photoId}=await savePhoto({...images,takenAt,place:spec.name+' · '+location,zoom:1,subjects:[subject]});
      const newBadges=challenge.record({kind:'photo',ids:[spec.id]},false);
      recorded={id:spec.id,photoId};
      const {finds,message}=photoReward(added,known);
      first=species.get(finds[0]);
      result=[message,'Saved to gallery and journal',newBadges.length && 'Badge earned · '+newBadges.join(' · ')].filter(Boolean).join(' · ');
    } catch(error) {
      result=error.name==='GalleryFullError'?'Gallery full · Free a space in the journal.':'Photo storage unavailable on this device.';
    }
    if(dialog.open && bankRound===round && phase===round.phase && cast===round.casts){
      photo=result;
      if(recorded)photoEntry=recorded;
      if(!airborne){
        render();
        if(first)showFindStamp(dialog,first);
      }
    }
  }

  function applyCamera() {
    if(live)return live.applyCamera();
    const p=platform??pilot;
    camera.position.set(p.x,bank.eye,p.z);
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
    if(live) {
      const from=s.phase,quality=s.cast?.quality,nibble=s.nibble;
      live.update(dt,touch?'':rodKey(),tapReel);
      if(device==='pad' && !s.paused){
        if(!nibble && s.nibble)rumble?.('tick');
        if(s.phase==='load' && quality!=='soft' && s.cast.quality==='soft' && !s.cast.blocked)rumble?.('tick');
        lineFeedback?.(s);
      }
      changed(from);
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
    if(from!==s.phase || dt===0 || s.phase==='load' || s.phase==='fight' || s.phase==='spot' ||
       layoutWidth!==innerWidth || layoutHeight!==innerHeight || device!==dialog.dataset.device)render();
  }
  function observe(enabled,dt,boat){
    if(dialog.open)return;
    if(!enabled){water?.hide();return;}
    if(water)return water.watch(dt,boat??pilot,!!boat);
    if(!load && (lookIn-=dt)<=0){
      lookIn=.32;
      if(boat || fishingBank(world,pilot))void prepare();
    }
  }
  function probe(enabled,dt) {
    if(!enabled || dialog.open) {
      if(!call.hidden || !fly.hidden)call.hidden=fly.hidden=true;
      probeIn=0;
      return;
    }
    const pad=bindings();
    if((probeIn-=dt)>0)return;
    probeIn=.18;
    const flying=pilot.mode==='flight';
    fly.hidden=!flying || !courseBelow(world,pilot);
    call.hidden=flying || !fishingBank(world,pilot);
    if(!call.hidden && !guided() && !load && !water)void prepare();
    if(!fly.hidden)shortcut(fly,pad?'D-pad ↓':'K');
    if(!call.hidden){
      const key=pad?pad.descend:'E';
      shortcut(call,key);
      const title='Fish from the bank'+(touch || !key?'':' · '+key);
      if(call.title!==title)call.title=title;
    }
  }
  function showMode() {
    dialog.dataset.mode=airborne?'condor':live?'pool':'bank';
    dialog.setAttribute('aria-label',airborne?'Condor fishing':live?'Trout rises':'Catch and release fishing');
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
    showFindStamp(dialog);
    airborne=!airborne;
    showMode();
  }
  function open(asCondor=false,outing=null) {
    if(asCondor || pilot.mode==='flight' || guided())return start(asCondor);
    const site=outing?.bank??fishingBank(world,pilot);
    if(dialog.open || !site)return false;
    const pools=outing?.createWater?install(outing.createWater):water;
    if(pools)return start(false,site,pools.start,outing?.boat);
    // A direct link or a very fast first press can beat the preload.
    // Recheck the current pose and overlays before taking the camera.
    if(!pending){
      pending=true;
      clear();
      const {x,z}=pilot;
      prepare().then(ready=>{
        pending=false;
        if(!ready){
          load=null;
          toast('Fishing could not load. Try again from the bank.');
          return;
        }
        if(x===pilot.x && z===pilot.z && canStart() && !guided())open();
      });
    }
    return true;
  }
  function start(asCondor,site,create,boat=null) {
    if(dialog.open)return false;
    const route=courseBelow(world,pilot);
    platform=boat;
    bank=site??fishingBank(world,pilot);
    if(!bank && !route)return false;
    clear();
    call.hidden=fly.hidden=true;
    airborne=!!route || asCondor;
    firstFlight=!airborne;
    const p=platform??pilot;
    water?.hide();
    live=bank && !airborne && create ? create({bank,
      angler:conditions('',p.heading,sky(),grass()),canvas}) : null;
    // A neighbouring pond can have a closer centre than the lake being
    // fished. Keep the survey, HUD, notebook and catch log on one basin.
    if(live)live.state.angler.place=place(p,live.lake);
    bankRound=live?.state??(bank?newRound():null);
    s=airborne?flight.start(route):bankRound;
    showRecords();
    record=false;
    owner=null;
    photo=badge='';photoEntry=null;
    $('exit').firstChild.textContent=platform?'‹ Paddle ':route?'‹ Fly ':'‹ Walk ';
    $('exit').title=platform?'Return to kayak':route?'Return to free flight':'Return to the trail';
    if(bank){
      label($('location'),s.angler?.place??place());
      view??=createView(canvas,camera,reduced);
      if(!airborne)applyCamera();
    }
    dialog.showModal();
    // The outing and the five-cast challenge share a canvas but have
    // different pixel budgets. Reset its size on return to the challenge.
    if(bank && !live && !airborne)view.resize();
    showMode();
    return true;
  }
  function exit() {
    if(!dialog.open)return;
    if(live)lineFeedback?.(null);
    owner=null;
    if(airborne){flight.stop();view?.resize();airborne=false;}
    live?.dispose();
    live=null;
    showFindStamp(dialog);
    dialog.close();
    clear();
  }
  function pause(value=true) {
    if(!dialog.open || s.phase==='summary')return;
    if(value && live)lineFeedback?.(null);
    owner=null;
    if(airborne)flight.clear();
    else if(live)live.pause(value);
    else s.held=false;
    s.paused=value;
    action.focus({preventScroll:true});
    render();
  }
  function act(input,aimOnRelease=false) {
    if(!dialog.open || owner!==null)return;
    if(s.paused){pause(false);return;}
    if(airborne){s=flight.act();render();return;}
    // Assistive button activation has no corresponding pointer-up.
    if(input==='click' && (s.phase==='bite' || s.phase==='fight'))tapReel=true;
    const from=s.phase;
    if(live)live.press(input==='click' || (tapReel && from!=='aim'),aimOnRelease);
    else if(tapReel && from==='fight' && s.held)s.held=false;
    else press(s);
    changed(from);
    if(s.phase==='load' || (s.held && !tapReel))owner=input;
    render();
  }
  function release(input,cancel=false) {
    if(owner!==input)return;
    owner=null;
    if(live){
      const from=s.phase;
      live.release(cancel);
      changed(from);
      render();
    }else s.held=false;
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
    if(live && s.phase!=='landed'){
      const from=s.phase;
      live.secondary();
      changed(from);
      action.focus({preventScroll:true});
      render();
      return;
    }
    if(s.phase==='spot'){
      skipPhoto(s);
      changed('spot');
      render();
    }else if(photoEntry)openRecord(photoEntry.id,photoEntry.photoId);
    else void photograph();
  }
  function aim(index) {
    if(s.phase==='aim' && !s.paused){s.lane=index;render();}
  }
  function control({pressed,actions,move,strength}) {
    if(!dialog.open)return;
    if(pressed.back)return exit();
    if(pressed.pause)return pause(!s.paused);
    if(pressed.toggleMode && !live)return switchMode();
    if(airborne)flight.steer('pad',move?.x || Number(!!actions?.right)-Number(!!actions?.left));
    else if(live)live.pad(move?.x || Number(!!actions?.right)-Number(!!actions?.left),
      move?.y || Number(!!actions?.down)-Number(!!actions?.up));
    else if(pressed.left || pressed.right)aim(pressed.left?0:1);
    const rod=live && !s.paused && ['aim','wait','bite','fight'].includes(s.phase);
    if(pressed.cycleCamera)secondary();
    else if(rod && pressed.boost){
      rodButton='boost';
      act('trigger');
    }else if(pressed.flap){
      if(rod)rodButton='flap';
      act('pad');
    }
    // After the trigger has engaged, let the remaining travel work the
    // drag. A digital, remapped or tap-mode press always winds normally.
    if(live && owner==='trigger' && actions.boost)
      live.reelPower(Math.max(.26,1.5*(strength?.boost??1)-.5));
    if(!actions.flap)release('pad');
    if(!actions.boost)release('trigger');
  }

  function remote(key,down) {
    device='remote';
    if(live && (key==='left'||key==='right')) {
      live.key(key==='left'?'ArrowLeft':'ArrowRight',down);
      return;
    }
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
    touch=false;
    if((e.code==='Enter' || e.code==='Space') && e.target!==action && e.target.closest('button'))return;
    if(live && (e.code==='Enter' || e.code==='Space'))rodCode=e.code;
    if(live?.key(e.code,true)) {e.preventDefault();return;}
    if(airborne && ['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code)){
      e.preventDefault();
      flight.steer(e.code,e.code==='KeyA' || e.code==='ArrowLeft'?-1:1);
      return;
    }
    const command={
      KeyF:live?null:switchMode,Escape:exit,KeyP:()=>pause(!s.paused),KeyC:secondary,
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
    live?.key(e.code,false);
    release(e.code);
  });
  canvas.addEventListener('pointermove',e=>{
    if(live && (e.isPrimary || s.phase==='fight') && (e.buttons || e.pointerType==='mouse' && device==='local' && !touch))
      live.point(e.clientX,e.clientY,e.pointerType==='touch');
    if(airborne && e.pointerType==='mouse')flight.point(e.clientX,e.clientY);
  });
  window.addEventListener('blur',()=>pause());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  // A thumb can steer a loaded rod without reaching across the lake.
  // Direct gestures on the water still place the lure under the finger.
  let thumb=null;
  action.addEventListener('pointermove',e=>{
    if(!live || !thumb || e.pointerId!==owner || s.phase!=='load')return;
    live.draw(e.clientX-thumb.x,e.clientY-thumb.y);
    thumb={x:e.clientX,y:e.clientY};
  });
  for(const surface of [canvas,action]) {
    surface.addEventListener('pointerdown',e=>{
      const touchFight=live && !s.paused && s.phase==='fight' && e.pointerType==='touch';
      if(e.button!==0 || !e.isPrimary && !airborne && !touchFight)return;
      if(surface===canvas && (s.paused || !['aim','wait','bite','fight','spot','run'].includes(s.phase)))return;
      e.preventDefault();
      device='local';
      touch=e.pointerType==='touch';
      action.focus({preventScroll:true});
      surface.setPointerCapture(e.pointerId);
      if(surface===action && live && s.phase==='aim' && e.pointerType==='touch')
        thumb={x:e.clientX,y:e.clientY};
      if(surface===canvas && airborne && !flight.glowing)flight.point(e.clientX,e.clientY);
      if(surface===canvas && live)live.point(e.clientX,e.clientY,e.pointerType==='touch',true);
      else if(surface===canvas && s.phase==='aim')aim(e.clientX<canvas.clientWidth/2?0:1);
      // A thumb can steer on the water while the other works the reel.
      // Sliding sideways must not restart the reel during a hard run.
      if(!touchFight || surface===action)act(e.pointerId,surface===canvas && s.phase==='aim');
    });
    for(const end of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(end,e=>{
      release(e.pointerId,end!=='pointerup');
      if(surface===canvas)live?.resetPointer();
      else thumb=null;
    });
  }
  action.onclick=e=>{if(!e.detail)act('click');};
  return {open,input,get pad(){return bindings();},get touch(){return touch;},fiveCasts:()=>start(false),probe,observe,frame,applyCamera,control,remote,pause,
    get active(){return dialog.open;},
    get airborne(){return airborne;},
    get speed(){return airborne && s.phase==='run' && !s.paused?s.course.speed:0;},
    get live(){return !!live;},
    get underwater(){return dialog.open && !live && underwaterPhase(s.phase);},
    get available(){return !call.hidden || !fly.hidden;},
    diagnostics:()=>({active:dialog.open,watching:water?.diagnostics()??null,mode:airborne?'condor':live?'pool':'bank',available:!call.hidden || !fly.hidden,tapReel,records:{...book},
      ...(airborne?flight.diagnostics():dialog.open?{...s,...live?.diagnostics(),catches:s.catches.map(c=>({...c}))}:{})}),
  };
}
