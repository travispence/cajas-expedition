import {footingAt,walkingHintFor} from './footing.js';
import {PRACTICE_SITES,practicePose} from './practice-sites.js';

// Six metres through the actual collision surface, including the last two
// metres behind the hiker. We draw the jump taken, not a suggested route.
function makeSection(root,world,pilot) {
  const $=id=>root.querySelector('#profile-'+id);
  const floor=$('floor'),edge=$('edge'),feet=$('feet'),point=$('now'),arc=$('arc');
  const trail=[],flight=[];
  let inAir=null,previous=null;
  function step(landing) {
    previous=null;
    if(landing.jump && inAir){
      flight.push(landing.jump);
      inAir=null;
    }
    trail.push(landing);
    if(trail.length>8)trail.shift();
  }
  function reset(){
    trail.length=flight.length=0;
    inAir=null;
    previous=null;
  }
  // Track the jump even with the panel folded on a phone. Rebuild the
  // elevation profile only when it is visible.
  function trackJump(){
    const {jump,x,y,z}=pilot;
    if(jump!==inAir){
      flight.length=0;
      if(jump)flight.push({x:jump.x,y:jump.origin,z:jump.z});
      previous=null;
      inAir=jump;
    }
    if(jump)flight.push({x,y:y-1.85,z});
  }
  function draw() {
    const {x,z,heading}=pilot;
    const revision=world.rockSmash.revision;
    // The profile stays put while the hiker studies the ground or tunes the view.
    if(!pilot.jump && !inAir && previous && previous.x===x && previous.z===z &&
        previous.heading===heading && previous.revision===revision)return previous.grade;
    const c=Math.cos(heading),s=Math.sin(heading);
    const base=world.sampleHeight(x,z), level=pilot.jump ? pilot.y-1.85 : base;
    const samples=[];
    let lo=base-.3,hi=base+.94;
    for(let i=-20;i<=40;i++){
      const y=world.sampleHeight(x+s*i*.1,z-c*i*.1);
      samples.push(y);
      lo=Math.min(lo,y);
      hi=Math.max(hi,y);
    }
    const rise=y=>(68-60*(y-lo)/(hi-lo)).toFixed(1);
    const line=samples.map((y,i)=>4.4*i+','+rise(y)).join(' ');
    edge.setAttribute('points',line);
    floor.setAttribute('points','0,74 '+line+' 264,74');
    const project=p=>88+44*((p.x-x)*s-(p.z-z)*c);
    const aligned=p=>Math.abs((p.x-x)*c+(p.z-z)*s)<.53;
    feet.setAttribute('d',trail.filter(aligned).map(p=>'M'+project(p).toFixed(1)+' '+rise(p.y)+'h.1').join(' '));
    arc.setAttribute('points',flight.filter(aligned).map(p=>project(p).toFixed(1)+','+rise(p.y)).join(' '));
    point.setAttribute('cy',rise(level));
    const grade=Math.round(Math.atan(samples[25]-samples[15])*180/Math.PI);
    previous={x,z,heading,revision,grade};
    return grade;
  }
  return {step,reset,trackJump,draw};
}

const icon=path=>`<svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const play=icon('M7 4 20 12 7 20Z'),stop=icon('M5 5h14v14H5Z');

export function createTrailPractice({world,pilot,routes,initial,place,pace,view,distance,settings,
    jump,jumpControl,weather,wet,focus,software,exit}) {
  const panel=document.createElement('section');
  panel.id='trail-practice';
  panel.setAttribute('aria-label','Trail practice');
  panel.innerHTML=`
    <header>
      <button id="trail-fold" type="button" aria-expanded="true" aria-controls="trail-work">
        ${icon('M3 18l6-12 4 8 3-5 5 9M7 10l2 1 2-1')}<span>Trail practice</span>
        <span id="trail-mini"></span>${icon('m6 14 6-6 6 6')}
      </button>
      <button id="trail-restart" type="button" aria-label="Restart this walk" title="Restart this walk">${icon('M4 10a8 8 0 1 1 2 8M4 4v6h6')}</button>
    </header>
    <div id="trail-work">
      <select id="trail-site" aria-label="Practice location"></select>
      <div class="trail-readout"><strong id="trail-surface"></strong><span id="trail-speed"></span></div>
      <svg class="trail-profile" viewBox="0 0 264 74" aria-label="Terrain from two metres behind to four metres ahead" role="img">
        <path d="M88 0V74M132 0V74M176 0V74M220 0V74" stroke="#bfd5b943" stroke-dasharray="2 4"/>
        <polygon id="profile-floor" fill="#719660" opacity=".36"/>
        <polyline id="profile-edge" fill="none" stroke="#bad392" stroke-width="2"/>
        <path id="profile-feet" stroke="#f7ecd0" stroke-width="4" stroke-linecap="round"/>
        <polyline id="profile-arc" fill="none" stroke="#ffe2a3" stroke-width="2" stroke-dasharray="4 3"/>
        <circle id="profile-now" cx="88" r="4.5" stroke="#162a24" stroke-width="1.5" fill="#ffda84"/>
      </svg>
      <div class="trail-measures"><span id="trail-grade"></span><span id="trail-steps"></span><span>4 m ahead</span></div>
      <p id="trail-cue"></p>
      <div class="trail-actions">
        <button id="trail-play" type="button"></button>
        <button id="trail-jump" type="button" aria-keyshortcuts="Space">Jump<kbd id="trail-key">Space</kbd></button>
      </div>
      <details id="trail-tuning">
        <summary aria-label="Adjust pace, camera and weather">${icon('M3 7h3m5 0h10M3 17h10m5 0h3M6 5h5v4H6zM13 15h5v4h-5z')}<span id="trail-values"></span>${icon('m6 9 6 6 6-6')}</summary>
        <label>Pace <input id="trail-pace" type="range" min="1" max="12"><output for="trail-pace" id="trail-pace-out"></output></label>
        <label>Camera <select id="trail-view"><option value="follow">Follow hiker</option><option value="eye">Eye level</option></select></label>
        <label id="trail-range">Distance <input id="trail-distance" type="range" min="3" max="18" step=".5"><output for="trail-distance" id="trail-distance-out"></output></label>
        <label>Weather <select id="trail-weather"><option value="dry">Daylight</option><option value="wet">After rain</option></select></label>
      </details>
      <footer>${software ? '<span>Canvas preview</span>' : ''}<a class="trail-exit" href="./">Exit practice</a></footer>
    </div>`;
  document.getElementById('hud').append(panel);
  const $=id=>panel.querySelector('#trail-'+id);
  const section=makeSection(panel,world,pilot);
  const compact=matchMedia('(max-height: 570px), (max-width: 660px)');
  const select=$('site'),fold=$('fold'),work=$('work'),playButton=$('play');
  const poses=new Map();
  for(const site of PRACTICE_SITES.filter(s=>s.group==='hiking')){
    const pose=practicePose(site.id,world,routes);
    if(!pose)continue;
    poses.set(site.id,pose);
    select.add(new Option(site.label,site.id));
  }
  select.value=initial;
  let demo=null,timer=0,steps=0,stepHeight=0,hold=0,wasMoving=false;
  let result='',lastJump='',jumpBadge='',badgeTime=0;
  const isJump=()=>select.value==='toreadora-rock';
  function setText(id,text){
    const node=$(id);
    if(node.textContent!==text)node.textContent=text;
  }
  function button() {
    playButton.innerHTML=demo ? stop+'Stop' : play+(result?'Replay':isJump()?'Watch jump':'Watch walk');
  }
  function cancel(){
    if(demo){demo=null;button();}
  }
  function reset(){
    cancel();
    wasMoving=false;
    steps=stepHeight=hold=timer=0;
    section.reset();
    result=lastJump=jumpBadge='';
    badgeTime=0;
    button();
    const pose=poses.get(select.value);
    world.rockSmash.restoreNear(pose,12);
    place(pose);
    refreshLink();
    focus();
  }
  let linkTimer;
  function refreshLink(){
    if(exit)return;
    clearTimeout(linkTimer);
    const link=new URL(location.href);
    link.searchParams.set('practice',select.value);
    link.searchParams.set('walkPace',pilot.walkPace);
    link.searchParams.set('walkDistance',settings.walkDistance);
    link.searchParams.set('walkView',settings.walkFirstPerson?'first':'follow');
    if(wet())link.searchParams.set('ground','wet');
    else link.searchParams.delete('ground');
    history.replaceState(history.state,'',link);
  }
  let lastSettings;
  function sync(){
    const eye=settings.walkFirstPerson;
    const length=settings.walkDistance+' m',pace=pilot.walkPace+'×';
    setText('key',jumpControl().key);
    const key=[eye,length,pace,wet()].join('/');
    if(lastSettings===key)return;
    // Keys, the camera wheel and the D-pad can change these too.
    if(lastSettings && !exit){
      clearTimeout(linkTimer);
      linkTimer=setTimeout(refreshLink,240);
    }
    lastSettings=key;
    $('pace').value=pilot.walkPace;
    $('view').value=eye?'eye':'follow';
    $('range').hidden=eye;
    $('distance').value=settings.walkDistance;
    $('weather').value=wet()?'wet':'dry';
    setText('pace-out',pace);
    setText('distance-out',length);
    setText('values',pace+' pace · '+(eye?'Eye level':length+' back')+' · '+(wet()?'After rain':'Daylight'));
  }
  function foldWork(closed){
    work.hidden=closed;
    fold.setAttribute('aria-expanded',String(!closed));
    timer=0;
  }
  foldWork(compact.matches);
  fold.onclick=event=>{
    foldWork(!work.hidden);
    if(event.detail && work.hidden)focus();
  };
  const resize=()=>foldWork(compact.matches);
  compact.addEventListener('change',resize);
  if(exit){
    const link=panel.querySelector('.trail-exit');
    link.textContent='Return to my spot';
    link.onclick=event=>{event.preventDefault();exit();};
  }
  $('tuning').addEventListener('change',refreshLink);
  $('restart').onclick=reset;
  select.onchange=reset;
  playButton.onclick=()=>{
    if(demo)cancel();
    else{
      reset();
      demo={start:pilot.distance,jumped:false};
      button();
      if(compact.matches)foldWork(true);
    }
    focus();
  };
  $('jump').onclick=()=>{focus();jump();};
  $('pace').oninput=e=>{pace(+e.target.value);sync();};
  $('distance').oninput=e=>{distance(+e.target.value);sync();};
  $('view').onchange=e=>{view(e.target.value==='eye');sync();focus();};
  $('weather').onchange=e=>{weather(e.target.value==='wet');sync();focus();};
  button();
  sync();
  // Drive real motion input in the same substeps as manual walking. Moving,
  // turning or opening another tool always hands control back.
  function drive(input,available) {
    if(!demo)return;
    const travelled=pilot.distance-demo.start;
    if(!available || input.forward || input.strafe || input.turn || input.pitch || input.boost){
      cancel();return;
    }
    // Leave the boots on the narrow bank between two channels.
    const length=select.value==='stream-bank' ? 9.95 : 9;
    if(travelled>=length || (pilot.walkingBlocked && !pilot.jump)){
      result=pilot.walkBarrier ? walkingHintFor(pilot.walkBarrier,jumpControl().action) :
        'Walk complete. Restart to try it yourself or change the conditions and replay.';
      cancel();return;
    }
    if(isJump() && !demo.jumped && travelled>=.47){
      demo.jumped=true;
      jump(true);
    }
    return {...input,forward:1};
  }
  function describeJump({x,y,z,rise,range}){
    const ground=footingAt(world,x,z,y);
    const location=ground.id==='stream' ? 'in shallow water' : 'on '+ground.label.toLowerCase();
    if(range<.05)return 'Landed in place '+location+'.';
    const vertical=Math.round(Math.abs(rise)*100);
    const change=vertical>1 ? ', '+vertical+' cm '+(rise>0?'up':'down') : '';
    return 'Landed '+location+' · '+range.toFixed(1)+' m across'+change+'.';
  }
  function cue() {
    if(pilot.jump)return 'In the air · '+Math.round(100*(pilot.y-1.85-pilot.jump.floor))+' cm above ground';
    if(hold>0)return (stepHeight>0?'Stepped up ':'Stepped down ')+Math.round(Math.abs(stepHeight)*100)+' cm';
    if(pilot.walkBarrier)return walkingHintFor(pilot.walkBarrier,jumpControl().action);
    if(result)return result;
    if(lastJump)return lastJump;
    const action=jumpControl().action;
    const start=poses.get(select.value);
    if((isJump() || select.value==='toreadora-step') && Math.hypot(pilot.x-start.x,pilot.z-start.z)>2.7)
      return 'Restart to approach the rock again from the same spot.';
    switch(select.value){
      case 'toreadora-rock':return 'Walk forward and '+action+' just before the boulder.';
      case 'toreadora-step':return 'Walk straight onto the slab. The hiker steps up automatically.';
      case 'stream-bank':return software?'Walk through the valley. WebGL adds water ripples.':'Cross the shallows and look for wet prints on the far bank.';
      case 'toreadora-shore':return 'Follow the shoreline. A jump stops at the lake edge.';
      case 'polylepis':return 'Step off the path to compare the packed trail with the forest floor.';
      case 'ruta-steep':return 'Walk uphill, then turn around to feel the change in pace.';
      default:return wet()?'Walk the muddy trail and look back at your tracks.':'Walk, then run. Try the same stretch after rain.';
    }
  }
  function compactCue(surface) {
    if(pilot.jump)return 'Jumping';
    switch(pilot.walkBarrier){
      case 'rock':return jumpControl().short;
      case 'wall':return 'Too high';
      case 'water':return 'Lake edge';
      case 'drop':return 'Sharp drop';
      case 'slope':return 'Steep slope';
      default:return badgeTime>0 ? jumpBadge : surface.label;
    }
  }
  function frame(dt,{visible,speed,landing}){
    if(panel.hidden===visible)panel.hidden=!visible;
    if(!visible){cancel();return;}
    const moving=speed>.03 || !!pilot.jump;
    if(compact.matches && moving && !wasMoving)foldWork(true);
    if(result && moving && !wasMoving){result='';button();}
    wasMoving=moving;
    if(landing){
      section.step(landing);
      if(landing.jump){
        lastJump=describeJump(landing.jump);
        jumpBadge=landing.jump.range<.05 ? 'Landed' : landing.jump.range.toFixed(1)+' m jump';
        badgeTime=1.8;
        hold=0;
      }
      steps++;
      timer=0;
    }
    if(Math.abs(pilot.stepHeight)>.08){stepHeight=pilot.stepHeight;hold=1.12;}
    hold=Math.max(0,hold-dt);
    badgeTime=Math.max(0,badgeTime-dt);
    timer-=dt;
    if(timer>0)return;
    timer=pilot.jump ? .04 : .125;
    section.trackJump();
    const surface=footingAt(world,pilot.x,pilot.z);
    setText('mini',compactCue(surface));
    sync();
    if(work.hidden)return;
    const grade=section.draw();
    setText('surface',surface.label);
    setText('speed',speed.toFixed(1)+' m/s');
    setText('grade',(grade>0?'+':'')+grade+'°');
    setText('steps',steps+(steps===1?' step':' steps'));
    setText('cue',cue());
  }
  function expand(){
    panel.hidden=false;
    foldWork(false);
  }
  function dispose(){
    cancel();
    clearTimeout(linkTimer);
    compact.removeEventListener('change',resize);
    panel.remove();
  }
  return {drive,frame,cancel,expand,dispose,get id(){return select.value;},get playing(){return !!demo;}};
}
