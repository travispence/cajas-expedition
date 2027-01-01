import * as T from '../vendor/three.module.js';
import {plantSubject} from '../botanical/plants.js';
import {reedObservation} from './close-up/field.js';
import {createHabitatOptics} from './habitat-optics.js';
import {fieldFocusBand} from './photo-wildlife.js';
import {createVisual} from './fauna/visuals.js';
import {sheltered} from './habitat-cycle.js';

const $=id=>document.getElementById('habitat-'+id);
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const clamp=T.MathUtils.clamp;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const meadow={x:3047,z:-2552};
const plots={grazed:'Deer browse',grass:'Cut grass',tree:'Felled tree',reed:'Cut reed',bush:'Cut shrub'};
const shelterNote='Watch for the first flight when the rain lets up.';

// Three measurements drawn in the material they represent. Fill lines are
// nectar levels, yellow grains are pollen deposits. A midge is one catch.
function drawReading(ctx,p,index,cut){
  ctx.setTransform(2,0,0,2,0,0);
  ctx.clearRect(0,0,108,56);
  const fill=(ink,path)=>{ctx.fillStyle=ink;ctx.fill(new Path2D(path));};
  if(p.kind==='flowers'){
    for(let i=0;i<3;i++){
      ctx.save();
      ctx.translate(20+i*34,0);
      const bell='M-11 16 Q-8 23 -7 36 Q-5 45 0 47 Q6 44 7 36 Q8 24 11 16 Q4 19 0 15 Q-5 19 -11 16';
      fill('#3d7764','M0 53 Q-5 45 -12 34 L-4 39 L0 32 L5 39 L12 34 Q5 45 0 53');
      fill('#254c45',bell);
      ctx.save();
      ctx.clip(new Path2D(bell));
      ctx.fillStyle='#7bd7c8';
      ctx.fillRect(-12,46-29*p.nectar[i],24,31);
      ctx.restore();
      ctx.strokeStyle=i===index?'#ffd571':'#add9c2';
      ctx.lineWidth=i===index?2:1;
      ctx.stroke(new Path2D(bell+'Z'));
      if(p.pollen[i]>.03){
        ctx.fillStyle='#f9c66e';
        for(let k=0;k<5;k++){
          ctx.beginPath();ctx.arc(5*Math.sin(k*2.4),9+3*Math.cos(k*2.4),1.65,0,2*Math.PI);ctx.fill();
        }
      }
      ctx.restore();
    }
  }else if(p.kind==='reeds'){
    if(!cut)for(let i=0;i<6;i++){
      ctx.save();
      ctx.translate(21+32*(i%3),16+22*Math.floor(i/3));
      ctx.rotate((i%3-1)*.4);
      ctx.globalAlpha=i<Math.floor(p.midges)?1:.18;
      fill('#b3e3d8','M-1 0Q-13 0 -11 -7Q-7 -10 -1 0M1 0Q13 0 11 -7Q7 -10 1 0');
      fill('#ffd380','M0 -6Q4 -5 2 -2Q2 5 0 9Q-3 6 -2 -2Q-4 -6 0 -6');
      ctx.restore();
    }
    else drawGrass(ctx,cut.scale,true);
    fill('#81b9ac','M2 52q16-3 32 0t36 0t36 0v1q-18-2-36 0t-36 0t-32 0');
  }else if(p.kind==='bush' || p.kind==='tree'){
    ctx.save();
    ctx.translate(54,51);
    ctx.fillStyle='#e5b473';ctx.fillRect(-5,-7,10,7);
    const k=p.cover;
    if(k>0){
      ctx.scale(.38+.62*k,.18+.82*k);
      fill('#cc985b','M-5 0L-3 -20L-22 -34L-3 -25L0 -44L2 -26L19 -33L3 -20L5 0Z');
      for(const [x,y,c] of [[-21,-31,'#7fb476'],[19,-32,'#6f9d78'],[0,-41,'#b9cc72']]){
        ctx.beginPath();ctx.ellipse(x,y,19,10,0,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
      }
    }
    ctx.restore();
  }else drawGrass(ctx,p.cover,p.kind==='reed');
}
function drawGrass(ctx,cover,reed){
  for(let i=0;i<31;i++){
    const x=10+i*2.94, h=(29+16*Math.sin(i*7.31)**2)*(.26+.74*cover);
    const dx=reed?3*Math.sin(i*2.4):13*Math.cos(i*2);
    ctx.beginPath();ctx.moveTo(x-2,51);
    ctx.quadraticCurveTo(x-1,51-h*.7,x+dx,51-h);
    ctx.quadraticCurveTo(x+2,51-h*.7,x+2,51);
    ctx.fillStyle=['#91ac61','#debf6c','#cee195','#70b69b'][i%4];
    ctx.fill();
  }
}

// A single low-poly walker uses the existing articulated pose on Canvas.
// Its bites reach the same field memory as the WebGL meadow herd.
function lightGrazer(scene,world){
  const visual=createVisual({type:'articulated',shape:'deer',meadow:true},{});
  const {x,z}=meadow,ground=world.sampleHeight;
  const y=ground(x,z);
  const heading=Math.atan2(ground(x,z+.6)-ground(x,z-.6),ground(x+.6,z)-ground(x-.6,z));
  const doe={...meadow,y,heading,visual,member:{role:'Doe'},state:'scan'};
  const pos=new T.Vector3();
  let age=9;
  visual.object.name='Meadow grazer';
  visual.object.visible=false;
  scene.add(visual.object);
  visual.setTransform(doe.x,y,doe.z,doe.heading);
  function frame(dt){
    const grazing=age%17<8;
    const storm=sheltered(world.livingSky);
    doe.state=storm?'hunker':grazing?'graze':'scan';
    visual.act(storm?'rest':grazing?'graze':'alert');
    visual.update(dt);
    age+=dt;
    if(doe.state==='graze' && Math.floor(age/2.5)!==Math.floor((age-dt)/2.5)){
      visual.attachment('mouth',pos);
      pos.y=ground(pos.x,pos.z);
      if(world.habitats.graze(pos,.31))doe.lastBite=pos.clone();
    }
  }
  return {doe,frame,graze(){age=0;}};
}

export function createHabitatLens({scene,world,camera,renderer,wildlife,flowers,fauna,reduced,
  location,canWalk,walk,close,photo,weather,quality,photoCamera}){
  const panel=$('panel'),dock=$('dock'),picker=$('site'),extra=$('act'),grow=$('grow'),rain=$('rain'),scale=$('scale');
  const ctx=$('drawing').getContext('2d');
  const goal=new T.Vector3(),centre=new T.Vector3(),desired=new T.Vector3(),local=new T.Vector3(),bill=new T.Vector3();
  let kind,root,nearby,bank,animal,light,wide=false,waiting=false,problem='',stamp=0;
  let yaw=0,pitch=0,zoom=1,focus=1,band=.48,snap=true,ratio=1,optics,shower=null;
  const pointers=new Map();
  let shift=0,shiftX=0,room=1,clock=0,noticeUntil=0,reading='',previousNear=.5,discover;
  let bearing=1.2,oriented=false,requestedBite;
  const revisit=picker.querySelector('[value="plot"]');
  const records=world.habitats;
  const sideLayout=matchMedia('(max-height:550px) and (min-width:500px) and (min-aspect-ratio:6/5)');
  function measure(){
    if(panel.hidden)return;
    const box=dock.getBoundingClientRect();
    const top=panel.querySelector('header').getBoundingClientRect().bottom;
    const side=sideLayout.matches;
    const w=side?innerWidth-box.right:innerWidth;
    const h=side?innerHeight:Math.max(1,box.top-top);
    shift=side?0:(top+box.top)/innerHeight-1;
    shiftX=side?-box.right/innerWidth:0;
    room=clamp(h/innerHeight,.3,1);
    ratio=w/h;
  }
  const resize=new ResizeObserver(measure);
  resize.observe(dock);
  resize.observe(panel);
  function note(message){
    text($('notice'),message);
    noticeUntil=clock+2.8;
  }
  function setWide(value){
    wide=value;zoom=1;
    scale.setAttribute('aria-pressed',String(wide));
    text(scale.querySelector('span'),wide?'Closer':'Widen');
  }
  function leaveMeadow(){
    if(animal && fauna)fauna.watch.pin(null);
    if(light)light.doe.visual.object.visible=false;
    animal=null;requestedBite=null;
  }
  function currentPatch(){
    if(kind==='plot'){
      const cut=world.plantCuts.cutAt(root);
      const grass=root.kind==='grass'||root.kind==='grazed';
      const cover=grass?records.forage(root.x,root.z):cut?.scale??1;
      return {...root,cover};
    }
    if(kind==='meadow'){
      const bite=animal?.lastBite;
      return records.site('grass',bite && distance(animal,bite)<1.7?bite:animal??meadow);
    }
    return records.site(kind==='reeds'?'reeds':'flowers',root);
  }
  function pick(value){
    const token=++stamp;
    leaveMeadow();
    picker.value=value;
    const selection=value==='nearby'?nearby:null;
    kind=selection?.kind??value;
    yaw=0;pitch=0;snap=true;oriented=false;problem='';waiting=false;reading='';
    setWide(false);
    note('');
    extra.hidden=kind!=='reeds' && kind!=='meadow';
    extra.disabled=false;
    text(extra,kind==='reeds'?'Cut reed':'Graze');
    $('walk').hidden=!canWalk() || kind==='flower' || kind==='plot';
    if(kind==='plot'){
      root=records.plot;
    }else if(kind==='puya'){
      root=wildlife.site;
      if(!root){problem='This trail has no Puya stop. Try the reed bed or meadow.';describe();return;}
      waiting=true;
      Promise.resolve(wildlife.preparePlant()).then(()=>{
        if(token!==stamp)return;
        waiting=false;
        if(!wildlife.spike)problem='The Puya model could not load. Try the reed bed or meadow.';
      });
    }else if(kind==='reeds'){
      bank=wildlife.prepareReeds(selection?.bank);
      root=bank?.top;
      if(!root)problem='No reed bed is available. Choose another habitat.';
    }else if(kind==='meadow'){
      root={...meadow,y:world.sampleHeight(meadow.x,meadow.z)};
      if(fauna){
        waiting=true;
        fauna.meadow().then(a=>{
          if(token!==stamp)return;
          waiting=false;
          if(!a || a.speciesId!=='deer'){problem='The deer are away. Choose another habitat and try again later.';return;}
          animal=a;fauna.watch.pin(a);snap=true;
        }).catch(()=>{
          if(token!==stamp)return;
          waiting=false;problem='The herd could not load. Choose another habitat.';
        });
      }else{
        light??=lightGrazer(scene,world);
        animal=light.doe;animal.visual.object.visible=true;
      }
    }else root=selection?.flower;
    world.wildFlora?.focus(kind==='flower'?root:null);
    text($('place'),kind==='plot'?plots[root.kind]:kind==='flower'?plantSubject(root.form.id)?.name??'Wildflowers':
      kind==='puya'?'Ruta 1 · Toreadora':kind==='reeds'?(selection?'Nearby shore':'Toreadora shore'):'Toreadora meadow');
    measure();
    describe();
  }
  picker.onchange=()=>pick(picker.value);
  function move(step){
    const options=[...picker.options].filter(o=>!o.disabled);
    pick(options[(options.indexOf(picker.selectedOptions[0])+step+options.length)%options.length].value);
  }
  $('previous').onclick=()=>move(-1);
  $('next').onclick=()=>move(1);
  scale.onclick=()=>setWide(!wide);
  $('photo').onclick=()=>takePhoto();
  grow.onclick=()=>{
    records.fast=!records.fast;
    grow.setAttribute('aria-pressed',String(records.fast));
    note(records.fast?'Plants and midges recover eight times faster.':'Recovery has returned to normal speed.');
  };
  rain.onclick=()=>{
    if(shower)stopRain();
    else{
      shower={elapsed:0,clear:sheltered(world.livingSky)};
      weather.start();
      rain.setAttribute('aria-pressed','true');
      text(rain.querySelector('span'),'End');
    }
  };
  function stopRain(){
    if(!shower)return;
    shower=null;
    weather.end();
    rain.setAttribute('aria-pressed','false');
    text(rain.querySelector('span'),'Shower');
  }
  function replay(dt){
    if(!shower)return;
    const t=shower.elapsed+=dt;
    if(t>18){stopRain();return;}
    const seconds=shower.clear?68: t<3 ? 12+t*5 : t<8 ? 27+1.6*(t-3) : Math.min(78,35+5*(t-8));
    return {hour:15.2,seconds,clock:t};
  }
  extra.onclick=()=>{
    if(kind==='reeds'){
      if(!world.plantCuts.trimReed(root)){note('No standing stem here. Try another habitat.');return;}
      if(document.activeElement===extra)grow.focus({preventScroll:true});
      note('The cut stem will regrow here. Try 8× growth.');
    }else if(kind==='meadow' && animal){
      if(animal.lastBite && distance(animal,animal.lastBite)<1.7 && currentPatch().cover<.16){
        markBite();
        note('This patch is bare. Use Revisit to watch the new grass come in.');
        return;
      }
      if(fauna && !fauna.request(animal,'graze')){
        note('No grass in reach. Wait for the deer to move or try 8× growth.');
        return;
      }
      if(!fauna)light.graze();
      requestedBite={previous:animal.lastBite,until:clock+11};
      note(animal.manual?.target?'The deer is walking to fresh grass.':'Look for shorter grass below the muzzle.');
    }
    describe();
  };
  $('walk').onclick=()=>{
    if(!canWalk())return;
    const pose=kind==='puya'?wildlife.site.pose:kind==='reeds'?bank.pose:null;
    close();walk(pose,meadow);
  };

  function describe(){
    if(clock>noticeUntil)text($('notice'),'');
    const cut=kind==='reeds' && root && world.plantCuts.cutAt(root);
    const wet=sheltered(world.livingSky);
    const dark=world.livingSky?.day<.43;
    const cause=dark?'The light is fading.':'Rain has stopped the visits.';
    const recovering=world.livingSky?.wetness>.24 && !wet;
    const p=root && currentPatch();
    let title,story,count,index=-1;
    if(waiting || problem || !p){
      title=waiting?'Looking closer…':'Habitat unavailable';
      story=problem||'Preparing the field view.';
    }else if(kind==='plot'){
      const grass=root.kind==='grass'||root.kind==='grazed';
      count=Math.round(100*p.cover)+(grass?'% grass':'% height');
      title=p.cover>=1?'Recovered':root.kind==='grazed'?'After grazing':'After the cut';
      story=p.cover>=1?'Growth has returned here. The next cut or directed graze will mark a new spot.':
        p.cover===0 && !grass?'The stump stays while new growth takes hold. Try 8× growth.':
        'This is the spot you changed. Watch the '+(grass?'grass':root.kind==='bush'?'shrub':root.kind)+' grow back after rain.';
    }else if(kind==='puya' || kind==='flower'){
      const bird=kind==='puya';
      const state=bird?wildlife.spike?.state:flowers;
      const name=bird?'Metaltail':(flowers.name??'Páramo')+' butterfly';
      index=state?.target??-1;
      count=Math.round(p.nectar.reduce((a,b)=>a+b,0)*100/3)+'% nectar';
      $('count').setAttribute('aria-label',p.nectar.map((n,i)=>
        'Flower '+(i+1)+', '+Math.round(100*n)+'% nectar'+(p.pollen[i]>.03?', pollen present':'')).join('. '));
      if(wet || state?.action==='shelter'){
        title=name+' at rest';
        story=cause+' Nectar refills while the visitor shelters.';
      }else if(state?.action==='waiting'){
        title='Waiting for nectar';
        story='The flowers are nearly empty. The '+(bird?'metaltail':'butterfly')+' waits for a fresh drop.';
      }else if(state?.action==='sip' || state?.action==='carrying'){
        title=p.transfers?'Pollen on the flower':'A first drink';
        story=p.transfers ? 'Gold marks show where the '+(bird?'bill':'butterfly')+' brought pollen. The nectar level drops.' :
          (bird?'Pollen clings to the bill.':'The butterfly picks up pollen.')+' Watch the next flower.';
      }else{
        title=name+(bird?' hovering':' approaching');
        story=p.visits?'The last flower is refilling. Watch which one gets a visit next.':
          'Follow the visitor to a flower. The blue levels show how much nectar remains.';
      }
    }else if(kind==='reeds'){
      const state=wildlife.skimmer?.state, n=Math.floor(p.midges);
      count=cut?Math.round(100*cut.scale)+'% height':n+(n===1?' midge':' midges');
      if(cut){
        title=cut.scale>.24?'New reed growth':'An empty perch';
        story='The dragonfly needs a tall stem. Watch for its return as this reed grows back.';
      }else if(wet){
        title='Wings at rest';
        story=dark?'Midges stay down in the dark. A clearing lets them rise again.':shelterNote;
      }else if(state?.action==='caught'){
        title='A midge caught';
        story='The dragonfly turns back to its reed. One fewer midge is flying here.';
      }else if(state?.action==='hunt'){
        title='Hunting over the reeds';
        story='Watch the red dragonfly meet a midge in midair, then circle back.';
      }else{
        title=n?'Red dragonfly':'Waiting for a hatch';
        story=recovering || p.moisture>.35?'The wet bank releases more midges as the air clears.':'Midges rise above the water. The dragonfly launches from the tallest stem.';
      }
    }else{
      const seeking=animal?.state==='manual' && animal.manual?.action==='graze' && animal.manual.target;
      const eating=animal?.state==='graze' || (animal?.state==='manual' && animal.manual?.action==='graze');
      const hiding=animal?.state==='hunker' || animal?.state==='shelter';
      count=Math.round(100*p.cover)+'% grass';
      title=hiding?'Shelter in the meadow':seeking?'Looking for grass':p.cover<.16?'A cropped patch':eating?'Grazing deer':p.cover<.98?'Grass returning':'A meadow lookout';
      story=hiding?'Wet ground speeds up regrowth. Watch the herd as the weather clears.':
        p.cover<.16?'Little grass is left here. Try 8× growth or wait for the deer to move.':
        eating?'Each bite shortens the grass. When food runs low, the deer can move on.':
        p.cover<.98?'The last feeding patch is growing back. A shower helps new shoots rise.':
        'Choose Graze to see how a feeding deer changes the grass underfoot.';
    }
    const inactive=waiting || !!problem || !p;
    $('photo').disabled=inactive;
    extra.disabled=inactive || !!cut || (kind==='meadow' && wet);
    $('walk').disabled=inactive;
    if(!shower)text(rain.querySelector('span'),wet?'Clear sky':'Shower');
    text($('title'),title);
    text($('story'),story);
    text($('count'),count??'');
    if(p?.kind!=='flowers')$('count').removeAttribute('aria-label');
    text($('storage'),records.available?'Simulation · Saved locally':'Simulation · Session only');
    const key=[kind,count,index,p?.nectar?.map(v=>Math.round(v*30)),p?.pollen?.map(v=>v>.03)].join();
    if(ctx && reading!==key){
      reading=key;
      if(!inactive && p)drawReading(ctx,p,index,cut);
      else ctx.clearRect(0,0,216,112);
    }
  }
  function markBite(){
    records.mark({...animal.lastBite,kind:'grazed'},bearing);
    revisit.hidden=revisit.disabled=false;
    requestedBite=null;
  }
  function frame(dt){
    if(panel.hidden)return;
    clock+=dt;
    if(discover && world.wildFlora?.cell){
      refreshNearby();
      if(nearby && discover.select && discover.stamp===stamp)pick('nearby');
      discover=null;
    }
    if(kind==='meadow' && light)light.frame(dt);
    if(requestedBite && animal?.lastBite && requestedBite.previous!==animal.lastBite){
      markBite();
      note('Choose Revisit to find this patch after the deer moves on.');
    }else if(requestedBite && clock>requestedBite.until){
      requestedBite=null;
      note('No bite yet. Try Graze when the deer reaches fresh grass.');
    }
    if(clock>=nextUpdate){describe();nextUpdate=clock+.12;}
  }
  let nextUpdate=0;
  function refreshNearby(){
    const at=location();
    const flower=world.wildFlora?.flowerNear(at,28);
    const bank=flower?null:reedObservation(world,at,{includeCut:true,radius:18});
    nearby=flower?{kind:'flower',flower}:bank?{kind:'reeds',bank}:null;
    const option=picker.querySelector('[value="nearby"]');
    option.disabled=!nearby;
    option.textContent=flower?'Wildflowers':bank?'Local reeds':'Near me';
  }
  function open(value){
    document.body.classList.add('studying');
    previousNear=camera.near;
    camera.near=.06;
    refreshNearby();
    revisit.hidden=revisit.disabled=!records.plot;
    const at=location();
    const stop=records.plot && distance(at,records.plot)<3 && records.plot.kind!=='grazed' ? 'plot' :
      wildlife.site && distance(at,wildlife.site)<5 ? 'puya' : distance(at,meadow)<26 ? 'meadow' :
      bank && distance(at,bank.top)<9 ? 'reeds' : null;
    const selected=[...picker.options].find(o=>!o.disabled && o.value===value);
    pick(selected?.value ?? stop ?? (nearby?'nearby':'puya'));
    discover=world.wildFlora && !world.wildFlora.cell ? {stamp,select:value==='nearby' || (!value && !stop)} : null;
    nextUpdate=clock;
  }
  function end(){
    stamp++;
    leaveMeadow();
    records.fast=false;
    world.wildFlora?.focus(null);
    records.save();
    grow.setAttribute('aria-pressed','false');
    stopRain();
    camera.near=previousNear;
    optics?.dispose();optics=undefined;
    pointers.clear();
    document.body.classList.remove('studying');
  }

  // Orbit a stationary point on the plant, easing only a fraction of the
  // insect's travel into the framing. The hiker never becomes the camera.
  function meadowAngle(a){
    // Pick a broadside view with an open line past the other deer. Keep
    // that view as the herd walks, leaving further turns to the observer.
    let best=-Infinity;
    for(let i=0;i<16;i++){
      const turn=i*Math.PI/8,x=Math.sin(turn),z=Math.cos(turn);
      const slope=(world.sampleHeight(a.x+4*x,a.z+4*z)-a.y)/4;
      let score=Math.abs(Math.sin(a.heading+turn))-.75*Math.abs(slope-.14);
      for(const other of fauna?.animals??[]){
        if(other===a || other.removed || other.staging)continue;
        const dx=other.x-a.x,dz=other.z-a.z;
        const depth=x*dx+z*dz;
        if(depth>0 && depth<8)score-=1.5*Math.max(0,1-Math.abs(dx*z-dz*x)/1.7);
      }
      if(score>best){best=score;bearing=turn;}
    }
    oriented=true;
  }
  function apply(dt){
    if(!root)return;
    let span,across,turn,lift;
    const still=snap||reduced;
    const eye=camera.position;
    const follow=1-Math.exp(-7*dt);
    if(kind==='plot'){
      turn=root.turn;
      const tree=root.kind==='tree',reed=root.kind==='reed',grass=root.kind==='grass'||root.kind==='grazed';
      const rise=tree?(world.plantCuts.cutAt(root)?.scale??1)*3:grass?.19:reed?.43:.55;
      lift=wide?.45:grass?.58:.36;
      goal.set(root.x,root.y+rise,root.z);
      span=tree?(wide?10:Math.max(1.8,rise*2.65)):wide?4:grass?1.45:2.1;
      across=span*1.25;
    }else if(kind==='puya'){
      const state=wildlife.spike?.state;
      const src=wildlife.spike?.root;
      turn=Math.atan2(root.pose.x-root.x,root.pose.z-root.z)+.20;
      lift=.09;
      goal.set(root.x,root.y+(wide?.89:1.248),root.z);
      if(!wide && src){
        local.set(.01,1.245,.09);
        if(state && !reduced)local.lerp(bill.fromArray(state.bill),.43);
        goal.copy(src.localToWorld(local));
      }
      span=wide?2.07:.36;across=wide?1.8:reduced?.81:.63;
    }else if(kind==='reeds'){
      const cut=world.plantCuts.cutAt(root);
      const state=wildlife.skimmer?.state;
      turn=root.turn+.04;
      lift=wide?.25:cut?.52:.22;
      const high=cut?root.base+(root.y-root.base)*Math.max(.25,cut.scale):root.y;
      goal.set(root.x,high+(wide?-.2:.095),root.z);
      const x=wide?.23:cut?0:reduced?.31:.12;
      goal.x+=Math.cos(root.turn)*x;goal.z-=Math.sin(root.turn)*x;
      if(!wide && !cut && !reduced && state){
        const v=wildlife.skimmer.group.getWorldPosition(local);
        goal.lerp(v,.56);
      }
      span=wide?2.13:cut?.74:.405;across=wide?2.6:cut?.8:reduced?1.1:.8;
    }else if(kind==='meadow'){
      const a=animal??root;
      if(animal && !oriented)meadowAngle(animal);
      turn=bearing;
      lift=wide?.29:.23;
      goal.set(a.x,a.y+.81,a.z);
      if(animal?.lastBite && distance(a,animal.lastBite)<1.8)goal.lerp(animal.lastBite,.12);
      span=wide?5.6:2.48;across=wide?8.4:3.55;
    }else{
      turn=.17;
      lift=.64;
      const side=root.form.side*root.scale;
      goal.set(root.x,root.y+side*(wide?.4:.70),root.z);
      const attached=flowers.site && distance(root,flowers.site)<.01;
      if(!wide && attached){
        goal.copy(flowers.centre);
        goal.y+=.064;
        if(!reduced)goal.lerp(flowers.position,.62);
      }
      span=wide?Math.max(.8,side*1.12):.34;
      across=wide?Math.max(.8,side*1.3):reduced?.68:.51;
      if(!wide && attached){
        const width=flowers.radius*(reduced?2.25:1.15);
        span=Math.max(span,width+.19);
        across=Math.max(across,width+.24);
        // At close focus leave room above the petal for the rising wing.
        // In reduced motion, keep the optical axis fixed on the plant
        // and reserve the full arc without following individual strokes.
        const tight=clamp((zoom-1.35)/1.2,0,1);
        goal.y+=tight*(reduced?.047:.023);
        span*=1+.09*tight;
        across*=1+.09*tight;
      }
    }
    if(still)centre.copy(goal);else centre.lerp(goal,follow);
    const angle=yaw+turn,tilt=clamp(lift+pitch,-.32,1.32);
    const fov=kind==='meadow'?42:29;
    const d=Math.max(span,across/ratio)/(2*room*zoom*Math.tan(fov*Math.PI/360));
    desired.set(centre.x+Math.sin(angle)*d*Math.cos(tilt),centre.y+d*Math.sin(tilt),centre.z+Math.cos(angle)*d*Math.cos(tilt));
    const floor=Math.max(world.sampleHeight(desired.x,desired.z),world.sampleWaterLevel?.(desired.x,desired.z)??-Infinity);
    desired.y=Math.max(desired.y,floor+.12);
    if(still)eye.copy(desired);else eye.lerp(desired,1-Math.exp(-10*dt));
    camera.up.set(0,1,0);
    camera.lookAt(centre);
    focus=eye.distanceTo(centre);
    // Let the lens look through blades between the bank and its perch.
    // Keep the full subject in front of the near plane even at full zoom.
    const onBank=kind==='reeds' || kind==='flower';
    camera.near=wide || !onBank ? .06 : Math.max(.06,focus-Math.max(.45,span*.74));
    camera.fov=fov;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]+=shiftX;
    camera.projectionMatrix.elements[9]+=shift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    band=kind==='meadow' ? .56 : kind==='flower' ? .32 : .36;
    snap=false;
  }
  function turn(dx,dy){
    yaw+=dx;pitch=clamp(pitch+dy,-.38,1.25);
  }
  function zoomBy(factor){zoom=clamp(zoom*factor,.44,2.55);}
  panel.addEventListener('pointerdown',e=>{
    if(e.target!==panel || pointers.size>=2 || e.button!==0)return;
    panel.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  });
  panel.addEventListener('pointermove',e=>{
    const drag=pointers.get(e.pointerId);
    if(!drag)return;
    if(pointers.size===1)turn((drag.x-e.clientX)*.006,(e.clientY-drag.y)*.005);
    else {
      const other=[...pointers.values()].find(p=>p!==drag);
      const from=Math.hypot(drag.x-other.x,drag.y-other.y);
      const to=Math.hypot(e.clientX-other.x,e.clientY-other.y);
      if(from>10 && to>10)zoomBy(to/from);
    }
    drag.x=e.clientX;drag.y=e.clientY;
  });
  panel.addEventListener('lostpointercapture',e=>pointers.delete(e.pointerId));
  panel.addEventListener('wheel',e=>{
    if(e.target!==panel)return;
    e.preventDefault();
    zoomBy(e.deltaY>0?.9:1/.9);
  },{passive:false});
  function key(e){
    if(e.code==='KeyO' && !e.repeat)close();
    else if(e.code==='KeyP' && !e.repeat)takePhoto();
    else if(e.key==='-' || e.key==='+' || e.key==='=')zoomBy(e.key==='-'?.87:1/.87);
    else if(e.target!==picker){
      if(e.code==='ArrowLeft')turn(-.12,0);
      if(e.code==='ArrowRight')turn(.12,0);
      if(e.code==='ArrowUp')turn(0,.08);
      if(e.code==='ArrowDown')turn(0,-.08);
    }
  }
  function takePhoto(){
    if(snap || waiting || problem || !root)return;
    describe();
    const portrait=ratio<1 && !wide;
    const opening=kind==='reeds'?1.5:kind==='meadow'?.96:portrait?1.56:1.05;
    const zoom=opening*Math.tan(28*Math.PI/180)/Math.tan(camera.fov*Math.PI/360)/room;
    const target=local.copy(centre);
    if(kind==='reeds' && !world.plantCuts.cutAt(root) && wildlife.skimmer?.group.visible){
      wildlife.skimmer.group.getWorldPosition(target);
    }else if(portrait && kind==='puya' && wildlife.spike?.state){
      target.lerp(wildlife.spike.root.localToWorld(bill.fromArray(wildlife.spike.state.bill)),.52);
    }else if(portrait && kind==='flower' && flowers.position)target.lerp(flowers.position,.5);
    photo({aimAt:target.clone(),zoom,label:picker.selectedOptions[0].textContent});
  }
  function caption(frame){
    if(panel.hidden)return;
    // A turn away from the stop makes an ordinary landscape photograph.
    // A lens note describes the patch. Only the shutter identifies species.
    if(kind==='reeds' && !world.plantCuts.cutAt(root) && wildlife.skimmer?.group.visible){
      wildlife.skimmer.group.getWorldPosition(local);
    }else local.copy(centre);
    local.project(camera);
    const x=(1+local.x)/2,y=(1-local.y)/2;
    if(Math.abs(local.z)>1 || x<frame.x || x>frame.x+frame.width || y<frame.y || y>frame.y+frame.height)return;
    const p=currentPatch(), site=kind==='plot'||kind==='flower'?$('place').textContent:picker.selectedOptions[0].textContent;
    const marks=p.pollen?.filter(n=>n>.03).length;
    const pollen=marks?'Pollen on '+marks+(marks===1?' flower':' flowers'):'';
    return [site,$('count').textContent,pollen].filter(Boolean).join(' · ');
  }
  function preparePortrait(){
    if(!panel.hidden || renderer.isSoftwareRenderer)return;
    optics??=createHabitatOptics(renderer);
    optics?.prepare(scene,camera);
  }
  let exposedPortrait;
  function draw(force=false){
    exposedPortrait=null;
    // A close wildlife portrait can use the same depth-aware lens. The
    // habitat panel retains its own focal plane and wide view.
    const field=panel.hidden ? photoCamera?.() : null;
    const focal=panel.hidden ? (field?.focusDistance()??0) : wide ? 0 : focus;
    const focusBand=panel.hidden ? fieldFocusBand : band;
    if(renderer.isSoftwareRenderer){
      const browse=kind==='meadow'?animal:kind==='plot' && ['grass','grazed'].includes(root.kind)?root:null;
      return renderer.render(scene,camera,force,focal,focusBand,panel.hidden?null:browse);
    }
    // Marks, guided portraits and the habitat panel keep their explicit
    // plane. Only high-detail free observation uses automatic depth.
    const portrait=!focal&&field?.portrait&&quality()==='high'?field.portrait:null;
    if((focal>0||portrait) && quality()!=='low'){
      optics??=createHabitatOptics(renderer);
      if(optics){
        if(!portrait)return optics.draw(scene,camera,focal,focusBand);
        optics.draw(scene,camera,portrait.focus,portrait.band,portrait.amount);
        // The shutter needs the plane used for this exact draw. A proposed
        // plane can exist even when the quality preset skips this pass.
        exposedPortrait=portrait;
        return;
      }
    } else if(panel.hidden && optics && !field?.active) {
      optics.dispose();optics=undefined;
    }
    return renderer.render(scene,camera,force);
  }
  function diagnostics(){
    if(panel.hidden)return null;
    return {kind,site:picker.value,wide,zoom,fast:records.fast,shower:!!shower,
      detail:$('title').textContent,reading:$('count').textContent,
      patch:root && structuredClone(currentPatch()),action:kind==='reeds'?wildlife.skimmer?.state?.action:
        kind==='puya'?wildlife.spike?.state?.action:kind==='meadow'?animal?.state:kind==='plot'?'revisit':flowers.action,
      cut:kind==='reeds' && world.plantCuts.cutAt(root)?.scale,focused:!!optics && !wide,waiting,problem,
    };
  }
  return {open,end,frame,apply,draw,replay,key,turn,zoomBy,diagnostics,caption,preparePortrait,
    get active(){return !panel.hidden;},
    get exposedPortrait(){return exposedPortrait;},
    get animal(){return panel.hidden?null:animal;},
    get turf(){return !panel.hidden && kind==='plot' && ['grazed','grass'].includes(root.kind)?root:null;},
    get flower(){return !panel.hidden && kind==='flower'?root:null;},
  };
}
