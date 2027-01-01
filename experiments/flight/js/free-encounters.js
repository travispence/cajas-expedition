import * as T from '../vendor/three.module.js';
import {clamp} from './motion.js';
import {windAt} from './landscape-weather.js';
import {patterns, makeButterflies, makeGlove} from './butterflies.js';
import {createWindFlock} from './wind-flock.js';
import {createSkipping} from './stone-skipping.js';
import {atIllincocha} from './illincocha/site.js';
import {inValley} from './llaviucu/site.js';
const birdWatch=(x,z)=>atIllincocha(x,z)||inValley(x,z);

const key='cajas-free-explore-wings-v1';
const formations=new Set(['llaviucu-bank','inside-bend','low-bank','steep-bank']);
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const $=id=>document.getElementById(id);
function label(element,value){
  if(element.textContent!==value)element.textContent=value;
}

// The boulder index returns whole bins. Filter to the actual bank, then
// test both fitted shores and narrow stream footprints around the hiker.
export function butterflyHabitat(world,x,z){
  for(const stone of world.nearbyBoulders(x,z,7)){
    // Small rocks beside a trail or strewn along a waterline don't make
    // a moraine. Reserve vermilion for the large, mossy bank formations.
    if(!formations.has(stone.setting))continue;
    const m=stone.matrix.elements;
    if(Math.hypot(m[12]-x,m[14]-z)<7)return 2;
  }
  if(world.streams?.contains(x,z))return 1;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    for(const d of [2,5,9,14]){
      const px=x+d*Math.sin(a), pz=z+d*Math.cos(a);
      if(world.sampleWater(px,pz) || world.streams?.contains(px,pz))return 1;
    }
  }
  return world.sampleBase(x,z)+world.baseElevation>=4100 ? 3 : 0;
}

function collection(){
  const found=new Set();
  function read(){
    try{
      const saved=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(saved))for(const p of patterns)if(saved.includes(p.id))found.add(p.id);
    }catch{ /* Private browsing can keep a session-only collection. */ }
  }
  read();
  const samples=patterns.map(p=>{
    const row=document.createElement('li');
    row.style.setProperty('--wing',p.colour);
    const icon=$('butterfly-call').querySelector('svg').cloneNode(true);
    const name=document.createElement('strong'),where=document.createElement('span');
    where.textContent=p.place;
    row.append(icon,name,where);
    $('wing-samples').append(row);
    return {row,name};
  });
  function draw(){
    label($('wing-count'),'Butterflies · '+found.size+' of '+patterns.length+' colours');
    samples.forEach(({row,name},i)=>{
      const p=patterns[i],seen=found.has(p.id);
      row.classList.toggle('seen',seen);
      name.textContent=seen?p.name:'Undiscovered';
    });
  }
  draw();
  function record(i){
    read();
    if(found.has(patterns[i].id))return false;
    found.add(patterns[i].id);
    try{localStorage.setItem(key,JSON.stringify([...found]));}catch{}
    draw();
    return true;
  }
  return {found,record};
}

// Circling visitors keep their flower patch. Let the downwind side of
// a loop lengthen before the insect turns into the flow. Wings in this
// rig point along local -Z. The tangent of an ellipse is not its radius.
export function visitorFlight(world,site,i,time,scatter,reduced){
  const lead=i===0,w=.72+.11*(i%4);
  const a=i*2.4+time*w;
  const cycle=i*1.7+time*.55;
  const r=(lead?.66:1.05+.55*Math.sin(cycle))*(1+scatter*.85);
  const dr=lead?0:.3025*Math.cos(cycle)*(1+scatter*.85);
  const c=Math.cos(a),s=Math.sin(a);
  const x=site.x+r*c,z=site.z+.8*r*s;
  const vx=dr*c-w*r*s,vz=.8*(dr*s+w*r*c);
  const plants=world.vegetation;
  const gust=reduced?{x:0,z:0}:windAt(x,z,(world.windTime??time)-.07*(i%5),world.livingSky?.wind?.gain??1,
    plants?.windCanopy?.(x,z)??0,plants?.windExposure?.(x,z)??1);
  const push=Math.hypot(gust.x,gust.z);
  const bank=(vx*gust.z-vz*gust.x)/Math.hypot(vx,vz);
  const drift=(.28+.12*Math.sin(a*2.1))*(1-.38*scatter);
  // Keep a positive upwind component even on a tight turn, then
  // approach the glove in its own frame. No drift once the feet settle.
  const yaw=Math.atan2(-vx,-vz)+.49*bank;
  return {a,x:x+drift*gust.x,z:z+drift*gust.z,
    drop:Math.min(.22,.18*push),yaw,roll:.32*Math.sin(a)-.4*bank};
}

// A shower can reach all nine insects on the same simulation tick.
// Pick a different clump for each where possible and hold those roots
// in world space, even when the visible grass buffer is re-populated.
export function rainShelter(world,point,i,taken) {
  const bank=world.nearbyTussocks;
  let nearest=4.6**2,chosen=-1;
  const a=bank?.instanceMatrix?.array;
  if(a && bank.visible)for(let k=0;k<bank.count;k++){
    const j=k*16,x=a[j+12],z=a[j+14];
    if(taken.has(k)||a[j+5]<.15)continue;
    const d=(x-point.x)**2+(z-point.z)**2;
    if(d>=nearest || world.sampleWater(x,z)||world.streams?.contains(x,z))continue;
    nearest=d;chosen=k;
  }
  if(chosen>=0){
    taken.add(chosen);
    const j=chosen*16;
    return new T.Vector3(a[j+12],a[j+13]+.19*a[j+5],a[j+14]);
  }
  // Without drawn tussocks, look for a dry shoulder off the path.
  for(let j=0;j<12;j++){
    const theta=i*2.4+j*2.4,r=.43+j*.23;
    const x=point.x+r*Math.cos(theta),z=point.z+r*Math.sin(theta);
    if(world.sampleWater(x,z)||world.streams?.contains(x,z)||world.onTrail?.(x,z))continue;
    const h=world.sampleHeight(x,z);
    if(Math.abs(h-point.y)<3.1)return new T.Vector3(x,h+.085,z);
  }
  return null;
}

const coverDuration=2.24;
export function shelterApproach(time,i){
  const delay=.73*((i*5+2)%9)/8;
  const span=1.18+.31*((i*7+3)%9)/8;
  return smooth((time-delay)/span);
}

// Preserve each wingbeat while the player reframes a frozen visit.
// At five percent of the image height even an airborne companion
// needs legs, feelers and the fine outer veins of the wings.
export function fieldWings(b,camera){
  const {group:g,stroke}=b;
  if(!stroke||stroke.onHand)return;
  const span=.08*g.scale.x*camera.projectionMatrix.elements[5];
  const close=span>(stroke.close?.043:.052)*camera.position.distanceTo(g.position);
  if(close===stroke.close)return;
  stroke.close=close;
  b.fold(stroke.angle,stroke.index,close,0,1,0,stroke.flex,0,stroke.cup);
}

function createVisitors({world,camera,hiker,reduced,chime,root,flowerBeds=[]}){
  const cluster=new T.Group();
  cluster.name='Butterfly visitors';
  const butterflies=makeButterflies(9,world.wingLight), glove=makeGlove();
  const grip={pads:glove.pads,time:0};
  cluster.add(glove.group,...butterflies.map(b=>b.group));
  root.add(cluster);
  const {found,record}=collection();
  const cue=$('butterfly-call'), action=$('butterfly-action'), note=$('butterfly-note');
  const perch=new T.Vector3(), origin=new T.Vector3();
  const wrist=new T.Quaternion(), rotation=new T.Euler();
  let site, pattern=0, phase='away', time=0, age=0, travel=0, hand=0, start, newColour=false;
  let startled=0,releaseHeight=0,withdrawing=false,reach=0,depart=0;
  function clearCover(){
    withdrawing=false;
    for(const b of butterflies){
      b.roost=null;b.coverTime=b.chill=0;b.bearing=null;b.group.visible=true;
    }
  }
  function change(next){ phase=next; age=0; }
  function spawn(p){
    // Beside a bird viewpoint, start the butterflies among the flowers
    // instead of directly in the lens. Offering a hand still draws one in.
    const d=3.3, flowers=flowerBeds.find(bed=>distance(p,bed)<7);
    // Leave a clear line of sight to the feeding branches and the lake.
    const side=birdWatch(p.x,p.z)?4:0;
    const x=flowers?.x ?? p.x+Math.sin(p.heading)*d+Math.cos(p.heading)*side;
    const z=flowers?.z ?? p.z-Math.cos(p.heading)*d+Math.sin(p.heading)*side;
    const floor=world.sampleHeight(x,z);
    pattern=butterflyHabitat(world,p.x,p.z);
    site={x,z,y:flowers || side?floor+.78:Math.max(floor+.57,Math.min(floor+2.4,p.y-.4+clamp(p.pitch,-.25,.17)*d))};
    cue.style.setProperty('--wing',patterns[pattern].colour);
    change('flutter');
    clearCover();
    travel=0;hand=0;time=0;startled=0;reach=0;
  }
  function release(){
    origin.copy(butterflies[0].group.position);
    // Cancelling a reach keeps its current distance, wing spread and
    // scale. The visitor only has to let go if it actually settled.
    releaseHeight=hand;
    depart=reach;
    change('release');
  }
  function offer(p){
    if(phase==='approach' || phase==='rest'){release();return;}
    if(phase==='release')return;
    if(!site || distance(site,p)>7 || butterflyHabitat(world,p.x,p.z)!==pattern)spawn(p);
    origin.copy(butterflies[0].group.position);
    if(origin.distanceTo(p)>9 || time===0)origin.copy(site);
    start={x:p.x,z:p.z};
    change('approach');
  }
  function reset(){
    cluster.visible=false;
    cue.hidden=note.hidden=true;
    site=null;
    clearCover();
    change('away');
  }
  function poseHand(first) {
    glove.group.visible=first && hand>0;
    if(!first){
      hiker.offerHand(hand,perch);
      return;
    }
    // Keep the entire sleeve beyond the landscape camera's 0.5 m near plane.
    // Scale both the eye-relative offset and the model by the same amount.
    glove.group.scale.setScalar(1.85);
    glove.group.position.set(.115+.05*(1-hand),-.135-.32*(1-hand),-.456)
      .multiplyScalar(1.85).applyQuaternion(camera.quaternion).add(camera.position);
    wrist.setFromEuler(rotation.set(.225-.3*(1-hand),.69,.22-.19*(1-hand),'YXZ'));
    glove.group.quaternion.copy(camera.quaternion).multiply(wrist);
    glove.group.localToWorld(perch.copy(glove.tip));
  }
  function drawCue(visible,pad,disturb){
    const rest=phase==='rest', inviting=phase==='approach';
    cue.hidden=!visible || phase==='release';
    cue.disabled=disturb;
    if(!disturb)cue.classList.toggle('quiet',phase==='flutter' && age>9);
    if(cue.hidden){note.hidden=true;return;}
    label(action,rest?'Let fly':inviting?'Lower hand':'Offer hand');
    label($('butterfly-key'),pad?'●':'F');
    const next=patterns.find(p=>!found.has(p.id));
    const message=rest ? patterns[pattern].name+' · '+found.size+'/4' +
      (next ? '  ·  Try '+next.place : '  ·  All colours!') : inviting ? 'Stay still…' : '';
    note.hidden=!message;
    label(note,message);
    if(cue.ariaPressed!==String(rest||inviting))cue.ariaPressed=String(rest||inviting);
  }
  function canOffer(){
    return phase==='approach' || phase==='rest' || phase==='flutter' && !withdrawing && butterflies[0].coverTime<.5;
  }
  function frame(p,dt,{walk,still,first,visible,pad,disturb,sheltered}){
    const holding=phase==='approach' || phase==='rest' || phase==='release';
    const sky=world.livingSky;
    // A moving rain cell can still be overhead when the sky brightens.
    // Leave a gap between retreat and emergence in patchy rain.
    const water=Math.max(sky?.rainHere??0,2*(sky?.hailHere??0));
    const retreat=!!sheltered||water>(withdrawing?.083:.405);
    if(retreat && !holding && (reduced || !site || distance(p,site)>8)){
      if(site || cluster.visible)reset();
      withdrawing=true;
      return;
    }
    travel+=walk;
    if(!site || distance(p,site)>17 || (phase==='flutter' && distance(p,site)>8 && travel>16))spawn(p);
    if(retreat && !withdrawing){
      const taken=new Set();
      for(const [i,b] of butterflies.entries()){
        if(b.coverTime>0)continue;
        b.roost=rainShelter(world,b.group.position,i,taken);
        b.shade=b.roost?world.vegetation?.windCanopy?.(b.roost.x,b.roost.z)??0:0;
      }
    }
    withdrawing=retreat;
    // Only a real soaking delays a return. A passing cloud can reverse
    // a descent immediately. Neighbouring insects take different amounts
    // of sun to warm up, and a shaded root receives less of it.
    const sun=(sky?.day??1)*(1-(sky?.cover??0));
    cluster.visible=holding;
    for(const [i,b] of butterflies.entries()){
      if(retreat){
        b.coverTime=Math.min(coverDuration,b.coverTime+dt);
        if(b.coverTime>=coverDuration && water>.16 && !(i===0&&holding)){
          const delay=.32+3.36*((i*4+1)%9)/8;
          b.chill=Math.min(delay,b.chill+dt*water*1.85);
        }
      }else if(b.coverTime>0){
        const rate=.39+.61*sun*(1-.66*b.shade);
        const wait=Math.min(dt,b.chill/rate);
        b.chill=Math.max(0,b.chill-wait*rate);
        b.coverTime=Math.max(0,b.coverTime-(dt-wait));
      }
      if(b.coverTime<coverDuration)cluster.visible=true;
    }
    if(!cluster.visible){cue.hidden=note.hidden=true;return;}
    const away=distance(p,site);
    time+=dt;age+=dt;
    if((phase==='approach' || phase==='rest') && distance(start,p)>.4)release();
    if(phase==='approach' && age>=1.75){
      change('rest');
      newColour=record(pattern);
      chime(found.size+1,newColour);
    }
    if(phase==='release' && age>=1.45)change('flutter');
    const rest=phase==='rest', leaving=phase==='release', approach=phase==='approach';
    const contact=rest ? 1 : approach ? smooth(age/1.75) : leaving ? 1-smooth(age/1.45) : 0;
    hand=approach?smooth(age/.64):rest?1:leaving?releaseHeight*(1-smooth((age-.16)/.5)):0;
    startled+=((disturb?1:0)-startled)*(1-Math.exp(-dt*(disturb?5:1.5)));
    reach=leaving?depart*contact:contact;
    const load=first?smooth((reach-.97)/.03):0;
    glove.contact(load);
    glove.group.visible=false;
    if(hand>0)poseHand(first);
    const flutter=reduced?time*.37:time;
    grip.time=reduced?0:flutter;
    const complete=found.size===patterns.length;
    for(const [i,b] of butterflies.entries()){
      const {group:g}=b, lead=i===0;
      const arc=lead?contact:0;
      const near=lead?reach:0;
      const scatter=(leaving ? Math.sin(age*Math.PI/1.45) : rest && newColour ? Math.sin(Math.min(1,age/1.95)*Math.PI) : 0);
      const {a,x,z,drop,yaw,roll}=visitorFlight(world,site,i,flutter,scatter,reduced);
      const floor=world.sampleHeight(x,z);
      const y=Math.max(floor+.26,site.y-drop+.37*Math.sin(a*1.8)+.14*Math.cos(a*3.7)+.34*scatter);
      g.position.set(x,y,z);
      if(startled>.002){
        const away=(i%2?1:-1)*startled*(2.6+i*.18);
        g.position.x+=away*Math.cos(p.heading);
        g.position.z+=away*Math.sin(p.heading);
        g.position.y+=startled*(.65+.65*Math.sin(i)**2);
      }
      if(lead && (approach||rest||leaving)){
        if(leaving)g.position.lerp(origin,arc);
        else g.position.lerpVectors(origin,perch,arc);
        const bend=Math.sin(Math.PI*arc)*(reduced?.08:.32);
        g.position.y+=bend;
        g.position.x+=bend*Math.cos(p.heading)*Math.cos(arc*6);
        g.position.z+=bend*Math.sin(p.heading)*Math.cos(arc*6);
      }
      // The visitor on a hand waits for release. The others can still
      // seek shelter, even if the player stays here through the shower.
      const descent=lead && (rest||approach)?0:lead && leaving?Math.min(age,b.coverTime):b.coverTime;
      const dive=descent?shelterApproach(descent,i)*(1-arc):0;
      let heading=yaw;
      if(dive && b.roost){
        // Point away from the clump on the way back out, banking into
        // the orbit. A brief break in a shower can reverse a partial dive.
        const aim=Math.atan2(g.position.x-b.roost.x,g.position.z-b.roost.z)+(retreat?0:Math.PI);
        if(b.bearing==null||dive>.985)b.bearing=aim;
        const change=aim-b.bearing;
        b.bearing+=Math.atan2(Math.sin(change),Math.cos(change))*(1-Math.exp(-16*dt));
        const turn=b.bearing-yaw;
        heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*smooth(dive*2.5);
        g.position.lerp(b.roost,dive);
        g.position.y=Math.max(world.sampleHeight(g.position.x,g.position.z)+.026,
          g.position.y+.14*Math.sin(Math.PI*dive));
      }
      if(!dive)b.bearing=null;
      g.visible=dive<1;
      const beat=flutter*(18+i*.64)+i*1.4;
      const flap=Math.sin(beat);
      const settle=lead && rest ? smooth(age/.35) : 0;
      const wing=.54+flap*(.77-.36*smooth((near-.91)/.09));
      const resting=.44+.31*Math.sin(flutter*2.7)+.12*Math.cos(flutter*1.4);
      const index=complete && i>0 ? i%patterns.length : pattern;
      const stroke=b.stroke??={};
      const fold=smooth((dive-.63)/.36);
      stroke.angle=(wing+(resting-wing)*settle)*(1-fold)+1.43*fold;
      stroke.index=index;
      stroke.onHand=stroke.close=lead && near>.16;
      stroke.flex=-.69*Math.cos(beat)*(1-settle);
      stroke.cup=smooth((flap-.37)/.63)*(1-settle);
      b.fold(stroke.angle,index,stroke.close,0,1-near,lead?load:0,stroke.flex,0,stroke.cup,lead?grip:undefined);
      g.rotation.set(.45+.21*Math.sin(a*2)-.41*dive,heading,roll*(1-dive),'YXZ');
      if(near>0){
        if(first){
          wrist.copy(glove.group.quaternion).multiply(glove.turn);
        }else wrist.setFromEuler(rotation.set(.43,-p.heading+.3,.19,'YXZ'));
        g.quaternion.slerp(wrist,smooth(near));
      }
      const scale=lead?1.2+(first?.65:.2)*near:.81+.21*Math.cos(i*2.4);
      g.scale.setScalar(scale*smooth(time/.48)*Math.max(arc,1-smooth((away-7)/6))*(1-startled*.74*(1-near))*(1-smooth((dive-.77)/.23)));
    }
    drawCue(visible && canOffer() && (phase!=='flutter' || still),pad,disturb);
    // Leave the cue available when the hiker stops by the group.
    if(phase==='flutter' && !still && away<7)age=0;
  }
  function reframe(){
    if(phase!=='away')for(const b of butterflies)fieldWings(b,camera);
  }
  // Frame only a settled first-person visitor. Hand a single position
  // to the field camera so the hiker is free to recompose or zoom out.
  function cameraOptions(){
    if(phase!=='rest' || !glove.group.visible || !cluster.visible)return;
    const aimAt=butterflies[0].group.getWorldPosition(new T.Vector3());
    const fitZoom=aspect=>clamp(1.81*aspect,1,3);
    return {aimAt,zoom:fitZoom(camera.aspect),fitZoom};
  }
  return {offer,frame,reset,reframe,cameraOptions,get present(){return canOffer();},get busy(){return phase==='approach' || phase==='rest' || phase==='release' && hand>0;},
    diagnostics:()=>({phase,pattern:patterns[pattern].id,found:[...found]})};
}

export function createEncounters(options){
  const {scene}=options;
  const root=new T.Group();
  root.name='Free Explore encounters';root.visible=false;scene.add(root);
  const visitors=createVisitors({...options,root});
  const flock=createWindFlock({...options,root});
  const skipping=createSkipping({...options,root});
  let mode=null;
  const last=new T.Vector3();
  function reset(){
    visitors.reset();flock.reset();skipping.reset();
    root.visible=false;mode=null;
  }
  function frame(p,dt,input){
    if(!input.enabled){if(mode)reset();return;}
    if(input.covered || p.mode==='orbit'){
      // Freeze the moment in world space so the player can pan, zoom and
      // save a butterfly or formation in the existing photo gallery.
      root.visible=!!input.photo && mode===p.mode;
      if(root.visible && mode==='walk')visitors.reframe();
      $('explore-actions').hidden=true;
      $('flock-guide').hidden=true;
      skipping.cancel();
      return;
    }
    $('explore-actions').hidden=!input.visible || p.mode!=='walk';
    if(mode!==p.mode || last.distanceTo(p)>(p.mode==='walk'?8:120))reset();
    mode=p.mode;
    last.copy(p);
    root.visible=true;
    if(mode==='walk'){
      skipping.frame(p,dt,{...input,visible:input.visible && !visitors.busy});
      const sky=options.world.livingSky;
      const sheltered=sky && (sky.cover>.45 || sky.day<.55 ||
        (sky.hour<8 || sky.hour>17) && birdWatch(p.x,p.z));
      if(input.wildlife)visitors.frame(p,dt,{...input,sheltered,disturb:skipping.busy || input.cutting});
      else visitors.reset();
    }else if(input.wildlife)flock.frame(p,dt,input);
    else flock.reset();
  }
  return {frame,reset,skipping,cameraOptions:()=>mode==='walk'?visitors.cameraOptions():undefined,
    get busy(){return skipping.busy || visitors.busy;},offer(p){
    if(mode!=='walk'||p.mode!=='walk'||skipping.busy||!visitors.present)return false;
    visitors.offer(p);
    return true;
  },diagnostics:()=>({mode,butterflies:visitors.diagnostics(),flock:flock.diagnostics(),skipping:skipping.diagnostics()})};
}
