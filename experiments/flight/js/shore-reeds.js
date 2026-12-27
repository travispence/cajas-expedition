import { addBrushContact } from './brush-contact.js';
import {plantWind} from './landscape-weather.js';
import * as THREE from '../vendor/three.module.js';
import { freezeStatic, shareGeometry } from './alpine-light.js';

const tileSize = 320;
const bufferRadius = 24;
const maxNearClumps = 760;
const rootFootprint = [[.30, 0], [-.30, 0], [0, .30], [0, -.30],
  [.21, .21], [-.21, .21], [.21, -.21], [-.21, -.21]];
const qualityRanges = {
  low: [52, 1050],
  medium: [66, 1550],
  high: [80, 2100],
};
const TAU = Math.PI * 2;

function randomFor(seed) {
  let state = (seed | 0) || 104729;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/** Stable, water-checked clump positions for both renderers and both detail levels. */
export function createReedSites(sampleWaterLevel) {
  const cache = new WeakMap();
  return patch => {
    if (cache.has(patch)) return cache.get(patch);
    const random = randomFor(patch.seed);
    const count = Math.round(Math.min(35, Math.max(3,
      Math.PI * patch.halfLength * patch.halfWidth * (.29 + .72 * patch.density))));
    const phase = TAU * random();
    const shoreAngle = Math.atan2(-patch.uz, patch.ux);
    const sites = [];
    for (let i = 0; i < count; i++) {
      // An irregular spiral keeps gaps and smaller outlying clumps inside the patch.
      const r = .93 * Math.sqrt((i + .53) / count);
      const angle = phase + i * 2.399963 + (random() - .5) * .45;
      const along = Math.cos(angle) * r * patch.halfLength;
      const across = Math.sin(angle) * r * patch.halfWidth;
      const x = patch.x + patch.ux * along - patch.uz * across;
      const z = patch.z + patch.uz * along + patch.ux * across;
      const water = sampleWaterLevel(x, z);
      if (!Number.isFinite(water) || Math.abs(water - patch.y) > .08 ||
          rootFootprint.some(([dx, dz]) => !Number.isFinite(sampleWaterLevel(x + dx, z + dz)))) continue;
      // No bathymetry is inferred. Root the illustration just under the wet surface.
      const y = water - .075;
      const height = (.45 + .60 * random() + .19 * patch.density) * (1 - .18 * r);
      sites.push({
        x, y, z, height, turn: shoreAngle + (random() - .5) * 1.25,
        // Coarser crowns overlap chiefly along the shore, within the stand's gaps.
        width: .62 + .47 * patch.density + .33 * random(),
        depth: .32 + .32 * patch.density + .21 * random(),
        colour: random(),
      });
    }
    cache.set(patch, sites);
    return sites;
  };
}

// New emergence is decorative habitat, never a bathymetry measurement.
// A second random stream leaves all original perch and photo anchors intact.
export function createWetlandFringe(level,reedSites){
  const cache=new WeakMap();
  return function fringe(patch){
    if(cache.has(patch))return cache.get(patch);
    const young=[],random=randomFor(patch.seed^0x0c8f612f);
    for(const root of reedSites(patch)){
      const phase=random()*TAU;
      if(random()<.16)continue;
      for(let i=0;i<4;i++){
        const turn=phase+.8*random()+i*.81;
        const lateral=.27+.37*random()+.14*i;
        const x=root.x+Math.sin(turn)*lateral,z=root.z+Math.cos(turn)*lateral;
        const water=level(x,z);
        if(!Number.isFinite(water) || Math.abs(water-patch.y)>.08 ||
          rootFootprint.some(([dx,dz])=>!Number.isFinite(level(x+.8*dx,z+.8*dz))))continue;
        const colour=random();
        young.push({x,y:water-.028,z,turn,colour,height:.19+.27*colour,
          width:.22+.17*random(),depth:.19+.16*random(),rank:1+i+random(),young:true});
      }
    }
    cache.set(patch,young);
    return young;
  };
}

function createGeometry(build) {
  const xyz = [], rgb = [];
  const triangle = (a, b, c, colourA, colourB = colourA, colourC = colourB) => {
    xyz.push(...a, ...b, ...c);
    for (const colour of [colourA, colourB, colourC]) rgb.push(colour.r, colour.g, colour.b);
  };
  build(triangle);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function nearGeometry() {
  const random = randomFor(90841);
  const root = new THREE.Color('#625e40');
  const green = new THREE.Color('#7d8750');
  const straw = new THREE.Color('#b7a56c');
  const seeds = new THREE.Color('#a18650');
  return createGeometry(triangle => {
    for (let stem = 0; stem < 10; stem++) {
      const angle = stem * 2.399963 + random() * .6;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const radius = .215 * Math.sqrt((stem + .6) / 10) * (.70 + .30 * random());
      const height = .48 + .60 * random();
      const lean = .016 + .18 * random() ** 1.2;
      const broad = .005 + .006 * random();
      const colour = green.clone().lerp(straw, random() ** 1.6);
      function stalk(t, side, cross) {
        const span = side * broad * (1 - .80 * t);
        const reach = radius + t * t * lean;
        return [
          dx * reach + span * (cross ? dx : -dz),
          height * t,
          dz * reach + span * (cross ? dz : dx),
        ];
      }
      for (let cross = 0; cross < 2; cross++) {
        const a = stalk(0, -1, cross), b = stalk(0, 1, cross);
        const c = stalk(.59, -1, cross), d = stalk(.59, 1, cross);
        const tip = stalk(1, 0, cross);
        triangle(a, b, c, root, root, colour);
        triangle(b, d, c, root, colour, colour);
        triangle(c, d, tip, colour, colour, straw);
      }
      const t = .32 + .22 * random();
      const foot = stalk(t, 0, false);
      const span = (.059 + random() * .11) * (stem % 2 ? -1 : 1);
      const mid = [foot[0] - dz * span * .5, foot[1] + .11, foot[2] + dx * span * .5];
      const point = [foot[0] - dz * span + dx * .042, foot[1] + .23, foot[2] + dx * span + dz * .042];
      const width = .013 + .009 * random();
      triangle(foot, [mid[0] - dx * width, mid[1], mid[2] - dz * width], point, colour, straw, colour);
      triangle(foot, point, [mid[0] + dx * width, mid[1], mid[2] + dz * width], colour);
      if (stem % 3 !== 0) {
        const base = stalk(.82, 0, false), mid = stalk(.92, 0, false), tip = stalk(1.015, 0, false);
        const width = .011 + .012 * random();
        const a = [mid[0] - dz * width, mid[1], mid[2] + dx * width];
        const b = [mid[0] + dz * width, mid[1] - .03, mid[2] - dx * width];
        triangle(base, a, tip, seeds, straw, seeds);
        triangle(base, tip, b, seeds);
      }
    }
  });
}

function emergentGeometry(){
  const random=randomFor(23784);
  const wet=new THREE.Color('#435437'),stem=new THREE.Color('#799339'),light=new THREE.Color('#ced38a');
  return createGeometry(triangle=>{
    // Folded leaves spread above the surface, with a tuft in the middle.
    for(let j=0;j<9;j++){
      const a=j*2.399963+random()*.45,dx=Math.sin(a),dz=Math.cos(a);
      const r=.085+.15*random(),wide=.016+.022*random();
      const h=j%3===0?.68+.38*random():.15+.14*random();
      const seed=[dx*.028,.015,dz*.028],peak=[dx*r*.48,h*.86,dz*r*.48];
      const tip=[dx*r,h,dz*r];
      for(const side of [-1,1]){
        const edge=[peak[0]+dz*side*wide,h*.57,peak[2]-dx*side*wide];
        triangle(seed,peak,edge,wet,light,stem);
        triangle(peak,tip,edge,light,stem,wet);
      }
    }
  });
}

function farGeometry() {
  const random = randomFor(44179);
  const dark = new THREE.Color('#625e37');
  const reed = new THREE.Color('#7f8950');
  const crest = new THREE.Color('#a5a16a');
  return createGeometry(triangle => {
    // Several uneven inclined facets stay visible from above and retain a soft edge.
    const rim = [], shoulders = [];
    for (let i = 0; i < 6; i++) {
      const angle = i * TAU / 6;
      const radius = .71 + .29 * random();
      const x = radius * Math.cos(angle), z = radius * Math.sin(angle);
      rim.push([x, .07 + .18 * random(), z]);
      shoulders.push([x * .52, .62 + .38 * random(), z * .62]);
    }
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      const crestColour = crest.clone().lerp(reed, random() * .65);
      triangle(rim[i], shoulders[i], rim[next], dark, crestColour, reed);
      triangle(rim[next], shoulders[i], shoulders[next], dark, crestColour, reed);
      triangle(shoulders[i], [.11, .82, -.09], shoulders[next], reed, crest, crestColour);
    }
  });
}

function reedMaterial(uniforms, near, brush) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: near ? THREE.DoubleSide : THREE.FrontSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    if(near) addBrushContact(shader,brush);
    shader.vertexShader = plantWind(shader,uniforms.uReedTime) + 'uniform float uReedTime, uReedNear, uReedFar;\nvarying float vReedDistance;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      bool reedCulled = false;
      #ifdef USE_INSTANCING
        vec3 reedRoot = (modelMatrix * instanceMatrix[3]).xyz;
        vReedDistance = distance(reedRoot, cameraPosition);
        vec4 reedMv = viewMatrix * vec4(reedRoot + vec3(0., .45, 0.), 1.0);
        float reedRad = 2.2;
        reedCulled = (${near ? 'vReedDistance > uReedNear + reedRad' : 'vReedDistance < uReedNear * .70 - reedRad || vReedDistance > uReedFar + reedRad'}) ||
          reedMv.z > reedRad ||
          abs(reedMv.x) * projectionMatrix[0][0] > -reedMv.z + reedRad * (1.0 + projectionMatrix[0][0]) ||
          abs(reedMv.y) * projectionMatrix[1][1] > -reedMv.z + reedRad * (1.0 + projectionMatrix[1][1]);
        ${near ? `if (!reedCulled) {
          float bend = max(0.,transformed.y);
          transformed.xz += bendInWind(reedRoot.xz,uReedTime,windGust(reedRoot.xz,uReedTime))*bend*bend*.11;
          transformed=bendForHiker(transformed,reedRoot,mat3(modelMatrix*instanceMatrix),.82);
        }` : ''}
      #endif
      #include <project_vertex>
      if (reedCulled) { mvPosition.z = 1e6; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
    `);
    shader.fragmentShader = 'varying float vReedDistance;\nuniform float uReedNear, uReedFar;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      ${near ? `if (vReedDistance > uReedNear * .70) {
        float reedNoise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
        if (reedNoise >= 1.0 - smoothstep(uReedNear * .70, uReedNear, vReedDistance)) discard;
      }` : `if (vReedDistance < uReedNear || vReedDistance > uReedFar * .82) {
        float reedNoise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
        if (reedNoise < 1.0 - smoothstep(uReedNear * .70, uReedNear, vReedDistance) ||
            reedNoise >= 1.0 - smoothstep(uReedFar * .82, uReedFar, vReedDistance)) discard;
      }`}
    `);
  };
  material.customProgramCacheKey = () => `cajas-shore-reeds-${near}`;
  return material;
}

/** Resident distant tiles and a single capped detailed mesh around the camera. */
export function createShoreReeds(parent, habitat, sitesFor, wind, light = material => material, brush, {fringe,views,qualityState}={}) {
  function display(mesh,end,travel){
    const visible=views?.add(mesh,{end,travel,layer:'shore'})??mesh;
    parent.add(visible);
    return visible;
  }
  const uniforms = { uReedTime: wind, uWindGain:wind.gain??{value:1}, uReedNear: { value: 52 }, uReedFar: { value: 1450 } };
  const clumps = new Map(), tilesByKey = new Map();
  const tileKey = patch => Math.floor(patch.x / tileSize) + '/' + Math.floor(patch.z / tileSize);
  for (const patch of habitat.patches) {
    const key = tileKey(patch);
    if (!clumps.has(key)) clumps.set(key, []);
    for (const site of sitesFor(patch)) clumps.get(key).push(site);
  }

  const transform = new THREE.Object3D(), colour = new THREE.Color();
  function place(mesh, i, site, near) {
    transform.position.set(site.x, site.y, site.z);
    transform.rotation.y = near ? site.turn + TAU * site.colour : site.turn;
    const spread = .68 + site.colour * .63;
    transform.scale.set(
      near ? spread : site.width, site.height + (near ? 0 : .12), near ? 1.16 - site.colour * .25 : site.depth,
    );
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    const shade = .74 + site.colour * .22;
    colour.setRGB(shade * (1.04 - .13 * site.colour), shade, shade * .82);
    mesh.setColorAt(i, colour);
  }
  const farShape = farGeometry(), farMaterial = light(reedMaterial(uniforms, false)), farTiles = [];
  for (const [key,sites] of clumps) {
    if (!sites.length) continue;
    const mesh = freezeStatic(new THREE.InstancedMesh(shareGeometry(farShape), farMaterial, sites.length));
    mesh.name = 'Distant shoreline reed clumps';
    mesh.visible = false;
    sites.forEach((site, i) => place(mesh, i, site, false));
    mesh.computeBoundingSphere();
    display(mesh,uniforms.uReedFar,26);
    farTiles.push(mesh);
    tilesByKey.set(key,mesh);
  }
  const nearMesh = freezeStatic(new THREE.InstancedMesh(nearGeometry(), light(reedMaterial(uniforms, true, brush)), maxNearClumps));
  nearMesh.name = 'Rooted shoreline reed stems';
  nearMesh.frustumCulled = false;
  nearMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nearMesh.count = 0;
  display(nearMesh,uniforms.uReedNear,3);
  const youngRange={value:49};
  const youngMesh=fringe && freezeStatic(new THREE.InstancedMesh(emergentGeometry(),
    light(reedMaterial({...uniforms,uReedNear:youngRange},true,brush)),1900));
  if(youngMesh){
    youngMesh.count=0;
    youngMesh.name='Aquatic shoots';
    youngMesh.frustumCulled=false;
    youngMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    display(youngMesh,youngRange,3);
  }
  const nearEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const farEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const candidates = [];
  let lastQuality = null, visibleTiles = 0, lastVersion=-1;
  const farCount = farTiles.reduce((sum, tile) => sum + tile.count, 0);

  function update(eye, quality, viewDistance) {
    const [detail,range]=qualityRanges[quality];
    const near=Math.min(100,detail*(qualityState?.lod??1));
    const far=Math.min(range*(qualityState?.reach??1)*(qualityState?.budget??1),viewDistance);
    const changed=quality!==lastQuality || lastVersion!==qualityState?.version;
    const shifted=uniforms.uReedFar.value!==far;
    lastVersion=qualityState?.version;
    youngRange.value=Math.min(near,49*(qualityState?.lod??1));
    lastQuality = quality;
    uniforms.uReedFar.value = far;
    if (changed || shifted || farEye.distanceToSquared(eye) > 72 ** 2) {
      farEye.copy(eye);
      visibleTiles = 0;
      for (const tile of farTiles) {
        tile.visible = tile.boundingSphere.center.distanceTo(eye) < far + tile.boundingSphere.radius + 96;
        if (tile.visible) visibleTiles++;
      }
    }
    if (!changed && nearEye.distanceToSquared(eye) <= 14 ** 2) return;
    nearEye.copy(eye);
    candidates.length = 0;
    if(youngMesh)youngMesh.count=0;
    const density=qualityState?.extra?qualityState.density.shore:0;
    for (const patch of habitat.patchesNear(eye.x, eye.z, near + bufferRadius)) {
      if (Math.abs(patch.y - eye.y) > near + bufferRadius) continue;
      if(youngMesh && density>1){
        for(const site of fringe(patch)){
          if(site.rank>=density || youngMesh.count>=youngMesh.instanceMatrix.count)continue;
          if((site.x-eye.x)**2+(site.y-eye.y)**2+(site.z-eye.z)**2>(youngRange.value+16)**2)continue;
          place(youngMesh,youngMesh.count++,site,true);
        }
      }
      for (const site of sitesFor(patch)) {
        const distance = Math.hypot(site.x - eye.x, site.y - eye.y, site.z - eye.z);
        if (distance <= near + bufferRadius) candidates.push({ site, distance });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    nearMesh.count = Math.min(maxNearClumps, candidates.length);
    // Where the near pool has reached its limit, keep far clumps visible outside
    // the fully represented radius even as the camera moves inside its buffer.
    uniforms.uReedNear.value = Math.max(1, Math.min(near, (candidates[maxNearClumps]?.distance ?? Infinity) - 16));
    for (let i = 0; i < nearMesh.count; i++) place(nearMesh, i, candidates[i].site, true);
    for(const mesh of [nearMesh,youngMesh]){
      if(!mesh?.count)continue;
      for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
        a.clearUpdateRanges();
        a.addUpdateRange(0,mesh.count*a.itemSize);
        a.needsUpdate=true;
      }
    }
  }
  return { update, nearMesh, youngMesh, tileFor:patch=>tilesByKey.get(tileKey(patch)), stats: () => ({ shoots:youngMesh?.count??0, nearClumps: nearMesh.count, farClumps: farCount, farTiles: farTiles.length, visibleTiles }) };
}
