import { chooseNotebookPhoto, listNotebookPages, listPhotos, saveNotebookNote } from './photo-storage.js';
import { species, groups, groupNames, category, fieldClue, nextFind, progress } from './nature-guide.js';
import { SPECIES } from './birds.js';
import { birdStops, nextLocalFind, photoNote } from './illincocha/site.js';
import { nextValleyFind, valleyNote, valleyStop } from './llaviucu/records.js';
import { localHint, visitLink } from './llaviucu/site.js';
import { birdGuide, birdById, habitats } from './avifauna/guide.js';
import { entryLabel, rangeHint, matchingEntries, notebookPoint, directionTo, drawNotebookMap } from './avifauna/index-entries.js';
import { drawBirdPortrait } from './avifauna/portrait.js';
import { focusPanelControl } from './panel-navigation.js';
import { fillPadHints } from './pad-labels.js';
import { STAR_GOAL, pageStars, rankFor, starLabel, starText } from './photo-score.js';
import { loadHearings, rememberHearing, discovery, isMystery, indexName,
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

export function makeWildlifeNotebook({recordings,volume,watchBird,canWatch,visit,canVisit,follow,canFollow,mammals=true,world,locate,currentPoint,mapView,markMap,cue,rumble,pad=()=>null}={}) {
  const dialog=$('wildlife-notebook'),picker=$('notebook-species'),choices=$('notebook-choices');
  const note=$('notebook-note'),status=$('notebook-status'),keep=$('notebook-keep');
  const grid=$('notebook-grid'),search=$('notebook-search'),zone=$('notebook-habitat'),missing=$('notebook-missing');
  const portrait=$('notebook-portrait'),compare=$('notebook-compare'),wings=$('notebook-wings'),plumage=$('notebook-plumage');
  const hear=$('notebook-hear'),credit=$('notebook-credit'),watch=$('notebook-watch');
  const sounds=$('notebook-audio'),clipPicker=$('notebook-clip'),wave=$('notebook-wave');
  const atlasPicker=$('notebook-atlas-choose'),locator=$('notebook-locator');
  const pin=$('notebook-map-pin');
  let marker;
  const tabs={home:$('notebook-home-tab'),collection:$('notebook-reference'),atlas:$('notebook-atlas-tab')};
  const groupButtons=dialog.querySelectorAll('[data-collection]');
  const plates=new WeakMap(),tiles=new WeakMap();
  const pages=new Map(),urls=[],hearings=loadHearings();
  let photos=[],page,preview,version=0,noteWrites=Promise.resolve(),bird,printUrl;
  let heardOnly=false,scroll=0,storageError='',angle=0,variant=0,flying=false,drag,paintFrame,player;
  let tab='home',collection='birds',latest,fromHome=false,atlasTarget,artEpoch=0;
  let nearby=[],counts,entry;
  const entryFor=id=>species.get(id)??pages.get(id);
  // Finds since the journal was last closed carry a ribbon until then. A
  // journal from before ribbons only marks the last day's work.
  const visitKey='cajas.journal-visit.1', stamped=new Set();
  let since=0,improve=false,trail=[];
  function readVisit() {
    let stored=NaN;
    try {stored=Number(localStorage.getItem(visitKey)??NaN);} catch { /* Session only. */ }
    since=Number.isFinite(stored)?stored:Date.now()-86400000;
  }
  const isNew=item=>(pages.get(item.id)?.first.takenAt??0)>since;

  function heard({id,file,x,y,z}) {
    if (!birdById.has(id) || hearings.has(id) || ![x,y,z].every(Number.isFinite)) return;
    return rememberHearing(hearings,{id,file,at:Date.now(),place:locate({x,z}),
      gamePoint:{x:Math.round(x),z:Math.round(z),elevation:Math.round(y+world.baseElevation)}});
  }
  const stateFor=item=>discovery(item,pages,hearings);
  const maskName=item=>indexName(item,stateFor(item));
  const callFor=entry=>entry && hearings.get(entry.id);
  const observer=new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting || !dialog.contains(target)) continue;
      observer.unobserve(target);
      void paintPlate(target,plates.get(target),target.dataset.ink,drawBirdPortrait);
    }
  },{root:dialog,rootMargin:'120px 0px'});
  function plate(entry,state,full=false) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=full?(entry.number===63?1010:600):306;
    canvas.className='journal-specimen';
    plates.set(canvas,entry); canvas.dataset.ink=state;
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
    const image=$('notebook-image');
    image.removeAttribute('src');image.alt='';
    $('notebook-entry').classList.remove('portrait');
    note.value='';
    $('notebook-companions').replaceChildren();
    $('notebook-latest').replaceChildren();
    for (const id of ['notebook-lead','notebook-suggestion','notebook-birds','notebook-animals','notebook-plants']) $(id).replaceChildren();
    clipPicker.replaceChildren(); credit.replaceChildren();
    choices.replaceChildren();grid.replaceChildren();$('notebook-local-birds').replaceChildren();
    $('notebook-study').replaceChildren();
    player?.pause();player=null;sounds.hidden=true;
    hear.onclick=clipPicker.onchange=null;
  }
  function activate(name,screen) {
    if (trail.length && trail.at(-1)!==screen) cue?.('page');
    // Back retraces the pages opened from here, then puts the journal away.
    const visited=trail.indexOf(screen);
    if (visited>=0) trail.length=visited+1; else trail.push(screen);
    tab=name;
    for (const [key,button] of Object.entries(tabs)) button.setAttribute('aria-pressed',String(key===name));
    for (const part of ['home','atlas','collection','entry']) $('notebook-'+part).hidden=screen!==part;
    $('notebook-index').hidden=screen!=='entry';
    dialog.dataset.section=screen;
    if (screen!=='collection' || !grid.contains(document.activeElement)) dialog.scrollTop=0;
    status.textContent=storageError;
    syncPad();
  }
  function tile(item,local=false) {
    const record=pages.get(item.id),state=stateFor(item);
    const button=document.createElement('button'),name=document.createElement('strong');
    button.type='button';button.dataset.state=state;
    tiles.set(button,item.id);
    if (isMystery(state)) {
      if (item.number) button.dataset.number=item.number;
    } else button.dataset.entry=item.id;
    if (collection==='mine' && !local) {
      const image=document.createElement('img');
      image.alt='';image.loading='lazy';image.src=urlFor(record.featured.thumbnail);
      button.append(image);
    } else button.append(plate(item,state));
    name.textContent=(state==='heard'?'Heard · ':'')+maskName(item);
    button.append(name);
    if (record && isNew(item)) {
      const ribbon=document.createElement('em');
      ribbon.className='journal-new';ribbon.textContent='New';
      button.append(ribbon);
    }
    if (!local) {
      if (record && species.has(item.id)) {
        const stars=document.createElement('span'),n=pageStars(record);
        stars.className='journal-stars';stars.dataset.stars=n;stars.textContent=starText(n);
        stars.setAttribute('role','img');stars.setAttribute('aria-label',starLabel(n));
        button.append(stars);
      }
      const hint=document.createElement('small');
      hint.textContent=collection==='mine'?location(record.first):[entryLabel(item.number&&item),item.habitat].filter(Boolean).join(' · ');
      button.append(hint);
    }
    button.onclick=()=>{scroll=dialog.scrollTop;fromHome=local;showPage(item.id,true);};
    return button;
  }
  function fillLead(button,after) {
    const local=(world.illincocha && nextLocalFind(currentPoint(),pages,hearings,after)) ??
      (world.valleyForest && nextValleyFind(currentPoint(),pages,hearings,after));
    const item=species.get(local)??nextFind(pages,hearings,nearby,after,{mammals});
    const label=document.createElement('strong'),hint=document.createElement('span');
    button.hidden=false;
    if (!item) {
      const complete=counts.total===species.size;
      label.textContent=complete?'Your life list is complete':'Only mammals left';
      hint.textContent=complete?'Revisit all '+species.size+' entries in My records.':
        'The remaining animals appear in the full WebGL landscape. Open Animals to see their clues.';
      button.replaceChildren(label,hint);
      button.onclick=()=>chooseIndex(complete?'mine':'animals',true);
      return null;
    }
    const clue=fieldClue(item);
    label.textContent=(hearings.has(item.id)?'From a call':counts.total?'Next find':'First find')+' · '+clue.title;
    hint.textContent=clue.hint;
    button.replaceChildren(label,hint);
    button.onclick=()=>{
      if (tab==='home') fromHome=true;
      if (!fromHome && collection!==category(item.id)) resetFilters(category(item.id));
      showPage(item.id,true);
    };
    return item.id;
  }
  // Two more invitations from the other collections, so a page of birds
  // doesn't hide the rabbit in the grass or the flower beside the trail.
  function fillShots(leadId) {
    const host=$('notebook-shots'),shots=[];
    for (const key of ['animals','plants','birds']) {
      if (shots.length===2 || category(leadId)===key) continue;
      const item=groups[key].find(e=>!pages.has(e.id) && (mammals || !e.mammal) && e.id!==leadId);
      if (item) shots.push({item,label:groupNames[key],title:fieldClue(item).title});
    }
    const weak=[...pages.values()].filter(p=>species.has(p.id) && pageStars(p)<STAR_GOAL)
      .sort((a,b)=>pageStars(b)-pageStars(a)||(b.last??b.first).takenAt-(a.last??a.first).takenAt)[0];
    if (weak) shots.splice(1,1,{item:species.get(weak.id),label:starText(pageStars(weak)),title:species.get(weak.id).name,retake:true});
    host.hidden=!shots.length;
    host.replaceChildren(...shots.slice(0,2).map(({item,label,title,retake})=>{
      const button=document.createElement('button'),copy=document.createElement('span'),kind=document.createElement('small'),name=document.createElement('strong');
      button.type='button';
      kind.textContent=retake?'Better photo · '+label:label;name.textContent=title;
      copy.append(kind,name);
      button.append(plate(item,stateFor(item)),copy);
      button.onclick=()=>{fromHome=true;showPage(item.id,true);};
      return button;
    }));
  }
  function showRank() {
    const rank=rankFor(counts.total,species.size);
    const stars=[...pages.values()].reduce((sum,p)=>sum+(species.has(p.id)?pageStars(p):0),0);
    put('notebook-rank-name',rank.name);
    put('notebook-rank-next',rank.next?rank.next.left+(rank.next.left===1?' find to ':' finds to ')+rank.next.name:'Every page is yours');
    put('notebook-star-total','★ '+stars+' / '+species.size*STAR_GOAL);
    $('notebook-star-total').setAttribute('aria-label',stars+' of '+species.size*STAR_GOAL+' photo stars');
    $('notebook-rank').style.setProperty('--rank',rank.next?(counts.total-rank.from)/(rank.next.at-rank.from):1);
  }
  function resetFilters(group) {
    collection=group;heardOnly=improve=false;missing.checked=false;
    search.value='';scroll=0;
    const areas=group==='birds'?Object.entries(habitats):
      [...new Set(groups[group]?.map(e=>e.habitat))].map(area=>[area,area]);
    zone.replaceChildren(new Option('All habitats',''),...areas.map(([value,name])=>new Option(name,value)));
  }
  function home(focus=false) {
    clearImages();resetFilters('birds');entry=page=bird=preview=null;
    activate('home','home');
    const point=currentPoint(),context=valleyAt(point,world,locate(point));
    $('notebook-home').dataset.valley=context.region==='Illincocha'?'illincocha':context.forest?'forest':'grass';
    put('notebook-valley',context.title);
    $('notebook-return').querySelector('span').textContent=$('photo-gallery').open?'Back to gallery':
      $('fishing').open?'Back to fishing':$('close-up').open?'Back to encounter':!$('field-camera').hidden?'Back to camera':
      $('journey-book').open?'Back to menu':point.mode==='flight'?'Resume flight':
        point.mode==='walk'?'Resume walk':'Keep exploring';
    put('notebook-conditions',context.habitat+'  ·  '+context.elevation.toLocaleString('en-US')+' m');
    put('notebook-local-title',context.region || context.valley==='Ruta 7'?'Birds of '+context.valley:'Birds of Cajas');
    $('notebook-local-birds').replaceChildren(...nearby.map(item=>tile(item,true)));
    const awaitingPhoto=[...hearings.keys()].filter(id=>!pages.has(id)).length;
    put('notebook-tip',counts.total===species.size?'All three collections complete.':
      awaitingPhoto?awaitingPhoto+(awaitingPhoto===1?' bird heard':' birds heard')+' and still to photograph.':
      context.region==='Illincocha' && point.z<-2256?'Izhincocha is another name for this lake. It recalls the fine drizzle and mist.':
      context.region==='Illincocha'?'Watch the undersides of leaves. Two birds share the same feeding spot.':
      (world.valleyForest && localHint(point)) || 'Photograph a subject to reveal its name and field marks.');
    put('notebook-total',counts.total+' / '+species.size+' found');
    for (const [key,list] of Object.entries(groups)) {
      const row=$('notebook-'+key);
      const representative=list.find(item=>pages.has(item.id))??list[key==='birds'?62:0];
      const label=document.createElement('strong'),tally=document.createElement('span'),line=document.createElement('progress');
      label.textContent=groupNames[key];
      tally.textContent=counts[key]+' / '+list.length;
      line.setAttribute('aria-label',groupNames[key]+' photographed');
      line.max=list.length;line.value=counts[key];
      row.replaceChildren(plate(representative,stateFor(representative)),label,tally,line);
      row.onclick=()=>chooseIndex(key,true);
    }
    fillShots(fillLead($('notebook-lead')));
    showRank();
    const recent=$('notebook-latest');
    recent.hidden=!latest;
    if (latest) {
      const img=document.createElement('img');
      img.alt='';img.src=urlFor(pages.get(latest).featured.thumbnail);
      recent.replaceChildren(img,'Last record · '+entryFor(latest).name);
      recent.onclick=()=>{fromHome=true;showPage(latest,true);};
    }
    if (focus) tabs.home.focus({preventScroll:true});
  }
  $('notebook-return').onclick=()=>dialog.close();
  tabs.home.onclick=()=>home();
  function showGrid(restoreId) {
    clearImages();entry=page=bird=preview=null;fromHome=false;
    activate('collection','collection');
    const mine=collection==='mine',birds=collection==='birds';
    put('notebook-grid-title',mine?'My records':groupNames[collection]);
    for (const button of groupButtons) button.setAttribute('aria-pressed',String(button.dataset.collection===collection));
    $('notebook-only-heard').hidden=!birds;
    $('notebook-only-heard').setAttribute('aria-pressed',String(heardOnly));
    zone.hidden=mine;$('notebook-unseen').hidden=mine||heardOnly;
    search.placeholder=mine?'Search records or notes':birds?'Clue, place, number or known bird':'Clue, habitat or known name';
    search.setAttribute('aria-label',search.placeholder);
    const found=matchingEntries({pages,mine,zone:zone.value,query:search.value,
      missing:missing.checked,personal:true,hearings,heardOnly,group:groups[collection]});
    const below=e=>species.has(e.id) && pages.has(e.id) && pageStars(pages.get(e.id))<STAR_GOAL;
    const entries=mine && improve ? found.filter(below) : found;
    const retake=$('notebook-only-improve');
    retake.hidden=!mine || !improve && !found.some(below);
    retake.setAttribute('aria-pressed',String(improve));
    const n=entries.length;
    put('notebook-summary',n ? (mine?(improve?n+' to photograph again · Fill the frame and fit it all in':n+' recorded · Most recent first'):
      counts[collection]+' / '+groups[collection].length+' found · '+(heardOnly?n+' heard only':
        missing.checked?n+' still to find':search.value||zone.value?n+(n===1?' match':' matches'):'Choose a silhouette for a clue')) :
      mine && improve ? 'Every record here has three stars.' :
      mine && !pages.size ? 'Photograph wildlife or a plant to start your collection.' :
      heardOnly && !search.value && !zone.value?'Calls heard on your walk appear here until you photograph the bird.':
      missing.checked && counts[collection]===groups[collection].length?'Every entry in this collection is yours.':
      'No matches. Try a clue or a place. Names appear after your first photo.');
    grid.replaceChildren(...entries.map(item=>tile(entryFor(item.id))));
    if (restoreId) {
      dialog.scrollTop=scroll;
      const back=[...grid.children].find(el=>tiles.get(el)===restoreId);
      if (back) {back.focus({preventScroll:true});back.scrollIntoView({block:'nearest'});}
      else search.focus();
    }
  }
  function chooseIndex(which,focus=false) {
    resetFilters(which);showGrid();
    if (focus) dialog.querySelector('[data-collection][aria-pressed="true"]').focus({preventScroll:true});
  }
  tabs.collection.onclick=()=>chooseIndex(collection);
  for (const button of groupButtons) button.onclick=()=>chooseIndex(button.dataset.collection);
  $('notebook-only-heard').onclick=()=>{heardOnly=!heardOnly;missing.checked=false;showGrid();};
  $('notebook-only-improve').onclick=()=>{improve=!improve;showGrid();};
  $('notebook-back').onclick=()=>fromHome?home(true):showGrid(picker.value);
  search.oninput=zone.onchange=missing.onchange=()=>showGrid();

  function writePicker(select,entries) {
    const options=document.createDocumentFragment();
    let parent=options,lastGroup;
    for (const e of entries) {
      // Keep the atlas in order of evidence. The book follows its three sections.
      const group=category(e.id)??'mine';
      if (select===picker && group!==lastGroup) {
        parent=document.createElement('optgroup');
        parent.label=groupNames[group]??'Other records';
        options.append(parent);
        lastGroup=group;
      }
      parent.append(new Option([entryLabel(e.number && e),maskName(e)].filter(Boolean).join('  '),e.id));
    }
    select.replaceChildren(options);
  }
  const allEntries=()=>[...species.values(),...[...pages.values()].filter(e=>!species.has(e.id)).sort((a,b)=>a.name.localeCompare(b.name))];
  function plotFor(entry,shot) {
    return notebookPoint(world,entry.number||entry.illincocha||valleyStop(entry.id)?entry:null,shot??pages.get(entry.id)?.featured??callFor(entry));
  }
  function showAtlasItem() {
    const id=atlasPicker.value,entry=entryFor(id);
    if (!entry) return;
    const shot=atlasTarget?.id===id?atlasTarget.shot:null;
    const point=plotFor(entry,shot),view=mapView();
    if (!point || !view.base) return;
    const label=point.photographed?'Photo location':point.heard?'Call location':'Suggested habitat';
    const name=maskName(entry);
    put('notebook-map-title',label+' · Simulation');
    put('notebook-map-key',label);
    put('notebook-atlas-title',name);
    const place=(point.photographed && (shot??pages.get(id)?.featured)?.place) ||
      (point.heard && callFor(entry)?.place) || locate(point);
    const direction=directionTo(point,view.observer);
    put('notebook-bearing',place+' · '+direction);
    const timing=entry.number && (entry.months?.length || entry.nocturnal) ? ' '+rangeHint(entry) : '';
    put('notebook-map-hint',entry.number || !point.photographed?fieldClue(entry).hint+timing:'This is where the subject appeared in your photograph.');
    const selected=marker?.id===id && marker.x===point.x && marker.z===point.z;
    pin.hidden=!markMap;
    pin.textContent=selected?'Remove pin':marker?'Replace map pin':'Pin on map';
    status.textContent=selected?'Open the map (M) while exploring. Select the amber ring to move nearby.':storageError;
    pin.onclick=()=>{
      // Carry a single location onto the ordinary map for this session.
      // Keep the label focused on the location, without revealing identities.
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
    const featured=entry;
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
  $('notebook-map-open').onclick=()=>{
    fromHome=false;resetFilters(category(atlasPicker.value)??'mine');
    showPage(atlasPicker.value,true,atlasPicker.value===atlasTarget?.id?atlasTarget.shot?.id:undefined);
  };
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
    plumage.textContent='Plumage '+(variant+1)+' / '+count;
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
  async function attachRecording(subject,call) {
    const epoch=artEpoch;
    let clips;
    try {clips=await recordings?.(subject.id);} catch {return;}
    if (!clips?.length || !dialog.open || entry!==subject || epoch!==artEpoch) return;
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
    syncPad();
    let audio,clip;
    function playbackLabel(active) {
      hear.textContent=active?'Stop':call?'Replay':'Play call';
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
    if(!(bird || entry?.shrubWatch) || !canWatch?.()) return;
    const subject=entry;
    watch.disabled=true;status.textContent='Looking for suitable habitat…';
    try {
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if (!dialog.open || subject!==entry) return;
      const result=watchBird(subject);
      if (typeof result==='function') {dialog.close();result();}
      else status.textContent=result || 'No suitable habitat nearby. Try another valley.';
    } finally {watch.disabled=false;}
  };
  $('notebook-image').onload=({target})=>{
    // Photos in old saves have no stored dimensions. Use the actual print.
    $('notebook-entry').classList.toggle('portrait',target.naturalWidth<target.naturalHeight && !!category(page?.id));
  };
  function showPrint(shot) {
    preview=shot;
    const valley=valleyNote(page.id,shot.gamePoint);
    const detail=valley??photoNote(page.id,shot.gamePoint);
    const aside=$('notebook-place-note');
    aside.hidden=!detail;
    aside.replaceChildren();
    if(detail){
      const [text,source,href]=detail;
      const label=document.createElement('strong');
      label.textContent=valley?'Llaviucu · ':'Illincocha · ';
      aside.append(label,text+' ',link(source,href));
      if(valley?.[3])aside.append(' · ',link(...valley[3]));
    }
    if (printUrl) URL.revokeObjectURL(printUrl);
    printUrl=URL.createObjectURL(shot.blob);
    const image=$('notebook-image');
    image.src=printUrl;image.alt=page.name+' · '+location(shot);
    put('notebook-caption',[location(shot),shot.activity,shot.habitat,date.format(shot.takenAt)].filter(Boolean).join(' · '));
    keep.hidden=shot.id===page.featured.id;
    put('notebook-choice-state',keep.hidden?'':'Preview');
    for (const button of choices.children) button.setAttribute('aria-pressed',String(Number(button.dataset.photo)===shot.id));
    const first=page.first.photoId!=null?page.first.photoId===shot.id:page.first.takenAt===shot.takenAt;
    $('notebook-print').querySelector('.first-find').classList.toggle('visible',first && species.has(page.id));
    const others=photos.find(photo=>photo.id===shot.id)?.subjects??[];
    const companions=$('notebook-companions');
    companions.replaceChildren();
    for (const id of new Set(others.map(s=>s.speciesId))) {
      if (id===page.id || !pages.has(id)) continue;
      const button=document.createElement('button');
      button.type='button';button.textContent=entryFor(id).name;
      button.onclick=()=>showPage(id,true,shot.id);
      companions.append(button);
    }
    companions.hidden=!companions.childElementCount;
    if (!companions.hidden) companions.prepend('Also in this photo ');
    locator.hidden=!plotFor(entry,shot);
  }
  function showRecord(photoId) {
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
    observed.hidden=!(bird || entry.behaviors);
    if (!observed.hidden) {
      const heading=document.createElement('h3');heading.textContent='Observed';
      observed.replaceChildren(heading);
      for(const action of behaviorList(entry,page.observed??page.featured.behaviors)) {
        const mark=document.createElement('span');
        mark.dataset.done=String(action.observed);mark.textContent=action.label;
        mark.setAttribute('aria-label',action.label+(action.observed?', observed':', not yet recorded'));
        mark.setAttribute('role','img');
        observed.append(mark);
      }
    }
    showPrint(shots.find(shot=>shot.id===photoId)??page.featured);
  }
  function showPage(id,focus=false,photoId) {
    clearImages();preview=null;
    entry=entryFor(id);bird=birdById.get(id);page=pages.get(id);
    if (!entry) {home();return;}
    const group=category(id);
    if (collection!=='mine' && collection!==(group??'mine')) resetFilters(group??'mine');
    picker.value=id;angle=variant=0;flying=id==='condor';
    put('notebook-page-count',group?counts[group]+' / '+groups[group].length+' found':'Other records');
    activate('collection','entry');
    const state=stateFor(entry),mystery=isMystery(state);
    const call=state==='heard'?callFor(bird):null;
    const article=$('notebook-entry');
    article.dataset.state=state;
    article.classList.toggle('recorded',!!page);
    $('notebook-back').querySelector('span').textContent=fromHome?'Outing':collection==='mine'?'My records':groupNames[collection];
    const n=page?.observations??1;
    const stage=page?(n===1?'First field record':n+' observations'):
      call?'Heard only':'Still to find';
    put('notebook-name',maskName(entry));
    put('notebook-local',call?call.place:mystery?'':entry.local);
    put('notebook-latin',call?date.format(call.at):mystery?'':entry.latin??page?.latin);
    put('notebook-number',[stage,bird?entryLabel(bird):groupNames[group],
      !mystery&&bird&&'About '+(Math.round(bird.length*1000)/10)+' cm'].filter(Boolean).join('  ·  '));
    const stars=$('notebook-stars');
    stars.hidden=!page || !species.has(id);
    if (!stars.hidden) {
      const best=pageStars(page),row=document.createElement('span');
      row.className='journal-stars';row.dataset.stars=best;row.textContent=starText(best);
      row.setAttribute('role','img');row.setAttribute('aria-label','Best photo, '+starLabel(best));
      stars.replaceChildren(row,best===STAR_GOAL?'Best photo':'Fill the frame and fit it all in for three stars');
      if (isNew(entry) && !stamped.has(id)) {
        // The first look at a new page gets the sound of its stamp.
        stamped.add(id);
        cue?.('stamp');rumble?.('mark');
      }
    }
    const mark=entry.notes??page?.featured.notes;
    $('notebook-field-mark').hidden=mystery||!mark;
    $('notebook-place-note').hidden=true;
    put('notebook-mark',mystery?'':mark);
    $('notebook-hints').hidden=!mystery&&!bird;
    $('notebook-hints').querySelector('h3').textContent=mystery?'Where to look':'Habitat';
    $('notebook-clue').hidden=!mystery;
    $('notebook-record').hidden=$('notebook-print').hidden=!page;
    $('notebook-alternatives').hidden=true;
    $('notebook-model').hidden=true;
    $('notebook-study').hidden=!group;
    $('notebook-actions').hidden=compare.hidden=!bird||mystery;
    $('notebook-plate-caption').hidden=!mystery;
    put('notebook-first','');
    (mystery?$('notebook-mystery-slot'):$('notebook-audio-slot')).append(sounds);
    const browsingGallery=$('photo-gallery').open;
    watch.hidden=browsingGallery || !(bird || entry.shrubWatch) || !canWatch?.();
    watch.textContent=entry.shrubWatch?'Watch this shrub':bird?.nocturnal?'Watch at dusk':bird?.months?'Seasonal watch':'Watch in habitat';
    watch.title='Open a simulated encounter without moving the hiker';
    locator.hidden=!plotFor(entry);
    const stop=$('notebook-visit');
    const site=birdStops[id]??entry.illincocha;
    const valley=world?.valleyForest && valleyStop(id);
    const destination=site && world?.illincocha?['Visit Illincocha','?watch=illincocha&site='+site]:
      valley && !entry.stop && !entry.shrubWatch && entry.habitat!=='Catch and release'?['Visit Llaviucu',visitLink(valley,id)]:
      entry.stop?['Visit this stop','botanical/index.html?plant='+encodeURIComponent(entry.stop)]:
      id==='red-dragonfly'?['Try Reed patrol','?watch=dragonfly']:
      id==='prenadilla'?['Try Five casts','?watch=five-casts']:
      entry.habitat==='Catch and release'?['Try fishing','?watch=fishing']:
      entry.habitat==='High wetland'?['Visit the wetland','?watch=cushions']:
      entry.group==='plants' && entry.habitat==='Montane forest'?['Visit the forest',id==='plant:barnadesia'?'?watch=montane-edge':'?watch=montane']:null;
    stop.hidden=browsingGallery || (destination?!canVisit?.():!entry.mammal||!canFollow?.());
    if (!stop.hidden) {
      stop.textContent=destination?.[0]??(id==='deer'||id==='rabbit'?'Watch the meadow':'Find in Wildlife');
      stop.onclick=()=>{dialog.close();if (destination) visit(destination[1]);else follow(id);};
    }
    if (group) {
      $('notebook-study').replaceChildren(plate(entry,state,true));
      $('notebook-hints').dataset.zone=site?'illincocha':bird?.zone??(group==='plants'?'flowers':
        id==='red-dragonfly'?'shore':entry.habitat==='Catch and release'?'water':'grass');
      put('notebook-plate-caption',entry.habitat);
      put('notebook-clue',fieldClue(entry).hint);
      put('notebook-range',bird?rangeHint(bird):'');
      put('notebook-sites',bird?.sites.length?'Guide sites · '+bird.sites.join(' / '):
        id==='yellow-billed-pintail' || id==='lapwing'?'Field recording · Illincocha':'');
      put('notebook-source',mystery && entry.mammal && !mammals?'This animal can only be photographed in the full WebGL landscape.':
        mystery?'Take a clear photo to reveal this entry.':
        bird?bird.book+' · p. '+bird.page+' · Simulated habitat'+(bird.adjusted?', adjusted range':''):'');
    }
    if (bird && !mystery) showModel(false);
    if ((bird || id==='culpeo') && (!mystery || call)) void attachRecording(entry,call);
    $('notebook-suggestion').hidden=!page;
    if (page) {
      showRecord(photoId);
      fillLead($('notebook-suggestion'),id);
    }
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
  async function load(preferred,photoId) {
    const request=++version;
    let entries=[],gallery=[];
    try {
      await noteWrites;
      [entries,gallery]=await Promise.all([listNotebookPages(),listPhotos()]);
    } catch {
      storageError='Photo storage is unavailable. You can still browse clues.';
    }
    if (!dialog.open || request!==version) return;
    readVisit();trail=[];
    photos=gallery;fromHome=false;dialog.querySelector('nav').inert=false;
    for(const item of entries)pages.set(item.id,item);
    for(const [id,row] of loadHearings())hearings.set(id,row);
    counts=progress(pages);
    put('notebook-tally',counts.birds+' / '+birdGuide.length+' birds');
    // The journal survives gallery deletion. When a frame has several
    // subjects, prefer a new discovery over a repeat of an older one.
    const lastTime=record=>(record.last??record.first).takenAt;
    const newest=entries.sort((a,b)=>lastTime(b)-lastTime(a)||b.first.takenAt-a.first.takenAt)[0];
    const lastFrame=gallery.find(photo=>photo.subjects?.length);
    const sameFrame=lastFrame?.subjects.find(s=>{
      const record=pages.get(s.speciesId);
      return record && lastTime(record)===lastTime(newest) && record.first.takenAt===newest.first.takenAt;
    });
    latest=sameFrame?.speciesId??newest?.id;
    const point=currentPoint();
    nearby=valleyBirds(valleyAt(point,world,locate(point)),pages,hearings,latest);
    writePicker(picker,allEntries());
    if (Object.hasOwn(groups,preferred)) chooseIndex(preferred);
    else if (preferred==='guide'||preferred==='personal') chooseIndex('birds');
    else if (preferred==='atlas') showAtlas();
    else if (preferred==='journal') home();
    else {
      const id=preferred??latest;
      if (entryFor(id)) showPage(id,false,photoId);
      else home();
    }
    if (pad()) focusPad();
  }
  // Start a controller on the thing worth pressing, never on Close.
  function focusPad() {
    const screen=dialog.dataset.section,seen=el=>el && !el.hidden && el.getClientRects().length>0;
    const view=dialog.getBoundingClientRect();
    const candidates=screen==='home'?[$('notebook-lead')]:screen==='collection'?[grid.firstElementChild,search]:
      screen==='atlas'?[atlasPicker]:[watch,$('notebook-visit'),sounds.hidden?null:hear,$('notebook-suggestion'),$('notebook-next')];
    // Opening an entry should show the top of the page, so skip any button
    // hidden below the fold or behind the controller hints.
    const floor=view.bottom-$('notebook-pad').offsetHeight-8;
    const reachable=screen==='entry'?el=>seen(el) && el.getBoundingClientRect().bottom<=floor:seen;
    focusPanelControl(dialog,candidates.find(reachable)??$('notebook-next'));
  }
  function syncPad() {
    const keys=dialog.open && pad(),screen=dialog.dataset.section;
    if (!keys) {fillPadHints($('notebook-pad'),null);return;}
    const shoulders=[keys.descend,keys.ascend],last=[[keys.back],trail.length>1?'Back':'Close'];
    fillPadHints($('notebook-pad'),screen==='entry'?[[shoulders,'Turn page'],...(sounds.hidden?[]:[[[keys.toggleMode],'Play call']]),[['R stick'],'Scroll'],last]:
      [[shoulders,'Section'],...(screen==='collection'?[[[keys.objective,keys.boost],'Collection'],[['R stick'],'Scroll']]:[]),[[keys.flap],'Open'],last]);
  }
  function retreat() {
    const from=entry?.id;
    trail.pop();
    const screen=trail.at(-1);
    if (screen==='home') home();
    else if (screen==='atlas') {tab='';showAtlas();}
    else showGrid(picker.value);
    if (screen==='collection' && dialog.contains(document.activeElement) && tiles.has(document.activeElement))
      focusPanelControl(dialog,document.activeElement);
    else {
      const back=from && [...dialog.querySelectorAll('#notebook-local-birds button')].find(el=>tiles.get(el)===from);
      if (back) focusPanelControl(dialog,back); else focusPad();
    }
  }
  // Returns true when the press was used. Anything else moves the focus.
  function control(pressed,frame,dt) {
    const screen=dialog.dataset.section;
    if (!dialog.open || dialog.querySelector('nav').inert) return !pressed.back && !pressed.journal;
    if (pressed.back && trail.length>1) {retreat();return true;}
    const turned=Number(!!pressed.ascend)-Number(!!pressed.descend);
    if (screen==='entry') {
      if (!$('notebook-model').hidden && frame.look.x) turn(frame.look.x*dt*3.2);
      if (pressed.toggleMode && !sounds.hidden && hear.onclick) {hear.click();return true;}
      if (turned) {cue?.('page');step(turned);focusPad();return true;}
      return false;
    }
    if (turned) {
      const order=['home','collection','atlas'];
      tabs[order[(order.indexOf(screen)+turned+order.length)%order.length]].click();
      focusPad();
      return true;
    }
    const swept=Number(!!pressed.boost)-Number(!!pressed.objective);
    if (swept && screen==='collection') {
      const kinds=[...groupButtons],at=kinds.findIndex(button=>button.dataset.collection===collection);
      cue?.('page');
      kinds[(at+swept+kinds.length)%kinds.length].click();
      focusPad();
      return true;
    }
    if (pressed.up || pressed.down || pressed.left || pressed.right) cue?.('tick');
    return false;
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
    try {if (pages.size) localStorage.setItem(visitKey,String(Date.now()));} catch { /* Ribbons last one session. */ }
    version++; clearImages(); trail=[]; pages.clear(); photos=[]; entry=page=bird=preview=null;
  });
  return {heard,hasHeard:id=>hearings.has(id),control,syncPad,open(preferred,photoId) {
    if(dialog.open)return;
    resetFilters('birds');storageError='';tab='home';atlasTarget=null;
    for (const part of ['home','atlas','collection','entry','index']) $('notebook-'+part).hidden=true;
    dialog.querySelector('nav').inert=true;
    status.textContent='Opening journal…';
    dialog.showModal();
    void load(preferred,photoId);
  }};
}
