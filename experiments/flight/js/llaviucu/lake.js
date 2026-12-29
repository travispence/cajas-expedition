import {photoFailure} from '../close-up/encounters.js';
import {species} from '../nature-guide.js';
import {notebookIds} from '../photo-storage.js';
import {stops} from './site.js';
import {clamp} from './lake-drawing.js';
import {idealZoom,lakeLife,maxZoom,minZoom} from './lake-transect.js';
import {makeLakeView} from './lake-view.js';

const guide={
  'rainbow-trout':'Look along the pink band for black speckles. A small fin behind the dorsal fin has no visible rays.',
  prenadilla:'Follow the two short whiskers on the broad head. Watch how close the mouth stays to the stone.',
  andesiops:'Count the leaf-shaped gills along the body. Watch the three fine threads at the tail.',
  helicopsyche:'Wait for legs to reach out of the spiral. The tiny grains in the case come from the stream bed.',
  'plant:potamogeton-paramoanus':'Trace a stem up to the surface. Compare the long ribbons below with the short leaves floating above.',
  daphnia:'Look for a beating heart above the dark curve of the gut. Watch how a sweep of the antennae lifts the body.',
  bosmina:'Look below the eye. A pair of feelers makes a curve like a tiny trunk.',
  boeckella:'Look for a forked tail and feelers spread out like wings. They fold back as the animal darts ahead.',
};

const logZoom=Math.log(maxZoom);
const magnification=n=>(n<10?+n.toFixed(1):Math.round(n))+'×';
const mix=(a,b,k)=>a+(b-a)*k;

export async function create(ui){
  const {canvas,button,feedback,signal,actions,transport}=ui;
  const {x,z}=ui.point??stops.lake;
  let known=new Set();
  try{known=await notebookIds();}catch{/* The shutter handles storage errors. */}
  if(signal.aborted)return {};
  const view=makeLakeView(canvas);
  let time=2.63,actors=lakeLife(time),paused=!!ui.reduced,following=true;
  let index=Math.max(0,actors.findIndex(p=>p.id===ui.point?.subject));
  let frame,pending=false,elapsed=0,move=null,lastKey='';
  const lens={x:0,y:0,zoom:idealZoom(actors[index])};
  const pts=new Map();
  canvas.style.touchAction='none';
  canvas.style.cursor='grab';
  const control=(label,handler,key,primary=false)=>{
    const b=button(label,handler,actions,primary);
    b.setAttribute('aria-keyshortcuts',key);
    return b;
  };
  const shutter=control('Take photo',capture,'C',true);
  control('Next clue',()=>seek(index+1),'D');
  control('Previous clue',()=>seek(index-1),'A');
  control('Centre subject',()=>seek(index),'R');
  const play=button('',()=>freeze(!paused),transport);
  play.setAttribute('aria-keyshortcuts','Space');
  const minus=button('−',()=>zoom(lens.zoom/1.4),transport);
  minus.setAttribute('aria-label','Zoom out');
  const range=document.createElement('input');
  range.type='range';range.min=0;range.max=1000;range.step=1;
  range.setAttribute('aria-label','Magnification');
  range.oninput=()=>zoom(Math.exp(logZoom*range.value/1000));
  transport.append(range);
  const plus=button('+',()=>zoom(lens.zoom*1.4),transport);
  plus.setAttribute('aria-label','Zoom in');
  const scale=document.createElement('output');
  transport.append(scale);

  function freeze(value){
    paused=value;
    play.textContent=paused?'Play':'Pause';
  }

  function describe(){
    const target=frame.candidate;
    if(!following&&target)index=actors.findIndex(p=>p.id===target.id);
    const p=actors[index],recorded=known.has(p.id);
    const key=p.id+'-'+recorded+'-'+!!target+'-'+!!move+'-'+!!target?.clear;
    if(lastKey===key)return;
    lastKey=key;
    const entry=species.get(p.id),isPlant=entry.group==='plants';
    const name=recorded?entry.name:entry.title;
    const onScreen=target||move;
    ui.progress.textContent=actors.filter(a=>known.has(a.id)).length+' / '+actors.length+' recorded';
    ui.scene.textContent=onScreen?'Llaviucu · '+p.zone:'Llaviucu · Free look';
    ui.task.textContent=onScreen?name:'Search the shallows';
    ui.hint.textContent=onScreen?guide[p.id]:'Drag across the water or choose Next clue. Centre subject returns to the last point of interest.';
    const description=recorded?entry.name:isPlant?'Unidentified plant':'Unidentified animal';
    canvas.setAttribute('aria-label',onScreen?p.zone+'. '+description+(target?.clear?'. In frame.':'. Adjust framing.'):'Lake shallows. No subject in view.');
  }

  function draw(){
    if(!canvas.width||!canvas.height)return;
    const p=actors[index];
    if(following&&!move){lens.x=p.x;lens.y=p.y;}
    frame=view.draw(actors,time,lens);
    const label=magnification(lens.zoom);
    if(scale.textContent!==label){
      range.value=1000*Math.log(lens.zoom)/logZoom;
      range.setAttribute('aria-valuetext',label);
      scale.textContent=label;
    }
    minus.disabled=lens.zoom<=minZoom;plus.disabled=lens.zoom>=maxZoom;
    describe();
  }

  function zoom(n){
    if(pending)return;
    if(move)following=false;
    move=null;
    lens.zoom=clamp(n,minZoom,maxZoom);
    draw();
  }

  function seek(i){
    if(pending)return;
    index=(i+actors.length)%actors.length;
    const p=actors[index],end=idealZoom(p);
    following=true;
    feedback.textContent='Drag to pan. Tap a subject to follow it. Pinch or scroll to zoom.';
    if(ui.reduced){
      lens.zoom=end;move=null;
    }else{
      // Pull away before moving between microscopic subjects, so a small
      // advance along the lake never sends hundreds of frames rushing past.
      const span=Math.hypot(p.x-lens.x,p.y-lens.y);
      const wide=Math.min(lens.zoom,end,Math.max(1,420/Math.max(1,span)));
      move={...lens,end,wide,age:0};
    }
    draw();
  }

  const distance=()=>{
    const [a,b]=pts.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  let pinch,tap;
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();zoom(lens.zoom*Math.exp(-.0026*e.deltaY));
  },{signal,passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(pending||e.button!==0||pts.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor='grabbing';
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){pinch=lens.zoom/Math.max(1,distance());tap=null;}
    else tap={x:e.clientX,y:e.clientY};
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    const before=pts.get(e.pointerId);
    if(!before||pending||!frame)return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){zoom(pinch*distance());return;}
    if(tap&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<4)return;
    tap=null;move=null;following=false;
    const mm=canvas.width/canvas.clientWidth/frame.ppm;
    lens.x=clamp(lens.x+(before.x-e.clientX)*mm,180,1190);
    lens.y=clamp(lens.y+(before.y-e.clientY)*mm,98,420);
    draw();
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!tap||!frame||!pts.has(e.pointerId))return;
    const box=canvas.getBoundingClientRect(),ratio=canvas.width/box.width;
    const x=(e.clientX-box.left)*ratio,y=(e.clientY-box.top)*ratio;
    const over=frame.edges.filter(p=>Math.abs(x-p.x)<Math.max(20*ratio,p.width*.54)&&Math.abs(y-p.y)<Math.max(20*ratio,p.height*.54))
      .sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
    if(over)seek(actors.findIndex(p=>p.id===over.id));
    tap=null;
  },{signal});
  canvas.addEventListener('lostpointercapture',e=>{
    pts.delete(e.pointerId);
    if(!pts.size)canvas.style.cursor='grab';
  },{signal});

  async function capture(){
    if(pending||!frame)return;
    if(move){feedback.textContent='Wait for the lens to settle.';return;}
    const target=frame.candidate;
    if(!target?.clear){
      feedback.textContent=!target?'No subject in view. Choose a clue or return to the last subject.':
        !target.fits?'Zoom out until the whole subject fits.':target.size<.21?'Zoom in on the subject.':'Move the subject closer to the centre.';
      return;
    }
    const p=actors.find(item=>item.id===target.id);
    const {id,name,latin}=species.get(p.id);
    const activity=p.behavior??'Floating leaves and submerged ribbons';
    freeze(true);
    pending=true;shutter.setAttribute('aria-disabled','true');
    feedback.textContent='Saving photograph…';
    try{
      // ui.photograph copies the canvas synchronously before encoding.
      view.draw(actors,time,lens,false);
      const save=ui.photograph({place:'Llaviucu · '+p.zone,gamePoint:{x,z},zoom:lens.zoom,
        subjects:[{id,name,latin,activity,behaviors:p.behavior?[p.behavior]:[]}]});
      draw();
      await save;
      if(signal.aborted)return;
      known.add(id);
      feedback.textContent='Saved to the field journal. Choose Next clue to keep exploring.';
    }catch(error){if(!signal.aborted)feedback.textContent=photoFailure(error);}
    finally{pending=false;if(!signal.aborted){shutter.removeAttribute('aria-disabled');draw();}}
  }

  function tick(dt){
    if(pending||paused&&!move)return;
    elapsed+=dt;
    if(elapsed<1/30)return;
    const step=Math.min(.1,elapsed);elapsed=0;
    if(!paused){time+=step;actors=lakeLife(time);}
    if(move){
      move.age+=step;
      const k=Math.min(1,move.age/.79),p=actors[index];
      const ease=u=>u*u*(3-2*u);
      const pan=ease(clamp((k-.22)/.56,0,1));
      lens.x=mix(move.x,p.x,pan);lens.y=mix(move.y,p.y,pan);
      const from=k<.5?move.zoom:move.end;
      lens.zoom=Math.exp(mix(Math.log(from),Math.log(move.wide),ease(Math.min(1,Math.min(k,1-k)*2.72))));
      if(k>=1){lens.zoom=move.end;move=null;}
    }
    draw();
  }

  freeze(paused);draw();
  feedback.textContent='Drag to pan. Try Next clue to move from fish to tiny plankton.';
  return {
    resize(w,h){canvas.width=w;canvas.height=h;draw();},
    tick,pause:()=>freeze(true),species:()=>actors[index].id,
    keys:{Space:()=>freeze(!paused),KeyC:capture,KeyR:()=>seek(index),
      KeyA:()=>seek(index-1),KeyD:()=>seek(index+1),
      Minus:()=>zoom(lens.zoom/1.4),Equal:()=>zoom(lens.zoom*1.4)},
    state:()=>({id:actors[index].id,known:known.has(actors[index].id),count:actors.filter(p=>known.has(p.id)).length,
      paused,pending,following,moving:!!move,clear:!move&&!!frame?.candidate?.clear,behavior:actors[index].behavior,
      ...lens,width:frame?.width}),
  };
}
