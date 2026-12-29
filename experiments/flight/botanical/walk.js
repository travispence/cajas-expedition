import { frameTissue, lensSettings, pickTissue, stepLens } from './focus.js';
import { puyaFleece } from '../js/optical-puya.js';
import { inspectionCache, specimenSurface, studyLift, studyFlower, opticalBark } from '../js/optical-plants.js';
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
const sky=new THREE.HemisphereLight(0xdce9ee,0xab987a,1.7);
scene.add(specimens,sky);
const sun = new THREE.DirectionalLight(0xffe4bf, 1.8);
const sunDirection=new THREE.Vector3(-5,7,-4).normalize();
sun.position.copy(sunDirection).multiplyScalar(10);
scene.add(sun.target);
scene.add(sun);
scene.fog = new THREE.FogExp2(0xb4c3be, .00009);
const camera = new THREE.PerspectiveCamera(49, 1, .08, 65000);
const material = new THREE.MeshStandardMaterial({ vertexColors:true, flatShading:true, side:THREE.DoubleSide, roughness:1 });
const detailMaterial=specimenSurface(),puyaMaterial=puyaFleece(specimenSurface(false));
const closePlants=inspectionCache({onReady:()=>{dirty=true;}});
const clamp = THREE.MathUtils.clamp;
let world, hike, renderer, stops, onTrail, current = 0, along = 0, journey = null;
let yaw = 0, tilt = .19, zoom = 1, elapsed = 0, last = 0, dirty = true, drag;
const target = new THREE.Vector3(), eye = new THREE.Vector3(), bloom = new THREE.Vector3();
const flowerCentre=new THREE.Vector3();
let focused=null,manual=false,magnification=1;
function clearFocus(){focused=null;manual=false;}
const study={kind:'botanical',target,radius:0};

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
    stop.original = geometry;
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
      copy.geometry=neighbour.original;
      copy.material=material;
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
  // The solitary butterwort corolla opens west, away from the path.
  yaw = studyFlower[stop.id]?.yaw ?? stop.angle; tilt = .19; zoom = 1; clearFocus();drag=null;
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
    if(!renderer.isSoftwareRenderer)closePlants.request(stop.id);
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
  const focus=studyFlower[stop.id];
  const optics=lensSettings(zoom,focus?.power);
  const radius = Math.max(.15, span*1.55)*optics.distance;
  camera.zoom=optics.lens;
  magnification=Math.round(optics.magnification*1e4)/1e4;
  const label=Number(magnification.toFixed(magnification<1?2:1))+'×';
  if($('power').textContent!==label){
    $('power').textContent=label;
    $('whole').setAttribute('aria-label',label+' · Reset zoom and focus');
  }
  // Leave room for the field note, rising towards the inflorescence as
  // the observer gets closer. Distance and origin are always canonical.
  target.y += (stop.height || 1)*studyLift(stop.id,zoom);
  flowerCentre.copy(stop.centre??target);
  if(focus&&stop.mesh){
    // The flower overhangs the plant. A vertical pan alone misses it
    // after setting the specimen on the sloping ground.
    const t=clamp((1-zoom)/.44,0,1);
    stop.mesh.localToWorld(bloom.fromArray(focus.point));
    flowerCentre.copy(stop.centre).lerp(bloom,t*t*(3-2*t));
    bloom.y-=focus.drop;
    target.lerp(bloom,t*t*(3-2*t));
  }
  let bearing=yaw,elevation=tilt;
  if(focused){
    // The tap is explicit. The automatic transition begins only beyond
    // the original close view and eases into a surface instead of air.
    const t=manual?clamp((1-zoom)/.36,0,1):clamp((.4-zoom)/.21,0,1);
    const s=t*t*(3-2*t);
    const q=focused.point;
    bearing+=s*focused.yaw;
    elevation+=s*focused.tilt;
    flowerCentre.lerp(q,s);
    bloom.copy(q);
    // Leave the lower field note clear, especially in portrait.
    bloom.y-=Math.min(.4*radius,.14*radius/camera.zoom);
    target.lerp(bloom,s);
  }
  elevation=clamp(elevation,-.12,1.47);
  eye.set(Math.sin(bearing)*Math.cos(elevation),Math.sin(elevation),Math.cos(bearing)*Math.cos(elevation)).multiplyScalar(radius).add(target);
  eye.y = Math.max(eye.y, world.sampleHeight(eye.x,eye.z)+Math.min(.22,radius*.22));
  camera.position.copy(eye);
  camera.lookAt(target);
  camera.near = clamp(radius*.06,.015,.4);
}
function trailPose() {
  camera.zoom=1;
  const p = hike.at(along), q = hike.at(clamp(along+3*journey.direction,0,1000));
  camera.position.set(p.x,world.sampleHeight(p.x,p.z)+1.58,p.z);
  camera.lookAt(q.x,world.sampleHeight(q.x,q.z)+1.54,q.z);
  camera.near = .18;
}
// The trail normally uses the low scenery preset. During a stopped
// examination fit just one shadow camera around the specimen. The plant
// and its neighbours are static. Refresh on a new bake or a new stop,
// never on each orbit or shutter visibility test.
let shadowPlant,shadowForm,shadowCount;
function contactLight(stop){
  if(renderer.isSoftwareRenderer)return;
  const m=stop.mesh;
  if(journey||!m){
    sun.shadow.intensity=0;
    return;
  }
  const n=stop.stand?.children.length;
  sun.shadow.intensity=.74;
  if(shadowPlant===m&&shadowForm===m.geometry&&n===shadowCount)return;
  shadowPlant=m;shadowForm=m.geometry;shadowCount=n;
  const span=Math.max(.085,stop.span,stop.height);
  const extent=span*.94,h=3.2*span;
  sun.position.copy(stop.centre).addScaledVector(sunDirection,h);
  sun.target.position.copy(stop.centre);
  const ortho=sun.shadow.camera;
  ortho.left=ortho.bottom=-extent;
  ortho.right=ortho.top=extent;
  ortho.near=.25*h;ortho.far=h*1.8;
  ortho.updateProjectionMatrix();
  sun.shadow.normalBias=Math.max(.00018,.00083*span);
  sun.shadow.bias=-.00013;
  sun.shadow.needsUpdate=true;
  for(const s of stops)if(s.mesh){
    s.mesh.castShadow=s===stop;
    s.mesh.receiveShadow=true;
    for(const c of s.stand?.children??[])c.castShadow=s===stop;
  }
}
function draw(force=false) {
  if (journey) trailPose(); else inspectPose();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  for (const stop of stops) if (stop.mesh) {
    // Promote only this plant. Neighbour copies and software previews
    // retain the compact walk geometry and the same identity.
    const detailed=!journey && stop===stops[current] && !renderer.isSoftwareRenderer &&
      closePlants.request(stop.id);
    stop.mesh.geometry=detailed||stop.original;
    stop.mesh.material=!detailed?material:detailed.attributes.puyaSurface?puyaMaterial:detailMaterial;
    // Only nearby, legible specimens incur face work in the CPU renderer.
    const radius = renderer.isSoftwareRenderer ? Math.max(2,stop.height*8) : 85;
    if (stop.stand) stop.stand.visible = camera.position.distanceTo(stop.mesh.position)<(renderer.isSoftwareRenderer?7:35);
    stop.mesh.visible = (!journey && stop===stops[current]) || camera.position.distanceTo(stop.mesh.position)<radius;
  }
  const stop=stops[current];
  contactLight(stop);
  const close=!journey&&stop.centre;
  if(close){study.radius=clamp(.36+.34*stop.span,.42,.77);study.plant=stop;}
  world.update(0,elapsed,camera,reduced.matches,journey?0:1,null,close?study:null);
  // The sky side of a deep corolla is often in its own shadow. A broad
  // diffuse fill retains the shape of the inner florets against a bright sky.
  sky.intensity=close&&stop.height<1.8?2.7:1.7;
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
function lockOn(point){
  if(!point)return;
  const axis=camera.position.clone().sub(point).normalize();
  const delta=Math.atan2(axis.x,axis.z)-yaw;
  focused={point,yaw:Math.atan2(Math.sin(delta),Math.cos(delta)),tilt:Math.asin(axis.y)-tilt};
}
function magnify(factor,stepped=true) {
  if(journey)return;
  const stop=stops[current];
  const next=stepLens(zoom,factor,studyFlower[stop.id]?.power,stepped);
  if(next<.4&&!focused&&stop.mesh)lockOn(frameTissue(stop.mesh,camera));
  if(next>=(manual?1:.4))clearFocus();
  zoom=next;
  dirty=true;
}
function resetLens(){
  if(journey)return;
  clearFocus();zoom=1;dirty=true;
}
function pointLens(x=0,y=0){
  if(journey)return;
  const pick=pickTissue(stops[current].mesh,camera,x,y);
  if(!pick)return;
  lockOn(pick); manual=true;
  zoom=Math.min(zoom,.64); dirty=true;
}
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
        // The flower in a macro may be in view even when the woody base
        // is outside the crop. The shutter still tests actual visible pixels.
        objects: [stop.mesh], center: flowerCentre,
        radius: stop.original.boundingSphere.radius }],
      camera, frame: { x: 0, y: 0, width: 1, height: 1 }, source, copy,
      redraw: () => renderer.render(scene, camera, true),
    });
    if (!subjects.length) {
      $('record-status').textContent = 'Move closer or turn the plant into view.';
      return;
    }
    const takenAt = Date.now();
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
  $('whole').onclick = resetLens;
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
    if(!e.isPrimary||e.button!==0){drag=null;return;}
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drag || e.pointerId!==drag.id) return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    drag.moved=true;
    yaw -= (e.clientX-drag.x)*.009;
    tilt = clamp(tilt+(e.clientY-drag.y)*.007,-.08,1.36);
    drag.x=e.clientX; drag.y=e.clientY; dirty=true;
  };
  canvas.onpointerup=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(!drag.moved){
      const r=canvas.getBoundingClientRect();
      pointLens((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
    }
    drag=null;
  };
  canvas.onlostpointercapture = canvas.onpointercancel = ()=>{drag=null;};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    if (!journey) magnify(Math.exp(clamp(e.deltaY,-100,100)*.003),false);
  },{passive:false});
  canvas.onkeydown = e=>{
    if (journey) return;
    switch (e.key) {
      case 'Home': resetLens(); break;
      case 'Enter': pointLens(); break;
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
  if(!renderer.isSoftwareRenderer){
    renderer.shadowMap.type=THREE.PCFShadowMap;
    renderer.shadowMap.enabled=true;
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.autoUpdate=false;
  }
  const canvas = renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Botanical landscape. Tap a detail to focus. Use arrow keys to orbit, plus or minus to zoom, Enter to focus the centre and Home to reset the lens.');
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
  if(world.barkMaps)opticalBark(detailMaterial,world.barkMaps);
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
