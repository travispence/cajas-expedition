// Adapted for Cajas Expedition from River Morning (src/fishing/FishingSim.ts
// launch, integrateLure, stepFlight, stepFightSchool and config.ts).
// Copyright (c) 2026 Prasenjit. MIT, see LICENSE.txt in this directory.
import {Vector3} from '../three.module.js';
import {Rope} from './line.js';

export const step = 1 / 120;
const approach = rate => 1 - Math.exp(-rate * step);
const saturate = v => Math.max(0, Math.min(1, v));
const scale = t => t * t * (3 - 2 * t);
const lineNewtons = 9.6, stiffness = 40, dragFree = .72, dragReeling = 1.2;

// Step in lake metres. Wind acts on the lure's airspeed. The line
// resists payout relative to the reel even in a following wind.
function advance(p,v,shot) {
  const x=v.x-shot.windX,z=v.z-shot.windZ;
  const air=shot.drag*Math.sqrt(x*x+v.y*v.y+z*z);
  const line=(.0023+.00011*Math.min(40,p.distanceTo(shot.origin)))*v.length();
  v.x-=step*(air*x+line*v.x);
  v.y-=step*(9.81+(air+line)*v.y);
  v.z-=step*(air*z+line*v.z);
  p.addScaledVector(v,step);
  if(p.y>0)return false;
  p.addScaledVector(v,-p.y/v.y);
  p.y=0;
  return true;
}

// Preview and actual flight use the same integrator. The assisted flick
// finds a launch speed up to the rod's limit. Carrying on through the
// stroke spends the remaining power along the player's bearing instead.
function launch(origin,target,angler,power,angle,lure,tracePath) {
  const {crosswind=0,tailwind=0}=angler;
  const max=lure.speed;
  const shot={origin:origin.clone(),velocity:new Vector3(),windX:crosswind,windZ:-tailwind,drag:lure.drag};
  const p=new Vector3(),v=new Vector3();
  const dx=target.x-origin.x,dz=target.z-origin.z,d=Math.max(.001,Math.hypot(dx,dz));
  const elevation=Math.max(.1,.32+.16*saturate((d-5)/12)+angle-.55);
  function trace(save=false){
    p.copy(origin);
    v.copy(shot.velocity);
    let ticks=0;
    if(save)shot.path=[p.clone()];
    while(ticks*step<6){
      ticks++;
      const landed=advance(p,v,shot);
      if(save && (landed || ticks%5===0))shot.path.push(p.clone());
      if(landed)return ticks*step;
    }
    throw new RangeError('Cast failed to reach the lake');
  }
  function setSpeed(speed,yaw,pitch){
    const f=speed*Math.cos(pitch);
    shot.velocity.set(f*Math.sin(yaw),speed*Math.sin(pitch),-f*Math.cos(yaw));
  }
  let lo=0,hi=max,yaw=Math.atan2(dx,-dz);
  for(let i=0;i<15 && power<1;i++){
    const speed=(lo+hi)*.5;
    setSpeed(speed,yaw,elevation);
    const time=trace();
    const across=(target.x-p.x)*Math.cos(yaw)+(target.z-p.z)*Math.sin(yaw);
    yaw+=Math.max(-.28,Math.min(.28,across/Math.max(.1,speed*time*.8)));
    if((p.x-origin.x)*dx+(p.z-origin.z)*dz<d*d)lo=speed;
    else hi=speed;
  }
  setSpeed((lo+hi)*.5,yaw,elevation);
  if(power>0){
    v.copy(shot.velocity);
    setSpeed(max,Math.atan2(target.x,-target.z),angle);
    shot.velocity.lerp(v,1-power);
  }
  shot.duration=trace(tracePath);
  shot.x=p.x;
  shot.z=p.z;
  shot.speed=shot.velocity.length();
  shot.loft=Math.asin(shot.velocity.y/shot.speed)*180/Math.PI;
  return shot;
}

export class Tackle {
  rope = new Rope(36);
  tip = new Vector3();
  float = new Vector3();
  velocity = new Vector3();
  direction = new Vector3();
  tension = 0;
  strain = 0;
  turns = 0;
  dragging = false;
  bend = 0;

  preview(target,angler,power,angle,lure,tracePath=true) {
    return launch(this.tip,target,angler,power,angle,lure,tracePath);
  }

  cast(shot) {
    const {tip,float,rope} = this;
    this.shot=shot;
    float.copy(shot.origin);
    this.velocity.copy(shot.velocity);
    rope.rest = .15;
    rope.airDamp = .985;
    rope.airNormalDamp = .9;
    rope.reset(tip.x,tip.y,tip.z,float.x,float.y,float.z);
  }

  flight() {
    const {tip,float,rope,velocity} = this;
    const wet = advance(float,velocity,this.shot);
    if (wet) {
      rope.airDamp = .996;
      rope.airNormalDamp = 1;
      rope.damp(.18);
      rope.kink(.38, float.x);
    }
    rope.rest = Math.max(rope.rest, float.distanceTo(tip) * 1.055);
    return wet;
  }

  line() {
    const {tip,float,rope} = this;
    rope.setStart(tip.x,tip.y,tip.z);
    rope.setEnd(float.x,float.y + .02,float.z);
    const span = float.distanceTo(tip);
    // A few centimetres of slack suit a floating line. Scaling slack
    // indefinitely with range would fold metres of line back on itself.
    rope.drawRest = span + Math.min(.092,span*.023)*(1-scale(saturate(this.tension*2)));
    rope.step(step,true);
    if(this.tension>.2)rope.straighten(approach(145*scale(saturate((this.tension-.2)/.72))));
  }

  hook() {
    this.tension = .28;
    this.recovery = 0;
    this.drive = this.reelRate = 0;
    this.wound = this.paid = this.surge = 0;
    this.hookSet=0;
    this.dragging=false;
    this.strain = 0;
    this.rope.rest = this.tip.distanceTo(this.float) - .45;
  }

  // The school supplies force and direction in metres and newtons. Drag
  // gives line even with the handle stopped. A sudden peak loads the cane
  // before the leader parts, giving time to release the reel.
  fight(school, st, power, steer) {
    const {tip,rope,float,direction} = this;
    // The handle takes up load over a few frames. Opening the hand
    // disengages it immediately, even in the middle of a heavy run.
    this.drive=power?this.drive+(power-this.drive)*approach(18):0;
    const drive=this.drive;
    direction.subVectors(st.mouth,tip);
    const dist = Math.max(1e-3, direction.length());
    direction.multiplyScalar(1 / dist);
    const over = dist - (rope.rest + .6);
    const away = Math.max(0, st.pull.dot(direction));
    const force = st.airborne ? st.maxForce * .3 : st.pullForce * (.25 + .75 * away);
    const leverage = 1 - .23 * Math.max(0, -steer * st.pull.x);
    const pull = 1.25 * Math.tanh(force * leverage / (1.25 * lineNewtons));
    const tight = scale(saturate(1 + over * 2));
    const winding=.26+.14*st.stamina;
    this.windLoad=pull+winding;
    const target = tight * (pull + drive*winding);
    this.tension += (target - this.tension) * approach(9);
    const limit = dragFree + (dragReeling-dragFree)*drive;
    let slip = Math.max(0, this.tension - limit) * 4.5;
    // A fresh fish can slip the drag at the bank. Pay out at the
    // speed of the dash, only while the line is loaded. Turning it
    // ends the dash early and saves the remaining line.
    if(st.phase!=='run')this.surge=0;
    if(this.surge>0){
      const speed=Math.min(3.8,1.8+Math.max(0,st.velocity.dot(direction)));
      const burst=speed*tight*saturate(force/lineNewtons);
      slip=Math.max(slip,Math.min(this.surge/step,burst));
      this.surge=Math.max(0,this.surge-step*slip);
    }
    this.dragging = slip > .04;
    if (this.tension>limit) this.tension -= (this.tension - limit) * approach(6);
    // Take up slack quickly after a clean turn. Near the bank the
    // shorter line leaves less room to wind before the next run.
    this.recovery=Math.max(0,this.recovery-step);
    const open=scale(saturate((dist-3)/12));
    const speed=1.7+open*(st.phase==='tired'?1.64:1.24)+
      saturate(this.recovery*2)*(.57+1.14*open);
    const rate=slip?0:drive*speed*(1-.65*saturate(this.tension));
    // Stop the crank and its feedback at the actual end of the spool.
    const wound=Math.min(Math.max(0,rope.rest-.8),step*rate), paid=step*slip;
    this.wound+=wound;
    this.paid+=paid;
    rope.rest = Math.max(.8,rope.rest+paid-wound);
    this.reelRate=(wound-paid)/step;
    this.turns += (wound-paid)/.16;
    // As the grip opens, the drag absorbs progressively more of the
    // load. There is no trigger detent that makes the line unbreakable.
    // With the handle released, the fish takes line and strain recedes.
    const relief=.78*(1-drive)**2;
    const load=this.tension>1 ? ((this.tension-1)*1.65+.49)*drive-relief : -.78;
    // A light fish cannot load the leader as quickly as a heavy brown.
    const shock = .53+.47*saturate((st.weightKg-.45)/.66);
    // The rod absorbs the strike before the leader takes the full load.
    // Signal the run at once, but give a thumb time to come off the hook
    // button. This reserve is spent once, even if the reel is toggled.
    this.hookSet=saturate(this.hookSet+step/.92);
    this.strain = Math.max(0, this.strain + step * (load>0?load*shock*scale(this.hookSet):load));
    school.setLine(st.fishId, {tip, tension:this.tension * lineNewtons + stiffness * Math.max(0,over)});
    float.copy(st.mouth);
    float.y = Math.max(-.035, float.y);
    this.bend += (.1 + .94 * scale(saturate(this.tension)) - this.bend) * approach(10);
    return this.strain >= 1;
  }
}
