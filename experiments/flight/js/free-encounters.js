import * as T from '../vendor/three.module.js';
import {clamp} from './motion.js';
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

function createVisitors({world,camera,hiker,reduced,chime,root,flowerBeds=[]}){
  const cluster=new T.Group();
  cluster.name='Butterfly visitors';
  const butterflies=makeButterflies(9), glove=makeGlove();
  cluster.add(glove.group,...butterflies.map(b=>b.group));
  root.add(cluster);
  const {found,record}=collection();
  const cue=$('butterfly-call'), action=$('butterfly-action'), note=$('butterfly-note');
  const perch=new T.Vector3(), origin=new T.Vector3();
  const wrist=new T.Quaternion(), rotation=new T.Euler();
  let site, pattern=0, phase='away', time=0, age=0, travel=0, hand=0, start, newColour=false;
  let startled=0,releaseHeight=0;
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
    travel=0; hand=0; time=0;startled=0;
  }
  function release(){
    origin.copy(butterflies[0].group.position);
    releaseHeight=hand;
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
    wrist.setFromEuler(rotation.set(.18-.3*(1-hand),.64,-.08,'YXZ'));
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
  function frame(p,dt,{walk,still,first,visible,pad,disturb}){
    cluster.visible=true;
    if(!site)spawn(p);
    travel+=walk;
    if(distance(p,site)>17 || (phase==='flutter' && distance(p,site)>8 && travel>16))spawn(p);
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
    glove.group.visible=false;
    if(hand>0)poseHand(first);
    const flutter=reduced?time*.37:time;
    const complete=found.size===patterns.length;
    for(const [i,b] of butterflies.entries()){
      const {group:g}=b, lead=i===0, a=i*2.4+flutter*(.72+.11*(i%4));
      const arc=lead?contact:0;
      const scatter=(leaving ? Math.sin(age*Math.PI/1.45) : rest && newColour ? Math.sin(Math.min(1,age/1.95)*Math.PI) : 0);
      const radius=(lead?.66:1.05+.55*Math.sin(i*1.7+flutter*.55))*(1+scatter*.85);
      const x=site.x+radius*Math.cos(a), z=site.z+.8*radius*Math.sin(a);
      const floor=world.sampleHeight(x,z);
      const y=Math.max(floor+.26,site.y+.37*Math.sin(a*1.8)+.14*Math.cos(a*3.7)+.34*scatter);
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
      const flap=Math.sin(flutter*(18+i*.64)+i*1.4);
      const settle=lead && rest ? smooth(age/.35) : 0;
      const wing=.54+flap*.77;
      const resting=.44+.31*Math.sin(flutter*2.7)+.12*Math.cos(flutter*1.4);
      const index=complete && i>0 ? i%patterns.length : pattern;
      b.fold(wing+(resting-wing)*settle,index,lead && arc>.16);
      g.rotation.set(.45+.21*Math.sin(a*2),a+Math.PI,.4*Math.sin(a),'YXZ');
      if(arc>0){
        if(first){
          wrist.setFromEuler(rotation.set(.63,.26,-.13,'YXZ')).premultiply(camera.quaternion);
        }else wrist.setFromEuler(rotation.set(.43,-p.heading+.3,.19,'YXZ'));
        g.quaternion.slerp(wrist,smooth(arc));
      }
      const scale=lead?1.2+(first?.65:.2)*arc:.81+.21*Math.cos(i*2.4);
      g.scale.setScalar(scale*smooth(time/.48)*Math.max(arc,1-smooth((away-7)/6))*(1-startled*.74));
    }
    drawCue(visible && (phase!=='flutter' || still),pad,disturb);
    // Leave the cue available when the hiker stops by the group.
    if(phase==='flutter' && !still && away<7)age=0;
  }
  return {offer,frame,reset,get present(){return phase!=='away';},get busy(){return phase==='approach' || phase==='rest' || phase==='release' && hand>0;},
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
      if(input.wildlife && (!sheltered || visitors.busy))visitors.frame(p,dt,{...input,disturb:skipping.busy || input.cutting});
      else visitors.reset();
    }else if(input.wildlife)flock.frame(p,dt,input);
    else flock.reset();
  }
  return {frame,reset,skipping,get busy(){return skipping.busy || visitors.busy;},offer(p){
    if(mode!=='walk'||p.mode!=='walk'||skipping.busy||!visitors.present)return false;
    visitors.offer(p);
    return true;
  },diagnostics:()=>({mode,butterflies:visitors.diagnostics(),flock:flock.diagnostics(),skipping:skipping.diagnostics()})};
}
