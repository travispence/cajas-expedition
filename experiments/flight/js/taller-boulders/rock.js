// Generated from Taller rock-surface/rock.mjs by tools/sync-llaviucu-boulders.mjs.
/**
 * A welded, radial boulder mesh and an object-space surface study.
 * No renderer, browser, images, or external packages are required.
 */
export const ROCK_VERSION = '1.0.0';

export const ROCK_DEFAULTS = Object.freeze({
  seed: 4477,
  resolution: 64,
  rounding: 0.44,
  jointDepth: 0.64,
  dampness: 0.54,
  exposure: 0.56,
});
export const SHARED_ROCK_SUPPORT = Object.freeze({mode: 'shared-v1', coarse: 24, fine: 48});

export const ROCK_SHAPES = Object.freeze({
  boulder: Object.freeze({label:'Original jointed boulder', note:'The original workshop mesh and contact recipe.'}),
  cobble: Object.freeze({label:'Stream cobble', size:.28, rounding:.88, jointDepth:.10, paint:'stream-boulder',
    note:'Low, smoothed, asymmetrical pebble for stream margins and wet gravel bars.'}),
  moraine: Object.freeze({label:'Moraine boulder', size:2.8, rounding:.62, jointDepth:.40, paint:'silver-mosaic',
    note:'Blunt shoulders and a broad footprint for glacial debris and lake margins.'}),
  crag: Object.freeze({label:'Jointed volcanic crag', size:5, rounding:.19, jointDepth:.68, paint:'exposed-ridge',
    note:'Upright split blocks and slanted planes inspired by Cajas volcanic outcrops.'}),
  tuff: Object.freeze({label:'Banded tuff ledge', size:3.6, rounding:.25, jointDepth:.56, paint:'mossy-crevice',
    note:'A broad, shallow shelf with inclined bands. A visual interpretation, not a formation map.'}),
  scree: Object.freeze({label:'Angular scree fragment', size:.65, rounding:.17, jointDepth:.35, paint:'exposed-ridge',
    note:'A low broken wedge for debris below cliffs and beside trail cuts.'}),
});

const limit = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (x, y, z) => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};
const smooth = (a, b, value) => {
  const t = limit((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function parameter(value, key, min = 0, max = 1, integer = false) {
  const result = value ?? ROCK_DEFAULTS[key];
  if (!Number.isFinite(result) || result < min || result > max || (integer && !Number.isInteger(result))) {
    throw new RangeError(`${key} must be ${integer ? 'an integer' : 'a number'} between ${min} and ${max}`);
  }
  return result;
}

function lattice(x, y, z, seed) {
  let h = (Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ Math.imul(z, 2798796415) ^ seed) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y, z, seed) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), w = smooth(0, 1, z - k);
  const low = mix(
    mix(lattice(i, j, k, seed), lattice(i + 1, j, k, seed), u),
    mix(lattice(i, j + 1, k, seed), lattice(i + 1, j + 1, k, seed), u), v);
  const high = mix(
    mix(lattice(i, j, k + 1, seed), lattice(i + 1, j, k + 1, seed), u),
    mix(lattice(i, j + 1, k + 1, seed), lattice(i + 1, j + 1, k + 1, seed), u), v);
  return mix(low, high, w);
}

function sample(point, scale, seed) {
  return noise(point[0] * scale, point[1] * scale, point[2] * scale, seed);
}

function makeStructure(seed) {
  const vary = (i) => lattice(i, 0, 0, seed) - 0.5;
  const twist = vary(1) * 0.95;
  const c = Math.cos(twist), s = Math.sin(twist);
  const rotate = ([x, y, z]) => [c * x + s * z, y, -s * x + c * z];
  const support = [
    [[ 1, -0.14,  0.16], 1.24, 0.38],
    [[-1,  0.23, -0.12], 1.13, 0.34],
    [[ 0.19,  1,  0.14], 0.67, 0.23],
    [[-0.06, -1,  0.05], 0.62, 0.15],
    [[ 0.21, -0.18,  1], 0.89, 0.28],
    [[-0.34, -0.03, -1], 0.78, 0.25],
    [[ 0.61,  0.64,  0.45], 1.04, 0.39],
    [[-0.69,  0.48,  0.62], 0.94, 0.38],
    [[ 0.62,  0.42, -0.76], 0.94, 0.40],
    [[-0.52, -0.43, -0.76], 0.98, 0.38],
    [[ 0.08, -0.74,  0.65], 0.67, 0.27],
  ];
  return {
    planes: support.map(([axis, distance, spread], i) => ({
      normal: rotate(norm(...axis.map((part, j) => part + 0.23 * vary(2 + i * 4 + j)))),
      distance: distance + spread * vary(5 + i * 4),
    })),
    primaryJoint: rotate(norm(0.30 + 0.34 * vary(50), 0.91, 0.10 + 0.35 * vary(51))),
    crossJoint: rotate(norm(0.89, -0.32 + 0.41 * vary(52), 0.15 + 0.38 * vary(53))),
    jointOffset: 0.10 + 0.38 * vary(54),
    crossOffset: -0.27 + 0.6 * vary(55),
    shelter: rotate(norm(-0.8, 0.07, 0.7)),
  };
}

function boulderPoint(direction, structure, options) {
  const {seed, rounding, jointDepth} = options;
  let face = 0, runnerUp = 0;
  for (const plane of structure.planes) {
    const support = dot(plane.normal, direction) / plane.distance;
    if (support > face) {
      runnerUp = face;
      face = support;
    } else if (support > runnerUp) {
      runnerUp = support;
    }
  }
  // The plane intersection is exact away from the soft edge band. The same
  // support envelope gives the planar centers and rounded joint-block edges.
  const width = 0.09 + rounding * 0.72;
  const band = Math.max(width - (face - runnerUp), 0) / width;
  const radius = 1 / (face + width * band * band * 0.25);
  const point = direction.map(value => value * radius);
  const warp = sample(point, 1.7, seed + 41) - 0.5;
  const dip = dot(point, structure.primaryJoint) - structure.jointOffset
    + 0.14 * warp + 0.043 * (sample(point, 6.4, seed + 43) - 0.5);
  const cross = dot(point, structure.crossJoint) - structure.crossOffset
    + 0.16 * warp + 0.034 * (sample(point, 7.3, seed + 45) - 0.5);
  const mainJoint = 1 - smooth(0.012, 0.072, Math.abs(dip));
  const mainStrength = mix(0.28, 1, smooth(0.20, 0.69, sample(point, 2.2, seed + 45)));
  const crossStrength = smooth(0.21, 0.57, dip + 0.41 + warp * 0.34);
  const smallJoint = (1 - smooth(0.005, 0.045, Math.abs(cross))) * crossStrength;
  const joint = Math.max(mainJoint * mainStrength, smallJoint * 0.75) * jointDepth;
  const shoulder = (1 - smooth(0.05, 0.26, Math.abs(dip))) * (0.3 + mainStrength * 0.7);
  const rockWaves = 0.086 * warp + 0.052 * (sample(point, 4.5, seed + 49) - 0.5)
    + 0.017 * (sample(point, 10.8, seed + 51) - 0.5)
    + 0.005 * (sample(point, 26, seed + 52) - 0.5);
  const flake = smooth(0.39, 0.7, sample(point, 3.7, seed + 61)) * shoulder
    * smooth(-0.16, 0.02, dip) * (1 - smooth(0.025, 0.20, dip));
  const relief = rockWaves - joint * 0.17 + flake * jointDepth * 0.112;
  return {
    point: direction.map((value, axis) => point[axis] + value * relief),
    joint,
    shoulder: shoulder * jointDepth,
    edge: band,
  };
}

function shapedPoint(direction, params) {
  const {shape, seed, rounding, jointDepth} = params;
  const axes = {
    cobble:[1.12,.48,.85], moraine:[1.13,.66,.89],
    crag:[.69,1.28,.57], tuff:[1.36,.38,.79], scree:[1.03,.51,.71],
  }[shape];
  const [dx,dy,dz]=direction;
  const vary = i => lattice(i,0,0,seed+312) - .5;
  const yaw = vary(0) * 1.45, cos=Math.cos(yaw), sin=Math.sin(yaw);
  const d = [dx*cos-dz*sin,dy,dx*sin+dz*cos];
  const flatness = mix({cobble:2.7,moraine:4.6,crag:9.0,tuff:9.4,scree:6.1}[shape],1.95,rounding);
  const radii = axes.map((v,i)=>v*(1+vary(i+1)*.29));
  const radius = d.reduce((sum,v,i)=>sum+Math.abs(v/radii[i])**flatness,0)**(-1/flatness);
  let [x,y,z] = d.map(v=>radius*v);
  const p=[x,y,z], coarse=sample(p,2.14,seed+317)-.5, fine=sample(p,8.9,seed+321)-.5;
  const split = (x + .21*z - vary(6)*.24) + coarse*.12;
  const vein = y + x*(.12+vary(7)*.27) + z*.14 + coarse*.14;
  const lip = 1-smooth(.014,.11,Math.abs(vein));
  const fissure = 1-smooth(.019,.15,Math.abs(split));
  let relief=.08*coarse+.024*fine, joint=lip*jointDepth, shoulder=0;
  if(shape==='cobble') {
    relief = coarse*.048 + fine*.010;
    x += y*(.12+vary(5)*.22); z += .12*x*x*coarse;
    joint *= .16;
  } else if(shape==='moraine') {
    relief += .040 * coarse - lip*.082*jointDepth;
    x += y*.17; z *= 1+.12*x;
    shoulder = lip*.44;
  } else if(shape==='crag') {
    const upper = smooth(-.21,.85,y);
    const brace = smooth(-.38,.36,x);
    x = x*(1-.22*upper) + y*(.18+vary(5)*.33);
    y = y*(.81+.23*brace) - upper*.34*jointDepth*fissure;
    relief += .052*fine - fissure*.18*jointDepth + lip*.017;
    joint = jointDepth*Math.max(lip*.40,fissure);
    shoulder = Math.max(fissure*.62,lip*.19);
  } else if(shape==='tuff'){
    const layer = Math.cos(vein*45 + coarse*2.6);
    const erosion = smooth(.19,.82,sample([x,y*.48,z],3.4,seed+331));
    const cut = smooth(.64,1,layer)*jointDepth*(.35+.65*erosion);
    relief += (.022*layer-.059*cut)*(.25+.75*(1-Math.abs(dy)));
    y += .087*x - cut*.019;
    joint = cut;
    shoulder = (layer*.5+.5)*.5;
  } else {
    const tip = smooth(-.45,.7,x);
    y = y*(1-.70*tip) - tip*.20 + z*.18;
    x += .25*y;
    relief += .065*coarse+ .039*fine - .107*fissure*jointDepth;
    joint = fissure*.62*jointDepth;
    shoulder = lip*.30;
  }
  const xx=x+d[0]*relief, zz=z+d[2]*relief;
  return {point:[xx*cos+zz*sin,y+d[1]*relief,-xx*sin+zz*cos],joint,shoulder,
    edge:smooth(.1,.6,1-Math.max(...d.map(Math.abs)))};
}

// Cubemap face frames are right handed. Integer cube coordinates weld each
// edge and corner before projection so normals and surface masks are continuous.
const frames = [
  [[ 1, 0, 0], [0,  0, -1], [0, 1,  0]],
  [[-1, 0, 0], [0,  0,  1], [0, 1,  0]],
  [[ 0, 1, 0], [1,  0,  0], [0, 0, -1]],
  [[ 0,-1, 0], [1,  0,  0], [0, 0,  1]],
  [[ 0, 0, 1], [1,  0,  0], [0, 1,  0]],
  [[ 0, 0,-1], [-1, 0,  0], [0, 1,  0]],
];

export function surfaceVectors(positions, indices) {
  const normals = new Float32Array(positions.length);
  const laplacian = new Float32Array(positions.length);
  const edgeEnergy = new Float32Array(positions.length / 3);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const abX = positions[b] - positions[a], abY = positions[b + 1] - positions[a + 1], abZ = positions[b + 2] - positions[a + 2];
    const acX = positions[c] - positions[a], acY = positions[c + 1] - positions[a + 1], acZ = positions[c + 2] - positions[a + 2];
    const nx = abY * acZ - abZ * acY, ny = abZ * acX - abX * acZ, nz = abX * acY - abY * acX;
    for (let corner = 0; corner < 3; corner++) {
      const here = indices[t + corner];
      const next = indices[t + (corner + 1) % 3];
      const i = here * 3, j = next * 3;
      const dx = positions[j] - positions[i], dy = positions[j + 1] - positions[i + 1], dz = positions[j + 2] - positions[i + 2];
      const energy = dx * dx + dy * dy + dz * dz;
      edgeEnergy[here] += energy;
      edgeEnergy[next] += energy;
      laplacian[i] += dx;
      laplacian[i + 1] += dy;
      laplacian[i + 2] += dz;
      laplacian[j] -= dx;
      laplacian[j + 1] -= dy;
      laplacian[j + 2] -= dz;
      normals[i] += nx;
      normals[i + 1] += ny;
      normals[i + 2] += nz;
    }
  }
  const curvature = new Float32Array(positions.length / 3);
  for (let i = 0; i < positions.length; i += 3) {
    const n = norm(normals[i], normals[i + 1], normals[i + 2]);
    normals.set(n, i);
    // Sign is positive on convex edges and negative in hollows. Normalize the
    // projected neighbor displacement by squared edge length, then compress.
    const bend = -(n[0] * laplacian[i] + n[1] * laplacian[i + 1] + n[2] * laplacian[i + 2]) / edgeEnergy[i / 3];
    curvature[i / 3] = limit(bend * 0.55, -1, 1);
  }
  return {normals, curvature};
}

function sampledRockGeometry(options) {
  const params = {
    seed: parameter(options.seed, 'seed', 0, 4294967295, true),
    resolution: parameter(options.resolution, 'resolution', 8, 96, true),
    rounding: parameter(options.rounding, 'rounding'),
    jointDepth: parameter(options.jointDepth, 'jointDepth'),
  };
  const shape = options.shape ?? 'boulder';
  if (!Object.hasOwn(ROCK_SHAPES, shape)) throw new RangeError('Unknown rock shape recipe');
  if (shape !== 'boulder') {
    params.shape = shape;
    params.size = parameter(options.size ?? ROCK_SHAPES[shape].size, 'size', .08, 16);
    params.rounding = parameter(options.rounding ?? ROCK_SHAPES[shape].rounding, 'rounding');
    params.jointDepth = parameter(options.jointDepth ?? ROCK_SHAPES[shape].jointDepth, 'jointDepth');
  }
  const n = params.resolution;
  const vertexCount = 6 * n * n + 2;
  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(36 * n * n);
  const joint = new Float32Array(vertexCount);
  const shoulder = new Float32Array(vertexCount);
  const edge = new Float32Array(vertexCount);
  const welded = new Map();
  const structure = params.shape ? null : makeStructure(params.seed);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let vertex = 0, triangle = 0;
  const stride = 2 * n + 1;
  for (const [normal, u, v] of frames) {
    const grid = new Uint16Array((n + 1) * (n + 1));
    for (let row = 0; row <= n; row++) {
      for (let col = 0; col <= n; col++) {
        const cube = normal.map((part, axis) => part * n + u[axis] * (2 * col - n) + v[axis] * (2 * row - n));
        const key = (cube[0] + n) * stride * stride + (cube[1] + n) * stride + cube[2] + n;
        if (!welded.has(key)) {
          welded.set(key, vertex);
          const form = params.shape ? shapedPoint(norm(...cube), params) : boulderPoint(norm(...cube), structure, params);
          positions.set(form.point, vertex * 3);
          for (let axis = 0; axis < 3; axis++) {
            const actual = positions[vertex * 3 + axis];
            min[axis] = Math.min(min[axis], actual);
            max[axis] = Math.max(max[axis], actual);
          }
          joint[vertex] = form.joint;
          shoulder[vertex] = form.shoulder;
          edge[vertex] = form.edge;
          vertex++;
        }
        grid[row * (n + 1) + col] = welded.get(key);
      }
    }
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const k = row * (n + 1) + col;
        const a = grid[k], b = grid[k + 1], c = grid[k + n + 1], d = grid[k + n + 2];
        indices.set((col + row) % 2 ? [a, b, c, b, d, c] : [a, b, d, a, d, c], triangle);
        triangle += 6;
      }
    }
  }
  const ground = mix(min[1], max[1], params.shape === 'cobble' ? .075 : .105);
  if (params.shape) {
    // Size refers to the longest axis of the final resting mesh.
    const factor = params.size / Math.max(max[0]-min[0],max[1]-ground,max[2]-min[2]);
    min.fill(Infinity);max.fill(-Infinity);
    for(let i=0;i<positions.length;i+=3) for(let j=0;j<3;j++) {
      positions[i+j] = j===1 ? Math.max(0,(positions[i+j]-ground)*factor) : positions[i+j]*factor;
      min[j]=Math.min(min[j],positions[i+j]);max[j]=Math.max(max[j],positions[i+j]);
    }
  }
  const contact = {min: [Infinity, Infinity], max: [-Infinity, -Infinity]};
  for (let i = 0; i < positions.length; i += 3) {
    if (!params.shape) positions[i + 1] = Math.max(0, positions[i + 1] - ground);
    if (positions[i + 1] !== 0) continue;
    for (const [axis, value] of [positions[i], positions[i + 2]].entries()) {
      contact.min[axis] = Math.min(contact.min[axis], value);
      contact.max[axis] = Math.max(contact.max[axis], value);
    }
  }
  min[1] = 0;
  if (!params.shape) max[1] = Math.fround(max[1] - ground);
  const {normals, curvature} = surfaceVectors(positions, indices);
  return {
    version: ROCK_VERSION, params, positions, normals, indices,
    fields: {joint, shoulder, edge, curvature}, bounds: {min, max}, contact,
  };
}

export function subdivideSupport(base) {
  const baseCount = base.positions.length / 3;
  // Each edge is shared by two triangles on the closed base mesh.
  const count = baseCount + base.indices.length / 2;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const indices = new Uint16Array(base.indices.length * 4);
  const fields = Object.fromEntries(Object.keys(base.fields).map(key => [key, new Float32Array(count)]));
  const samples = Object.entries(base.fields).map(([key, source]) => [source, fields[key]]);
  positions.set(base.positions);
  normals.set(base.normals);
  for (const [source, target] of samples) target.set(source);
  const edges = new Map();
  let next = baseCount;
  function midpoint(a, b) {
    const key = Math.min(a, b) * baseCount + Math.max(a, b);
    if (edges.has(key)) return edges.get(key);
    const vertex = next++;
    edges.set(key, vertex);
    for (let j = 0; j < 3; j++) positions[vertex * 3 + j] = (positions[a * 3 + j] + positions[b * 3 + j]) / 2;
    normals.set(norm(normals[a * 3] + normals[b * 3], normals[a * 3 + 1] + normals[b * 3 + 1],
      normals[a * 3 + 2] + normals[b * 3 + 2]), vertex * 3);
    for (const [source, target] of samples) target[vertex] = (source[a] + source[b]) / 2;
    return vertex;
  }
  for (let t = 0; t < base.indices.length; t += 3) {
    const a = base.indices[t], b = base.indices[t + 1], c = base.indices[t + 2];
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    indices.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], t * 4);
  }
  return {...base, positions, normals, indices, fields,
    params: {...base.params, resolution: SHARED_ROCK_SUPPORT.fine}};
}

/** Build a closed Y-up mesh in nominal metres, with its lowest point at y=0. */
export function generateRockGeometry(options = {}) {
  if (!options.support) return sampledRockGeometry(options);
  const {mode, coarse, fine} = SHARED_ROCK_SUPPORT;
  if (options.support !== mode) throw new RangeError('Unknown rock support recipe');
  const resolution = options.resolution ?? fine;
  if (resolution !== coarse && resolution !== fine) {
    throw new RangeError(`Shared rock support resolution must be ${coarse} or ${fine}`);
  }
  const base = sampledRockGeometry({...options, resolution: coarse});
  // Snap only the shared version to a sub-millimetre binary grid. In this
  // specimen scale every midpoint is then exactly representable in Float32.
  const snap = value => Math.round(value * 2 ** 18) / 2 ** 18;
  for (let i = 0; i < base.positions.length; i++) base.positions[i] = snap(base.positions[i]);
  for (const limits of [base.bounds, base.contact]) {
    limits.min = limits.min.map(snap);
    limits.max = limits.max.map(snap);
  }
  base.params.support = mode;
  return resolution === fine ? subdivideSupport(base) : base;
}

/** Compare the shape recipe used by the interactive preview and its worker. */
export function rockGeometryMatches(geometry, options) {
  return Boolean(geometry) && (geometry.params.support ?? '') === (options.support ?? '')
    && (geometry.params.shape ?? 'boulder') === (options.shape ?? 'boulder')
    && Object.entries(geometry.params).every(([key, value]) => value === options[key]);
}

const linear = (value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const pigment = (r, g, b) => [r, g, b].map(value => linear(value / 255));
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const stoneDark = pigment(69, 75, 74);
const stoneLight = pigment(153, 154, 143);
const seam = pigment(64, 55, 47);
const rind = pigment(153, 124, 93);
const lichenPale = pigment(185, 189, 159);
const lichenOchre = pigment(177, 151, 98);
const lichenMargin = pigment(91, 100, 84);
const mossDark = pigment(45, 59, 29);
const mossTip = pigment(128, 140, 64);
const mossDry = pigment(134, 116, 62);

// Field-photo recipes tune surfaces, never the shared walking support.
export const ROCK_SURFACES = Object.freeze({
  legacy: Object.freeze({label: 'Original surface', note: 'The original workshop study, unchanged.'}),
  'stream-boulder': Object.freeze({label: 'Stream boulder', note: 'Warm broken crusts over wet brown-grey stone; moss tucked into joints.',
    crust: [[141,132,101],[206,201,164],[179,143,76]], moss: [[40,48,22],[126,136,65],[169,156,85]],
    rock: [[57,55,47],[133,125,105]], colony: 4.7, cushions: 5.6, elongation: 1.0, growth: .10, damp: .09, fracture: .18}),
  'lake-edge': Object.freeze({label: 'Lake-edge shoulder', note: 'Scattered ivory colonies on the crown, and olive moss in sheltered pockets.',
    crust: [[111,120,105],[207,209,181],[177,161,111]], moss: [[44,53,31],[128,135,68],[155,136,72]],
    rock: [[58,66,64],[142,147,136]], colony: 6.9, cushions: 4.2, elongation: 1.26, growth: .03, damp: .03, fracture: .18}),
  'silver-mosaic': Object.freeze({label: 'Silver hillside mosaic', note: 'Cool grey-green lichen islands of several sizes, with patches of yellow-green moss.',
    crust: [[115,134,121],[203,218,198],[169,184,155]], moss: [[47,60,32],[129,151,64],[168,151,71]],
    rock: [[49,58,61],[133,143,140]], colony: 7.4, cushions: 5.3, elongation: .96, growth: .16, damp: -.025, fracture: .17}),
  'mossy-crevice': Object.freeze({label: 'Mossy crevice and ledge', note: 'Dark moss seams with bright cushion tips. The flower photo guides placement, not plant identity.',
    crust: [[129,133,113],[197,198,176],[176,161,114]], moss: [[30,55,25],[104,141,51],[170,162,83]],
    rock: [[52,57,56],[138,142,136]], colony: 8.8, cushions: 7.0, elongation: 1.67, growth: -.04, damp: .05, fracture: .42}),
  'exposed-ridge': Object.freeze({label: 'Exposed ridge', note: 'Weathered rock stays dominant. Small charcoal-grey and buff islands break up the faces.',
    crust: [[88,97,91],[169,178,166],[172,150,117]], moss: [[44,50,26],[115,122,68],[143,124,72]],
    rock: [[50,54,57],[126,129,126]], colony: 9.8, cushions: 6.4, elongation: 1.52, growth: -.32, damp: -.20, fracture: .16}),
});
export const ROCK_SURFACE_DEFAULTS = Object.freeze({surfaceStyle:'legacy', lichenSize:.5, mossSize:.5, lichenCover:.5, mossCover:.5});

function ecologyParameter(options, key) {
  const value = options[key] ?? ROCK_SURFACE_DEFAULTS[key];
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError(key + ' must be between 0 and 1');
  return value;
}

// Jittered 3D nuclei with a wider radius distribution than gradient noise.
// Search nearby cells in object space, so islands cross faces without UV seams.
function colonyDistance(p, frequency, seed, elongation) {
  const x = p[0] * frequency, y = p[1] * frequency / elongation, z = p[2] * frequency;
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let nearest = 100;
  for (let i = ix-1; i <= ix+1; i++) for (let j = iy-1; j <= iy+1; j++) for (let k = iz-1; k <= iz+1; k++) {
    const a = x-i-.5-(lattice(i,j,k,seed)-.5)*.74;
    const b = y-j-.5-(lattice(i,j,k,seed+11)-.5)*.74;
    const c = z-k-.5-(lattice(i,j,k,seed+23)-.5)*.74;
    const r = .25 + .45*lattice(i,j,k,seed+37)**1.65;
    nearest = Math.min(nearest, (a*a+b*b+c*c)/(r*r));
  }
  return Math.sqrt(nearest);
}

/** Paint a new surface on an existing mesh. Changing ecology preserves geometry. */
export function growRockSurface(geometry, options = {}) {
  const params = {
    dampness: parameter(options.dampness, 'dampness'),
    exposure: parameter(options.exposure, 'exposure'),
  };
  const style = options.surfaceStyle ?? ROCK_SURFACE_DEFAULTS.surfaceStyle;
  if (!Object.hasOwn(ROCK_SURFACES, style)) throw new RangeError('Unknown rock surface recipe');
  const recipe = ROCK_SURFACES[style];
  const layered = style !== 'legacy';
  if (layered) {
    params.surfaceStyle = style;
    for (const key of ['lichenSize', 'mossSize', 'lichenCover', 'mossCover']) params[key] = ecologyParameter(options, key);
  }
  const palette = layered ? Object.fromEntries(['crust', 'moss', 'rock'].map(key => [
    key, recipe[key].map(color => pigment(...color))
  ])) : null;
  const lichenFreq = layered ? recipe.colony * 2 ** (1.9 * (.5 - params.lichenSize)) : 0;
  const mossFreq = layered ? recipe.cushions * 2 ** (1.9 * (.5 - params.mossSize)) : 0;
  const {positions, normals, params: {seed}, bounds, fields} = geometry;
  const shape = geometry.params.shape;
  const normalized = shape ? 2.2/geometry.params.size : 1;
  const lithology = shape ? {
    cobble: [[49,57,60],[127,139,144]], moraine: [[64,67,67],[157,153,137]],
    crag: [[44,51,59],[123,134,138]], tuff: [[91,76,61],[177,151,122]],
    scree: [[51,54,56],[135,135,128]],
  }[shape].map(c => pigment(...c)) : null;
  const shelterDirection = makeStructure(seed).shelter;
  const bare = new Float32Array(positions.length);
  const surface = new Float32Array(positions.length);
  const count = positions.length / 3;
  const moisture = new Float32Array(count), exposure = new Float32Array(count);
  const lichen = new Float32Array(count), moss = new Float32Array(count);
  let lichenWeight = 0, mossWeight = 0, area = 0;
  for (let v = 0; v < count; v++) {
    const i = v * 3;
    const height = positions[i + 1] / bounds.max[1];
    const p = [positions[i], positions[i + 1] - bounds.max[1] * 0.5, positions[i + 2]].map(value=>value*normalized);
    const n = normals.subarray(i, i + 3);
    const joint = fields.joint[v], shoulder = fields.shoulder[v], bend = fields.curvature[v];
    const crevice = limit(0.98 * joint + 0.49 * smooth(0.08, 0.64, -bend));
    const up = Math.max(0, n[1]);
    const lee = (dot(n, shelterDirection) + 1) * 0.5;
    const runoff = sample([p[0], p[1] * 0.34, p[2]], 3.3, seed + 103);
    exposure[v] = limit(0.17 + params.exposure * 0.44 + up * 0.31 + height * 0.21 - lee * 0.29 - crevice * 0.21);
    moisture[v] = limit(0.05 + params.dampness * 0.46 + (1 - height) * 0.29 + lee * 0.15
      + crevice * 0.51 + runoff * 0.16 - exposure[v] * 0.26);
    const mineral = sample(p, 3.2, seed + 107), grain = sample(p, 29.8, seed + 109);
    const plume = sample([p[0] * 0.6 - p[1] * 0.37, p[1] * 2.9, p[2] * 0.7], 5.6, seed + 111);
    let rock = blend(stoneDark, stoneLight, limit(0.32 + 0.33 * mineral + 0.25 * plume + 0.32 * grain - 0.16 * moisture[v]));
    rock = blend(rock, rind, shoulder * (0.34 + 0.35 * plume));
    rock = blend(rock, seam, crevice * (0.35 + 0.46 * mineral));
    if (layered) {
      const veins = smooth(.45,.73, .78*plume+.22*grain);
      const grit = sample(p, 57, seed+229);
      rock = blend(palette.rock[0], palette.rock[1],
        limit(.18+.42*mineral+.25*veins+.19*grain+.14*grit-.26*moisture[v]-.22*crevice));
      rock = blend(rock, rind, shoulder*(.12+.19*veins));
    }
    if (lithology) {
      const bands = shape === 'tuff'
        ? .21*Math.cos((p[1]+p[0]*.12+p[2]*.14)*48+(mineral-.5)*2.4)
        : .09*plume;
      const mineralPaint = blend(lithology[0],lithology[1],limit(.16+.48*mineral+.32*grain+bands-.20*crevice));
      rock = blend(rock,mineralPaint,shape==='tuff'?.76:.52);
    }
    bare.set(rock, i);

    const colonyWarp = sample(p, 4.2, seed + 115) - 0.5;
    const habitat = [p[0] + colonyWarp * 0.28, p[1] + colonyWarp * 0.17, p[2] - colonyWarp * 0.2];
    if (layered) {
      const grainFine = sample(p, 51, seed+173);
      const breakup = sample(habitat, lichenFreq*2.75, seed+175);
      const broad = colonyDistance(habitat, lichenFreq, seed+181, recipe.elongation);
      const small = colonyDistance(habitat, lichenFreq*2.15, seed+193, 1.0);
      const vulnerability = .18*exposure[v] + .10*Math.max(0,bend) - .19*crevice;
      const favor = recipe.growth + vulnerability + (params.lichenCover-.5)*.8;
      const main = broad + (breakup-.5)*.50 + (grainFine-.5)*.17;
      const satellite = small + .38 + (breakup-.5)*.58;
      const outline = Math.min(main,satellite);
      const edge = .95 + favor;
      // Colonies break across exposed mineral ridges and merge on quieter faces.
      const weathering = smooth(.28, .72, mineral * .65 + plume * .35);
      const rimDistance = outline - edge + .24 * (weathering - .5);
      const crust = params.lichenCover === 0 ? 0 : 1 - smooth(-.10, .055, rimDistance);
      lichen[v] = crust;
      const islandTone = sample(habitat, lichenFreq*.59, seed+211);
      const warm = smooth(.40,.76,islandTone+.16*exposure[v]);
      const cortex = blend(palette.crust[0], blend(palette.crust[1],palette.crust[2],warm),
        limit(.48+.37*breakup+.27*grainFine-.25*smooth(.65,1.06,outline)));
      // A thin pale growing rim sits over the darker, weathered centre.
      const rim = smooth(-.35, -.11, rimDistance) * (1 - smooth(-.11, .02, rimDistance));
      const crustPaint = blend(cortex, palette.crust[1], rim * .58);
      const shelves = smooth(.15,.55,up) * (1-smooth(.77,.99,height));
      const cushion = sample([habitat[0] / recipe.elongation, habitat[1] * recipe.elongation, habitat[2]], mossFreq, seed+223);
      const lobes = sample(habitat, mossFreq*2.55, seed+233);
      const fibers = sample(p, mossFreq*8.0, seed+239);
      const habitatBias = moisture[v]*.60 + crevice*recipe.fracture + shelves*.20 - exposure[v]*.12;
      const mossPotential = habitatBias + .32*cushion + .17*lobes + recipe.damp + (params.mossCover-.5)*.69;
      const mat = params.mossCover === 0 ? 0 : smooth(.55,.77,mossPotential)*smooth(.055,.17,height);
      moss[v] = mat;
      const mossTipTint = blend(palette.moss[1],palette.moss[2],smooth(.19,.81,exposure[v]-moisture[v]*.22));
      const tuft = blend(palette.moss[0],mossTipTint,
        limit(.02 + .28*lobes + .25*fibers + .12*up + .36*smooth(.58,.83,cushion) - .16*crevice));
      surface.set(blend(blend(rock,crustPaint,crust*.96),tuft,mat*.98),i);
      continue;
    }
    const lichenLarge = sample(habitat, 4.0, seed + 117);
    const lichenIslands = sample(habitat, 11.4, seed + 119);
    const lichPotential = lichenLarge * 0.57 + lichenIslands * 0.33 + grain * 0.10
      + exposure[v] * 0.18 + Math.max(0, bend) * 0.09
      - Math.abs(0.51 - moisture[v]) * 0.29 - crevice * 0.28;
    const crust = smooth(0.61, 0.75, lichPotential) * (0.70 + 0.30 * grain);
    lichen[v] = crust;

    const cushions = sample(habitat, 5.0, seed + 123);
    const hairs = sample(p, 40, seed + 125);
    const shelf = smooth(0.12, 0.46, up) * (1 - smooth(0.73, 0.95, height));
    const mossPotential = moisture[v] * 0.64 + cushions * 0.33 + hairs * 0.10
      + 0.17 * shelf + 0.10 * crevice - 0.11 * exposure[v];
    const mat = smooth(0.49, 0.72, mossPotential) * smooth(0.07, 0.20, height);
    moss[v] = mat;

    const ochre = smooth(0.61, 0.83, sample(habitat, 6.4, seed + 121) + 0.14 * exposure[v]);
    const crustBody = mix(0.58, 0.99, smooth(0.3, 0.72, lichenIslands * 0.53 + grain * 0.47));
    const skin = blend(lichenMargin, blend(lichenPale, lichenOchre, ochre), crustBody);
    const mossHigh = blend(mossTip, mossDry, smooth(0.25, 0.78, exposure[v]));
    const tuft = blend(mossDark, mossHigh, limit(cushions * 0.34 + hairs * 0.57 + up * 0.25));
    surface.set(blend(blend(rock, skin, crust), tuft, mat * 0.98), i);
  }
  // Area-weighted mask strength, sampled by centroid interpolation. This
  // avoids overstating the contribution of densely tessellated corners.
  const {indices} = geometry;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const abX = positions[b * 3] - positions[a * 3], abY = positions[b * 3 + 1] - positions[a * 3 + 1], abZ = positions[b * 3 + 2] - positions[a * 3 + 2];
    const acX = positions[c * 3] - positions[a * 3], acY = positions[c * 3 + 1] - positions[a * 3 + 1], acZ = positions[c * 3 + 2] - positions[a * 3 + 2];
    const weight = Math.hypot(abY * acZ - abZ * acY, abZ * acX - abX * acZ, abX * acY - abY * acX) / 2;
    lichenWeight += weight * ((lichen[a] * (1 - moss[a]) + lichen[b] * (1 - moss[b]) + lichen[c] * (1 - moss[c])) / 3);
    mossWeight += weight * ((moss[a] + moss[b] + moss[c]) / 3);
    area += weight;
  }
  return {
    params, bare, surface, fields: {moisture, exposure, lichen, moss},
    metrics: {area, lichenMean: lichenWeight / area, mossMean: mossWeight / area},
  };
}

/** Generate both stages, or invoke the two functions above independently. */
export function generateRock(options = {}) {
  const geometry = generateRockGeometry(options);
  return {geometry, ecology: growRockSurface(geometry, options)};
}

const clay = pigment(140, 142, 131);
const maskDark = pigment(35, 47, 45);
const maskBright = pigment(235, 224, 156);
const hollow = pigment(53, 151, 164);
const convex = pigment(228, 151, 88);

/** RGB linear-sRGB attribute for the supplied stage or diagnostic. */
export function rockColors(rock, mode) {
  if (mode === 'bare' || mode === 'surface') return rock.ecology[mode];
  const {geometry, ecology} = rock;
  const field = Object.hasOwn(geometry.fields, mode) ? geometry.fields[mode]
    : Object.hasOwn(ecology.fields, mode) ? ecology.fields[mode] : undefined;
  if (mode !== 'shape' && !field) throw new RangeError(`Unknown rock view: ${mode}`);
  const colors = new Float32Array(geometry.positions.length);
  for (let i = 0; i < colors.length / 3; i++) {
    let color = clay;
    if (mode === 'curvature') color = blend(maskDark, field[i] < 0 ? hollow : convex, Math.abs(field[i]));
    else if (field) color = blend(maskDark, maskBright, field[i]);
    colors.set(color, i * 3);
  }
  return colors;
}
