import {bar,barOffset} from './reach-weather.js';
import {curves,exposed,trend,end,WEST,NORTH} from './memory.mjs';
import {stormSecond} from './crossing.js';

export function riverWalk(world,pilot,visit,restoreSky){
  const climate=world.streams.climate;
  const panel=document.getElementById('river-walk');
  const get=id=>document.getElementById('river-'+id);
  const lab=get('study');
  const address=location.port==='8795' && ['localhost','127.0.0.1'].includes(location.hostname)
    ? 'http://127.0.0.1:8788/lab/river-memory/' : lab.href;
  const times=panel.querySelectorAll('[data-minute]');
  let minute=16,playing=false,paused=false,manual=false,clock=0,view='fork',entered=false,crossed=false;
  const near=()=>pilot.mode==='walk' && Math.hypot(pilot.x-4453.589,pilot.z-2612.372)<36;
  function read(){
    const m=manual?minute:climate.minute;
    const open=exposed(m);
    const label=(id,value)=>{if(get(id).textContent!==value)get(id).textContent=value;};
    const url=address+'?minute='+Number(m.toFixed(2));
    if(lab.href!==url)lab.href=url;
    label('time',Math.floor(m+.000001)+' min');
    label('west','West · '+trend(curves[WEST],m));
    label('north','North · '+trend(curves[NORTH],m));
    label('play',playing?'Pause':paused?'Resume':'Play storm');
    get('minute').value=m;
    for(const b of times)b.setAttribute('aria-pressed',String(!playing && Math.abs(m-Number(b.dataset.minute))<.01));
    const atStart=pilot.z>bar.z && Math.abs(barOffset(pilot.x,pilot.z))<.74 && Math.abs(pilot.heading+Math.atan(bar.skew))<.28;
    const hint=crossed?'Across the west branch. Look back for the high-water line.':
      !open ? m<13?'The west current covers the gravel bar.':'The rain has stopped. Watch for the gravel bar.':
      view==='bar' && atStart?'The gravel bar is exposed. Walk straight across.':
      'Choose Gravel bar to face the exposed crossing.';
    label('hint',hint);
  }
  function hold(t){
    manual=true;
    paused=playing=false;
    minute=t;
    climate.setMinute(minute);
    read();
  }
  function go(key){
    view=key;
    crossed=entered=false;
    const onBar=key==='bar';
    const x=onBar?bar.x+3.8*bar.skew:4455.7,z=onBar?bar.z+3.8:2618.45;
    const targetX=onBar?bar.x:4453,targetZ=onBar?bar.z:2612;
    const y=world.sampleHeight(x,z)+1.85;
    visit({mode:'walk',x,y,z,heading:Math.atan2(targetX-x,z-targetZ),
      pitch:Math.atan2(world.sampleBase(targetX,targetZ)+.12-y,Math.hypot(x-targetX,z-targetZ))});
    for(const b of panel.querySelectorAll('[data-river-view]'))
      b.setAttribute('aria-pressed',String(b.dataset.riverView===view));
    read();
  }
  function resume(){
    if(!manual)return;
    manual=paused=playing=false;
    restoreSky();
  }
  for(const id of ['time-select','weather-front','weather-clock','weather-pause'])
    document.getElementById(id).addEventListener('input',resume);
  for(const b of times)b.onclick=()=>hold(+b.dataset.minute);
  get('minute').oninput=e=>hold(+e.target.value);
  get('play').onclick=()=>{
    if(playing){playing=false;paused=true;}
    else if(paused){playing=true;paused=false;}
    else{hold(0);playing=true;crossed=entered=false;}
    read();
  };
  for(const b of panel.querySelectorAll('[data-river-view]'))b.onclick=()=>go(b.dataset.riverView);
  get('fold').onclick=()=>{
    const main=get('details');
    main.hidden=!main.hidden;
    get('fold').setAttribute('aria-expanded',String(!main.hidden));
  };
  return {
    resumeSky:resume,
    start(key,initial){
      get('details').hidden=false;
      get('fold').setAttribute('aria-expanded','true');
      clock=0;
      hold(initial!=null && initial!=='' && Number.isFinite(+initial)
        ?Math.min(end,Math.max(0,+initial)):key==='bar'?21:16);
      go(key==='bar'?'bar':'fork');
    },
    show(allowed){
      panel.hidden=!allowed || !near();
      if(!panel.hidden)read();
    },
    advance(dt){
      if(!near()){resume();entered=false;return;}
      if(!manual)return;
      clock+=dt;
      if(playing){
        minute=Math.min(end,minute+dt*(minute<26?1.32:3.7));
        if(minute>=end)playing=false;
      }
      climate.setMinute(minute);
      // The weather loop wraps at 135 s. Hold the last dry frame on replay.
      return {seconds:Math.min(134.9999,stormSecond(minute)),clock,hour:15.25+minute/60};
    },
    moved(x,z){
      if(!near() || crossed || !exposed(climate.minute) || Math.abs(barOffset(pilot.x,pilot.z))>1.05 ||
          Math.hypot(x-pilot.x,z-pilot.z)>4){entered=false;return;}
      if(z>=bar.z+1.06 && pilot.z<bar.z+1.06)entered=true;
      if(pilot.z>bar.z+1.06)entered=false;
      if(entered && pilot.z<bar.z-1.55)crossed=true;
    },
    diagnostics(){
      return {minute:climate.minute,playing,view,crossed,open:exposed(climate.minute),
        west:climate.levels[WEST*4],north:climate.levels[NORTH*4],...world.streamBanks.diagnostics()};
    },
  };
}
