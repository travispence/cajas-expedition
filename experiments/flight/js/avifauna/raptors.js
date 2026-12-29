// Day hunters, owls and aerial insectivores in ETAPA's 2012 Cajas guide.
// Guide numbers refer to ETAPA-BIRD-PLAN.csv. See docs/gameplay/birds/raptors.md.
import * as THREE from '../../vendor/three.module.js';

import { faceUp } from './feathers.js';

const c = hex => new THREE.Color(hex);
const bars = (u, count) => Math.cos(2 * Math.PI * count * u) > .15;
const fleck = (x, y, z) => Math.sin(57 * x + 31 * z) * Math.cos(19 * y + 15 * z);
const cream = '#efe3c8', white = '#f7f6ef', ink = '#1b1d24', slate = '#465464';

// Measurements in metres. Derive trunk length from the shoulder, bill and
// tail pivots in birds.js. Wingspan includes the gap between both shoulders.
function shape(length, span, { girth, head, bill, leg, wing, tail }) {
  const [r, up, forward, neck] = head;
  const [reach, radius, color, hook] = bill;
  const [rootChord, tipChord, sweep, round, inner] = wing;
  const trunk = (length - reach - .95 * r - forward - tail[0]) / 1.7;
  return {
    length, halfSpan: span / 2 - .72 * girth[0],
    body: [...girth, trunk], head: { r, up, forward, neck },
    beak: { length: reach, r: radius, color, hook },
    legHeight: leg[0] * .82, legWidth: leg[1], legColor: leg[2],
    wing: { rootChord, tipChord, sweep, round, inner, camber: rootChord * .075 },
    tail: { length: tail[0], root: girth[0], tip: tail[1], curve: tail[2] },
  };
}

// Replace the grid of a moving part without adding meshes or materials.
// Finer spacing keeps narrow identification bars visible at camera zoom.
function panel(geometry, rows, cols, position, paint, underside) {
  const vertices = [], colors = [], indices = [], under = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const u = i / rows, v = j / cols;
    vertices.push(...position(u, v));
    paint(u, v).toArray(colors, colors.length);
    if (underside) underside(u,v).toArray(under,under.length);
    if (i < rows && j < cols) {
      const a = i * (cols + 1) + j, b = a + cols + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (underside) {
    faceUp(vertices, indices);
    geometry.setAttribute('underwing', new THREE.Float32BufferAttribute(under, 3));
  }
  geometry.deleteAttribute('normal');
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

function featherPanels({ sp, tail, left, right }) {
  const t = sp.tail, w = sp.wing;
  const tailPaint = color => (u,v) => color(u,v).clone().multiplyScalar(
    (.78+.19*u-.165*Math.cos(24*Math.PI*v))*(.66+.34*THREE.MathUtils.smoothstep(u,.09,.47)));
  panel(tail, 24, 24, (u, v) => {
    const side = v * 2 - 1;
    const width = t.root + (t.tip - t.root) * u;
    // Kites have a deep V with long outer streamers. Keep the entire proximal
    // tail intact and cut into the distal edge only.
    const tip = t.curve < 0 ? t.curve * (1 - Math.abs(side)) : t.curve * (.5 - side * side);
    const ridge=.5-.5*Math.cos(24*Math.PI*v);
    const crown=(.034*ridge+.036*(1-side*side))*width;
    return [side*width*.5, crown-u*t.length*.09-Math.abs(side)*width*.13,
      u*t.length*(1+tip-.016*(1-ridge)*u**7)];
  }, tailPaint(sp.tailColor), sp.undertailColor && tailPaint(sp.undertailColor));

  for (const [side, wing] of [[-1, left], [1, right]]) {
    // Bury the front of each folded panel in the rounded shoulder, following
    // the taper of this family's continuous breast contour.
    const folded = wing.folded.attributes.position;
    const [width, height, length] = sp.body;
    for (let i = 0; i < folded.count; i++) {
      const z = folded.getZ(i) / length;
      const high = THREE.MathUtils.smoothstep(folded.getY(i) / height, .33, .78);
      const shoulder = 1 - THREE.MathUtils.smoothstep(z, -.46, -.06);
      folded.setX(i, folded.getX(i) - side * width * shoulder * (.065 + .23 * high));
    }
    wing.folded.computeVertexNormals();
    wing.folded.computeBoundingSphere();
    if (sp.wrist) {
      // A falcon's wrist projects forward in a shallow angle. Keep both
      // panels joined at the hinge. Swifts have a more continuous sickle.
      for (const mesh of [wing.inner, wing.outer]) {
        const p = mesh.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const u = Math.abs(p.getX(i)) / sp.halfSpan + (mesh === wing.outer ? w.inner : 0);
          const angle = u < w.inner ? u / w.inner : (1 - u) / (1 - w.inner);
          const bend = sp.wrist < 0 ? Math.sin(Math.PI * u) : angle;
          p.setZ(i, p.getZ(i) - bend * w.rootChord * Math.abs(sp.wrist));
        }
        mesh.computeVertexNormals();
        mesh.computeBoundingSphere();
      }
    }
    if (!sp.primaries) continue;
    const mesh = wing.outer;
    // An extended hand fans out at the end of the arm. Interpolate from the
    // rig's elbow edge so the replacement panel meets it even when flexed.
    const edge = mesh.attributes.position;
    const divisions = 4 * sp.primaries;
    const paint = color => (u,v) => color(w.inner+u*(1-w.inner),v).clone()
      .multiplyScalar(1-.22*u*Math.cos(v*sp.primaries*2*Math.PI));
    panel(mesh, 8, divisions, (u, v) => {
      const k = Math.min(3, Math.floor(4 * v)), f = v * 4 - k;
      const startZ = edge.getZ(k) * (1 - f) + edge.getZ(k + 1) * f;
      const startY = edge.getY(k) * (1 - f) + edge.getY(k + 1) * f;
      const spread = Math.sin(v * sp.primaries * Math.PI) ** 2;
      // Vultures project the leading fingers beyond their secondaries.
      // The short-tailed species holds a flatter, shallower hand.
      const raised=sp.guide===7 || sp.guide===8;
      const arc = (raised?1.1:.92) * (v - .34) ** 2;
      const slot = (1 - spread) ** 3 * .25;
      const x = u * sp.halfSpan * (1 - w.inner) * (1 - u * arc - u ** 3 * slot);
      const endZ = w.sweep - w.rootChord * .47 + w.tipChord * (v * 1.31 - .19) +
        (raised?w.rootChord*(.24*v-.08+.036*Math.sin(v*5)):0);
      const tipLift=w.camber*u*u*(.4+1.34*spread+.25*Math.sin(v*8));
      return [side*x,startY*(1-.6*u)+tipLift,startZ*(1-u)+endZ*u];
    }, paint(sp.wingColor), sp.underwingColor && paint(sp.underwingColor));
  }
}

function plumage({ bodyParts, headParts, sphere, at, sp }) {
  const [width, height, length] = sp.body;
  const { r, up, forward, neck } = sp.head;
  // Sample along the bird's axis to draw regular bars across the breast,
  // with one uninterrupted contour from throat to tapering rump.
  const body = (sp.levelHead?sphere(36,52):sphere(20,22)).rotateX(Math.PI / 2);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), taper = 1 - .15 * z;
    p.setXYZ(i, p.getX(i) * taper, p.getY(i) * taper + .13 * z * z - .115 * z, z * 1.07);
  }
  body.computeVertexNormals();
  for (const part of bodyParts.splice(0)) part.geometry.dispose();
  bodyParts.push({ geometry: body, matrix: at(0, 0, 0, width, height, length), paint: sp.bodyColor });
  const stem = headParts[0], skull = headParts[1];
  stem.matrix = at(0, up * .34, -forward * .28, neck * 1.19,
    Math.hypot(forward, up) * .55 + neck * .72, neck * 1.18, -Math.atan2(forward * .72, up));
  skull.geometry.dispose();
  skull.geometry = sphere(20, 12);
  skull.matrix = at(0, up, -forward, r * .96, r, r * 1.12);
}

export function hookedBill({ headParts, beakGeometry, at, sp, portrait }) {
  const { length, r, color, hook } = sp.beak;
  const { up, forward, r: skull } = sp.head;
  // A single arcing upper mandible keeps the tip joined during head turns.
  const shaft = new THREE.CylinderGeometry(.04, 1, 1, portrait ? 22 : 8, portrait ? 14 : 6, true)
    .rotateX(-Math.PI / 2).translate(0, 0, -.5);
  const p = shaft.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = -p.getZ(i);
    const bulge = 1 + u * 1.2;
    p.setXYZ(i, p.getX(i) * bulge, p.getY(i) * bulge - (hook / r) * 1.46 * u ** 5, -u);
  }
  shaft.computeVertexNormals();
  const idx = headParts.findIndex(part => part.geometry === beakGeometry);
  for (const part of headParts.splice(idx, 2)) part.geometry.dispose();
  headParts.push({
    geometry: shaft,
    matrix: at(0, up - skull * .07, -forward - skull * .965, r, r, length),
    paint: (x, y, z) => c(sp.cere && z > -.36 ? sp.cere : color),
  });
}

// Close up, an owl's face is a pair of shallow dishes of stiff feathers.
// Each fans out from the eye and turns back at the ruff to meet the skull,
// so there is no plate edge from the side. All lengths are in head radii.
const skullAxes = [.96, 1, 1.12];
const offSkull = v => Math.hypot(v.x/skullAxes[0], v.y/skullAxes[1], v.z/skullAxes[2]);
const onSkull = (v, lift = 1) => v.multiplyScalar(lift / offSkull(v));

function facialDisc({ sp }, side) {
  const { disc, rim, back } = sp.mask, soft = sp.napeSpots;
  const feather = c(disc), ruff = c(soft ? disc : rim).lerp(c(back), soft ? .45 : 0), nape = c(back);
  const centre = new THREE.Vector3(side*.394, .065, -.805);
  const right = new THREE.Vector3(Math.cos(.25), 0, side*Math.sin(.25)), out = new THREE.Vector3(side*Math.sin(.25), 0, -Math.cos(.25));
  const points = [], colors = [], index = [], n = 48, rings = [0,.3,.45,.58,.7,.8,.88,.95,1,1.05,1.1];
  const v = new THREE.Vector3(), edge = new THREE.Vector3();
  for (const [j, t] of rings.entries()) for (let i = 0; i < n; i++) {
    const a = 2*Math.PI*i/n, x = Math.cos(a), y = Math.sin(a), u = Math.min(1,t);
    const fray = 1 + (j>5 ? .012*Math.sin(11*a) + .014*(i%2) : 0);
    v.copy(centre).addScaledVector(right, .54*u*fray*x).addScaledVector(out, .27*(1-.70*u**2.7));
    v.y += .61*u*fray*y;
    // The ruff lies closer to the skull than the feathers by the eye, then
    // slopes back past its own edge. The two dishes meet along the bill.
    const ruffLift = soft ? 1.035 : 1.075, limit = THREE.MathUtils.lerp(1.24, ruffLift, THREE.MathUtils.smoothstep(u, .3, .95));
    if (t > 1) {
      const slope = (t-1)*10;
      edge.copy(right).multiplyScalar(x*.22*slope); edge.y += y*.22*slope;
      onSkull(v.add(edge), THREE.MathUtils.lerp(ruffLift, .985, slope));
    } else onSkull(v, THREE.MathUtils.clamp(offSkull(v), 1.012, limit));
    if (v.x*side < 0) v.x = 0;
    points.push(v.x, v.y, v.z);
    const dark = THREE.MathUtils.smoothstep(t + .035*Math.sin(5*a+1) + .025*(i%2), .77, .93);
    const ink = feather.clone().multiplyScalar(1.12 - .2*u).lerp(ruff, dark);
    // Alternate shafts catch the light. The spotted species is flecked white.
    ink.multiplyScalar(1 + (i%2 ? .13 : -.11)*Math.min(1, t*2.2));
    if (soft && j>2 && j<8 && (i*5+j*7)%11<2) ink.lerp(c(cream), .62);
    if (t > 1) ink.lerp(nape, t > 1.06 ? 1 : .55);
    colors.push(ink);
    if (!j) continue;
    const k = j*n+i, l = j*n+(i+1)%n;
    if (side > 0) index.push(k-n,l,k, k-n,l-n,l); else index.push(k-n,k,l, k-n,l,l-n);
  }
  return [points, colors, index];
}

// Tear-shaped spots in staggered rows over the crown and nape. Each is a
// small fan resting on the skull, so its outline survives any lens.
function crownSpots({ sp }) {
  const { disc, back } = sp.mask, bold = sp.napeSpots;
  const pale = bold ? c(cream) : c(back).lerp(c(disc), sp.levelHead ? .95 : .8);
  const points = [], colors = [], index = [], p = new THREE.Vector3();
  const rows = bold ? 9 : 7, size = bold ? .042 : .06;
  for (let row = 0; row < rows; row++) {
    // Rows run from the forehead over the crown and down the nape.
    const pitch = -.62 + row*(bold ? .33 : .42);
    const count = bold ? 13 : 9;
    for (let i = 0; i < count; i++) {
      const wobble = Math.sin(row*12.9+i*78.2)*.5;
      const roll = (i - (count-1)/2 + (row%2)*.5)*(bold ? .23 : .33) + wobble*.05, tip = pitch + wobble*.08;
      if (Math.abs(roll) > 1.42) continue;
      const h = Math.cos(roll), centre = [Math.sin(roll), h*Math.cos(tip), h*Math.sin(tip)];
      if (centre[1] < -.42 || centre[2] < -.5 && Math.abs(centre[0]) > .1) continue;
      const first = colors.length, long = size*(1.35+.4*wobble), wide = size*(.62+.2*Math.sin(i*5+row));
      for (let k = 0; k < 8; k++) {
        const a = (k-1)*2*Math.PI/7, taper = k ? 1 : 0;
        const along = taper*long*Math.cos(a), across = taper*wide*Math.sin(a)*(1+.35*Math.cos(a));
        p.set(Math.sin(roll+across), Math.cos(roll+across)*Math.cos(tip+along), Math.cos(roll+across)*Math.sin(tip+along));
        onSkull(p, k ? 1.003 : 1.006);
        points.push(p.x, p.y, p.z);
        colors.push(pale.clone().lerp(c(back), k ? (bold ? .3 : .5) : 0));
        if (k) index.push(first, first+1+k%7, first+k);
      }
    }
  }
  return [points, colors, index];
}

// The brow is a tapering tuft that rides over the top of the eye.
function browTuft(side, color, [y, thick, reach, forward = 0]) {
  const points = [], colors = [], index = [], n = 9, steps = 13;
  for (let j = 0; j <= steps; j++) {
    const t = j/steps, body = Math.sin(Math.PI*Math.min(1,.09+.95*t))**.7;
    const x = .03 + reach*t, z = -1.075 - forward + .30*t*t;
    const rise = y + .30*t + .10*Math.sin(Math.PI*t) - .10*t*t;
    for (let i = 0; i < n; i++) {
      const a = 2*Math.PI*i/n;
      points.push(side*x, rise + thick*body*Math.sin(a), z + thick*1.15*body*Math.cos(a));
      colors.push(c(color).multiplyScalar(1 + .07*(j%2) + .08*Math.sin(3*a+j)));
      if (!j) continue;
      const k = j*n+i, l = j*n+(i+1)%n;
      if (side > 0) index.push(k-n,k,l, k-n,l,l-n); else index.push(k-n,l,k, k-n,l-n,l);
    }
  }
  return [points, colors, index];
}

function owlPortrait(ctx) {
  const { headParts, sphere, at, solid, sp } = ctx;
  const { r, up, forward } = sp.head, { rim, brow, back } = sp.mask;
  const add = ([points, colors, index]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(index); geometry.computeVertexNormals();
    headParts.push({ geometry, matrix: at(0, up, -forward, r), paint: (_x,_y,_z,i) => colors[i] });
  };
  const skull = headParts[1], base = c(back);
  skull.geometry.dispose();
  skull.geometry = sphere(40, 28);
  // Leave the crown's flecks to the spots, with a soft edge at the throat.
  skull.paint = (x,y,z) => base.clone().multiplyScalar(.95+.07*Math.sin(9*y+5*z)*Math.cos(8*x))
    .lerp(c(brow), z < .3 ? THREE.MathUtils.smoothstep(-y, .47, .6)*THREE.MathUtils.smoothstep(.3-z, 0, .3) : 0);
  add(crownSpots(ctx));
  for (const side of [-1, 1]) {
    const oval = (x, y, z, a, b, d, paint, tilt = 0, detail = [20,14]) => headParts.push({
      geometry: sphere(...detail), paint: typeof paint === 'function' ? paint : solid(paint),
      matrix: at(side*r*x, up+r*y, -forward-r*z, r*a, r*b, r*d, 0, -side*.25, side*tilt),
    });
    add(facialDisc(ctx, side));
    // A dark lid margin closes around the iris.
    const iris = c(sp.eye), lid = c('#1c1615');
    oval(.405, .135, 1.075, .232, .240, .112, (x,y) => {
      const rho = Math.hypot(x,y);
      return iris.clone().multiplyScalar(1.05-.25*rho*rho-.2*Math.max(0,y)).lerp(lid, THREE.MathUtils.smoothstep(rho, .84, .97));
    }, 0, [24,14]);
    oval(.411, .135, 1.158, .128, .134, .046, '#0d0b0f', 0, [18,8]);
    oval(.452, .195, 1.199, .031, .034, .016, white, 0, [10,6]);
    if (sp.levelHead) {
      add(browTuft(side, rim, [.36, .083, .84, -.01]));
      add(browTuft(side, brow, [.27, .037, .62, .025]));
    } else add(browTuft(side, brow, [.23, sp.napeSpots ? .036 : .046, sp.napeSpots ? .56 : .72, .01]));
    if (sp.napeSpots) {
      oval(.42, .03, -.9, .25, .287, .142, cream, 0, [16,8]);
      oval(.42, .03, -.952, .197, .233, .121, ink, 0, [16,8]);
    }
  }
  if (sp.levelHead) headParts.push({ geometry: sphere(28, 14),
    matrix: at(0, up-r*.657, -forward-r*.606, r*.58, r*.2, r*.17), paint: solid('#e6e0cc') });
}

function owlFace(ctx) {
  plumage(ctx);
  const { headParts, legParts, sphere, at, solid, sp } = ctx;
  const { r, up, forward } = sp.head;
  const { disc, rim, brow, tuft } = sp.mask;
  // Replace the rig's lateral eyes with paired forward-facing facial disks.
  for (const eye of headParts.splice(-2)) eye.geometry.dispose();
  hookedBill(ctx);
  if (ctx.portrait) owlPortrait(ctx);
  for (const side of [-1, 1]) {
    const oval = (x, y, z, a, b, d, color, tilt = 0) => !ctx.portrait && headParts.push({
      geometry: sphere(8, 6),
      matrix: at(side * r * x, up + r * y, -forward - r * z,
        r * a, r * b, r * d, 0, -side * .25, side * tilt),
      paint: solid(color),
    });
    oval(.394, .065, .805, .54, .61, .27, rim);
    oval(.394, .07, .85, .482, .533, .26, disc);
    if(sp.levelHead){
      // Short radial feathers break the outer edge of each dark disc.
      for(let j=0;j<14;j++){
        const a=(j/13-.5)*3.67;
        oval(.385+.438*Math.cos(a),.053+.501*Math.sin(a),.922,
          .103,.073,.052,j%3?'#443428':'#645039',a);
      }
      // Pale supercilium over the eyes and a white bib below the bill.
      oval(.385,.447,.969,.437,.136,.132,rim,.37);
      if(side===1)oval(0,-.657,.606,.62,.226,.226,'#e6e0cc');
    }
    oval(.405, .135, 1.09, .246, .254, .104, sp.eye);
    oval(.404, .135, 1.163, .154, .163, .062, '#121015');
    oval(.445, .201, 1.217, .042, .047, .029, white);
    oval(.371, .416, 1.00, .418, .072, .095, brow, .37);
    if (sp.levelHead) {
      // Overlapping feather tips form two tufts above the crown.
      for(let j=0;j<5;j++){
        const h=tuft*(.79+.27*Math.sin((j+.5)*.69));
        const feather=new THREE.CylinderGeometry(.019*r,.208*r,h*r,7,5);
        const points=feather.attributes.position;
        for(let k=0;k<points.count;k++){
          const f=.5+points.getY(k)/(h*r);
          points.setX(k,points.getX(k)+side*r*(.07*f*f-.081*Math.sin(Math.PI*f)));
          points.setZ(k,points.getZ(k)+r*.14*f*f);
        }
        feather.computeVertexNormals();
        headParts.push({geometry:feather,
          matrix:at(side*r*(.541+.041*j),up+r*(.775+.113*Math.sin(.68*j)),
            -forward-r*(.35-.054*j),1,1,.89,.08+j*.053,0,-side*(.42+.079*j)),
          paint:(x,y)=>c(y>h*r*.26?rim:side*x<-.1*r?'#947859':j%3===1?'#644e3b':'#3b3029')});
      }
    }else if (tuft) {
      headParts.push({ geometry: new THREE.ConeGeometry(.19 * r, tuft * r, 8),
        matrix: at(side * r * .674, up + r * .814, -forward - .24 * r, 1, 1, .68, .26, 0, -side * .72),
        paint: solid(rim) });
    }
    if (sp.napeSpots) {
      oval(.42, .03, -.9, .25, .287, .142, cream);
      oval(.42, .03, -.952, .197, .233, .121, ink);
    }
  }
  legParts.push({ geometry: sphere(8, 6),
    matrix: at(0, -.275 * sp.legHeight, 0, sp.legWidth * 1.9, sp.legHeight * .56, sp.legWidth * 2),
    paint: solid(sp.legColor) });
}

function owl({ length, span, tuft, rim, disc, brow, back, breast, barsColor, eye, crown = back, horn = '#39332f', ...bird }) {
  const m = length;
  return {
    ...shape(m, span, {
      girth: [m * .184, m * .19], head: [m * .161, m * .081, m * .053, m * .108],
      bill: [m * .065, m * .034, horn, m * .034], leg: [m * .201, m * .025, '#b6a58a'],
      wing: [m * .42, m * .31, m * .104, .98, .455], tail: [m * .261, m * .246, .095],
    }),
    brain: 'percher', zone: 'forest', nocturnal: true, raptorForm:'owl',
    eye, mask: { tuft, rim, disc, brow, back: crown }, detail: owlFace, finishGeometry: featherPanels,
    stance: .74, tailPitch: .23, gait: 'hop', stride: .35 * m, walkSpeed: .42,
    flight: 'flapglide', speed: 7 + m * 7, wingbeat: 8 - 9 * m, clearance: [4, 9],
    social: [1, 1], visible: 55 + m * 340, flush: 6 + 10 * m, flee: [16, 44],
    headColor: (x, y, z) => c(y < -.54 && z < .2 ? brow : fleck(x,y,z) > .52 ? disc : back),
    bodyColor: (x, y, z) => c(y > .1 ? (fleck(x,y,z) > .32 ? rim : back)
      : bars(z + .06 * y, 3.25) ? barsColor : breast),
    wingColor: (u, v) => c(bars(u + .08 * v, 7) ? back : barsColor),
    tailColor: u => c(bars(u, 5) ? back : barsColor),
    ...bird,
  };
}

export default function profiles(base) {
  const hunter = {
    ...base.caracara, underwingColor:undefined, pattern:undefined,spots:undefined,markEnd:undefined, brain: 'raptor', zone: 'cliff', social: [1, 1],
    raptorForm:'hunter',detail:hookedBill,finishGeometry:featherPanels, cere: '#e2ad32',
    stance: .42, tailPitch: .18, gait: 'hop', stride: .14, walkSpeed: .56,
  };
  const aerial = {
    ...hunter, brain: 'aerial', zone: 'sky', cere: undefined, detail: undefined, raptorForm:'aerial',
    eye: '#181619', stance: .09, wingbeat: 8, speed: 12,
    visible: 145, clearance: [3, 14], flee: [35, 70], flush: 8,
  };
  return {
    'black-vulture': {
      ...hunter, guide: 7, zone: 'sky', brain: 'aerial', cere: undefined, primaries: 6,
      name: 'Black Vulture', local: 'Gallinazo negro', latin: 'Coragyps atratus',
      ...shape(.60, 1.49, {
        girth: [.096,.106], head: [.047,.056,.066,.036], bill: [.052,.017,'#bdb4a2',.018],
        leg: [.12,.012,'#a6a59f'], wing: [.293,.233,.064,.47,.47], tail: [.13,.19,.21],
      }),
      bodyColor: (x,y) => c(y > .16 ? '#30343b' : '#202128'),
      headColor: (x,y,z) => c(fleck(x,y,z) > .2 ? '#706e68' : '#474744'),
      glideBias: -.074,
      wingColor: (u,v) => c(u>.62 && Math.cos(v*12*Math.PI)<-.95 ? '#5a5d62'
        : u>.43 || v>.5 ? '#2b2d35' : '#1c1e25'),
      tuckedColor: (u,v) => c(v>.6 || u>.52 ? '#272931' : '#1f2026'),
      underwingColor: (u,v) => c(u>.71+.09*v && u<.96 && v<.87 ? '#f8f7ef'
        : u>.95 ? '#50515a' : u>.52 ? '#323442' : ink),
      tailColor: u => c(u < .28 ? '#393d43' : ink),
      speed: 12, wingbeat: 3.4, clearance: [18, 46], social: [1, 3], visible: 365,
      notes: 'Look for pale panels at both wingtips and a short fan of tail feathers. This scavenger usually stays below the high páramo.',
    },
    'turkey-vulture': {
      ...hunter, guide: 8, zone: 'forest', brain: 'aerial', cere: undefined, primaries: 6,
      name: 'Turkey Vulture', local: 'Gallinazo cabecirrojo', latin: 'Cathartes aura',
      ...shape(.71, 1.74, {
        girth: [.101,.108], head: [.046,.053,.06,.036], bill: [.048,.016,'#e1d5b9',.018],
        leg: [.122,.012,'#c8b4ad'], wing: [.281,.247,.068,.54,.48], tail: [.204,.18,.12],
      }),
      bodyColor: (x,y) => c(y > .19 ? '#39312c' : '#262120'),
      headColor: (x,y,z) => c(y < -.33 && z > -.3 ? '#342d26' : '#b54940'),
      glideBias: .086,
      wingColor: (u,v) => c('#332f30').lerp(c('#554133'),
        THREE.MathUtils.smoothstep(.71-u,0,.33)*(1-THREE.MathUtils.smoothstep(v,.17,.65))),
      underwingColor: (u,v) => c(v>.52-.31*u || u>.70 ? '#c7c5c2' : '#302a26'),
      tailColor: u => c(u < .28 ? '#413832' : '#343237'),
      undertailColor: u => c(u < .28 ? '#413832' : '#b2b0af'),
      wingbeat: 2.8, speed: 12.9, clearance: [22, 55], visible: 390,
      notes: 'A bare red head and long silvery flight feathers contrast with the dark body. It searches for carrion by sight and smell, mostly over lower slopes.',
    },
    'swallow-tailed-kite': {
      ...hunter, guide: 9, zone: 'forest', brain: 'aerial', cere: undefined, wrist: -.29,
      name: 'Swallow-tailed Kite', local: 'Elanio tijereta', latin: 'Elanoides forficatus',
      ...shape(.59, 1.26, {
        girth: [.062,.065], head: [.043,.035,.025,.032], bill: [.029,.011,ink,.011],
        leg: [.075,.008,'#838787'], wing: [.162,.082,.156,.23,.43], tail: [.281,.218,-.65],
      }),
      bodyColor: (x,y,z) => c(y > .33 && z > -.54 ? '#202434' : white),
      headColor: () => c(white),
      wingColor: (u,v) => c(u<.54 && v<.59 ? '#242b3c' : '#191d2c'),
      underwingColor: (u,v) => c(u<.65-v*.17 && v<.56 ? white : '#1c2130'),
      tailColor: () => c('#191d2c'),
      speed: 13.2, wingbeat: 4.2, clearance: [14, 38], social: [1, 3], visible: 330,
      notes: 'Watch for a deeply forked black tail behind a white body. Kites take insects on the wing and pick prey from the tops of trees.',
    },
    'sharp-shinned-hawk': {
      ...hunter, guide: 10, zone: 'forest', brain: 'percher', thigh: '#a5492c',
      name: 'Sharp-shinned Hawk', local: 'Azor pechillano', latin: 'Accipiter striatus',
      ...shape(.31, .604, {
        girth: [.044,.048], head: [.031,.028,.024,.021], bill: [.021,.008,'#323338',.009],
        leg: [.083,.0048,'#e0aa3e'], wing: [.115,.106,.038,1,.44], tail: [.122,.067,.025],
      }),
      eye: '#b25e2d', bodyColor: (x,y) => c(y > 0 ? slate : cream),
      headColor: (x,y,z) => c(y < -.22 && z < .27 ? cream : y < .27 ? '#716863' : '#35404f'),
      wingColor: (u,v) => c(v < .41 ? slate : bars(u, 4) ? '#333948' : '#7a828d'),
      tailColor: u => c(u > .964 ? cream : bars(u, 3.3) ? '#202330' : '#9698a1'),
      wingbeat: 5.8, speed: 12.4, clearance: [3, 12], visible: 145, flush: 9, flee: [27, 64],
      notes: 'Short round wings and a long striped tail help it turn between trees. The Andean form shown here has a pale breast and rusty thighs.',
    },
    'black-chested-buzzard-eagle': {
      ...hunter, guide: 11, primaries: 6,
      name: 'Black-chested Buzzard-Eagle', local: 'Águila pechinegra', latin: 'Geranoaetus melanoleucus',
      ...shape(.66, 1.83, {
        girth: [.107,.112], head: [.061,.067,.055,.046], bill: [.05,.021,'#29282b',.021],
        leg: [.152,.013,'#d6ad4d'], wing: [.328,.252,.091,.67,.485], tail: [.182,.192,.21],
      }),
      eye: '#6b5335',
      bodyColor: (x,y,z) => c(z < -.28 ? '#22232a' : y > .18 ? '#515661' : '#eee9de'),
      headColor: (x,y,z) => c(y < -.38 && z < .12 ? '#8f9295' : '#2c3038'),
      glideBias: -.092,
      wingColor: (u,v) => c(u>.78 || v>.91 ? '#25262c' : v<.46 && u<.58 ?
        bars(u-.05*v,7) ? '#5d626e' : '#9098a1' : '#444953'),
      underwingColor: (u,v) => c(u>.79 || v>.926 ? '#292a30' : v<.41 && u<.65 ?
        '#e1dfda' : bars(v+.44*u,5) ? '#878a8d' : '#d3d2cf'),
      tailColor: u => c(u > .93 ? '#d5d1c1' : '#27272c'),
      wingbeat: 2.8, speed: 13.8, visible: 395, flush: 27, flee: [92, 175], clearance: [18, 45],
      notes: 'The adult’s dark chest ends abruptly above a pale belly. Broad wings carry it across rocky slopes and ravines, where it searches for prey.',
    },
    'variable-hawk': {
      ...hunter, guide: 12, primaries: 5,
      name: 'Variable Hawk', local: 'Gavilán variable', latin: 'Geranoaetus polyosoma',
      ...shape(.54, 1.295, {
        girth: [.076,.084], head: [.05,.051,.039,.034], bill: [.036,.014,'#302e31',.017],
        leg: [.12,.009,'#e4b038'], wing: [.221,.166,.048,.83,.48], tail: [.176,.144,.125],
      }),
      eye: '#8a5230', bodyColor: (x,y) => c(y > .21 ? '#414853' : '#34343a'),
      headColor: (x,y) => c(y > .4 ? '#30343d' : '#474d58'),
      wingColor: (u,v) => c(u > .84 || v > .88 ? '#21252d' : v < .41 ? '#454953' : bars(u, 7) ? '#4d5157' : '#757a80'),
      tailColor: u => c(u > .72 && u < .895 ? ink : '#e9e8e3'),
      variants: [{}, {
        bodyColor: (x,y) => c(y > .16 ? '#606e7e' : white),
        headColor: (x,y,z) => c(y < -.06 && z < .46 ? white : '#525e6e'),
      }],
      wingbeat: 3.9, speed: 11.7, visible: 300, social: [1, 2], clearance: [12, 35],
      notes: 'Check the adult’s white tail for a dark band near the tip. Both dark and pale birds hunt over open grassland. Look above the crags around Toreadora.',
    },
    'american-kestrel': {
      ...hunter, guide: 14, zone: 'scrub', wrist: .36,
      name: 'American Kestrel', local: 'Quilillico', latin: 'Falco sparverius',
      ...shape(.275, .565, {
        girth: [.042,.043], head: [.029,.024,.021,.018], bill: [.019,.007,'#2e2d31',.008],
        leg: [.061,.005,'#e1b04f'], wing: [.101,.041,.087,.25,.45], tail: [.103,.071,.067],
      }),
      bodyColor: (x,y,z) => c(y > .21 ? bars(z, 4) ? '#8e4028' : '#c36839' :
        fleck(x,y,z) > .64 ? '#5d4435' : '#f3d3a7'),
      headColor: (x,y,z) => c(y > .49 ? Math.abs(x) < .36 ? '#b85b32' : '#66758a'
        : Math.abs(z + .43) < .175 || Math.abs(z - .36) < .17 ? '#252330' : cream),
      wingColor: (u,v) => c(u > .64 ? ink : v > .69 ? '#4c5361' : '#788aa1'),
      tailColor: u => c(u < .74 ? '#b95930' : u < .88 ? ink : cream),
      variants: [{}, {
        wingColor: (u,v) => c(u > .68 ? '#54382d' : bars(u + .045 * v, 6) ? '#613c2d' : '#c97847'),
        tailColor: u => c(u > .94 ? cream : bars(u, 5) ? '#432f2b' : '#ad552e'),
      }],
      wingbeat: 6.2, speed: 11.4, clearance: [4, 14], visible: 160, social: [1, 2], flush: 9, flee: [27, 68],
      notes: 'Two dark vertical marks cross each pale cheek. Look for this small falcon scanning open ground from an exposed lookout at lower elevations.',
    },
    'aplomado-falcon': {
      ...hunter, guide: 15, zone: 'grass', wrist: .435,
      name: 'Aplomado Falcon', local: 'Halcón aplomado', latin: 'Falco femoralis',
      ...shape(.405, .93, {
        girth: [.052,.058], head: [.038,.03,.028,.027], bill: [.026,.012,'#2b2c30',.012],
        leg: [.091,.006,'#e9b657'], wing: [.142,.052,.128,.29,.455], tail: [.158,.092,.073],
      }),
      bodyColor: (x,y,z) => c(y > .14 ? slate : z < -.28 ? '#fae7c5' : z < .2 ? ink : '#cc7336'),
      headColor: (x,y,z) => c(y > .58 ? '#343c49' : y > .23 ? '#f1c589' : y < -.1 && z < -.62 ? cream
        : Math.abs(z + .34) < .22 || y > -.06 ? ink : '#e49c56'),
      wingColor: (u,v) => c(u > .7 ? '#252b36' : v > .72 ? '#373f4e' : slate),
      tailColor: u => c(u > .96 || Math.cos(2 * Math.PI * u * 4) < -.7 ? cream : '#242d3a'),
      flight: 'flap', wingbeat: 5.45, speed: 14.8, clearance: [4, 18], visible: 215, flush: 15, flee: [52, 108],
      notes: 'A pale eyebrow runs back from the eye. The long barred tail and rusty belly help separate this agile open-country hunter from a Peregrine.',
    },
    'peregrine-falcon': {
      ...hunter, guide: 16, wrist: .52,
      name: 'Peregrine Falcon', local: 'Halcón peregrino', latin: 'Falco peregrinus',
      ...shape(.44, 1.055, {
        girth: [.064,.069], head: [.048,.04,.027,.029], bill: [.031,.014,'#343436',.013],
        leg: [.089,.008,'#ebbc48'], wing: [.19,.06,.15,.23,.41], tail: [.142,.111,.08],
      }),
      bodyColor: (x,y,z) => c(y > .12 ? '#455569' : z < -.43 ? white : bars(z + .06 * y, 3.1) ? '#7a7877' : '#e6e0d6'),
      headColor: (x,y,z) => c(y > .01 || Math.abs(z + .34) < .245 || z > .56 ? '#1e2431' : white),
      wingColor: (u,v) => c(u > .78 || v > .87 ? '#202636' : bars(u + v * .1, 8) ? '#506073' : '#6f7e8e'),
      tailColor: u => c(u > .94 ? '#e0e1db' : bars(u, 4) ? '#293241' : '#79808c'),
      wingbeat: 4.9, speed: 17.5, clearance: [11, 31], visible: 265, flush: 18, flee: [88, 162],
      notes: 'A dark hood and broad cheek stripes frame a pale throat. Watch for pointed wings near rock faces. Its seasonal pattern in Cajas is uncertain.',
    },
    'white-throated-screech-owl': owl({
      guide: 31, name: 'White-throated Screech-Owl', local: 'Autillo goliblanco', latin: 'Megascops albogularis',
      length: .255, span: .601, eye: '#e7ac3f',
      disc: '#70422b', rim: '#392721', brow: white, back: '#563629', breast: '#ce9565', barsColor: '#926044',
      bodyColor: (x,y,z) => c(y > .11 ? fleck(x,y,z) > .36 ? '#956044' : '#533626'
        : z < -.73 ? white : fleck(x,y,z) > .33 ? '#61311f' : '#ce9565'),
      notes: 'A bright throat shows below a dark facial disk. Listen for this small nocturnal owl in montane forest on the western side of Cajas.',
    }),
    'paramo-horned-owl': owl({
      guide: 32, zone: 'polylepis', name: 'Páramo Horned Owl', local: 'Cuscungo coronado', latin: 'Bubo nigrescens',
      length: .515, span: 1.21, tuft: .91, eye: '#f6c741',levelHead:true,
      // It is only seen at dusk. A tawny disc and slate bill stay legible
      // there, with the contrast carried by the black rim.
      disc: '#a2794f', rim: '#29262a', brow: '#ded3bc', back: '#4a413c', breast: '#cabda5', barsColor: '#64594e', horn: '#66625f',
      bodyColor:(x,y,z)=>{
        // Throat and finely broken transverse bars, with buff feather
        // edges over darker upperparts. Follow the curve of the breast.
        if(y>.12)return c(fleck(x,y,z)>.38?'#907855':'#403930');
        if(z<-.65 && y<-.06 && Math.abs(x)<.51)return c('#e8e3ce');
        const f=fleck(x,y,z),line=z+.132*x*x+.023*f+.029*Math.sin(18*x+3*z);
        if(y<-.31 && z>-.52)return c(bars(line,6.1)?'#493d30':f>.23?'#967d5d':'#c4b494');
        return c(f>.32?'#9d8a67':f<-.33?'#312c27':'#635441');
      },
      notes: 'Tall feather tufts, yellow eyes, a dark rim around the face and a white throat mark this large owl. At dusk, scan rocky openings beside high Polylepis woodland.',
    }),
    'andean-pygmy-owl': owl({
      guide: 33, name: 'Andean Pygmy-Owl', local: 'Mochuelo andino', latin: 'Glaucidium jardinii',
      length: .15, span: .352, napeSpots: true, nocturnal: false, eye: '#f4d658', crown: '#974422',
      disc: '#a85831', rim: '#703d24', brow: '#eedcb1', back: '#863e27', breast: '#e1b486', barsColor: '#bd7348',
      headColor: (x,y,z) => c(fleck(x,y,z) > .64 ? cream : '#974422'),
      bodyColor: (x,y,z) => c(y > .1 ? '#783925' : Math.sin(23 * x + z) > .36 ? '#9d4729' : '#eedabb'),
      notes: 'Turn to the back of its head to spot two false eyes. This tiny forest-edge owl takes large insects and small birds, and can be active by day.',
    }),
    'rufous-banded-owl': owl({
      guide: 34, name: 'Rufous-banded Owl', local: 'Búho rufibandeado', latin: 'Strix albitarsis',
      length: .36, span: .826, eye: '#8b3c2d',
      disc: '#662f23', rim: '#351f1b', brow: '#eedec4', back: '#4d2b22', breast: '#edc597', barsColor: '#af5636',
      notes: 'The rounded head lacks ear tufts. Reddish bands run across the belly. This nocturnal forest owl rests in dense foliage during daylight.',
    }),
    'rufous-bellied-nighthawk': {
      ...aerial, guide: 35, zone: 'forest', nocturnal: true,
      name: 'Rufous-bellied Nighthawk', local: 'Añapero ventrirrufo', latin: 'Lurocalis rufiventris',
      ...shape(.23, .59, {
        girth: [.04,.036], head: [.029,.009,.014,.016], bill: [.012,.005,'#282426'],
        leg: [.029,.003,'#6a5441'], wing: [.092,.04,.086,.43,.417], tail: [.064,.061,-.065],
      }),
      bodyColor: (x,y,z) => c(y > .03 ? '#4b352b' : z < -.59 ? '#2f241e' : '#ba572f'),
      headColor: (x,y,z) => c(y < -.43 && z < .3 ? cream : fleck(x,y,z) > .43 ? '#825538' : '#39261e'),
      wingColor: (u,v) => c(v < .26 && u < .49 ? '#9e5234' : bars(u + .1 * v, 7) ? '#52382a' : '#36271f'),
      tailColor: u => c(bars(u, 4) ? '#5c4031' : '#322521'),
      clearance: [12, 24], speed: 10.3, wingbeat: 7.7, social: [1, 2],
      notes: 'A rusty belly contrasts with the short dark tail. ETAPA describes it catching insects at twilight over lower western forest near Chaucha.',
    },
    'band-winged-nightjar': {
      ...aerial, guide: 36, zone: 'scrub', brain: 'ground', nocturnal: true,
      name: 'Band-winged Nightjar', local: 'Chotacabras alifajeado', latin: 'Systellura longirostris',
      ...shape(.22, .509, {
        girth: [.035,.032], head: [.028,.007,.011,.015], bill: [.011,.005,'#2c231d'],
        leg: [.025,.003,'#674c3e'], wing: [.091,.047,.077,.59,.415], tail: [.079,.062,.08],
      }),
      bodyColor: (x,y,z) => c(fleck(x,y,z) > .26 ? '#392c28' : y < -.24 ? '#bfa382' : '#826145'),
      headColor: (x,y,z) => c(y < -.35 && z < .26 ? white : fleck(x,y,z) > .1 ? '#9e6740' : '#46342a'),
      wingColor: (u,v) => c(u > .63 && u < .76 ? white : bars(u + .08 * v, 6) ? '#77543d' : '#382823'),
      tailColor: (u,v) => c(u > .75 && Math.abs(v - .5) > .29 ? white : bars(u, 4) ? '#463126' : '#91694c'),
      stance: .04, gait: 'hop', stride: .06, walkSpeed: .23, clearance: [1.5, 5], speed: 8.7, wingbeat: 7,
      notes: 'A mottled back blends into the ground. The male shows a white band across each wing when it rises from an opening to catch insects.',
    },
    'white-collared-swift': {
      ...aerial, guide: 37, wrist: -.41,
      name: 'White-collared Swift', local: 'Vencejo cuelliblanco', latin: 'Streptoprocne zonaris',
      ...shape(.21, .505, {
        girth: [.03,.029], head: [.021,.006,.008,.015], bill: [.011,.004,ink],
        leg: [.022,.0025,'#56483e'], wing: [.064,.019,.107,.27,.29], tail: [.055,.058,-.24],
      }),
      bodyColor: (x,y,z) => c(z < -.42 && z > -.84 ? white : y > 0 ? '#273042' : '#20212b'),
      headColor: (x,y,z) => c(z > .66 && y < .53 ? white : '#1c1c25'),
      wingColor: (u,v) => c(u < .54 && v < .59 ? '#262937' : '#3e4452'),
      tailColor: () => c('#202331'),
      speed: 16.3, wingbeat: 8.7, social: [3, 6], clearance: [9, 31], visible: 173,
      notes: 'A white collar circles the neck of this dark, sickle-winged swift. Flocks chase insects high over forest and open páramo.',
    },
    'brown-bellied-swallow': {
      ...aerial, guide: 109, wrist: .32,
      name: 'Brown-bellied Swallow', local: 'Golondrina ventricafé', latin: 'Orochelidon murina',
      ...shape(.135, .293, {
        girth: [.022,.021], head: [.016,.005,.008,.01], bill: [.009,.0035,'#282321'],
        leg: [.019,.002,'#493e36'], wing: [.046,.016,.048,.27,.375], tail: [.042,.041,-.27],
      }),
      bodyColor: (x,y) => c(y > .04 ? '#263349' : '#ae9072'),
      headColor: (x,y,z) => c(y < -.1 && z < .28 ? '#ac927a' : '#202b43'),
      wingColor: (u,v) => c(u > .47 || v > .53 ? '#554e47' : '#364358'),
      tailColor: () => c('#3d3d45'),
      speed: 9.1, flight: 'flap', wingbeat: 10.3, social: [2, 5], clearance: [2, 7], visible: 105,
      notes: 'Look for a blue-black back and a warm brown underside. Small groups chase insects low over open ground, often close to water.',
    },
  };
}
