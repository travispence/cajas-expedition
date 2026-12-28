import { chooseNotebookPhoto, listNotebookPages, listPhotos, saveNotebookNote } from './photo-storage.js';
import { notebookPlant } from '../botanical/plants.js';
import { FAUNA } from './fauna/species.js';
import { SPECIES } from './birds.js';
import { birdGuide, birdById, habitats } from './avifauna/guide.js';
import { entryLabel, rangeHint, matchingEntries, notebookPoint, directionTo, drawNotebookMap } from './avifauna/index-entries.js';
import { drawBirdPortrait } from './avifauna/portrait.js';
import { loadHearings, rememberHearing, discovery, clueFor, indexName, isMystery,
  valleyAt, valleyBirds, behaviorList, paintPlate } from './avifauna/journal.js';

const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const $=id=>document.getElementById(id);
const put=(id,value)=>{$(id).textContent=value??'';};
function location(shot) {
  const source=shot.origin==='Wildlife Lab'?'Placed':shot.origin;
  const height=shot.gamePoint?.elevation;
  return [source!=='Field'&&source,shot.place,
    Number.isFinite(height)&&height.toLocaleString('en-US')+' m'].filter(Boolean).join(' · ');
}
function link(textContent,href) {
  return href ? Object.assign(document.createElement('a'),{textContent,href,target:'_blank',rel:'noopener'}) : textContent;
}

export function makeWildlifeNotebook({recordings,volume,watchBird,canWatch,world,locate,currentPoint,mapView,markMap}={}) {
  const dialog=$('wildlife-notebook'),picker=$('notebook-species'),choices=$('notebook-choices');
  const note=$('notebook-note'),status=$('notebook-status'),keep=$('notebook-keep');
  const grid=$('notebook-grid'),search=$('notebook-search'),zone=$('notebook-habitat'),missing=$('notebook-missing');
  const portrait=$('notebook-portrait'),compare=$('notebook-compare'),wings=$('notebook-wings'),plumage=$('notebook-plumage');
  const hear=$('notebook-hear'),credit=$('notebook-credit'),watch=$('notebook-watch');
  const sounds=$('notebook-audio'),clipPicker=$('notebook-clip'),wave=$('notebook-wave');
  const atlasPicker=$('notebook-atlas-choose'),locator=$('notebook-locator');
  const pin=$('notebook-map-pin');
  let marker;
  const tabs={home:$('notebook-home-tab'),personal:$('notebook-birds'),atlas:$('notebook-atlas-tab'),guide:$('notebook-reference')};
  const pages=new Map(),urls=[],hearings=loadHearings();
  let photos=[],page,preview,version=0,noteWrites=Promise.resolve(),bird,printUrl;
  let mine=false,heardOnly=false,scroll=0,storageError='',angle=0,variant=0,flying=false,drag,paintFrame,player;
  let tab='home',collection='personal',latest,fromHome=false,atlasTarget,artEpoch=0;
  for (const [value,name] of Object.entries(habitats)) zone.add(new Option(name,value));

  function heard({id,file,x,y,z}) {
    if (!birdById.has(id) || hearings.has(id) || ![x,y,z].every(Number.isFinite)) return;
    return rememberHearing(hearings,{id,file,at:Date.now(),place:locate({x,z}),
      gamePoint:{x:Math.round(x),z:Math.round(z),elevation:Math.round(y+world.baseElevation)}});
  }
  const stateFor=entry=>discovery(entry,pages,hearings,collection==='guide');
  const maskName=entry=>entry.number?indexName(entry,stateFor(entry)):entry.name;
  const callFor=entry=>entry && hearings.get(entry.id);
  const observer=new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting || !dialog.contains(target)) continue;
      observer.unobserve(target);
      void paintPlate(target,birdGuide[Number(target.dataset.number)-1],target.dataset.ink,drawBirdPortrait);
    }
  },{root:dialog,rootMargin:'120px 0px'});
  function plate(entry,state,full=false) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=full?(entry.number===63?1010:600):306;
    canvas.className='journal-specimen';
    canvas.dataset.number=entry.number; canvas.dataset.ink=state;
    canvas.setAttribute('aria-hidden','true');
    observer.observe(canvas);
    return canvas;
  }
  function urlFor(blob) {
    const url=URL.createObjectURL(blob);urls.push(url);return url;
  }
  function clearImages() {
    observer.disconnect();cancelAnimationFrame(paintFrame);paintFrame=0;drag=null;artEpoch++;
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
    if (printUrl) URL.revokeObjectURL(printUrl);
    printUrl=null;
    $('notebook-image').removeAttribute('src');
    choices.replaceChildren();grid.replaceChildren();$('notebook-local-birds').replaceChildren();
    $('notebook-study').replaceChildren();
    player?.pause();player=null;sounds.hidden=true;
    hear.onclick=clipPicker.onchange=null;
  }
  function activate(name,screen) {
    tab=name;
    for (const [key,button] of Object.entries(tabs)) button.setAttribute('aria-pressed',String(key===name));
    for (const part of ['home','atlas','collection','entry']) $('notebook-'+part).hidden=screen!==part;
    $('notebook-index').hidden=screen!=='entry';
    dialog.dataset.section=screen;dialog.scrollTop=0;
    status.textContent=storageError;
  }
  function tile(entry,local=false) {
    const record=pages.get(entry.id),state=stateFor(entry);
    const button=document.createElement('button'),name=document.createElement('strong');
    button.type='button';button.dataset.state=state;
    if (isMystery(state)) button.dataset.number=entry.number;
    else button.dataset.entry=entry.id;
    if (mine && !local) {
      const image=document.createElement('img');
      image.alt='';image.loading='lazy';image.src=urlFor(record.featured.thumbnail);
      button.append(image);
    } else button.append(plate(entry,state));
    if (state==='heard') {
      const voice=document.createElement('span');
      voice.className='journal-voice'; voice.setAttribute('aria-hidden','true');
      button.append(voice);
    }
    name.textContent=state==='heard'?'Heard · '+clueFor(entry).title:maskName(entry);
    if (state==='recorded') name.append(' ✓');
    button.append(name);
    if (!local) {
      const hint=document.createElement('small');
      hint.textContent=mine?location(record.first):entryLabel(entry)+' · '+entry.habitat;
      button.append(hint);
    }
    button.onclick=()=>{scroll=dialog.scrollTop;fromHome=local;showPage(entry.id,true);};
    return button;
  }

  function resetFilters() {
    mine=false;heardOnly=false;missing.checked=false;
    zone.value=search.value='';scroll=0;
  }
  function home(focus=false) {
    clearImages();resetFilters();collection='personal';page=bird=preview=null;
    activate('home','home');
    const point=currentPoint(),context=valleyAt(point,world,locate(point));
    const local=valleyBirds(context,pages,hearings,latest);
    $('notebook-home').dataset.valley=context.forest?'forest':'grass';
    put('notebook-valley',context.title);
    $('notebook-return').querySelector('span').textContent=!$('field-camera').hidden?'Back to camera':
      $('journey-book').open?'Back to menu':point.mode==='flight'?'Resume flight':
        point.mode==='walk'?'Resume walk':'Keep exploring';
    put('notebook-conditions',context.habitat+'  ·  '+context.elevation.toLocaleString('en-US')+' m');
    put('notebook-local-title',context.region || context.valley==='Ruta 7'?'Birds of '+context.valley:'Birds of Cajas');
    $('notebook-local-birds').replaceChildren(...local.map(entry=>tile(entry,true)));
    const awaitingPhoto=[...hearings.keys()].filter(id=>!pages.has(id)).length;
    put('notebook-tip',awaitingPhoto?(awaitingPhoto===1?'One bird still needs a photo. Find its sketch':awaitingPhoto+' birds still need photos. Find their sketches')+' under Birds → Heard only.':
      'A call adds a pencil study. A photograph brings it into color. Explore the full collection in Field guide.');
    if (focus) tabs.home.focus({preventScroll:true});
  }
  $('notebook-return').onclick=()=>dialog.close();
  $('notebook-progress-link').onclick=()=>chooseIndex('personal');
  tabs.home.onclick=()=>home();
  function showGrid(restoreId) {
    clearImages();page=bird=preview=null;fromHome=false;
    activate(collection,'collection');
    const personal=collection==='personal';
    put('notebook-grid-title',mine?'My records':personal?'My birds':'Field guide');
    $('notebook-mine').setAttribute('aria-pressed',String(mine));
    $('notebook-only-heard').hidden=!personal || mine;
    $('notebook-only-heard').setAttribute('aria-pressed',String(heardOnly));
    zone.hidden=mine;$('notebook-unseen').hidden=mine||heardOnly;
    search.placeholder=mine?'Search records or notes':personal?'Search a place, clue or known bird':'Search by name, number or place';
    search.setAttribute('aria-label',search.placeholder);
    const entries=matchingEntries({pages,mine,zone:zone.value,query:search.value,
      missing:missing.checked,personal,hearings,heardOnly});
    const n=entries.length;
    put('notebook-summary',n ? (mine ? n+' recorded · Most recent first' :
      n+' '+(n===1?'bird':'birds')+' · '+(personal?'Photograph a bird to reveal its name':'ETAPA 2012 checklist order · All names and recordings')) :
      mine && !pages.size ? 'Photograph wildlife or a plant to start your collection.' :
      heardOnly && !search.value && !zone.value?'Calls heard on your walk appear here until you photograph the bird.':
      'No matches. Clear the filters or try the Field guide.');
    grid.replaceChildren(...entries.map(entry=>tile(entry)));
    if (restoreId) {
      dialog.scrollTop=scroll;
      const back=[...grid.children].find(el=>el.dataset.entry===restoreId || Number(el.dataset.number)===birdById.get(restoreId)?.number);
      if (back) {back.focus({preventScroll:true});back.scrollIntoView({block:'nearest'});}
      else search.focus();
    }
  }
  function chooseIndex(which) {resetFilters();collection=which;showGrid();}
  tabs.personal.onclick=()=>chooseIndex('personal');
  tabs.guide.onclick=()=>chooseIndex('guide');
  $('notebook-mine').onclick=()=>{const show=!mine;resetFilters();mine=show;showGrid();};
  $('notebook-only-heard').onclick=()=>{const show=!heardOnly;resetFilters();heardOnly=show;showGrid();};
  $('notebook-back').onclick=()=>fromHome?home(true):showGrid(picker.value);
  search.oninput=zone.onchange=missing.onchange=()=>showGrid();

  function writePicker(select,entries) {
    const group=document.createDocumentFragment();
    for (const e of entries) group.append(new Option([entryLabel(e.number && e),maskName(e)].filter(Boolean).join('  '),e.id));
    select.replaceChildren(group);
  }
  const allEntries=()=>[...birdGuide,...[...pages.values()].filter(e=>!birdById.has(e.id)).sort((a,b)=>a.name.localeCompare(b.name))];
  function plotFor(entry,shot) {
    return notebookPoint(world,entry.number?entry:null,shot??pages.get(entry.id)?.featured??callFor(entry));
  }
  function showAtlasItem() {
    const id=atlasPicker.value,entry=birdById.get(id)??pages.get(id);
    if (!entry) return;
    const shot=atlasTarget?.id===id?atlasTarget.shot:null;
    const point=plotFor(entry,shot),view=mapView();
    if (!point || !view.base) return;
    const label=point.photographed?'Photo location':point.heard?'Call location':'Suggested habitat';
    const name=stateFor(entry)==='unknown'?clueFor(entry).title:maskName(entry);
    put('notebook-map-title',label+' · Simulation');
    put('notebook-map-key','◎ '+label);
    put('notebook-atlas-title',name);
    const place=(point.photographed && (shot??pages.get(id)?.featured)?.place) ||
      (point.heard && callFor(entry)?.place) || locate(point);
    const direction=directionTo(point,view.observer);
    put('notebook-bearing',place+' · '+direction);
    const timing=entry.number && (entry.months?.length || entry.nocturnal) ? ' '+rangeHint(entry) : '';
    put('notebook-map-hint',entry.number?clueFor(entry).hint+timing:'This is where the subject appeared in your photograph.');
    const selected=marker?.id===id && marker.x===point.x && marker.z===point.z;
    pin.hidden=!markMap;
    pin.textContent=selected?'Remove pin':marker?'Replace map pin':'Pin on map';
    status.textContent=selected?'Open the map (M) while exploring. Select the amber ring to move nearby.':storageError;
    pin.onclick=()=>{
      // Carry a single location onto the ordinary map for this session.
      // Its public label omits names, even if pinned in the reference guide.
      marker=selected?null:{id,x:point.x,z:point.z,label:[entryLabel(entry.number && entry),label,place].filter(Boolean).join(' · ')};
      markMap(marker);
      showAtlasItem();
      if (!marker) status.textContent='Map pin removed.';
    };
    const canvas=$('notebook-map');
    canvas.setAttribute('aria-label',label+' for '+name+'. North is up. The white dot marks your position.');
    drawNotebookMap(canvas,view,point);
  }
  function showAtlas() {
    const featured=bird??page;
    if (tab==='atlas') return;
    atlasTarget=featured?{id:featured.id,shot:preview}:null;
    clearImages();activate('atlas','atlas');
    const choices=allEntries().filter(e=>plotFor(e,atlasTarget?.id===e.id?atlasTarget.shot:null));
    choices.sort((a,b)=>Number(pages.has(b.id))-Number(pages.has(a.id)) ||
      Number(hearings.has(b.id))-Number(hearings.has(a.id)));
    writePicker(atlasPicker,choices);
    const focus=featured?.id??marker?.id??latest;
    if(choices.some(e=>e.id===focus)) atlasPicker.value=focus;
    showAtlasItem();
  }
  tabs.atlas.onclick=locator.onclick=showAtlas;
  atlasPicker.onchange=showAtlasItem;
  $('notebook-map-open').onclick=()=>showPage(atlasPicker.value,true);
  function renderPortrait() {
    paintFrame=0;
    if (!bird || $('notebook-model').hidden || !dialog.open) return;
    drawBirdPortrait(portrait,bird.id,{angle,variant,flying});
  }
  function turn(radians) {
    angle+=radians;
    if (!paintFrame) paintFrame=requestAnimationFrame(renderPortrait);
  }
  portrait.onpointerdown=e=>{
    if (e.button!==0 || !e.isPrimary) return;
    portrait.setPointerCapture(e.pointerId); drag={id:e.pointerId,x:e.clientX};
  };
  portrait.onpointermove=e=>{
    if (drag?.id!==e.pointerId) return;
    turn((e.clientX-drag.x)*Math.PI*2/portrait.clientWidth);drag.x=e.clientX;
  };
  portrait.onlostpointercapture=()=>{drag=null;};
  portrait.onkeydown=e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();turn(e.key==='ArrowLeft'?-.35:.35);
  };
  function showModel(show) {
    $('notebook-study').hidden=show;
    $('notebook-model').hidden=!show;
    compare.textContent=show?'Illustration':'Turn model';
    const count=SPECIES[bird.id]?.variants?.length??1;
    wings.setAttribute('aria-pressed',String(flying));
    wings.textContent=flying?'Fold wings':'Spread wings';
    plumage.hidden=count<2;
    plumage.textContent='Plumage '+(variant+1)+' / '+count+'  ›';
    portrait.setAttribute('aria-label',bird.name+' model, '+(flying?'wings spread':'at rest')+', plumage '+(variant+1));
    if (show) renderPortrait();
  }
  wings.onclick=()=>{flying=!flying;showModel(true);};
  plumage.onclick=()=>{variant=(variant+1)%SPECIES[bird.id].variants.length;showModel(true);};
  compare.onclick=()=>showModel($('notebook-model').hidden);

  // The small trace shows the actual amplitude envelope of the first
  // recording heard, decoded on demand when opening that personal page.
  async function drawWave(clip,epoch) {
    wave.hidden=true;
    if (typeof OfflineAudioContext==='undefined') return;
    try {
      const response=await fetch(clip.url);
      if (!response.ok || epoch!==artEpoch) return;
      const buffer=await response.arrayBuffer();
      const pcm=(await new OfflineAudioContext(1,1,16000).decodeAudioData(buffer)).getChannelData(0);
      if (epoch!==artEpoch) return;
      const ctx=wave.getContext('2d'),w=wave.width,h=wave.height;
      ctx.clearRect(0,0,w,h);ctx.fillStyle='#113927';
      const peaks=[],n=86;
      for(let i=0;i<n;i++){
        let max=0;
        for(let j=Math.floor(i*pcm.length/n);j<(i+1)*pcm.length/n;j++) max=Math.max(max,Math.abs(pcm[j]));
        peaks.push(max);
      }
      const longest=Math.max(.0001,...peaks);
      for(const [i,peak] of peaks.entries()) {
        const length=2+(h-4)*Math.pow(peak/longest,.64);
        ctx.fillRect(i*w/n,(h-length)/2,3.6,length);
      }
      wave.hidden=false;
    } catch { /* The play button and credit still work without the trace. */ }
  }
  async function attachRecording(entry,call) {
    const epoch=artEpoch;
    let clips;
    try {clips=await recordings?.(entry.id);} catch {return;}
    if (!clips?.length || !dialog.open || bird!==entry || epoch!==artEpoch) return;
    if (call) clips=clips.filter(c=>c.file===call.file);
    if (!clips.length) return;
    // Once identified, keep the exact phrase from the outing selected
    // while making the other recordings available for comparison.
    const firstFile=callFor(entry)?.file;
    const heardIndex=clips.findIndex(c=>c.file===firstFile);
    const label=(clip,i)=>!call && i===heardIndex?'Heard · '+clip.title:clip.title;
    clipPicker.replaceChildren(...clips.map((clip,i)=>new Option(label(clip,i),String(i))));
    clipPicker.selectedIndex=Math.max(0,heardIndex);
    clipPicker.hidden=clips.length===1;
    sounds.hidden=false;wave.hidden=true;
    let audio,clip;
    function playbackLabel(active) {
      hear.textContent=call?(active?'■':'▶'):(active?'■  Stop':'▷  Play call');
      hear.setAttribute('aria-label',active?'Stop recording':'Play recording');
    }
    function selectRecording() {
      player?.pause();player=audio=null;
      clip=clips[clipPicker.selectedIndex];
      const c=clip.credit;
      credit.replaceChildren(clipPicker.hidden && !call?label(clip,0)+' · ':'',
        link(c.id,c.page),' · '+c.author+' · ',link(c.license,c.licenseUrl),
        c.where?' · '+c.where:'',
        entry.id==='condor'||entry.id==='turkey-vulture'?' · Reference only.':'');
      playbackLabel(false);
      put('notebook-duration',call?'0:'+String(Math.ceil(clip.duration)).padStart(2,'0'):'');
      if (call) void drawWave(clip,epoch);
    }
    clipPicker.onchange=selectRecording; selectRecording();
    hear.onclick=async()=>{
      if (!audio) {
        const source=audio=player=new Audio(clip.url);
        source.onended=()=>{if(source===player) playbackLabel(false);};
      }
      if (!audio.paused) {audio.pause();audio.currentTime=0;playbackLabel(false);return;}
      audio.volume=volume?.()??.75;
      if (!audio.volume) {status.textContent='Turn up the sound level in Settings to hear this recording.';return;}
      const source=audio;
      try {playbackLabel(true);await source.play();}
      catch {
        if (source===player) {playbackLabel(false);status.textContent='Recording unavailable.';}
      }
    };
  }
  watch.onclick=async()=>{
    if(!bird || !canWatch?.()) return;
    const entry=bird;
    watch.disabled=true;status.textContent='Looking for suitable habitat…';
    try {
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if (!dialog.open || entry!==bird) return;
      const result=watchBird(entry);
      if (typeof result==='function') {dialog.close();result();}
      else status.textContent=result || 'No suitable habitat nearby. Try another valley.';
    } finally {watch.disabled=false;}
  };
  function showPrint(shot) {
    preview=shot;
    if (printUrl) URL.revokeObjectURL(printUrl);
    printUrl=URL.createObjectURL(shot.blob);
    const image=$('notebook-image');
    image.src=printUrl;image.alt=page.name+' · '+location(shot);
    put('notebook-caption',[location(shot),shot.activity,shot.habitat,date.format(shot.takenAt)].filter(Boolean).join(' · '));
    keep.hidden=shot.id===page.featured.id;
    put('notebook-choice-state',keep.hidden?'':'Preview');
    for (const button of choices.children) button.setAttribute('aria-pressed',String(Number(button.dataset.photo)===shot.id));
    locator.hidden=!plotFor(bird??page,shot);
  }
  function showRecord() {
    put('notebook-first','First recorded · '+location(page.first)+' · '+date.format(page.first.takenAt));
    const call=callFor(bird);
    if (call) $('notebook-first').append(document.createElement('br'),'First heard · '+call.place+' · '+date.format(call.at));
    note.value=page.note;
    const shots=[page.featured];
    for(const photo of photos) {
      const subject=photo.subjects?.find(s=>s.speciesId===page.id);
      if(subject && photo.id!==page.featured.id) shots.push({...photo,...subject});
    }
    $('notebook-alternatives').hidden=shots.length<2;
    if(shots.length>1) for (const [index,shot] of shots.entries()) {
      const button=document.createElement('button'),image=document.createElement('img');
      button.type='button';button.dataset.photo=shot.id;
      image.src=urlFor(shot.thumbnail);image.alt='';image.loading='lazy';
      const label=index===0?'Kept photo':'Photo '+(index+1);
      button.setAttribute('aria-label',label+' · '+date.format(shot.takenAt));
      button.append(image,label);button.onclick=()=>{status.textContent='';showPrint(shot);};
      choices.append(button);
    }
    const observed=$('notebook-observed');
    observed.hidden=!bird;
    if (bird) {
      const heading=document.createElement('h3');heading.textContent='Observed';
      observed.replaceChildren(heading);
      for(const action of behaviorList(bird,page.observed??page.featured.behaviors)) {
        const mark=document.createElement('span');
        mark.dataset.done=String(action.observed);mark.textContent=action.label;
        mark.setAttribute('aria-label',action.label+(action.observed?', observed':', not yet recorded'));
        mark.setAttribute('role','img');
        observed.append(mark);
      }
    }
    showPrint(page.featured);
  }
  let pickerCollection;
  function showPage(id,focus=false) {
    clearImages();preview=null;
    bird=birdById.get(id);page=pages.get(id);
    if(!page&&!bird){showGrid();return;}
    if (pickerCollection!==collection) {writePicker(picker,allEntries());pickerCollection=collection;}
    picker.value=id;angle=variant=0;flying=id==='condor';
    activate(collection,'entry');
    const state=bird?stateFor(bird):'other',mystery=isMystery(state);
    const call=state==='heard'?callFor(bird):null;
    const article=$('notebook-entry');
    article.dataset.state=state;
    article.classList.toggle('recorded',!!page);
    $('notebook-back').textContent=fromHome?'‹ Journal':mine?'‹ My records':collection==='guide'?'‹ Field guide':'‹ All birds';
    const plant=notebookPlant(id),card=bird??FAUNA[id]??page.featured,n=page?.observations??1;
    const stage=page?(n===1?'✓ First field record':'✓ '+n+' observations'):
      state==='heard'?'Heard only':state==='unknown'?'Undiscovered':'Field guide';
    put('notebook-number',[stage,entryLabel(bird),!mystery&&bird&&'≈ '+(Math.round(bird.length*1000)/10)+' cm'].filter(Boolean).join('  ·  '));
    put('notebook-name',mystery?clueFor(bird).title:bird?.name??page.name);
    put('notebook-local',call?call.place:mystery?'':card.local);
    put('notebook-latin',call?date.format(call.at):mystery?'':bird?.latin??page.latin);
    const mark=plant?.mark||card.notes;
    $('notebook-field-mark').hidden=mystery||!mark;
    put('notebook-mark',mystery?'':mark);
    $('notebook-hints').hidden=!bird;
    $('notebook-record').hidden=$('notebook-print').hidden=!page;
    $('notebook-alternatives').hidden=true;
    $('notebook-model').hidden=true;
    $('notebook-study').hidden=!bird;
    $('notebook-actions').hidden=compare.hidden=!bird||mystery;
    $('notebook-plate-caption').hidden=!mystery;
    put('notebook-first','');
    (mystery?$('notebook-mystery-slot'):$('notebook-audio-slot')).append(sounds);
    watch.hidden=!bird || !canWatch?.();
    watch.textContent=bird?.nocturnal?'Watch at dusk':bird?.months?'Seasonal watch':'Watch in habitat';
    watch.title='Open a simulated encounter without moving the hiker';
    locator.hidden=!plotFor(bird??page);
    if (bird) {
      $('notebook-study').replaceChildren(plate(bird,state,true));
      $('notebook-hints').dataset.zone=bird.zone;
      put('notebook-plate-caption',call?'Heard · '+bird.habitat:bird.habitat);
      put('notebook-clue',clueFor(bird).hint);
      put('notebook-range',rangeHint(bird));
      put('notebook-sites',bird.sites.length?'Guide sites · '+bird.sites.join(' / '):'');
      put('notebook-source',mystery?'Simulated habitat':bird.book+' · p. '+bird.page+' · Simulated habitat'+(bird.adjusted?', adjusted range':''));
      if (!mystery) showModel(false);
      if (!mystery || call) void attachRecording(bird,call);
    }
    if(page) showRecord();
    dialog.scrollTop=0;
    if(focus) $('notebook-name').focus({preventScroll:true});
  }
  function step(direction) {
    picker.selectedIndex=(picker.selectedIndex+direction+picker.length)%picker.length;
    showPage(picker.value);
  }
  $('notebook-prev').onclick=()=>step(-1);
  $('notebook-next').onclick=()=>step(1);
  picker.onchange=()=>showPage(picker.value);
  async function load(preferred,deepLink) {
    const request=++version;
    let entries=[],gallery=[];
    try {
      await noteWrites;
      [entries,gallery]=await Promise.all([listNotebookPages(),listPhotos()]);
    } catch {
      storageError='Photo storage is unavailable. You can still browse the field guide.';
    }
    if (!dialog.open || request!==version) return;
    photos=gallery;pickerCollection=null;fromHome=false;dialog.querySelector('nav').inert=false;
    for(const entry of entries)pages.set(entry.id,entry);
    for(const [id,row] of loadHearings())hearings.set(id,row);
    const count=birdGuide.filter(b=>pages.has(b.id)).length;
    put('notebook-tally',count+' / '+birdGuide.length+' birds');
    $('notebook-progress').max=birdGuide.length;$('notebook-progress').value=count;
    latest=gallery.find(photo=>photo.subjects?.length)?.subjects[0].speciesId;
    collection=deepLink && birdById.has(preferred)?'guide':'personal';
    if(preferred==='birds'||preferred==='guide') chooseIndex('guide');
    else if(preferred==='personal')chooseIndex('personal');
    else if(preferred==='atlas')showAtlas();
    else if(preferred==='journal')home();
    else {
      const id=preferred??latest;
      if (pages.has(id) || birdById.has(id)) {
        mine=!birdById.has(id); showPage(id);
      } else home();
    }
  }
  note.addEventListener('input', () => {
    const entry = page, value = note.value;
    entry.note = value;
    status.textContent = 'Saving note…';
    // Queue writes so closing the notebook or selecting another page cannot
    // put an older keystroke after a newer one.
    noteWrites = noteWrites.then(() => saveNotebookNote(entry.id, value)).then(() => {
      if (dialog.open && page === entry && note.value === value) status.textContent = 'Note saved.';
    }).catch(() => {
      if (dialog.open && page === entry) status.textContent = 'Could not save this note. Check browser storage and edit to try again.';
    });
  });
  keep.addEventListener('click', async () => {
    const entry = page, shot = preview;
    keep.disabled = true;
    try {
      await chooseNotebookPhoto(entry.id, shot.id);
      entry.featured = shot;
      if (dialog.open && page === entry) {
        showPage(entry.id); status.textContent = 'Notebook photograph updated.';
        $('notebook-choices').querySelector('button')?.focus();
      }
    } catch {
      if (dialog.open && page === entry) status.textContent = 'Could not keep this photo. Reopen the notebook to refresh available photos.';
    } finally { keep.disabled = false; }
  });
  dialog.addEventListener('close', () => {
    version++; clearImages(); pages.clear(); photos=[]; page=bird=preview=null;
  });
  return {heard,open(preferred,{deepLink=false}={}) {
    if(dialog.open)return;
    resetFilters();storageError='';tab='home';atlasTarget=null;
    for (const part of ['home','atlas','collection','entry','index']) $('notebook-'+part).hidden=true;
    dialog.querySelector('nav').inert=true;
    status.textContent='Opening journal…';
    dialog.showModal();
    void load(preferred,deepLink);
  }};
}
