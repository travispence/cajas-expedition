import {buildScene} from './scene.js';
import {fieldLessons, setLessonLink} from '../js/field-lessons.js';

const woodlandPhotos=[
  ['erratic','Open grass meets a dense band of trees at the foot of the slope. Supplied field photograph.'],
  ['valley-reference','The wooded valley walls at Llaviucu, geosite G9. Navarrete et al. (2022), cropped from figure 5f, CC BY 4.0.']
];
const stations=[
  {title:'At the forest edge',note:'Look for pink Vallea flowers and blue sage beside the ferns. The meadow opens below this evergreen forest.',photos:woodlandPhotos},
  {title:'Turquoise Jay',note:'Follow the black mask from the bill past the eye to a thin collar. This jay is staged on a low branch for a closer look.',photos:woodlandPhotos},
  {title:'A garden on bark',note:'Follow the curved leaves to the centre of the bromeliad. Its roots grip the tree above the forest floor.',photos:woodlandPhotos},
  {title:'Across the moraine',note:'Follow the low arc of boulders across the valley floor.',lesson:fieldLessons.boulders,
   photos:[['erratic','An isolated boulder rises from short grass below the wooded valley wall. Supplied field photograph.'],
     ['valley-reference','Llaviucu valley, geosite G9. Navarrete et al. (2022), cropped from figure 5f, CC BY 4.0.']]},
  {title:'Inside the bend',note:'Look for the dark waterline and the pale gravel tapering into grass.',lesson:fieldLessons.streams,
   photos:[['gravel','A quiet meander exposes a pale gravel bar with a narrow wet margin. Supplied field photograph.'],
     ['streambed','Mixed stone sizes and shallow burial in a smaller channel. Supplied field photograph.'],
     ['riffle','A faster reach carries broken water beside taller vegetation. Supplied field photograph.']]},
  {title:'Growth in a moss seam',note:'Look along the green joint for the clustered fruiting bodies.',lesson:fieldLessons.fungi,
   photos:[['erratic','Moss picks out recesses between exposed faces. The fungal colony in the model is an interpretation. Supplied field photograph.']]}
];
const q=s=>document.querySelector(s),buttons=[...document.querySelectorAll('[data-stop]')];
const dialog=q('dialog'),slider=q('#distance'),play=q('#play');
const canvas=q('canvas'),reset=q('#reset-look');
let model,distance=0,station=0,walking=false,frame,prior=0,goal=0;
let yaw=0,pitch=0,drag,watchFrame;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let seconds=0,lastLook=0;
const watchingJay=()=>station===1 && model && Math.abs(distance-model.stops[1])<1.48
  && !walking && !reduced.matches && !document.hidden && !dialog.open;
function watch(now){
  watchFrame=undefined;
  if(!watchingJay())return;
  if(now-lastLook>50){
    seconds+=Math.min(.1,(now-lastLook)/1000);
    lastLook=now;
    model.render(distance,yaw,pitch,seconds);
  }
  watchFrame=requestAnimationFrame(watch);
}
function resumeWatch(){
  if(!watchFrame && watchingJay())watchFrame=requestAnimationFrame(watch);
}
dialog.onclose=resumeWatch;
reduced.onchange=resumeWatch;
function look(x,y){
  yaw=x;pitch=Math.max(-1.15,Math.min(1.15,y));
  reset.hidden=!(yaw||pitch);
  model?.render(distance,yaw,pitch,seconds);
}
canvas.onpointerdown=e=>{
  if(!model)return;
  pause();
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
};
canvas.onpointermove=e=>{
  if(drag?.id===e.pointerId)look(drag.yaw+(e.clientX-drag.x)*.005,drag.pitch+(e.clientY-drag.y)*.005);
};
canvas.onlostpointercapture=()=>{drag=null;};
canvas.onkeydown=e=>{
  if(!model)return;
  const keys={ArrowLeft:[.09,0],ArrowRight:[-.09,0],ArrowUp:[0,.09],ArrowDown:[0,-.09],Home:[-yaw,-pitch]};
  if(!Object.hasOwn(keys,e.key))return;
  e.preventDefault();pause();
  const [x,y]=keys[e.key];look(yaw+x,pitch+y);
};
reset.onclick=()=>{look(0,0);canvas.focus();};

function label(i) {
  station=i;q('#title').textContent=stations[i].title;q('#note').textContent=stations[i].note;
  setLessonLink(q('#walk-lesson'), stations[i].lesson);
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
}
function update(value) {
  distance=Math.max(0,Math.min(model.stops.at(-1),value));
  slider.value=distance; q('#metres').textContent=Math.round(distance)+' m';
  slider.setAttribute('aria-valuetext',Math.round(distance)+' metres');
  const [,jay,bromeliad,moraine,gravel,moss]=model.stops;
  const i=distance>=moss-.25?5:distance>=gravel-13?4:distance>=moraine-4?3:
    distance>=bromeliad-4.55?2:distance>=jay-2.3?1:0;
  if(i!==station) label(i);
  look(0,0);
}
function pause(){walking=false;cancelAnimationFrame(frame);play.textContent= model && distance>=model.stops.at(-1)-.05?'Walk again':'Walk';resumeWatch();}
function advance(now) {
  if(!walking) return;
  const dt=Math.min(.15,(now-prior)/1000);prior=now;
  update(Math.min(goal,distance+dt*(distance<model.stops[3]?1.45:distance<model.stops[4]-8?4.2:1.1)));
  if(distance>=goal) pause();else frame=requestAnimationFrame(advance);
}
play.onclick=()=>{
  if(!model)return;
  if(walking){pause();return;}
  if(distance>=model.stops.at(-1)-.05) update(0);
  goal=model.stops.find(d=>d>distance+.01)??model.stops.at(-1);walking=true;play.textContent='Pause';
  prior=performance.now();frame=requestAnimationFrame(advance);
};
slider.oninput=()=>{if(model){update(Number(slider.value));pause();}};
buttons.forEach((button,i)=>button.onclick=()=>{
  if(model){update(model.stops[i]);pause();}else label(i);
});
q('#compare').onclick=()=>{
  pause();const container=q('#photos');container.replaceChildren();q('#ref-title').textContent=stations[station].title;
  for(const [file,caption] of stations[station].photos) {
    const figure=document.createElement('figure'),img=document.createElement('img'),text=document.createElement('figcaption');
    img.src='./'+file+'.webp';img.alt=caption.split('. ')[0];text.textContent=caption;figure.append(img,text);container.append(figure);
  }
  dialog.showModal();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else resumeWatch();});
const initial=new URLSearchParams(location.search).get('stop');
label(Math.max(0,['forest','jay','bromeliad','moraine','gravel','moss'].indexOf(initial)));
try {
  model=await buildScene(q('canvas'));
  slider.max=model.stops.at(-1);slider.disabled=false;play.disabled=false;
  q('#status').textContent='';update(model.stops[station]);pause();new ResizeObserver(()=>model.render(distance,yaw,pitch,seconds)).observe(canvas);
} catch(error) {
  console.error(error);q('#status').textContent='3D unavailable. Explore the field photographs.';
}
