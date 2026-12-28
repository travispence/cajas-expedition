import { scenes, loadSequence, decodeSequence, localTime, DURATION } from './satellite-weather.js';
import { createObservationMap } from './sky-observations.js';
import { conditions, PERIOD, sampleWeather, SECONDS_PER_HOUR, START_HOUR, STRIKES, wrap } from './weather-field.js';

const $=id=>document.getElementById(id);
const stamps={dawn:[0,6.48],flash:[STRIKES[1][0],16.25],hail:[46,16.68],clearing:[68,17.3],sunset:[77,17.66]};
const format=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const set=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
const compass=['N','NE','E','SE','S','SW','W','NW'];
function strikeLabel({bearing,distance}){
  const point=compass[wrap(Math.round(bearing*4/Math.PI),8)];
  return 'Lightning · '+point+' '+(distance/1000).toFixed(1)+' km';
}

// A time cross-section of the authored front. Cloud base, falling rain, hail
// and the branching marks use the same samples and event times as the game.
// Only the playhead moves. Redraw the strip after a change to the sun clock.
function drawFront(canvas,startHour,lightning){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  if(!ctx)return;
  const gradient=ctx.createLinearGradient(0,0,w,0);
  const samples=[];
  for(let x=0;x<=w;x+=3){
    const t=x*PERIOD/w;
    const {cover,rain,hail,day,gold}=sampleWeather(startHour+t/SECONDS_PER_HOUR,t);
    const bright=day*(1-cover);
    const colour=[32+bright*(55+152*gold),58+bright*(119+4*gold),78+bright*(114-80*gold)];
    gradient.addColorStop(x/w,'rgb('+colour.join(' ')+')');
    samples.push({x,cover,rain,hail,day});
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  const air=ctx.createLinearGradient(0,0,0,h);
  air.addColorStop(0,'rgba(15,35,45,.52)');air.addColorStop(1,'rgba(255,240,191,.34)');
  ctx.fillStyle=air;ctx.fillRect(0,0,w,h);
  for(let i=0;i<samples.length;i++){
    const {x,rain,hail,day}=samples[i];
    if(day<.58 && i%4===0){
      ctx.fillStyle='rgba(242,241,207,.83)';ctx.fillRect(x,4+(i*53)%82,2,2);
    }
    if(rain+hail<.03 || i%2)continue;
    ctx.strokeStyle='rgba(214,237,247,'+rain*.77+')';ctx.lineWidth=1.75;
    ctx.beginPath();ctx.moveTo(x,28+i%14);ctx.lineTo(x+13,99+i%26);ctx.stroke();
    if(hail>.16){
      ctx.fillStyle='rgba(241,247,235,'+hail+')';
      ctx.fillRect(x,42+(i*17)%73,4,4);
    }
  }
  for(let row=0;row<2;row++){
    ctx.fillStyle=row?'#15303d':'#455e6d';
    ctx.beginPath();ctx.moveTo(0,0);
    for(const {x,cover} of samples)ctx.lineTo(x,Math.max(0,cover*(49-row*19)+4*Math.sin(x*.21)+3*Math.sin(x*.054)-2));
    ctx.lineTo(w,0);ctx.closePath();ctx.fill();
  }
  if(lightning){
    ctx.lineWidth=2.6;ctx.strokeStyle='#fff0bd';
    for(const [time] of STRIKES){
      const x=w*time/PERIOD;
      ctx.beginPath();ctx.moveTo(x+4,18);ctx.lineTo(x-5,47);ctx.lineTo(x+5,42);ctx.lineTo(x-4,74);ctx.stroke();
    }
  }
  // Windward and leeward ridges bound the rainfall diagram.
  for(let row=0;row<3;row++){
    ctx.fillStyle=['#415d6299','#29474bc9','#18383a'][row];
    ctx.beginPath();ctx.moveTo(0,h);
    for(let x=0;x<=w;x+=3){
      const m=x+row*81;
      ctx.lineTo(x,96+row*15+Math.sin(m*.037)*10+Math.sin(m*.091)*4+Math.cos(m*.21)*2);
    }
    ctx.lineTo(w,h);ctx.fill();
  }
  ctx.fillStyle='#fff4dfaa';
  for(let s=5;s<PERIOD;s+=5){
    const tick=s%15?5:12;
    ctx.fillRect(s/PERIOD*w,h-tick,2,tick);
  }
}

export function createWeatherPanel({weather,activate,restore,open,close,photo,vantage,canTravel,reduced,waterStudy,
    archiveTour=false,canExplore,observer,software}){
  const panel=$('weather-panel'),mini=$('weather-mini'),settings=$('living-settings');
  const track=$('weather-seek'),pause=$('weather-pause'),play=$('weather-play');
  const flash=$('weather-lightning'),adjust=$('weather-adjust'),options=$('weather-options');
  const views=$('weather-vantage');
  const moments=[...panel.querySelectorAll('[data-moment]')];
  const marker=$('weather-playhead');
  let folded=false,history=null,returnFromPhoto=false,base=START_HOUR,profile='',lastPlay=null;
  let dragging=false,lastPosition=-1;
  const picker=$('archive-scene'),seek=$('archive-seek'),status=$('archive-status');
  let loading=null,configured=null,observations;
  const choice=$('archive-choice'),file=$('archive-file'),original=$('archive-original');
  const ordinaryViews=Array.from(views.options);
  const local=new Option('Local snapshot','recent');
  const browse=new Option('Open local scan…','browse');
  for(const [key,study] of Object.entries(scenes)){
    if(key!=='recent')picker.add(new Option(study.name,key));
  }
  picker.add(browse);
  picker.onchange=()=>{
    if(picker.value==='browse'){
      cancelLoad();
      file.value='';
      file.click();
    }else loadStudy(picker.value);
  };
  file.onchange=()=>{if(file.files[0] && !panel.hidden)loadStudy('recent',null,file.files[0]);};
  seek.oninput=()=>{if(weather.archive)weather.observe(weather.archive,Number(seek.value));};
  original.hidden=software;
  original.onclick=()=>{
    weather.reference=!weather.reference;
    original.setAttribute('aria-pressed',String(weather.reference));
  };
  $('archive-map').onclick=()=>{
    observations??=createObservationMap(observer);
    observations.toggle();
  };
  function cancelLoad(){
    loading?.abort();
    loading=null;
    picker.value=weather.archive?.name??'living';
    status.hidden=true;
  }
  async function loadStudy(requested,initialView,upload){
    cancelLoad();
    const job=loading=new AbortController();
    const name=upload?'recent':requested==='living' || (Object.hasOwn(scenes,requested) && requested!=='recent')?requested:'sunset';
    if(!upload)picker.value=name;
    if(initialView)views.value=initialView;
    status.hidden=name==='living';
    set(status,'Opening satellite scans…');
    try{
      if(name==='living')weather.returnToWeather();
      else{
        if(upload?.size>632004)throw Error('Unexpected scan size');
        const sequence=upload?decodeSequence(await upload.arrayBuffer(),name):await loadSequence(name,null,job.signal);
        if(job.signal.aborted){sequence.dispose();return;}
        weather.observe(sequence,upload?DURATION:DURATION/2);
      }
      status.hidden=true;
      if(!initialView && !panel.hidden){
        activate();
        // Only the dedicated replay link stages a new camera for each study.
        if(archiveTour && canTravel())changeView(views.value);
      }
    }catch(error){
      if(job.signal.aborted)return;
      picker.value=weather.archive?.name??'living';
      set(status,upload?'Choose a Cajas recent.bin file from the local observatory.':'Scans unavailable. Choose another sky or try again.');
    }finally{if(loading===job)loading=null;}
  }
  function configureArchive(sequence){
    if(configured===sequence)return;
    configured=sequence;
    const enabled=!!sequence;
    panel.classList.toggle('satellite',enabled);
    $('archive-time').hidden=!enabled;
    $('archive-tools').hidden=!enabled;
    if(enabled)expandOptions(false);
    else observations?.close();
    if(sequence?.name==='recent')picker.add(local,browse);
    else local.remove();
    $('weather-replay').title=enabled?'Replay 20 minutes of satellite observations':'Replay the storm from 15:15';
    picker.value=sequence?.name??'living';
    if(!waterStudy){
      views.querySelector('[value=ridge]').textContent=enabled?'Toreadora summit':'Toreadora ridge';
      views.querySelector('[value=clouds]').textContent=enabled?'Condor flight':'Above the clouds';
    }
    if(!enabled){$('archive-stamps').replaceChildren();return;}
    const stamp=localTime(sequence.instants[1],true).split(',')[0];
    set($('archive-caption'),'GOES-19 · '+stamp+(software?' · Canvas preview':' · Modeled sky'));
    $('archive-stamps').replaceChildren(...sequence.instants.map((ms,i)=>{
      const stop=document.createElement('button');
      stop.textContent=localTime(ms);
      stop.onclick=()=>weather.observe(sequence,i*DURATION/2);
      return stop;
    }));
  }
  flash.checked=weather.lightning;
  flash.onchange=()=>{weather.lightning=flash.checked;};
  function changeView(name,moment){
    views.value=name;
    vantage(name,moment);
    // Switching between flight and walking dismisses ordinary tool panels.
    if(panel.hidden)open();
  }
  views.onchange=()=>{
    // Toreadora overlooks keep one fixed front. The water walk compares
    // distant basins at the same instant in their local storms.
    changeView(views.value);
    if(waterStudy)weather.recenter();
    views.focus({preventScroll:true});
  };
  function moment(id){
    const [t,sunHour]=stamps[id];
    if(vantage && !waterStudy && canTravel()){
      if(id==='clearing' || (id==='dawn' && views.value!=='clouds'))changeView('east',id);
      if(id==='flash' || (id==='sunset' && views.value!=='clouds'))changeView(views.value==='shore'?'shore':'ridge',id);
    }
    weather.seek(t,{sunHour,recenter:true});
  }
  for(const button of moments)button.onclick=()=>{
    moment(button.dataset.moment);
    button.focus({preventScroll:true});
  };
  function expandOptions(value){
    adjust.setAttribute('aria-expanded',String(value));
    adjust.setAttribute('aria-label',value?'Back to storm replay':'Adjust weather, time and lightning');
    adjust.title=value?'Back to storm replay':'Adjust weather';
    options.hidden=!value;
    panel.scrollTop=0;
  }
  adjust.onclick=()=>expandOptions(options.hidden);
  $('weather-fold').onclick=()=>{close();folded=true;};
  mini.onclick=()=>open();
  $('weather-restore').onclick=()=>{close();restore(history??'daylight');history=null;};
  $('weather-replay').onclick=()=>weather.archive?weather.observe(weather.archive,0,true):
    weather.seek(0,{sunHour:START_HOUR,play:true,recenter:true});
  play.onclick=()=>{
    if(weather.archive && weather.frame.time>=DURATION)weather.observe(weather.archive,0,true);
    else pause.checked=!pause.checked;
  };
  track.onpointerdown=()=>{dragging=true;pause.checked=true;};
  track.onpointercancel=track.onlostpointercapture=track.onpointerup=track.onblur=()=>{dragging=false;};
  track.oninput=()=>{
    let t=Number(track.value);
    // On a phone a flash occupies less than a pixel. Let a nearby tap land
    // on the stroke, keeping arrow keys free to step through its decay.
    if(dragging && flash.checked){
      const hit=STRIKES.find(([second])=>Math.abs(t-second)<1.5);
      if(hit)t=hit[0];
    }
    const cycle=Math.floor(weather.frame.time/PERIOD);
    weather.seek(cycle*PERIOD+t,{sunHour:base+t/SECONDS_PER_HOUR});
  };
  function takePhoto(){
    returnFromPhoto=true;
    close();
    photo();
  }
  $('weather-photo').onclick=takePhoto;
  function update(frame,showMini){
    if(!frame || frame.replay)folded=false;
    const compact=folded && showMini;
    if(mini.hidden===compact)mini.hidden=!compact;
    if(!frame || panel.hidden && !compact)return;
    configureArchive(frame.archive?weather.archive:null);
    const state=frame.archive?scenes[frame.archive.name].name:conditions(frame);
    const clock=$('weather-hour').textContent;
    if(compact){
      set(mini.querySelector('span'),state+' · '+clock);
      return;
    }
    const t=wrap(frame.time,PERIOD);
    const playing=!pause.checked;
    if(playing!==lastPlay){
      set(play.querySelector('span'),playing?'Pause':'Play');
      play.querySelector('path').setAttribute('d',playing?'M7 5h3v14H7ZM14 5h3v14h-3Z':'M7 5v14l12-7Z');
      lastPlay=playing;
    }
    waterStudy?.update(frame,!$('weather-vantage-row').hidden);
    set($('weather-now'),frame.archive?'Satellite skies':state);
    set(choice.querySelector('span'),frame.archive?'Scene':'Satellite skies');
    set($('weather-local'),clock);
    if(frame.archive){
      set($('weather-wind'),weather.reference?'· Original sky':playing?'· 20× replay':'· Paused');
      if(original.getAttribute('aria-pressed')!==String(weather.reference))
        original.setAttribute('aria-pressed',String(weather.reference));
      observations?.update(weather.archive,frame.archive);
      if(+seek.value!==+frame.time.toFixed(1))seek.value=frame.time;
      if(seek.getAttribute('aria-valuetext')!==clock)seek.setAttribute('aria-valuetext',clock);
      return;
    }
    set($('weather-wind'),'SW '+Math.round(frame.wind.speed*3.6)+' km/h');
    const label=frame.front!=='auto'?'Fixed weather · drag to replay':frame.strike?strikeLabel(frame.toStrike):
      frame.rainbow>.6 && !vantage?(frame.hour>12?'Rainbow to the east':'Rainbow to the west'):t<12?'Before the rain':t<27?'Storm approaching':
      t<43?'Storm front':t<51?'Hail shower':t<65?'Rain easing':t<81?'Clearing sky':'Drying ground';
    set($('weather-event'),label);
    set($('weather-position'),format(t));
    const stamp=t.toFixed(1);
    if(+track.value!==+stamp)track.value=stamp;
    const description=(playing?format(t):format(t)+'.'+stamp.split('.')[1])+' · '+label;
    if(track.getAttribute('aria-valuetext')!==description)track.setAttribute('aria-valuetext',description);
    if(t!==lastPosition){
      marker.style.left=(100*t/PERIOD)+'%';
      lastPosition=t;
    }
    base=wrap(frame.hour-t/SECONDS_PER_HOUR,24);
    const key=base.toFixed(3)+'/'+flash.checked;
    if(key!==profile){
      drawFront($('weather-profile'),base,flash.checked);
      profile=key;
      set(panel.querySelector('[data-moment="flash"]'),flash.checked?'Lightning':'Storm');
    }
    for(const b of moments){
      const [when,sunHour]=stamps[b.dataset.moment];
      const selected=!playing && frame.front==='auto' && Math.abs(when-t)<.06 && Math.abs(sunHour-frame.hour)<.01;
      if(b.getAttribute('aria-pressed')!==String(selected))b.setAttribute('aria-pressed',String(selected));
    }
  }
  return {
    snapshot:()=>({folded,history}),
    restorePanel(state){
      folded=state.folded;
      history=state.history;
    },
    // Site visits reuse the panel. Restore its normal options when leaving a
    // water study so a later visit cannot jump to a stale sampling station.
    setTour(travel,study){
      if(waterStudy && !study){
        views.replaceChildren(...ordinaryViews);
        views.setAttribute('aria-label','Toreadora viewpoint');
        $('water-reading').hidden=true;
      }
      waterStudy=study;
      vantage=travel;
      configured=undefined;
    },
    open(current,initial){
      folded=false;
      mini.hidden=true;
      choice.hidden=!(archiveTour || canExplore() || weather.archive);
      const tour=vantage && canTravel();
      $('weather-vantage-row').hidden=!tour;
      set(panel.querySelector('[data-moment="clearing"]'),tour && !waterStudy?'Rainbow':'Clearing');
      if(current!=='living')history=current;
      const preset=history??'daylight';
      const name=$('time-select').querySelector('option[value="'+preset+'"]').textContent;
      set($('weather-restore'),'Restore '+name);
      if(initial){
        if(Object.hasOwn(stamps,initial))moment(initial);
        else if(waterStudy)weather.seek(0,{sunHour:13.5,play:!reduced,recenter:true});
        else weather.seek(17,{sunHour:START_HOUR+17/SECONDS_PER_HOUR,play:!reduced,recenter:true});
      }
      activate();
      $('weather-inputs').append(settings);
      expandOptions(false);
      panel.scrollTop=0;
      update(weather.frame,false);
    },
    close(){
      cancelLoad();
      observations?.close();
      $('options-weather').insertBefore(settings,$('settings-sky'));
      folded=false;
    },
    resume(){
      if(!returnFromPhoto)return;
      returnFromPhoto=false;
      open();
      queueMicrotask(()=>$('weather-photo').focus({preventScroll:true}));
    },
    update,takePhoto,loadStudy,
  };
}
