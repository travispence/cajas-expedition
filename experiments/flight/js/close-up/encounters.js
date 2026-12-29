import { navigatePanel } from '../panel-navigation.js';
import { showFindStamp } from '../avifauna/journal.js';
import { photoReward, species } from '../nature-guide.js';
import { encodePhoto, savePhoto } from '../photo-storage.js';

export const closeUpNames = Object.freeze({
  puya: 'Hummingbird watch', dragonfly: 'Reed patrol', frogs: 'Frog chorus',
  shallows: 'Beneath the watermilfoil',
  'below-llaviucu': 'Below Llaviucu', hacienda: 'Antigua Cervecería',
});

const activities = {
  puya: () => import('./puya.js'),
  dragonfly: () => import('./patrol.js'),
  frogs: () => import('./chorus.js'),
  shallows: () => import('../illincocha/underwater.js'),
  'below-llaviucu': () => import('../llaviucu/lake.js'),
  hacienda: () => import('../llaviucu/history.js'),
};

const $ = id => document.getElementById('close-'+id);

function button(label, action, parent, primary=false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (primary) b.className = 'close-primary';
  b.addEventListener('click',action);
  parent.append(b);
  return b;
}

// Only accept bounded numeric controls from a workshop link. The game
// never fetches a model, recording, or code from the other site.
export function workshopSettings(id,params) {
  if(params.get('watch')!==id)return null;
  if(id==='puya'){
    const seed=Number(params.get('seed')), refill=params.get('refill');
    if([2611,7319].includes(seed) && /^(?:[0-9]{1,2}|100)$/.test(refill))return {seed,refill:Number(refill)};
  }
  if(id==='dragonfly'){
    const wind=params.get('wind'), launch=Number(params.get('launch')), course=Number(params.get('course'));
    if(/^-?(?:[0-9]{1,2}|100)$/.test(wind) && [0,1,2].includes(course) &&
        params.has('launch') && Number.isFinite(launch) && launch>=0 && launch<=8.34)
      return {wind:Number(wind),launch,course};
  }
  return null;
}

export function createCloseUps({ gallery, notebook, clearInputs, reduced, challenge }) {
  const dialog = document.getElementById('close-up');
  const areas = ['scene','task','hint','feedback','progress','actions','transport','record','frame'];
  const ui = Object.fromEntries(areas.map(key => [key,$(key)]));
  let activity, name, session, lastEntry;
  function end() {
    session?.abort();
    session = null;
    activity?.dispose?.();
    activity = null;
    name = null;
    clearInputs();
  }
  function leave() {
    if (dialog.open) dialog.close();
    end();
  }
  async function open(id,point) {
    if (!Object.hasOwn(activities,id)) return;
    end();
    session = new AbortController();
    const { signal } = session;
    name = dialog.dataset.kind = id;
    $('title').textContent = closeUpNames[id];
    for (const key of areas) ui[key].replaceChildren();
    ui.task.textContent = 'Preparing the encounter…';
    const local = ['localhost','127.0.0.1'].includes(location.hostname);
    const base = local ? 'http://'+location.hostname+':8788/' : 'https://travispence.github.io/taller-del-paramo/';
    $('study').hidden = id!=='puya' && id!=='dragonfly';
    $('study').href = base+'lab/'+(id==='puya'?'puya-watch':'reed-patrol')+'/';
    $('notebook').hidden = $('gallery').hidden = id==='frogs' || id==='hacienda';
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    $('return').focus({preventScroll:true});
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',closeUpNames[id]);
    ui.frame.append(canvas);
    lastEntry=null;
    $('badge').textContent='';
    $('notebook').textContent='Field journal';
    let awardText='',findText='';
    function showAwards() {
      if (!signal.aborted) $('badge').textContent=[findText,awardText].filter(Boolean).join(' · ');
    }
    function award(event) {
      const earned=challenge.record(event,false);
      if (earned?.length) {awardText='Badge earned · '+earned.join(' & ');showAwards();}
    }
    const record = 'cajas-close-up-v1-'+id;
    function load() {
      try { return JSON.parse(localStorage.getItem(record)) ?? {}; }
      catch { return {}; }
    }
    function save(data) {
      try { localStorage.setItem(record,JSON.stringify(data));return true; }
      catch { return false; }
    }
    async function photograph({place, subjects, zoom=1, source=canvas, gamePoint}) {
      // Freeze before encoding. A second render must never change the evidence.
      const copy = document.createElement('canvas');
      const k = Math.min(1,1600/Math.max(source.width,source.height));
      copy.width = Math.round(source.width*k);
      copy.height = Math.round(source.height*k);
      copy.getContext('2d').drawImage(source,0,0,copy.width,copy.height);
      const takenAt = Date.now();
      const images = await encodePhoto(copy);
      const {added,known,photoId}=await savePhoto({ ...images, takenAt, place, zoom, subjects:subjects.map(({id,name,latin,activity,behaviors}) =>
        ({ speciesId:id, name, latin, stars:3, activity, place, ...(behaviors && {behaviors}), ...(gamePoint && {gamePoint}), origin:'Close encounters' })) });
      if (!signal.aborted) {
        const {finds,message}=photoReward(added,known);
        lastEntry={id:finds[0]??subjects[0].id,photoId};
        showFindStamp(ui.frame,species.get(finds[0]));
        $('notebook').textContent='View entry';
        findText=message;
        showAwards();
      }
      award({kind:'photo',ids:subjects.map(subject=>subject.id)});
      return images;
    }
    try {
      const mod = await activities[id]();
      if (signal.aborted) return;
      const workshop=workshopSettings(id,new URLSearchParams(location.search));
      function study(options) {
        if(signal.aborted)return;
        const url=new URL($('study').href);
        url.search=new URLSearchParams(options);
        $('study').href=url.href;
      }
      const next = await mod.create({ ...ui, button, canvas, signal, reduced, load, save, photograph, award, study, workshop, point });
      if (signal.aborted) { next.dispose?.(); return; }
      activity = next;
      const resize = () => {
        const {clientWidth:w,clientHeight:h} = ui.frame;
        if (signal.aborted || !w || !h) return;
        const k=Math.min(2,devicePixelRatio || 1,1800/w,1500/h);
        next.resize(Math.round(w*k),Math.round(h*k));
      };
      const observer = new ResizeObserver(resize);
      observer.observe(ui.frame);
      signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
      resize();
      if (document.activeElement===$('return')) {
        ui.actions.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
      }
    } catch (error) {
      if (signal.aborted) return;
      console.warn('Encounter unavailable',error);
      ui.task.textContent = 'Could not load this encounter';
      ui.hint.textContent = 'Try loading the local artwork again or return to the game.';
      ui.actions.replaceChildren();
      button('Try again',()=>open(id,point),ui.actions,true);
    }
  }

  for (const b of document.querySelectorAll('[data-encounter]')) {
    b.addEventListener('click',()=>open(b.dataset.encounter));
  }
  $('return').onclick = leave;
  $('gallery').onclick = () => { activity?.pause?.(); gallery.open(); };
  $('notebook').onclick = () => { activity?.pause?.(); notebook.open(lastEntry?.id??activity?.species?.(),lastEntry?.photoId); };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)activity?.pause?.();});
  dialog.addEventListener('close',()=>{if(!dialog.open && session)end();});
  dialog.addEventListener('keydown',event=>{
    if(event.altKey || event.ctrlKey || event.metaKey) return;
    if(event.key==='Escape'){
      event.stopPropagation();
      event.preventDefault();
      if(!event.repeat)leave();
      return;
    }
    if (event.target.type==='range' && event.key.startsWith('Arrow'))return;
    const direction = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[event.key];
    if(direction){
      event.preventDefault();
      navigatePanel(dialog,{[direction]:true});
    } else if(activity?.keys?.[event.code]) {
      event.preventDefault();
      if(!event.repeat)activity.keys[event.code]();
    }
  });
  return {
    get active(){return dialog.open;},
    open,
    control(pressed){
      if(pressed.back || pressed.journal)leave();
      else if(pressed.pause && activity?.keys?.Space)activity.keys.Space();
      else navigatePanel(dialog,pressed);
    },
    frame(dt){activity?.tick?.(dt);},
    diagnostics(){return name ? { name, ...activity?.state?.() } : null;},
  };
}

export function photoFailure(error) {
  return error.name==='GalleryFullError' ? 'Gallery full. Delete a photo in Gallery and try again.' :
    'Could not save a photo. Check browser storage and try again.';
}
