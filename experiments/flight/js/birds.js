import * as THREE from '../vendor/three.module.js';
import forest from './avifauna/forest.js';
import hummingbirds from './avifauna/hummingbirds.js';
import paramo from './avifauna/paramo.js';
import raptors from './avifauna/raptors.js';
import water from './avifauna/water.js';

// Procedural Cajas birds share one rig. A species is a profile of proportions,
// wing and tail outlines, and plumage functions baked into vertex colours, so
// each species reuses a few geometries. All species share the same materials.
//
// Local frame: metres, forward -Z, +Y up. The origin is the ground contact
// point beneath the feet when standing (or the waterline for swimmers).
// The behaviour layer (wildlife.js) owns position and heading; this module only
// poses the body from a small set of parameters (see `neutralPose`).

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const c = hex => new THREE.Color(hex);
const mix = (a, b, t) => a.clone().lerp(b, clamp(t, 0, 1));
const band = (x, a, b, soft = .08) => smooth(clamp((x - a) / soft + .5, 0, 1)) * (1 - smooth(clamp((x - b) / soft + .5, 0, 1)));
function speckle(x, y, z, scale = 9) {
  const s = Math.sin(Math.floor(x * scale) * 12.9898 + Math.floor(y * scale) * 78.233 + Math.floor(z * scale) * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/* ---------------------------------------------------------------- species */

export const SPECIES = {
  caracara: {
    name: 'Carunculated caracara', local: 'Curiquingue', latin: 'Phalcoboenus carunculatus',
    length: .53, halfSpan: .58, body: [.082, .088, .165], legHeight: .15, legWidth: .011,
    head: { r: .052, up: .055, forward: .045 }, beak: { length: .042, r: .017, hook: .012, color: '#bdb8a6' },
    wing: { rootChord: .22, tipChord: .16, sweep: .06, round: .9, inner: .42, camber: .02 },
    tail: { length: .21, root: .05, tip: .12, curve: .15 },
    eye: '#2b1a0e', legColor: '#eaa12f',
    bodyColor(x, y, z) {
      const back = c('#17181a');
      if (y > -.05 && !(z > .25 && y < .3)) return back;
      // Bold white streaks on a black breast, cleaner white lower belly.
      const streak = Math.sin(x * 26) > .25 && z < .35 ? c('#1b1b1d') : c('#efede6');
      return mix(back, z > .2 ? c('#f2f0ea') : streak, smooth(clamp(-y * 3, 0, 1)));
    },
    headColor(x, y, z) {
      // Bare orange-red face and wattles under the eye.
      if (z < -.38 && y < .3 && y > -.75) return c('#de5a2c');
      return y > .55 && z > -.3 ? c('#101113') : c('#191a1c');
    },
    wingColor(u, v) { return v > .82 && u > .45 ? c('#2e2f31') : u > .6 && v < .35 ? c('#d9d6cc') : c('#1a1b1d'); },
    tailColor(u) { return u < .38 ? c('#f0eee8') : u > .9 ? c('#e7e3d8') : c('#141416'); },
    stance: 0.32,
    flight: 'flapglide', speed: 11.5, clearance: [10, 24], wingbeat: 3.6,
    gait: 'walk', stride: .17, walkSpeed: .7,
    flush: 16, flee: [70, 140], habitat: 'ground', social: [1, 2], visible: 260,
    notes: 'Walks the open páramo in pairs, turning soil and dung for invertebrates; flies with broad, deep wingbeats.',
  },
  lapwing: {
    name: 'Andean lapwing', local: 'Ligle', latin: 'Vanellus resplendens',
    length: .33, halfSpan: .37, body: [.054, .056, .1], legHeight: .13, legWidth: .006,
    head: { r: .036, up: .05, forward: .03, neck: .028 }, beak: { length: .026, r: .007, color: '#c78d8d', tip: '#1a1a1a' },
    wing: { rootChord: .14, tipChord: .1, sweep: .05, round: .75, inner: .45, camber: .012 },
    tail: { length: .09, root: .035, tip: .07, curve: .05 },
    eye: '#b51f1c', legColor: '#d89a94',
    bodyColor(x, y, z) {
      if (y > .15) return z < -.5 ? c('#a9aaa3') : mix(c('#5d6a43'), c('#6d4e6f'), band(z, -.35, 0, .3) * .55);
      return y < -.25 || z > .3 ? c('#f3f2ec') : c('#9fa198');
    },
    headColor(x, y, z) { return z < -.2 && Math.abs(y) < .3 && Math.abs(x) > .55 ? c('#8d8c85') : c('#b3b5ae'); },
    wingColor(u, v) {
      if (u > .62) return c('#141414');
      if (v > .55 && u < .62) return c('#f5f5f0');
      return mix(c('#4f6440'), c('#714c76'), u * .6);
    },
    tailColor(u) { return u > .55 && u < .9 ? c('#141414') : c('#f5f5f0'); },
    stance: 0.12,
    flight: 'flap', speed: 10, clearance: [5, 12], wingbeat: 4.2,
    gait: 'run', stride: .12, walkSpeed: 1.6,
    flush: 20, flee: [60, 110], habitat: 'ground', social: [2, 3], visible: 200, mob: true,
    notes: 'Runs, stops and stabs at the turf. Pairs fly circles over an intruder, calling loudly, before landing again.',
  },
  cinclodes: {
    name: 'Chestnut-winged cinclodes', local: 'Chungüi alicastaño', latin: 'Cinclodes albidiventris',
    length: .18, halfSpan: .15, body: [.032, .033, .058], legHeight: .052, legWidth: .004,
    head: { r: .021, up: .02, forward: .02 }, beak: { length: .019, r: .0038, color: '#2a2420' },
    wing: { rootChord: .07, tipChord: .045, sweep: .02, round: 1, inner: .45, camber: .006 },
    tail: { length: .07, root: .02, tip: .04, curve: .1 },
    eye: '#1a120c', legColor: '#3a312c',
    bodyColor(x, y, z) { return y > 0 ? mix(c('#5e4835'), c('#6d5641'), speckle(x, y, z, 6)) : mix(c('#cdbfa7'), c('#6d5641'), smooth(clamp((y + .1) * 4, 0, 1))); },
    headColor(x, y, z) {
      if (band(y, .18, .42, .1) > .5 && Math.abs(x) > .45 && z > -.6) return c('#ece3cf');
      return y < -.2 && z < 0 ? c('#ddd3bf') : c('#5b4532');
    },
    wingColor(u, v) { return band(v, .3, .62, .1) > .5 && u > .15 ? c('#b4682f') : c('#55402e'); },
    tailColor(u, v) { return u > .78 && Math.abs(v - .5) > .3 ? c('#d6c29c') : c('#4a3828'); },
    stance: 0.22,
    flight: 'flap', speed: 8, clearance: [1.5, 3.5], wingbeat: 12,
    gait: 'walk', stride: .045, walkSpeed: .6, tailFlick: true,
    flush: 7, flee: [18, 40], habitat: 'shore', social: [1, 1], visible: 70,
    notes: 'Walks the turf and lake margins probing for arthropods, cocking its tail; flushes low, showing a chestnut wing band.',
  },
  finch: {
    name: 'Plumbeous sierra finch', local: 'Frigilo plomizo', latin: 'Geospizopsis unicolor',
    length: .15, halfSpan: .125, body: [.028, .029, .05], legHeight: .036, legWidth: .0035,
    head: { r: .02, up: .015, forward: .016 }, beak: { length: .012, r: .0065, color: '#c9b79c' },
    wing: { rootChord: .058, tipChord: .04, sweep: .018, round: .9, inner: .42, camber: .005 },
    tail: { length: .058, root: .018, tip: .03, curve: -.12 },
    eye: '#0d0d0f', legColor: '#5b4f4a',
    bodyColor(x, y) { return y > -.1 ? c('#687180') : c('#8c929d'); },
    headColor(x, y) { return y < -.3 ? c('#7e8591') : c('#636b78'); },
    wingColor(u, v) { return v > .7 ? c('#6c7380') : c('#4e5560'); },
    tailColor() { return c('#4b525d'); },
    variants: [{}, {
      bodyColor(x, y, z) { const base = y > -.1 ? c('#7a6a56') : c('#b8a98f'); return speckle(x, y, z, 11) > .7 ? base.clone().multiplyScalar(.7) : base; },
      headColor(x, y) { return y < -.3 ? c('#b3a387') : c('#76674f'); },
      wingColor(u, v) { return v > .7 ? c('#8c7a60') : c('#665640'); },
      tailColor() { return c('#5f513f'); },
    }],
    stance: 0.28,
    flight: 'bound', speed: 9, clearance: [1.2, 4], wingbeat: 16,
    gait: 'hop', stride: .09, walkSpeed: .5,
    flush: 9, flee: [25, 60], habitat: 'ground', social: [4, 8], visible: 70,
    notes: 'Small flocks hop through short grass gleaning seeds; one bird flushing lifts the whole flock in bounding flight.',
  },
  metaltail: {
    name: 'Violet-throated metaltail', local: 'Metalura gorjivioleta', latin: 'Metallura baroni',
    length: .105, halfSpan: .072, body: [.015, .016, .03], legHeight: .012, legWidth: .0018,
    head: { r: .0115, up: .009, forward: .01, neck:.0098 }, beak: { length: .016, r: .0018, color: '#141414' },
    wing: { rootChord: .016, tipChord: .012, sweep: .025, round: .7, inner: .22, camber: .002 },
    tail: { length: .038, root: .009, tip: .02, curve: -.15 },
    eye: '#060606', legColor: '#141414',
    bodyColor(x, y, z) { return c(y>.54?'#63873b':y>-.19?'#346145':z<-.28?'#52753e':'#36422d'); },
    headColor(x, y, z) { return c(z<-.09 && y<.08 ? (y<-.34?'#a04ab6':'#552487') : y>.5?'#587f38':'#255534'); },
    wingColor(u,v) { return c(v>.75?'#827069':u<.3?'#374837':v<.26?'#37313c':'#584951'); },
    tailColor(u,v) { return c(u>.82?'#482453':v<.24 || v>.76?'#8e395d':'#ac6442'); },
    variants: [{}, { headColor(x, y, z) { return z < -.1 && y < .05 ? c('#9c8f6a') : c('#3f5b2e'); } }],
    stance: 0.55,
    flight: 'dart', speed: 9, clearance: [.6, 2], wingbeat: 26, blurWings: true,
    gait: 'perch', stride: 0, walkSpeed: 0,
    flush: 4, flee: [10, 25], habitat: 'flowers', social: [1, 1], visible: 45,
    notes: 'Endemic to the Cajas area. Guards flowering shrubs from a perch, hovering to feed and sallying for insects.',
  },
  teal: {
    name: 'Andean teal', local: 'Cerceta andina', latin: 'Anas andium',
    length: .42, halfSpan: .34, body: [.07, .058, .16], legHeight: .06, legWidth: .006, swimmer: true,
    head: { r: .034, up: .05, forward: .04, neck: .03 }, beak: { length: .044, r: .012, flat: true, color: '#56647a' },
    wing: { rootChord: .11, tipChord: .06, sweep: .07, round: .3, inner: .4, camber: .01 },
    tail: { length: .07, root: .03, tip: .02, curve: .3 },
    eye: '#140e0b', legColor: '#5d625f',
    bodyColor(x, y, z) {
      const base = y > .1 ? c('#665b4b') : c('#9a8c75');
      return speckle(x, y, z, 14) > .62 ? base.clone().multiplyScalar(y > .1 ? 1.45 : .55) : base;
    },
    headColor(x, y, z) { return speckle(x, y, z, 18) > .7 ? c('#6b655c') : c('#3c3933'); },
    wingColor(u, v) { return v > .55 && u < .38 ? (v > .85 ? c('#d8c9a7') : c('#1f7563')) : c('#5d5548'); },
    tailColor() { return c('#4e463b'); },
    stance: 0.05,
    flight: 'flap', speed: 15, clearance: [6, 18], wingbeat: 7,
    gait: 'waddle', stride: .05, walkSpeed: .4,
    flush: 24, flee: [80, 200], habitat: 'water', social: [2, 5], visible: 240, dabbles: true,
    notes: 'Dabbles on the lakes, upending to feed; flushes straight up off the water on fast, whistling wings.',
  },
  grebe: {
    name: 'Silvery grebe', local: 'Zambullidor plateado', latin: 'Podiceps occipitalis',
    length: .27, halfSpan: .23, body: [.052, .04, .1], legHeight: .03, legWidth: .004, swimmer: true,
    head: { r: .024, up: .065, forward: .03, neck: .019 }, beak: { length: .021, r: .0045, color: '#1a1a1a' },
    wing: { rootChord: .06, tipChord: .035, sweep: .04, round: .3, inner: .4, camber: .006 },
    tail: { length: .015, root: .02, tip: .02, curve: 0 },
    eye: '#c22b20', legColor: '#3e4348',
    bodyColor(x, y, z) { return y > .25 ? c('#7f8792') : mix(c('#f1efe9'), c('#a7adb6'), smooth(clamp(Math.abs(x) * 1.3 - .2, 0, 1)) * (y > -.3 ? 1 : 0)); },
    headColor(x, y, z) {
      if (y < -.15 || (z < -.4 && y < .25)) return c('#f2f0ea');
      // The high Andean juninensis has pale, silvery cheek plumes.
      if (Math.abs(x) > .5 && z > -.2 && y > -.1 && y < .45) return c('#c6c4b9');
      return y > .35 ? c('#353941') : c('#8d939c');
    },
    wingColor(u, v) { return v > .6 && u < .5 ? c('#f0eee8') : c('#6f7782'); },
    tailColor() { return c('#d8d8d4'); },
    stance: 0,
    flight: 'flap', speed: 12, clearance: [3, 8], wingbeat: 9,
    gait: 'waddle', stride: .03, walkSpeed: .2,
    flush: 18, flee: [10, 18], habitat: 'water', social: [1, 3], visible: 160, dives: true,
    notes: 'Look for the red eye, dark cap and pale cheeks on high lakes. This small grebe dives for food and can resurface several metres from its first ripple.',
  },
  gull: {
    name: 'Andean gull', local: 'Gaviota andina', latin: 'Chroicocephalus serranus',
    length: .46, halfSpan: .55, body: [.064, .062, .14], legHeight: .07, legWidth: .006, swimmer: true,
    head: { r: .036, up: .055, forward: .04, neck: .028 }, beak: { length: .04, r: .0085, color: '#6d2522' },
    wing: { rootChord: .14, tipChord: .06, sweep: .11, round: .2, inner: .4, camber: .014 },
    tail: { length: .12, root: .045, tip: .09, curve: 0 },
    eye: '#1a1210', legColor: '#5e2322',
    bodyColor(x, y) { return y > .25 ? c('#b4bcc3') : c('#f4f4f1'); },
    headColor(x, y, z) {
      if (y < -.25 && z > -.3) return c('#f4f4f1');
      // A broken white eye-ring on the dark breeding hood.
      if (Math.abs(x) > .7 && y > .1 && y < .45 && z > -.45 && z < -.05) return c('#ecebe6');
      return c('#2c2623');
    },
    wingColor(u, v) {
      if (u > .78) return (u > .9 && v > .35 && v < .6) ? c('#f2f2ef') : c('#1a1a1a');
      if (u > .55 && v < .25) return c('#f4f4f1');
      return v > .9 ? c('#f0f0ec') : c('#b1b9c0');
    },
    tailColor() { return c('#f4f4f1'); },
    stance: 0.08,
    flight: 'flapglide', speed: 10, clearance: [6, 22], wingbeat: 3.2,
    gait: 'walk', stride: .07, walkSpeed: .5,
    flush: 15, flee: [40, 90], habitat: 'lake-air', social: [1, 3], visible: 280,
    notes: 'Patrols the lakes on long, buoyant glides, banking to drop to the water and rest.',
  },
};

export const ORIGINAL_BIRDS = ['caracara', 'lapwing', 'cinclodes', 'finch', 'metaltail', 'teal', 'grebe', 'gull'];

// Keep existing IDs stable for photographs and field notes. The ETAPA row
// is the cross-reference for names whose taxonomy has changed since 2012.
export const GUIDE_IDS = {1:'grebe',2:'teal',6:'condor',13:'caracara',17:'andean-guan',22:'lapwing',
  23:'gull',57:'metaltail',67:'cinclodes',104:'turquoise-jay',139:'finch'};
for (const build of [hummingbirds,water,forest,paramo,raptors]) {
  for (const [id,sp] of Object.entries(build(SPECIES))) {
    if (SPECIES[id] || GUIDE_IDS[sp.guide]) throw new Error('Duplicate bird profile '+id);
    SPECIES[id]=sp;
    GUIDE_IDS[sp.guide]=id;
  }
}
export const SPECIES_ORDER = [...ORIGINAL_BIRDS,...Object.keys(SPECIES).filter(id=>SPECIES[id].guide)
  .sort((a,b)=>SPECIES[a].name.localeCompare(SPECIES[b].name))];

/* --------------------------------------------------------------- geometry */

const tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3();

function mergeParts(parts) {
  const position = [], normal = [], color = [], index = [];
  let offset = 0;
  for (const { geometry, matrix, paint } of parts) {
    const p = geometry.attributes.position, n = geometry.attributes.normal;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      tmpV.fromBufferAttribute(p, i);
      const col = paint(tmpV.x, tmpV.y, tmpV.z);
      color.push(col.r, col.g, col.b);
      tmpV.applyMatrix4(matrix);
      position.push(tmpV.x, tmpV.y, tmpV.z);
      tmpN.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize();
      normal.push(tmpN.x, tmpN.y, tmpN.z);
    }
    if (geometry.index) for (const k of geometry.index.array) index.push(k + offset);
    else for (let i = 0; i < p.count; i++) index.push(i + offset);
    offset += p.count;
    geometry.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  out.setIndex(index);
  out.computeBoundingSphere();
  return out;
}
const at = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const solid = color => () => c(color);

// A flat feathered surface: u runs out along the span (or tail length), v across
// the chord. Shape(u) returns [lead, trail] in metres along local Z.
function surface(nu, nv, place, paint) {
  const position = [], color = [], index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, [x, y, z] = place(u, v), col = paint(u, v);
    position.push(x, y, z); color.push(col.r, col.g, col.b);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + 1, d = a + nv + 1, e = d + 1;
    index.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function wingOutline(sp) {
  const w = sp.wing, span = sp.halfSpan;
  // Chord tapers from root to tip; the last part of the span rounds off.
  return ug => {
    let chord = lerp(w.rootChord, w.tipChord, ug);
    const t0 = 1 - .18 - w.round * .22;
    if (ug > t0) chord *= Math.sqrt(Math.max(0, 1 - ((ug - t0) / (1 - t0)) ** 2)) * .92 + .08;
    const lead = -.3 * w.rootChord + w.sweep * ug ** 1.6;
    return [lead, lead + chord, span];
  };
}
function wingPanel(sp, paint, side, from, to) {
  const outline = wingOutline(sp), span = sp.halfSpan, w = sp.wing;
  return surface(6, 4, (u, v) => {
    const ug = lerp(from, to, u), [lead, trail] = outline(ug);
    const y = w.camber * Math.sin(Math.PI * v) * (1 - ug * .6);
    return [side * (ug - from) * span, y, lerp(lead, trail, v)];
  }, (u, v) => paint(lerp(from, to, u), v));
}
function tailPanel(sp, paint) {
  const t = sp.tail;
  return surface(4, 6, (u, v) => {
    const across = v * 2 - 1, width = lerp(t.root, t.tip, u);
    const end = t.length * (1 + t.curve * (1 - across * across) - Math.max(0, t.curve) * .5);
    // A shallow inverted V keeps the tail readable when seen edge-on.
    return [across * width * .5, -u * t.length * .12 - Math.abs(across) * width * .2, u * end];
  }, paint);
}

// When the wrist folds in, the secondaries wrap the flank and the tips
// of the primaries lie along the tail. Use a separate curved surface so
// that the thin flight panels do not disappear inside the breast.
function foldedPanel(sp,side) {
  const [w,h,l]=sp.body;
  const end=clamp(sp.halfSpan*.53,l*1.1,l*1.65);
  return surface(20,12,(u,v)=>{
    const z=lerp(-l*.59,end,u);
    const arch=Math.sqrt(Math.max(.0001,1-((u-.42)/.58)**2));
    const chord=(.02+arch*(1-u*.58))*Math.sqrt(Math.min(1,u*8));
    const y=h*(.22-.22*u+(v-.5)*1.53*chord);
    const around=Math.sqrt(Math.max(0,1-(y/h)**2-(z/l)**2));
    const root=Math.max(around,.93-.65*u);
    const x=w*(root+.17*chord*Math.sin(v*Math.PI)+.042)
      *(.91+.09*Math.min(1,u/.13,(1-u)/.09));
    return [side*x,y,z];
  },(u,v)=>{
    const pigment=sp.wingColor(u,1-v);
    const shaft=(1-v)*5+u*1.5;
    const stripe=u>.36 ? .065*Math.sin(TAU*shaft) : .035*Math.cos(13*v+10*u);
    return pigment.clone().multiplyScalar(.91+.16*v+stripe);
  });
}

// A seamless tile of overlapping coverts. Keep the average neutral in
// linear light. Mipmaps bring small birds back to their field-mark colours.
function featherMap() {
  const size=256, pixels=new Uint16Array(size*size*4);
  const half=THREE.DataUtils.toHalfFloat;
  const one=half(1);
  const bell=x=>Math.exp(-x*x);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u=x/size, v=y/size;
    const a=4*u+.083*Math.sin(TAU*(u+2*v))+.04*Math.sin(TAU*(3*u-v));
    const b=4*v+.085*Math.sin(TAU*(3*u+v))+.054*Math.sin(TAU*(u-2*v));
    // Each tip casts a short shadow on the row below. Offset neighbouring
    // rows by half a feather and angle fine barbs away from the central shaft.
    const row=Math.floor(b);
    let light=0;
    for (let j=row-1; j<=row; j++) {
      const across=a+.5*j;
      const d=Math.abs(across-Math.round(across));
      const end=b-j-1+.88*d*d;
      const tip=.13*bell((end+.072)*12)-.24*bell((end-.025)*8);
      const shaft=.135*bell(d*29)*bell((end+.49)*2);
      const barb=Math.sin(90*(d+.34*end)+2*Math.sin(21*d+6*end));
      light+=(tip+shaft+.068*barb*bell((end+.36)*2))*(1-2.8*d*d);
    }
    const i=(y*size+x)*4;
    pixels[i]=pixels[i+1]=pixels[i+2]=half(1.02+light);
    pixels[i+3]=one;
  }
  const map=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat,THREE.HalfFloatType);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// Project in the rig's local frame, across seams between the breast and rump.
// The folded wing has longer feathers following the line of the tail.
function featherUV(geo,sp,wing=false) {
  const [w,h,l]=sp.body, p=geo.attributes.position;
  const uv=new THREE.BufferAttribute(new Float32Array(2*p.count),2);
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i)/w, y=p.getY(i)/h, z=p.getZ(i)/l;
    if (wing) uv.setXY(i,1.48*y+.25*z,.82*z-.12*y-.20*x*x);
    else uv.setXY(i,1.65*y+.31*z+.85*x,1.4*z-.58*y+.26*x*x);
  }
  geo.setAttribute('uv',uv);
}

const geometryCache = new Map();
function speciesGeometry(id, variant, base) {
  // A field study can use the same articulated rig before a species has
  // resident behaviour and licensed calls. Keep its geometry cache separate.
  const key = base===SPECIES[id] ? `${id}:${variant}` : base.variants?.[variant] ?? base;
  if (geometryCache.has(key)) return geometryCache.get(key);
  const sp = { ...base, ...(base.variants?.[variant] || {}) };
  const [bw, bh, bl] = sp.body, h = sp.head, beak = sp.beak;
  const sphere = (w = 12, hh = 9) => new THREE.SphereGeometry(1, w, hh);
  const bodyColor = (x, y, z) => sp.bodyColor(x, y, z);

  const bodyParts = [
    { geometry: sphere(14, 10), matrix: at(0, 0, 0, bw, bh, bl), paint: bodyColor },
    // A tapering rump and a fuller breast keep the profile from looking like an egg.
    { geometry: sphere(10, 7), matrix: at(0, -bh * .05, bl * .55, bw * .72, bh * .7, bl * .55), paint: (x, y, z) => bodyColor(x * .7, y * .7, .3 + z * .5) },
    { geometry: sphere(10, 7), matrix: at(0, bh * .05, -bl * .5, bw * .9, bh * .88, bl * .5), paint: (x, y, z) => bodyColor(x * .9, y * .9, -.45 + z * .4) },
  ];

  const neckLength = h.neck ?? 0;
  const headParts = [];
  if (neckLength) headParts.push({ geometry: sphere(8, 6), matrix: at(0, h.up * .45, -h.forward * .45, neckLength, h.up * .75 + neckLength, neckLength * 1.1, -.35), paint: (x, y, z) => sp.headColor(x, y * .4 - .45, z * .5 + .2) });
  headParts.push({ geometry: sphere(12, 9), matrix: at(0, h.up, -h.forward, h.r * .92, h.r, h.r * 1.12), paint: (x, y, z) => sp.headColor(x, y, z) });
  const beakLength = beak.length, beakZ = -h.forward - h.r * .95;
  const beakGeometry = new THREE.ConeGeometry(beak.r, beakLength, 8, 1).rotateX(-Math.PI / 2).translate(0, 0, -beakLength / 2);
  headParts.push({ geometry: beakGeometry, matrix: at(0, h.up - h.r * .12, beakZ, beak.flat ? 1.6 : 1, beak.flat ? .55 : 1, 1, beak.flat ? -.05 : .04), paint: (x, y, z) => beak.tip && z < -beakLength * .75 ? c(beak.tip) : c(beak.color) });
  if (beak.hook) headParts.push({ geometry: new THREE.ConeGeometry(beak.r * .55, beak.hook * 1.6, 6, 1).rotateX(Math.PI), matrix: at(0, h.up - h.r * .2, beakZ - beakLength * .82, 1, 1, 1, .5), paint: solid(beak.color) });
  for (const side of [-1, 1]) headParts.push({ geometry: sphere(6, 5), matrix: at(side * h.r * .78, h.up + h.r * .22, -h.forward - h.r * .48, h.r * .2), paint: solid(sp.eye) });
  if(id==='metaltail')for(const sign of [-1,1]){
    headParts.push({geometry:sphere(6,4),matrix:at(sign*h.r*.96,h.up+h.r*.28,-h.forward-h.r*.49,h.r*.065),paint:solid('#fff1c2')});
    headParts.push({geometry:sphere(7,4),matrix:at(sign*h.r*.9,h.up+h.r*.15,-h.forward-h.r*.03,.0008,.0012,.0022),paint:solid('#e6dab7')});
  }
  const tail = tailPanel(sp, sp.tailColor);
  const wing = side => ({
    inner: wingPanel(sp, sp.wingColor, side, 0, sp.wing.inner),
    outer: wingPanel(sp, sp.wingColor, side, sp.wing.inner, 1),
  });
  const legParts = [
    { geometry: new THREE.CylinderGeometry(sp.legWidth, sp.legWidth * .85, sp.legHeight, 5, 1).translate(0, -sp.legHeight / 2, 0), matrix: at(0, 0, 0), paint: solid(sp.legColor) },
    // A woodpecker grips bark with two opposed pairs.
    ...(sp.barkReach?[-.39,.39,Math.PI-.39,Math.PI+.39]:[-.45, 0, .45, Math.PI]).map(a => ({
      geometry: new THREE.CylinderGeometry(sp.legWidth * .55, sp.legWidth * .4, sp.legHeight * .42, 4, 1).rotateX(Math.PI / 2).translate(0, 0, -sp.legHeight * .21),
      matrix: at(0, -sp.legHeight + sp.legWidth * .5, 0, 1, 1, a === Math.PI ? .6 : 1, 0, a, 0), paint: solid(sp.legColor),
    })),
  ];
  // Plumage ornaments, bills and feet are baked into the moving part, once
  // per variant. No additional draw calls or per-frame geometry allocation.
  const foldedParts=[];
  sp.detail?.({bodyParts,headParts,legParts,foldedParts,beakGeometry,sphere,at,solid,sp});
  const body = mergeParts(bodyParts), head = mergeParts(headParts), leg = mergeParts(legParts);
  const geometries = { body, head, tail, left: wing(-1), right: wing(1), leg, sp };
  if (foldedParts.length) geometries.folded=mergeParts(foldedParts);
  if (sp.guide && !sp.customCoverts && !geometries.folded) for (const [wing,side] of [[geometries.left,-1],[geometries.right,1]]) {
    wing.folded=foldedPanel(sp,side);
  }
  sp.finishGeometry?.(geometries);
  // The dedicated jay paints its own mantle. Notebook study models
  // project the vertex pigments directly, without sampling a surface map.
  if (base===SPECIES[id]) {
    featherUV(body,sp);
    for (const panel of [geometries.folded,geometries.left.folded,geometries.right.folded]) {
      if (panel) featherUV(panel,sp,true);
    }
  }
  if (!base.transient) geometryCache.set(key, geometries);
  return geometries;
}

let sharedMaterial, blurMaterial, featherMaterial;
function materials() {
  sharedMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, metalness: 0, side: THREE.DoubleSide });
  blurMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: .42, depthWrite: false });
  return { plumage: sharedMaterial, blur: blurMaterial };
}
export function disposeBirdAssets() {
  for (const g of geometryCache.values()) {
    for (const value of [g.body, g.head, g.tail, g.leg, g.left.inner, g.left.outer, g.right.inner, g.right.outer,g.left.folded,g.right.folded,g.folded]) value?.dispose();
  }
  geometryCache.clear();
  shrubCache?.geometry.dispose(); shrubCache = null;
  featherMaterial?.map.dispose(); featherMaterial?.dispose(); featherMaterial=null;
  sharedMaterial?.dispose(); blurMaterial?.dispose(); sharedMaterial = blurMaterial = null;
}

/* -------------------------------------------------------------------- rig */

export function neutralPose() {
  return {
    fold: 1, wingPhase: 0, flapAmp: 0, dihedral: .08, sweep: 0, hover: 0,
    bodyPitch: 0, bodyRoll: 0, bodyLift: 0, crouch: 0,
    headYaw: 0, headPitch: 0, tailPitch: 0, tailSpread: 0,
    legTuck: 0, legReach: 0, legPhase: 0, legSwing: 0, hideLegs: 0, cling: 0,
  };
}

export function createBird(id, variant = 0, profile=SPECIES[id]) {
  const geo = speciesGeometry(id, variant,profile), sp = geo.sp, mats = materials();
  const [bw, bh, bl] = sp.body;
  const group = new THREE.Group();
  group.name = sp.name;
  group.userData.species = id;
  const add = (parent, geometry, name, material = mats.plumage) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    parent.add(m);
    return m;
  };
  const restBodyY = sp.legHeight + bh * .82;
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = restBodyY; group.add(body);
  const coat=profile===SPECIES[id]
    ? (featherMaterial??=Object.assign(mats.plumage.clone(),{map:featherMap()}))
    : mats.plumage;
  add(body, geo.body, 'Body',coat);
  const coverts = geo.folded ? add(body,geo.folded,'Folded wings',coat) : null;
  const head = new THREE.Group(); head.name = 'Head'; head.rotation.order = 'YXZ';
  head.position.set(0, bh * .62, -bl * .78); body.add(head);
  add(head, geo.head, 'Head');
  const tail = new THREE.Group(); tail.name = 'Tail'; tail.position.set(0, bh * .18, bl * .92); body.add(tail);
  add(tail, geo.tail, 'Tail');
  const wingMaterial = sp.blurWings ? mats.blur : mats.plumage;
  const wings = [-1, 1].map(side => {
    const shoulder = new THREE.Group(); shoulder.name = side < 0 ? 'Left wing' : 'Right wing';
    shoulder.position.set(side * bw * .72, bh * .5, -bl * .3);
    body.add(shoulder);
    const set = side < 0 ? geo.left : geo.right;
    const inner = add(shoulder, set.inner, 'Inner wing', wingMaterial);
    const elbow = new THREE.Group(); elbow.position.x = side * sp.wing.inner * sp.halfSpan; shoulder.add(elbow);
    const outer = add(elbow, set.outer, 'Outer wing', wingMaterial);
    const folded = set.folded ? add(body, set.folded, 'Folded wing',coat) : null;
    return { side, shoulder, elbow, inner, outer, folded };
  });
  const legs = [-1, 1].map(side => {
    const hip = new THREE.Group(); hip.name = 'Leg';
    hip.position.set(side * bw * .38, sp.legHeight, bl * .05);
    group.add(hip);
    add(hip, geo.leg, 'Leg');
    return { side, hip };
  });

  function apply(p) {
    const fold = clamp(p.fold, 0, 1), open = 1 - fold;
    if (coverts) coverts.visible = fold > .79 && !p.hover;
    const crouchDrop = sp.legHeight * .38 * p.crouch;
    body.position.y = restBodyY - crouchDrop + p.bodyLift;
    body.rotation.set(p.bodyPitch, 0, p.bodyRoll);
    if(sp.levelHead){
      // A horned owl holds its facial disc upright while swivelling on
      // the neck. Cancel the breast pitch before turning, then look down.
      head.rotation.set(-p.bodyPitch,p.headYaw,0,'XYZ');
      head.rotateX(p.headPitch);
    }else head.rotation.set(p.headPitch - p.bodyPitch * .55, p.headYaw, 0);
    tail.rotation.x = -p.tailPitch - (sp.tailPitch ?? 0) * fold;
    if (sp.barkReach && p.cling>0) {
      // Solve for the tail angle that keeps the central feather against
      // the bark as the back arches away between strikes.
      const pivot=bh*.18*Math.sin(p.bodyPitch)+bl*.92*Math.cos(p.bodyPitch);
      const y=sp.tail.length*.12, z=sp.tail.length*(1+sp.tail.curve*.5);
      const angle=Math.acos(clamp((-sp.barkReach-pivot)/Math.hypot(y,z),-1,1))-Math.atan2(y,z);
      tail.rotation.x=lerp(tail.rotation.x,angle-p.bodyPitch,p.cling);
    }
    // The conebill grips with its feet and keeps its flexible tail clear.
    if (sp.gripReach && p.cling>0)tail.rotation.x=lerp(tail.rotation.x,1.94-p.bodyPitch,p.cling);
    tail.scale.x = 1 + p.tailSpread * .9;
    const s = Math.sin(p.wingPhase), s2 = Math.sin(p.wingPhase - .7);
    for (const w of wings) {
      const { side, shoulder, elbow, inner, outer } = w;
      if (sp.blurWings) inner.material = outer.material = fold < .5 ? mats.blur : mats.plumage;
      if (p.hover > 0) {
        // Hummingbird stroke: wings sweep fore and aft about the shoulder with
        // only a little lift, the leading edge twisting at each reversal.
        const h = p.hover;
        shoulder.rotation.set(Math.cos(p.wingPhase) * .5 * h, -side * (.1 + .85 * s) * h, side * (.25 + .08 * s) * h);
        elbow.rotation.set(0, -side * .12 * h, 0);
      } else {
        const flap = p.dihedral + p.flapAmp * s;
        // Euler XYZ applies Z (flap) first, then Y (fold back / sweep), then X (twist).
        shoulder.rotation.set(p.flapAmp * .18 * Math.cos(p.wingPhase) * open,
          -side * (fold * 1.42 - p.sweep * open + Math.max(0, -s) * p.flapAmp * .25 * open),
          side * (flap * open - .12 * fold));
        elbow.rotation.set(0, -side * (fold * .12 + Math.max(0, -s2) * p.flapAmp * .45 * open), side * p.flapAmp * .55 * s2 * open);
      }
      shoulder.scale.set(1 - .28 * fold, 1, 1 - .42 * fold);
      // Birds with a continuous wrist seam sweep from the shoulder.
      if (sp.hingeOnly) elbow.rotation.y = 0;
      elbow.scale.set(1 - .45 * fold, 1, sp.hingeOnly ? 1 : 1 - .25 * fold);
      const tucked = (w.folded || coverts || sp.customCoverts) && fold > .79 && !p.hover;
      inner.visible = outer.visible = !tucked;
      if (w.folded) w.folded.visible = tucked;
    }
    const legsVisible = p.hideLegs < .5 && p.legTuck < .9;
    for (const leg of legs) {
      leg.hip.visible = legsVisible;
      leg.hip.position.y = sp.legHeight - crouchDrop * .4 + p.bodyLift * .8;
      leg.hip.rotation.x = -1.35 * p.legTuck + .75 * p.legReach + p.legSwing * Math.sin(p.legPhase + (leg.side > 0 ? Math.PI : 0));
      const plane=sp.barkReach??sp.gripReach;
      if (plane) {
        const grip=p.cling??0;
        leg.hip.position.z=lerp(bl*.05,sp.legHeight-plane,grip);
        leg.hip.rotation.x=lerp(leg.hip.rotation.x,Math.PI/2,grip);
      }
      leg.hip.scale.y = 1 - .3 * p.crouch - .45 * p.legTuck;
    }
  }
  const pose = neutralPose();
  apply(pose);
  return { group, species: id, profile: sp, pose, apply, restBodyY };
}

// A Chuquiraga-like flowering shrub: stiff upright stems clothed in small
// leaves, with orange flower heads at the tips. Metaltails feed and perch here.
let shrubCache;
export function createFloweringShrub(seed = 1) {
  if (!shrubCache) {
    const parts = [], flowers = [];
    let perch = null, tallest = 0;
    const rnd = (k) => { const s = Math.sin(k * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < 11; i++) {
      const yaw = i / 11 * TAU + rnd(i) * .5, tilt = .12 + rnd(i + 20) * .42, length = .55 + rnd(i + 40) * .65;
      const dir = new THREE.Vector3(Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw));
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      parts.push({ geometry: new THREE.CylinderGeometry(.008, .016, length, 5, 1).translate(0, length / 2, 0), matrix: new THREE.Matrix4().compose(new THREE.Vector3(), q, new THREE.Vector3(1, 1, 1)), paint: solid('#5b4630') });
      for (let k = 0; k < 4; k++) {
        const t = .28 + k * .19, p = dir.clone().multiplyScalar(length * t);
        parts.push({ geometry: new THREE.SphereGeometry(1, 7, 5), matrix: new THREE.Matrix4().compose(p, q, new THREE.Vector3(.06 - k * .008, .11, .06 - k * .008)),
          paint: (x, y) => c(y > 0 ? '#6f7a46' : '#4c5733') });
      }
      const tip = dir.clone().multiplyScalar(length);
      if (length > tallest) { tallest = length; perch = tip.clone(); }
      if (i % 4 !== 3) {
        flowers.push(tip.clone().add(dir.clone().multiplyScalar(.04)));
        parts.push({ geometry: new THREE.SphereGeometry(1, 8, 6), matrix: new THREE.Matrix4().compose(tip.clone().add(dir.clone().multiplyScalar(.035)), q, new THREE.Vector3(.04, .07, .04)),
          paint: (x, y) => c(y > .35 ? '#f2b23b' : '#de6f1d') });
      }
    }
    // The tallest stem is a bare lookout twig; drop the flower it may carry.
    const perchFlower = flowers.findIndex(f => f.distanceTo(perch) < .08);
    if (perchFlower >= 0) flowers.splice(perchFlower, 1);
    shrubCache = { geometry: mergeParts(parts), flowers, perch };
  }
  const mesh = new THREE.Mesh(shrubCache.geometry, materials().plumage);
  mesh.name = 'Flowering Chuquiraga shrub';
  mesh.userData.plantId = 'chuquiraga-shrub';
  mesh.rotation.y = seed * 2.39996;
  const s = .85 + ((seed * .618) % 1) * .4;
  mesh.scale.setScalar(s);
  return { mesh, flowers: shrubCache.flowers, perch: shrubCache.perch };
}

export function speciesCard(id) {
  const sp = SPECIES[id];
  return { id, name: sp.name, local: sp.local, latin: sp.latin, notes: sp.notes };
}
