import {kayak} from './models.js';
import {launch,landing,paddle} from './lake.js';
import {range,ahead} from './land.js';
import {fishingBank} from '../fishing/bank.js';

const $=id=>document.getElementById(id);
export function paddling({world,pilot,camera,root,notice,clear,place,reduced,sound,record,sky,fish,traces,canFish,fishing}){
  const dialog=$('kayak'),keys=new Set();
  const guide=dialog.querySelector('.boat-guide');
  guide.tabIndex=-1;
  const {hull,blade,grip}=kayak();
  root.add(hull);
  hull.visible=false;
  let boat=null,messageFor=0,clock=0,report=0,drag=null,paused=false,prevSplash=-1;
  function message(text,seconds=3.5){
    $('boat-message').textContent=text;
    messageFor=seconds;
  }
  function splash(q){
    if(!boat || world.sampleWaterLevel(q.x,q.z)!==boat.level)return;
    world.disturbances?.splash(q.x,q.z,boat.level,.55);
    if(clock-prevSplash>.48){sound.plink(1);prevSplash=clock;}
  }
  function reset(){
    keys.clear();drag=null;
    if(boat)boat.velocity=boat.yaw=boat.stroke=0;
  }
  function start(){
    const spot=launch(world,pilot);
    if(!spot)return notice('Face open water from a low bank. Try Trips → Kayak launch.');
    clear();
    boat=spot;
    paused=false;
    report=0;
    reset();
    $('boat-fish').hidden=!canFish();
    dialog.showModal();
    guide.focus({preventScroll:true});
    message(traces.foundTin?'Head for a low shore to land.':'Paddle along the shore or look for the floating tin.');
    sync(0);
  }
  function leave(land=false){
    if(!boat)return;
    const spot=land?landing(world,boat):null;
    if(land && !spot)return message('Face a low, dry bank within 6 m. Esc returns to your launch.');
    if(land && range(boat.launch,spot)>12)record('land');
    reset();
    hull.visible=false;
    boat=null;
    dialog.close();
    clear();
    if(spot)place(spot);
    notice(land?'Ashore · Your kayak is packed.':'Back at your launch.');
  }
  function cast(){
    if(!boat || !canFish())return;
    const bank=fishingBank(world,boat,true);
    if(!bank)return message('Turn toward a longer stretch of open water.');
    reset();
    if(fish({bank,boat}))hull.visible=false;
  }
  function search(){
    if(boat)traces.search(boat);
  }
  function pause(){
    if(!boat)return;
    reset();
    paused=true;
    message('Paused · Paddle or turn to continue.',Infinity);
  }
  function key(e,down){
    if(e.metaKey || e.ctrlKey || e.altKey)return;
    if(!['KeyW','KeyS','KeyA','KeyD','KeyE','KeyF','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Escape'].includes(e.code))return;
    if(e.code==='Enter' && e.target.closest?.('button'))return;
    e.preventDefault();
    if(!down){keys.delete(e.code);return;}
    if(e.repeat)return;
    if(e.code==='Escape')return leave();
    if(e.code==='Enter')return leave(true);
    if(e.code==='KeyE')return cast();
    if(e.code==='KeyF')return search();
    if(e.target.closest?.('button'))guide.focus({preventScroll:true});
    keys.add(e.code);
  }
  function control(pad){
    const {pressed,move,look}=pad;
    if(pressed.back)return leave();
    if(pressed.flap)return leave(true);
    if(pressed.descend)return cast();
    if(pressed.cycleCamera)return search();
    if(pressed.pause)return pause();
    gamepad={forward:-move.y,turn:move.x+look.x,pitch:-look.y};
  }
  let gamepad=null;
  let lastHints;
  function hints(){
    const pad=fishing.pad, touch=fishing.touch;
    const source=pad || (touch?'touch':'keyboard');
    if(lastHints===source)return;
    lastHints=source;
    for(const [id,key] of [
      ['exit',pad?pad.back:'Esc'],['fish',pad?pad.descend:'E'],
      ['land',pad?pad.flap:'Enter'],['search',pad?pad.cycleCamera:'F']
    ]){
      const cap=$('boat-'+id).querySelector('kbd');
      cap.textContent=key;
      cap.hidden=touch || !key;
    }
    $('boat-controls').textContent=pad?'Left stick to paddle and steer · Right stick to look':
      touch?'Drag to look around':'W / S paddle & reverse · A / D steer · ↑ ↓ look';
  }
  function sync(dt){
    hints();
    const t=reduced?0:clock;
    const wave=reduced?0:Math.sin(t*1.84)*.012;
    const swing=reduced?0:Math.sin(boat.stroke*Math.PI);
    hull.visible=true;
    hull.position.set(boat.x,boat.level+.026+wave,boat.z);
    hull.rotation.set(wave*.6,-boat.heading,wave-.025*boat.side*swing,'YXZ');
    blade.position.set(0,.48,-.84+.46*swing*(1-boat.stroke*2));
    blade.rotation.set(-.12,.06+.28*boat.side*swing,-.09-boat.side*.45*swing,'YXZ');
    grip();
    camera.position.set(boat.x,boat.level+.94+wave,boat.z);
    camera.rotation.set(boat.pitch,-boat.heading,0,'YXZ');
    camera.fov=72;
    camera.updateProjectionMatrix();
    if(report<=0){
      report=.18;
      $('boat-distance').textContent=Math.floor(boat.distance)+' m · '+Math.round((boat.heading*180/Math.PI+360)%360)+'°';
      $('boat-search').querySelector('span').textContent=traces.cacheClue(boat);
      $('boat-land').classList.toggle('ready',!!landing(world,boat));
    }
  }
  function frame(dt){
    if(!boat)return;
    const held=(a,b)=>Number(keys.has(a)||keys.has(b));
    // An idle connected pad must not swallow keyboard paddling.
    const input={forward:held('KeyW')-held('KeyS') || gamepad?.forward || 0,
      turn:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft') || gamepad?.turn || 0,
      pitch:held('ArrowUp')-held('ArrowDown') || gamepad?.pitch || 0};
    gamepad=null;
    if(paused && (input.forward||input.turn||input.pitch)){paused=false;message('',0);}
    clock+=dt;
    if(messageFor>0 && (messageFor-=dt)<=0)message('',0);
    if(!paused){
      if(paddle(world,boat,input,dt,sky()?.wind,splash) && messageFor<=0)message('Shoreline · Turn, reverse or land.');
      if(boat.strokes>0 && boat.distance>4)record('paddle');
    }
    report-=dt;
    sync(dt);
  }
  // Returning from the nested rod dialog can leave focus on the document.
  // Let the topmost dialog own each press, including Esc.
  window.addEventListener('keydown',e=>{
    if(boat && dialog.open && !$('fishing').open && !e.defaultPrevented)key(e,true);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  dialog.oncancel=e=>{e.preventDefault();leave();};
  dialog.addEventListener('pointerdown',e=>{
    if(e.target!==dialog || !boat || e.button!==0)return;
    e.preventDefault();
    guide.focus({preventScroll:true});
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    dialog.setPointerCapture(e.pointerId);
  });
  dialog.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId || !boat)return;
    boat.heading+=(e.clientX-drag.x)*.005;
    boat.pitch=Math.max(-.65,Math.min(.58,boat.pitch-(e.clientY-drag.y)*.004));
    drag.x=e.clientX;drag.y=e.clientY;
  });
  dialog.addEventListener('lostpointercapture',()=>{drag=null;});
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  $('boat-exit').onclick=()=>leave();
  $('boat-land').onclick=()=>leave(true);
  $('boat-fish').onclick=cast;
  $('boat-search').onclick=search;
  return {start,frame,control,pause,message,get boat(){return boat;},get paused(){return paused;}};
}
