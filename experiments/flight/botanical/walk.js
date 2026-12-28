import { loadPlantGeometry } from '../js/plant-geometry.js';
import * as THREE from '../vendor/three.module.js';
import { createWorld } from '../js/world.js';
import { SoftwareRenderer } from '../js/software-renderer.js';
import { makeHike, HIKE } from '../js/expedition-route.js';
import { makeTrailSurface, makeTrailFootprint } from '../js/trail-surface.js';
import { plants, plantSubject } from './plants.js';
import { identifySubjects } from '../js/photo-wildlife.js';
import { species, photoReward } from '../js/nature-guide.js';
import { paintPlate } from '../js/avifauna/journal.js';
import { encodePhoto, notebookIds, savePhoto } from '../js/photo-storage.js';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scene = new THREE.Scene();
const specimens = new THREE.Group();
specimens.name = 'Botanical specimens';
scene.add(specimens, new THREE.HemisphereLight(0xdce9ee, 0x837952, 1.7));
const sun = new THREE.DirectionalLight(0xffe4bf, 1.8);
sun.position.set(-5, 7, -4);
scene.add(sun);
scene.fog = new THREE.FogExp2(0xb4c3be, .00009);
const camera = new THREE.PerspectiveCamera(49, 1, .08, 65000);
const material = new THREE.MeshStandardMaterial({ vertexColors:true, flatShading:true, side:THREE.DoubleSide, roughness:1 });
const clamp = THREE.MathUtils.clamp;
let world, hike, renderer, stops, onTrail, current = 0, along = 0, journey = null;
let yaw = 0, tilt = .19, zoom = 1, elapsed = 0, last = 0, dirty = true, drag;
const target = new THREE.Vector3(), eye = new THREE.Vector3();

function site(plant) {
  const p = hike.at(plant.metres), ahead = hike.at(plant.metres + 1);
  const bearing = Math.atan2(ahead.x-p.x, ahead.z-p.z);
  let best;
  for (const side of [1,-1]) for (const offset of [1.5, 2.2, 3, 4.2, 5.8, 7.5]) {
    const x = p.x + side * offset * Math.cos(bearing), z = p.z - side * offset * Math.sin(bearing);
    if (world.sampleWater(x,z) || onTrail(x,z)) continue;
    const y = world.sampleHeight(x,z);
    const slope = Math.hypot(world.sampleHeight(x+.4,z)-world.sampleHeight(x-.4,z), world.sampleHeight(x,z+.4)-world.sampleHeight(x,z-.4));
    const cost = slope + Math.abs(y-world.sampleBase(x,z))*4 + offset*.014;
    if (!best || cost < best.cost) best = {x,y,z,cost};
  }
  if (!best) throw new Error('No dry site for ' + plant.name);
  return {...plant,...best, angle:Math.atan2(p.x-best.x,p.z-best.z)};
}

// Ground-hugging colonies follow the local tangent so their outer leaves stay above the turf.
function setRoot(mesh,x,z,short) {
  mesh.position.set(x, world.sampleHeight(x,z)+(short ? .003 : 0), z);
  if (short) {
    const d=.08;
    const normal=new THREE.Vector3(world.sampleHeight(x-d,z)-world.sampleHeight(x+d,z),
      2*d, world.sampleHeight(x,z-d)-world.sampleHeight(x,z+d)).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
  }
}
function prepare(stop) {
  if (!stop.loading) stop.loading = loadPlantGeometry(new URL('../../../examples/plants/'+stop.id+'/model.glb',import.meta.url)).then(geometry => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = stop.name;
    const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
    setRoot(mesh,stop.x,stop.z,size.y<.25);
    mesh.visible = false;
    specimens.add(mesh);
    stop.mesh = mesh;
    stop.centre = mesh.localToWorld(mesh.geometry.boundingBox.getCenter(new THREE.Vector3()));
    stop.height = size.y;
    stop.span = Math.max(size.x, size.z);
    dirty = true;
  }).catch(err => { stop.loading = null; throw err; });
  return stop.loading;
}

// Neighbouring plants form mixed stands beside each stop. Clones share the source geometry.
function plantStand(stop,i) {
  if (stop.stand) return;
  stop.stand = new THREE.Group();
  specimens.add(stop.stand);
  for (const [step,side,back] of [[1,-1.45,1.7],[-1,2.2,2.6],[0,.85,3.2]]) {
    const neighbour = stops[clamp(i+step,0,stops.length-1)];
    const x=stop.x+Math.cos(stop.angle)*side-Math.sin(stop.angle)*back;
    const z=stop.z-Math.sin(stop.angle)*side-Math.cos(stop.angle)*back;
    if (world.sampleWater(x,z) || onTrail(x,z)) continue;
    prepare(neighbour).then(()=>{
      const copy=neighbour.mesh.clone();
      setRoot(copy,x,z,neighbour.height<.25);
      copy.rotateY(side*2.3); copy.scale.setScalar(.82);
      copy.visible=true;
      stop.stand.add(copy); dirty=true;
    }).catch(()=>{});
  }
}
const index = $('index');
function setProgress(metres) {
  const value = Math.round(metres);
  $('progress').setAttribute('aria-valuenow', value);
  $('progress').firstElementChild.style.transform = 'scaleX(' + metres/1000 + ')';
}
const entryFor=stop=>species.get('plant:'+stop.id);
const stopLabel=stop=>stop.recorded?stop.name:entryFor(stop).title;
function describe() {
  const stop = stops[current];
  $('location').textContent = 'Toreadora — Unidas  ·  ' + Math.round(along) + ' m  ·  ' + (current+1) + ' / ' + stops.length;
  $('name').textContent = stopLabel(stop);
  $('mark').textContent = stop.recorded?stop.mark:'Photograph this plant to learn its name and field marks.';
  $('record').textContent = stop.recorded?'Take another photo':'Photograph plant';
  index.options[current].textContent=(current+1)+'. '+stopLabel(stop);
  index.value = String(current);
  $('prev').disabled = current === 0;
  $('next').disabled = current === stops.length-1;
  $('walk').textContent = current === stops.length-1 ? 'Walk back' : 'Walk to next plant';
  $('lens').hidden = false;
  setProgress(along);
}
async function visit(i) {
  current = clamp(i,0,stops.length-1);
  const stop = stops[current];
  journey = null;
  along = stop.metres;
  yaw = stop.angle; tilt = .19; zoom = 1;
  describe();
  $('record-tools').hidden = false;
  $('record').disabled = true;
  $('record-status').textContent = '';
  $('plant-reveal').hidden=true;
  $('open-notebook').hidden = !stop.recorded;
  $('open-notebook').dataset.photo=stop.photoId??'';
  $('open-notebook').href = '../index.html?notebook=' + encodeURIComponent(plantSubject(stop.id).id);
  dirty = true;
  try {
    await prepare(stop);
    if (stops[current] !== stop || journey) return;
    dirty = true;
    if (stop.height<.26) tilt=.68;
    plantStand(stop,current);
    $('record').disabled = Boolean(stop.saving);
    const next = stops[current+1];
    if (next) prepare(next).catch(()=>{});
  } catch (error) {
    if (stops[current] === stop) $('mark').textContent = 'This model could not load. Select it again to retry.';
    console.error(error);
  }
}
function inspectPose() {
  const stop = stops[current];
  target.copy(stop.centre || eye.set(stop.x,stop.y+.4,stop.z));
  const span = Math.max((stop.height || 1)*1.20, (stop.span || 1)/Math.min(1.6,camera.aspect)*1.02);
  const radius = Math.max(.15, span*1.55)*zoom;
  // Look just below centre, keeping the specimen above the field note.
  target.y -= (stop.height || 1)*.095;
  eye.set(Math.sin(yaw)*Math.cos(tilt), Math.sin(tilt), Math.cos(yaw)*Math.cos(tilt)).multiplyScalar(radius).add(target);
  eye.y = Math.max(eye.y, world.sampleHeight(eye.x,eye.z)+Math.min(.22,radius*.22));
  camera.position.copy(eye);
  camera.lookAt(target);
  camera.near = clamp(radius*.06,.015,.4);
}
function trailPose() {
  const p = hike.at(along), q = hike.at(clamp(along+3*journey.direction,0,1000));
  camera.position.set(p.x,world.sampleHeight(p.x,p.z)+1.58,p.z);
  camera.lookAt(q.x,world.sampleHeight(q.x,q.z)+1.54,q.z);
  camera.near = .18;
}
function draw(force=false) {
  if (journey) trailPose(); else inspectPose();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  for (const stop of stops) if (stop.mesh) {
    // Only nearby, legible specimens incur face work in the CPU renderer.
    const radius = renderer.isSoftwareRenderer ? Math.max(2,stop.height*8) : 85;
    if (stop.stand) stop.stand.visible = camera.position.distanceTo(stop.mesh.position)<(renderer.isSoftwareRenderer?7:35);
    stop.mesh.visible = (!journey && stop===stops[current]) || camera.position.distanceTo(stop.mesh.position)<radius;
  }
  world.update(0,elapsed,camera,reduced.matches);
  renderer.render(scene,camera,force);
}
function frame(time) {
  const dt = last ? Math.min(.18,(time-last)/1000) : 0;
  last = time; elapsed += dt;
  if (journey && !journey.paused) {
    const end = stops[journey.to].metres;
    along += journey.direction * Math.min(Math.abs(end-along),dt*5.2);
    if (Math.abs(end-along)<.01) visit(journey.to);
    else {
      setProgress(along);
      $('location').textContent = 'Toreadora — Unidas  ·  ' + Math.round(along) + ' m';
    }
    dirty = true;
  }
  if (dirty || (!renderer.isSoftwareRenderer && !reduced.matches)) {
    draw();
    dirty = false;
  }
  requestAnimationFrame(frame);
}

function walk() {
  if (journey) {
    journey.paused = !journey.paused;
    $('walk').textContent = journey.paused ? 'Resume walk' : 'Pause walk';
    return;
  }
  const to = current === stops.length-1 ? current-1 : current+1;
  if (reduced.matches) { visit(to); return; }
  journey = {to, direction:Math.sign(to-current),paused:false};
  prepare(stops[to]).catch(()=>{});
  $('name').textContent = 'Walking to ' + stopLabel(stops[to]);
  $('mark').textContent = 'Follow Ruta 1 to the next specimen.';
  $('walk').textContent = 'Pause walk';
  $('lens').hidden = true;
  $('record-tools').hidden = true;
  dirty = true;
}
function magnify(factor) { zoom = clamp(zoom*factor,.4,3.2); dirty = true; }
async function recordPlant() {
  const stop = stops[current];
  if (journey || !stop.mesh || stop.saving) return;
  stop.saving = true;
  $('plant-reveal').hidden=true;
  $('record').disabled = true;
  $('record-status').textContent = 'Saving photograph…';
  const isCurrent = () => stops[current] === stop && !journey;
  try {
    draw(true);
    const source = renderer.domElement, copy = document.createElement('canvas');
    copy.width = source.width; copy.height = source.height;
    copy.getContext('2d').drawImage(source, 0, 0);
    const place = 'Ruta 1 · ' + stop.metres + ' m';
    const subjects = identifySubjects({
      subjects: [{ species: plantSubject(stop.id), origin: 'Botanical Walk', place,
        objects: [stop.mesh], center: stop.centre, radius: stop.mesh.geometry.boundingSphere.radius }],
      camera, frame: { x: 0, y: 0, width: 1, height: 1 }, source, copy,
      redraw: () => renderer.render(scene, camera, true),
    });
    if (!subjects.length) {
      $('record-status').textContent = 'Move closer or turn the plant into view.';
      return;
    }
    const takenAt = Date.now(), magnification = 1 / zoom;
    const images = await encodePhoto(copy);
    const {added,known,photoId}=await savePhoto({ ...images, subjects, place, takenAt, zoom: magnification,
      fileName: 'Cajas-' + stop.id + '-' + takenAt + '.png' });
    stop.recorded=true;stop.photoId=photoId;
    index.options[stops.indexOf(stop)].textContent=(stops.indexOf(stop)+1)+'. '+stop.name;
    if (isCurrent()) {
      describe();
      $('open-notebook').hidden=false;
      $('open-notebook').dataset.photo=photoId;
      const entry=entryFor(stop),reward=photoReward(added,known);
      $('record-status').textContent=reward.message||'Photograph saved.';
      if (reward.finds.includes(entry.id)) {
        await Promise.all(['ink','color'].map(layer=>paintPlate($('plant-'+layer),entry,layer==='ink'?'silhouette':'recorded')));
        if (isCurrent()) $('plant-reveal').hidden=false;
      }
    }
  } catch (error) {
    if (isCurrent()) $('record-status').textContent = error.name === 'GalleryFullError'
      ? 'Gallery full. Open the expedition gallery to make room.'
      : 'Could not save. Check browser storage and try again.';
  } finally {
    stop.saving = false;
    if (isCurrent()) $('record').disabled = false;
  }
}
function controls() {
  const canvas = renderer.domElement;
  $('prev').onclick = () => visit(current-1);
  $('next').onclick = () => visit(current+1);
  $('walk').onclick = walk;
  index.onchange = () => visit(Number(index.value));
  $('in').onclick = () => magnify(.8);
  $('out').onclick = () => magnify(1.25);
  $('record').onclick = recordPlant;
  $('photo').onclick = () => {
    draw(true);
    canvas.toBlob(blob => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'cajas-' + (journey ? 'ruta-1' : stops[current].id) + '.png';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    });
  };
  canvas.onpointerdown = e => {
    if (journey) return;
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drag || e.pointerId!==drag.id) return;
    yaw -= (e.clientX-drag.x)*.009;
    tilt = clamp(tilt+(e.clientY-drag.y)*.007,-.08,1.36);
    drag.x=e.clientX; drag.y=e.clientY; dirty=true;
  };
  canvas.onlostpointercapture = ()=>{drag=null;};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    if (!journey) magnify(Math.exp(clamp(e.deltaY,-100,100)*.003));
  },{passive:false});
  canvas.onkeydown = e=>{
    if (journey) return;
    switch (e.key) {
      case 'ArrowLeft': yaw-=.14; break;
      case 'ArrowRight': yaw+=.14; break;
      case 'ArrowUp': tilt=clamp(tilt+.1,-.08,1.36); break;
      case 'ArrowDown': tilt=clamp(tilt-.1,-.08,1.36); break;
      case '+': case '=': magnify(.8); break;
      case '-': magnify(1.25); break;
      default:return;
    }
    e.preventDefault(); dirty=true;
  };
}
async function start() {
  try {
    renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance', failIfMajorPerformanceCaveat:true});
  } catch {
    renderer = new SoftwareRenderer();
  }
  const canvas = renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Botanical landscape. Use arrow keys to orbit the selected plant.');
  $('landscape').append(canvas);
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.4));
    renderer.setSize(innerWidth,innerHeight);
    camera.aspect=innerWidth/innerHeight; dirty=true;
  }
  resize(); addEventListener('resize',resize);
  const routes = await fetch(new URL('../data/routes.json',import.meta.url)).then(r=>r.json());
  hike = makeHike(routes);
  world = await createWorld(scene,{trailData:routes,withPlantTextures:!renderer.isSoftwareRenderer});
  world.setQuality('low');
  world.setAtmosphere('day');
  if (!renderer.isSoftwareRenderer) scene.add(makeTrailSurface(routes.etapa.filter(r=>r.id===HIKE.routeId),world));
  renderer.setWorld?.(world);
  onTrail = makeTrailFootprint([...routes.etapa,...routes.network],.18);
  stops = plants.map(site);
  const known=await notebookIds().catch(()=>new Set());
  for (const [i,stop] of stops.entries()) {
    stop.recorded=known.has(entryFor(stop).id);
    index.add(new Option((i+1)+'. '+stopLabel(stop),String(i)));
  }
  controls(); index.disabled=false;
  const requested = new URL(location.href).searchParams.get('plant');
  await visit(Math.max(0,stops.findIndex(s=>s.id===requested)));
  document.querySelector('nav').hidden=false;
  requestAnimationFrame(frame);
}
start().catch(error=>{
  $('name').textContent='The trail could not open';
  $('mark').textContent=error.message;
  console.error(error);
});
