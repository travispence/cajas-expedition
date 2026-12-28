import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3,
} from '../../vendor/three.module.js';

// Flowering silhouettes for the field camera. Neither the mesh nor a bird's
// visit is a botanical identification. See docs/gameplay/birds/nectar.md.
const plants = {
  fuchsia: {
    name: 'Pena pena · hanging tubes', height: 1.08, radius: .41, arms: 7,
    bark: '#745041', shoot: '#b2404d', leaf: '#527d39', flush: '#9dad55', blade: .09,
  },
  oreocallis: {
    name: 'Cucharillo · flowering sprays', height: 1.28, radius: .48, arms: 5,
    bark: '#69503a', shoot: '#995337', leaf: '#3b6240', flush: '#8f9943', blade: .115,
  },
  brachyotum: {
    name: 'Zarcillo sacha · paired bells', height: .425, radius: .214, arms: 9,
    bark: '#6b4a33', shoot: '#823f39', leaf: '#536830', flush: '#a09445', blade: .021,
  },
  ribes: {
    name: 'Ribes · trailing clusters', height: .52, radius: .25, arms: 7,
    bark: '#5e4438', shoot: '#935349', leaf: '#355f37', flush: '#849342', blade: .033,
  },
};

const up = new Vector3(0, 1, 0);
const radial = angle => new Vector3(Math.cos(angle), 0, Math.sin(angle));
const offset = (from, axis, distance) => from.clone().addScaledVector(axis, distance);
const mix = (a, b, t) => a.clone().lerp(b, t);
const tau = 2 * Math.PI;
const templates = new Map();
let material;

// Build directly into the final indexed buffers. Linear vertex colours keep
// both faces of every folded leaf readable without alpha cards or textures.
function builder() {
  const positions = [], colors = [], indices = [];
  const palette = new Map();

  function vertex(point, pigment, light = 1) {
    if (!palette.has(pigment)) palette.set(pigment, new Color(pigment));
    const { r, g, b } = palette.get(pigment);
    colors.push(r * light, g * light, b * light);
    return positions.push(point.x, point.y, point.z) / 3 - 1;
  }

  // Open at both ends. The outermost ring is the actual feeding aperture.
  function tube(a, b, r0, r1, color, tip = color, sides = 5) {
    const axis = b.clone().sub(a).normalize();
    const across = new Vector3().crossVectors(axis, Math.abs(axis.y) > .96 ? radial(0) : up).normalize();
    const top = new Vector3().crossVectors(across, axis);
    for (let i = 0; i < sides; i++) {
      const angle = tau * i / sides;
      const normal = top.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle));
      const k = vertex(offset(a, normal, r0), color, .85);
      vertex(offset(b, normal, r1), tip);
      const next = i + 1 < sides ? k + 2 : k - 2 * i;
      indices.push(k, k + 1, next, next, k + 1, next + 1);
    }
  }

  // Fold both halves around a raised midrib. Vary the margin for the
  // rounded lobes on Ribes, and taper to a narrow point on Brachyotum.
  function leaf(start, angle, length, rise, key, pigment) {
    const direction = radial(angle), across = radial(angle + Math.PI / 2);
    const width = length * ({ fuchsia: .21, oreocallis: .18, brachyotum: .16, ribes: .36 })[key];
    const at = (t, h) => offset(start, direction, t * length).addScaledVector(up, length * (rise * t + h));
    const root = vertex(start, pigment, .61);
    const ridge = vertex(at(.48, .12), pigment, 1.36);
    const apex = vertex(at(1, -.05), pigment, .91);
    const margin = key === 'ribes' ? [[.25,.85],[.38,.56],[.59,1],[.7,.45],[.79,.64]]
      : [[.32,.86],[.67,.93]];
    for (const sign of [-1, 1]) {
      let last = root;
      for (const [t, w] of margin) {
        const next = vertex(offset(at(t, .035), across, width * w * sign), pigment, .71 + .1 * sign);
        if (sign === 1) indices.push(last, ridge, next);
        else indices.push(last, next, ridge);
        last = next;
      }
      if (sign === 1) indices.push(last, ridge, apex);
      else indices.push(last, apex, ridge);
    }
  }

  // Background foliage uses a simpler pointed blade. Changing the tilt of
  // alternating leaves keeps the inner shoots visible from the trail.
  function shootLeaf(start, angle, length, rise, width, color) {
    const out = radial(angle), side = radial(angle + Math.PI / 2);
    const end = offset(start, out, length).addScaledVector(up, length * rise);
    const mid = mix(start, end, .47).addScaledVector(up, length * .08);
    const edge = side.addScaledVector(up, .36 * Math.sin(angle)).multiplyScalar(width * length);
    const a = vertex(start, color, .39);
    const b = vertex(mid.clone().add(edge), color, .73);
    const c = vertex(end, color, 1.36);
    const d = vertex(mid.clone().sub(edge), color, .96);
    indices.push(a, b, c, a, c, d);
  }

  // A petal spreads away from a tube near its lip, leaving a hollow
  // centre. Each lobe has a ridge and a different colour at its tip.
  function lobe(base, axis, angle, radius, flare, length, pigment, tip) {
    const side = new Vector3().crossVectors(axis, up).normalize();
    const normal = side.applyAxisAngle(axis, angle);
    const tangent = new Vector3().crossVectors(axis, normal);
    const a = offset(base, normal, radius);
    const b = offset(a, axis, length * .55).addScaledVector(normal, flare * .43);
    const c = offset(a, axis, length).addScaledVector(normal, flare);
    const root = vertex(a, pigment, .77), end = vertex(c, tip);
    const mid = vertex(offset(b, normal, .0008), tip, 1.2);
    for (const sign of [-1, 1]) {
      const edge = vertex(offset(b, tangent, sign * radius * .59), pigment);
      indices.push(root, mid, edge, edge, mid, end);
    }
  }

  function finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
  return { tube, leaf, shootLeaf, lobe, finish };
}

// Arc pendant pedicels away from the foliage. Only outward-facing flowers
// supply local targets for wildlife.makeShrubs to rotate and scale.
function inflorescence(key, model, start, angle, flowers) {
  const { tube, lobe } = model;
  const out = radial(angle);
  const side = radial(angle + Math.PI / 2);
  if (key === 'oreocallis') {
    const top = offset(start, up, .113);
    tube(start, top, .005, .002, '#a36849', '#e8a27c');
    for (let i = 0; i < 10; i++) {
      const from = mix(start, top, .07 + .1 * i);
      const axis = radial(angle + (i - 3) * 2.4).addScaledVector(up, i === 3 ? -.29 : .12 + i * .18).normalize();
      const mouth = offset(from, axis, .045 + Math.sin(i * 4) * .004);
      const mid = mix(from, mouth, .53).addScaledVector(up, -.004);
      tube(from, mid, .0034, .003, '#d97b89', '#f29da0');
      tube(mid, mouth, .003, .0041, '#f29da0', '#fff0cc');
      const base = offset(mouth, up, .003);
      const bent = offset(mouth, up, .015).addScaledVector(axis, .008);
      const arc = mix(base, bent, .53).addScaledVector(axis, .004);
      const curl = offset(bent, axis, -.009).addScaledVector(up, .005);
      tube(base, arc, .0011, .001, '#f6c69c', '#fff4d1', 3);
      tube(arc, bent, .001, .0009, '#fff4d1', '#fff4d1', 3);
      tube(bent, curl, .001, .0016, '#fff1cf', '#fbc159', 3);
      if (i === 3) flowers.push(mouth);
    }
    return;
  }
  if (key === 'ribes') {
    const bottom = offset(start, up, -.085).addScaledVector(out, .016);
    tube(start, bottom, .001, .0007, '#9c493c', '#c7615c', 4);
    for (let i = 0; i < 6; i++) {
      const from = mix(start, bottom, .2 + .16 * i);
      const axis = radial(angle + (i - 4) * 2.4).addScaledVector(up, -.55).normalize();
      const cup = offset(from, axis, .009);
      const mouth = offset(cup, axis, .010);
      tube(from, cup, .0008, .0021, '#a9434b', '#c9505c', 3);
      tube(cup, mouth, .0021, .0033, '#d43553', '#ff8c7b');
      tube(mouth, offset(mouth, axis, -.003), .0032, .002, '#ffc25e', '#bf562d');
      if (i === 4) {
        for (let j = 0; j < 5; j++) lobe(mouth, axis, j * tau / 5, .0032, .002, .0024, '#ed6269', '#ffc67f');
        flowers.push(mouth);
      }
    }
    return;
  }
  if (key === 'brachyotum') {
    for (const sign of [-1, 1]) {
      const from = offset(start, side, sign * .014).addScaledVector(up, -.015);
      tube(start, from, .0012, .0014, '#9b3a40', '#e01657', 4);
      const axis = out.clone().addScaledVector(side, .15 * sign).addScaledVector(up, -.65).normalize();
      const neck = offset(from, axis, .008);
      const mouth = offset(from, axis, .020);
      tube(from, neck, .0025, .006, '#ae164e', '#fc3073');
      tube(neck, mouth, .0055, .004, '#8b217e', '#401b62');
      for (let j = 0; j < 4; j++) lobe(neck, axis, j * tau / 4, .0055, .0016, .006, '#e41455', '#f24e79');
      flowers.push(mouth);
    }
    return;
  }

  // Fuchsia. Four reflexed sepals surround the inner set of four petals.
  const cup = offset(start, out, .029).addScaledVector(up, -.034);
  const axis = out.clone().addScaledVector(up, -.61).normalize();
  const lip = offset(cup, axis, .055);
  tube(start, cup, .0014, .0031, '#a63443', '#bc2445');
  tube(cup, lip, .0037, .0068, '#a4123b', '#fb315d', 8);
  for (let i = 0; i < 4; i++) {
    const az = i * Math.PI / 2;
    lobe(lip, axis, az, .006, .014, .019, '#e92149', '#ff7859');
    lobe(lip, axis, az + Math.PI / 4, .005, .003, .022, '#aa1133', '#ff3978');
    const normal = side.clone().applyAxisAngle(axis, az);
    const stamen = offset(lip, normal, .004);
    const anther = offset(lip, axis, .032).addScaledVector(normal, .012);
    tube(stamen, anther, .00055, .00083, '#fab896', '#ffd774', 3);
  }
  flowers.push(offset(lip, axis, .022));
}

function grow(key, variant) {
  const spec = plants[key];
  const { height, radius, arms, bark, shoot, leaf, flush, blade } = spec;
  const model = builder();
  const { tube } = model;
  const flowers = [];
  const small = key === 'brachyotum' || key === 'ribes';
  const upright = key === 'oreocallis';
  const noise = n => .5 + .5 * Math.sin(n * 71.14 + variant * 234.7);
  const origin = new Vector3();
  const fork = offset(origin, up, height * (upright ? .39 : .13));
  const peak = offset(origin, up, height * .98).addScaledVector(radial(.31), -radius * .35);
  const wood = small ? .006 : .016;
  const trunkBend = mix(fork, peak, .52).addScaledVector(radial(1.05), radius * .18);
  tube(origin, fork, wood * 1.44, wood, bark, bark, 7);
  tube(fork, trunkBend, wood, wood * .72, bark, bark, 6);
  tube(trunkBend, peak, wood * .72, .0034, bark, shoot, 6);
  function spray(base, angle, rise, distance) {
    const tip = offset(base, radial(angle), distance).addScaledVector(up, rise);
    tube(base, tip, small ? .0015 : .0027, .0007, shoot, leaf, 3);
    const paired = key === 'brachyotum' || key === 'fuchsia';
    const count = key === 'ribes' ? 13 : 9;
    for (let j = 0; j < count; j++) {
      const pivot = mix(base, tip, (j + .9) / count);
      const size = blade * (.67 + .42 * noise(j - angle));
      const tilt = .66 * noise(j + angle) - .03;
      const bearing = angle + j * (paired ? 1.571 : 2.4);
      const tone = j < count * .69 ? leaf : flush;
      const width = key === 'ribes' ? .35 : .21;
      model.shootLeaf(pivot, bearing, size, tilt, width, tone);
      if (paired) model.shootLeaf(pivot, bearing + Math.PI, size, tilt, width, tone);
    }
  }
  for (let j = 0; j < 7; j++) {
    const at = mix(trunkBend, peak, j / 10);
    spray(at, j * 2.4, height * (.12 + .08 * noise(j)), radius * .42);
  }
  for (let i = 0; i < arms; i++) {
    const angle = i * tau / arms + .27 * noise(i + 5);
    const out = radial(angle);
    const extent = radius * (.72 + .28 * noise(i));
    const from = mix(fork, trunkBend, (i % 3) * .24);
    const bend = offset(from, radial(angle + .36 * Math.sin(6.8 * i)), extent * .57)
      .addScaledVector(up, height * (.17 + .13 * noise(i + 8)));
    const tip = offset(origin, up, height * (.61 + .25 * noise(i + 4))).addScaledVector(out, extent);
    const shoulder = mix(bend, tip, .63).addScaledVector(up, upright ? -.04 : height * .074);
    tube(from, bend, wood * .55, wood * .36, bark, shoot);
    tube(bend, shoulder, wood * .36, wood * .19, shoot, shoot);
    tube(shoulder, tip, wood * .19, .0015, shoot, shoot, 4);
    for (let j = 0; j < 4; j++) {
      const node = j < 2 ? mix(from, bend, .42 + .32 * j) : mix(bend, shoulder, .33 * (j - 1));
      const facing = angle + (j % 2 ? 1 : -1) * (.65 + .78 * noise(i + j));
      spray(node, facing, height * (.14 + .09 * noise(j - i)), radius * (.35 - j * .057));
    }
    const opposite = key === 'fuchsia' || key === 'brachyotum';
    const count = small ? 9 : 7;
    for (let j = 0; j < count; j++) {
      const t = .1 + .84 * j / count;
      const base = t < .6 ? mix(bend, shoulder, t / .6) : mix(shoulder, tip, (t - .6) / .4);
      const size = blade * (.72 + .28 * noise(i * count + j));
      const facing = angle + 1.48 + (opposite ? j * Math.PI / 2 : j * 2.4);
      const rise = .28 + .38 * noise(i - j);
      const tone = j < count - 2 ? leaf : flush;
      model.leaf(base, facing, size, rise, key, tone);
      if (opposite) model.leaf(base, facing + Math.PI, size, rise, key, tone);
    }
    // Short lateral growth fills the inner crown without blocking an
    // approach to the exposed flowers at the ends of the main branches.
    const side = angle + (i % 2 ? -1 : 1) * 1.08;
    const offshoot = offset(bend, radial(side), extent * .35).addScaledVector(up, height * .14);
    tube(bend, offshoot, wood * .2, .0011, shoot, shoot, 4);
    for (let j = 0; j < 6; j++) {
      const at = mix(bend, offshoot, .16 + j * .16);
      model.leaf(at, side + j * 2.4, blade * .86, .44, key, j === 5 ? flush : leaf);
    }
    inflorescence(key, model, tip, angle, flowers);
  }
  // A true, horizontal bare twig with the foot contact on its top surface.
  const elbow = offset(peak, radial(0), radius * .16).addScaledVector(up, .026);
  const end = offset(elbow, radial(0), .095);
  const middle = mix(elbow, end, .56);
  tube(peak, elbow, .004, .003, shoot, bark);
  tube(elbow, middle, .003, .003, bark, bark, 6);
  tube(middle, end, .003, .0015, bark, shoot, 6);
  return { geometry: model.finish(), perch: offset(middle, up, .003), flowers };
}

// These are broad art-direction bands, not occurrence data. The shape of
// the bill can favour a long tube only where its plant type is plausible.
function choose(seed, { elevation = 3800, forest, scrub, kind, bill }) {
  const choice = (Math.imul(seed, 2654435761) >>> 0) / 4294967296;
  const long = bill >= .023 || kind === 'sword-billed-hummingbird' || kind === 'rainbow-starfrontlet';
  if (elevation <= 3400 || (forest && elevation < 3580)) {
    if (long) return 'fuchsia';
    return choice < (forest ? .72 : .56) ? 'oreocallis' : 'fuchsia';
  }
  if (elevation < 3660 && (forest || scrub) && long) return 'fuchsia';
  return choice < (scrub || forest ? .44 : .26) ? 'ribes' : 'brachyotum';
}

export function createNectarPlant(seed = 1, habitat = {}) {
  const key = choose(seed, habitat);
  const variant = seed & 1;
  const id = key + variant;
  if (!templates.has(id)) templates.set(id, grow(key, variant));
  const { geometry, flowers, perch } = templates.get(id);
  material ??= new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: .92 });
  const mesh = new Mesh(geometry, material);
  mesh.name = plants[key].name;
  mesh.userData.nectarPlant = key;
  mesh.userData.plantId = ({fuchsia:'fuchsia-vulcanica',oreocallis:'oreocallis-racemes',
    brachyotum:'brachyotum-bells',ribes:'ribes-lehmannii'})[key];
  mesh.rotation.y = seed * 2.3999632297;
  mesh.scale.setScalar(.88 + ((Math.imul(seed, 1597334677) >>> 0) / 4294967296) * .22);
  return { mesh, flowers: flowers.map(f => f.clone()), perch: perch.clone() };
}

export function disposeNectarPlants() {
  for (const template of templates.values()) template.geometry.dispose();
  templates.clear();
  material?.dispose();
  material = null;
}
