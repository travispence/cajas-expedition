import { Vector3 } from '../vendor/three.module.js';
import { notebookPlant, plantSubject, showsFlowers } from '../botanical/plants.js';
import { speciesCard } from './birds.js';
import { tealActions } from './lagoon-wildlife.js';
import { ratePhoto } from './photo-score.js';

// Match the inverse-depth interval of the portrait lens. A patch of
// blurred colour behind a bird is too little evidence for a second record.
export const fieldFocusBand=.4;
// Plants are identified by the visible mesh. Animals have a moving model.
const ratings=new WeakMap();
// The full rating behind a record's stars, for the hint after a shot.
export const ratingOf=record=>ratings.get(record);
export const subjectIdentity=subject=>subject?.animal??subject?.objects?.[0];
export function* fieldSubjects(options) {
  const {camera,focus}=options;
  if (!focus) return yield* sceneSubjects(options);
  const point=new Vector3();
  for (const subject of sceneSubjects(options)) {
    const depth=-point.copy(subject.center).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth>0 && Math.abs(focus/depth-1)<fieldFocusBand) yield subject;
  }
}

// A whole-shrub photograph still uses the crown centre. When the crown
// spills out of the finder, the visible flower or fruit nearest the aim
// point can nominate its own plant. The shutter still compares the actual
// mesh against the same photograph with that mesh hidden.
function shrubFocus(mesh,camera){
  const {boundingSphere,userData}=mesh.geometry;
  const center=mesh.localToWorld(boundingSphere.center.clone());
  if(!camera?.isPerspectiveCamera||camera.fov>34||!userData.organs)return center;
  const ndc=center.clone().project(camera);
  if(Math.abs(ndc.x)<.57&&Math.abs(ndc.y)<.57&&Math.abs(ndc.z)<1)return center;
  const v=new Vector3();
  let best=.75;
  for(const points of Object.values(userData.organs)){
    for(const local of points){
      v.copy(local).applyMatrix4(mesh.matrixWorld);
      ndc.copy(v).project(camera);
      if(Math.abs(ndc.z)>1||Math.abs(ndc.x)>.72||Math.abs(ndc.y)>.72)continue;
      const d=ndc.x**2+ndc.y**2;
      if(d<best){best=d;center.copy(v);}
    }
  }
  return center;
}


// A bird can fill the frame with its face while its breast lies entirely
// below the recorded crop. Keep the normal centre for wider views. The
// pose only nominates a mesh for the ordinary exposed-pixel test.
function faceInCrop(camera,center,model,profile=model?.profile){
  if(!camera?.isPerspectiveCamera||camera.fov>22||!profile?.head)return;
  const local=center.clone().applyMatrix4(camera.matrixWorldInverse);
  const z=-local.z;
  if(z<=camera.near||z>camera.far)return;
  const {r,up,forward}=profile.head;
  if(r*camera.projectionMatrix.elements[5]<.026*z)return;
  const torso=local.applyMatrix4(camera.projectionMatrix);
  const gap=Math.max(Math.abs(torso.x),Math.abs(torso.y));
  if(gap<.64)return;
  const head=model.group.getObjectByName('Head');
  if(!head)return;
  const point=head.localToWorld(new Vector3(0,up,-forward-.36*r));
  const face=point.clone().project(camera);
  if(Math.abs(face.z)<=1&&Math.max(Math.abs(face.x),Math.abs(face.y))<gap)center.copy(point);
}

function* sceneSubjects({ lagoon, wildlife, fauna, flora, illincocha, valleyForest, valleyFauna, camera, studyTarget, nearby = [] }) {
  yield* nearby;
  if (valleyFauna) yield* valleyFauna.photoTargets(camera);
  for (const duck of lagoon.photoTargets()) {
    yield { ...duck, species: speciesCard('teal'), activity: duck.activity ?? tealActions[duck.state] ?? 'On the lake', origin: 'Field' };
  }
  if (wildlife?.enabled) {
    for (const bird of wildlife.targets(camera.position)) {
      if (!bird.model.group.visible) continue;
      const { species, activity } = wildlife.describe(bird);
      const radius = bird.isSoarer ? 1.8 : Math.max(bird.sp.halfSpan, bird.sp.length);
      const center=new Vector3(bird.x,bird.y+(bird.model.restBodyY||0),bird.z);
      faceInCrop(camera,center,bird.model,bird.model.profile??bird.sp);
      yield { animal:bird, species, activity, origin: bird.source === 'lab' ? 'Wildlife Lab' :
        bird.source==='study' || bird===studyTarget ? 'Guided watch' : 'Field', objects: [bird.model.group], radius,
        center };
    }
    // The nectar shrubs and actual lookout plants can have their own
    // notebook records. An anonymous cut branch never identifies a tree.
    for (const mesh of wildlife.group?.children??[]) {
      const id=mesh.userData?.plantId;
      if (!id || !mesh.visible || mesh.position.distanceToSquared(camera.position)>200**2) continue;
      const species=plantSubject(id), plant=notebookPlant(species?.id);
      if (!plant) continue;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const {radius}=mesh.geometry.boundingSphere;
      yield {
        species:{...species,local:plant.local,notes:plant.mark}, activity:showsFlowers(id)?'Flowering':'In fruit',
        origin:mesh.userData.placed?'Wildlife Lab':studyTarget?'Guided watch':'Field',
        objects:[mesh],center:shrubFocus(mesh,camera),radius:radius*mesh.scale.x,
      };
    }
  }
  if (fauna?.enabled === false) fauna = null;
  for (const a of fauna?.animals || []) {
    if (a.removed || !a.visual.object.visible || a.providerId === 'placeholder' || a.providerId === 'local') continue;
    const { species, activity } = fauna.watch.describe(a);
    const origin = a.profile.catalog ? 'Library preview' : a.source === 'lab' ? 'Wildlife Lab' : 'Field';
    // Use the same aim point as the inspector. A generic body's shoulder
    // height can be outside the entire frame for a fish at the waterline.
    const {height} = fauna.watch.viewing(a);
    yield { animal:a, species, activity, origin, objects: [a.visual.object],
      center: new Vector3(a.x, a.y + height, a.z), radius: a.visual.length ?? a.profile.body };
  }
  for (const plant of fauna?.food.plants || []) {
    if (!plant.flower) continue;
    const { root, top, lower, height, detached } = plant.flower;
    const species = plantSubject('puya-clava-herculis');
    yield { species, activity: detached ? 'Broken stalk' : plant.recovering ? 'Regrowing' : 'Flowering', origin: plant.origin,
      objects: [detached ? lower : root], center: new Vector3(plant.x, plant.y + height * (detached ? .23 : .5), plant.z), radius: height * .8 };
    if (detached && top.visible) yield { species, activity: 'Detached flowering stem', origin: plant.origin,
      objects: [top], center: top.localToWorld(new Vector3(0, plant.flower.remainingHeight * .5, 0)), radius: height * .5 };
  }
  if (flora) yield* flora.photoTargets(camera);
  if (illincocha) yield* illincocha.photoTargets(camera);
  if (valleyForest) yield* valleyForest.photoTargets(camera);
}

export function photoRegion(subject, camera, frame) {
  const local = subject.center.clone().applyMatrix4(camera.matrixWorldInverse);
  if (-local.z < camera.near) return null;
  const ndc = subject.center.clone().project(camera);
  if (ndc.z > 1) return null;
  const x = ((ndc.x + 1) / 2 - frame.x) / frame.width;
  const y = ((1 - ndc.y) / 2 - frame.y) / frame.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  const scale = subject.radius / (-2 * local.z);
  const rx = scale * camera.projectionMatrix.elements[0] / frame.width;
  const ry = scale * camera.projectionMatrix.elements[5] / frame.height;
  return { x, y, rx, ry };
}

// A tap uses the same live positions as the shutter without a readback from
// the GPU. Prefer the closest screen centre and reject intervening terrain.
export function animalAt(subjects,camera,world,rect,x,y) {
  let best = null, closest = Infinity;
  const frame = {x:0,y:0,width:1,height:1}, probe = new Vector3();
  for (const subject of subjects) {
    if (!subject.animal) continue;
    const area = photoRegion(subject,camera,frame);
    if (!area || area.rx*rect.width<3) continue;
    const gap = Math.hypot(x-rect.left-area.x*rect.width,y-rect.top-area.y*rect.height);
    if (gap>=closest || gap>Math.max(11,area.rx*rect.width*.63)) continue;
    const steps = Math.min(64,Math.ceil(camera.position.distanceTo(subject.center)/1.5));
    let hidden = false;
    for (let i=1;i<steps;i++) {
      probe.copy(camera.position).lerp(subject.center,i/steps);
      if (world.sampleHeight(probe.x,probe.z)>probe.y+.08) { hidden=true; break; }
    }
    if (!hidden) { best=subject.animal; closest=gap; }
  }
  return best;
}


// Only a tight photographic composition can borrow the close grass
// response. No discovery, outline or ID is granted here. The shutter still
// needs to see the actual animal after all rocks and foreground cover.
export function portraitMeadow(camera,world,fauna,valley=world.valleyFauna) {
  if(!camera.isPerspectiveCamera||camera.fov>=34)return null;
  const local=new Vector3(),focus=new Vector3(),probe=new Vector3(),head=new Vector3();
  const scale=camera.projectionMatrix.elements[5];
  let best,score=0;
  const test=(x,y,z,height,body,heading,eyes)=>{
    if(!(body>0)||!Number.isFinite(x+y+z+heading+height))return;
    focus.set(x,y+height,z);
    local.copy(focus).applyMatrix4(camera.matrixWorldInverse);
    if(-local.z<=camera.near||-local.z>36+body)return;
    // At long focal lengths a head can sit a full frame away from the
    // chest. Blend towards the actual eyes only while they are nearer
    // the centre. A turning head must not yank the entire sward around.
    if(eyes){
      const face=probe.copy(eyes).applyMatrix4(camera.matrixWorldInverse);
      const headError=Math.hypot(face.x,face.y)*scale/Math.max(-face.z,.001);
      const bodyError=Math.hypot(local.x,local.y)*scale/-local.z;
      const t=Math.max(0,Math.min(1,.55+bodyError-headError));
      if(-face.z>camera.near){
        focus.lerp(eyes,t*t*(3-2*t));
        local.copy(focus).applyMatrix4(camera.matrixWorldInverse);
      }
    }
    const range=-local.z;
    if(range<=camera.near||range>36)return;
    const screen=scale/range,span=screen*body;
    const d=Math.hypot(local.x,local.y)*screen;
    const edge=.34+Math.min(1.01,.44*span);
    if(d>=edge||span<.071)return;
    const w=Math.min(1,(34-camera.fov)/15,(span-.07)*6,(edge-d)*3,(36-range)*.24);
    const q=w/(1+Math.max(0,d-span*.18));
    if(q<=score)return;
    const steps=Math.min(40,Math.ceil(camera.position.distanceTo(focus)));
    for(let i=1;i<steps;i++){
      probe.copy(camera.position).lerp(focus,i/steps);
      if(world.sampleHeight(probe.x,probe.z)>probe.y+.04)return;
    }
    score=q;
    best={kind:'portrait',x,y,z,heading,profile:{body},height,aim:focus.clone(),pressure:w*w*(3.-2.*w)};
  };
  if(fauna?.enabled!==false)for(const a of fauna?.animals??[]){
    if(a.profile?.plan!=='ground'||a.removed||a.staging||!a.visual?.object?.visible||
       a.providerId==='placeholder'||a.providerId==='local')continue;
    const body=a.profile.body*(a.member?.role==='Fawn'?.58:1);
    if(Math.hypot(a.x-camera.position.x,a.z-camera.position.z)>36+body)continue;
    test(a.x,a.y,a.z,fauna.watch.viewing(a).height,body,a.heading,a.visual.attachment?.('head',head));
  }
  if(valley?.group.visible)for(const {animal:a,head} of valley.photoTargets(camera)){
    if(!a.stride)continue;
    const m=a.model.group;
    test(m.position.x,m.position.y,m.position.z,a.height,a.radius*1.44,Math.PI/2-m.rotation.y,head);
  }
  return best??null;
}


function changedAt(before,after,i) {
  return Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))>=12;
}

// During guided setup, check the head against the same small exposure
// already used for visibility. A large wing can be visible behind a leaf
// while the entire head is covered. No extra render or readback is needed.
function clearHead(before,after,w,h,head) {
  if (!head) return false;
  const x=Math.round(head.x*w),y=Math.round(head.y*h);
  const r=Math.max(1,Math.floor(.6*Math.min(head.rx*w,head.ry*h)));
  if (x<r || y<r || x+r>=w || y+r>=h) return false;
  let count=0;
  for(let j=y-r;j<=y+r;j++) for(let i=x-r;i<=x+r;i++) {
    if (changedAt(before,after,(j*w+i)*4)) count++;
  }
  return count>=(2*r+1)**2*.65;
}

// The bounds of the pixels that actually change, or null when too little shows.
export function visibleSubject(before, after, w, h, area, preview) {
  const left = Math.max(0, Math.floor((area.x - area.rx) * w)), right = Math.min(w, Math.ceil((area.x + area.rx) * w));
  const top = Math.max(0, Math.floor((area.y - area.ry) * h)), bottom = Math.min(h, Math.ceil((area.y + area.ry) * h));
  let xMin = w, xMax = -1, yMin = h, yMax = -1, pixels = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = (y * w + x) * 4;
      if (!changedAt(before,after,i)) continue;
      xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); pixels++;
    }
  }
  const extent = Math.max(xMax-xMin+1, yMax-yMin+1);
  const bounds = { x: xMin/w, y: yMin/h, width: (xMax-xMin+1)/w, height: (yMax-yMin+1)/h };
  if (preview && pixels >= 5 && extent >= 3) {
    if (preview.head!==undefined) preview.clearHead=clearHead(before,after,w,h,preview.head);
    preview.coverage=pixels/(w*h);
    preview.bounds = bounds;
  }
  return pixels >= 18 && extent >= Math.max(w,h) * .05 ? bounds : null;
}

export function hideSubject(subject) {
  if (subject.hide) return subject.hide();
  const visible = subject.objects.filter(object => object.visible);
  if (!visible.length) return null;
  for (const object of visible) object.visible = false;
  return () => { for (const object of visible) object.visible = true; };
}

// Preserve what the player actually caught across repeated photographs.
export function observedBehaviors({animal,activity='',behaviors}) {
  if(Array.isArray(behaviors))return behaviors;
  const mode=animal?.mode,seen=[];
  if (mode==='perch' || /perch|on a branch|from a|clinging|balancing|on the branch/i.test(activity)) seen.push('Perched');
  if (mode==='ground' || /walking|hopping on the ground/i.test(activity)) seen.push('On the ground');
  if (mode==='air' || mode==='hover' || animal?.isSoarer || /flying|soaring|gliding|landing|taking off/i.test(activity)) seen.push('In flight');
  if (mode==='water' || /swimming|paddling|drifting/i.test(activity)) seen.push('Swimming');
  if (/gliding|soaring|circling/i.test(activity)) seen.push('Gliding');
  if (/feeding|dabbling|upending|foraging|catching|probing|eating|picking|nipping/i.test(activity)) seen.push('Feeding');
  if (/preening/i.test(activity)) seen.push('Preening');
  if (/calling|singing/i.test(activity)) seen.push('Calling');
  return seen;
}

// Removing an out-of-focus shrub can change hundreds of pixels of sky.
// Only veto a plant if its whole bounding sphere lies beyond the far edge
// of the lens blur ramp. The usual pixel comparison still has to establish
// the identity of every remaining subject, including a flower at the bill.
export function behindPortrait(subject,camera,portrait,preferred){
  if(!preferred || portrait?.id!==preferred || !(portrait.amount>=.97))return false;
  if(subjectIdentity(subject)===preferred || !subject.species?.id?.startsWith('plant:'))return false;
  const near=-subject.center.clone().applyMatrix4(camera.matrixWorldInverse).z-subject.radius;
  return near>0 && portrait.focus/near<1-portrait.band;
}

// Compare the photograph with the frozen scene while one subject is hidden.
export function identifySubjects({ subjects, camera, frame, source, copy, redraw, locate, preferred, preview, baseElevation, portrait }) {
  const probe = document.createElement('canvas');
  const scale = Math.min(1, 240 / Math.max(copy.width, copy.height));
  probe.width = Math.max(1, Math.round(copy.width * scale));
  probe.height = Math.max(1, Math.round(copy.height * scale));
  const w = probe.width, h = probe.height;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  function sampleFrame() {
    ctx.drawImage(source, Math.round(frame.x * source.width), Math.round(frame.y * source.height), copy.width, copy.height, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  }
  const result = new Map();
  let before, changed = false;
  try {
    // Prefer the watched individual when several animals share a species.
    // It still has to pass the same crop and pixel visibility checks.
    const ordered = preferred ? [...subjects].sort((a,b)=>Number(subjectIdentity(b)===preferred)-Number(subjectIdentity(a)===preferred)) : subjects;
    for (const subject of ordered) {
      if (result.has(subject.species.id) || behindPortrait(subject,camera,portrait,preferred)) continue;
      const area = photoRegion(subject, camera, frame);
      if (!area || Math.max(area.rx * w, area.ry * h) * 2 < Math.max(w,h) * (preview ? .012 : .05)) continue;
      before ??= sampleFrame();
      const restore = hideSubject(subject);
      if (!restore) continue;
      changed = true;
      let after;
      try {
        redraw();
        after = sampleFrame();
      } finally {
        restore();
      }
      const bounds=visibleSubject(before, after, w, h, area, preview);
      if (bounds) {
        const { id, name, latin } = subject.species;
        const rating=ratePhoto(bounds,{plant:!!subject.backgroundPlant || !!id?.startsWith('plant:')});
        const record={speciesId:id,name,latin,stars:rating.stars,activity:subject.activity,behaviors:observedBehaviors(subject),
          place:subject.place??locate(subject.center),origin:subject.origin};
        if (subject.species.notes || subject.species.local) {
          record.notes=subject.species.notes;
          record.local=subject.species.local;
        }
        // Only the main field camera supplies its terrain datum. A separate
        // botanical stop or studio shot may use another coordinate system.
        if (Number.isFinite(baseElevation)) {
          const {x,y,z}=subject.center;
          record.gamePoint={x:Math.round(x),z:Math.round(z),elevation:Math.round(y+baseElevation)};
        }
        ratings.set(record,rating);
        result.set(id,record);
      }
    }
  } finally {
    if (changed) redraw();
  }
  return [...result.values()];
}

// Rank by distance from the aiming circle, with a small preference for a
// larger subject and the same individual. The shutter can still record a flock.
export function viewfinderCandidates(subjects, camera, frame, preferred) {
  const candidates = [];
  for (const subject of subjects) {
    const area = photoRegion(subject,camera,frame);
    if (!area || Math.max(area.rx,area.ry) < .006) continue;
    // A whole tree has a much wider silhouette than its visitor. Let
    // the bird take the brackets first when the two share the reticle.
    const plant=subject.backgroundPlant ? .24 : 0;
    const score = plant + Math.hypot(area.x-.5,area.y-.5) - Math.min(.15,area.ry) -
      (preferred && subjectIdentity(subject) === preferred ? .2 : 0);
    candidates.push({subject,area,score});
  }
  return candidates.sort((a,b)=>a.score-b.score);
}

// A projected point can belong to a bird hidden behind a hill or a reed.
// Compare real visible pixels just as we do on capture. Limit redraws when
// scanning, and let an obscured foreground candidate give way to the next.
export function inspectFrame({candidates, camera, frame, source, redraw, skip = 0, head}) {
  for (const {subject,area} of candidates.slice(skip,skip+2)) {
    const preview = {head:head && photoRegion(head,camera,frame)};
    const copy = {
      width:Math.round((frame.x+frame.width)*source.width)-Math.round(frame.x*source.width),
      height:Math.round((frame.y+frame.height)*source.height)-Math.round(frame.y*source.height),
    };
    const ready = identifySubjects({subjects:[subject], camera, frame, source, copy, redraw, locate:()=>null, preview}).length>0;
    if (preview.bounds) return {subject,area,ready,bounds:preview.bounds,coverage:preview.coverage,clearHead:preview.clearHead};
  }
  return null;
}
