import {buildScene} from './scene.js';
import {fieldLessons, setLessonLink} from '../js/field-lessons.js';

const stations=[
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
let model,distance=0,station=0,walking=false,frame,prior=0,goal=0;
function label(i) {
  station=i;q('#title').textContent=stations[i].title;q('#note').textContent=stations[i].note;
  setLessonLink(q('#walk-lesson'), stations[i].lesson);
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
}
function update(value) {
  distance=Math.max(0,Math.min(model.stops[2],value));
  slider.value=distance; q('#metres').textContent=Math.round(distance)+' m';
  slider.setAttribute('aria-valuetext',Math.round(distance)+' metres');
  const i=distance>=model.stops[2]-.25?2:distance>=model.stops[1]-13?1:0;
  if(i!==station) label(i);
  model.render(distance);
}
function pause(){walking=false;cancelAnimationFrame(frame);play.textContent= model && distance>=model.stops[2]-.05?'Walk again':'Walk';}
function advance(now) {
  if(!walking) return;
  const dt=Math.min(.15,(now-prior)/1000);prior=now;
  update(Math.min(goal,distance+dt*(distance<model.stops[1]-8?4.2:1.1)));
  if(distance>=goal) pause();else frame=requestAnimationFrame(advance);
}
play.onclick=()=>{
  if(walking){pause();return;}
  if(distance>=model.stops[2]-.05) update(0);
  goal=model.stops.find(d=>d>distance+.01)??model.stops[2];walking=true;play.textContent='Pause';
  prior=performance.now();frame=requestAnimationFrame(advance);
};
slider.oninput=()=>{update(Number(slider.value));pause();};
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
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
label(0);
try {
  model=await buildScene(q('canvas'));
  slider.max=model.stops[2];slider.disabled=false;play.disabled=false;
  q('#status').textContent='';update(0);new ResizeObserver(()=>model.render(distance)).observe(q('canvas'));
} catch(error) {
  console.error(error);q('#status').textContent='3D unavailable. Explore the field photographs.';
}
