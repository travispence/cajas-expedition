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

function advance(p,v) {
  v.addScaledVector(v, -v.length() * .018 * step);
  v.y -= 9.81 * step;
  p.addScaledVector(v,step);
}

// Solve muzzle speed for the chosen landing mark. Use the flight integrator
// itself so changes to drag and the height of a bank cannot spoil the aim.
function launch(origin,target,velocity) {
  const p = new Vector3();
  const distance = Math.hypot(target.x - origin.x, target.z - origin.z);
  const elevation = .32;
  const dir = new Vector3(target.x - origin.x,0,target.z - origin.z)
    .normalize().multiplyScalar(Math.cos(elevation));
  dir.y = Math.sin(elevation);
  let lo = 0, hi = 32;
  for (let i = 0; i < 14; i++) {
    const speed = (lo + hi) * .5;
    p.copy(origin);
    velocity.copy(dir).multiplyScalar(speed);
    while (p.y > 0) advance(p,velocity);
    const past = p.y / velocity.y;
    const range = Math.hypot(p.x - past * velocity.x - origin.x, p.z - past * velocity.z - origin.z);
    if (range < distance) lo = speed;
    else hi = speed;
  }
  velocity.copy(dir).multiplyScalar((lo + hi) * .5);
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

  cast(target) {
    const {tip,float,rope} = this;
    float.copy(tip);
    launch(float,target,this.velocity);
    rope.rest = .15;
    rope.airDamp = .985;
    rope.airNormalDamp = .9;
    rope.reset(tip.x,tip.y,tip.z,float.x,float.y,float.z);
  }

  flight() {
    const {tip,float,rope,velocity} = this;
    advance(float,velocity);
    const wet = float.y <= 0;
    if (wet) {
      float.addScaledVector(velocity,-float.y / velocity.y);
      float.y = 0;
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
    rope.drawRest = span * (1 + .05 * (1 - scale(saturate(this.tension * 2))));
    rope.step(step,true);
  }

  hook() {
    this.tension = .28;
    this.strain = 0;
    this.rope.rest = this.tip.distanceTo(this.float) - .45;
  }

  // The school supplies force and direction in metres and newtons. Drag
  // gives line even with the handle stopped. A sudden peak loads the cane
  // before the leader parts, giving time to release the reel.
  fight(school, st, reeling, steer) {
    const {tip,rope,float,direction} = this;
    direction.subVectors(st.mouth,tip);
    const dist = Math.max(1e-3, direction.length());
    direction.multiplyScalar(1 / dist);
    const over = dist - (rope.rest + .6);
    const away = Math.max(0, st.pull.dot(direction));
    const force = st.airborne ? st.maxForce * .3 : st.pullForce * (.25 + .75 * away);
    const leverage = 1 - .23 * Math.max(0, -steer * st.pull.x);
    const pull = 1.25 * Math.tanh(force * leverage / (1.25 * lineNewtons));
    const tight = scale(saturate(1 + over * 2));
    const target = tight * (pull + (reeling ? .26 + .14 * st.stamina : 0));
    this.tension += (target - this.tension) * approach(9);
    const limit = reeling ? dragReeling : dragFree;
    const slip = Math.max(0, this.tension - limit) * 4.5;
    this.dragging = slip > .04;
    if (slip) this.tension -= (this.tension - limit) * approach(6);
    const rate = reeling && !slip
      ? 1.7 * (1 - .65 * Math.min(1,this.tension)) * (st.phase === 'tired' ? 1.15 : 1) : 0;
    rope.rest = Math.max(.8, rope.rest + step * (slip - rate));
    this.turns += step * (rate - slip) / .16;
    this.strain = Math.max(0, this.strain + step * (this.tension > 1 ? (this.tension - 1) * 2 + .6 : -.65));
    school.setLine(st.fishId, {tip, tension:this.tension * lineNewtons + stiffness * Math.max(0,over)});
    float.copy(st.mouth);
    float.y = Math.max(-.035, float.y);
    this.bend += (.1 + .94 * scale(saturate(this.tension)) - this.bend) * approach(10);
    return this.strain >= 1;
  }
}
