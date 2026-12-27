import * as THREE from '../vendor/three.module.js';
import { shadeStreamBanks } from './meadow-bank.js';

const ROCKINESS = { dirt: .29, gravel: .68, rock: .91 };
const TREAD_LIFT = .025;
const TREAD_END = 1680;

function trailMaterial(banks, fitted) {
  const material = new THREE.MeshStandardMaterial({ roughness: .97, alphaTest: .24, alphaToCoverage: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const bankVaryings=banks ? 'varying vec3 vGroundWorld; varying float vUpright;\n' : '';
  material.customProgramCacheKey=()=>`cajas-tread-${!!banks}-${fitted}`;
  material.onBeforeCompile = shader => {
    shader.vertexShader = bankVaryings+`attribute vec3 tread;
      varying vec3 vTread;
      varying vec2 vTrailWorld;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vTread = tread;
      vTrailWorld = position.xz;
      ${banks ? `
        vGroundWorld = position - vec3(0.,${fitted ? '0.' : TREAD_LIFT},0.);
        vUpright = abs(normal.y);
      ` : ''}
    `);
    shader.fragmentShader = bankVaryings+`varying vec3 vTread;
      ${banks ? 'uniform sampler2D uStone;' : ''}
      varying vec2 vTrailWorld;
      float trailHash(vec2 p) { return fract(sin(dot(p, vec2(121.7, 359.1))) * 43758.5453); }
      float trailNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(trailHash(i), trailHash(i+vec2(1,0)), f.x),
          mix(trailHash(i+vec2(0,1)), trailHash(i+vec2(1,1)), f.x), f.y);
      }\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // Fade the narrow tread before it shimmers on distant slopes.
      // The optional route guides have their own material and remain visible.
      float treadRange=length(vViewPosition);
      if(treadRange>${TREAD_END}.)discard;
      diffuseColor.a*=1.-smoothstep(590.,${TREAD_END}.,treadRange);
      ${fitted ? `
        // At walking distance the terrain itself carries the worn tread.
        float farPath=smoothstep(61.,93.,length(vViewPosition));
        if(farPath<=0.) discard;
        diffuseColor.a*=farPath;
      ` : ''}
      float wornEdge = .58 + .34 * trailNoise(vTrailWorld * 2.2);
      ${banks ? `
        // The draped tread stands above the ground. Feather it out on the
        // wet toe and across exposed walls, but keep the dry path legible.
        vec4 toe=bankSample(vGroundWorld);
        float wall=1.-smoothstep(.55,.88,vUpright);
        float wear=1.-smoothstep(.05,.65,toe.x+.58*max(0.,toe.y));
        diffuseColor.a*=1.-toe.w*max(wall,wear);
      ` : ''}
      float across = abs(vTread.x);
      diffuseColor.a *= 1.0 - smoothstep(wornEdge, 1.0, across);
      float rockiness = vTread.y;
      float broad = trailNoise(vTrailWorld * .45);
      float grain = trailNoise(vTrailWorld * 9.0);
      vec3 soil = mix(vec3(.17,.116,.067), vec3(.25,.187,.114), broad) * (.78 + grain * .38);
      vec2 p = vTrailWorld * mix(11.5, 4.2, rockiness);
      vec2 warp = vec2(trailNoise(vTrailWorld*3.9+15.0), trailNoise(vTrailWorld*4.2-17.0)) - .5;
      p += warp * 1.1;
      vec2 tile = floor(p);
      float rock = trailHash(tile);
      vec2 centre = vec2(trailHash(tile+19.0), trailHash(tile+39.0)) * .54 + .23;
      vec2 q = (fract(p) - centre) * vec2(mix(.78,1.22,rock), 1.15);
      float angular = max(abs(q.y), abs(q.x) * .83 + abs(q.y) * .39);
      float size = mix(.055,.32,pow(trailHash(tile+53.0), 1.5)) * mix(.82,1.22,rockiness);
      float sharpness = 1.0 - smoothstep(.28, 1.0, length(fwidth(p)));
      float stone = (1.0 - smoothstep(size*.66, size, angular)) * step(.75-rockiness*.47+.23*(broad-.5), rock);
      float relief = .82 + .55 * smoothstep(-size, size, q.y-q.x*.7);
      vec3 gravel = mix(vec3(.19,.18,.16), vec3(.34,.31,.25), rock) * relief;
      soil = mix(soil, gravel, stone*sharpness + (1.0-sharpness)*rockiness*.29);
      float rut = 1.0 - smoothstep(.02, .22, abs(across-.47));
      soil *= 1.0 - .17 * rut * vTread.z;
      ${fitted ? `
        diffuseColor.rgb*=soil*(.63+.41*broad);
        diffuseColor.a*=1.-.44*smoothstep(.22,.97,across);
      ` : 'diffuseColor.rgb *= soil;'}
    `);
    if(banks)shadeStreamBanks(shader,banks.uniforms);
  };
  return material;
}

function cross(a, b, x, y) {
  return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
}

// Clip the tread in grid coordinates and keep its across-trail coordinate at every cut.
function clipEdge(polygon, a, b) {
  if (!polygon.length) return polygon;
  const result = [];
  let from = polygon.at(-1), d0 = cross(a, b, from[0], from[1]);
  for (const to of polygon) {
    const d1 = cross(a, b, to[0], to[1]);
    if ((d0 >= 0) !== (d1 >= 0)) {
      const t = d0 / (d0 - d1);
      result.push([from[0]+(to[0]-from[0])*t, from[1]+(to[1]-from[1])*t, from[2]+(to[2]-from[2])*t]);
    }
    if (d1 >= 0) result.push(to);
    from = to; d0 = d1;
  }
  return result;
}

function crossSection(points, i, halfWidth) {
  const point = points[i];
  const [px, py] = points[Math.max(0, i - 1)], [nx, ny] = points[Math.min(points.length - 1, i + 1)];
  const [x, y] = point;
  const before = Math.hypot(x - px, y - py), after = Math.hypot(nx - x, ny - y);
  const ux = before ? -(y - py) / before : 0, uy = before ? (x - px) / before : 0;
  const vx = after ? -(ny - y) / after : 0, vy = after ? (nx - x) / after : 0;
  const scale = halfWidth / Math.max(.65, 1 + ux * vx + uy * vy);
  return [[x - (ux + vx) * scale, y - (uy + vy) * scale, -1],
    [x + (ux + vx) * scale, y + (uy + vy) * scale, 1]];
}

export function makeTrailFootprint(groups, margin = 0) {
  const tileSize = 24,
    tiles = new Map();
  const tileAt = value => Math.floor(value / tileSize);
  const key = (x, z) => `${x},${z}`;
  for (const { lines, width, surface } of groups) {
    const reach = width / 2 + 0.27 + margin;
    for (const line of lines)
      for (let i = 1; i < line.length; i++) {
        const [x, z] = line[i - 1],
          [ex, ez] = line[i];
        const dx = ex - x,
          dz = ez - z,
          lengthSq = dx * dx + dz * dz;
        if (!lengthSq) continue;
        const segment = { x, z, dx, dz, lengthSq, surface, halfWidth: width / 2 + 0.27, reachSq: reach * reach };
        for (let tz = tileAt(Math.min(z, ez) - reach); tz <= tileAt(Math.max(z, ez) + reach); tz++) {
          for (let tx = tileAt(Math.min(x, ex) - reach); tx <= tileAt(Math.max(x, ex) + reach); tx++) {
            const id = key(tx, tz);
            if (!tiles.has(id)) tiles.set(id, []);
            tiles.get(id).push(segment);
          }
        }
      }
  }
  function distanceSq(x, z, segment) {
    const ux = x - segment.x,
      uz = z - segment.z;
    const t = Math.max(0, Math.min(1, (ux * segment.dx + uz * segment.dz) / segment.lengthSq));
    return (ux - t * segment.dx) ** 2 + (uz - t * segment.dz) ** 2;
  }
  const footprint = (x, z) => {
    const segments = tiles.get(key(tileAt(x), tileAt(z)));
    return segments?.some(s => distanceSq(x, z, s) < s.reachSq) ?? false;
  };
  footprint.materialAt=(x,z)=>{
    const segments=tiles.get(key(tileAt(x),tileAt(z)));
    return segments?.find(s=>distanceSq(x,z,s)<s.reachSq)?.surface;
  };
  // The same indexed segments can taper an adjoining rock surface to the
  // edge of the tread. Beyond the search margin the clearance is unbounded.
  footprint.clearance = (x, z) => {
    const segments = tiles.get(key(tileAt(x), tileAt(z)));
    let distance = Infinity;
    for (const segment of segments ?? [])
      distance = Math.min(distance, Math.sqrt(distanceSq(x, z, segment)) - segment.halfWidth);
    return distance;
  };
  return footprint;
}

export function makeTrailSurface(groups, world) {
  const { nx, ny, cell } = world.meta, positions = [], normals = [], tread = [];
  const fitted = !!world.groundFit?.trails;
  const lift = fitted ? 0 : TREAD_LIFT;
  const material = trailMaterial(world.streamBanks, fitted);
  world.lightTrails?.(material);

  function addFace(quad, a, b, c, rockiness, ruts) {
    const area = cross(a, b, c[0], c[1]);
    if (area < 1e-12) return;
    const patch = clipEdge(clipEdge(clipEdge(quad, a, b), b, c), c, a);
    if (patch.length < 3) return;
    const normal = new THREE.Vector3((b[0]-a[0])*cell, b[2]-a[2], (a[1]-b[1])*cell)
      .cross(new THREE.Vector3((c[0]-a[0])*cell, c[2]-a[2], (a[1]-c[1])*cell)).normalize();
    for (let i = 1; i + 1 < patch.length; i++) {
      if (cross(patch[0], patch[i], patch[i+1][0], patch[i+1][1]) < 1e-12) continue;
      for (const [x, y, across] of [patch[0], patch[i], patch[i+1]]) {
        const u = cross(b,c,x,y) / area, v = cross(c,a,x,y) / area;
        const height = u * a[2] + v * b[2] + (1-u-v) * c[2];
        positions.push(x * cell - (world.width/2-(world.centerX??0)), height - world.baseElevation + lift, world.depth / 2 - y * cell);
        normals.push(normal.x, normal.y, normal.z);
        tread.push(across, rockiness, ruts);
      }
    }
  }

  function drape(quad, rockiness, ruts) {
    const xs = quad.map(p=>p[0]), ys = quad.map(p=>p[1]);
    const minX = Math.max(0, Math.floor(Math.min(...xs))), maxX = Math.min(nx - 2, Math.floor(Math.max(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys))), maxY = Math.min(ny - 2, Math.floor(Math.max(...ys)));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      for (const side of [0, 1]) {
        const shore = world.terrainPatch(x, y, side);
        if (shore) {
          const { land } = shore;
          for (let i = 0; i < land.length; i += 9) {
            addFace(quad, land.slice(i, i+3), land.slice(i+3, i+6), land.slice(i+6, i+9), rockiness, ruts);
          }
        } else {
          const corners = side === 0 ? [[x,y],[x+1,y],[x,y+1]] : [[x+1,y],[x+1,y+1],[x,y+1]];
          const [a,b,c] = corners.map(([gx,gy]) => [gx, gy, world.terrainElevation(gx,gy)]);
          addFace(quad, a, b, c, rockiness, ruts);
        }
      }
    }
  }

  for (const { lines, width, surface } of groups) {
    const halfWidth = width / (2 * cell), rockiness = ROCKINESS[surface];
    const ruts = Number(width >= 2.5);
    for (const line of lines) {
      const points = [];
      for (const [x,z] of line) {
        const gx = (x + (world.width/2-(world.centerX??0))) / cell, gy = (world.depth / 2 - z) / cell;
        const last = points.at(-1);
        if (!last || Math.hypot(gx - last[0], gy - last[1]) > 1e-6) points.push([gx, gy]);
      }
      if (points.length < 2) continue;
      let [right, left] = crossSection(points, 0, halfWidth);
      for (let i = 1; i < points.length; i++) {
        const [nextRight, nextLeft] = crossSection(points, i, halfWidth);
        // Limit each clipping pass to the grid cells along the narrow tread.
        const length = Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]);
        const steps = Math.ceil(length * 2);
        let r = right, l = left;
        for (let step = 1; step <= steps; step++) {
          const t = step / steps;
          const nr = [right[0]+(nextRight[0]-right[0])*t, right[1]+(nextRight[1]-right[1])*t, -1];
          const nl = [left[0]+(nextLeft[0]-left[0])*t, left[1]+(nextLeft[1]-left[1])*t, 1];
          drape([r, nr, nl, l], rockiness, ruts);
          r = nr; l = nl;
        }
        left = nextLeft; right = nextRight;
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('tread', new THREE.Float32BufferAttribute(tread, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow=true;
  mesh.name = 'Dirt and rock trail surface';
  mesh.renderOrder = 2;
  world.trackSurface?.(mesh,TREAD_END);
  return mesh;
}
