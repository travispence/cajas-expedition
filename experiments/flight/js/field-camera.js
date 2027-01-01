import { inspectFrame, viewfinderCandidates, subjectIdentity as identity, ratingOf } from './photo-wildlife.js';
import { chooseCrop, holdAim, resizeOpening } from './watch-framing.js';
import { createCameraMeter } from './camera-meter.js';
import { portraitPlane, flowerDistance } from './telephoto.js';
import { ratePhoto, photoGains, starText, tips, STAR_GOAL } from './photo-score.js';
import { makePrint } from './photo-print.js';
import { fillPadHints } from './pad-labels.js';
import { birdById, regionAt } from './avifauna/guide.js';
import { areaOf } from './llaviucu/site.js';
import { species, photoReward } from './nature-guide.js';
import { paintPlate } from './avifauna/journal.js';
import { drawBirdPortrait } from './avifauna/portrait.js';
import { PHOTO_LIMIT, notebookIds, notebookStars, photoCount, savePhoto, encodePhoto, lastThumbnail } from './photo-storage.js';
import { Vector3 } from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';
import { clockMinutes, conditions } from './weather-field.js';

const BASE_FOV = 56;
const MAX_ZOOM = 36;
const ZOOM_STEP = 1.12;
const BASE_HALF_TANGENT = Math.tan(BASE_FOV * Math.PI / 360);

export function makeFieldCamera({ camera, renderer, world, pause, resume, hidePlayer, draw, redraw, subjectsInView, identify, captured, sunsetLake, controllerReady, padLabels, mouseLook, habitat, locate, cue, rumble, heard, offscreenPoint }) {
  const $ = (id) => document.getElementById(id);
  const overlay = $('field-camera');
  const frame = $('photo-frame');
  const slider = $('photo-zoom');
  const zoomIn = $('photo-zoom-in');
  const zoomOut = $('photo-zoom-out');
  const presets = [...overlay.querySelectorAll('[data-photo-zoom]')];
  const status = $('photo-status');
  const source = renderer.domElement;
  let view = null,
    busy = false,
    invoker,
    wasCruising;
  const projected = new Vector3();
  let countVersion = 0;
  // Field prompts may appear before the camera is opened. Only fetch keys
  // here and recheck on every open in case of observations in another tab.
  let identified;
  void notebookIds().then(keys=>{identified??=keys;}).catch(()=>{});
  const brackets = $('focus-brackets'), caption = $('focus-caption'), discovery = $('photo-discovery');
  const edge = $('focus-edge');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const print = makePrint({ host:overlay, target:$('camera-gallery'), reduced, cue, rumble });
  let discoveryTimer, thumbnailUrl, reveal=0, flourish;
  // The beep and pulse mean "this frame can be named". Once per subject is
  // enough, however often a leaf or a wingbeat interrupts the brackets.
  let locked=null, lockedAt=-Infinity;
  function updateThumbnail(blob) {
    if (thumbnailUrl) URL.revokeObjectURL(thumbnailUrl);
    thumbnailUrl=null;
    const last=$('camera-last');
    if (blob) {thumbnailUrl=URL.createObjectURL(blob);last.src=thumbnailUrl;}
    else last.removeAttribute('src');
    last.hidden=!blob;
  }
  function titleAt(point,subject,label,studyId,study) {
    const entry=species.get(studyId);
    const region=regionAt(point.x,point.z);
    const place=areaOf(point.x,point.z) || (region?'Laguna '+region:locate?.(point));
    const height=Math.round(world.baseElevation+point.y);
    const subtitle=[entry?.habitat,Number.isFinite(height)&&height.toLocaleString('en-US')+' m',study?.season,entry&&'Guided watch'];
    $('camera-subject').textContent=entry?(place||study?.place||'Cajas'):(label||subject?.name||place||$('location-label')?.textContent||'Field camera');
    $('camera-habitat').textContent=subtitle.filter(Boolean).join(' · ');
  }
  function clearResult() {
    clearTimeout(discoveryTimer);
    clearTimeout(flourish);
    reveal++;
    delete discovery.dataset.painted;
    discovery.hidden=true;
    delete overlay.dataset.shot;
    delete status.dataset.feedback;
  }
  function clearFocus() {
    brackets.hidden=caption.hidden=edge.hidden=true;
    caption.textContent='';
    delete frame.dataset.focus;
    delete frame.dataset.aim;
    if (view) view.examined=null;
  }
  function confirmFocus(subject,time) {
    const target=identity(subject);
    const again=target===locked && time-lockedAt<6000;
    if (again) {lockedAt=time;return;}
    if (time-lockedAt<550) return;
    locked=target;lockedAt=time;
    cue?.('lock');rumble?.('lock');
  }
  function mark(subject) {
    view.plane=null;
    view.marked=subject && identity(subject);
    view.guided=null;
    view.focusPoint=subject?.center;
    frame.toggleAttribute('data-marked',!!view.marked);
    view.recent=null;
    view.skip=0;
    view.missingSince=null;
    if (!subject) view.probeAt=0;
  }
  function toggleMark() {
    if (!view || busy) return;
    if (view.marked) mark(null);
    else if (view.examined) mark(view.examined.subject);
    else return;
    cue?.('focus');rumble?.('mark');
  }
  // Only point back to an individual already verified in this view. Use
  // camera-space direction so going behind us doesn't reverse the arrow.
  function indicateEdge(center) {
    projected.copy(center).applyMatrix4(camera.matrixWorldInverse);
    const w=source.clientWidth*view.frame.width, h=source.clientHeight*view.frame.height;
    const x=projected.x, y=-projected.y;
    const halfHeight=-projected.z*BASE_HALF_TANGENT/view.zoom;
    if (Math.abs(y)<=halfHeight && Math.abs(x)<=halfHeight*w/h) return;
    const angle=Math.atan2(y,x || 1e-8), dx=Math.cos(angle), dy=Math.sin(angle);
    const right=innerWidth<540 ? 69 : 116;
    const radius=Math.min((w/2-(dx>0?right:24))/Math.abs(dx),
      (h/2-(dy>0?Math.min(124,h*.24):Math.min(96,h*.22)))/Math.abs(dy));
    edge.style.transform='translate(-50%,-50%) translate('+dx*radius+'px,'+dy*radius+'px) rotate('+angle+'rad)';
    edge.hidden=false;
  }
  // Keep initial acquisition, guided angles, candidate changes and the
  // actual shutter synchronous. A recurring check on an established
  // subject can finish a few frames later without stopping the observer.
  function beforeDraw(time){
    if(view&&!busy&&!renderer.isSoftwareRenderer)view.plane=portraitPlane(view,camera,time);
    if(!view?.examined||view.openingTarget||view.noMeter||busy||time<view.probeAt||
      time<view.inspectAt||renderer.isSoftwareRenderer||document.querySelector('dialog[open]'))return;
    const previous=view.examined;
    const subjects=[...subjectsInView()];
    const list=view.marked?subjects.filter(s=>identity(s)===view.marked):subjects;
    const [first]=viewfinderCandidates(list,camera,view.frame,view.guided??previous.subject.animal);
    if(!first||identity(first.subject)!==identity(previous.subject)||
       first.subject.species.id!==previous.subject.species.id)return;
    try{
      const meter=view.meter??=createCameraMeter(renderer);
      view.readMeter=meter?.start(first,view.frame,redraw);
    }catch{
      view.noMeter=true;
    }
  }
  function finishMeter(time){
    const active=view,previous=active.examined,marked=active.marked;
    const read=active.readMeter;
    active.readMeter=null;
    active.probeAt=time+280;
    read().then(result=>{
      // A turn, a resize, a fresh exposure or a new selection can have
      // superseded this pair. A late answer cannot reacquire a subject.
      if(view!==active||busy||view.examined!==previous||view.marked!==marked)return;
      if(!result){
        clearFocus();
        view.probeAt=0;
      }else{
        view.examined=result;
        view.skip=0;
      }
    },()=>{
      active.noMeter=true;
      active.probeAt=0;
    });
  }
  function observe(time) {
    if(view?.readMeter)finishMeter(time);
    if (!view || busy || !subjectsInView || document.querySelector('dialog[open]')) return;
    if (time < view.inspectAt) return;
    view.inspectAt=time+30;
    if (view.openingTarget) findOpeningAngle();
    const last=view.examined;
    const subjects=[...subjectsInView()];
    const target=view.marked ?? (time<view.recentUntil ? view.recent : null);
    const live=target && subjects.find(s=>identity(s)===target);
    // Frustum culling can remove a swimming bird's mesh before the
    // animal itself leaves. Its position is for guidance only.
    const point=live?.center ?? (target && offscreenPoint?.(target));
    if (view.marked) {
      if (point) {
        view.focusPoint=point;
        view.missingSince=null;
      } else {
        view.missingSince??=time;
        if (time-view.missingSince>650) mark(null);
      }
    }
    const candidates=viewfinderCandidates(view.marked ? (live?[live]:[]) : subjects,camera,view.frame,
      view.guided ?? last?.subject.animal);
    view.companions=candidates.filter(c=>Math.max(c.area.rx,c.area.ry)>.022).map(c=>c.subject);
    edge.hidden=true;
    if (!candidates.length || (point && !candidates.some(c=>c.subject===live) && time<view.recentUntil)) {
      clearFocus();
      if (point) indicateEdge(point);
      return;
    }
    const match=last && candidates.find(c=>identity(c.subject)===identity(last.subject) &&
      c.subject.species.id===last.subject.species.id);
    // Keep expensive pixel checks independent of input rate. Reproject
    // the confirmed silhouette between probes, including its new scale.
    if (time>=view.probeAt) {
      view.examined=inspectFrame({candidates,camera,frame:view.frame,source,redraw,skip:view.skip??0});
      view.skip=view.examined || (view.skip??0)+2>=candidates.length ? 0 : (view.skip??0)+2;
      view.probeAt=performance.now()+(renderer.isSoftwareRenderer ? 450 : 280);
    } else if (!match) view.examined=null;
    const seen=view.examined;
    if (!seen) {clearFocus(); return;}
    // Keep the tap target current without changing the reference bounds.
    if (seen===last && match) seen.subject=match.subject;
    const {subject,area,bounds,ready}=seen;
    const current=seen===last && match ? match.area : area;
    view.recent=subject.animal;
    view.recentUntil=time+1900;
    if (view.guided && identity(subject)===view.guided) mark(subject);
    const sx=current.rx/area.rx, sy=current.ry/area.ry;
    const width=bounds.width*sx, height=bounds.height*sy;
    const dx=Math.max(.006,.5*(.044-width)), dy=Math.max(.01,.5*(.055-height));
    const left=Math.max(.003,current.x+(bounds.x-area.x)*sx-dx);
    const top=Math.max(.003,current.y+(bounds.y-area.y)*sy-dy);
    Object.assign(brackets.style, {
      left:left*100+'%',top:top*100+'%',
      width:Math.min(.994-left,width+2*dx)*100+'%',
      height:Math.min(.994-top,height+2*dy)*100+'%',
    });
    const known=view.known?.has(subject.species.id);
    const shown={x:left+dx,y:top+dy,width,height};
    frame.dataset.focus=!ready?'far':!view.known?'checking':known?'known':'new';
    // The crosshair closes when the subject is actually under it.
    frame.dataset.aim=Math.abs(shown.x+width/2-.5)<=Math.max(.035,width/2) &&
      Math.abs(shown.y+height/2-.5)<=Math.max(.05,height/2) ? 'on' : 'off';
    if (ready) confirmFocus(subject,time);
    const low=top+height+dy*2;
    const above=low>.76 && top>.26;
    caption.classList.toggle('above',above);
    const pad=innerWidth<660 ? 38 : 23;
    caption.style.left=clamp(100*current.x,pad,100-pad)+'%';
    caption.style.top=(above?Math.max(.16,top-.045):Math.min(.8,low+.024))*100+'%';
    const unknown=birdById.has(subject.species.id)?'Unidentified bird':
      subject.species.id?.startsWith('plant:')?'Unidentified plant':'Unidentified animal';
    const label=!ready?'Zoom closer':!view.known?'Subject in frame':known?'✓  '+subject.species.name:(view.marked?'':'◇  ')+unknown+
      (heard?.(subject.species.id)?' · heard before':'');
    if (caption.textContent!==label) caption.textContent=label;
    // The stars this exact frame would earn, before taking it.
    const plant=!!subject.backgroundPlant || !!subject.species.id?.startsWith('plant:');
    const stars=ready && species.has(subject.species.id) ? ratePhoto(shown,{plant}).stars : 0;
    const rating=stars?starText(stars):'';
    if ((caption.dataset.stars??'')!==rating) {
      if (rating) caption.dataset.stars=rating; else delete caption.dataset.stars;
    }
    caption.toggleAttribute('data-better',!!known && stars>(view.stars?.get(subject.species.id) ?? STAR_GOAL));
    brackets.hidden=caption.hidden=false;
  }
  function dismissDiscoveryAfter(delay) {
    clearTimeout(discoveryTimer);
    discoveryTimer=setTimeout(()=>{
      // Do not take the button away while someone is reaching for it.
      const reading=discovery===document.activeElement ||
        (matchMedia('(hover: hover)').matches && discovery.matches(':hover'));
      if (reading) dismissDiscoveryAfter(1300);
      else clearResult();
    },delay);
  }
  function showDiscovery(subjects,{added,known,improved=[],fresh=[]},ready=0) {
    const {finds,total,stage:award,tally,message}=photoReward(added,known);
    const id=finds[0]??added[0]??improved[0]?.id??fresh[0]?.id??subjects[0].speciesId;
    const shot=subjects.find(s=>s.speciesId===id),entry=species.get(id);
    const first=finds.length>0;
    const stage=award || (entry?'Observation saved':'Saved in My records');
    $('camera-notebook').dataset.species=id;
    $('discovery-stage').textContent=stage;
    $('discovery-title').textContent=entry?.name??shot.name;
    $('discovery-description').textContent=finds.length>1
      ? 'With '+finds.slice(1).map(key=>species.get(key).name).join(' · ')
      : entry?.latin || entry?.local || shot.latin || shot.activity || shot.place || '';
    $('discovery-total').textContent=entry?tally:'Wildlife Lab';
    // Repeats have their own small rewards, and a hint for the next star.
    const [gain]=photoGains({added:finds,improved,fresh,heard:heard && {has:heard}});
    const rating=entry && ratingOf(shot), best=entry ? view.stars?.get(id)??0 : 0;
    const tip=rating && Math.max(best,rating.stars)<STAR_GOAL && tips[rating.tip];
    $('discovery-stars').textContent=rating?starText(rating.stars):'';
    $('discovery-stars').hidden=!rating;
    $('discovery-gain').textContent=gain?.text||tip||'';
    $('discovery-gain').hidden=!$('discovery-gain').textContent;
    $('discovery-gain').classList.toggle('earned',!!gain);
    const tune=/complete$/.test(award)?'complete':first?'find':improved.length?'best':'again';
    flourish=setTimeout(()=>{
      cue?.(tune);
      if (tune!=='again') rumble?.(tune==='best'?'best':'find');
    },Math.max(0,ready-performance.now()));
    discovery.style.setProperty('--filled',total/species.size);
    discovery.style.setProperty('--before',(total-finds.length)/species.size);
    discovery.dataset.reward=first?'new':'saved';
    delete status.dataset.feedback;
    overlay.dataset.shot='wildlife';
    discovery.hidden=false;
    if (first) {
      const token=++reveal;
      // Wait for the actual sheet before starting the ink wash, even on a
      // cold cache. A second shutter press can supersede this one at any time.
      void Promise.all(['ink','color'].map(layer=>paintPlate($('discovery-'+layer),entry,
        layer==='ink'?'silhouette':'recorded',drawBirdPortrait))).then(()=>{
          if (token!==reveal) return;
          discovery.dataset.painted='true';
          dismissDiscoveryAfter(7600);
        });
    } else dismissDiscoveryAfter(gain||tip?5200:3800);
    return [message||stage,rating && rating.stars+' of '+STAR_GOAL+' stars',gain?.text].filter(Boolean).join(' · ');
  }
  discovery.addEventListener('click', ()=>{
    clearResult();
    $('camera-notebook').click();
  });

  async function refreshCount() {
    if (!view) return;
    const version = ++countVersion;
    try {
      const [count,known,last,stars] = await Promise.all([photoCount(),notebookIds(),lastThumbnail(),notebookStars()]);
      if (!view || version !== countVersion) return;
      view.known=identified=known;
      view.stars=stars;
      updateThumbnail(last);
      $('camera-count').textContent = count + '/' + PHOTO_LIMIT;
      if (count === PHOTO_LIMIT) showError('Gallery full. Delete a photo to make room.');
      else if (status.dataset.error !== undefined) showHint();
    } catch {
      if (view && version === countVersion) showError('Allow site storage in this browser to save photos.');
    }
  }

  // Printed names for the controller in use, beside the shutter.
  function syncPad() {
    const pad=controllerReady?.() && padLabels?.();
    fillPadHints($('camera-pad'),pad ? [[[pad.objective],'Mark'],[[pad.descend,pad.ascend],'Zoom'],[[pad.boost],'Shoot']] : null);
    if (view && status.dataset.error===undefined && status.dataset.feedback===undefined) showHint();
  }
  function showHint() {
    delete status.dataset.error;
    const pad=controllerReady?.() && padLabels?.();
    status.textContent = pad
      ? 'Right stick to aim · '+pad.say('descend')+' and '+pad.say('ascend')+' to zoom · '+pad.say('objective')+' to mark · '+
        pad.say('flap')+' or '+pad.say('boost')+' to shoot'
      : matchMedia('(pointer: coarse)').matches
        ? 'Tap to aim · Drag to pan · Pinch or hold + / − to zoom'
        : mouseLook() ? 'Move mouse to aim · Hold Alt to keep framing · C to shoot'
          : 'Drag to aim · Hold + / − to zoom · F to mark · Space or right-click to shoot';
  }

  function open(position, subject, { zoom = 1, requireSubject = false, track, aimAt, fitZoom, label, studyId, studyTarget, trackedAnimal=studyTarget, study, panorama = false } = {}) {
    if (view || busy) return;
    wasCruising = pause();
    invoker = document.activeElement;
    const anchor = track?.();
    const aim = anchor ?? aimAt ?? subject;
    const direction = aim
      ? new Vector3(aim.x - position.x, aim.y - position.y, aim.z - position.z).normalize()
      : camera.getWorldDirection(new Vector3());
    view = {
      position: position.clone(), track, anchor, studyId, trackedAnimal, guided:trackedAnimal, panKeys:new Map(), openingTarget:studyTarget, inspectAt:0, probeAt:0, known:identified,
      heading: Math.atan2(direction.x, -direction.z),
      pitch: Math.asin(clamp(direction.y, -1, 1)),
      zoom: clamp(zoom, 1, MAX_ZOOM),
      fitZoom, subject,
      requireSubject,
    };
    titleAt(studyTarget?.isObject3D?anchor:studyTarget??position,subject,label,studyId,study);
    $('photo-orbit').hidden=!anchor;
    if (anchor) view.offset=position.clone().sub(anchor);
    view.opening = { heading: view.heading, pitch: view.pitch, zoom: view.zoom };
    delete $('camera-notebook').dataset.species;
    delete $('camera-notebook').dataset.photo;
    $('camera-count').textContent = '';
    syncPad();
    showHint();
    void refreshCount();
    overlay.toggleAttribute('data-panorama',panorama);
    overlay.hidden = false;
    cue?.('open');
    renderer.setFieldCameraMode?.(true);
    document.body.dataset.photo = 'true';
    $('hud').inert = true;
    hidePlayer(true);
    updateFrame();
    syncZoomControls();
    $('photo-shutter').focus({ preventScroll: true });
  }
  function frameBounds() {
    const photo = frame.getBoundingClientRect();
    const canvas = source.getBoundingClientRect();
    return {
      x: (photo.left - canvas.left) / canvas.width,
      y: (photo.top - canvas.top) / canvas.height,
      width: photo.width / canvas.width,
      height: photo.height / canvas.height,
    };
  }
  function updateFrame() {
    if (!view) return;
    view.frame = frameBounds();
    if(resizeOpening(view,camera.aspect))syncZoomControls();
    clearFocus();
    view.probeAt=0;
    apply();
  }
  function apply() {
    // Only deliberate orbit and reset commands move the tripod.
    if (view.track) {
      view.anchor=view.track();
      const orbit=$('photo-orbit');
      if (orbit.hidden===!!view.anchor) orbit.hidden=!view.anchor;
    }
    camera.position.copy(view.position);
    // Orbiting can place the camera over higher ground.
    if (view.track) camera.position.y = Math.max(camera.position.y,world.sampleHeight(camera.position.x,camera.position.z)+.15);
    camera.rotation.set(view.pitch, -view.heading, 0, 'YXZ');
    // Compensate for the crop so the displayed zoom describes the framed image.
    const fov = Math.atan(BASE_HALF_TANGENT / (view.zoom * view.frame.height)) * 360 / Math.PI;
    if (camera.fov !== fov || camera.projectionMatrix.elements[9] !== 0 || camera.projectionMatrix.elements[8] !== 0) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }
  function turn(dx, dy) {
    if (!view || busy) return;
    if (dx || dy) {
      holdAim(view);
      print.hurry();
      // A small mouse movement on the way to the new entry must not dismiss it.
      if (discovery.hidden || discovery.dataset.reward!=='new') clearResult();
      view.openingTarget=null;
    }
    view.heading = wrapAngle(view.heading + dx / view.zoom);
    view.pitch = clamp(view.pitch + dy / view.zoom, -1.42, 1.42);
    apply();
  }
  function resetFraming() {
    if (!view || busy) return;
    view.openingTarget=null;
    stopInput();
    mark(null);
    view.guided=view.trackedAnimal;
    view.closeCrop=null;view.manualAim=false;
    clearFocus(); clearResult();
    Object.assign(view, view.opening);
    view.detent=view.zoom;
    if (view.anchor && view.offset) view.position.copy(view.offset).add(view.anchor);
    syncZoomControls();
    apply();
  }
  function orbitBy(direction,opening=false) {
    if (!view?.anchor || busy) return;
    if(!opening)holdAim(view);
    view.openingTarget=null;
    const {position,anchor}=view;
    const dx=position.x-anchor.x, dz=position.z-anchor.z, angle=direction*Math.PI/6;
    position.x=anchor.x+dx*Math.cos(angle)+dz*Math.sin(angle);
    position.z=anchor.z+dz*Math.cos(angle)-dx*Math.sin(angle);
    const elevation=Math.max(world.sampleHeight(position.x,position.z)+.15,position.y);
    view.heading=Math.atan2(anchor.x-position.x,position.z-anchor.z);
    view.pitch=Math.atan2(anchor.y-elevation,Math.hypot(dx,dz));
    clearFocus(); clearResult(); apply();
  }
  $('photo-left').onclick=()=>orbitBy(-1);
  $('photo-right').onclick=()=>orbitBy(1);
  // Some banks and trees hide the opening view. Try a short arc only
  // before the first manual input in a guided watch. Leave the same subject
  // in place and use its actual visible pixels to choose the starting aim.
  function findOpeningAngle() {
    const animal=view.openingTarget;
    view.openingTarget=null;
    if (!view.anchor) return;
    const subject=[...subjectsInView()].find(s=>identity(s)===animal);
    if (!subject) return;
    const skull=animal.model?.profile?.head;
    const joint=skull && animal.model.group.getObjectByName('Head');
    const head=joint && {center:joint.localToWorld(new Vector3(0,skull.up,-skull.forward)),radius:skull.r};
    let best=null;
    for(const turns of [0,1,-3,4,2,2]) {
      if (turns) { orbitBy(turns,true); redraw(); }
      const candidates=viewfinderCandidates([subject],camera,view.frame);
      const seen=inspectFrame({candidates,camera,frame:view.frame,source,redraw,head});
      if (!seen?.ready) continue;
      const score=seen.coverage*(seen.clearHead===false ? .2 : 1);
      if (!best || score>best.score) {
        best={position:view.position.clone(),heading:view.heading,pitch:view.pitch,seen,score};
      }
      // Less than one percent of the frame can be just the tail or a
      // fragment of plumage between leaves. Keep a clearer view if possible.
      if (seen.coverage>=.012 && seen.clearHead!==false) break;
    }
    if (!best) {
      resetFraming();redraw();
      return;
    }
    const {position,heading,pitch,seen}=best;
    if (!view.position.equals(position)) {
      view.position.copy(position);
      view.heading=heading; view.pitch=pitch;
      apply();redraw();
    }
    view.opening={heading,pitch,zoom:view.zoom};
    view.offset.copy(position).sub(view.anchor);
    view.examined=seen;
    view.probeAt=performance.now()+(renderer.isSoftwareRenderer?450:280);
  }
  function aimAt(clientX, clientY) {
    if (!view || busy) return;
    const rect = frame.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return;
    view.openingTarget=null;
    holdAim(view);
    const canvas = source.getBoundingClientRect();
    clearResult();
    const seen=view.examined;
    if (seen) {
      const box=brackets.getBoundingClientRect();
      // Large plant brackets can span the whole grove at high zoom.
      // A tap through the crown still aims at the point the player chose.
      const broadPlant=seen.subject.backgroundPlant && box.width>rect.width*.18;
      if (!broadPlant && clientX>=box.left-8 && clientX<=box.right+8 && clientY>=box.top-8 && clientY<=box.bottom+8) {
        mark(seen.subject);
        cue?.('focus');
        projected.copy(seen.subject.center).sub(camera.position).normalize();
        view.heading=Math.atan2(projected.x,-projected.z);
        view.pitch=clamp(Math.asin(projected.y),-1.42,1.42);
        apply();return;
      }
    }
    mark(null);
    clearFocus();
    projected.set((clientX - canvas.left) / canvas.width * 2 - 1, 1 - (clientY - canvas.top) / canvas.height * 2, .5);
    projected.unproject(camera).sub(camera.position).normalize();
    view.heading = Math.atan2(projected.x, -projected.z);
    view.pitch = clamp(Math.asin(projected.y), -1.42, 1.42);
    apply();
  }
  function syncZoomControls() {
    const { zoom } = view;
    const label = String(Math.round(zoom * 10) / 10);
    slider.value = String(Math.round(100 * Math.log(zoom) / Math.log(MAX_ZOOM)));
    slider.style.setProperty('--zoom-fill',slider.value+'%');
    slider.setAttribute('aria-valuetext', label + (label === '1' ? ' time' : ' times'));
    $('photo-zoom-value').textContent = label + '×';
    zoomOut.setAttribute('aria-disabled', String(zoom === 1));
    zoomIn.setAttribute('aria-disabled', String(zoom === MAX_ZOOM));
    for (const preset of presets) {
      preset.setAttribute('aria-pressed', String(Number(preset.dataset.photoZoom) === Number(label)));
    }
  }
  function setZoom(zoom) {
    if (!view || busy) return;
    if (!Number.isFinite(zoom)) return;
    view.openingTarget=null;
    zoom=clamp(zoom,1,MAX_ZOOM);
    if (zoom===view.zoom) return;
    if(view.fitZoom)holdAim(view);
    clearResult();
    if (Math.abs(Math.log(zoom/(view.detent??view.zoom)))>=.085) {
      cue?.(zoom>view.zoom?'in':'out');
      view.detent=zoom;
    } else view.detent??=view.zoom;
    chooseCrop(view,camera,zoom);
    view.zoom=zoom;
    syncZoomControls();
    apply();
  }
  function zoomBy(factor, x, y) {
    if (!view || busy) return;
    const rect=frame.getBoundingClientRect();
    if (!(x>=rect.left && x<=rect.right && y>=rect.top && y<=rect.bottom)) {
      setZoom(view.zoom * factor);return;
    }
    // Keep the ground or subject under the mouse when zooming in. Two
    // angular corrections account for pitch without rolling the horizon.
    const canvas=source.getBoundingClientRect();
    const angles=()=>{
      projected.set((x-canvas.left)/canvas.width*2-1,1-2*(y-canvas.top)/canvas.height,.5)
        .unproject(camera).sub(camera.position).normalize();
      return {yaw:Math.atan2(projected.x,-projected.z),pitch:Math.asin(projected.y)};
    };
    const before=angles();
    holdAim(view);
    setZoom(view.zoom * factor);
    const after=angles();
    view.pitch=clamp(view.pitch+before.pitch-after.pitch,-1.42,1.42);
    apply();
    view.heading=wrapAngle(view.heading+before.yaw-angles().yaw);
    apply();
  }
  function holdZoom(direction,id) {
    if (!view || busy) return;
    if (!direction) return release(id);
    if (view.hold?.id===id && view.hold.direction===direction) return;
    view.hold={direction,id,seconds:0};
    setZoom(view.zoom*ZOOM_STEP**direction);
  }
  function holdPan(id,dx,dy) {
    if (!view || busy) return;
    view.panKeys.set(id,[dx,dy]);
    turn(dx*.018,dy*.018);
  }
  function release(id) {
    if (!view) return;
    if (view.hold?.id===id) view.hold=null;
    view.panKeys.delete(id);
  }
  function stopInput() {
    if (!view) return;
    view.hold=null;
    view.panKeys.clear();
  }
  function advance(dt) {
    if (!view || busy) return;
    const {hold,panKeys}=view;
    if (hold) {
      hold.seconds+=dt;
      const ramp=clamp((hold.seconds-.16)/.45,0,1);
      if (ramp) setZoom(view.zoom*Math.exp(hold.direction*dt*(.42+.9*ramp)));
    }
    if (panKeys.size) {
      let x=0,y=0;
      for (const [dx,dy] of panKeys.values()) { x+=dx; y+=dy; }
      const scale=dt*.86/Math.max(1,Math.hypot(x,y));
      turn(x*scale,y*scale);
    }
  }
  // A guided subject has a live anchor. In free exploration a tap on a
  // subject holds the distance until the observer aims somewhere else.
  // Keep the same focal plane for the frame, the visibility probe and the
  // saved exposure, even when the subject itself is hidden for comparison.
  function focusDistance() {
    const crop=view?.closeCrop;
    const point=(view?.zoom>=10&&crop&&(!view.marked||view.marked===view.trackedAnimal)?crop.point:null)??view?.focusPoint??view?.anchor;
    if(!point || !view.frame) return 0;
    const bloom=flowerDistance(view,camera,projected);
    if(bloom)return bloom;
    projected.copy(point).applyMatrix4(camera.matrixWorldInverse);
    const depth=-projected.z;
    if (!(depth>camera.near && depth<100)) return 0;
    projected.applyMatrix4(camera.projectionMatrix);
    if (Math.abs(projected.x)>view.frame.width || Math.abs(projected.y)>view.frame.height) return 0;
    return depth;
  }
  function close() {
    if (!view || busy) return;
    clearFocus(); clearResult();
    delete frame.dataset.marked;
    cue?.('close');
    print.clear();
    locked=null;lockedAt=-Infinity;
    view.meter?.dispose();
    view = null;
    updateThumbnail(null);
    overlay.hidden = true;
    renderer.setFieldCameraMode?.(false);
    overlay.removeAttribute('data-panorama');
    delete document.body.dataset.photo;
    $('hud').inert = false;
    hidePlayer(false);
    resume(wasCruising);
    if (invoker?.isConnected && invoker.offsetParent) invoker.focus({ preventScroll: true });
  }
  function framed() {
    const { subject, position } = view;
    if (!subject || !view.requireSubject) return true;
    projected.set(subject.x, subject.y, subject.z).project(camera);
    if (Math.abs(projected.x) > view.frame.width * 0.86 || Math.abs(projected.y) > view.frame.height * 0.8 || Math.abs(projected.z) >= 1)
      return false;
    const steps = Math.ceil(Math.hypot(subject.x - position.x, subject.z - position.z) / 3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (
        world.sampleHeight(
          position.x + (subject.x - position.x) * t,
          position.z + (subject.z - position.z) * t,
        ) >
        position.y + (subject.y - position.y) * t + 0.1
      )
        return false;
    }
    return true;
  }
  function showError(message) {
    status.dataset.error = '';
    status.textContent = message;
  }
  async function shutter() {
    if (!view || busy) return;
    if (view.openingTarget) {draw();findOpeningAngle();}
    const preferred = identity(view.examined?.subject);
    const tooFar = !!view.examined && !view.examined.ready;
    print.clear();
    clearResult();updateFrame();
    const objectiveShot = view.requireSubject && framed();
    stopInput();
    cue?.('shutter');rumble?.('shutter');
    print.shutter();
    busy = true;
    $('photo-shutter').setAttribute('aria-disabled', 'true');
    $('camera-notebook').disabled = $('camera-gallery').disabled = true;
    let savedFileName, proof;
    delete status.dataset.error;
    status.dataset.feedback = '';
    status.textContent = 'Saving photo…';
    try {
      draw();
      // Copy during the draw. WebGL may clear its default drawing buffer before the next callback.
      const { x, y, width, height } = view.frame;
      const left = Math.round(x * source.width);
      const top = Math.round(y * source.height);
      const copy = document.createElement('canvas');
      copy.width = Math.round((x + width) * source.width) - left;
      copy.height = Math.round((y + height) * source.height) - top;
      copy.getContext('2d').drawImage(source, left, top, copy.width, copy.height, 0, 0, copy.width, copy.height);
      const subjects = identify(copy, view.frame, preferred);
      const observation=habitat?.(view.frame);
      for(const subject of subjects) {
        if (observation?.caption) subject.habitat=observation.caption;
        if (view.studyId && subject.origin==='Field') subject.origin='Guided watch';
      }
      if (view.requireSubject && !objectiveShot && !subjects.length) {
        cue?.('miss');rumble?.('miss');
        showError('Frame the open water of Unidas or a plant or animal you can recognize.');
        return;
      }
      // The print shows the exact exposure. Its stars land while it saves.
      const listed=subjects.filter(s=>species.has(s.speciesId));
      const stars=Math.max(0,...listed.map(s=>s.stars??1));
      const settled=performance.now()+print.show(copy,{stars});
      proof={kind:'photo',ids:subjects.map(s=>s.speciesId),sunsetLake:sunsetLake?.(view.frame)};
      const sky=world.livingSky;
      const weather=sky && {condition:sky.strike && sky.aloft<.88?'Lightning':conditions(sky),minutes:clockMinutes(sky.hour),
        wind:Math.round(sky.wind.speed*3.6)};
      const { blob, thumbnail } = await encodePhoto(copy);
      const takenAt = Date.now();
      const fileName = 'Cajas-' + (view.subject?.name || 'landscape') + '-' +
        new Date(takenAt).toISOString().replace(/[:.]/g, '-') + '.png';
      const saved = await savePhoto({
        blob, thumbnail, takenAt, fileName, subjects, zoom: view.zoom,weather, habitat:observation?.caption,
        place: subjects[0]?.place || observation?.place || view.subject?.name || $('location-label').textContent || 'Cajas massif',
      });
      const {count,photoId,known} = saved;
      countVersion++;
      $('camera-count').textContent = count + '/' + PHOTO_LIMIT;
      savedFileName = fileName;
      updateThumbnail(thumbnail);
      view.known=identified=known;
      if (subjects.length) {
        $('camera-notebook').dataset.photo=photoId;
        const stage=showDiscovery(subjects,saved,settled);
        view.stars??=new Map();
        for (const s of listed) view.stars.set(s.speciesId,Math.max(view.stars.get(s.speciesId)??0,s.stars??1));
        status.textContent=stage+' · '+subjects.map(s=>s.name).join(', ')+' · Saved to your field notebook.';
      } else {
        delete $('camera-notebook').dataset.photo;
        status.textContent=tooFar?'Photo saved. Zoom closer to identify what you saw.':'Photo saved to your gallery.';
        if (tooFar) flourish=setTimeout(()=>{cue?.('miss');rumble?.('miss');},Math.max(0,settled-performance.now()));
        discoveryTimer=setTimeout(clearResult,3500);
        if (view.studyId) $('camera-notebook').dataset.species=view.studyId;
        else delete $('camera-notebook').dataset.species;
      }
      if (count===PHOTO_LIMIT) status.textContent+=' Gallery full.';
    } catch (error) {
      print.reject();
      if (error.name === 'GalleryFullError') {
        $('camera-count').textContent = PHOTO_LIMIT + '/' + PHOTO_LIMIT;
        showError('Gallery full. Delete a photo to make room.');
      } else if (error.name === 'QuotaExceededError') {
        showError('Browser storage is full. Free up space or delete a photo and try again.');
      } else {
        showError('Could not save the photo. Check browser storage and try again.');
      }
    } finally {
      busy = false;
      $('photo-shutter').setAttribute('aria-disabled', 'false');
      $('camera-notebook').disabled = $('camera-gallery').disabled = false;
    }
    if (savedFileName) {
      captured(savedFileName, objectiveShot ? view.subject : null, proof);
      if (objectiveShot && discovery.hidden) close();
    }
  }
  $('photo-reset').addEventListener('click', resetFraming);
  $('photo-gallery').addEventListener('close', refreshCount);
  // After a pointer adjustment the next Space takes the picture. A click
  // from the keyboard has detail 0 and keeps focus on the chosen control.
  overlay.addEventListener('click',event=>{
    if (view && event.detail && event.target.closest('.camera-tools button')) {
      $('photo-shutter').focus({preventScroll:true});
    }
  });
  // Returning to the live view should leave Space on the shutter.
  // Within the toolbar a keyboard user can still activate any focused button.
  for (const id of ['wildlife-notebook','photo-gallery']) {
    $(id).addEventListener('close',()=>{
      if (view && !document.querySelector('dialog[open]')) $('photo-shutter').focus({preventScroll:true});
    });
  }
  new ResizeObserver(updateFrame).observe(frame);
  slider.addEventListener('input', () => setZoom(MAX_ZOOM ** (slider.valueAsNumber / 100)));
  for (const [button,dir] of [[zoomOut,-1],[zoomIn,1]]) {
    button.addEventListener('pointerdown',e=>{
      if (e.button!==0) return;
      button.setPointerCapture(e.pointerId);
      holdZoom(dir,e.pointerId);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture'])
      button.addEventListener(event,e=>release(e.pointerId));
    // Native keyboard, controller navigation and assistive activation.
    button.addEventListener('click',e=>{
      if (!e.detail && view) setZoom(view.zoom*ZOOM_STEP**dir);
    });
  }
  for (const preset of presets) {
    preset.style.setProperty('--zoom-mark',100*Math.log(Number(preset.dataset.photoZoom))/Math.log(MAX_ZOOM)+'%');
    preset.addEventListener('click', () => setZoom(Number(preset.dataset.photoZoom)));
  }
  $('photo-back').addEventListener('click', close);
  $('photo-shutter').addEventListener('click', shutter);
  return {
    open,
    close,
    hasRecord:id=>identified?.has(id)??false,
    // Ease the stick near a subject, so a small bird is easier to hold.
    get steady() { return !!view?.examined?.ready && frame.dataset.aim==='on' && !view.hold; },
    get portrait(){return view?.plane;},
    focusDistance,
    apply,
    turn,
    panPixels(dx,dy) {
      if (!view) return;
      const scale = 2 * BASE_HALF_TANGENT / (view.frame.height * source.clientHeight);
      if (Number.isFinite(scale)) turn(dx * scale, -dy * scale);
    },
    get capturing() { return busy; },
    zoomBy,
    setZoom,
    beforeDraw,
    observe,
    aimAt,
    resetFraming,
    holdZoom, holdPan, release, stopInput, advance, toggleMark,
    orbitBy,
    shutter, syncPad,
    cancelCruiseResume() { stopInput(); wasCruising = false; },
    get active() {
      return !!view;
    },
  };
}
