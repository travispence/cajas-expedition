import {photoFailure} from '../close-up/encounters.js';
import {species} from '../nature-guide.js';
import {notebookIds} from '../photo-storage.js';
import {macroState,makeMacroScene} from './macro-scene.js';
import {stops} from './site.js';

const amphipod=species.get('hyalella-cajasi');
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

export async function create(ui){
  const {canvas,button,feedback,signal,actions,transport}=ui;
  const renderer=makeMacroScene(canvas);
  const {x,z}=ui.point??stops.shallows;
  let known=false;
  try{known=(await notebookIds()).has(amphipod.id);}catch{ /* Storage warnings belong to the shutter. */ }
  if(signal.aborted)return {};
  let t=1.9,paused=!!ui.reduced,pending=false,accumulated=0,frame;
  const lens={zoom:1.4,panX:0,panY:0};
  const touches=new Map();
  canvas.style.touchAction='none';
  canvas.style.cursor='grab';
  ui.scene.textContent='Illincocha · South shore';
  const shutter=button('Take photo',capture,actions,true);
  shutter.setAttribute('aria-keyshortcuts','C');
  const centre=button('Centre animal',reset,actions);
  centre.setAttribute('aria-keyshortcuts','R');
  const pause=button('',()=>freeze(!paused),transport);
  pause.setAttribute('aria-keyshortcuts','Space');
  const minus=button('−',()=>zoom(lens.zoom-.2),transport);
  minus.setAttribute('aria-label','Zoom out');
  const range=document.createElement('input');
  range.type='range';range.min=1;range.max=2.5;range.step=.05;
  range.setAttribute('aria-label','Magnification');
  transport.append(range);
  const plus=button('+',()=>zoom(lens.zoom+.2),transport);
  plus.setAttribute('aria-label','Zoom in');
  const scale=document.createElement('output');
  transport.append(scale);
  range.oninput=()=>zoom(Number(range.value));
  function describe(){
    ui.progress.textContent=known?'Recorded':'Unidentified animal';
    ui.task.textContent=known?amphipod.name:amphipod.title;
    ui.hint.textContent=known?
      'Watch the legs grip the leaf. When the animal lets go, look for the smaller paddles beating under its abdomen.':
      'Follow the dark speck from one frond to the next. Try to frame both pairs of antennae. The white bar measures one millimetre.';
  }
  function freeze(value){
    paused=value;
    pause.textContent=paused?'Play':'Pause';
  }
  function draw(){
    const state=macroState(t);
    frame=renderer.draw(state,lens);
    const label=state.action+'. '+(known?amphipod.name:'Unidentified animal')+
      '. View spans '+frame.width.toFixed(1)+' millimetres.';
    if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label);
  }
  function zoom(value){
    lens.zoom=Math.round(clamp(value,1,2.5)*20)/20;
    range.value=lens.zoom;
    range.setAttribute('aria-valuetext',lens.zoom+' times');
    scale.textContent=lens.zoom+'×';
    minus.disabled=lens.zoom<=1;plus.disabled=lens.zoom>=2.5;
    draw();
  }
  function reset(){
    lens.panX=lens.panY=0;
    if(lens.zoom>2)zoom(2);
    else draw();
    feedback.textContent='The view follows the animal.';
  }
  const span=()=>{
    const [a,b]=touches.values();
    return Math.hypot(b.x-a.x,b.y-a.y);
  };
  let pinch;
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(lens.zoom*Math.exp(-.002*e.deltaY));
  },{signal,passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0 || touches.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor='grabbing';
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size===2)pinch=lens.zoom/Math.max(1,span());
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    const before=touches.get(e.pointerId);
    if(!before)return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size===2){zoom(span()*pinch);return;}
    const mm=canvas.width/canvas.clientWidth/frame.ppm;
    lens.panX=clamp(lens.panX+(before.x-e.clientX)*mm,-11,11);
    lens.panY=clamp(lens.panY+(before.y-e.clientY)*mm,-6,6);
    draw();
  },{signal});
  canvas.addEventListener('lostpointercapture',e=>{
    touches.delete(e.pointerId);
    if(!touches.size)canvas.style.cursor='grab';
  },{signal});

  async function capture(){
    if(pending || !frame)return;
    if(!frame.clear){
      feedback.textContent=!frame.sideOn?
        'Wait for a side view. Press Play if paused.':'The animal is out of frame. Centre it or zoom out.';
      return;
    }
    freeze(true);
    pending=shutter.disabled=true;
    feedback.textContent='Saving photograph…';
    const {action:activity,motion}=macroState(t);
    try{
      await ui.photograph({
        place:'Illincocha · shallows',gamePoint:{x,z},zoom:lens.zoom,
        subjects:[{id:amphipod.id,name:amphipod.name,latin:amphipod.latin,activity,
          behaviors:[motion]}],
      });
      if(signal.aborted)return;
      known=true;describe();
      feedback.textContent=activity+' · Saved to the field journal.';
    }catch(error){if(!signal.aborted)feedback.textContent=photoFailure(error);}
    finally{pending=false;if(!signal.aborted)shutter.disabled=false;}
  }
  function tick(dt){
    if(paused || pending)return;
    accumulated+=dt;
    if(accumulated<1/32)return;
    t+=Math.min(.11,accumulated);accumulated=0;
    draw();
  }
  describe();freeze(paused);zoom(lens.zoom);
  feedback.textContent='Drag to frame. Use the slider, pinch or scroll to zoom.';
  return {
    resize(w,h){canvas.width=w;canvas.height=h;draw();},
    tick,pause:()=>freeze(true),species:()=>amphipod.id,
    keys:{Space:()=>freeze(!paused),KeyC:capture,KeyR:reset,
      Minus:()=>zoom(lens.zoom-.2),Equal:()=>zoom(lens.zoom+.2)},
    state:()=>({known,paused,pending,action:macroState(t).action,...lens,...frame}),
  };
}
