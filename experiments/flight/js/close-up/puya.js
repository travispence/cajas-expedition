import * as THREE from '../../vendor/three.module.js';
import { createBird, speciesCard } from '../birds.js';
import { plantSubject } from '../../botanical/plants.js';
import { loadPlantGeometry } from '../plant-geometry.js';
import { floweringSpike,attachPuya,puyaFleece } from '../optical-puya.js';
import { fitVisitor } from './cajas-visitor.mjs';
import { backdrop } from './backdrop.mjs';
import { letters, lastFrame, plan, rate, sample, specimen, visits, tolerance } from './watch.mjs';
import { photoFailure } from './encounters.js';

const moments = [0,72,112,166,198,221,234,249,260,300];
const seeds = [2611,7319];

export function routeFor(spec,refill) {
  if(refill==null)return plan(spec);
  const index=spec.seed===2611?2:0;
  return plan({sites:spec.sites.map((s,i)=>i===index?{...s,refill:refill/100}:s)});
}

export async function loadSpike(seed,refill,optical=true) {
  const base = './puya-'+seed;
  const [geometry, data] = await Promise.all([
    optical?loadPlantGeometry(floweringSpike(seed)).then(attachPuya)
      .catch(()=>loadPlantGeometry(new URL(base+'.glb',import.meta.url))):
      loadPlantGeometry(new URL(base+'.glb',import.meta.url)),
    fetch(new URL(base+'.json',import.meta.url)).then(r=>r.json()),
  ]);
  if(data.seed!==seed || data.version!==1 || data.units!=='m' || data.up!=='+Y')throw Error('Wrong flower coordinates');
  geometry.computeVertexNormals();
  const spec=specimen(seed,data.flowers);
  // The game's metaltail is shorter-billed than Taller's visitor. Choose
  // a profile per flower, including a low angle under the second plant's wool.
  const compact=seed===2611 ? [[30,0],[-21,9],[5,0]] : [[-15,-20],[19,0],[-15,-20]];
  // The petal tube is now closed around the original target. Move the
  // lens a little towards the axis to see between the rim and anthers.
  const full=seed===2611 ? [[22,5],[-17,12],[20,25]] : [[-42,-16],[17,9],[2,6]];
  const angles=geometry.attributes.puyaSurface ? full : compact;
  spec.sites.forEach((site,i)=>{site.close=angles[i];});
  return { geometry, optical:!!geometry.attributes.puyaSurface, spec, route:routeFor(spec,refill) };
}

export function clearBill(visitor, plant, camera, state) {
  const tip=visitor.billWorld();
  const mouth=new THREE.Vector3(...state.mouths[state.nearest]);
  if(tip.distanceTo(mouth)>tolerance+1e-6) return false;
  const p=tip.clone().project(camera);
  if(Math.abs(p.x)>.96 || Math.abs(p.y)>.96 || Math.abs(p.z)>1)return false;
  // Exclude just the 2 mm contact region, where the lip itself intersects
  // the bill. A wing or a bract between that region and the lens blocks it.
  const ray=new THREE.Raycaster(tip,camera.getWorldDirection(new THREE.Vector3()).negate(),tolerance,2);
  return !ray.intersectObjects([plant,visitor.root],true).length;
}

function lens(canvas) {
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.05,6);
  const scene=new THREE.Scene(), stalk=new THREE.Group();
  const visitor=fitVisitor(createBird('metaltail'));
  const sun=new THREE.DirectionalLight(0xfff3cf,2.05);
  sun.position.set(-1.8,3.2,2.4);
  const rim=new THREE.DirectionalLight(0xfff5df,2.5);
  rim.position.set(2,1,-1.5);
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true});
  puyaFleece(material);
  const plant=new THREE.Mesh(new THREE.BufferGeometry(),material);
  stalk.add(plant);
  scene.add(stalk,visitor.root,sun,rim,new THREE.HemisphereLight(0xe8f8ff,0xd9c598,2.15));
  const context=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
  const renderer=context && new THREE.WebGLRenderer({canvas,context});
  const software=renderer?null:illustrator(canvas,camera);
  let sky, aspect, spec;
  function resize(w,h) {
    aspect=w/h;
    if(renderer)renderer.setSize(w,h,false);
    else {canvas.width=w;canvas.height=h;}
    sky=backdrop(w,h);
    if(renderer){
      scene.background?.dispose();
      scene.background=new THREE.CanvasTexture(sky);
      scene.background.colorSpace=THREE.SRGBColorSpace;
    }
  }
  function show(spike) {
    spec=spike.spec;
    plant.geometry.dispose();
    plant.geometry=spike.geometry;
    if(material.flatShading===spike.optical){material.flatShading=!spike.optical;material.needsUpdate=true;}
    plant.rotation.y=spec.rotation;
    stalk.rotation.z=0;
    software?.bake(plant);
  }
  function draw(state,round) {
    if(!sky)return;
    const zoom=state.focus, target=state.mouths[round.target];
    const height=Math.max(.46,.685/aspect)*(1-.62*zoom);
    const x=.012*(1-zoom)+(target[0]+Math.sin(state.direction)*.049)*zoom;
    const y=1.221*(1-zoom)+(target[1]-.013)*zoom;
    camera.left=x-height*aspect/2;
    camera.right=x+height*aspect/2;
    camera.top=y+height/2;
    camera.bottom=y-height/2;
    camera.updateProjectionMatrix();
    stalk.rotation.z=state.bend;
    visitor.pose(state);
    if(renderer){
      const [yaw,pitch]=spec.sites[round.target].close;
      const rad=zoom*Math.PI/180;
      camera.rotation.set(-pitch*rad,yaw*rad,0,'YXZ');
      const pivot=new THREE.Vector3(...target);
      camera.position.set(0,0,3).sub(pivot).applyQuaternion(camera.quaternion).add(pivot);
      renderer.render(scene,camera);
    }else software.draw(sky,stalk,visitor.root);
  }
  return {
    resize, show, draw,
    clear:state=>software || clearBill(visitor,plant,camera,state),
    software:!!software,
    dispose(){
      scene.background?.dispose();
      plant.geometry.dispose();
      material.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}

export async function create(ui) {
  const {canvas,button,signal,actions,transport,feedback,record}=ui;
  const previous=ui.load();
  const progress=seeds.map((_,i)=>Number.isInteger(previous?.counts?.[i])?
    Math.min(visits,Math.max(previous.counts[i],0)):0);
  let trial=ui.workshop;
  let plant=trial?seeds.indexOf(trial.seed):previous?.plant===1?1:0;
  const view=lens(canvas);
  let spike;
  try{spike=await loadSpike(seeds[plant],trial?.refill,!view.software);}
  catch(error){view.dispose();throw error;}
  if(signal.aborted){spike.geometry.dispose();view.dispose();return {};}
  view.show(spike);
  let paused=true, time=0, current, round, index, pending=false, contact=false, hover=false;
  const urls=[];
  const caption=document.createElement('span');
  caption.className='close-caption';
  ui.frame.append(caption);
  const shutter=button('Take photo',capture,actions,true);
  const replay=button('Replay visit',()=>reset(),actions);
  const other=button('Switch plant',changePlant,actions);
  const play=button('Play',()=>setPause(!paused),transport);
  const slider=document.createElement('input');
  slider.type='range';slider.min=0;slider.max=lastFrame;slider.step=1;
  slider.setAttribute('aria-label','Visit timeline');
  const clock=document.createElement('output');
  transport.append(slider,clock);
  const next=button('Next moment',()=>seek(moments.find(f=>f>current.frame)??0),transport);
  play.setAttribute('aria-keyshortcuts','Space');
  next.setAttribute('aria-keyshortcuts','N');
  shutter.setAttribute('aria-keyshortcuts','C');
  slider.oninput=()=>seek(slider.valueAsNumber);
  canvas.onclick=()=>{if(!contact)shutter.click();};
  function setPause(value){
    paused=value;
    if(!paused && time>=lastFrame)time=0;
    play.textContent=paused?'Play':'Pause';
    if(current)draw();
  }
  function draw(){
    current=sample(spike.spec,round,Math.round(time));
    view.draw(current,round);
    slider.value=current.frame;
    clock.value=current.t.toFixed(2)+' s';
    const label=current.contact!=null?'Bill at flower '+letters[current.contact]:
      current.hovering?'Hover near flower '+letters[current.nearest]:'Flying';
    slider.setAttribute('aria-valuetext',clock.value+' · '+label);
    canvas.setAttribute('aria-label','Violet-throated metaltail and woolly Puya. '+label);
    caption.hidden=!paused;
    if(paused)caption.textContent=(view.software?'Illustration · ':'')+label+' · '+Math.round(current.gap*1000)+' mm';
  }
  function seek(frame){
    if(pending)return;
    setPause(true);
    time=frame;
    draw();
  }
  function clearPair(){
    for(const url of urls.splice(0))URL.revokeObjectURL(url);
    record.replaceChildren();
  }
  function addPrint(blob,label){
    const figure=document.createElement('figure'), caption=document.createElement('figcaption');
    const image=document.createElement('img');
    image.src=URL.createObjectURL(blob);
    urls.push(image.src);
    image.alt='Hummingbird · '+label;
    caption.textContent=label;
    figure.append(image,caption);
    record.append(figure);
  }
  function block(value){
    pending=value;
    for(const control of [shutter,play,slider,next,other,replay])control.disabled=value;
  }
  function score(){
    ui.progress.textContent=(trial?index+Number(contact):progress[plant])+' / '+visits+' visits';
  }
  function reset(){
    if(pending)return;
    time=0;
    setPause(ui.reduced);
    round=spike.route[index];
    ui.study(trial || {seed:seeds[plant]});
    ui.scene.textContent=trial?'Taller · Puya '+(plant+1)+' · '+(plant?'A':'C')+' refills '+trial.refill+'%':
      'Puya '+(plant+1)+' · Visit '+(index+1)+' of '+visits;
    ui.task.textContent='Catch the touch';
    ui.hint.textContent='Watch for the first hover. When the camera moves closer, photograph the bill touching a blue-green flower.';
    feedback.textContent=ui.reduced?'Use Play or Next moment. You can keep the first hover too.':'Try keeping a hover shot for comparison.';
    other.textContent=trial?'Standard watch':'Try Puya '+(2-plant);
    contact=false;hover=false;
    shutter.textContent='Take photo';
    clearPair();score();draw();
  }
  async function changePlant(){
    if(pending)return;
    setPause(true);block(true);
    feedback.textContent='Finding the other Puya…';
    try{
      const nextPlant=trial?plant:1-plant;
      const replacement=await loadSpike(seeds[nextPlant],undefined,!view.software);
      if(signal.aborted){replacement.geometry.dispose();return;}
      spike=replacement;
      trial=null;
      plant=nextPlant;
      view.show(spike);
      index=progress[plant]%visits;
      block(false);
      reset();
      shutter.focus({preventScroll:true});
    }catch{
      if(signal.aborted)return;
      block(false);
      other.focus({preventScroll:true});
      feedback.textContent='Could not load the other Puya. Try again.';
    }
  }
  async function capture(){
    if(pending)return;
    if(contact){
      index=(index+1)%visits;
      reset();
      return;
    }
    const s=current, touching=s.contact===round.target;
    if(!touching && !s.hovering){
      feedback.textContent=s.frame<205?'Still moving. Watch for the first pause or wait until the bill reaches the flower.':
        'No contact here. Drag back to the close view and try again.';
      return;
    }
    if(s.hovering && hover){feedback.textContent='Hover kept. Wait for the second flower.';return;}
    setPause(true);
    if(touching && !view.clear(s)){
      feedback.textContent='The bill is hidden. Move the clock slightly and try again.';
      return;
    }
    block(true);
    const letter=letters[s.nearest];
    const activity=touching?'Bill contact':'Hover';
    const label=activity+' · '+letter;
    const place=(trial?'Taller '+trial.refill+'% · ':'')+'Puya '+(plant+1)+' · Visit '+(index+1)+' · '+label;
    const subjects=[{...speciesCard('metaltail'),activity:label}];
    if(touching)subjects.push({...plantSubject('puya-clava-herculis'),activity:'Metaltail at flower '+letter});
    feedback.textContent='Saving…';
    try{
      const {thumbnail}=await ui.photograph({place,subjects,zoom:1/(1-.62*s.focus)});
      if(signal.aborted)return;
      addPrint(thumbnail,label);
      if(touching){
        contact=true;
        if(hover)ui.award({kind:'puya',paired:true});
        if(!trial)progress[plant]=Math.max(progress[plant],index+1);
        const stored=trial || ui.save({counts:progress,plant});
        score();
        const last=index===visits-1;
        ui.task.textContent=last?'Five visits recorded':hover?'A pair of photos':'Bill at flower '+letter;
        ui.hint.textContent=last?'The bird visited '+spike.route.map(r=>letters[r.target]).join(' → ')+'. Try the other Puya to see how the order changes.':
          'The bird hovered by '+letters[round.hover]+' and fed at '+letter+'. The next visit begins after the flowers have had time to refill.';
        shutter.textContent=last?'Watch again':'Next visit';
        feedback.textContent=stored?'Saved to Gallery and both notebook pages.':'Photo saved. Progress lasts for this visit only.';
      }else{
        hover=true;
        feedback.textContent='Hover saved · '+Math.round(s.gap*1000)+' mm clear. '+(ui.reduced?'Step forward to the touch.':'Now catch the touch.');
        if(!ui.reduced)setPause(false);
      }
    }catch(error){
      if(!signal.aborted)feedback.textContent=photoFailure(error);
    }finally{
      if(!signal.aborted){
        block(false);
        shutter.focus({preventScroll:true});
      }
    }
  }
  index=trial?0:progress[plant]%visits;
  reset();
  return {
    resize(w,h){view.resize(w,h);draw();},
    tick(dt){
      if(paused || pending)return;
      time=Math.min(lastFrame,time+dt*rate);
      draw();
      if(time>=lastFrame){
        setPause(true);
        if(!contact)feedback.textContent='The bird pulled away. Replay, or drag the clock back to the touch.';
      }
    },
    pause:()=>setPause(true),
    dispose(){clearPair();view.dispose();},
    species:()=> 'metaltail',
    keys:{KeyC:()=>shutter.click(),Space:()=>play.click(),KeyN:()=>next.click(),KeyR:()=>replay.click()},
    state:()=>({ plant,index,trial:trial?.refill,paused,frame:current.frame,contact,hover,software:view.software,counts:[...progress] }),
  };
}

// A fixed, front-facing orthographic view also works without WebGL. Bake
// the dense head once. Only the articulated bird needs sorting each frame.
// The bird is drawn in front of the wool in this illustrative version.
function illustrator(canvas, camera) {
  const ctx = canvas.getContext('2d');
  const print = document.createElement('canvas');
  const scale = 3000;
  const light = new THREE.Vector3(-.5, .7, .6).normalize();
  function paint(output, object) {
    const triangles = [];
    const read = (p, i, matrix) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(matrix);
    object.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const { position: p, color: c } = mesh.geometry.attributes;
      const ix=mesh.geometry.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const a = read(p, ix[i], mesh.matrixWorld);
        if (a.y < .68) continue;
        const b = read(p, ix[i+1], mesh.matrixWorld), d = read(p, ix[i+2], mesh.matrixWorld);
        const n = new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a)).normalize();
        const k = .66 + .55 * Math.max(0, light.dot(n) * Math.sign(n.z));
        const ink = new THREE.Color().fromBufferAttribute(c, ix[i+2]).multiplyScalar(k).getStyle();
        triangles.push({ a, b, d, ink, z: a.z + b.z + d.z });
      }
    });
    output.lineWidth = .00029;
    for (const { a, b, d, ink } of triangles.sort((a,b) => a.z - b.z)) {
      output.beginPath();
      output.moveTo(a.x, a.y);
      output.lineTo(b.x, b.y);
      output.lineTo(d.x, d.y);
      output.closePath();
      output.fillStyle = output.strokeStyle = ink;
      output.fill(); output.stroke();
    }
  }
  return {
    bake(plant) {
      print.width = scale * .52; print.height = scale * .86;
      const output = print.getContext('2d');
      output.setTransform(scale, 0, 0, -scale, print.width / 2, scale * 1.54);
      plant.updateMatrixWorld();
      paint(output, plant);
    },
    draw(sky, stalk, bird) {
      const k = canvas.width / (camera.right - camera.left);
      ctx.resetTransform();
      ctx.drawImage(sky, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, -camera.left * k, camera.top * k);
      ctx.save();
      ctx.rotate(-stalk.rotation.z);
      ctx.drawImage(print, -.26, -1.54, .52, .86);
      ctx.restore();
      ctx.scale(1, -1);
      bird.updateMatrixWorld();
      paint(ctx, bird);
    }
  };
}
