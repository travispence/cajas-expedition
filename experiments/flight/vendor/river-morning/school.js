// Adapted for Cajas Expedition from River Morning (src/fish/FishSim.ts & species.ts).
// Copyright (c) 2026 Prasenjit. MIT, see LICENSE.txt in this directory.
import * as THREE from '../three.module.js';
import {rng} from './habitat.js';

// The three fish in the Cajas field guide. Lengths are in metres.
const SPECIES = {
  catfish: {
    id:'catfish', name:'preñadilla', bottom:true,
    modelLength:.18, mouth:[0,-.004,.07], fultonK:1.06,
    boldness:.21, caution:1.24, jumpiness:0, depthBand:[.84,.95], fightPower:.88, sulks:false,
  },
  brown: {
    id: 'brown', name: 'brown trout',
    modelLength: 0.45, noseZ: 0.1776,
    mouth: [0, 0.0015, 0.1776],
    fultonK: 1.007,
    size: [0.28, 0.4, 0.56], boldness: 0.35, caution: 1.3, jumpiness: 0.12, depthBand: [0.55, 0.95], fightPower: 1.1, sulks: true,
  },
  rainbow: {
    id: 'rainbow', name: 'rainbow trout',
    modelLength: 0.4, noseZ: 0.1542,
    mouth: [0, -0.0024, 0.1542],
    fultonK: 0.967,
    size: [0.26, 0.36, 0.48], boldness: 0.55, caution: 1.0, jumpiness: 0.55, depthBand: [0.25, 0.75], fightPower: 1.15, sulks: false,
  },
};
export const SWIM = {
  wavelength: 0.95,
  hover: { amp: 0.03, hz: 1.2 },
  hold: { amp: 0.05, hz: 1.6 },
  cruise: { amp: 0.08, hz: 2.0 },
  burst: { amp: 0.12, hz: 6.0 },
  line: { amp: 0.14, hz: 3.5 },
};

/** Weight in kg from the length (m) with the species' condition factor. */
export const weightKg = (sp, length) => (sp.fultonK * (length * 100) ** 3) / 100 / 1000;

const TAU = Math.PI * 2;
const G = 9.81;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Fish {
  length;
  scale;
  weight;
  pos = new THREE.Vector3();
  /** ground velocity (m/s) */
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  yawRate = 0;
  state = 'hold';
  stateT = 0;
  stateDur = 0;
  /** time spent close to the lure in this inspection (the look only starts once it got there) */
  lookT = 0;
  tgt = new THREE.Vector3();
  tgtSpeed = 0;
  /** swim animation (FishSchool feeds these to the vertex shader) */
  phase;
  amp = SWIM.hold.amp;
  freq = SWIM.hold.hz;
  bend = 0;
  finPhase;
  finAmp = 0.5;
  visible = true;
  /** the renderer's refraction pre-warp (FishMaterial.ts) needs the whole body under the surface */
  prewarp = true;
  /** seconds since it left the surface in a leap */
  airT = 0;
  spookedUntil = -1;
  lureCooldown = 0;
  alarm = 0;
  hunger;
  nextFeed;
  roseAt = -Infinity;
  /** slow sway phases while holding or hovering */
  sway;
  refugeP = new THREE.Vector3();
  fight = null;
  /** transform while held by the angler (land()) */
  heldPos = new THREE.Vector3();
  heldQuat = new THREE.Quaternion();
  heldScale = 1;
  /** sag of the body between the hands, a fraction of its length (FishMaterial) */
  heldSag = 0;
  /** set when jumping or rising: the surface event is sent once */
  flags = 0;

  constructor(id, sp, home, length, r) {
    Object.assign(this, {id, sp, home});
    this.length = length;
    this.scale = length / sp.modelLength;
    this.weight = weightKg(sp, length);
    this.phase = r() * TAU;
    this.finPhase = r() * TAU;
    this.hunger = 0.4 + r() * 0.6;
    this.nextFeed = 2 + r() * 8;
    this.sway = [r() * TAU, r() * TAU, r() * TAU];
  }

  get busy() {
    return this.state === 'hooked' || this.state === 'held' || this.state === 'gone' || this.state === 'bite' || this.state === 'take'
      || this.state === 'jump' || this.state === 'rise';
  }

  get calm() {
    return this.state === 'hold' || this.state === 'cruise' || this.state === 'hover' || this.state === 'feed' || this.state === 'return';
  }

  /** world-space mouth (hook) position */
  mouth(out, q) {
    const m = this.sp.mouth;
    return out.set(m[0], m[1], m[2]).multiplyScalar(this.scale).applyQuaternion(q).add(this.pos);
  }

  setFlag(bit, on) {
    this.flags = on ? this.flags | bit : this.flags & ~bit;
  }

  hasFlag(bit) {
    return (this.flags & bit) !== 0;
  }
}

const F_SURFACED = 1;
const F_ENTERED = 2;

/** First splash and repeat interval while thrashing on the surface (seconds). */
const THRASH_BEAT = { first: 0.08, period: 0.38 };
/** a fish in the air sheds a curtain of water off its tail for this long after it leaves the surface (s) */
const TRAIL_TIME = 0.3;
/** One school: the distribution of the river's trout and their minds. */
export class FishSim {
  fish = [];
  outbox = [];
  /** called when a fish closes its mouth on the lure */
  onBite = null;
  /** called when a bite was not hooked in time (the fish spat the lure) or a hooked fish threw the hook */
  onLoose = null;
  /** called when a fish goes for the lure (it closes its mouth on it a moment later) */
  onTake = null;
  time = 0;
  r;
  w = { waterY: 0, bedY: 0, depth: 0, flowX: 0, flowZ: 0, speed: 0 };
  w2 = { waterY: 0, bedY: 0, depth: 0, flowX: 0, flowZ: 0, speed: 0 };
  cur = { x: 0, z: 0 };
  dir2 = { x: 0, z: 0 };
  lure = null;
  lurePrev = new THREE.Vector3();
  player = new THREE.Vector3(1e6, 0, 1e6);
  playerSpeed = 0;
  playerOn = false;
  nextRise;
  nextJump;
  fightDrain;
  q = new THREE.Quaternion();
  e = new THREE.Euler(0, 0, 0, 'YXZ');
  v3 = new THREE.Vector3();
  v3b = new THREE.Vector3();
  desired = new THREE.Vector3();

  constructor(habitat, o = {}) {
    this.habitat = habitat;
    this.r = rng(o.seed ?? 20261009);
    this.fightDrain = o.fightDrain ?? 1;
    this.nextRise = 1.1 + this.r() * 1.8;
    this.nextJump = 14 + this.r() * 20;

    for (const home of habitat.stations) {
      const f = new Fish(this.fish.length, SPECIES[home.kind], home, home.length, this.r);
      this.fish.push(f);
      this.placeAtHome(f);
    }
  }

  placeAtHome(f) {
    const H = this.habitat, w = this.w, st = f.home;
    H.at(st.x, st.z, w);
    f.pos.set(st.x, st.holds ? this.holdY(f, w) : this.cruiseY(f, w, this.r()), st.z);
    // The first cruise can fall back to home on a shallow or enclosed shelf.
    st.y = f.pos.y;
    f.vel.set(0, 0, 0);
    // face into the current, or a random way in slack water
    const u = Math.hypot(w.flowX, w.flowZ);
    f.yaw = u > 0.05 ? Math.atan2(-w.flowX, -w.flowZ) : this.r() * TAU;
    f.stateT = 0;
    f.stateDur = 0;
    f.tgt.copy(f.pos);
    if (st.holds) f.state = 'hold';
    else {
      f.state = 'cruise';
      this.pickCruiseTarget(f);
    }
  }

  /** a holding trout lies a little above the bed, where the current is slower (or suspended, if its lie says so) */
  holdY(f, w) {
    if (f.home.suspend !== undefined) return clamp(w.waterY - f.home.suspend, w.bedY + 0.05, w.waterY - 0.08 * f.scale - 0.04);
    return clamp(w.bedY + 0.06 * f.scale + 0.05 + Math.min(0.1, w.depth * 0.12), w.bedY + 0.05, w.waterY - 0.08 * f.scale - 0.04);
  }

  /** a cruiser keeps to its species' band of the water column */
  cruiseY(f, w, u) {
    const [a, b] = f.sp.depthBand;
    const frac = a + (b - a) * u;
    return clamp(w.waterY - w.depth * frac, w.bedY + 0.07 * f.scale + 0.05, w.waterY - 0.07 * f.scale - 0.08);
  }

  // inputs

  /** The player (angler) position, and how fast they move; null: nobody near the water. */
  setPlayer(p, dt = 0) {
    if (!p) {
      this.playerOn = false;
      return;
    }
    if (this.playerOn && dt > 0) this.playerSpeed = smooth(this.playerSpeed, Math.hypot(p.x - this.player.x, p.z - this.player.z) / dt, 4, dt);
    this.player.set(p.x, p.y, p.z);
    this.playerOn = true;
  }

  setLure(l) {
    if (l && this.lure) this.lurePrev.set(this.lure.x, this.lure.y, this.lure.z);
    else if (l) this.lurePrev.set(l.x, l.y, l.z);
    this.lure = l ? { ...l } : null;
    if (!l) {
      for (const f of this.fish) {
        if (f.state === 'inspect' || f.state === 'take') this.setState(f, 'refuse', 1.5);
        if (f.state === 'bite') this.loose(f, 'spat');
      }
    }
  }

  /**
   * Something hit the water at (x, z). strength 1 is a fish leaping clear, 0.3 a lure landing, 0.1 a rise.
   * Hard splashes scatter every trout within a few metres; a plop only startles the nearest and draws the others.
   */
  splash(x, z, strength) {
    for (const f of this.fish) {
      if (f.state === 'hooked' || f.state === 'held' || f.state === 'gone') continue;
      const d = Math.hypot(f.pos.x - x, f.pos.z - z);
      if (strength >= 0.45) {
        if (d < 2 + 5 * strength * f.sp.caution) this.spook(f, x, z, 18 + 30 * Math.min(strength, 1.5) * this.r());
      } else if (strength >= 0.08) {
        if (d < (0.9 + 1.6 * strength) * f.sp.caution) this.startle(f, x, z);
        else if (d < 5 && f.calm) f.lureCooldown = Math.max(0, f.lureCooldown - 3); // curious
      }
    }
  }

  /** Strike: set the hook in the fish that holds the lure. Returns false if that fish no longer has it. */
  hook(fishId) {
    const f = this.fish[fishId];
    if (!f || f.state !== 'bite') return false;
    const maxForce = (2 + 12 * f.weight) * f.sp.fightPower;
    const st = {
      fishId: f.id, species: f.sp.id, lengthM: f.length, weightKg: f.weight, mouth: new THREE.Vector3(), velocity: new THREE.Vector3(),
      pull: new THREE.Vector3(1, 0, 0), pullForce: 0, maxForce, stamina: 1, phase: 'run', airborne: false, landable: false, thrashes: 0,
    };
    f.fight = {
      phase: 'run', phaseT: 0, phaseDur: 0, dir: new THREE.Vector3(1, 0, 0), effort: 1, stamina: 1, maxForce, tension: 0,
      tip: new THREE.Vector3(this.player.x, this.player.y, this.player.z), lineAge: 99, slackT: 0, thrashT: 0, slapAt: 0, pullNow: 0, state: st,
    };
    this.setState(f, 'hooked', 0);
    this.nextRun(f, true);
    // the others saw the commotion
    for (const o of this.fish) if (o !== f && (o.state === 'inspect' || o.state === 'take')) this.setState(o, 'refuse', 2);
    return true;
  }

  /** Line input for a hooked fish, every frame of the fight. */
  setLine(fishId, line) {
    const fi = this.fish[fishId]?.fight;
    if (!fi) return;
    fi.tip.set(line.tip.x, line.tip.y, line.tip.z);
    fi.tension = Math.max(0, line.tension);
    fi.lineAge = 0;
  }

  fightState(fishId) {
    return this.fish[fishId]?.fight?.state ?? null;
  }

  // Cajas: side pressure can turn a fish across its run. The open angle
  // gives the angler a short stretch of softer line in which to wind.
  turn(fishId,side) {
    const fi=this.fish[fishId]?.fight;
    if(!fi || (fi.phase!=='run' && fi.phase!=='sulk'))return false;
    fi.dir.set(side,0,.42).normalize();
    fi.cover=null;
    fi.phase='rest';
    fi.phaseT=0;
    fi.phaseDur=1.65;
    fi.effort=.12;
    fi.stamina=Math.max(0,fi.stamina-.11*Math.min(1,this.fightDrain/3));
    return true;
  }

  /** The line broke or the angler gave up: the fish is free and bolts. */
  unhook(fishId) {
    const f = this.fish[fishId];
    if (!f || f.state !== 'hooked') return;
    f.fight = null;
    this.spook(f, this.player.x, this.player.z, 30 + 30 * this.r());
  }

  /** Save the landing position and hold this fish until the angler releases it. */
  land(fishId) {
    const f = this.fish[fishId];
    if (!f || (f.state !== 'hooked' && f.state !== 'bite')) return null;
    f.fight = null;
    f.heldPos.copy(f.pos);
    this.q.setFromEuler(this.e.set(-f.pitch, f.yaw, f.roll, 'YXZ'));
    f.heldQuat.copy(this.q);
    f.heldScale = 1;
    this.setState(f, 'held', 0);
    return f;
  }

  release(fishId, at) {
    const f = this.fish[fishId];
    if (!f || f.state !== 'held') return;
    const x = at?.x ?? f.heldPos.x, z = at?.z ?? f.heldPos.z;
    this.habitat.at(x, z, this.w);
    f.pos.set(x, this.w.depth > 0 ? Math.max(this.w.bedY + 0.06, this.w.waterY - 0.12) : f.heldPos.y, z);
    f.vel.set(0, 0, 0);
    this.e.setFromQuaternion(f.heldQuat, 'YXZ');
    f.yaw = this.e.y;
    f.pitch = 0;
    f.roll = 0;
    this.setState(f, 'hover', 0);
    this.spook(f, this.player.x, this.player.z, 40 + 30 * this.r());
  }

  update(dt) {
    if (dt <= 0) return;
    // long frames are split so the steering stays stable
    const steps = Math.max(1, Math.ceil(dt / (1 / 30)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) this.step(h);
  }

  step(dt) {
    this.time += dt;
    const t = this.time;
    this.scheduleSurfaceLife(t);
    for (const f of this.fish) {
      f.stateT += dt;
      f.lureCooldown = Math.max(0, f.lureCooldown - dt);
      this.perceive(f, dt);
      this.think(f, dt);
      this.move(f, dt);
      this.animate(f, dt);
    }
    if (this.lure) this.lurePrev.set(this.lure.x, this.lure.y, this.lure.z);
  }

  // Unprompted rises and jumps while scouting the pool.
  scheduleSurfaceLife(t) {
    if (!this.lure && !this.feedingQuiet && t >= this.nextRise) {
      this.nextRise = t + (this.scouting ? 5.5 + this.r() * 5 : 2.5 + this.r() * 3.5);
      // In open lake water a trout suspended near the surface can feed
      // even when the bottom lies well out of sight below the kayak.
      const c = this.fish.filter((f) => !f.sp.bottom && f.calm && f.spookedUntil < t &&
        (this.scouting ? f.pos.y > -.96 && t-f.roseAt>10 : this.habitat.depthAt(f.pos.x, f.pos.z) < 1.7));
      const framing = this.scouting && this.inView;
      const seen = framing ? c.filter(framing) : this.playerOn ?
        c.filter((f) => Math.hypot(f.pos.x - this.player.x, f.pos.z - this.player.z) < 16) : [];
      const from = seen.length && (framing || this.r() < 0.75) ? seen : c;
      if (from.length) this.startRise(from[Math.floor(this.r() * from.length)]);
    }
    if (!this.lure && !this.quiet && t >= this.nextJump) {
      this.nextJump = t + 22 + this.r() * 23;
      const c = this.fish.filter((f) => !f.sp.bottom && f.calm && f.spookedUntil < t && this.habitat.depthAt(f.pos.x, f.pos.z) > 0.5);
      let total = 0;
      for (const f of c) total += f.sp.jumpiness;
      let pick = this.r() * total;
      for (const f of c) {
        pick -= f.sp.jumpiness;
        if (pick <= 0) { this.startJump(f, 2.6 + this.r() * 1.0); break; }
      }
    }
  }

  // perception

  perceive(f, dt) {
    if (f.busy || f.state === 'flee' || f.state === 'hide') {
      f.alarm = 0;
      return;
    }
    // the player: close to the edge, tall above the water, or walking fast toward it
    if (this.playerOn) {
      const H = this.habitat;
      const d = Math.hypot(f.pos.x - this.player.x, f.pos.z - this.player.z);
      H.at(f.pos.x, f.pos.z, this.w);
      const tall = clamp((this.player.y - this.w.waterY) / 1.7, 0, 1.4);
      const near = smoothstep(4.2, 1.6, d) * (0.45 + 0.55 * tall);
      const fast = smoothstep(7.5, 3.0, d) * clamp((this.playerSpeed - 0.6) / 1.4, 0, 1);
      f.alarm += (near * 1.1 + fast * 2.2) * f.sp.caution * dt;
    }
    f.alarm = Math.max(0, f.alarm - 0.35 * dt);
    if (f.alarm > 1) {
      f.alarm = 0;
      this.spook(f, this.player.x, this.player.z, 25 + 35 * this.r());
      // a bolting trout spooks its neighbours
      for (const o of this.fish) {
        if (o !== f && o.calm && o.pos.distanceTo(f.pos) < 2.6) o.alarm += 0.7;
      }
      return;
    }
  }

  // A trout must see a real presentation. The host chooses at most one new
  // follower, from this school's eligible fish, using sight and lure motion.
  inspect(f,travel=0) {
    if (!f.calm || f.lureCooldown > 0 || f.spookedUntil > this.time) return;
    this.setState(f, 'inspect', f.sp.sulks ? 1.1 : .62);
    f.approachTime=travel;
    f.lureCooldown = 2.5;
  }

  spook(f, x, z, seconds) {
    // on the line the fight steers it
    if (f.fight || f.state === 'held' || f.state === 'gone') return;
    if (f.state === 'bite') {
      this.loose(f, 'spat');
      return;
    }
    f.spookedUntil = Math.max(f.spookedUntil, this.time + seconds * .17);
    f.roseAt = -Infinity;
    if ((f.state === 'jump' || f.state === 'hooked') && f.hasFlag(F_SURFACED) && !f.hasFlag(F_ENTERED)) {
      // in the air (a leap, or off the line mid-leap): it bolts once it is back in the water
      if (f.state === 'hooked') this.setState(f, 'jump', 3);
      return;
    }
    let ax = f.pos.x - x, az = f.pos.z - z;
    const l = Math.hypot(ax, az) || 1;
    ax /= l;
    az /= l;
    const deep = 0.95;
    const r = this.habitat.refuge(f.pos.x, f.pos.z, ax, az, 3.2, deep, this.dir2);
    this.habitat.at(r.x, r.z, this.w);
    f.refugeP.set(r.x, this.w.depth > 0 ? Math.max(this.w.bedY + 0.08 * f.scale + 0.06, this.w.waterY - this.w.depth * 0.8) : f.pos.y, r.z);
    // the first dash goes straight away from the threat, then it swims to cover
    f.tgt.set(f.pos.x + ax * 1.6, f.pos.y - 0.1, f.pos.z + az * 1.6);
    f.tgtSpeed = 1.7 + this.r() * 1.0;
    this.setState(f, 'flee', 0.45 + this.r() * 0.45);
  }

  startle(f, x, z) {
    if (!f.calm && f.state !== 'inspect' && f.state !== 'rise') return;
    f.roseAt = -Infinity;
    let ax = f.pos.x - x, az = f.pos.z - z;
    const l = Math.hypot(ax, az) || 1;
    ax /= l;
    az /= l;
    f.tgt.set(f.pos.x + ax * 0.7, f.pos.y, f.pos.z + az * 0.7);
    f.tgtSpeed = 1.2;
    this.setState(f, 'startle', 0.4);
  }

  startRise(f) {
    this.habitat.at(f.pos.x, f.pos.z, this.w);
    const up = Math.hypot(this.w.flowX, this.w.flowZ) > 0.05 ? 0.25 : 0;
    const u = Math.hypot(this.w.flowX, this.w.flowZ) || 1;
    f.tgt.set(f.pos.x - (this.w.flowX / u) * up, this.w.waterY, f.pos.z - (this.w.flowZ / u) * up);
    f.tgtSpeed = 0.55 + this.r() * 0.3;
    f.setFlag(F_SURFACED, false);
    this.setState(f, 'rise', 4);
  }

  /** Leap clear of the water: `v` is the vertical speed at the surface (2.6 m/s clears ~0.35 m). */
  startJump(f, v) {
    this.aimLeap(f, f.yaw, v);
    this.setState(f, 'jump', 3);
  }

  // The lake patch is much smaller than a river reach. Check the run-up
  // and landing, including the trip to the surface from a deep lie.
  aimLeap(f, heading, v) {
    f.setFlag(F_SURFACED, false);
    f.setFlag(F_ENTERED, false);
    const reach = 0.9 * (2 * v / G - f.pos.y / v + 0.25);
    f.tgt.set(0, v, 0);
    for (const turn of [0, 0.65, -0.65, 1.4, -1.4, Math.PI]) {
      const x = Math.sin(heading + turn), z = Math.cos(heading + turn);
      if ([0.25, 0.5, 0.75, 1].every(k =>
        this.habitat.depthAt(f.pos.x + k * reach * x, f.pos.z + k * reach * z))) {
        f.tgt.set(x, v, z);
        break;
      }
    }
  }

  loose(f, why) {
    f.fight = null;
    // out of 'bite' first: spook() hands a fish that holds the lure back to loose()
    if (f.state === 'bite') this.setState(f, 'refuse', 0);
    this.spook(f, this.player.x, this.player.z, why === 'spat' ? 10 + 15 * this.r() : 30 + 30 * this.r());
    this.onLoose?.(f.id, why);
  }

  setState(f, s, dur) {

    f.state = s;
    f.stateT = 0;
    f.stateDur = dur;
    f.lookT = 0;
  }

  // decisions

  think(f, dt) {
    const H = this.habitat, w = this.w, t = this.time;
    switch (f.state) {
      case 'hold': {
        // a lie in the current: sway on station, dart out to intercept drifting food now and then
        H.at(f.home.x, f.home.z, w);
        const [a, b, c] = f.sway;
        const u = Math.hypot(w.flowX, w.flowZ) || 1;
        const tx = w.flowX / u, tz = w.flowZ / u;
        const lat = 0.1 * Math.sin(t * 0.43 + a) + 0.05 * Math.sin(t * 1.1 + b);
        const along = 0.07 * Math.sin(t * 0.31 + c);
        f.tgt.set(f.home.x - tz * lat + tx * along, this.holdY(f, w) + 0.03 * Math.sin(t * 0.7 + a), f.home.z + tx * lat + tz * along);
        f.tgtSpeed = 0.5;
        if (!f.sp.bottom && !this.feedingQuiet && t > f.nextFeed) {
          f.nextFeed = t + 4 + this.r() * 10;
          // mostly up and out to meet the drift; now and then it drops back under a bit of food first
          const side = (this.r() - 0.5) * 1.1, upstream = this.r() < 0.25 ? -(0.35 + this.r() * 0.45) : 0.3 + this.r() * 0.5;
          f.tgt.set(f.home.x - tx * upstream - tz * side, Math.min(w.waterY - 0.1, f.pos.y + 0.08 + this.r() * 0.18), f.home.z - tz * upstream + tx * side);
          f.tgtSpeed = 0.7 + this.r() * 0.5;
          this.setState(f, 'feed', 0.6 + this.r() * 0.6);
        }
        break;
      }
      case 'feed':
        if (f.stateT > f.stateDur || f.pos.distanceTo(f.tgt) < 0.08) this.setState(f, f.home.holds ? 'hold' : 'hover', 2 + this.r() * 4);
        break;
      case 'cruise':
        if (f.pos.distanceTo(f.tgt) < 0.25 || f.stateT > 20) {
          // arrived (or lost): hover a while
          this.setState(f, 'hover', 2 + this.r() * 7);
          f.tgt.copy(f.pos);
        }
        break;
      case 'hover': {
        H.at(f.pos.x, f.pos.z, w);
        // tiny drift around the hover point, a slow turn now and then
        f.tgtSpeed = 0.08;
        if (f.stateT > f.stateDur) {
          if (f.home.holds) this.setState(f, 'hold', 0);
          else {
            this.setState(f, 'cruise', 0);
            this.pickCruiseTarget(f);
          }
        }
        break;
      }
      case 'startle':
        if (f.stateT > f.stateDur) this.setState(f, f.home.holds ? 'hold' : 'hover', 1.5 + this.r() * 2);
        break;
      case 'flee':
        if (f.stateT > f.stateDur) {
          // the dash is over: swim to cover
          f.tgt.copy(f.refugeP);
          f.tgtSpeed = 0.6 + this.r() * 0.3;
          this.setState(f, 'hide', 0);
        }
        break;
      case 'hide':
        if (f.pos.distanceTo(f.refugeP) < 0.4) f.tgtSpeed = 0.1;
        if (t > f.spookedUntil) {
          f.tgt.set(f.home.x, f.home.y, f.home.z);
          f.tgtSpeed = 0.3 + this.r() * 0.15;
          this.setState(f, 'return', 0);
        }
        break;
      case 'return':
        H.at(f.home.x, f.home.z, w);
        f.tgt.set(f.home.x, f.home.holds ? this.holdY(f, w) : f.home.y, f.home.z);
        if (Math.hypot(f.pos.x - f.home.x, f.pos.z - f.home.z) < (f.home.holds ? 0.3 : f.home.range * 0.6)) {
          if (f.home.holds) this.setState(f, 'hold', 0);
          else this.setState(f, 'hover', 1 + this.r() * 3);
        }
        break;
      case 'rise': {
        // tilts up until the snout breaks the surface, a sip, back down
        H.at(f.pos.x, f.pos.z, w);
        if (!f.hasFlag(F_SURFACED)) {
          // the snout stops just under the film (a sip): the ring says the rest
          f.tgt.y = w.waterY - 0.015 - f.sp.noseZ * f.scale * Math.sin(0.5);
          const m = this.mouthNow(f);
          if (m.y >= w.waterY - 0.03 || f.stateT > 3) {
            f.setFlag(F_SURFACED, true);
            f.roseAt=t;
            this.outbox.push({ x: m.x, z: m.z, strength: 0.06 + 0.12 * clamp((f.length - 0.2) / 0.3, 0, 1), kind: 'rise', size: f.length, fishId:f.id });
            f.stateT = 0;
            f.stateDur = 0.5;
          }
        } else if (f.stateT > f.stateDur) {
          f.tgt.set(f.home.x, f.home.holds ? this.holdY(f, w) : f.home.y, f.home.z);
          this.setState(f, f.home.holds ? 'return' : 'hover', 2 + this.r() * 3);
        }
        break;
      }
      case 'jump':
        // movement handles the ballistic flight; leave once back under and slowed (bolting if spooked meanwhile)
        if ((f.hasFlag(F_ENTERED) && f.stateT > 0.6) || f.stateT > 4) {
          if (f.spookedUntil > t) this.spook(f, this.player.x, this.player.z, f.spookedUntil - t);
          else {
            f.tgt.copy(f.pos);
            this.setState(f, f.home.holds ? 'return' : 'hover', 2);
          }
        }
        break;
      case 'inspect': {
        const L = this.lure;
        if (!L) { this.setState(f, 'refuse', 1); break; }
        // hang behind and a little below the lure, now and then nose right up to it
        const lv = this.v3.set(L.x - this.lurePrev.x, L.y - this.lurePrev.y, L.z - this.lurePrev.z);
        const lsp = lv.length() / Math.max(dt, 1e-3);
        let bx = f.pos.x - L.x, bz = f.pos.z - L.z;
        if (lsp > 0.05) { bx = -lv.x; bz = -lv.z; }
        const bl = Math.hypot(bx, bz) || 1;
        const close = Math.sin(f.stateT * 2.3) > 0.75 ? 0.12 : 0.32 + 0.1 * Math.sin(f.stateT * 0.9);
        const ahead = f.length * 0.42;
        f.tgt.set(L.x + (bx / bl) * (close + ahead), L.y - 0.06, L.z + (bz / bl) * (close + ahead));
        H.at(f.tgt.x, f.tgt.z, w);
        if (w.depth > 0) f.tgt.y = clamp(f.tgt.y, w.bedY + 0.06 * f.scale + 0.04, w.waterY - 0.05 * f.scale - 0.03);
        const distance = f.pos.distanceTo(f.tgt);
        const near = distance < 0.3 + f.length * 0.5;
        if (near) f.lookT += dt;
        // An offshore feeding pass takes time. The trout still has to
        // swim to the presentation and inspect it before it can strike.
        const cruise=f.approachTime>0 && distance>2;
        const speed=distance>6 ? clamp(f.length*6.4,2.18,2.75) : 1.82;
        f.tgtSpeed = (near ? 0.35 : cruise?speed:1.18) + lsp;
        if (!near && f.stateT > f.stateDur + 3.5 + f.approachTime) this.setState(f, 'refuse', 1.5);
        else if (f.lookT > f.stateDur) {
          const taker = this.fish.some((o) => o !== f && (o.state === 'take' || o.state === 'bite' || o.state === 'hooked'));
          const taking=L.accept(f);
          // On the first refusal, give the angler a moment to twitch a
          // stationary lure. A good drift still gets an immediate take.
          if(!taker && !taking && f.lookT<f.stateDur+1.55)break;
          if (!taker && taking) {
            f.tgtSpeed = 0.9 + this.r() * 0.6;
            this.setState(f, 'take', 1.45);
            this.onTake?.(f.id);
          } else this.setState(f, 'refuse', 1.5 + this.r());
        }
        break;
      }
      case 'take': {
        const L = this.lure;
        if (!L) { this.setState(f, 'refuse', 1); break; }
        const m = this.mouthNow(f);
        // aim the mouth (not the centre) at the lure
        f.tgt.set(f.pos.x + (L.x - m.x), f.pos.y + (L.y - m.y), f.pos.z + (L.z - m.z));
        if (Math.hypot(L.x - m.x, L.y - m.y, L.z - m.z) < 0.068 + 0.033 * f.scale) {
          const win = (L.strikeTime?.(f) ?? (f.sp.sulks ? 1.35 : 1.7)) + this.r() * .2;
          this.setState(f, 'bite', win);
          f.hunger = Math.max(0.2, f.hunger - 0.3);
          this.onBite?.({
            fishId: f.id, species: f.sp.id, name: f.sp.name, lengthM: f.length, weightKg: f.weight,
            x: L.x, y: L.y, z: L.z, window: win, strength: L.kind === 'bobber' ? 0.35 + 0.4 * this.r() : 0.7 + 0.3 * this.r(),
          });
        } else if (f.stateT > f.stateDur) this.setState(f, 'refuse', 1.5);
        break;
      }
      case 'bite': {
        const L = this.lure;
        if (!L) { this.loose(f, 'spat'); break; }
        const m = this.mouthNow(f);
        f.tgt.set(f.pos.x + (L.x - m.x), f.pos.y + (L.y - m.y), f.pos.z + (L.z - m.z));
        if (f.stateT > f.stateDur) this.loose(f, 'spat');
        break;
      }
      case 'refuse':
        if (f.stateT < 0.05) {
          // turn away and drift off
          f.tgt.set(f.pos.x - Math.sin(f.yaw) * 0.8 + (this.r() - 0.5), f.pos.y - 0.05, f.pos.z - Math.cos(f.yaw) * 0.8 + (this.r() - 0.5));
          f.tgtSpeed = 0.35;
        }
        if (f.stateT > f.stateDur) {
          f.tgt.set(f.home.x, f.home.y, f.home.z);
          f.tgtSpeed = 0.3;
          this.setState(f, 'return', 0);
        }
        break;
      case 'hooked':
        this.fightThink(f, dt);
        break;
      case 'held':
        break;
    }
  }

  pickCruiseTarget(f) {
    const H = this.habitat, w = this.w;
    // mostly near home, now and then a longer round of the pool
    const far = this.r() < 0.18;
    const R = far ? f.home.range * 2.2 : f.home.range;
    const depth = Math.min(0.4 + 0.15 * f.scale, H.depthAt(f.home.x, f.home.z));
    for (let k = 0; k < 12; k++) {
      const a = this.r() * TAU, d = R * Math.sqrt(this.r());
      const x = f.home.x + Math.cos(a) * d, z = f.home.z + Math.sin(a) * d;
      if (!H.at(x, z, w) || w.depth < depth) continue;
      if (H.nearestRock(x, z).d < 0.4) continue;
      f.tgt.set(x, this.cruiseY(f, w, this.r()), z);
      f.tgtSpeed = f.length * (0.6 + this.r() * 0.6) + 0.06;
      return;
    }
    f.tgt.set(f.home.x, f.home.y, f.home.z);
    f.tgtSpeed = 0.25;
  }

  mouthNow(f) {
    this.q.setFromEuler(this.e.set(-f.pitch, f.yaw, f.roll, 'YXZ'));
    return f.mouth(this.v3b, this.q);
  }

  // the fight

  /** pick the next run: away from the angler, toward deep water and down the current, never into the shallows */
  nextRun(f, first = false) {
    const fi = f.fight;
    const H = this.habitat, w = this.w;
    const ax = f.pos.x - fi.tip.x, az = f.pos.z - fi.tip.z;
    const away = Math.atan2(ax, az);
    let best = -Infinity, bestA = away;
    for (let k = 0; k < 9; k++) {
      const a = away + (k - 4) * 0.3 + (this.r() - 0.5) * 0.2;
      const px = f.pos.x + Math.sin(a) * 2.5, pz = f.pos.z + Math.cos(a) * 2.5;
      if (!H.at(px, pz, w)) continue;
      const down = (Math.sin(a) * w.flowX + Math.cos(a) * w.flowZ) / Math.max(0.1, Math.hypot(w.flowX, w.flowZ));
      const s = Math.min(w.depth, 2) * 0.8 + Math.cos(a - away) * 0.7 + down * 0.3 + this.r() * 0.4;
      if (s > best) { best = s; bestA = a; }
    }
    fi.dir.set(Math.sin(bestA), 0, Math.cos(bestA));
    // At a lake margin a brown can make a break for the reed bed.
    // Lead it into open water before hooking to deny it that refuge.
    const cover=H.cover;
    fi.cover=first && cover && f.sp.sulks && f.pos.x>.1 &&
      Math.hypot(cover.x-f.pos.x,cover.z-f.pos.z)<3.2 ? cover : null;
    if(fi.cover)fi.dir.set(cover.x-f.pos.x,0,cover.z-f.pos.z).normalize();
    const tired = fi.stamina < 0.12;
    const roll = this.r();
    if (tired) {
      fi.phase = 'tired';
      fi.phaseDur = 99;
      fi.effort = 0.06;
    } else if (f.sp.bottom) {
      // Short darts along the bottom, separated by a hold on the stones.
      const dart=first || fi.phase==='rest';
      fi.dir.y=-.28;
      fi.dir.normalize();
      fi.phase=dart?'run':'rest';
      fi.phaseDur=dart?.85:1.1;
      fi.effort=dart?.74:.13;
    } else if (!first && roll < f.sp.jumpiness * 0.45 && fi.stamina > 0.3) {
      fi.phase = 'jump';
      fi.phaseDur = 2.5;
      fi.effort = 1;
      this.startJumpOnLine(f);
    } else if (['run','sulk','thrash'].includes(fi.phase) && !first) {
      // A hard pull has a recovery beat, including when the fish just
      // dove. Avoid a chain of dives with no chance to take in line.
      fi.phase = 'rest';
      fi.phaseDur = 1.1 + this.r() * .48;
      fi.effort = .12;
    } else if (!first && f.sp.sulks && roll < 0.45) {
      fi.phase = 'sulk';
      fi.phaseDur = 1.25 + this.r() * .88;
      fi.effort = 0.55;
      fi.dir.y = -0.6;
      fi.dir.normalize();
    } else if (!first && roll > 0.82) {
      fi.phase = 'shake';
      fi.phaseDur = 0.6 + this.r() * 0.6;
      fi.effort = 0.7;
    } else if (!first && roll > 0.6 && fi.stamina > 0.25) {
      // up on top, rolling and shaking its head with the back out: the water flies
      fi.phase = 'thrash';
      fi.phaseDur = 1.2 + this.r() * 1.0;
      fi.effort = 0.95;
      fi.slapAt = THRASH_BEAT.first;
    } else {
      fi.phase = 'run';
      fi.phaseDur = fi.cover ? 2.85 : (first ? 1.38 : 1.12) + this.r() * .74;
      fi.effort = 0.75 + this.r() * 0.25;
    }
    fi.phaseT = 0;
  }

  startJumpOnLine(f) {
    this.aimLeap(f, Math.atan2(f.fight.dir.x, f.fight.dir.z), 2.4 + this.r() * 0.8);
  }

  fightThink(f, dt) {
    const fi = f.fight;
    fi.phaseT += dt;
    fi.lineAge += dt;
    if (fi.lineAge > 0.5) fi.tension = 0;
    if (fi.phase !== 'tired' && fi.phase !== 'jump' && fi.stamina < 0.12) this.nextRun(f);
    else if (fi.phaseT > fi.phaseDur && fi.phase !== 'tired') this.nextRun(f);
    // stamina: spent by the effort, faster against a tight line; a little back while it rests
    const tr = clamp(fi.tension / Math.max(fi.maxForce, 1), 0, 1.5);
    fi.stamina -= dt * (0.006 + 0.04 * fi.effort * (0.45 + 0.55 * tr)) * this.fightDrain;
    if (fi.effort < 0.2) fi.stamina += dt * 0.005;
    fi.stamina = clamp(fi.stamina, 0, 1);
    // slack line: a lively fish may throw the hook
    if (fi.tension < 0.3 && fi.stamina > 0.25) {
      fi.slackT += dt;
      const inAir = fi.phase === 'jump' && f.hasFlag(F_SURFACED) && !f.hasFlag(F_ENTERED);
      if (fi.slackT > 2.5 && !inAir && this.r() < 0.35 * dt) { this.loose(f, 'threw'); return; }
    } else fi.slackT = 0;
    const st = fi.state;
    st.stamina = fi.stamina;
    st.phase = fi.phase;
  }

  // movement

  move(f, dt) {
    if (f.state === 'held' || f.state === 'gone') return;
    if (f.state === 'jump' || (f.state === 'hooked' && f.fight.phase === 'jump')) {
      if (this.moveJump(f, dt)) {
        const st = f.fight?.state;
        if (st) {
          st.mouth.copy(this.mouthNow(f));
          st.velocity.copy(f.vel);
          st.airborne = f.hasFlag(F_SURFACED) && !f.hasFlag(F_ENTERED);
          st.pullForce = f.fight.maxForce * 0.5;
          st.pull.copy(f.vel).normalize();
        }
        return;
      }
    }
    if (f.state === 'hooked') {
      this.moveHooked(f, dt);
      return;
    }
    const H = this.habitat, w = this.w;
    const d = this.desired;
    // desired ground velocity toward the target
    d.subVectors(f.tgt, f.pos);
    const dist = d.length();
    let speed = f.tgtSpeed;
    let accel = 1.5;
    switch (f.state) {
      case 'hold': speed = Math.min(0.5, dist * 1.6); accel = 2.5; break;
      case 'hover': speed = Math.min(0.08, dist * 0.6); accel = 0.6; break;
      case 'feed': speed = Math.min(f.tgtSpeed, dist * 3 + 0.1); accel = 4; break;
      case 'cruise': case 'return': speed = Math.min(f.tgtSpeed, dist * 0.9 + 0.05); accel = 1.2; break;
      case 'flee': case 'startle': accel = 9; break;
      case 'hide': speed = Math.min(f.tgtSpeed, dist * 0.8 + 0.05); accel = 1.5; break;
      case 'inspect': speed = Math.min(f.tgtSpeed, dist * 2.2); accel = 2.2; break;
      case 'take': speed = Math.min(f.tgtSpeed, dist * 6 + 0.2); accel = 6; break;
      case 'bite': speed = Math.min(1.5, dist * 8); accel = 8; break;
      case 'rise': speed = Math.min(f.tgtSpeed, dist * 2 + 0.05); accel = 2; break;
      case 'refuse': speed = Math.min(f.tgtSpeed, dist * 1.2 + 0.05); accel = 1.4; break;
    }
    if (dist > 1e-4) d.multiplyScalar(speed / dist);
    else d.set(0, 0, 0);
    const surfacing = f.state === 'take' || f.state === 'bite' || (f.state === 'rise' && !f.hasFlag(F_SURFACED));
    // separation from the others
    for (const o of this.fish) {
      if (o === f || !o.visible || o.state === 'held' || o.state === 'gone') continue;
      const sx = f.pos.x - o.pos.x, sy = f.pos.y - o.pos.y, sz = f.pos.z - o.pos.z;
      const dd = Math.hypot(sx, sy * 2, sz);
      const want = (f.length + o.length) * 0.55;
      if (dd < want && dd > 1e-4) {
        const push = ((want - dd) / want) * 0.35;
        d.x += (sx / dd) * push;
        d.y += (sy / dd) * push * 0.5;
        d.z += (sz / dd) * push;
      }
    }
    // look ahead: steer away from shallows and rocks
    const ahead = 0.4 + f.vel.length() * 0.6;
    const hx = f.pos.x + (f.vel.x || Math.sin(f.yaw) * 0.1) * ahead / Math.max(f.vel.length(), 0.1);
    const hz = f.pos.z + (f.vel.z || Math.cos(f.yaw) * 0.1) * ahead / Math.max(f.vel.length(), 0.1);
    const minD = this.minDepth(f);
    if (f.state !== 'bite' && f.state !== 'take' && (!H.at(hx, hz, w) || w.depth < minD)) {
      H.deeper(f.pos.x, f.pos.z, this.dir2);
      d.x += this.dir2.x * 0.6;
      d.z += this.dir2.z * 0.6;
    }
    const rk = H.nearestRock(f.pos.x, f.pos.z);
    if (rk.rock && rk.d < 0.25 && f.pos.y < rk.rock.topY + 0.1) {
      const rx = f.pos.x - rk.rock.x, rz = f.pos.z - rk.rock.z, rl = Math.hypot(rx, rz) || 1;
      d.x += (rx / rl) * (0.25 - rk.d) * 3;
      d.z += (rz / rl) * (0.25 - rk.d) * 3;
    }
    // accelerate toward it (ground frame)
    const dv = this.v3.subVectors(d, f.vel);
    const maxDv = accel * dt;
    const l = dv.length();
    if (l > maxDv) dv.multiplyScalar(maxDv / l);
    f.vel.add(dv);
    this.integrate(f, dt, surfacing);
  }

  minDepth(f) {
    // a played-out fish can be drawn into a few inches of water, lying on its side
    return f.fight?.phase === 'tired' ? 0.05 * f.scale + 0.05 : 0.12 * f.scale + 0.08;
  }

  /** move, then keep the fish in the water: off the bed, under the surface, out of the shallows and the rocks */
  integrate(f, dt, allowSurface = false) {
    const H = this.habitat, w = this.w;
    const px = f.pos.x, pz = f.pos.z;
    f.pos.addScaledVector(f.vel, dt);
    const minD = this.minDepth(f);
    if (!H.at(f.pos.x, f.pos.z, w) || w.depth < minD) {
      // the shallows: slide along the depth contour (drop the part of the move toward shallower water), lose the
      // speed into them and drift toward deeper water
      H.deeper(px, pz, this.dir2);
      const mx = f.pos.x - px, mz = f.pos.z - pz;
      const into = -(mx * this.dir2.x + mz * this.dir2.z);
      f.pos.x = px + mx + (into > 0 ? this.dir2.x * into : 0);
      f.pos.z = pz + mz + (into > 0 ? this.dir2.z * into : 0);
      if (!H.at(f.pos.x, f.pos.z, w) || w.depth < minD) {
        // a curving shore: step out a little as it slides
        f.pos.x += this.dir2.x * 0.03;
        f.pos.z += this.dir2.z * 0.03;
        if (!H.at(f.pos.x, f.pos.z, w) || w.depth < minD) {
          f.pos.x = px;
          f.pos.z = pz;
        }
      }
      const vin = -(f.vel.x * this.dir2.x + f.vel.z * this.dir2.z);
      if (vin > 0) {
        f.vel.x += this.dir2.x * vin;
        f.vel.z += this.dir2.z * vin;
      }
      f.vel.x += this.dir2.x * 0.3 * dt;
      f.vel.z += this.dir2.z * 0.3 * dt;
    }
    if (!H.at(f.pos.x, f.pos.z, w)) {
      // outside the field or on dry ground (only if it started there): hold it where it is, under the old level
      f.vel.set(0, Math.min(f.vel.y, 0), 0);
      return;
    }
    const rk = H.nearestRock(f.pos.x, f.pos.z);
    if (rk.rock && rk.d < 0.04 && f.pos.y < rk.rock.topY + 0.05) {
      const rx = f.pos.x - rk.rock.x, rz = f.pos.z - rk.rock.z, rl = Math.hypot(rx, rz) || 1;
      f.pos.x = rk.rock.x + (rx / rl) * (rk.rock.r + 0.04);
      f.pos.z = rk.rock.z + (rz / rl) * (rk.rock.r + 0.04);
    }
    // the bed under the nose and the tail too (sloping margins)
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    let bed = w.bedY;
    const nose = this.w2;
    if (H.at(f.pos.x + fx * f.length * 0.4, f.pos.z + fz * f.length * 0.4, nose)) bed = Math.max(bed, nose.bedY);
    if (H.at(f.pos.x - fx * f.length * 0.55, f.pos.z - fz * f.length * 0.55, nose)) bed = Math.max(bed, nose.bedY);
    H.at(f.pos.x, f.pos.z, w);
    // in water thinner than the fish (a played-out fish drawn into the shallows) the surface wins
    const hi = Math.max(w.waterY - (allowSurface ? 0.0 : 0.095 * f.scale + 0.02), bed + 0.03);
    const lo = Math.min(bed + 0.065 * f.scale + 0.035, hi);
    if (f.pos.y < lo) {
      f.pos.y = lo;
      if (f.vel.y < 0) f.vel.y = 0;
    }
    if (f.pos.y > hi) {
      f.pos.y = hi;
      if (f.vel.y > 0) f.vel.y = 0;
    }
  }

  // A strike with sideways momentum can carry a trout beyond its planned
  // arc. Keep the final splash in water even alongside a shoreline rock.
  leapStep(f, dt) {
    const x = f.pos.x + f.vel.x * dt, z = f.pos.z + f.vel.z * dt;
    if (!this.habitat.depthAt(x, z)) f.vel.x = f.vel.z = 0;
    f.pos.addScaledVector(f.vel, dt);
  }

  /** ballistic leap; returns false once it is back under and the normal movement takes over */
  moveJump(f, dt) {
    const H = this.habitat, w = this.w;
    H.at(f.pos.x, f.pos.z, w);
    const surf = w.depth > 0 ? w.waterY : f.pos.y;
    if (!f.hasFlag(F_SURFACED)) {
      // launch: accelerate up toward the surface
      const want = this.v3.set(f.tgt.x * 0.9, f.tgt.y, f.tgt.z * 0.9);
      const dv = this.v3b.subVectors(want, f.vel);
      const l = dv.length(), maxDv = 14 * dt;
      if (l > maxDv) dv.multiplyScalar(maxDv / l);
      f.vel.add(dv);
      this.leapStep(f, dt);
      if (f.pos.y >= surf) {
        f.setFlag(F_SURFACED, true);
        f.vel.y = f.tgt.y;
        f.airT = 0;
        this.outbox.push({ x: f.pos.x, z: f.pos.z, strength: 0.55 + 0.35 * clamp(f.weight, 0, 1), kind: 'exit', size: f.length,
          dx: f.vel.x, dz: f.vel.z, fishId: f.id });
      }
      // never through the bed while it gathers speed
      if (f.pos.y < w.bedY + 0.05) f.pos.y = w.bedY + 0.05;
      return true;
    }
    if (!f.hasFlag(F_ENTERED)) {
      // in the air
      f.vel.y -= G * dt;
      f.vel.multiplyScalar(1 - 0.08 * dt);
      this.leapStep(f, dt);
      f.airT += dt;
      if (f.airT < TRAIL_TIME) {
        // water streams off the tail as it comes clear: a ragged curtain of drops falling back behind it
        const cp = Math.cos(f.pitch), tl = (f.sp.noseZ - f.sp.modelLength) * f.scale;
        const fx = Math.sin(f.yaw) * cp, fy = Math.sin(f.pitch), fz = Math.cos(f.yaw) * cp;
        this.outbox.push({ x: f.pos.x + fx * tl, y: f.pos.y + fy * tl, z: f.pos.z + fz * tl, strength: 1 - f.airT / TRAIL_TIME,
          kind: 'trail', size: f.length, vx: f.vel.x, vy: f.vel.y, vz: f.vel.z });
      }
      if (f.vel.y < 0 && f.pos.y < surf) {
        f.setFlag(F_ENTERED, true);
        this.outbox.push({ x: f.pos.x, z: f.pos.z, strength: 0.8 + 0.4 * clamp(f.weight, 0, 1), kind: 'entry', size: f.length, fishId: f.id });
      }
      return true;
    }
    // back in: water brakes the dive
    if (f.stateT < 4 && f.vel.y < -0.2) {
      f.vel.multiplyScalar(Math.exp(-5 * dt));
      this.integrate(f, dt);
      return true;
    }
    if (f.state === 'hooked' && f.fight.phase === 'jump') f.fight.phaseDur = 0;
    return false;
  }

  moveHooked(f, dt) {
    const fi = f.fight;
    const H = this.habitat, w = this.w;
    H.at(f.pos.x, f.pos.z, w);
    // run direction, shaken from side to side in a head shake
    let dx = fi.dir.x, dy = fi.dir.y, dz = fi.dir.z;
    if(fi.cover){
      const rx=fi.cover.x-f.pos.x, rz=fi.cover.z-f.pos.z;
      const distance=Math.max(.15,Math.hypot(rx,rz));
      dx=rx/distance;
      dz=rz/distance;
    }
    const thrashing = fi.phase === 'thrash';
    if (fi.phase === 'shake' || thrashing) {
      const a = Math.sin(fi.phaseT * TAU * (thrashing ? 3 : 4)) * (thrashing ? 1.1 : 0.7);
      const c = Math.cos(a), s = Math.sin(a);
      [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    }
    // thrashing: straight up to the film and held there, rolling from side to side with the flank and tail out
    if (thrashing) dy = clamp((w.waterY - 0.004 - f.pos.y) * 4, -0.3, 1.2);
    // avoid the shallows ahead and the bank
    const minD = this.minDepth(f);
    if (!H.at(f.pos.x + dx * 0.8, f.pos.z + dz * 0.8, this.w2) || this.w2.depth < minD + 0.1) {
      H.deeper(f.pos.x, f.pos.z, this.dir2);
      dx = dx * 0.3 + this.dir2.x;
      dz = dz * 0.3 + this.dir2.z;
    }
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    // keep off the surface unless it is thrashing there; a tired fish comes up and rolls
    if (fi.phase === 'tired') dy = clamp((w.waterY - 0.1 - f.pos.y) * 2, -0.5, 0.5);
    // Each sweep of the tail loads the line. Ease into a run before
    // reaching full thrust so a player can read the rod picking up.
    const running=fi.phase==='run' || fi.phase==='sulk';
    const launch=running?Math.min(1,.54+fi.phaseT*(f.sp.bottom?6:1.9)):1;
    const kick=running ? 1-.11*Math.cos(f.phase*2) : 1;
    const effort = fi.effort * (0.3 + 0.7 * Math.sqrt(fi.stamina))*launch*kick;
    const thrust = fi.maxForce * effort;
    fi.pullNow = thrust;
    const mEff = f.weight * 1.3 + 0.05;
    const vTerm = 1.3 + 1.2 * Math.sqrt(f.weight);
    const kd = fi.maxForce / (vTerm * vTerm);
    // the line pulls the mouth toward the rod tip
    this.q.setFromEuler(this.e.set(-f.pitch, f.yaw, f.roll, 'YXZ'));
    const m = f.mouth(this.v3b, this.q);
    const lx = fi.tip.x - m.x, ly = fi.tip.y - m.y, lz = fi.tip.z - m.z, ll = Math.hypot(lx, ly, lz) || 1;
    H.currentAt(f.pos.x, f.pos.y, f.pos.z, this.cur);
    const rvx = f.vel.x - this.cur.x, rvy = f.vel.y, rvz = f.vel.z - this.cur.z;
    const rv = Math.hypot(rvx, rvy, rvz);
    const ax = (dx * thrust + (lx / ll) * fi.tension - kd * rv * rvx) / mEff;
    const ay = (dy * thrust + (ly / ll) * fi.tension * 0.6 - kd * rv * rvy) / mEff;
    const az = (dz * thrust + (lz / ll) * fi.tension - kd * rv * rvz) / mEff;
    f.vel.x += ax * dt;
    f.vel.y += ay * dt;
    f.vel.z += az * dt;
    const vmax = vTerm * 1.6;
    const vl = f.vel.length();
    if (vl > vmax) f.vel.multiplyScalar(vmax / vl);
    this.integrate(f, dt, true);
    // thrashing on the surface throws water (harder and faster in a thrash on top)
    H.at(f.pos.x, f.pos.z, w);
    fi.thrashT -= dt;
    // on top the body slams down on a steady beat (each half-roll one slap), otherwise now and then
    if (thrashing) while (fi.phaseT >= fi.slapAt + THRASH_BEAT.period) fi.slapAt += THRASH_BEAT.period;
    const due = thrashing ? fi.phaseT >= fi.slapAt : fi.thrashT <= 0;
    if (f.pos.y > w.waterY - 0.09 * f.scale - 0.04 && effort > 0.35 && due) {
      if (thrashing) fi.slapAt += THRASH_BEAT.period;
      fi.thrashT = thrashing ? THRASH_BEAT.period : 0.35 + this.r() * 0.35;
      const k = effort * clamp(f.weight * 1.5, 0.3, 1);
      const hx = Math.sin(f.yaw), hz = Math.cos(f.yaw);
      this.outbox.push({
        x: f.pos.x, z: f.pos.z, strength: thrashing ? 0.32 + 0.3 * k : 0.2 + 0.25 * k, kind: 'slap', size: f.length,
        dx: hx, dz: hz, side: f.roll >= 0 ? 1 : -1,
      });
      fi.state.thrashes++;
    }
    const st = fi.state;
    st.mouth.copy(this.mouthNow(f));
    st.velocity.copy(f.vel);
    st.pull.set(dx, dy, dz);
    st.pullForce = thrust;
    st.airborne = false;
    // within a rod's length of the angler (horizontally): net it or tail it by hand
    st.landable = fi.phase === 'tired' && Math.hypot(st.mouth.x - fi.tip.x, st.mouth.z - fi.tip.z) < 3.0;
  }

  // orientation and swim

  animate(f, dt) {
    if (f.state === 'held') {
      // feeble flaps in the hand now and then
      const flap = Math.sin(this.time * 0.9 + f.sway[0]) > 0.6 ? 1 : 0;
      f.amp = smooth(f.amp, flap * 0.07, 6, dt);
      f.freq = 2.6;
      f.phase = (f.phase + TAU * f.freq * dt) % TAU;
      f.bend = smooth(f.bend, 0, 3, dt);
      f.finAmp = smooth(f.finAmp, 0.2, 3, dt);
      return;
    }
    if (f.state === 'gone') return;
    const H = this.habitat;
    H.currentAt(f.pos.x, f.pos.y, f.pos.z, this.cur);
    const inAir = (f.state === 'jump' || (f.state === 'hooked' && f.fight?.phase === 'jump')) && f.hasFlag(F_SURFACED) && !f.hasFlag(F_ENTERED);
    // heading follows the motion through the water (into the current while holding on station)
    let rvx = f.vel.x - (inAir ? 0 : this.cur.x), rvz = f.vel.z - (inAir ? 0 : this.cur.z);
    const rvy = f.vel.y;
    if (f.state === 'hooked' && !inAir) {
      // on a tight line the head is pulled round toward the angler
      const fi = f.fight;
      const tx = fi.tip.x - f.pos.x, tz = fi.tip.z - f.pos.z, tl = Math.hypot(tx, tz) || 1;
      const k = clamp(fi.tension / Math.max(fi.maxForce, 1), 0, 1) * (fi.phase === 'tired' ? 1 : 0.5);
      rvx = rvx * (1 - k) + (tx / tl) * k * 0.5;
      rvz = rvz * (1 - k) + (tz / tl) * k * 0.5;
    }
    const rh = Math.hypot(rvx, rvz);
    let wantYaw = f.yaw;
    // on its lie it faces into the current while it shifts about the station (in the margin's gentle current its own
    // station-keeping turned it across the stream); farther out it turns to swim back
    const onStation = f.state === 'hold' && Math.hypot(f.tgt.x - f.pos.x, f.tgt.z - f.pos.z) < 0.4;
    if (onStation && Math.hypot(this.cur.x, this.cur.z) > 0.004) wantYaw = Math.atan2(-this.cur.x, -this.cur.z);
    else if (rh > 0.04) wantYaw = Math.atan2(rvx, rvz);
    else if (f.state === 'hover' || f.state === 'hide') wantYaw = f.yaw + Math.sin(this.time * 0.21 + f.sway[1]) * 0.25 * dt;
    if (f.state === 'bite' && this.lure) {
      // the mouth stays on the lure: face it
      wantYaw = Math.atan2(this.lure.x - f.pos.x, this.lure.z - f.pos.z);
    }
    const burst = f.state === 'flee' || f.state === 'startle' || f.state === 'take' || f.state === 'jump' || f.state === 'hooked';
    const maxTurn = burst ? 7 : f.state === 'feed' || f.state === 'inspect' ? 3.2 : f.state === 'hover' ? 0.9 : 1.8;
    const dy = clamp(wrapAngle(wantYaw - f.yaw), -maxTurn * dt, maxTurn * dt);
    f.yaw = wrapAngle(f.yaw + dy);
    f.yawRate = smooth(f.yawRate, dy / Math.max(dt, 1e-4), 10, dt);
    // pitch with the climb or dive; in the air it follows the arc
    const rs = Math.hypot(rh, rvy);
    let wantPitch = rs > 0.06 ? Math.atan2(rvy, Math.max(rh, 0.05)) : 0;
    const pmax = inAir || f.state === 'rise' || f.state === 'jump' ? 1.35 : 0.55;
    wantPitch = clamp(wantPitch, -pmax, pmax);
    if (f.state === 'rise' && !f.hasFlag(F_SURFACED)) wantPitch = Math.max(wantPitch, 0.45);
    f.pitch = smooth(f.pitch, wantPitch, inAir ? 12 : 4, dt);
    // a slight bank into turns; a hooked fish rolls in the shakes and lies on its side when played out
    let wantRoll = clamp(-f.yawRate * 0.06, -0.35, 0.35);
    let rollRate = 5;
    if (f.state === 'hooked') {
      const fi = f.fight;
      if (fi.phase === 'tired') wantRoll = 1.25;
      else if (fi.phase === 'shake') wantRoll = Math.sin(fi.phaseT * TAU * 4) * 0.6;
      else if (fi.phase === 'thrash') {
        // slammed from one side onto the other, flank up at every slap (each half-roll one beat)
        wantRoll = Math.cos((Math.PI * (fi.phaseT - THRASH_BEAT.first)) / THRASH_BEAT.period) * 1.4;
        rollRate = 22;
      } else wantRoll += Math.sin(this.time * 2.1 + f.sway[2]) * 0.15;
    } else if (inAir) {
      // a leap turns it part way onto its side, the back toward one bank, the flank catching the sun
      wantRoll = (f.sway[2] > Math.PI ? 1 : -1) * (0.75 + 0.25 * Math.sin(f.stateT * 4 + f.sway[2]));
      rollRate = 9;
    } else if (f.state === 'feed' || f.state === 'take') wantRoll += Math.sin(f.stateT * 6) * 0.25; // the flank flashes as it takes
    f.roll = smooth(f.roll, wantRoll, rollRate, dt);
    // tail beat: relative speed sets the frequency, the state the amplitude
    const vRel = Math.hypot(rh, rvy);
    const L = f.length;
    let amp, hz, fin;
    switch (f.state) {
      case 'hover': case 'hide':
        amp = SWIM.hover.amp; hz = SWIM.hover.hz; fin = 1; break;
      case 'hold':
        amp = SWIM.hold.amp; hz = Math.max(SWIM.hold.hz, vRel / (0.65 * L)); fin = 0.55; break;
      case 'flee': case 'startle': case 'take':
        amp = SWIM.burst.amp; hz = Math.max(4, Math.min(SWIM.burst.hz, vRel / (0.45 * L))); fin = 0; break;
      case 'jump':
        // in the air the tail keeps kicking: a big slow S
        amp = inAir ? 0.21 : SWIM.burst.amp; hz = inAir ? 2.8 : SWIM.burst.hz; fin = 0; break;
      case 'hooked': {
        const fi = f.fight;
        const e = fi.effort * (0.3 + 0.7 * Math.sqrt(fi.stamina));
        amp = fi.phase === 'tired' ? 0.04 : fi.phase === 'thrash' ? SWIM.line.amp * 1.25 : SWIM.line.amp * (0.6 + 0.4 * e);
        hz = fi.phase === 'tired' ? 1.4 : fi.phase === 'thrash' ? 5.5 : SWIM.line.hz * (0.6 + 0.6 * e);
        fin = 0.2;
        break;
      }
      case 'bite':
        amp = SWIM.hold.amp * 1.5; hz = 2.5; fin = 0.6; break;
      default:
        amp = SWIM.cruise.amp * clamp(vRel / (0.8 * L) + 0.4, 0.5, 1.2);
        hz = clamp(vRel / (0.65 * L), 1.2, 4);
        fin = clamp(1 - vRel / (0.8 * L), 0.1, 0.8);
    }
    f.amp = smooth(f.amp, amp, inAir ? 10 : 3, dt);
    f.freq = smooth(f.freq, Math.min(hz, 7), 4, dt);
    f.phase = (f.phase + TAU * f.freq * dt) % TAU;
    // the body curves into a turn (a C-shape about the centre of mass); even a resting trout keeps a slight curve,
    // its tail angled into the current, and a leaping one flexes into a C and back
    let wantBend = clamp(f.yawRate * 0.075, -0.45, 0.45);
    if (inAir) wantBend = 0.7 * Math.sin(f.airT * TAU * 1.4 + f.sway[1]);
    else if (f.state === 'hold' || f.state === 'hover' || f.state === 'hide') wantBend += 0.22 * Math.sin(this.time * 0.11 + f.sway[1] * 3);
    f.bend = smooth(f.bend, wantBend, inAir ? 14 : 8, dt);
    f.finAmp = smooth(f.finAmp, fin, 2, dt);
    f.finPhase = (f.finPhase + TAU * (1.6 + 1.4 * f.finAmp) * dt) % TAU;
    // leaping or thrashing at the surface the body breaks the film: no pre-warp then
    if (f.state === 'jump' || f.state === 'hooked') {
      H.at(f.pos.x, f.pos.z, this.w);
      f.prewarp = !inAir && this.w.waterY - f.pos.y > 0.13 * f.scale + 0.03;
    } else f.prewarp = true;
  }

}
