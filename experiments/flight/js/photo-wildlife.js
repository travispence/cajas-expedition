import { Vector3 } from '../vendor/three.module.js';
import { plantSubject } from '../botanical/plants.js';
import { speciesCard } from './birds.js';
import { tealActions } from './lagoon-wildlife.js';

// Only subjects rendered in the scene can appear on a notebook page.
export function* fieldSubjects({ lagoon, wildlife, fauna, flora, camera, nearby = [] }) {
  yield* nearby;
  for (const duck of lagoon.photoTargets()) {
    yield { ...duck, species: speciesCard('teal'), activity: duck.activity ?? tealActions[duck.state] ?? 'On the lake', origin: 'Field' };
  }
  if (wildlife?.enabled) {
    for (const bird of wildlife.targets(camera.position)) {
      if (!bird.model.group.visible) continue;
      const { species, activity } = wildlife.describe(bird);
      const radius = bird.isSoarer ? 1.8 : Math.max(bird.sp.halfSpan, bird.sp.length);
      yield { animal:bird, species, activity, origin: bird.source === 'lab' ? 'Wildlife Lab' : 'Field', objects: [bird.model.group], radius,
        center: new Vector3(bird.x, bird.y + (bird.model.restBodyY || 0), bird.z) };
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
}

function photoRegion(subject, camera, frame) {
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

function visibleSubject(before, after, w, h, area) {
  const left = Math.max(0, Math.floor((area.x - area.rx) * w)), right = Math.min(w, Math.ceil((area.x + area.rx) * w));
  const top = Math.max(0, Math.floor((area.y - area.ry) * h)), bottom = Math.min(h, Math.ceil((area.y + area.ry) * h));
  let xMin = w, xMax = -1, yMin = h, yMax = -1, pixels = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = (y * w + x) * 4;
      if (Math.max(Math.abs(before[i] - after[i]), Math.abs(before[i+1] - after[i+1]), Math.abs(before[i+2] - after[i+2])) < 12) continue;
      xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); pixels++;
    }
  }
  return pixels >= 18 && Math.max(xMax-xMin+1, yMax-yMin+1) >= Math.max(w,h) * .05;
}

function hideSubject(subject) {
  if (subject.hide) return subject.hide();
  const visible = subject.objects.filter(object => object.visible);
  if (!visible.length) return null;
  for (const object of visible) object.visible = false;
  return () => { for (const object of visible) object.visible = true; };
}

// Compare the photograph with the frozen scene while one subject is hidden.
export function identifySubjects({ subjects, camera, frame, source, copy, redraw, locate, preferred }) {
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
    const ordered = preferred ? [...subjects].sort((a,b)=>Number(b.animal===preferred)-Number(a.animal===preferred)) : subjects;
    for (const subject of ordered) {
      if (result.has(subject.species.id)) continue;
      const area = photoRegion(subject, camera, frame);
      if (!area || Math.max(area.rx * w, area.ry * h) * 2 < Math.max(w,h) * .05) continue;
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
      if (visibleSubject(before, after, w, h, area)) {
        const { id, name, latin } = subject.species;
        result.set(id, { speciesId: id, name, latin, activity: subject.activity, place: subject.place ?? locate(subject.center), origin: subject.origin });
      }
    }
  } finally {
    if (changed) redraw();
  }
  return [...result.values()];
}
