import { Vector3 } from '../../vendor/three.module.js';
import { SPECIES } from '../birds.js';
import { species as checklist, fieldClue } from '../nature-guide.js';
import { listNotebookPages } from '../photo-storage.js';
import { FAUNA, MANDATORY, profileFor } from './species.js';
import { bearing, habitatName, placementProfile } from './placement.js';
import { libraryCatalog, speciesInfo } from './visuals.js';

const $ = id => document.getElementById(id);
function text(el,value) {
  if (el.textContent !== value) el.textContent = value;
}
function option(select,value,label) {
  const item = new Option(label,value);
  select.append(item);
  return item;
}
function group(select,label) {
  const g = document.createElement('optgroup');
  g.label = label;
  select.append(g);
  return g;
}
function range(select,min,max,value) {
  select.replaceChildren();
  for (let n=min;n<=max;n++) option(select,n,String(n));
  select.value = value;
}
function message(el,copy,error=false) {
  el.hidden = !copy;
  el.classList.toggle('warning',error);
  text(el,copy);
}

// Live labels change in place. Keep the same buttons, details, selects and
// focus while the simulation runs, even when another group loads nearby.
export function createWildlifeLab({guide,fauna,observer,follow,current,stop,toast,unavailable,enable,study}) {
  const panel = $('lab-panel'), content = $('guide-content'), tabs = $('guide-tabs');
  const species = $('place-species'), count = $('place-count'), distance = $('place-distance');
  const model = $('place-model'), variant = $('place-variant'), cap = $('lab-cap');
  const status = $('guide-status'), individual = $('watch-individual');
  const say = (copy,error=false)=>message(status,copy,error);
  let page = 'nearby', selected = null, visit = 0, nextUpdate = 0, loading = false;
  const records = new Map();
  const inspector = modelInspector(fauna,()=>selected);
  // A kept photograph belongs to the species. Reuse its small local thumbnail,
  // including when the original has been removed from the gallery.
  const photos = new Map();
  let photoVersion = 0;
  const clue=id=>!photos.has(id) && checklist.has(id) ? fieldClue(checklist.get(id)) : null;
  const title=t=>clue(guide.kind(t))?.title??guide.title(t);
  function showRecord() {
    const url = selected && photos.get(guide.kind(selected));
    const b = $('watch-record');
    if (!selected) {b.hidden=true;return;}
    const id=guide.kind(selected),lead=clue(id);
    const sp=guide.card(id);
    text($('watch-name'),title(selected));
    text($('watch-local'),lead?'': [sp.local,sp.latin].filter(Boolean).join(' · '));
    text($('watch-notes'),lead?'Photograph this animal to unlock its field marks.':sp.notes??'');
    b.hidden = !url && !lead;
    b.firstElementChild.hidden=!url;
    if (url) b.firstElementChild.src=url;
    else b.firstElementChild.removeAttribute('src');
    text(b.querySelector('span'),url?'Open field journal':'View field clue');
  }
  async function refreshPhotos() {
    if (panel.hidden && !selected) { photoVersion=0; return; }
    const request = ++photoVersion;
    try {
      const pages = await listNotebookPages();
      if (request!==photoVersion) return;
      for (const url of photos.values()) URL.revokeObjectURL(url);
      photos.clear();
      for (const p of pages) if (p.featured?.thumbnail && (guide.roster.includes(p.id) || p.featured.origin==='Library preview'))
        photos.set(p.id,URL.createObjectURL(p.featured.thumbnail));
      $('guide-recorded').hidden = !guide.roster.some(k=>photos.has(k));
      for (const [key,r] of records) if (key.startsWith('species-')) photoLink(r,key.slice(8));
      pickKey=null;
      showRecord();
      render();
    } catch { /* The guide still works with site storage disabled. */ }
  }
  function photoLink(r,k) {
    const url = photos.get(k);
    if (!url) return;
    if (!r.photo) {
      const wrap = document.createElement('div'), b = document.createElement('button');
      wrap.className = 'guide-entry';
      r.button.before(wrap);
      b.type = 'button';
      b.setAttribute('aria-label','Open '+guide.card(k).name+' in field journal');
      b.setAttribute('aria-haspopup','dialog');
      b.dataset.record = k;
      r.photo = document.createElement('img');
      r.photo.alt = '';
      b.append(r.photo);
      wrap.append(b,r.button);
    }
    r.photo.src = url;
  }

  function show(name,focus=false) {
    page = name;
    for (const b of tabs.children) {
      const id = b.getAttribute('aria-controls'), active = id === 'guide-'+name;
      b.setAttribute('aria-pressed',String(active));
      $(id).hidden = !active;
      if (active && focus) b.focus({preventScroll:true});
    }
    content.scrollTop = 0;
    if (!loading) say('');
    if (name!=='place' && !photoVersion) void refreshPhotos();
    render();
  }
  for (const b of tabs.children) b.onclick = ()=>show(b.getAttribute('aria-controls').slice(6));
  $('guide-unavailable').querySelector('button').onclick = ()=>{ enable(); show(page,true); };
  for (const b of panel.querySelectorAll('[data-study]')) b.onclick = ()=>study(b.dataset.study);
  $('guide-calm').onchange = e=>{guide.setCalm(e.target.checked); render();};
  function row(container,key,action) {
    let record = records.get(key);
    if (record) return record;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-animal';
    button.innerHTML = '<span><b></b><small></small></span><span class="guide-range"><svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1 16 18 10 14 4 18Z"/></svg><span></span></span>';
    button.onclick = ()=>action(record);
    container.append(button);
    record = {button,name:button.querySelector('b'),meta:button.querySelector('small'),arrow:button.querySelector('svg'),value:button.querySelector('.guide-range span')};
    records.set(key,record);
    return record;
  }
  function updateRow(item,t,name,meta,from,away=false) {
    const following = !!t && t===current();
    text(item.name,name);
    text(item.meta,following ? 'Following · '+meta : meta);
    const b = t && bearing(from,t);
    item.target = t;
    item.arrow.hidden = !t;
    item.arrow.style.display = t ? '' : 'none';
    if (t) item.arrow.style.transform = 'rotate('+b.angle+'deg)';
    const label = b ? b.label : away ? 'Away' : 'Place';
    text(item.value,label);
    const verb = t ? 'Follow' : 'Place';
    const spoken = (away ? name+', away' : verb+' '+name+(t ? ', '+label : ''))+', '+meta;
    if (item.button.getAttribute('aria-label')!==spoken) item.button.setAttribute('aria-label',spoken);
    item.button.classList.toggle('following',following);
    if (following) item.button.setAttribute('aria-current','true');
    else item.button.removeAttribute('aria-current');
  }
  function choose(k) {
    species.value = k;
    configure();
    show('place');
    species.focus({preventScroll:true});
  }
  // Number lookalikes within their own population in creation order.
  // A nearby bird crossing another's path should never exchange its name.
  function names(animals) {
    const byName = new Map(), result = new Map();
    for (const a of animals) {
      const key = guide.origin(a)+'/'+guide.kind(a);
      if (!byName.has(key)) byName.set(key,[]);
      byName.get(key).push(a);
    }
    for (const list of byName.values()) {
      list.sort((a,b)=>guide.id(a)-guide.id(b));
      list.forEach((a,i)=>result.set(a,title(a)+(list.length>1 ? ' '+(i+1) : '')));
    }
    return result;
  }
  function renderList() {
    const from = observer(), animals = guide.list(), watching = current();
    // Keep a selected individual as the representative of its species,
    // even when a flock mate overtakes it. Other rows use the nearest.
    const index = watching ? animals.indexOf(watching) : -1;
    if (index>0) animals.unshift(...animals.splice(index,1));
    const local = animals.filter(t=>t.source!=='lab' && Math.hypot(t.x-from.x,t.z-from.z)<=500);
    const active = new Set();
    if (page==='nearby') {
      const placed = animals.filter(t=>t.source==='lab');
      const labels = names(placed);
      $('guide-placed').hidden = !placed.length;
      $('guide-empty').hidden = !!local.length;
      text($('guide-count'),local.length + (local.length===1?' animal':' animals'));
      for (const t of placed.concat(local)) {
        const staged = t.source==='lab', k = guide.kind(t);
        const key = staged ? 'placed-'+guide.id(t) : 'near-'+k;
        if (active.has(key)) continue;
        active.add(key);
        const r = row($(staged ? 'placed-list':'nearby-list'),key,item=>follow(item.target));
        const total = staged ? 1 : local.filter(a=>guide.kind(a)===k).length;
        const {activity} = guide.source(t).describe(t);
        const label = staged ? labels.get(t) : clue(k)?.title??guide.card(k).name;
        updateRow(r,t,label,[total>1 ? total+' nearby' : staged ? guide.origin(t) : t.member?.role,activity].filter(Boolean).join(' · '),from);
      }
      for (const [key,r] of records) if (!key.startsWith('species-') && !active.has(key)) {
        if (r.button === document.activeElement) tabs.firstElementChild.focus({preventScroll:true});
        r.button.remove();
        records.delete(key);
      }
    } else {
      for (const k of guide.roster) {
        const t = animals.find(a=>guide.kind(a)===k);
        const r = row($(FAUNA[k]?'guide-land':'guide-birds'),'species-'+k,item=>item.target ? follow(item.target) : choose(k));
        if (!r.photo) photoLink(r,k);
        const card = guide.card(k), habitat = k==='condor' ? 'Ridges' : habitatName[placementProfile(k).habitat];
        r.button.disabled = k==='condor' && !t;
        const lead=clue(k);
        updateRow(r,t,lead?.title??card.name,lead?habitat:card.local+' · '+habitat,from,r.button.disabled);
      }
    }
  }

  const mammals = group(species,'Cajas animals'), birds = group(species,'Cajas birds');
  for (const k of guide.roster) if (k!=='condor') option(FAUNA[k]?mammals:birds,k,guide.card(k).name);
  let revision = 0, loadedCatalog = false, siteKey = '';
  async function loadCatalog() {
    if (loadedCatalog) return;
    loadedCatalog = true;
    try {
      const ids = await libraryCatalog();
      const previews = group(species,'Library previews · outside Cajas');
      for (const id of ids) if (!MANDATORY.includes(id) && id!=='spectacled-bear') option(previews,id,profileFor(id).name);
    } catch { loadedCatalog = false; say('Model previews could not load. Try opening Place again.',true); }
  }
  async function variants() {
    const request = ++revision;
    variant.replaceChildren();
    option(variant,'','Default coat');
    variant.disabled = true;
    const cfg = fauna.providersFor(species.value)[model.value];
    if (cfg?.type!=='procedural' || cfg.baked) return;
    try {
      const info = await speciesInfo(cfg.species);
      if (request!==revision) return;
      for (const v of info.variants) option(variant,v.id,v.name);
      variant.disabled = !info.variants.length;
    } catch { /* The default coat is still available. */ }
  }
  function configure() {
    const k = species.value, spec = placementProfile(k);
    range(count,1,spec.max,spec.count);
    count.disabled = spec.max===1;
    const isBird = !!SPECIES[k];
    $('place-appearance').hidden = isBird;
    model.replaceChildren();
    if (!isBird) {
      for (const [id,cfg] of Object.entries(fauna.providersFor(k))) option(model,id,cfg.label ?? id);
      model.value = fauna.defaultProvider(k);
    }
    void variants();
    preview();
  }
  function preview() {
    const k = species.value;
    const result = guide.plan(k,Number(count.value),Number(distance.value));
    const note = !SPECIES[k] && !FAUNA[k] ? 'Library preview outside Cajas. ' : '';
    message($('place-site'),note+(result.error ?? result.habitat+' · '+result.location.label+' from you'),!!result.error);
    $('place-start').disabled = !!result.error || loading;
  }
  species.onchange = configure;
  model.onchange = variants;
  count.onchange = distance.onchange = preview;
  range(cap,1,16,fauna.cap);
  cap.onchange = ()=>{
    fauna.cap = Math.max(guide.placed().length,Number(cap.value));
    cap.value = fauna.cap;
    render();
  };
  $('lab-quality').value = fauna.quality;
  $('lab-quality').onchange = e=>fauna.setQuality(e.target.value);
  const debugNames = {labels:'State labels', targets:'Targets', contacts:'Mouth, paw, feet', bounds:'Body bounds', reservations:'Food reservations'};
  for (const [key,label] of Object.entries(debugNames)) {
    const input = document.createElement('input'), wrap = document.createElement('label');
    input.type='checkbox';
    input.onchange = ()=>fauna.debug[key]=input.checked;
    wrap.append(input,label);
    $('lab-checks').append(wrap);
  }
  fauna.ready.then(configure).catch(()=>say('Animal models failed to load. Reload the game to try again.',true));

  async function run(task, direct=false, reset=false) {
    if (loading) return;
    const session = visit;
    loading = true;
    say(reset ? 'Resetting placed animals…' : 'Preparing the encounter…');
    content.scrollTop = 0;
    render();
    let result;
    try { result = await task(); }
    finally { loading = false; siteKey = ''; render(); }
    if (session!==visit || (!direct && panel.hidden)) {
      // Finishing a load after the guide was closed must never steal the camera.
      say('');
      return;
    }
    if (result.error) {
      say(result.error,true);
      if (direct) toast(result.error);
      return;
    }
    if (reset) { say('Placed animals returned to their starting positions.'); return; }
    const t = result.animals[0];
    if (guide.alive(t)) { say(''); follow(t); }
    else say('That animal is no longer available. Try again.',true);
  }
  for (const b of panel.querySelectorAll('[data-visit]')) b.onclick = ()=>run(()=>guide.encounter(b.dataset.visit));
  $('place-start').onclick = ()=>{
    const k = species.value, provider = model.value || undefined;
    const config = fauna.providersFor(k)[provider];
    const providerConfig = variant.value && config?.type==='procedural' ? {...config,variant:variant.value} : null;
    return run(()=>guide.place(k,Number(count.value),Number(distance.value),{provider,providerConfig}));
  };
  $('place-reset').onclick = ()=>{
    if (current()?.source==='lab') stop();
    return run(()=>guide.reset(),false,true);
  };
  $('place-clear').onclick = ()=>{
    if (current()?.source==='lab') stop();
    guide.clear();
    say('Cleared the animals and puyas you placed.');
    render();
    $('place-species').focus({preventScroll:true});
    content.scrollTop = 0;
  };
  function render() {
    if (panel.hidden) return;
    const problem = unavailable();
    $('guide-unavailable').hidden = !problem;
    tabs.hidden = content.hidden = !!problem;
    if (problem) {
      text($('guide-unavailable').querySelector('p'),problem.message);
      text($('guide-unavailable').querySelector('button'),problem.label);
      return;
    }
    $('guide-calm').checked = guide.calm;
    for (const b of panel.querySelectorAll('[data-visit],#place-reset,#place-clear')) b.disabled = loading;
    if (page!=='place') { renderList(); return; }
    void loadCatalog();
    const n = guide.placed().length;
    cap.disabled = loading;
    text($('guide-capacity'),n+' / '+fauna.cap+' placed');
    $('placed-management').hidden = !n;
    for (const opt of cap.options) opt.disabled = Number(opt.value)<n;
    const key = [n,fauna.cap,loading,visit,observer().x,observer().z,observer().heading].join();
    if (key!==siteKey) { siteKey=key; preview(); }
    if ($('lab-settings').open) {
      const d = fauna.diagnostics();
      text($('lab-perf'),d.animals.length+' models · '+Math.round(d.triangles/1000)+'k triangles · '+d.updateMs+' ms per update');
    }
  }

  // The watch controls operate directly on the selected rig. A bird taking
  // off can change its actions, but never resets the model picker or speed.
  let actionKey, pickKey, queue = [];
  function request(action) {
    const error = guide.command(selected,action);
    message($('watch-feedback'),error,!!error);
    if (error) {
      if ($('watch-extra').hidden) toast(error);
      else $('watch-feedback').scrollIntoView({block:'nearest'});
    }
    refreshWatch();
  }
  function refreshWatch() {
    if (!guide.alive(selected)) return;
    const t = selected, open = !$('watch-extra').hidden;
    const info = guide.source(t).describe(t);
    const loc = bearing(observer(),t);
    const activity = info.activity[0].toUpperCase()+info.activity.slice(1);
    text($('watch-activity'),[guide.speed===0 ? 'Paused' : guide.speed!==1 ? guide.speed+'×' : '',activity,loc.label,guide.origin(t)].filter(Boolean).join(' · '));
    const live = guide.cycle(t,queue);
    queue = live;
    $('watch-cycle').disabled = live.length<2;
    if (!open) return;
    const actions = guide.source(t).behaviours(t);
    const key = actions.map(a=>a.id+':'+a.label).join() || t.pendingAction || '';
    if (key!==actionKey) {
      actionKey = key;
      const lostFocus = $('watch-actions').contains(document.activeElement);
      $('watch-actions').replaceChildren(...actions.map((a,i)=>{
        const b = document.createElement('button');
        b.type='button'; b.textContent=a.label; b.dataset.action=a.id;
        if (i<9) {
          const k = document.createElement('kbd');
          k.textContent=String(i+1); k.setAttribute('aria-hidden','true');
          b.append(k); b.setAttribute('aria-keyshortcuts',String(i+1));
        }
        b.onclick = ()=>request(a.id);
        return b;
      }));
      if (!actions.length) text($('watch-actions'),t.pendingAction || 'Actions return after landing.');
      if (lostFocus) $('watch-more').focus({preventScroll:true});
    }
    const active = info.action ?? (t.state==='manual' ? t.manual?.action : t.act);
    for (const b of $('watch-actions').children) b.classList.toggle('active',b.dataset.action===active);
    for (const b of document.querySelectorAll('#watch-extra [data-speed]')) b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===guide.speed));
    text(document.querySelector('#watch-extra [data-speed="0"]'),guide.speed===0 ? 'Play' : 'Pause');
    $('watch-calm').setAttribute('aria-pressed',String(guide.calm));
    const all = guide.list();
    if (!all.includes(t)) all.unshift(t);
    const ids = all.map(guide.id).sort((a,b)=>a-b).join();
    if ((pickKey===null || document.activeElement!==individual) && ids!==pickKey) {
      pickKey = ids;
      individual.replaceChildren();
      const groups = new Map(), labels = names(all);
      for (const a of all) {
        const label = guide.origin(a);
        if (!groups.has(label)) groups.set(label,group(individual,label));
        option(groups.get(label),guide.id(a),labels.get(a));
      }
      individual.value = guide.id(t);
    }
    inspector.refresh();
  }
  function select(t,cycling=false) {
    if (!cycling) queue=[];
    selected = t;
    showRecord();
    if (!photoVersion) void refreshPhotos();
    actionKey = null;
    // Arrow and D-pad changes should keep the current order until focus
    // leaves the picker, even as its subjects pass one another.
    if (document.activeElement!==individual) pickKey=null;
    else individual.value=guide.id(t);
    $('watch-remove').hidden = t.source!=='lab';
    message($('watch-feedback'),'');
    inspector.select(t);
    refreshWatch();
  }
  function next() {
    const list = guide.cycle(selected,queue);
    if (list.length>1) follow(list[(list.indexOf(selected)+1)%list.length],true);
  }
  individual.onchange = ()=>{
    const t = guide.list().find(a=>guide.id(a)===Number(individual.value));
    if (t) follow(t);
    else { individual.value=guide.id(selected); message($('watch-feedback'),'That animal moved away. Choose another.',true); }
  };
  $('watch-remove').onclick = ()=>{
    if (selected.source!=='lab' || guide.busy) return;
    const other = queue.find(a=>a!==selected && a.batch===selected.batch && guide.alive(a));
    guide.remove(selected);
    if (other) follow(other);
    else {stop(); toast('Placed animal removed.');}
  };
  const projected = new Vector3();
  function frame(camera) {
    const now=performance.now();
    if (now>=nextUpdate) {
      nextUpdate=now+350;
      if (!panel.hidden) render();
      else if (current()) refreshWatch();
    }
    const labels = $('lab-labels');
    const hidden = !fauna.debug.labels || !fauna.enabled;
    if (labels.hidden!==hidden) labels.hidden=hidden;
    if (labels.hidden) return;
    let i=0;
    for (const a of fauna.animals) {
      if (!a.visual.object.visible) continue;
      const p = projected.set(a.x,a.y+a.profile.body*1.15,a.z).project(camera);
      if (Math.abs(p.z)>1 || Math.abs(p.x)>1.1 || Math.abs(p.y)>1.1) continue;
      const node = labels.children[i++] ?? labels.appendChild(document.createElement('span'));
      node.style.transform = 'translate('+Math.round((p.x+1)*innerWidth/2)+'px,'+Math.round((1-p.y)*innerHeight/2)+'px) translate(-50%,-100%)';
      text(node,[a.profile.name,a.state,a.plant?.id].filter(Boolean).join(' · '));
    }
    while (labels.children.length>i) labels.lastChild.remove();
  }
  return {frame,select,next,request,refreshWatch,refreshPhotos,choose,
    open(name='nearby') {visit++; show(name);},
    close() {
      visit++;
      for (const [key,r] of records) {
        if (key.startsWith('species-')) r.target=null;
        else {r.button.remove(); records.delete(key);}
      }
    },
    deselect() {selected = null; queue = []; inspector.select(null);},
    get page(){return page;},
    watchMeadow:id=>run(()=>guide.encounter('meadow',id)),
    watchBear:()=>run(()=>guide.encounter('bear'),true),
  };
}

// Provider-only tools stay out of the main observation flow.
function modelInspector(fauna,current) {
  const section=$('watch-model'), picker=$('watch-provider'), status=$('model-status');
  let shown = null;
  function refresh() {
    const t = current();
    if (!section.open || !t?.profile) return;
    const cfg = t.providerConfig;
    if (shown!==cfg) {
      shown = cfg;
      picker.replaceChildren();
      for (const [id,c] of Object.entries(fauna.providersFor(t.speciesId))) option(picker,id,c.label ?? id);
      if (t.providerId==='local') option(picker,'local',cfg.label);
      picker.value=t.providerId;
      text($('model-credits'),[cfg.label,cfg.temporary?'Temporary model':'',cfg.note,cfg.credit].filter(Boolean).join(' · '));
      const missing=Object.entries(t.visual.capabilities).filter(([,v])=>v==='missing').map(([k])=>k);
      text($('model-actions'),[missing.length ? 'Unavailable actions include '+missing.join(', ')+'.' : '',
        ...Object.values(t.visual.notes ?? {})].filter(Boolean).join(' '));
    }
    const food = t.plant && t.plant.id+' · '+Math.round(t.plant.food*100)+'% left';
    const reach = Number.isFinite(t.contactDistance) && t.contactDistance.toFixed(2)+' m from plant';
    text($('model-stats'),[t.id,t.speed.toFixed(1)+' m/s',food,reach,...(t.feedLog?.slice(-3) ?? [])].filter(Boolean).join(' · '));
  }
  section.ontoggle=refresh;
  async function swap(provider,config=null) {
    const t = current();
    if (!t?.profile || t.removed || t.pending || (!config && provider===t.providerId)) return;
    message(status,'Loading the new model…');
    const ok = await fauna.setProvider(t,provider,config);
    if (!ok && config) URL.revokeObjectURL(config.url);
    if (current()!==t) return;
    message(status,ok ? 'Model changed.' : t.loadError || 'The animal kept its current model.',!ok);
    refresh();
  }
  $('watch-swap').onclick=()=>swap(picker.value);
  $('model-apply').onclick=async()=>{
    const t=current(), file=$('model-file').files[0], scale=$('model-scale').valueAsNumber;
    if (!file || !(scale>0)) {message(status,'Choose a model and enter a positive scale.',true);return;}
    if (!t?.profile || t.removed || t.pending) return;
    const url=URL.createObjectURL(file);
    await swap('local',{type:'gltf',label:file.name,url,scale,forward:$('model-axis').value,temporary:true,inferClips:true});
  };
  function select(t) {
    shown=null;
    section.hidden=!t?.profile;
    section.open=false;
    $('model-file').value='';
    message(status,'');
  }
  return {select,refresh};
}
