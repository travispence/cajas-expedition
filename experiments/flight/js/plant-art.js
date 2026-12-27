import { addBrushContact } from './brush-contact.js';
import {windGLSL} from './landscape-weather.js';
import * as THREE from '../vendor/three.module.js';
import { flora } from '../../../studio/dem-render.js';
import { freezeStatic, shareGeometry } from './alpine-light.js';

const groundPlants = ['paramo-tussock', 'chuquiraga-sprig', 'puya-rosette', 'paramo-cushion', 'gynoxys-shrub'];
const trees = ['polylepis-zigzag-3', 'polylepis-windswept-42'];

// A small, shared atlas. Each column is one plant, with side, end and overhead
// projections in the first three rows. The same shoots supply the close 3D trees.
const CELL = 256,
  COLS = 8,
  ROWS = 4;
const TAU = Math.PI * 2,
  GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const PLANT = { straw: 0, green: 1, cushion: 2, puya: 3, shrub: 4 };
const TREE_COLUMN = 5;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// A shortening leader and a shorter lateral shoot fork at each node (ABOP,
// chapter 2). A sideways first axis and upturned daughters give the trees the
// open elbows visible in the Workbench Polylepis photographs.
function growTree(habit) {
  const random = seeded(492 + habit * 701),
    stems = [],
    tips = [];
  function grow(base, direction, length, radius, order, azimuth) {
    const joint = base.clone().addScaledVector(direction, length * 0.52);
    const rising = direction
      .clone()
      .add(vec((random() - 0.48) * 0.64, 0.27, (random() - 0.5) * 0.58))
      .normalize();
    const end = joint.clone().addScaledVector(rising, length * 0.48);
    stems.push([base, joint, radius, radius * 0.83], [joint, end, radius * 0.83, radius * 0.68]);
    if (order === 0) {
      tips.push({
        center: end,
        width: 0.16 + random() * 0.095,
        height: 0.13 + random() * 0.08,
        turn: random() * TAU,
      });
      return;
    }
    const spread = 0.9 + random() * 0.46;
    const side = vec(Math.cos(azimuth) * spread, 0.12 + random() * 0.46, Math.sin(azimuth) * spread);
    grow(
      end,
      rising.clone().addScaledVector(side, -0.51).normalize(),
      length * 0.77,
      radius * 0.68,
      order - 1,
      azimuth + GOLDEN_ANGLE,
    );
    grow(
      end,
      rising.clone().multiplyScalar(0.39).add(side).normalize(),
      length * 0.65,
      radius * 0.54,
      order - 1,
      azimuth - 1.84,
    );
  }
  const lean = [-0.87, 0.19, 0.73][habit];
  grow(vec(0, -0.048, 0), vec(lean, 0.78, 0.16).normalize(), 0.4, 0.053, 3, 0.4 + habit);
  grow(
    vec(0.025, -0.048, 0.02),
    vec(0.74 - lean * 0.32, 0.61, -0.39).normalize(),
    0.34,
    0.039,
    2,
    3.2 + habit,
  );
  return { stems, tips };
}

function makePlantAtlas(forms) {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLS;
  canvas.height = CELL * ROWS;
  const ctx = canvas.getContext('2d');
  // All coordinates below are in fractions of a model metre. Edges of each
  // cell are transparent so mip levels can blend without a coloured fringe.
  function cell(col, row, draw) {
    ctx.save();
    ctx.translate(col * CELL, row * CELL);
    ctx.beginPath();
    ctx.rect(2, 2, CELL - 4, CELL - 4);
    ctx.clip();
    draw();
    ctx.restore();
  }
  function project(p, view) {
    if (view === 2) return [128 + p.x * 148, 128 + p.z * 148];
    return [128 + (view === 0 ? p.x : -p.z) * 148, 247 - p.y * 217];
  }
  function stroke(a, b, width, ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  function ellipse(x, y, rx, ry, angle, ink) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
    ctx.fill();
  }
  function bladeFan(kind, view) {
    const puya = kind === PLANT.puya,
      green = kind === PLANT.green;
    const rand = seeded(385 + kind * 92),
      blades = [];
    const count = puya ? 51 : 222;
    for (let n = 0; n < count; n++) {
      // Older outer leaves arch farther from the centre. The rosette uses
      // the divergence angle and square-root radius from ABOP, section 4.1.
      const fraction = Math.sqrt((n + 0.5) / count),
        angle = n * GOLDEN_ANGLE + (puya ? 0 : rand() * 0.8);
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      const reach = puya ? 0.07 + 0.68 * fraction ** 2 : 0.10 + 0.67 * fraction * (.48 + .52 * rand());
      const height = puya ? 0.43 + 0.32 * (1 - fraction) : 0.69 + rand() * .39 - fraction * .25;
      const root = puya ? fraction * 0.075 : 0.028 + fraction * .18;
      const base = vec(dx * root, 0.018, dz * root);
      const bend = vec(dx * reach * 0.49, height * (puya ? 0.72 : 1.23), dz * reach * 0.49);
      const tip = vec(dx * reach, height * (1 - fraction * (puya ? .70 : .92)), dz * reach);
      if (!puya) {
        const lean=.08+.14*fraction;
        bend.x+=lean*.45; tip.x+=lean; tip.z-=lean*.40;
      }
      blades.push({
        base,
        bend,
        tip,
        width: puya ? 4.2 + rand() * 3.4 : 0.6 + rand() * 1.15,
        tone: rand(),
        dry: puya ? fraction > .83 : rand() < (green ? .05+.33*fraction : .18+.74*fraction),
      });
    }
    blades.sort((a, b) => (view === 0 ? a.tip.z - b.tip.z : a.tip.x - b.tip.x));
    for (const { base, bend, tip, width, tone, dry } of blades) {
      const [x, y] = project(base, view),
        [cx, cy] = project(bend, view),
        [tx, ty] = project(tip, view);
      const gradient = ctx.createLinearGradient(x, y, tx, Math.min(y - 1, ty));
      gradient.addColorStop(0, dry ? '#51402d' : '#303b26');
      const light = Math.round(tone * 17);
      gradient.addColorStop(
        0.48,
        dry ? `hsl(38 34% ${35 + light}%)` : `hsl(${puya ? 70 : 77} 24% ${24 + light}%)`,
      );
      gradient.addColorStop(1, dry ? `hsl(43 43% ${55 + light}%)` : puya ? '#ac7449' : '#999a5a');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(x - width, y);
      ctx.quadraticCurveTo(cx - width * 0.78, cy, tx, ty);
      ctx.quadraticCurveTo(cx + width * 0.48, cy + 1, x + width, y);
      ctx.fill();
      if (puya) {
        ctx.lineWidth = 0.68;
        ctx.strokeStyle = '#c0baa0';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(cx, cy, tx, ty);
        ctx.stroke();
      }
    }
  }
  function cushion(view) {
    const rand = seeded(709);
    const heads = Array.from({ length: 210 }, (_, n) => {
      const r = 0.64 * Math.sqrt((n + 0.4) / 210),
        a = n * GOLDEN_ANGLE;
      return vec(
        Math.cos(a) * r,
        0.12 + 0.56 * Math.sqrt(1 - (r / 0.66) ** 2) + rand() * 0.05,
        Math.sin(a) * r,
      );
    }).sort((a, b) => (view === 0 ? a.z - b.z : a.x - b.x));
    for (const p of heads) {
      const [x, y] = project(p, view),
        l = 26 + rand() * 19;
      ellipse(x, y + 2, 9, 15, 0, `hsl(73 23% ${l - 10}%)`);
      ellipse(x, y, 8, 11, 0, `hsl(72 26% ${l}%)`);
      for (let j = 0; j < 8; j++) ellipse(x - 4 + rand() * 8, y - 5 + rand() * 8, 0.8, 2, rand(), '#a2a475');
    }
  }
  function shrub(view) {
    const rand = seeded(634);
    for (let i = 0; i < 39; i++) {
      const a = i * GOLDEN_ANGLE,
        r = 0.1 + rand() * 0.52;
      const stem = vec(Math.cos(a) * r, 0.44 + rand() * 0.49, Math.sin(a) * r);
      const base = project(vec(stem.x * 0.18, 0, stem.z * 0.18), view),
        tip = project(stem, view);
      stroke(base, tip, 1.8, '#655c41');
      for (let j = 0; j < 22; j++) {
        const t = 0.29 + rand() * 0.71,
          spread = (rand() - 0.5) * 22;
        const x = base[0] + (tip[0] - base[0]) * t + spread,
          y = base[1] + (tip[1] - base[1]) * t;
        ellipse(x, y, 2, 4.1, spread * 0.11, `hsl(${67 + rand() * 17} 23% ${25 + rand() * 23}%)`);
      }
      if (i % 3 === 0)
        for (let j = 0; j < 6; j++)
          ellipse(tip[0] + rand() * 8 - 4, tip[1] + rand() * 4, 1.65, 1.45, 0, '#d9b950');
    }
  }
  function leafCloud(x, y, rx, ry, seed) {
    const rand = seeded(seed);
    // Loose sprays around denser clumps leave sky holes along the contour.
    for (let j = 0; j < 96; j++) {
      const a = rand() * TAU,
        r = Math.sqrt(rand()),
        dx = Math.cos(a) * r,
        dy = Math.sin(a) * r;
      const lx = x + rx * dx,
        ly = y + ry * dy,
        shade = 19 + (1 - dy) * 8 + rand() * 11;
      for (let k = 0; k < 8; k++) {
        const ox = (rand() - 0.5) * rx * 0.29,
          oy = (rand() - 0.5) * ry * 0.28;
        ellipse(
          lx + ox,
          ly + oy,
          rx * (0.024 + rand() * 0.041),
          ry * (0.045 + rand() * 0.072),
          a,
          `hsl(${69 + rand() * 27} ${10 + rand() * 11}% ${shade + rand() * 7}%)`,
        );
      }
    }
  }
  function tree(form, view) {
    ctx.lineCap = 'round';
    for (const [a, b, ra, rb] of form.stems) {
      const start = project(a, view),
        end = project(b, view),
        width = (ra + rb) * 145;
      stroke(start, end, Math.max(1, width), '#554738');
      stroke(
        [start[0] - width * 0.14, start[1]],
        [end[0] - width * 0.14, end[1]],
        Math.max(0.7, width * 0.48),
        '#a37b58',
      );
    }
    form.tips.forEach(({ center, width, height }, i) => {
      const [x, y] = project(center, view);
      leafCloud(x, y, width * 150, (view === 2 ? width : height) * 182, i * 991 + 63);
    });
  }
  for (let row = 0; row < 3; row++) {
    for (const kind of Object.values(PLANT))
      cell(kind, row, () => {
        if (kind === PLANT.cushion) {
          if (row === 2) cushion(row);
        } else if (kind === PLANT.shrub) {
          if (row < 2) shrub(row);
        } else if (row < 2 || kind === PLANT.puya) {
          bladeFan(kind, row);
        } else {
          const rand = seeded(752 + kind);
          for (let i=0; i<280; i++) {
            const a=rand()*TAU, inner=rand()*29, outer=inner+4+rand()*19;
            stroke([128+Math.cos(a)*inner,128+Math.sin(a)*inner],
              [128+Math.cos(a+.12)*outer,128+Math.sin(a+.12)*outer],
              1+rand()*1.7, ['#746c4b','#675e42','#888063','#73764e'][i%4]);
          }
        }
      });
    forms.forEach((form, i) => cell(TREE_COLUMN + i, row, () => tree(form, row)));
  }
  cell(0, 3, () => leafCloud(128, 128, 110, 98, 1487));
  cell(1, 3, () => {
    const rand = seeded(682);
    ctx.fillStyle = '#89694d';
    ctx.fillRect(0, 0, CELL, CELL);
    for (let i = 0; i < 2600; i++) {
      const x = rand() * CELL,
        y = rand() * CELL;
      stroke(
        [x, y],
        [x + (rand() - 0.4) * 8, y + 3 + rand() * 38],
        0.5 + rand() * 5,
        ['#523f35', '#b28560', '#af916b', '#70523f', '#9a7551', '#7a795b'][i % 6],
      );
    }
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function geometryBuilder() {
  const positions = [],
    uvs = [],
    indices = [],
    shades = [];
  function vertex(p, col, row, u, v, shade = 1) {
    positions.push(p.x, p.y, p.z);
    uvs.push((col + 0.008 + 0.984 * u) / COLS, 1 - (row + 0.008 + 0.984 * (1 - v)) / ROWS);
    shades.push(shade, shade, shade);
    return shades.length / 3 - 1;
  }
  function quad(a, b, c, d) {
    indices.push(a, b, d, b, c, d);
  }
  function card(corners, col, row, shade = 1) {
    quad(...corners.map((p, i) => vertex(p, col, row, Number(i === 1 || i === 2), Number(i >= 2), shade)));
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  return { vertex, quad, card, triangle: (a, b, c) => indices.push(a, b, c), finish };
}

function plantCards(tree, distant = false) {
  const geometry = geometryBuilder(),
    w = 128 / 148,
    b = -9 / 217,
    t = 247 / 217;
  geometry.card([vec(-w, b, 0), vec(w, b, 0), vec(w, t, 0), vec(-w, t, 0)], 0, 0);
  if (!tree || !distant) geometry.card([vec(0, b, w), vec(0, b, -w), vec(0, t, -w), vec(0, t, w)], 0, 1);
  if (tree) geometry.card([vec(-w, 0.6, w), vec(w, 0.6, w), vec(w, 0.6, -w), vec(-w, 0.6, -w)], 0, 2);
  else if (distant)
    geometry.card([vec(-w, 0.12, w), vec(w, 0.12, w), vec(w, 0.12, -w), vec(-w, 0.12, -w)], 0, 2);
  else {
    // A shallow dome carries the footprint of each plant. Cushions use this
    // surface alone. Grasses and rosettes have an overlapping basal whorl.
    const rings = [];
    for (const [radius, y] of [
      [0.85, -0.055],
      [0.43, 0.49],
    ]) {
      const ring = [];
      for (let j = 0; j < 7; j++) {
        const a = (j * TAU) / 7,
          x = Math.cos(a) * radius,
          z = Math.sin(a) * radius;
        ring.push(geometry.vertex(vec(x, y, z), 0, 2, 0.5 + x / (2 * w), 0.5 - z / (2 * w), 0.88 + y * 0.16));
      }
      rings.push(ring);
    }
    const top = geometry.vertex(vec(0, 0.71, 0), 0, 2, 0.5, 0.5);
    for (let j = 0; j < 7; j++) {
      const n = (j + 1) % 7;
      geometry.quad(rings[0][j], rings[1][j], rings[1][n], rings[0][n]);
      geometry.triangle(rings[1][j], top, rings[1][n]);
    }
  }
  return geometry.finish();
}

function closeTree(form, textured) {
  const g = geometryBuilder(),
    up = vec(0, 1, 0);
  for (const [a, b, ra, rb] of form.stems) {
    const axis = b.clone().sub(a).normalize(),
      side = axis.clone().cross(up).normalize(),
      other = axis.clone().cross(side);
    const bottom = [],
      top = [],
      sides = ra > 0.024 ? 5 : 4;
    for (let i = 0; i <= sides; i++) {
      const theta = (i / sides) * TAU,
        radial = side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(other, Math.sin(theta));
      bottom.push(
        g.vertex(
          a
            .clone()
            .addScaledVector(axis, -ra * 0.35)
            .addScaledVector(radial, ra),
          1,
          3,
          i / sides,
          0,
          0.9,
        ),
      );
      top.push(
        g.vertex(
          b
            .clone()
            .addScaledVector(axis, rb * 0.16)
            .addScaledVector(radial, rb),
          1,
          3,
          i / sides,
          1,
        ),
      );
      if (i) g.quad(bottom[i - 1], bottom[i], top[i], top[i - 1]);
    }
  }
  for (const { center, width, height, turn } of form.tips) {
    for (let i = 0; i < 3; i++) {
      const a = turn + (i * Math.PI) / 3,
        dx = Math.cos(a) * width,
        dz = Math.sin(a) * width;
      const rise = i === 2 ? height * 0.36 : height,
        tilt = i === 2 ? width * 0.86 : width * 0.22;
      const v = vec(-Math.sin(a) * tilt, rise, Math.cos(a) * tilt),
        h = vec(dx, 0, dz);
      g.card(
        textured ? [
          center.clone().sub(h).sub(v),
          center.clone().add(h).sub(v),
          center.clone().add(h).add(v),
          center.clone().sub(h).add(v),
        ] : [center.clone().sub(v),center.clone().add(h),center.clone().add(v),center.clone().sub(h)],
        0,
        3,
        0.9 + i * 0.05,
      );
    }
  }
  const geometry=g.finish();
  if(!textured){
    // Colour the wood and leaf clusters directly for the Canvas depth buffer.
    const {color,uv}=geometry.attributes;
    const bark=['#674435','#906344','#b78354','#795137','#926340'];
    const leaves=['#556c36','#7a8d49','#416046'];
    const ink=new THREE.Color();
    for(let i=0;i<color.count;i++){
      const u=uv.getX(i);
      ink.set(u<1/COLS ? leaves[Math.floor(i/4)%3] : bark[Math.floor((u*COLS-1)*5)]);
      ink.multiplyScalar(color.getX(i));
      color.setXYZ(i,ink.r,ink.g,ink.b);
    }
  }
  return geometry;
}

// At walking distance the overlapping, keeled leaves need real depth. A
// flowering plant adds a red scape and a spiral of folded, papery bracts.
function puyaRosette(flowering) {
  const positions = [],
    colors = [],
    indices = [],
    random = seeded(1862);
  const color = new THREE.Color();
  function vertex(p, ink, shade = 1) {
    positions.push(p.x, p.y, p.z);
    color.set(ink).multiplyScalar(shade);
    colors.push(color.r, color.g, color.b);
    return colors.length / 3 - 1;
  }
  for (let i = 0; i < 39; i++) {
    const age = Math.sqrt((i + 0.5) / 39),
      a = i * GOLDEN_ANGLE,
      outward = vec(Math.cos(a), 0, Math.sin(a)),
      side = vec(-outward.z, 0, outward.x);
    const reach = 0.09 + 0.73 * age ** 2,
      lift = 0.78 - 0.39 * age;
    const foot = outward.clone().multiplyScalar(0.06 * age);
    const bend = outward.clone().multiplyScalar(reach * 0.46);
    bend.y = lift * (0.48 + 0.42 * age);
    const tip = outward.clone().multiplyScalar(reach);
    tip.y = lift * (1.13 - 0.82 * age ** 2);
    const w = 0.016 + 0.025 * age,
      dry = age > 0.87 && random() > 0.34;
    const ink = dry ? '#a27a4f' : age > .66 ? '#828348' : '#7d8b47';
    const root = vertex(foot, dry ? '#62492f' : '#414e43');
    const left = vertex(bend.clone().addScaledVector(side, -w), ink, 0.72);
    const ridge = vertex(bend.clone().add(vec(0, 0.029, 0)), ink, 1.14);
    const right = vertex(bend.clone().addScaledVector(side, w), ink, 0.91);
    const end = vertex(tip, dry ? '#c19a65' : age>.52?'#b4774d':'#b0a25c');
    indices.push(root, left, ridge, root, ridge, right, left, end, ridge, ridge, end, right);
  }
  if (flowering) {
    const center = (y) => vec(0.075 * y * y, y, -0.045 * y),
      top = 1.38;
    for (let i = 0; i < 6; i++) {
      const direction = (a) => vec(Math.cos(a) * 0.022, 0, Math.sin(a) * 0.022);
      const a = direction((i * TAU) / 6),
        b = direction(((i + 1) * TAU) / 6);
      const l = vertex(center(0.06).add(a), '#805538'),
        r = vertex(center(0.06).add(b), '#90583c');
      const lt = vertex(center(top).addScaledVector(a, 0.45), '#b78c5f'),
        rt = vertex(center(top).addScaledVector(b, 0.45), '#bc9668');
      indices.push(l, r, lt, r, rt, lt);
    }
    for (let i = 0; i < 68; i++) {
      const u = i / 67,
        y = 0.75 + u * 0.67,
        a = i * GOLDEN_ANGLE;
      const r = 0.036 + 0.057 * Math.sin(u * Math.PI),
        out = vec(Math.cos(a), 0, Math.sin(a));
      const side = vec(-out.z, 0, out.x),
        base = center(y);
      const mid = base.clone().addScaledVector(out, r),
        tip = mid.clone().addScaledVector(out, 0.017);
      mid.y += 0.033;
      tip.y += 0.1;
      const k = vertex(base, '#895832'),
        l = vertex(mid.clone().addScaledVector(side, -0.031), '#c49b60');
      const ridge = vertex(mid.clone().addScaledVector(out, 0.012), '#e0bd7d'),
        rgt = vertex(mid.clone().addScaledVector(side, 0.031), '#af8255');
      const t = vertex(tip, '#ddbd83');
      indices.push(k, l, ridge, k, ridge, rgt, l, t, ridge, ridge, t, rgt);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

export const treeHabit = (x, z) => Math.abs(Math.floor(x / 3) + Math.floor(z / 5)) % 3;

export function createLandscapePlants(withTextures) {
  const forms = [0, 1, 2].map(growTree),
    texture = withTextures ? makePlantAtlas(forms) : null;
  // The painted plant surfaces carry their own light and shade. This keeps
  // back-facing leaves lit through the blade and avoids black reverse faces.
  function material(kind, wind) {
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      vertexColors: true,
      toneMapped: false,
    });
    mat.onBeforeCompile = (shader) => {
      if (kind === 'close') {
        shader.vertexShader = 'varying float vLeafFacing;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
          #include <project_vertex>
          vec3 leafNormal = normalize(mat3(viewMatrix*modelMatrix*instanceMatrix)*normal);
          float facing = abs(dot(leafNormal,normalize(-mvPosition.xyz)));
          vLeafFacing = uv.x < .125 ? smoothstep(.035,.22,facing) : 1.;
        `);
        shader.fragmentShader = 'varying float vLeafFacing;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>',
          'diffuseColor.a*=vLeafFacing;\n#include <alphatest_fragment>');
        return;
      }
      const ground = kind === 'ground';
      if (ground) {
        shader.uniforms.uWindTime = wind;
        shader.uniforms.uWindGain = wind.gain ?? {value:1};
        shader.vertexShader = windGLSL + 'attribute float plantKind;\nuniform float uWindTime;\n' + shader.vertexShader;
      }
      const col = ground
        ? 'plantKind'
        : '5.0 + mod(abs(floor(instanceMatrix[3].x/3.0)+floor(instanceMatrix[3].z/5.0)),3.0)';
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n vMapUv.x += (${col})/8.0;`,
      );
      if (ground)
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        if(uv.y < .5 && plantKind != 2.0) transformed.y *= .24;
        float bend=transformed.y*transformed.y*(plantKind < 2.0 ? .074 : .015);
        vec2 footWind = instanceMatrix[3].xz;
        if(distance(footWind,cameraPosition.xz)<240.){
          transformed.xz += bendInWind(footWind,uWindTime,windGust(footWind,uWindTime))*bend
            *(1.-smoothstep(140.,240.,distance(footWind,cameraPosition.xz)));
        }
      `,
        );
      if (kind === 'distant')
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        if(uv.y>.75) {
          vec2 eye=cameraPosition.xz-instanceMatrix[3].xz;
          vec2 localEye=vec2(dot(eye,normalize(instanceMatrix[0].xz)),dot(eye,normalize(instanceMatrix[2].xz)));
          transformed.xz=position.x*vec2(localEye.y,-localEye.x)/max(.001,length(localEye));
          if(abs(localEye.x)>abs(localEye.y)) vMapUv.y-=.25;
        }
      `,
        );
    };
    return mat;
  }
  return {
    texture,
    material,
    ground: (distant) => plantCards(false, distant),
    woodland: plantCards(true),
    distant: plantCards(true, true),
    trees: forms.map(form=>closeTree(form,withTextures)),
    puyas: [puyaRosette(false), puyaRosette(true)],
  };
}

function crossedPlanes() {
  const geometry = new THREE.BufferGeometry();
  // The SVGs share a 320-unit square with the base at (160, 280).
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5, -.125, 0, .5, -.125, 0, .5, .875, 0, -.5, .875, 0,
    0, -.125, .5, 0, -.125, -.5, 0, .875, -.5, 0, .875, .5,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  geometry.computeVertexNormals();
  return geometry;
}

async function rasterPlant(id) {
  const image = new Image();
  image.src = new URL(`../../../examples/plants/${id}/master.svg`, import.meta.url).href;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 320;
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function loadPlantArtwork(distanceMaterial, capacity) {
  const plantIds = [...groundPlants, ...trees];
  const images = await Promise.all(plantIds.map(rasterPlant));
  const geometry = crossedPlanes();
  const textures = new Map(plantIds.map((id, index) => {
    const texture = new THREE.CanvasTexture(images[index]);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 2;
    return [id, texture];
  }));
  const transform = new THREE.Object3D();

  function pool(name, specs) {
    const group = new THREE.Group();
    group.name = name;
    const batches = new Map(specs.map(([id, layer, limit]) => {
      const material = distanceMaterial(new THREE.MeshLambertMaterial({
        map: textures.get(id), alphaTest: .32, side: THREE.DoubleSide,
      }), layer);
      const mesh = freezeStatic(new THREE.InstancedMesh(shareGeometry(geometry), material, limit));
      mesh.name = id;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      return [id, mesh];
    }));
    return {
      group,
      clear() {
        for (const mesh of batches.values()) mesh.count = 0;
      },
      place(id, x, y, z, turn, size = 1) {
        const mesh = batches.get(id);
        if (mesh.count >= mesh.instanceMatrix.count) return;
        const { metres, frame } = flora[id];
        const scale = size * metres * 320 / frame;
        transform.position.set(x, y, z);
        transform.rotation.y = turn;
        transform.scale.setScalar(scale);
        transform.updateMatrix();
        mesh.setMatrixAt(mesh.count++, transform.matrix);
      },
      commit() {
        for (const mesh of batches.values()) {
          if (mesh.count === 0) continue;
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
          mesh.instanceMatrix.needsUpdate = true;
        }
      },
      counts() {
        return Object.fromEntries([...batches].map(([id, mesh]) => [id, mesh.count]));
      },
    };
  }

  const base = pool('Taller del Páramo plant artwork', [
    ...groundPlants.map(id => [id, 'ground-art', 2400]),
    ...trees.map(id => [id, 'tree-art', 1500]),
  ]);
  const infill = pool('Nearby Taller del Páramo plants', [
    ...['paramo-tussock','paramo-cushion','puya-rosette','gynoxys-shrub'].map(id => [id, 'grass-infill', capacity.grass]),
    ...trees.map(id => [id, 'tree-infill', capacity.trees]),
  ]);
  base.group.add(infill.group);

  return {
    ...base,
    infill,
    dispose() {
      base.group.traverse(mesh => {
        if (!mesh.isInstancedMesh) return;
        mesh.geometry.dispose();
        mesh.dispose();
        mesh.material.dispose();
      });
      for (const texture of textures.values()) texture.dispose();
      geometry.dispose();
      base.group.removeFromParent();
    },
  };
}

// Reuse the displayed matrices, including cuts and regrowth. Nearby
// tussocks replace the crossed grass cards. Their interaction slots stay
// on the original plants, so a cut never counts a second grass reward.
export function fillTussocks(mesh,sources,eye){
  const to=mesh.instanceMatrix.array;
  if(!mesh.instanceColor)mesh.instanceColor=new THREE.InstancedBufferAttribute(
    new Float32Array(mesh.instanceMatrix.count*3),3).setUsage(THREE.DynamicDrawUsage);
  const color=mesh.instanceColor.array;
  mesh.count=0;
  for(const source of sources){
    if(!source.visible || source.parent?.visible===false)continue;
    // Only the fixed shore tiles keep a valid sphere between frames.
    // Three can cache the first position of a moving instance buffer for sorting.
    const sphere=source.frustumCulled && source.boundingSphere;
    if(sphere && sphere.center.distanceToSquared(eye)>(14+sphere.radius)**2)continue;
    const from=source.instanceMatrix.array,kinds=source.geometry.attributes.plantKind.array;
    const tint=source.instanceColor?.array;
    for(let i=0;i<source.count && mesh.count<mesh.instanceMatrix.count;i++){
      const kind=kinds[i],k=i*16;
      if(kind!==PLANT.straw && kind!==PLANT.green)continue;
      if((from[k+12]-eye.x)**2+(from[k+13]-eye.y)**2+(from[k+14]-eye.z)**2>=14**2)continue;
      const n=mesh.count++;
      for(let j=0;j<16;j++)to[n*16+j]=from[k+j];
      const green=kind===PLANT.green;
      color[n*3]=(tint?.[i*3]??1)*(green ? .56:1.08);
      color[n*3+1]=(tint?.[i*3+1]??1)*(green ? .86:1.);
      color[n*3+2]=(tint?.[i*3+2]??1)*(green ? .66:.93);
    }
  }
  mesh.visible=mesh.count>0;
  if(!mesh.visible)return;
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,mesh.count*attr.itemSize);
    attr.needsUpdate=true;
  }
}

// Close to the boot line individual curved blades break up the silhouettes
// of the larger painted tussocks. All clumps share one indexed mesh.
export function createGrassBlades(wind,focus,form='meadow',sun={value:new THREE.Vector3(-.53,.69,-.49).normalize()},sunlight={value:1},brush) {
  const short=form==='short', tussock=form==='tussock';
  const positions=[], colors=[], indices=[], random=seeded(412);
  // Thin, tapered blades with a bent upper section and occasional
  // drooping tips. A clump shares a root, never a single rigid bend.
  const blades=tussock?83:short?6:21;
  for(let i=0;i<blades;i++){
    const angle=i*GOLDEN_ANGLE, x=Math.sin(angle), z=Math.cos(angle);
    const ring=tussock ? Math.sqrt(random()) : 0;
    const spread=tussock ? .09+.68*ring**2*(.52+.48*random()) : .137+.37*random();
    const height=tussock ? .70+random()*.4-ring*.23 : .59-spread*.58+random()*.25;
    const curl=random()**1.7*.21,twist=(random()-.5)*.16,thickness=.009+random()*.0095;
    const straw=new THREE.Color().lerpColors(new THREE.Color('#8c9444'),new THREE.Color('#efd181'),random());
    if(tussock && ring>.8)straw.lerp(new THREE.Color('#be8f53'),.46);
    const start=positions.length/3;
    for(const [t,width,light] of [[0,1,.105],[.38,.94,.36],[.75,.61,.76],[1,0,1.07]]){
      // Outer leaves bend down and out, while younger shoots remain
      // upright. A narrow shared base stays buried on tilted shores.
      const reach=tussock ? .065*ring*(1-t)+spread*t : spread*(.13+.87*t*t);
      const rise=tussock ? height*(2.46*t*(1-t)+t*t*(1-.90*ring))-.11*(1-t)
        : height*(1.54*t-.54*t*t)-.064-curl*t*t*t;
      for(const side of width ? [-1,1] : [0]){
        const offset=width*thickness*side+twist*t*t;
        positions.push(x*reach+z*offset,rise,z*reach-x*offset);
        colors.push(straw.r*light,straw.g*light,straw.b*light);
      }
    }
    for(let j=start;j<start+4;j+=2)indices.push(j,j+1,j+2,j+2,j+1,j+3);
    indices.push(start+4,start+5,start+6);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true,toneMapped:false});
  material.customProgramCacheKey=()=>form+'-grass';
  material.onBeforeCompile=shader=>{
    addBrushContact(shader,brush);
    // Reuse the small woodland shadow map while keeping the painted
    // backlit colour on both faces, including at the hiker's feet.
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',
      '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <opaque_fragment>',`
        outgoingLight=diffuseColor.rgb*mix(vec3(.44,.55,.70),vec3(1.),getShadowMask());
        #include <opaque_fragment>
      `);
    shader.uniforms.uBreeze=wind;
    shader.uniforms.uWindGain=wind.gain??{value:1};
    shader.uniforms.uWildlife=focus;
    shader.uniforms.uGrassSun=sun;
    shader.uniforms.uGrassSunlight=sunlight;
    shader.vertexShader=windGLSL+'uniform float uBreeze, uGrassSunlight; uniform vec3 uGrassSun; uniform vec4 uWildlife;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=(modelMatrix*instanceMatrix[3]).xyz;
      float rootDist=distance(root,cameraPosition);
      vec4 rootMv=viewMatrix*vec4(root,1.);
      float grassRad=${tussock?'3.2':short?'.45':'1.45'};
      bool grassCulled=rootDist>${tussock?'14.':short?'3.65':'21.15'} || rootMv.z>grassRad ||
        abs(rootMv.x)*projectionMatrix[0][0]>-rootMv.z+grassRad*(1.+projectionMatrix[0][0]) ||
        abs(rootMv.y)*projectionMatrix[1][1]>-rootMv.z+grassRad*(1.+projectionMatrix[1][1]);
      if(!grassCulled){
        float gust=windGust(root.xz,uBreeze);
        float tip=max(0.,position.y);
        transformed.xz+=tip*tip*bendInWind(root.xz,uBreeze,gust);
        transformed=bendForHiker(transformed,root,mat3(modelMatrix*instanceMatrix),1.18);
        vec3 bladeVec=mat3(instanceMatrix)*vec3(position.x,.36,position.z);
        vec3 bladeDir=bladeVec/max(1e-4,length(bladeVec));
        float bladeSun=clamp(dot(bladeDir,uGrassSun)*.5+.5,0.,1.);
        vColor.rgb*=(.80+.38*gust)*mix(1.,.86+.32*bladeSun,uGrassSunlight);
        if(uWildlife.w>0.){
          vec2 ray=uWildlife.xz-cameraPosition.xz;
          float s=clamp(dot(root.xz-cameraPosition.xz,ray)/max(.001,dot(ray,ray)),0.,1.);
          float d=distance(root.xz,cameraPosition.xz+ray*s);
          transformed*=mix(.28,1.,smoothstep(.18,uWildlife.w+.44,d));
        }
        transformed*=1.-smoothstep(${tussock?'9.,14.':short?'2.1,3.6':'12.,21.'},rootDist);
        ${tussock?'transformed*=smoothstep(.63,2.3,max(distance(root.xz,cameraPosition.xz),abs(root.y-cameraPosition.y)-1.6));':''}
      }
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      if(grassCulled){mvPosition.z=1e6;gl_Position=vec4(2.,2.,2.,1.);}
    `);
  };
  return {geometry,material,blades};
}
