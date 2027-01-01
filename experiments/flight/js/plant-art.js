import {grassLens} from './vegetation/blades.js';
export { createGrassBlades } from './vegetation/blades.js';
import {plantBuffer, moreSlots} from './vegetation/buffers.js';
import {plantWind} from './landscape-weather.js';
import * as THREE from '../vendor/three.module.js';
import { flora } from '../../../studio/dem-render.js';
import { freezeStatic, shareGeometry } from './alpine-light.js';

const groundPlants = ['paramo-tussock', 'chuquiraga-sprig', 'puya-rosette', 'paramo-cushion', 'gynoxys-shrub'];
const trees = ['polylepis-zigzag-3', 'polylepis-windswept-42'];

// A small, shared atlas. Each column is one plant, with side, end and overhead
// projections in the first three rows. The same shoots supply the close 3D trees.
// Six free cells alongside bark and foliage on the last row hold paired
// views of three alternative grass habits.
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

// Five forms share the roots of the 3D plants. Within each crown,
// several tillers lean together. Dry outer blades fold down to the
// litter. The youngest leaves rise between them.
export function tuftSprays(green,habit=0){
  const rand=seeded(385+Number(green)*92+1381*habit);
  const fans=[],blades=[];
  const count=[5,4,5,3][habit];
  for(let i=0;i<count;i++){
    const a=i*GOLDEN_ANGLE+.6*rand();
    const r=i===0?0:.08+.09*rand();
    const lean=i===0?.1:.12+.12*rand();
    const h=([.87,.72,.89,.74][habit]-(i>1 ? .16 : 0))*(.76+rand()*.35);
    fans.push({x:r*Math.cos(a),z:r*Math.sin(a),dx:lean*Math.cos(a),dz:lean*Math.sin(a),h});
  }
  const leaves=224;
  for(let i=0;i<leaves;i++){
    const f=fans[i%count],age=Math.sqrt((i+.5)/leaves);
    const a=i*GOLDEN_ANGLE+rand()*.83,x=Math.cos(a),z=Math.sin(a);
    const root=age*.075;
    const spread=.04+age**1.67*(.19+.195*rand());
    const h=f.h*(1.02-.27*age)*(.79+.4*rand());
    const base=vec(f.x*.72+x*root,.012,f.z*.72+z*root);
    const bend=vec(f.x+.46*f.dx+x*spread*.23,h*(.96+.31*age),f.z+.46*f.dz+z*spread*.23);
    const bow=age*age*(.56+.54*rand());
    const tip=vec(f.x+f.dx*.77+x*spread,h*(1-bow)+.04,f.z+f.dz*.77+z*spread);
    const dry=rand()<(green ? .035+.43*age**2 : .16+.77*age**1.55);
    blades.push({base,bend,tip,dry,tone:rand(),width:.68+rand()*1.12});
  }
  // The outer rank turns over and lies against the foot of the clump.
  // Stagger its tips to avoid a horizontal cut behind the living shoots.
  for(let i=0;i<118;i++){
    const a=GOLDEN_ANGLE*i;
    const x=Math.cos(a),z=Math.sin(a),width=.73+rand()*1.05;
    const reach=.24+.48*rand(),rise=.082+.6*rand()**1.39;
    const base=vec(.11*x,.003,.11*z);
    const bend=vec(reach*.52*x,rise,reach*.53*z);
    const tip=vec(reach*x+.037,.005+.14*rand()**2,reach*z-.052);
    blades.push({base,bend,tip,width,tone:.84*rand(),dry:rand()>(green ? .41 : .08),old:true});
  }
  if(habit===3){
    for(let i=0;i<4;i++){
      const f=fans[i%count],rise=.73+rand()*.33;
      const base=vec(f.x,.016,f.z);
      const tip=vec(f.x+f.dx+(rand()-.5)*.38,rise,f.z+f.dz+(rand()-.5)*.37);
      blades.push({base,bend:base.clone().lerp(tip,.5),tip,width:.75,tone:rand(),dry:true,head:i+1});
    }
  }
  return blades;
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
  function bladeFan(kind, view, habit=0) {
    const puya = kind === PLANT.puya,
      green = kind === PLANT.green;
    const rand=seeded(385+kind*92);
    const blades=puya?[]:tuftSprays(green,habit);
    if(puya)for(let n=0;n<51;n++){
      const fraction=Math.sqrt((n+.5)/51),angle=n*GOLDEN_ANGLE;
      const dx=Math.cos(angle),dz=Math.sin(angle);
      const reach=.07+.68*fraction**2,height=.43+.32*(1-fraction),root=fraction*.075;
      blades.push({
        base:vec(dx*root,.018,dz*root),
        bend:vec(dx*reach*.49,height*.72,dz*reach*.49),
        tip:vec(dx*reach,height*(1-fraction*.70),dz*reach),
        width:4.2+rand()*3.4,tone:rand(),dry:fraction>.83,
      });
    }
    blades.sort((a, b) => (view === 0 ? a.tip.z - b.tip.z : a.tip.x - b.tip.x));
    for (const { base, bend, tip, width, tone, dry, head, old } of blades) {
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
      gradient.addColorStop(1, old ? (dry?'#b38e5d':'#858752') : dry ? `hsl(43 43% ${55 + light}%)` : puya ? '#ac7449' : '#999a5a');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(x - width, y);
      ctx.quadraticCurveTo(cx - width * 0.78, cy, tx, ty);
      ctx.quadraticCurveTo(cx + width * 0.48, cy + 1, x + width, y);
      ctx.fill();
      if(head){
        // The grains sit along a tapered, slightly drooping branch.
        const cool=head%3===0,stem=cool?'#795452':'#90714b';
        const ink=cool?'#915e6a':'#ceac6c',pale=cool?'#cf9982':'#e8cf87';
        for(let i=0;i<15;i++){
          const t=.8+i*.0135;
          const u=x+(tx-x)*t,v=y+(ty-y)*t;
          const side=(i%2===0?-1:1)*(.62+1.6*Math.sin(.45+i*.18));
          const ex=u+side+(tx-u)*.18,ey=v-3.6-1.3*Math.sin(head+i);
          stroke([u,v],[ex,ey],.61,stem);
          ellipse(ex,ey,.64,1.43,side*.13,i%4?ink:pale);
        }
      }
      if (puya) {
        ctx.lineWidth = 0.68;
        ctx.strokeStyle = '#c0baa0';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(cx, cy, tx, ty);
        ctx.stroke();
      }
    }
    if(!puya && view<2){
      // Let uneven tips of shorter grass overlap the base. Cut the
      // silhouette itself, so their colour belongs to the patch behind.
      const grass=seeded(1351+habit*91+view*317+kind*2009);
      ctx.globalCompositeOperation='destination-out';
      ctx.fillStyle='#000';
      for(let i=0;i<158;i++){
        const x=74+grass()*108,y=251;
        const length=7+27*grass()**2;
        const lean=length*(.06+.58*(grass()-.5));
        const width=1+grass()*1.52;
        ctx.beginPath();
        ctx.moveTo(x-width,y);
        ctx.quadraticCurveTo(x-.81*width,y-.46*length,x+lean,y-length);
        ctx.quadraticCurveTo(x+.77*width,y-.55*length,x+width,y);
        ctx.fill();
      }
      ctx.globalCompositeOperation='source-over';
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
  for(let habit=1;habit<=3;habit++){
    const kind=habit===2?PLANT.green:PLANT.straw;
    for(let side=0;side<2;side++)cell(2*habit+side,3,()=>bladeFan(kind,side,habit));
  }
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
    // A low whorl carries the footprint, including the view straight down
    // from a glider. Its painted edge supplies the finer leaf silhouettes.
    const top=geometry.vertex(vec(0,.64,0),0,2,.5,.5);
    const ring=[];
    for(let i=0;i<7;i++){
      const a=i*TAU/7,x=Math.cos(a)*w,z=Math.sin(a)*w;
      ring.push(geometry.vertex(vec(x,-.048,z),0,2,.5+x/(2*w),.5-z/(2*w),.87));
    }
    for(let i=0;i<7;i++)geometry.triangle(ring[i],top,ring[(i+1)%7]);
  }
  return geometry.finish();
}

export function closeTree(form, textured) {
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
    const ink=new THREE.Color(),mask=new Uint8Array(color.count);
    for(let i=0;i<color.count;i++){
      const u=uv.getX(i);
      mask[i]=+(u<1/COLS);
      ink.set(mask[i] ? leaves[Math.floor(i/4)%3] : bark[Math.floor((u*COLS-1)*5)]);
      ink.multiplyScalar(color.getX(i));
      color.setXYZ(i,ink.r,ink.g,ink.b);
    }
    // These trees serve the cuttable woodland as well as the upland
    // paper trees. Keep all the wood and the perch mesh. Draw one spray
    // at each fork instead of three intersecting untextured diamonds.
    const colours=(form.colours??[0x303f2b,0x556c36,0x91a958])
      .map(hex=>[hex>>16,hex>>8&255,hex&255]);
    const tips=form.tips.map(({center:p,width:w,height:h,turn:a},i)=>({
      p,w,h,a,seed:i%6,reach:.025*Math.max(0,(p.y-.28)/.72)**2,
    }));
    geometry.userData.sprays={mask,colours,tips};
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
      // Canvas leaves black in fully transparent texels. Recover some of
      // the original pigment at filtered edges, before the alpha cutout.
      // Limit the gain on translucent brush strokes and preserve dark bark.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        #ifdef USE_MAP
          diffuseColor.rgb*=1.+.55*(1.-diffuseColor.a)/max(.45,diffuseColor.a);
        #endif
      `);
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
        shader.vertexShader = plantWind(shader,wind) + 'attribute float plantKind;\nuniform float uWindTime;\n' + shader.vertexShader;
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
        #ifdef USE_MAP
        // The two side views of a cushion and the plan view of a shrub
        // have no paint. Collapse all their vertices to the same root.
        // Crop the other projections in model and atlas space together.
        // Coordinates below are inset by at least 12 texels from the ink.
        if(uv.y<.5){
          if(plantKind==4.)transformed=vec3(0.);
          if(plantKind<2.){
            // The basal whorl fits inside a 52 px radius. On the near
            // cone the rim also rises along the original sloping face.
            const float radius=.62;
            transformed.xz*=radius;
            if(position.y<0.)transformed.y=mix(.64,position.y,radius);
            vec2 hub=vec2((plantKind+.5)/8.,.375);
            vMapUv=mix(hub,vMapUv,radius);
          }
        }else if(plantKind==2.){
          transformed=vec3(0.);
        }else{
          bool face=uv.y>.75;
          bool leftEdge=uv.x<.0625;
          float width=1.;
          if(plantKind<2.){
            // Use the empty six cells next to the bark on row four for
            // three more pairs of side/end views. A turn or change of
            // zoom must never change the form selected for this root.
            vec2 root=instanceMatrix[3].xz;
            float type=fract(dot(fract(root*vec2(.173,.089)),vec2(13.19,7.47)));
            float stride=fract(type*7.73);
            // Offset the two ranks a little at shoulder height.
            float side=face?1.:-1.;
            float flare=side*(stride-.5);
            width=1.01+.29*flare;
            transformed.y*=.96+.34*flare;
            if(type>.39){
              float tile=type>.941 ? 6. : 2.+2.*plantKind;
              vMapUv+=vec2((tile+float(!face)-plantKind)*.125,face?-.75:-.5);
            }
          }
          float inset=0.;
          if(plantKind==4.)inset=leftEdge?12.:-18.;
          else if(position.y>0.){
            if(plantKind==3.)inset=leftEdge?114.:-50.;
            else inset=leftEdge?38.:-38.;
          }
          // The atlas spans .984 of each cell. On the end view, forward
          // in the texture corresponds to decreasing model z.
          vMapUv.x+=inset/2048.;
          transformed.xz+=(face?vec2(1.,0.):vec2(0.,-1.))*(inset/(148.*.984));
          transformed.xz*=width;
        }
        #endif
        if(uv.y < .5 && plantKind != 2.0) transformed.y *= .24;
        if(plantKind<2.){
          // Light reaches the arch of each leaf before the old sheath.
          float crown=clamp(position.y*.93,0.,1.);
          vColor.rgb*=mix(vec3(.64,.69,.58),vec3(1.25,1.24,1.1),crown);
        }
        float bend=max(0.,transformed.y)*max(0.,transformed.y)*(plantKind < 2.0 ? .19 : .015);
        vec2 footWind = instanceMatrix[3].xz;
        if(distance(footWind,cameraPosition.xz)<240.){
          vec2 air=bendInWind(footWind,uWindTime,windGust(footWind,uWindTime-.15));
          float reach=1.-smoothstep(140.,240.,distance(footWind,cameraPosition.xz));
          transformed.xz+=air*bend*reach;
          if(plantKind<2.)vColor.rgb*=1.+(.35*length(air)-.12)*reach*max(0.,transformed.y);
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
          // Keep each crown's atlas portrait fixed through turns. A switch
          // at a diagonal would change an entire hillside on a flyby.
          if(instanceMatrix[0].x<0.) vMapUv.y-=.25;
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

export async function loadPlantArtwork(distanceMaterial, capacity, display) {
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
      // Each species can still fill the terrain disk. Only the one that
      // needs the space allocates it. Direct renderers retain fixed buffers.
      const reserve = display ? (id === 'paramo-tussock' ? 8192 : 1024) : limit;
      const mesh = freezeStatic(plantBuffer(shareGeometry(geometry), material, limit, reserve));
      mesh.name = id;
      mesh.frustumCulled = false;
      group.add(display ? display(mesh,layer) : mesh);
      return [id, mesh];
    }));
    return {
      group,
      source:id=>batches.get(id),
      trees:trees.map(id=>batches.get(id)),
      clear() {
        for (const mesh of batches.values()) mesh.count = 0;
      },
      place(id, x, y, z, turn, size = 1) {
        const mesh = batches.get(id);
        if (mesh.count >= mesh.instanceMatrix.count && !moreSlots(mesh)) return;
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
const tuftState=new WeakMap();
export function fillTussocks(mesh,sources,eye,camera){
  const focus=camera?.isPerspectiveCamera?grassLens(camera.projectionMatrix.elements[5]):0;
  const reach=15+35*focus;
  let state=tuftState.get(mesh);
  const fresh=!state;
  if(fresh){
    state={sources:[],eye:new THREE.Vector3(),orientation:new THREE.Quaternion(),frustum:new THREE.Frustum(),matrix:new THREE.Matrix4()};
    tuftState.set(mesh,state);
  }
  let changed=fresh || state.sources.length!==sources.length || state.eye.distanceToSquared(eye)>1 ||
    state.focus!==focus || (focus && (Math.abs(state.orientation.dot(camera.quaternion))<.99996 ||
    state.fov!==camera.projectionMatrix.elements[5]||state.width!==camera.projectionMatrix.elements[0]));
  for(let i=0;i<sources.length;i++){
    const source=sources[i],s=state.sources[i]??={};
    const active=source.visible && source.parent?.visible!==false;
    const data=source.geometry.attributes;
    const version=(data.stemRoot??source.instanceMatrix).version;
    const tint=(data.instanceColor??source.instanceColor)?.version;
    if(s.mesh!==source || s.active!==active || s.count!==source.count ||
      s.version!==version || s.color!==tint ||
      s.types!==source.geometry.attributes.plantKind.version)changed=true;
    s.mesh=source;s.active=active;s.count=source.count;
    s.version=version;s.color=tint;
    s.types=source.geometry.attributes.plantKind.version;
  }
  state.sources.length=sources.length;
  if(!changed){mesh.visible=mesh.count>0;return;}
  state.focus=focus;
  if(focus){
    state.orientation.copy(camera.quaternion);
    state.fov=camera.projectionMatrix.elements[5];
    state.width=camera.projectionMatrix.elements[0];
    state.frustum.setFromProjectionMatrix(state.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  state.eye.copy(eye);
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
    if(sphere && sphere.center.distanceToSquared(eye)>(reach+sphere.radius)**2)continue;
    const {stemRoot,stemAxis,plantKind,instanceColor}=source.geometry.attributes;
    const from=(stemRoot??source.instanceMatrix).array,kinds=plantKind.array;
    const tint=(instanceColor??source.instanceColor)?.array;
    root: for(let i=0;i<source.count && mesh.count<mesh.instanceMatrix.count;i++){
      const kind=kinds[i],k=stemRoot?i*4:i*16+12;
      if(kind!==PLANT.straw && kind!==PLANT.green)continue;
      if((from[k]-eye.x)**2+(from[k+1]-eye.y)**2+(from[k+2]-eye.z)**2>=reach**2)continue;
      if(focus){
        // Permit a full metre of travel and the entire rising seed head
        // while rejecting clumps to either side of a narrow composition.
        const h=stemRoot?Math.abs(from[k+3]):Math.hypot(from[k-8],from[k-7],from[k-6]);
        const span=stemRoot?Math.hypot(stemAxis.getX(i),stemAxis.getY(i)):Math.hypot(from[k-12],from[k-11],from[k-10]);
        for(const p of state.frustum.planes){
          const n=p.normal;
          const rim=1.32+1.25*span+Math.max(.23,2*n.y)*h;
          if(n.x*from[k]+n.y*from[k+1]+n.z*from[k+2]+p.constant< -rim)continue root;
        }
      }
      const n=mesh.count++;
      if(stemRoot){
        const a=stemAxis.array,j=n*16;
        to[j]=to[j+10]=a[i*2];to[j+2]=a[i*2+1];to[j+8]=-to[j+2];
        to[j+5]=from[k+3];
        to[j+12]=from[k];to[j+13]=from[k+1];to[j+14]=from[k+2];
      }else for(let j=0;j<16;j++)to[n*16+j]=from[k-12+j];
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
