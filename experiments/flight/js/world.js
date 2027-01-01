import { fracturedRidges } from './terrain/fractured-ridges.js';
import { mountainRock } from './terrain/mountain-rock.js';
import { reviewedLedges } from './terrain/reviewed-ledges.js';
import { reviewedOutcrops } from './terrain/outcrops.js';
import { extendTerrain, loadValley, valleySkyline } from './terrain/east.js';
import { hillsideField } from './vegetation/hillside.js';
import { meadowShade } from './vegetation/root-shade.js';
import { createPlantQuality, rootRank, groundKinds } from './vegetation/quality.js';
import { createGroundLayers } from './vegetation/ground.js';
import { habitatCells, createPlantLead, flowerOpenings, meadowInView } from './vegetation/cells.js';
import { addBrushContact, createBrushContact } from './brush-contact.js';
import { createPlantCuts, reach } from './plant-cuts.js';
import { createRockSmash } from './rock-smash.js';
import { sceneryQuality } from './auto-quality.js';
import { createDigging } from './digging.js';
import { expeditionTerrain, makeGround } from './terrain/ground.js';
import { prepareTerrain } from './terrain/detail.js';
import { skyExposure, includeHighGround, terrainLightAtlas, ledgeField, landLightGLSL, sampleLandGLSL, rockBedsGLSL } from './terrain/daylight.js';
import { mountainLight, alpineGLSL, landscapeLight, shareGeometry, freezeStatic, finishOpaqueFrame, playerSun, groundShadeGLSL, DRAW_ORDER } from './alpine-light.js';
import { cloudFogGLSL, createCloudVolume, volumeGLSL, volumeUniforms } from './weather-volume.js';
import { canopyRain } from './canopy-rain.js';
import {createBoughs} from './llaviucu/bough-wind.js';
import { airSample, cloudGLSL, windGLSL, crownWindGLSL, rainRippleGLSL, wetTreadGLSL, fieldTime, windMap } from './landscape-weather.js';
import { createViewBatches, createRidgeCuller, surfaceVisibility, crownRange, crownLimits, crownCount, ledgeVisibility } from './landscape-visibility.js';
import { makeShoreline, meadowCover, eastFace, eastRidge } from './togllacocha.js';
import { mappedStreamReaches, streamWalkViews } from './mapped-stream-reaches.js';
import {crustFinish} from './taller-boulders/growth.js';
import {createLlaviucuBoulders, createStreamBoulders} from './llaviucu-boulders.js';
import {osohuaycuField, osohuaycuBed} from './osohuaycu.js';
import { cutCascadeBed, cutMeadowBank, makeBankFringe, makeStreamBanks, makeShallowsProbe, shadeStreamBanks, bankSampleGLSL } from './meadow-bank.js';
import { ecosystemNames, geologyLabel, loadFieldLandscape, makeStreams, prefetchFieldLandscape, streamBoulderBanks } from './field-landscape.js';
import { createWildFlora } from './wild-flora.js';
import { bindNight, nightShader, nightUniforms } from './night-renderer.js';
import * as THREE from '../vendor/three.module.js';
import {mineralGrain} from './mineral-grain.js';
import {rockForm, sediment, fungusHabitat, barkForms, ledgeForms} from './rock-habitat.js';
import { fieldRockForms, loadFieldProps, seatRock, colonyMatrices } from './field-props.js';
import { guanPerches } from './montane/guan-perch.js';
import { canopyNames, forestBelt, forestTree, infillSprays, jayBoughs } from './montane/trees.js';
import { cushionHabitat } from './montane/wetland.js';
import { loadPolylepis, woodlandDetail } from './polylepis.js';
import { casterDepth, treeCaster } from './tree-shadows.js';
import { observationGrove } from './polylepis-observation.js';
import {herbLayer,herbLayerGLSL,woodFloorLightGLSL} from './vegetation/litter.js';
import {focusGrass,grassLensGLSL,grassPortraitGLSL,tuftFull} from './vegetation/blades.js';
import { closeTree, createGrassBlades, createLandscapePlants, loadPlantArtwork, PLANT, treeHabit, fillTussocks, tuftSprays } from './plant-art.js';
import { BED_DIVISIONS, COVER, COVER_NAMES, GROUND_STYLES, buildHillRelief, streambedSurface, buildSummitCrags, createRockGeometry, createRockSurface, createSurfaceTextures, loadGroundTexture, loadLandCover, loadSceneryManifest, nonVegetated, prefetchScenery, woodlandSuitability } from './scenery.js';
import { makeLakeMargin, lakeEdgeGLSL, lakeSampleGLSL } from './lake-margin.js';
import { createIllincocha } from './illincocha/habitat.js';
import { createValleyForest } from './llaviucu/forest.js';
import { foragerShadeGLSL } from './llaviucu/leaf-bed.js';
import { fernFloor, valleySightline } from './llaviucu/forest-plan.js';
import { createValleyFauna } from './llaviucu/fauna.js';
import { createHeritage } from './llaviucu/heritage.js';
import { lakeId as llaviucuId, stops as valleyStops } from './llaviucu/site.js';
import { understory as illincochaTurf } from './illincocha/site.js';
import { createLakeSurface } from './lake-surface.js';
import { makeReedHabitat, makeShoreHabitat, makeTrailPlantTiles, visitBankSites } from './shore-habitat.js';
import { createReedSites, createShoreReeds, createWetlandFringe } from './shore-reeds.js';
import { fitStormStage } from './hydrology/channel.js';
import { watercourses } from './hydrology/drainage.js';
import { createWetlands, hollowAt } from './hydrology/wetlands.js';
import { mireTrial, appendMats, trialGLSL } from './hydrology/mire-trial.js';
import { mireTurf } from './hydrology/hummocks.js';
import { uprightRoot } from './vegetation/buffers.js';
import { mireNoise, mireGround } from './hydrology/mire-material.js';
import { fitLakeBanks } from './hydrology/banks.js';
import { fitShorelines } from './shoreline.js';
import { decodeBankGrades, decodeShorelines } from './shore-binary.js';
import { buildTerrainChunk } from './terrain-chunks.js';
import { makeTrailFootprint } from './trail-surface.js';

// The terrain remains in metres. Grid rows run south to north; Three's Z runs south.
// Land cover guides the stand pattern. Individual plants use illustrative models.
const BASE = 3000;
const GROUND_ART_RANGE = 240;
const TREE_ART_RANGE = 480;
const ART_BUFFER = 80;
const INFILL_STEP = 32;
const INFILL_BUFFER = 56;
const TUSSOCK_SPACING = 1.75;
const INFILL_TREE_SPACING = 7.5;
const GRASS_BUFFER_RADIUS = 1040;
const GRASS_LOOKAHEAD = 26;
const INFILL_RANGES = {
  low: { grass: 58, trees: 180 },
  medium: { grass: 90, trees: 280 },
  high: { grass: 120, trees: 380 },
};
// Count the whole buffered disk plus a cell diagonal so edge cells fit too.
const infillCapacity = (range, spacing) => Math.ceil(Math.PI * ((range + INFILL_BUFFER) / spacing + Math.SQRT2) ** 2);
const MAX_INFILL = {
  grass: infillCapacity(176, TUSSOCK_SPACING),
  trees: infillCapacity(INFILL_RANGES.high.trees, INFILL_TREE_SPACING),
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash(x, y) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), u = smoothstep(0, 1, x - ix), v = smoothstep(0, 1, y - iy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 0));

// Store camera ray slopes (x/depth, y/depth) and eye depth for the animated
// head, hips and boots. The bounds skip the capsule work outside the hiker.
export function projectHikerSightline(camera, anchors, points, bounds) {
  camera.updateMatrixWorld();
  bounds.set(Infinity, Infinity, -Infinity, -Infinity);
  let farthest = 0;
  for (let i = 0; i < anchors.length; i++) {
    const point = anchors[i].getWorldPosition(points[i]).applyMatrix4(camera.matrixWorldInverse);
    const depth = -point.z;
    if (depth <= camera.near) return 0;
    point.set(point.x / depth, point.y / depth, depth);
    const margin = .52 / depth;
    bounds.set(
      Math.min(bounds.x, point.x - margin), Math.min(bounds.y, point.y - margin),
      Math.max(bounds.z, point.x + margin), Math.max(bounds.w, point.y + margin),
    );
    farthest = Math.max(farthest, depth);
  }
  return farthest;
}

const hikerSightlineGLSL = `
  varying vec3 vTreeEye;
  uniform vec3 uHikerSightline[4];
  uniform vec4 uHikerSightlineBounds;
  uniform float uHikerSightlineDepth;

  float hikerOcclusion(vec2 ray, float treeDepth, vec3 a, vec3 b, vec2 radii) {
    vec2 axis = b.xy - a.xy;
    float t = clamp(dot(ray - a.xy, axis) / max(dot(axis, axis), 1e-7), 0.0, 1.0);
    // Reciprocal depth interpolates along a line in perspective.
    float bodyDepth = 1.0 / mix(1.0 / a.z, 1.0 / b.z, t);
    if (treeDepth >= bodyDepth) return 0.0;
    vec2 separation = (ray - mix(a.xy, b.xy, t)) * bodyDepth;
    float radius = mix(radii.x, radii.y, t);
    float edge = radius + .14;
    float profile = 1.0 - smoothstep(radius * radius, edge * edge, dot(separation, separation));
    return profile * smoothstep(.015, .21, bodyDepth - treeDepth);
  }
`;

const noiseGLSL = `
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
`;

// Value noise with its analytic gradient. A world-space normal is stable
// across turns and does not inherit the screen's 2 x 2 derivative pattern.
const slopeNoiseGLSL=`
vec3 slopeNoise(vec2 point){
  vec2 cell=floor(point), t=fract(point), f=t*t*(3.-2.*t);
  float a=hash21(cell), b=hash21(cell+vec2(1.,0.));
  float c=hash21(cell+vec2(0.,1.)), d=hash21(cell+vec2(1.));
  vec2 slope=vec2(b-a,c-a)+f.yx*(a-b-c+d);
  return vec3(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),slope*(6.*t*(1.-t)));
}
`;

export function makeSky() {
  const uniforms = {
    ...nightUniforms(),...volumeUniforms(),
    uScan:{value:new THREE.Vector4(-1,0,0,0)},uDeck:{value:new THREE.Vector4()},uScans:{value:null},
    uTime: { value: 0 }, uTop: { value: new THREE.Color('#467a9a') },
    uHorizon: { value: new THREE.Color('#c4d9db') }, uCloud: { value: new THREE.Color('#f1eee1') },
    uSun: { value: new THREE.Vector3(-.53, .69, -.49).normalize() },
    uRainbow:{value:0}, uNightAmount:{value:0}, uCloudAmount: { value: .54 }, uSunStrength: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uTime,uSunStrength,uNightAmount,uRainbow;
      uniform vec3 uTop,uHorizon,uCloud,uSun;
      ${noiseGLSL}
      ${nightShader}
      ${cloudGLSL}
      ${volumeGLSL}
      void main(){
        vec3 ray=normalize(vDir);
        float height=max(ray.y,0.0);
        vec3 col=mix(uHorizon,uTop,1.-exp(-4.75*height));
        if(uScan.x>=0.)col=mountainSky(ray,uSun,uHorizon,uTop,cameraPosition.y);
        float s=max(0.0,dot(ray,uSun));
        vec3 glow=vec3(1.,.74,.42)*uSunStrength;
        col+=glow*(.24*pow(s,9.)+.48*pow(s,90.)+5.*pow(s,4400.));
        if(uDated>.5) {
          col=datedSky(ray);
        } else if(ray.y>.008){
          if(uNightAmount>0.){
            vec2 coord=ray.xz*185./(1.+height);
            float point=hash21(floor(coord));
            float star=step(.972,point)*(1.-smoothstep(.01,.24,length(fract(coord)-.5)));
            float moon=dot(ray,-uSun);
            col+=uNightAmount*(vec3(star*.72)+vec3(.72,.85,1.)*(smoothstep(.99989,.99993,moon)+.18*pow(max(0.,moon),420.)));
          }
          if(uCloudPixel.x==0.){
            vec2 uv=cloudPoint(cameraPosition,ray,uTime);
            vec2 fine=cloudTurn*cloudTurn*cloudTurn*uv;
            float wisp=n2(fine*.75+31.)*.51+n2(cloudTurn*fine+uTime*.013)*.29
              +n2(cloudTurn*cloudTurn*fine+21.)*.20;
            float cloud=cloudBody(uv+vec2(.155,-.16)*(wisp-.5))+.22*(wisp-.5);
            float edge=cloudEdge();
            float mask=smoothstep(edge-.043,edge+.063,cloud)*smoothstep(.022,.171,height);
            // Sun-facing edges receive direct light over a cooler cloud base.
            float lit=cloudBody(uv+uSun.xz*.158);
            float light=clamp(.60+(cloud-lit)*2.95+(edge-cloud)*2.14+.38*(wisp-.5),0.,1.);
            vec3 base=uHorizon*vec3(.27,.337,.44);
            vec3 cloudCol=mix(base,uCloud*1.34,light);
            cloudCol+=glow*(.18+1.58*pow(s,12.))*(1.-smoothstep(edge,edge+.14,cloud));
            col=mix(col,uCloud,.13*smoothstep(.53,.84,wisp));
            col=mix(col,cloudCol,mask);
          }
        }
        if(uDated<.5){
          float corona=.095*pow(s,4.)+.65*pow(s,320.);
          col+=vec3(1.,.72,.4)*corona*uSunStrength;
          col=throughCloud(col,54000.);
          // The compact terrain preview has no volume pass for the bow.
          if(uRainbow>0. && uCloudPixel.x==0.){
            float band=(dot(ray,-uSun)-.738)/.032;
            vec3 spectrum=.55+.45*cos(6.28*(band*.78-vec3(.12,.40,.68)));
            float alpha=smoothstep(0.,.23,band)*(1.-smoothstep(.72,1.,band));
            col=mix(col,spectrum+.19,alpha*uRainbow*.47*smoothstep(.02,.13,height));
          }
        }
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(54000, 28, 16), material);
  mesh.name = 'High Andean sky'; mesh.frustumCulled = false; mesh.renderOrder = DRAW_ORDER.sky;
  return { mesh, uniforms };
}

function bufferedMesh(geometry, material, capacity, name) {
  const mesh = freezeStatic(new THREE.InstancedMesh(geometry, material, capacity));
  mesh.name = name;
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

// A missing local flow field should only disable the five-stone crossing.
async function loadStreamAssets(withTextures) {
  const model=import('./after-rain/crossing.js');
  if(!withTextures)return model;
  const [bytes,crossing,water]=await Promise.all([
    fetch(new URL('../data/after-rain.bin',import.meta.url)).then(response=>{
      if(!response.ok)throw Error('Water fields: '+response.status);
      return response.arrayBuffer();
    }).catch(error=>{console.warn('Skipping the ford:',error);return null;}),
    model,import('./after-rain/water.js'),
  ]);
  return {bytes,...crossing,...water};
}

export async function createWorld(scene, { onProgress = () => {}, withGroundImagery = false, withWildFlora = false, withFieldSites = false, osohuaycuPilot = false, toreadoraPilot = true, withMappedReaches = false, withConnectedStream = false, withPlantTextures = typeof document !== 'undefined', terrainDetail = 'full', withTerrainMesh = terrainDetail !== 'preview', trailData, hillRelief,
  groundFit, rockDensity = 'off', withRidges = false, withGroves = false, wetlandMode = 'off', withEastValley = false, terrainTextureSize = 0, worldStyle } = {}) {
  const previewTerrain = terrainDetail === 'preview';
  const walkingDetail = terrainTextureSize && withTerrainMesh && !previewTerrain;
  // Keep the player's feet on the geometry this renderer can draw. Taller
  // supplies its own fit and installs the detail after binding its lake editor.
  if (groundFit === undefined && withFieldSites) {
    groundFit = makeGround(walkingDetail ? expeditionTerrain : {...expeditionTerrain,trails:false,streams:false});
  }
  if (withEastValley && !groundFit?.lakes) throw Error('The eastern valley requires fitted lake terrain.');
  onProgress(8, 'Reading the real terrain');
  const sky = makeSky(), wind = { value: 0, gain:{value:1}, motion:{value:0} }, weatherLight = { value: 1 };
  // Kick off independent asset fetches in parallel so later stages don't stall on a network waterfall.
  const sceneryPrefetch = prefetchScenery();
  const fieldPrefetch = withFieldSites ? prefetchFieldLandscape() : null;
  const streamAssets = withFieldSites && withMappedReaches && terrainDetail!=='preview'
    ? loadStreamAssets(withPlantTextures).catch(error=>{console.warn('Using the original stream:',error);return null;})
    : null;
  const fieldTreesPromise = withPlantTextures ? loadPolylepis(sky.uniforms.uSun, weatherLight).catch(error => {
    console.warn('Using simplified woodland trees:', error);
    return null;
  }) : Promise.resolve(null);
  const fieldPropsPromise = loadFieldProps(withPlantTextures);
  let [meta, buffer, shoreBuffer, lakeBuffer, bankGradesBuffer, trails, valley] = await Promise.all([
    fetch(new URL('../data/terrain.json', import.meta.url)).then(r => { if (!r.ok) throw new Error(`Terrain metadata: ${r.status}`); return r.json(); }),
    fetch(new URL('../data/terrain.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error(`Terrain data: ${r.status}`); return r.arrayBuffer(); }),
    fetch(new URL('../data/shorelines.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error(`Lake shore data: ${r.status}`); return r.arrayBuffer(); }),
    fetch(new URL('../data/lake-surface.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error(`Lake surface data: ${r.status}`); return r.arrayBuffer(); }),
    groundFit?.lakes ? null : fetch(new URL('../data/shore-bank-grades.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error(`Lake bank grades: ${r.status}`); return r.arrayBuffer(); }),
    trailData, withEastValley ? loadValley() : null,
  ]);
  const shoreData = decodeShorelines(shoreBuffer);
  const coreNodes = meta.nx * meta.ny;
  if (buffer.byteLength !== coreNodes * 2) throw new Error('The terrain file does not match its grid metadata.');
  const manifest = await loadSceneryManifest(meta, sceneryPrefetch);
  const landCover = await loadLandCover(manifest, sceneryPrefetch);
  let field = withFieldSites ? await loadFieldLandscape(meta, fieldPrefetch) : null;
  if (field && osohuaycuPilot) {
    try { field = await osohuaycuField(field); }
    catch (error) { console.warn('Keeping the original Osohuaycu bed:',error); }
  }
  let lowland, eastRidges;
  if (valley) {
    ({ buffer, lakeBuffer, lowland, horizon:eastRidges } = extendTerrain({meta,buffer,shoreData,lakeBuffer,landCover,field,trails},valley));
    valley = null;
  }
  const { nx, ny, cell } = meta, width = (nx - 1) * cell, depth = (ny - 1) * cell;
  const origin = (meta.originX ?? (nx-1)/2)*cell, centerX = width/2 - origin;
  const coverClasses = landCover?.classes;
  const fieldCell = (x,z) => field?.zones[Math.round((depth/2-z)/cell)*nx + Math.round((x+origin)/cell)] || 0;
  const localZone = (x,z) => {
    const value = fieldCell(x,z);
    return [ecosystemNames[value & 15], geologyLabel(field?.geology[value >> 4])].filter(Boolean).join(' · ');
  };
  const geologyTint = {'Glaciar':'#877e68','Diorita':'#66666b','Granodiorita':'#a1988b'};
  const stoneColors = field?.geology.map(unit => new THREE.Color(geologyTint[unit] || '#716e69'));
  const groundImageryAvailable = withGroundImagery && Boolean(manifest?.imagery);
  const groundTexture = { value: null };
  const groundImageryMix = { value: 0 };
  let groundStyle = 'illustrated';
  let groundRequest = 0;
  const raw = new DataView(buffer), heights = new Float32Array(nx * ny), water = new Uint8Array(nx * ny);
  for (let i = 0; i < heights.length; i++) {
    const v = raw.getUint16(i * 2, true); heights[i] = (v & 0x7fff) * .25; water[i] = v >>> 15;
  }
  groundFit?.waterLevels({meta,heights,shoreData});
  const flowingField=groundFit?.lakes && !previewTerrain ? watercourses(meta,field) : field;
  const shoreEdges = groundFit?.lakes && withFieldSites && !previewTerrain
    ? fitLakeBanks(shoreData,meta,flowingField?.drainage?.shoreContacts) : null;
  const shore = fitShorelines(shoreData, meta, heights, water);
  // Keep the mapped silhouettes and plant seeds. Fine contact uses the mesh.
  for (const [lake, outline] of shoreData.roundedEdges ?? []) meta.lakes[lake].outline = outline;
  const banks = makeShoreHabitat(meta, trails, noise);
  if (lowland) {
    for (let i=0;i<lowland.length;i++) if (lowland[i]) {
      const fen = lowland[i]/255;
      banks.peat[i] = Math.max(banks.peat[i],.85*fen);
      banks.meadow[i] = Math.max(banks.meadow[i],.76*fen);
    }
  }
  // Terrain Studio can vary the generated folds. Physics, trails and mesh workers
  // all consume the same fitted samples, including the unchanged shoreline mask.
  const localRidge = eastRidge(meta,heights);
  const hills = buildHillRelief(meta, heights, water, shore, coverClasses, previewTerrain ? 5 : undefined, hillRelief,localRidge?.fit);
  await yieldFrame();
  groundFit?.basins({meta, heights, water, shore, shoreData, hills, lowland, field:previewTerrain ? null : flowingField});
  const relief=new Map(field?.drainage?.bedCuts);
  for(const [node,offset] of field?.drainage?.contourOffsets ?? [])relief.set(node,(relief.get(node)||0)+offset);
  const hillCell = (x, y) => Boolean(hills.pattern(x, y));
  const beds = streambedSurface(meta, [...relief], originalGrid, hillCell, shore.patchAt);
  const cutPatch = (x, y, side) => beds?.patchAt(x, y, side) ?? shore.patchAt(x, y, side);
  function packedBanks() {
    const bankGrades = decodeBankGrades(bankGradesBuffer);
    const bankDivisions = BED_DIVISIONS * 2;
    if (bankGrades.spacing !== cell / bankDivisions || bankGrades.grid.join() !== shoreData.grid.join()) {
      throw new Error('The lake bank grades do not match the Cajas terrain grid.');
    }
    // The shared relief grid stores positive cuts and negative fills in centimetres.
    const coarseBankRaises = bankGrades.coarseRaisesPacked ? { ...bankGrades.coarseRaisesPacked, scale: -1 } : bankGrades.coarseRaises?.map(([node, raise]) => [node, -raise]);
    const hasCoarseRaises = (bankGrades.coarseRaisesPacked?.nodes.length ?? bankGrades.coarseRaises?.length ?? 0) > 0;
    const fineBankRaises = terrainDetail === 'compact' && hasCoarseRaises
      ? []
      : (bankGrades.raisesPacked ? { ...bankGrades.raisesPacked, scale: -1 } : bankGrades.raises.map(([node, raise]) => [node, -raise]));
    return streambedSurface(meta, fineBankRaises, cutGrid, hillCell, cutPatch, bankDivisions, coarseBankRaises);
  }
  // The Canvas preview keeps the fitted shore. It expands triangles into JS
  // objects, so duplicating the extra bank mesh would overwhelm a TV WebView.
  // The fitted basins replace the older packed shoreline raises. Never stack both.
  const bankFills = previewTerrain ? null : groundFit?.lakes
    ? groundFit.divides({ meta, shore, originalGrid, cutGrid, divisions: BED_DIVISIONS,
        build: nodes => streambedSurface(meta, nodes, cutGrid, hillCell, cutPatch) })
    : packedBanks();
  const cascadeBed=cutCascadeBed(field?.drainage?.lines,meta,drainageGrid,hillCell);
  const osoBed=osohuaycuBed(field?.profiles,meta,drainageGrid,hillCell);
  let meadowBank=null;
  const terrainPatch = (x,y,side) => meadowBank?.patchAt(x,y,side) ?? osoBed?.patchAt(x,y,side)
    ?? cascadeBed?.patchAt(x,y,side) ?? bankFills?.patchAt(x,y,side) ?? cutPatch(x,y,side)
    ?? hills.patchAt(x,y,side);
  const trailGroups = trails ? [...trails.network, ...trails.etapa] : [];
  const onTrail = makeTrailFootprint(trailGroups);
  const nearTrail = makeTrailFootprint(trailGroups, 17);
  const terrainGroup = freezeStatic(new THREE.Group()), vegetationGroup = freezeStatic(new THREE.Group()), waterGroup = freezeStatic(new THREE.Group());
  terrainGroup.name = '40 m Cajas elevation surface'; vegetationGroup.name = 'Illustrative páramo vegetation'; waterGroup.name = 'IGM lake polygons';
  scene.add(terrainGroup, vegetationGroup, waterGroup);
  function sampleGrid(gx, gy) {
    return bedGrid(gx,gy)-(meadowBank?.depthAt(gx,gy)||0);
  }
  function bedGrid(gx,gy) {
    return drainageGrid(gx,gy)-(osoBed?.depthAt(gx,gy)||0)-(cascadeBed?.depthAt(gx,gy)||0);
  }
  function drainageGrid(gx,gy) {
    return cutGrid(gx,gy)-(bankFills?.depthAt(gx,gy)||0);
  }
  function cutGrid(gx,gy) {
    return originalGrid(gx,gy)-(beds?.depthAt(gx,gy)||0);
  }
  function originalGrid(gx, gy) {
    gx = clamp(gx, 0, nx - 1); gy = clamp(gy, 0, ny - 1);
    const ix = Math.min(nx - 2, Math.floor(gx)), iy = Math.min(ny - 2, Math.floor(gy));
    const fx = gx - ix, fy = gy - iy;
    // Same diagonal as the render mesh, so a low camera cannot enter a bilinear saddle.
    const side = fx + fy <= 1 ? 0 : 1;
    const fitted = shore.heightAt(gx, gy, ix, iy, side);
    if (fitted !== undefined) return fitted;
    return hills.sample(ix, iy, fx, fy);
  }
  function waterGrid(gx, gy) {
    const ix = Math.round(gx), iy = Math.round(gy);
    return ix >= 0 && iy >= 0 && ix < nx && iy < ny && water[iy * nx + ix] === 1;
  }
  const rockSurface = createRockSurface(meta);
  let sampleBase = (x, z) => sampleGrid((x + origin) / cell, (depth / 2 - z) / cell) - BASE;
  const lakeLevelAt = (x,z) => shore.waterAt((x+origin)/cell,(depth/2-z)/cell);
  const bendLevel=lakeLevelAt(30,-109);
  let togllacocha=null, ford=null, heritage=null;
  const sampleHeight = (x,z) => rockSurface.heightAt(x,z,Math.max(sampleBase(x,z),togllacocha?.heightAt(x,z)??-Infinity,
    ford?.floor(x,z)??-Infinity,heritage?.deckAt(x,z)??-Infinity));
  const sampleWaterLevel = (x,z) => {
    const level=lakeLevelAt(x,z);
    if(level!==undefined && (togllacocha?.heightAt(x,z)??-Infinity)<=level-BASE)return level-BASE;
  };
  const sampleWater = (x,z) => sampleWaterLevel(x,z)!==undefined && heritage?.deckAt(x,z)===undefined;
  // Simulation rules use the numeric class. Display labels can change.
  const sampleCoverClass = (x, z) => {
    const gx = Math.round((x + origin) / cell), gy = Math.round((depth / 2 - z) / cell);
    if (gx < 0 || gy < 0 || gx >= nx || gy >= ny) return COVER.unclassified;
    return coverClasses?.[gy * nx + gx] ?? COVER.unclassified;
  };
  const sampleLandCover = (x,z) => COVER_NAMES[sampleCoverClass(x,z)];
  const gridToWorld = (gx, gy, altitude = sampleGrid(gx, gy)) => new THREE.Vector3(gx * cell - origin, altitude - BASE, depth / 2 - gy * cell);
  const worldToGeo = (x, z) => ({ lon: meta.bounds[0] + (x + origin) / meta.metresPerDegree[0], lat: meta.bounds[1] + (depth / 2 - z) / meta.metresPerDegree[1] });

  const alpine=mountainLight(meta,heights,BASE);
  let cloudVolume;
  const compactSky=terrainDetail==='compact' || globalThis.matchMedia?.('(pointer: coarse)').matches;
  const {uCloudLight,uCloudDepth,uCloudPixel}=sky.uniforms;
  Object.assign(alpine,{uCloudLight,uCloudDepth,uCloudPixel,uWindGain:wind.gain,uSkyClock:sky.uniforms.uTime,
    uScan:sky.uniforms.uScan,uDeck:sky.uniforms.uDeck,uScans:sky.uniforms.uScans,
    uCell:{value:new THREE.Vector4(0,0,0,-2)},uWeatherNoise:{value:null},
    uStrike:{value:new THREE.Vector4(0,0,0,0)},uCloudView:{value:new THREE.Matrix4()},
  });
  alpine.uCloudAmount=sky.uniforms.uCloudAmount;
  alpine.uWetness={value:0};
  alpine.uMireWater={value:0};
  const reliefLight = previewTerrain ? null
    : landscapeLight({alpine,noiseGLSL,sun:sky.uniforms.uSun,strength:weatherLight,time:sky.uniforms.uTime,cloudAmount:alpine.uCloudAmount});
  const lakeMesh = createLakeSurface(shore, shoreData.surface, lakeBuffer, meta, BASE, noiseGLSL);
  if(!withPlantTextures)lakeMesh.userData.shoreEdges=shoreEdges;
  const waterMaterial = lakeMesh.material;
  const disturbances=lakeMesh.userData.disturbances;
  Object.assign(waterMaterial.uniforms,alpine,{
    uCloud:sky.uniforms.uCloud,uTop:sky.uniforms.uTop,uRain:{value:0},uHail:{value:0},
    // The stream and lake share water detail, independently of ridge lighting.
    uDetail:{value:1},
  });
  if (reliefLight) {
    waterMaterial.defines.USE_AIR_MAP = 1;
    waterMaterial.uniforms.uAirMap = { value: reliefLight.texture };
  }
  const walkModels=mappedStreamReaches(!previewTerrain && (withMappedReaches || withConnectedStream) ? field?.drainage?.lines : null,sampleBase,withConnectedStream);
  const mappedWalkViews=streamWalkViews(walkModels);
  const mappedReaches=withMappedReaches ? walkModels : new Map();
  const assets=await streamAssets;
  const fordSite=assets?.bytes && assets.fitCrossing(field?.drainage?.lines,sampleBase);
  if(fordSite) {
    try {
      ford=assets.makeCrossing(fordSite,assets.bytes);
      mappedReaches.set(ford.reach.key,ford.reach);
    } catch(error) { console.warn('Skipping the ford:',error); }
  }
  const surfaces = withPlantTextures ? createSurfaceTextures(tuftSprays) : { turf: null, stone: null };
  const streamSurface=assets?.createStreamSurface?.(waterMaterial.uniforms,surfaces.stone,rockSurface);
  if (reliefLight && streamSurface) {
    streamSurface.material.defines.USE_AIR_MAP = 1;
    streamSurface.material.uniforms.uAirMap = { value: reliefLight.texture };
    streamSurface.material.uniforms.uMist = alpine.uMist;
  }
  const wetlands=field && !previewTerrain ? createWetlands({
    meta,heights,water,cover:coverClasses,drainage:flowingField.drainage,banks,noise,lowland,levels:shore.levels,waterAt:sampleWater,
  }) : null;
  const streams = field && !previewTerrain ? makeStreams(flowingField, sampleBase, sampleWater, noise, waterMaterial.uniforms, noiseGLSL,
    (x,z)=>{
      const gx=Math.floor((x+origin)/cell),gy=Math.floor((depth/2-z)/cell);
      return beds?.has(gx,gy) || osoBed?.has(gx,gy) || cascadeBed?.has(gx,gy);
    }, toreadoraPilot,mappedReaches,streamSurface,sampleLandCover,groundFit?.fitWidth,wetlands) : null;
  if (streams) await yieldFrame();
  meadowBank=cutMeadowBank(streams?.cutbank,meta,bedGrid,BASE,(x,y)=>Boolean(hills.pattern(x,y)),mappedReaches);
  if (groundFit && !previewTerrain) sampleBase = groundFit.contacts({
    streams, trails, ground: sampleBase, water: sampleWater, ford, lines:flowingField?.drainage?.lines,
  });
  if(streams)fitStormStage(streams,groundFit?.field?.incision,ford);
  togllacocha=Number.isFinite(bendLevel) ? makeShoreline(THREE,bendLevel-BASE,{lowDetail:!withPlantTextures,groundAt:sampleBase,
    clearanceAt:(x,z)=>Math.min(onTrail.clearance(x,z),streams?.contains.clearance(x,z)??Infinity)}) : null;
  for(const patch of togllacocha?.patches??[]){
    terrainGroup.add(patch.mat);
    vegetationGroup.add(patch.detail);
  }
  const brush=createBrushContact();
  const streamBanks=streamSurface && makeStreamBanks(streams,streamSurface,{
    ground:sampleBase,water:sampleWater,trail:onTrail,rocks:rockSurface,noise,hash,ford,terrainGroup,vegetationGroup,brush,wind,
  });
  const shallowsAt=streams && !streamBanks ? makeShallowsProbe(streams,sampleBase) : null;
  const bankFringe=meadowBank && !streamBanks && makeBankFringe(streams.cutbank,sampleBase,hash);
  if(bankFringe)vegetationGroup.add(bankFringe);
  // The decorative wetland layer leaves storm routing, footing, and the
  // source field used by research and wildlife queries unchanged.
  const mireRuns=wetlands && wetlandMode==='regional'
    ? (await import('./hydrology/mire-rows.js')).mireRows : null;
  const mats=wetlands && wetlandMode!=='off' ? mireTrial({
    ground:sampleBase,water:sampleWater,trail:onTrail,noise,
    eligible(x,z){
      const land=sampleCoverClass(x,z);
      return (land===COVER.paramo || land===COVER.shrubAndHerb || land===COVER.pasture) &&
        !streams?.contains(x,z) && !togllacocha?.onWaterline(x,z);
    }
  },mireRuns) : null;
  const shoreHabitat = makeReedHabitat(meta, { mats, sampleHeight, sampleWater, sampleWaterLevel, sampleBankHeight: sampleBase });
  const shoreReedSites = createReedSites(sampleWaterLevel);
  const wetlandFringe=createWetlandFringe(sampleWaterLevel,shoreReedSites);
  const lakeMargin = withPlantTextures && !previewTerrain ? makeLakeMargin(meta,
    shore.levels.map(h=>h-BASE),streams,{
      ground:sampleBase,water:sampleWater,trail:onTrail,rocks:rockSurface,hash,noise,stone:surfaces.stone,grain:streamSurface?.grain,wetland:togllacocha,shoreEdges,
      planting:{patchesNear:shoreHabitat.patchesNear,reeds:shoreReedSites,fringe:wetlandFringe},
    }) : null;
  if (lakeMargin) {
    for (const mat of [waterMaterial,streamSurface?.material]) if (mat) {
      mat.defines.LAKE_MARGIN=1;
      Object.assign(mat.uniforms,lakeMargin.uniforms);
    }
    terrainGroup.add(lakeMargin.gravel);
  }
  const slopes = new Float32Array(heights.length), forests = new Float32Array(heights.length), zones = new Uint8Array(heights.length);
  const habitat = new Uint8Array(heights.length * 4);
  const colors = new Float32Array(heights.length * 3), normals = new Float32Array(heights.length * 3);
  const grassLow = new THREE.Color('#777450'), grassHigh = new THREE.Color('#a08d66'), wetColor = new THREE.Color('#747e4f');
  const strawColor=new THREE.Color('#a69362'), peatColor=new THREE.Color('#51483c');
  const sedgeColor=new THREE.Color('#788345');
  const togllaStone=new THREE.Color('#484b48');
  const rockColor = new THREE.Color('#716e69'), woodColor = new THREE.Color('#41513b'), color = new THREE.Color();
  function groundAtIndex(x, y) { return heights[clamp(y, 0, ny - 1) * nx + clamp(x, 0, nx - 1)]; }
  function hillNormal(hx, hy, out, index) {
    const left = Math.max(0, hx - 1),
      right = Math.min(2 * (nx - 1), hx + 1);
    const south = Math.max(0, hy - 1),
      north = Math.min(2 * (ny - 1), hy + 1);
    const dx = (hills.at(right, hy) - hills.at(left, hy)) / ((right - left) * cell * 0.5);
    const dz = (hills.at(hx, south) - hills.at(hx, north)) / ((north - south) * cell * 0.5);
    const length = Math.hypot(dx, 1, dz);
    out[index] = -dx / length;
    out[index + 1] = 1 / length;
    out[index + 2] = -dz / length;
  }

  onProgress(18, 'Shaping ridges, valleys and lake shores');
  for (let gy = 0; gy < ny; gy++) {
    for (let gx = 0; gx < nx; gx++) {
      const i = gy * nx + gx, h = heights[i];
      const dx = (groundAtIndex(gx + 1, gy) - groundAtIndex(gx - 1, gy)) / (cell * 2);
      const dz = (groundAtIndex(gx, gy - 1) - groundAtIndex(gx, gy + 1)) / (cell * 2);
      const slope = Math.atan(Math.hypot(dx, dz)) * 180 / Math.PI;
      const hollow = (groundAtIndex(gx + 3, gy) + groundAtIndex(gx - 3, gy) + groundAtIndex(gx, gy + 3) + groundAtIndex(gx, gy - 3)) / 4 - h;
      const wide = (groundAtIndex(gx + 12, gy) + groundAtIndex(gx - 12, gy) + groundAtIndex(gx, gy + 12) + groundAtIndex(gx, gy - 12)) / 4 - h;
      const shore = waterGrid(gx + 1, gy) || waterGrid(gx - 1, gy) || waterGrid(gx, gy + 1) || waterGrid(gx, gy - 1);
      const patch = noise(gx / 9, gy / 9) * .6 + noise(gx / 2.6 + 31, gy / 2.6 + 17) * .4;
      let score = clamp(wide / 30, -.6, .8) + clamp(hollow / 12, -.2, .3);
      score += slope > 14 && slope < 40 ? .3 : slope < 7 ? -.6 : 0;
      if (shore && slope > 7) score += .5;
      score += h < 3700 ? .35 : h > 4000 ? -(h - 4000) / 120 : 0;
      score += (patch - .5) * 1.3;
      const land = coverClasses?.[i];
      if (landCover) score = woodlandSuitability(score, land, landCover.woodland[i] / 255);
      const mapped = field?.zones[i] || 0, ecosystem = mapped & 15;
      if (!nonVegetated(land)) {
        if (ecosystem >= 4) score += .60;
        if (ecosystem === 3) score -= .65;
      }
      const bog=(wetlands?.field[i]??0)/255;
      const meadow = banks.meadow[i];
      score -= meadow * 1.66;
      forests[i] = score; slopes[i] = slope;
      const bare = land === COVER.bare ? .68 : 0;
      const east=(gx*cell-origin), south=depth/2-gy*cell;
      const face=togllacocha && east>175 && east<1155 && Math.abs(south-55)<495
        ? eastFace(east,south,h,slope,patch) : 0;
      const exposure = Math.max(face, bare, banks.rock[i]*.80, smoothstep(19, 47, slope + (patch-.5)*23 + smoothstep(4070,4420,h)*8));
      const woodland = smoothstep(.72,1.54,score) * (1-smoothstep(37,50,slope));
      const damp = Math.max(bog, shore ? .72 : 0, (1-smoothstep(3,15,slope))*(.48+.52*patch));
      habitat.set([Math.round(exposure*255), Math.round(woodland*255), Math.round(damp*255), 0],i*4);
      // 0 open páramo, 1 wetland, 2 rock, 3 woodland, 4 water.
      zones[i] = water[i] ? 4 : score > 1.12 && slope < 44 ? 3 : slope > 38 ? 2 : bog>.41 || shore || land===COVER.pasture ? 1 : 0;
      color.copy(grassLow).lerp(grassHigh, smoothstep(3300, 4380, h) * .78 + patch * .2);
      color.lerp(wetColor, smoothstep(8, -3, slope) * .4 + (shore ? .22 : 0));
      color.lerp(stoneColors?.[mapped >> 4] || rockColor, smoothstep(29, 51, slope) * .88);
      color.lerp(strawColor, meadow*(.48+.27*patch));
      color.lerp(peatColor, banks.peat[i]*.43);
      if (bog) {
        color.lerp(sedgeColor,(.42+.43*patch)*bog);
        color.lerp(peatColor,bog*bog*(.37-.27*patch));
      }
      color.lerp(woodColor, smoothstep(.65, 1.45, score) * .86);
      if(face)color.lerp(togllaStone,face*.84);
      if(togllacocha && Math.abs(east)<180 && Math.abs(south+150)<125 && !water[i])
        color.lerp(sedgeColor,meadowCover(east,south)*.77);
      color.multiplyScalar(.87 + patch * .2 + hash(gx, gy) * .045);
      if (water[i]) color.copy(wetColor).multiplyScalar(.57);
      colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      hillNormal(2*gx,2*gy,normals,i*3);
    }
    if (gy % 100 === 0) await yieldFrame();
  }

  const streamSpray=streamSurface?.addSpray(waterGroup,streams);
  const fordScene=ford && assets.addCrossing(waterGroup,ford,surfaces.stone,waterMaterial.uniforms,sampleBase,streamSurface.grain);
  // Ground contact is painted onto the terrain itself: it follows steep banks
  // and cannot hover over a path or a fitted shoreline like a flat decal.
  const floorSize = withPlantTextures ? 384 : 256,
    floorSpan = 216,
    floorData = new Uint8Array(floorSize * floorSize * 4);
  const floorTexture = new THREE.DataTexture(floorData, floorSize, floorSize);
  floorTexture.minFilter = floorTexture.magFilter = THREE.LinearFilter;
  floorTexture.needsUpdate = true;
  const floorCenter = { value: new THREE.Vector2() },
    floorVisible = { value: 0 };
  // RG track coarse roots and fine blade contact. BA are the live crown
  // and stone footprints. Shade changes need no extra draw or depth pass.
  const shadeEnabled={value:0};
  Object.assign(alpine,{uUnderstory:{value:floorTexture},uUnderstoryOrigin:floorCenter,
    uUnderstoryScale:{value:1/floorSpan},uUnderstoryActive:shadeEnabled,uTreeShade:{value:0}});
  // Keep the coarse root shade and the much finer blade contacts in
  // independent channels. Each follows the same buffer as its plants.
  const meadowSpan=52;
  const sward={value:1},bankGrowth={value:1};
  const shadeMeadow=meadowShade(floorData,floorSize,meadowSpan);
  function markRoot(x,z,radius,strength,depthRadius=radius,channel=0){
    const step=floorSize/floorSpan,
      cx=(x-floorCenter.value.x)*step+floorSize*.5-.5,
      cz=(z-floorCenter.value.y)*step+floorSize*.5-.5;
    const r = radius * step,
      r2 = r * r, rz = depthRadius * step,
      x0 = Math.max(0, Math.ceil(cx - r)),
      x1 = Math.min(floorSize - 1, Math.floor(cx + r));
    for (let py = Math.max(0, Math.ceil(cz - rz)); py <= Math.min(floorSize - 1, cz + rz); py++) {
      for (let px = x0; px <= x1; px++) {
        const falloff = 1 - (px - cx) ** 2 / r2 - (py - cz) ** 2 / (rz * rz);
        if (falloff <= 0) continue;
        const i = (py * floorSize + px)*4+channel;
        const weight=channel===2 ? falloff*(2.-falloff) : falloff*(.24+.76*falloff);
        floorData[i] = Math.max(floorData[i], Math.round(strength * weight * 255));
      }
    }
  }
  const shoreRows=ny+(mats?.atlasRows(nx)??0);
  const shorePixels=new Uint8Array(nx*shoreRows*4);
  for(let i=0;i<nx*ny;i++) {
    shorePixels[i*4]=Math.round(banks.meadow[i]*255);
    shorePixels[i*4+1]=Math.round(banks.rock[i]*255);
    shorePixels[i*4+2]=Math.round(banks.peat[i]*255);
    shorePixels[i*4+3]=wetlands?.grid[i]??lowland?.[i]??0;
  }
  if(mats)appendMats(shorePixels,nx,ny,mats);
  const shoreTexture=new THREE.DataTexture(shorePixels,nx,shoreRows);
  shoreTexture.minFilter=shoreTexture.magFilter=THREE.LinearFilter;
  shoreTexture.needsUpdate=true;
  const shoreUniforms={
    uShoreHabitat:{value:shoreTexture},
    uShoreRows:{value:new THREE.Vector2(ny/shoreRows,(ny-.5)/shoreRows)},
    uGroundGrid:{value:new THREE.Vector3(1/(cell*nx),-1/(cell*ny),centerX)},
  };
  if(streamSurface && wetlands)Object.assign(streamSurface.material.uniforms,shoreUniforms,{uMireWater:alpine.uMireWater});
  const habitatTexture = new THREE.DataTexture(habitat, nx, ny);
  const habitatSize={value:new THREE.Vector2(nx,ny)};
  const ledgeWindow={value:new THREE.Vector4(0,0,0,0)},ledgeSources=[];
  let updateLedgeField;
  const woodCover={value:1};
  let landTexture;
  habitatTexture.minFilter = habitatTexture.magFilter = THREE.LinearFilter;
  habitatTexture.needsUpdate = true;
  waterMaterial.uniforms.uLakeCover={value:habitatTexture};
  const exposureMap=windMap(meta,heights,habitat);
  const airMap=new THREE.DataTexture(exposureMap,nx,ny,THREE.RGFormat);
  airMap.minFilter=airMap.magFilter=THREE.LinearFilter;
  airMap.needsUpdate=true;
  wind.shelter={uPlantHabitat:{value:airMap},uPlantGrid:shoreUniforms.uGroundGrid};
  const terrainMaterial = previewTerrain ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 });
  // Canvas caches the diffuse component as it builds the triangles. No
  // per-frame terrain tracing, atlas or additional geometry on that path.
  const canvasLight=!withPlantTextures && skyExposure(meta,heights);
  function sampleGroundColor(x, z) {
    const gx = clamp(Math.round((x + origin) / cell), 0, nx - 1),
      gy = clamp(Math.round((depth / 2 - z) / cell), 0, ny - 1);
    const i=gy*nx+gx;
    color.fromArray(colors, 3*i);
    if(canvasLight){
      const hollow=canvasLight[2*i]/255, crest=canvasLight[2*i+1]/127.5-1;
      color.r*=1+.17*crest-.36*hollow;
      color.g*=1+.08*crest-.27*hollow;
      color.b*=1-.04*crest-.14*hollow;
    }
    color.convertLinearToSRGB();
    return [255 * color.r, 255 * color.g, 255 * color.b];
  }

  if (reliefLight) terrainMaterial.defines = { USE_AIR_MAP: 1 };
  if (!previewTerrain) terrainMaterial.onBeforeCompile = (shader,renderer) => {
    const imageryCode = groundImageryAvailable ? `
      if (uGroundImageryMix > 0.0) {
        vec2 uv = (vGroundWorld.xz-vec2(uGroundImageScale.z,0.)) * uGroundImageScale.xy + vec2(0.5);
        vec4 imagery = texture2D(uGroundImagery, uv);
        float strength = mix(0.12, 0.69, smoothstep(28.0, 330.0, distance(vGroundWorld, cameraPosition)));
        diffuseColor.rgb = mix(diffuseColor.rgb, imagery.rgb, imagery.a * strength * uGroundImageryMix * (1.-ridge));
      }
    ` : '';
    if (groundImageryAvailable) {
      shader.uniforms.uGroundImagery = groundTexture;
      shader.uniforms.uGroundImageryMix = groundImageryMix;
      shader.uniforms.uGroundImageScale = { value: new THREE.Vector3(1 / width, -1 / depth,centerX) };
    }
    shader.vertexShader = 'attribute float streamBank; varying float vStreamBank; varying vec3 vGroundWorld,vSlopeNormal;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundWorld=(modelMatrix*vec4(position,1.0)).xyz; vSlopeNormal=normal; vStreamBank=streamBank;');
    const imageryUniforms = groundImageryAvailable
      ? 'uniform sampler2D uGroundImagery;\nuniform float uGroundImageryMix;\nuniform vec3 uGroundImageScale;\n'
      : '';
    Object.assign(shader.uniforms,alpine);
    if (reliefLight) shader.uniforms.uAirMap = { value: reliefLight.texture };
    if (lakeMargin) Object.assign(shader.uniforms,lakeMargin.uniforms);
    shader.uniforms.uWeatherSun = sky.uniforms.uSun;
    shader.uniforms.uMireSky = waterMaterial.uniforms.uSky;
    Object.assign(shader.uniforms,disturbances.uniforms);
    const fittedTread=groundFit?.trails && walkingDetail;
    if(fittedTread)shader.defines.MIRE_RAIN=1;
    if(fittedTread)Object.assign(shader.uniforms,{
      uWeatherHorizon:sky.uniforms.uHorizon,uRain:waterMaterial.uniforms.uRain,uHail:waterMaterial.uniforms.uHail,
    });
    shader.uniforms.uWildlife = wildlifeFocus;
    shader.uniforms.uMacroFlower=wildlifeFocus.basal;
    shader.uniforms.uAnimalAxis = animalAxis;
    Object.assign(shader.uniforms,forager);
    shader.uniforms.uWeatherTime = wind;
    shader.fragmentShader='uniform float uSkyClock;\n'+shader.fragmentShader;
    shader.uniforms.uWeatherLight = weatherLight;
    Object.assign(shader.uniforms,shoreUniforms);
    if(mats)shader.defines.MIRE_TRIAL=1;
    if(mats?.region)shader.defines.MIRE_REGION=1;
    shader.uniforms.uHabitat = {value:landTexture??habitatTexture};
    shader.uniforms.uHabitatSize=habitatSize;
    shader.uniforms.uLedgeField=ledgeWindow;
    shader.uniforms.uWoodCover=woodCover;
    shader.uniforms.uCrownRange=distanceUniforms.uCrownRange;
    shader.uniforms.uTurf = {value:surfaces.turf}; shader.uniforms.uStone = {value:surfaces.stone};
    shader.uniforms.uSward=sward;
    shader.uniforms.uBankGrowth=bankGrowth;
    shader.uniforms.uMeadowCenter={value:meadowCenter};
    shader.uniforms.uFloor = {value:floorTexture}; shader.uniforms.uFloorCenter=floorCenter;shader.uniforms.uFloorVisible=floorVisible;
    shader.fragmentShader = 'varying float vStreamBank; varying vec3 vGroundWorld,vSlopeNormal;\nuniform sampler2D uHabitat,uTurf,uStone,uFloor,uShoreHabitat;\nuniform vec3 uGroundGrid; uniform vec2 uFloorCenter;\nuniform float uSward,uBankGrowth,uFloorVisible,uWeatherTime,uWeatherLight,uWetness; uniform vec3 uWeatherSun,uMeadowCenter; uniform vec4 uWildlife,uMacroFlower; uniform vec2 uAnimalAxis;\n' + foragerShadeGLSL + imageryUniforms + noiseGLSL + mireNoise + (mats?trialGLSL:'') + slopeNoiseGLSL + windGLSL + alpineGLSL + (lakeMargin ? lakeEdgeGLSL : '')
      + (fittedTread ? rainRippleGLSL+wetTreadGLSL : '') + landLightGLSL + shader.fragmentShader;
    const sunlight=playerSun(renderer);
    if(sunlight){
      shader.uniforms.uSunDepth=sunlight.depth;
      shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',`
        #include <shadowmap_pars_fragment>
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          ${groundShadeGLSL}
        #endif
      `);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p=vGroundWorld.xz;
      // Past the last playable column, fade out the bounded maps so
      // their edge texels never streak across the distant relief.
      float ridge=${eastRidges ? `smoothstep(0.,85.,p.x-${(centerX+width/2).toFixed(1)})` : '0.'};
      ${imageryCode}
      vec2 landUv=(p-vec2(uGroundGrid.z,0.))*uGroundGrid.xy+.5;
      vec4 cover=terrainCover(landUv);
      vec4 land=mix(landLight(landUv),vec4(0.,.5,0.,0.),ridge);
      float groundDistance=distance(vGroundWorld,cameraPosition);
      float closeGround=1.0-smoothstep(35.0,260.0,groundDistance);
      float broad=n2(p*.013);
      if(ridge>0.){
        float rock=1.-smoothstep(.59,.87,vSlopeNormal.y+.16*(broad-.5));
        float trees=(1.-rock)*(1.-smoothstep(230.,740.,vGroundWorld.y+230.*(broad-.5)));
        cover=mix(cover,vec4(rock,trees,0.,0.),ridge);
      }
      float footprint=max(length(dFdx(p)),length(dFdy(p)));
      float resolveTufts=1.-smoothstep(.34,1.44,footprint);
      float hummock=mix(.5,n2(p*.29),resolveTufts);
      vec3 tufts=slopeNoise(p*vec2(1.05,.68)+2.5*hummock);
      float tuftMix=1.-smoothstep(.11,.54,footprint);
      float tuft=mix(hummock,tufts.x,tuftMix);
      vec3 litter=vec3(.31,.28,.21);
      float grassy=(1.-smoothstep(.13,.65,cover.r))*(1.-cover.g);
      vec3 meadow=mix(vec3(.135,.103,.058),vec3(.31,.245,.137),smoothstep(.17,.80,broad*.51+hummock*.49));
      meadow=mix(meadow,vec3(.125,.157,.073),cover.b*(.5+.48*hummock));
      float drift=n2(p*.043+vec2(broad*.4,-broad*.3));
      vec3 sward=mix(vec3(.064,.089,.029),vec3(.39,.28,.102),smoothstep(.24,.78,drift*.68+broad*.32));
      vec3 farMeadow=mix(meadow*(.82+.34*drift),sward,grassy*.59);
      if(closeGround>.001){
        litter=texture2D(uTurf,p*.21+vec2(.12,.08)*hummock).rgb;
        meadow=mix(meadow,litter*(.77+.51*tuft),.72);
        vec2 stalk=p*vec2(.42,.92)+.53*hummock;
        float straw=n2(stalk)*.65+n2(stalk*1.93)*.35;
        vec3 blades=mix(vec3(.057,.079,.023),vec3(.39,.273,.09),smoothstep(.24,.8,straw+.17*(broad-.5)));
        meadow=mix(meadow,blades,grassy*.57);
      }
      meadow=mix(farMeadow,meadow,closeGround);
      float strawTurn=0.;
      if(groundDistance<940.){
        // Continue the gust across the bank where individual blades
        // fall below a pixel. Keep peat, rock and wooded gullies quiet.
        float gust=windGust(p,uWeatherTime);
        float rim=clamp(1.-.62*land.r+.29*(land.g-.5),.38,1.12);
        float passage=(gust-.39)*grassy*(1.-.86*cover.b)*rim*(.74+.46*drift);
        strawTurn=passage*(1.-smoothstep(330.,940.,groundDistance))*(1.-smoothstep(1.2,5.8,footprint));
        meadow*=1.+vec3(.40,.38,.27)*strawTurn;
      }
      float mesoMix=.31+.13*smoothstep(170.,680.,groundDistance)*(1.-smoothstep(3900.,8200.,groundDistance));
      vec3 ground=mix(diffuseColor.rgb,meadow,mesoMix+closeGround*(.80-mesoMix));
      // Pale, wind-scoured shoulders above cooler peat hollows. Keep the
      // same long wavelengths underfoot and on the opposite valley wall.
      float shelter=land.r, crest=land.g*2.-1.;
      vec3 slopeDye=mix(vec3(.57,.84,.72),vec3(1.21,1.045,.84),
        smoothstep(-.53,.64,crest-.66*shelter+.51*(drift-.5)-.21*cover.b));
      ground*=mix(vec3(1.),slopeDye,grassy);
      // Project stone in three planes: the texture retains its scale even
      // on a cliff facing straight up the valley. The coarse grain breaks up
      // the contact with turf on a much larger scale than the face texture.
      // Narrow cut banks and lake cliffs can be steeper than the
      // surrounding 40 m cell. Blend the face slope into the smooth
      // hillside normal only where the mesh turns sharply downward.
      // At flower scale two neighbouring pixels can round to the same
      // kilometre-scale world coordinate. Take the slope in eye space
      // first, so the face normal stays finite in a floating-point lens.
      vec3 faceNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)))*mat3(viewMatrix);
      float wall=(1.-smoothstep(.28,.72,abs(faceNormal.y)))*closeGround;
      float exposure=max(max(cover.r,wall*.91),land.b*.87);
      if(exposure>.19) {
        float stoneDetail=1.-smoothstep(520.,920.,groundDistance);
        vec3 mineral=vec3(.245,.242,.235);
        if(stoneDetail>.001){
          vec3 w=mix(vSlopeNormal*vSlopeNormal,faceNormal*faceNormal,wall); w/=max(.001,w.x+w.y+w.z);
          vec3 micro=texture2D(uStone,vGroundWorld.zy*.14).rgb*w.x
            +texture2D(uStone,p*.14).rgb*w.y+texture2D(uStone,vGroundWorld.xy*.14).rgb*w.z;
          mineral=mix(mineral,micro,stoneDetail);
        }
        vec2 coarseUv=vec2(dot(p,vec2(.84,-.54)),dot(p,vec2(.54,.84)))*.008+vec2(broad*.19,hummock*.03);
        float coarse=dot(texture2D(uStone,coarseUv).rgb,vec3(.24,.51,.25));
        float fracture=n2(p*.044+vGroundWorld.y*.014)*.56+n2(p*.131)*.32+mix(.06,n2(p*.37)*.12,resolveTufts);
        float rock=smoothstep(.36,.67,exposure*.82+fracture*.24+coarse*.24+(broad-.5)*.31);
        vec3 crag=mix(vec3(.078,.084,.083),vec3(.205,.200,.182),fracture)*(.46+mineral*1.75+coarse*1.10);
        // Broken seams follow the tilt of the exposed rock. Warp the beds
        // across the slope so they never read as regular contour lines.
        vec2 fold=vec2(dot(p,vec2(.026,.011)),vGroundWorld.y*.081+dot(p,vec2(.019,-.012)));
        float strata=n2(fold+vec2(1.7*broad,1.2*fracture)+.24*coarse);
        float seam=abs(n2(p*.053+.7*fracture)-.49);
        float fissure=(1.-smoothstep(.013,.085,seam))*smoothstep(.38,.67,coarse)
          *(1.-smoothstep(.46,3.6,footprint));
        float beds=mix(1.,.64+.74*strata-.36*fissure,
          smoothstep(.19,.8,exposure)*(1.-smoothstep(900.,2700.,groundDistance)));
        crag*=beds*mix(vec3(.62,.70,.8),vec3(1.22,1.13,.95),coarse+.33);
        if(wall>.01){
          vec2 face=vec2(dot(p,vec2(.74,.67)),vGroundWorld.y);
          float joint=abs(fract(face.y*.13+face.x*.043+.31*broad+.09*n2(face*vec2(.15,.42)))-.5);
          float crack=1.-smoothstep(.013,.061,joint);
          float flakes=n2(face*vec2(.98,1.82))*.63+n2(face*5.5)*.37;
          crag*=1.+wall*(.65*(flakes-.5)-.45*crack);
        }
        ground=mix(ground,crag,rock*.95);
      }
      if(cover.a>.015) {
        float weather=n2(p*.028+vec2(broad,-broad)*.7);
        float beds=vGroundWorld.y*.058+dot(p,vec2(.019,-.013))+.83*weather;
        float rib=smoothstep(.13,.46,abs(fract(beds)-.5));
        float edge=smoothstep(.10,.70,cover.a+(weather-.5)*.50);
        vec3 bed=mix(vec3(.089,.092,.094),vec3(.23,.174,.133),weather*.83);
        bed*=.75+.42*rib+.29*n2(p*.20);
        ground=mix(ground,bed,edge*(.59+.24*rib));
      }
      vec4 shore=(1.-ridge)*texture2D(uShoreHabitat,shoreUv((p-vec2(uGroundGrid.z,0.))*uGroundGrid.xy+.5));
      if(max(shore.r,shore.b)>.035){
        float drift=n2(p*vec2(.062,.11)+broad);
        float tussocks=smoothstep(.27,.72,drift*.49+hummock*.28+tuft*.23);
        vec3 straw=mix(vec3(.102,.082,.044),vec3(.34,.257,.133),tussocks)*(.80+.55*litter);
        float soil=shore.b*smoothstep(.38,.80,1.0-drift*.64-hummock*.36);
        ground=mix(ground,straw,shore.r*(.38+.31*closeGround)*(1.0-.65*shore.g)*(1.-wall));
        ground=mix(ground,vec3(.065,.053,.043)*(.65+.85*hummock),soil*.88*(1.-.75*wall));
      }
      if(cover.g>.015){
        float canopy=cover.g*smoothstep(.12,.71,broad*.42+n2(p*.092)*.58);
        vec3 woodland=mix(vec3(.044,.061,.039),vec3(.112,.138,.085),n2(p*.11+3.0));
        ground=mix(ground,woodland,canopy*.85);
      }
      // Keep the mass of a grove between subpixel crowns. Fade in this
      // contribution on the same lens scale as the individual silhouettes.
      float stand=land.a*uWoodCover*smoothstep(.9,2.5,groundDistance/uCrownRange);
      vec3 treeline=mix(vec3(.033,.054,.038),vec3(.107,.139,.067),.62*drift+.38*hummock);
      ground=mix(ground,treeline,stand*.87);
      ${hillsideField}
      ${mireGround}
      float rootShade=0.,canopyShade=0.;
      if(uFloorVisible>0.){
        vec2 floorDelta=abs(p-uFloorCenter);
        if(max(floorDelta.x,floorDelta.y)<${(floorSpan*0.495).toFixed(1)}){
          vec2 floorUv=(p-uFloorCenter)/${floorSpan.toFixed(1)}+.5;
          vec4 contacts=texture2D(uFloor,floorUv);
          float proximity=1.-smoothstep(32.,71.,groundDistance);
          rootShade=contacts.r*uFloorVisible*proximity;
          if(proximity>0. && uUnderstoryActive>.0){
            vec2 ray=uWeatherSun.xz/max(.36,uWeatherSun.y)/${floorSpan.toFixed(1)};
            // Fine PCF handles moving branches close by. Keep a broader,
            // softer penumbra beneath them as the detailed shadow ends.
            float leaves=texture2D(uFloor,floorUv+ray*3.8).b;
            float spots=smoothstep(.18,.77,.50*tuft+.33*hummock+.17*broad);
            float direct=leaves*(.48+.45*spots)*uWeatherLight;
            float stone=texture2D(uFloor,floorUv+ray*.85).a;
            float stamp=mix(.42,.82,smoothstep(7.,19.,groundDistance));
            #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
              // Where the trees cast real shade, leave only the soft part.
              stamp=mix(stamp,.42,uTreeShade*shadowReach(vDirectionalShadowCoord[0].xy));
            #endif
            canopyShade=proximity*min(.83,.31*contacts.b+direct*stamp);
            rootShade+=(1.-rootShade)*stone*.74*proximity*uWeatherLight;
          }
        }
      }
      if(uFloorVisible>0. && groundDistance<21.){
        vec2 uv=(p-uMeadowCenter.xz)/${meadowSpan.toFixed(1)}+.5;
        float base=texture2D(uFloor,uv).g*(1.-smoothstep(12.,21.,groundDistance));
        rootShade+=base*(1.-rootShade);
      }
      // The newly exposed turf wall at the trial bend.
      if(${meadowBank ? 'true' : 'false'} && distance(p,vec2(5860.3,2905.04))<29.) {
        // A vertical exposure samples the turf in the plane of the
        // bank. On top, a broken rim of moss follows the grass roots.
        float cap=clamp(normalize(vSlopeNormal).y,0.,1.);
        float face=1.-smoothstep(.53,.91,cap);
        vec3 soil=vec3(.063,.038,.022)*(.72+.49*tuft);
        if(face>.001 && groundDistance<67.){
          vec2 wallUV=vec2(dot(p-vec2(5860.,2905.),vec2(.68,.734)),
            vGroundWorld.y+.07*drift);
          vec4 turf=texture2D(uTurf,wallUV*.47);
          vec4 pores=texture2D(uTurf,wallUV*vec2(1.8,1.3)+turf.g*.041);
          float streak=n2(wallUV*vec2(13.,3.5)+.31*pores.a);
          float mass=.46*n2(wallUV*vec2(2.1,1.41))+.28*turf.a+.26*streak;
          float tips=smoothstep(.25,.69,mass+.37*cap-.06);
          vec3 bankMoss=mix(vec3(.056,.087,.029),vec3(.204,.215,.068),tips);
          float dry=1.-.23*uWetness;
          vec3 peat=mix(vec3(.052,.032,.018),vec3(.172,.094,.043),streak);
          vec3 cliff=mix(peat,bankMoss*dry,uBankGrowth*smoothstep(.3,.7,mass+.39*cap));
          vec3 layer=cliff*(.47+.72*pores.a+.39*turf.a);
          soil=mix(layer,soil,smoothstep(29.,67.,groundDistance));
        }
        ground=mix(ground,soil,face);
      }
      if(abs(vStreamBank)>.001) {
        float grain=n2(p*16.)*.5+n2(p*4.)*.3+n2(p*.7)*.2;
        vec3 slab=texture2D(uStone,p*.63).rgb*(.44+.43*grain);
        vec3 gravel=mix(vec3(.11,.096,.082),vec3(.31,.28,.23),grain);
        ground=mix(ground,vStreamBank>0. ? slab : gravel,abs(vStreamBank));
      }
      ${lakeMargin ? `
      vec4 littoral=lakeEdge(vGroundWorld);
      if(littoral.w>0.){
        float ankle=littoral.x+1.58*max(0.,littoral.y)+1.1*(tuft-.5);
        float wet=1.-smoothstep(.08,.97,ankle);
        float bare=1.-smoothstep(.4,2.05+.91*hummock,ankle);
        vec3 sediment=lakeSediment(p,uStone,groundDistance);
        vec3 moss=mix(ground,vec3(.097,.107,.048)*(.55+.85*tuft),.53);
        ground=mix(ground,mix(moss,sediment*(1.-.38*wet),bare),
          littoral.w*(1.-smoothstep(1.26,3.55,ankle)));
        ground*=1.-.63*littoral.z*littoral.w;
      }
      ` : ''}
      // Insert local trail and shoreline finishes before the light pass.
      vec3 slopeN=normalize(vSlopeNormal);
      // Break up the smooth 40 m cells with terrain-coloured ribs. Fade
      // frequencies by pixel footprint to keep long flights free of shimmer.
      vec3 grad=vec3(0.);
      float grain=.5;
      ${herbLayerGLSL}
      if(groundDistance>24. && footprint<26.){
        vec2 flank=vec2(dot(p,vec2(.79,-.61)),dot(p,vec2(.61,.79))+.66*vGroundWorld.y);
        vec2 grainUV=flank*vec2(.022,.039)+vec2(broad,-drift)*.86;
        vec3 foldNoise=slopeNoise(grainUV);
        float ridges=abs(2.*foldNoise.x-1.);
        // The stone speckle and turf weave are mipmapped. Reuse them at
        // two coarser scales for small folds on the flanks of the massif.
        vec2 crinkle=vec2(broad-.5,drift-.5)*.048;
        vec2 reliefUV=flank*vec2(.0019,.0027)+crinkle;
        float flake=texture2D(uStone,reliefUV).g;
        float weave=texture2D(uTurf,p*.0081-.12*crinkle).g;
        float etched=clamp((flake-.165)*3.3+(weave-.16)*2.8,-.63,.66);
        float grainMix=1.-smoothstep(2.,8.,footprint);
        vec3 grainNoise=slopeNoise(grainUV*2.7+drift);
        grain=mix(.5,grainNoise.x,grainMix);
        float broken=(.54*(ridges-.36)+.52*(grain-.50)+.38*(drift-.5));
        float textureRange=smoothstep(24.,195.,groundDistance)*(1.-smoothstep(8.,26.,footprint));
        float steep=1.-smoothstep(.72,.984,slopeN.y);
        float outcrop=steep*smoothstep(.45,.93,broad*.36+drift*.4+ridges*.38+etched*.44);
        vec3 slate=mix(vec3(.044,.053,.057),vec3(.196,.178,.154),clamp(.26+flake*2.1,0.,1.));
        ground=mix(ground,slate,outcrop*.79*textureRange);
        ground*=max(.22,1.+(broken*.57+etched*.76)*textureRange*(.87+.39*steep));
        // Scattered pieces of the parent rock run down into straw.
        // Use the fitted rock mask before thinning its edge. The same
        // angular chips continue below the lip on the adjoining ground.
        float scree=land.b*textureRange*(1.-smoothstep(1.35,4.,footprint));
        if(scree>.024 && uDetail>.5){
          vec2 wallUV=vec2(dot(vGroundWorld,vec3(.86,-.13,.44)),dot(vGroundWorld,vec3(.27,.91,-.26)));
          float chips=texture2D(uStone,wallUV*vec2(.016,.027)+.024*vec2(broad,grain)).g-.163;
          float talus=clamp(chips*4.6+.67*etched+.37*broken,-.64,.83);
          float apron=smoothstep(.05,.69,scree+.58*talus+.48*(grain-.47));
          vec3 shards=mix(vec3(.046,.054,.052),vec3(.277,.26,.219),smoothstep(-.39,.33,talus));
          float gold=smoothstep(.36,.66,grain+.26*broken-.38*talus);
          vec3 fan=mix(shards,vec3(.27,.213,.083)*(.82+.69*etched),gold*(.67-.33*steep));
          ground=mix(ground,fan,apron*.83*smoothstep(.02,.24,scree));
        }
        if(uDetail>.5 && footprint<10.){
          // Combed straw and dark gullies run across the flanks in long
          // broken strips. Filter by footprint, including in the field lens.
          vec2 stripes=flank*vec2(.036,.103)+vec2(.063,.112)*vGroundWorld.y
            +vec2(.79*foldNoise.x,.53*drift+.94*broad);
          vec3 run=slopeNoise(stripes);
          float cut=smoothstep(.36,.82,run.x+.32*(grain-.5));
          float ochre=smoothstep(.10,.66,.46*cut+.29*broad+.22*crest-.34*shelter+.16*drift);
          float visible=textureRange*(1.-smoothstep(3.1,10.,footprint));
          vec3 patina=mix(vec3(.63,.81,.74),vec3(1.23,1.1,.90),ochre);
          ground*=mix(vec3(1.),patina*(.91+.23*cut),visible*grassy*.78);
          grad+=(vec3(.79,0.,-.61)*run.y*.032+vec3(.61,1.08,.79)*run.z*.071)*visible;
        }
        // Project the slopes of the folds and tufts onto the actual terrain
        // tangent plane. Keep the high-frequency colour textures out of it.
        vec2 crease=5.2*clamp((foldNoise.x-.5)*16.,-1.,1.)*foldNoise.yz;
        vec2 tilt=(crease+2.27*grainNoise.yz*grainMix)*vec2(.022,.039);
        grad+=(vec3(.79,0.,-.61)*tilt.x+vec3(.61,.66,.79)*tilt.y)*(.58+.69*steep)*textureRange;
      }
      grad.xz+=tufts.yz*vec2(.067,.044)*tuftMix;
      grad-=slopeN*dot(slopeN,grad);
      float film=surfaceFilm(p,uWetness);
      float damp=film*mix(.54,1.,smoothstep(.12,.83,hummock*.44+drift*.56-.22*crest+.18*shelter));
      ground*=mix(vec3(1.),vec3(.56,.62,.665),damp);
      float sunlit=smoothstep(.09,.94,dot(normalize(slopeN-grad*.67),uWeatherSun));
      float reliefFade=smoothstep(140.,650.,groundDistance)*(1.-smoothstep(4500.,12000.,groundDistance));
      vec3 reliefTint=mix(vec3(.88,.93,1.02),vec3(1.06,1.03,.97),smoothstep(.64,.97,slopeN.y));
      vec3 dry=mix(vec3(.80,.96,.93),vec3(1.21,1.09,.85),smoothstep(.25,.74,.58*broad+.42*hummock));
      vec3 daylight=ground*dry*mix(vec3(1.),reliefTint,reliefFade)*mix(vec3(.44,.66,.96),vec3(1.29,1.18,1.),sunlit);
      float shade=0.;
      if(uWeatherLight>0.){
        shade=ridgeShadow(vGroundWorld,uWeatherSun);
        daylight*=mix(vec3(1.),vec3(.52,.70,.91),shade);
      }
      // Earth and broken talus catch less skylight underneath a slab. The
      // offset follows the sun, and reaches only a short way in overcast.
      float grove=land.a*uWoodCover*smoothstep(34.,158.,groundDistance);
      float occluded=clamp(.51*shelter+.44*land.b+.55*grove,0.,.83);
      if(uDetail>.5 && uWeatherSun.y>.018 && groundDistance<6400. && ridge<1.){
        vec2 slopeLight=uWeatherSun.xz/max(.37,uWeatherSun.y)*uGroundGrid.xy;
        vec4 upstream=landLight(landUv+slopeLight*16.);
        float castShadow=min(.89,upstream.b*.72+upstream.a*uWoodCover*.42*smoothstep(42.,165.,groundDistance));
        occluded+=(1.-occluded)*castShadow*(1.-shade)*uWeatherLight*(1.-smoothstep(3600.,6400.,groundDistance));
      }
      vec2 baseShadow=(1.-ridge)*ledgeShade(p,uWeatherSun,(1.-shade)*uWeatherLight,groundDistance);
      occluded+=(1.-occluded)*max(baseShadow.x,baseShadow.y);
      float haze=1.-exp(-max(0.,groundDistance-390.)*.000081);
      daylight=mix(daylight,vec3(.079,.157,.246),haze*.38);
      ground=mix(ground,daylight,uWeatherLight);
      // Shelter is a lack of diffuse sky. It persists in overcast light
      // when there is little direct sun to cast a hard shadow.
      // A little dark turf persists at the foot of the ledge.
      ground*=mix(vec3(1.),vec3(.31,.46,.33),baseShadow.x*smoothstep(.12,.83,tuft+.4*(broad-.4)));
      ground*=mix(vec3(1.),vec3(.30,.39,.49),occluded);
      // Contact shade on the actual fitted terrain, including steep banks.
      if(uWildlife.w>0. && groundDistance<14.){
        vec2 offset=(p-uWildlife.xz)/uWildlife.w;
        vec2 q=vec2(dot(offset,uAnimalAxis),dot(offset,vec2(-uAnimalAxis.y,uAnimalAxis.x)));
        float occlusion=exp(-dot(q*q,vec2(1.1,3.9)));
        float grit=n2(p*34.)*.42+n2(p*83.)*.58;
        ground*=(1.-.62*occlusion)*(1.+(grit-.5)*.6*(1.-smoothstep(3.,10.,groundDistance)));
      }
      if(uForager.z>0.)ground*=foragerShade(p);
      ground*=mix(vec3(1.),vec3(.30,.46,.49),canopyShade);
      diffuseColor.rgb=ground*mix(vec3(1.0),vec3(.41,.38,.34),rootShade);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(normal-mat3(viewMatrix)*grad);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.39+.23*grain,damp*mix(.35,1.,exposure));
    `).replace('#include <opaque_fragment>',`
      // Remove blocked sun glints from wet ground as well as the direct
      // diffuse component. Sky fill still reaches the shaded side.
      float sunBlock=shade*smoothstep(.02,.68,uWeatherLight);
      outgoingLight-=sunBlock*(.78*reflectedLight.directDiffuse+reflectedLight.directSpecular);
      ${woodFloorLightGLSL}
      if(damp>.01 && uDetail>.5 && groundDistance<195.){
        float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),.0,1.),4.);
        float sheen=mix(.16,1.,smoothstep(.18,.84,exposure+.19*cover.b));
        float veil=damp*sheen*(.024+.12*grazing)*(1.-.78*rootShade)*(1.-canopyShade);
        outgoingLight+=uMireSky*veil*(1.-smoothstep(76.,195.,groundDistance));
      }
      ${fittedTread ? `
      if(film>.26 && vFit.x>.89 && groundDistance<25. && footprint<.082){
        outgoingLight=wetTread(outgoingLight,vGroundWorld,vFit.x,film*(1.-smoothstep(15.,25.,groundDistance)),slopeN.y,tuft,footprint,max(rootShade,canopyShade));
      }` : ''}
      if(mireReflection.a>.001) {
        vec3 mirror=mireReflection.rgb*(1.-.79*rootShade);
        outgoingLight=mix(outgoingLight,mirror,mireReflection.a);
      }
      outgoingLight=valleyLight(outgoingLight,vGroundWorld,uWeatherSun,uSkyClock);
      #include <opaque_fragment>
    `).replace('#include <fog_fragment>',cloudFogGLSL);
    if(lakeMargin)shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`
      #include <colorspace_fragment>
      gl_FragColor.rgb=wetShingle(gl_FragColor.rgb,vGroundWorld,littoral,uMireSky,uStone);
    `);
    if(streamBanks)shadeStreamBanks(shader,streamBanks.uniforms);
  };
  terrainMaterial.defaultAttributeValues={streamBank:[0]};
  terrainMaterial.customProgramCacheKey = () => `cajas-ground-${groundImageryAvailable ? 'imagery' : 'illustrated'}-${!!streamBanks}`;
  const ridges=walkingDetail && withPlantTextures ? createRidgeCuller(meta,water) : null;
  const fixedTiles=[], surfacesToCull=[];
  function trackSurface(mesh,range){
    if(ridges)surfacesToCull.push({mesh,update:surfaceVisibility(mesh.geometry,range)});
  }
  const CHUNK = 64;
  let terrainTriangles = 0;
  function addChunkMesh(chunk) {
    const { sx, sy, cw, ch } = chunk;
    const geometry = new THREE.BufferGeometry();
    const terrainPositions = new THREE.BufferAttribute(chunk.positions, 3);
    geometry.setAttribute('position', terrainPositions);
    for (const reach of mappedReaches.values()) {
      const [west, east, south, north] = reach.bounds;
      if (east < sx * cell - origin || west > (sx + cw) * cell - origin ||
          north < depth / 2 - (sy + ch) * cell || south > depth / 2 - sy * cell) continue;
      const weights = geometry.getAttribute('streamBank')?.array ?? new Int8Array(terrainPositions.count);
      for (let i = 0; i < weights.length; i++) {
        const x = terrainPositions.getX(i), z = terrainPositions.getZ(i);
        if (x < west || x > east || z < south || z > north) continue;
        const { station, cross } = reach.project(x, z);
        weights[i] = Math.round(127 * reach.substrate(station, cross));
      }
      geometry.setAttribute('streamBank', new THREE.BufferAttribute(weights, 1, true));
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(chunk.normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(chunk.colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(chunk.indices, 1));
    geometry.computeBoundingSphere();
    terrainTriangles += chunk.triangleCount;
    const mesh = freezeStatic(new THREE.Mesh(geometry, terrainMaterial));
    mesh.receiveShadow=true;
    mesh.renderOrder=DRAW_ORDER.ground;
    mesh.name = `Terrain ${sx},${sy}`;
    if (ridges) {
      geometry.computeBoundingBox();
      ridges.includeTerrain(geometry);
      fixedTiles.push({mesh,box:geometry.boundingBox.clone().expandByScalar(6)});
    }
    terrainGroup.add(mesh);
  }
  async function buildChunksInWorkers(specs) {
    const poolSize = Math.min(4, Math.max(2, (globalThis.navigator?.hardwareConcurrency ?? 4) - 1), specs.length);
    const workers = [];
    const results = new Array(specs.length);
    let next = 0, completed = 0;
    const initPayload = {
      type: 'init',
      meta,
      BASE,
      terrainDetail,
      heights,
      water,
      hillSamples: hills.samples,
      hillFlags: hills.cellFlags,
      colors,
      normals,
      shoreBuffer,
      bankGradesBuffer,
      reliefEntries: [...relief],
      cascadeLines: field?.drainage?.lines,
      osoProfiles: field?.profiles,
      cutbank: streams?.cutbank,
    };
    try {
      await new Promise((resolve, reject) => {
        let failed = false;
        const fail = err => { if (!failed) { failed = true; reject(err); } };
        for (let w = 0; w < poolSize; w++) {
          const worker = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' });
          workers.push(worker);
          worker.onerror = event => fail(event?.error || new Error(event?.message || 'Terrain worker error'));
          worker.onmessage = ({ data }) => {
            if (failed) return;
            if (data.type === 'ready') {
              if (next < specs.length) {
                const id = next++;
                worker.postMessage({ type: 'chunk', id, ...specs[id] });
              }
              return;
            }
            if (data.type === 'chunk') {
              results[data.id] = data.result;
              completed++;
              onProgress(18 + Math.round((completed / specs.length) * 30), 'Shaping ridges, valleys and lake shores');
              if (next < specs.length) {
                const id = next++;
                worker.postMessage({ type: 'chunk', id, ...specs[id] });
              } else if (completed === specs.length) {
                resolve();
              }
            }
          };
          worker.postMessage(initPayload);
        }
      });
    } finally {
      for (const worker of workers) worker.terminate();
    }
    for (const chunk of results) addChunkMesh(chunk);
  }
  // The TV Canvas renderer draws directly from terrainPatch and sampleBase.
  if (withTerrainMesh) {
    const chunkSpecs = [];
    for (let sy = 0; sy < ny - 1; sy += CHUNK) {
      for (let sx = 0; sx < nx - 1; sx += CHUNK) {
        chunkSpecs.push({ sx, sy, cw: Math.min(CHUNK, nx - 1 - sx), ch: Math.min(CHUNK, ny - 1 - sy) });
      }
    }
    let builtInWorkers = false;
    // Workers reconstruct the packed grades from the original shoreline file.
    if (!groundFit?.lakes && typeof Worker !== 'undefined' && mappedReaches.size === 0) {
      try {
        await buildChunksInWorkers(chunkSpecs);
        builtInWorkers = true;
      } catch (error) {
        console.warn('Building terrain chunks on main thread:', error);
      }
    }
    if (!builtInWorkers) {
      const chunkCtx = {
        nx, ny, cell, width, origin, depth, BASE, colors, normals, hills, shore,
        beds, bankFills, cascadeBed, osoBed, meadowBank, terrainPatch, sampleGrid,
      };
      let lastSy = -1;
      for (const spec of chunkSpecs) {
        if (lastSy !== -1 && spec.sy !== lastSy) await yieldFrame();
        lastSy = spec.sy;
        addChunkMesh(buildTerrainChunk({ ...chunkCtx, ...spec }));
      }
      await yieldFrame();
    }
  }

  // Keep the model's edge from exposing a paper-thin surface at low viewpoints.
  const skirtPositions = [], skirtColors = [];
  function addSkirt(ax, ay, bx, by) {
    const a = gridToWorld(ax, ay), b = gridToWorld(bx, by), bottom = -1900;
    skirtPositions.push(a.x,a.y,a.z,b.x,b.y,b.z,a.x,bottom,a.z,b.x,b.y,b.z,b.x,bottom,b.z,a.x,bottom,a.z);
    for (let j = 0; j < 6; j++) skirtColors.push(.08,.10,.08);
  }
  for (let x = 0; x < nx - 1; x++) { addSkirt(x,0,x+1,0); addSkirt(x+1,ny-1,x,ny-1); }
  for (let y = 0; y < ny - 1; y++) { addSkirt(0,y+1,0,y); addSkirt(nx-1,y,nx-1,y+1); }
  const skirtGeometry = new THREE.BufferGeometry();
  skirtGeometry.setAttribute('position',new THREE.Float32BufferAttribute(skirtPositions,3));
  skirtGeometry.setAttribute('color',new THREE.Float32BufferAttribute(skirtColors,3)); skirtGeometry.computeVertexNormals();
  // Even the far boundary needs the weather pass. Its upper edge can clip
  // the ridge by a pixel when looking down through a bright cloud deck.
  const skirtMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  reliefLight?.light(skirtMaterial,{ground:true});
  terrainGroup.add(freezeStatic(new THREE.Mesh(skirtGeometry,skirtMaterial)));

  if (eastRidges && withTerrainMesh && !previewTerrain) {
    const backdrop=valleySkyline(meta,eastRidges,gridToWorld,BASE,colors,terrainMaterial);
    backdrop.renderOrder=DRAW_ORDER.ground;
    terrainGroup.add(freezeStatic(backdrop));
  }
  onProgress(48, 'Filling the real lake outlines');
  const lakes = meta.lakes.map((lake, index) => {
    const waterLevel = shore.levels[index];
    const p = gridToWorld(lake.x, lake.y, waterLevel);
    return { ...lake, index, waterLevel, worldX: p.x, worldY: p.y, worldZ: p.z };
  });
  const streamMesh = streams?.mesh;
  if (streams?.chunks) terrainGroup.add(streams.chunks);
  else if (streamMesh) terrainGroup.add(streamMesh);
  const wetBed = (x,z) => sampleWater(x,z) || Boolean(streams?.contains(x,z));
  trackSurface(lakeMesh);
  waterGroup.add(lakeMesh);

  onProgress(60, 'Preparing woodland across the whole landscape');
  // The resident woodland carries the landscape at every height. Its two
  // detail levels cross-fade at fixed tree positions.
  let vegetationEnabled = true, fineShadows = true, quality = 'high', scenery=sceneryQuality('high');
  let viewDistance = 28000, forestDistance = 2000;
  let artwork, artworkLoading, artworkRequested = false;
  const distanceUniforms = {
    uVegetationView: {value: viewDistance},
    uForestStart: {value: forestDistance * .70},
    uForestEnd: {value: forestDistance},
    uCrownRange: {value: forestDistance},
    uGrassEnd: {value: 860},
    uShoreGrassEnd: {value: 280},
    uPlantArtwork: {value: 0},
    uGroundArtRange: {value: GROUND_ART_RANGE},
    uTreeArtRange: {value: TREE_ART_RANGE},
    uGrassInfillEnd: {value: INFILL_RANGES.high.grass},
    uSwardEnd:{value:260},
    uRosetteEnd: {value:42},
    uTreeInfillEnd: {value: INFILL_RANGES.high.trees},
    uNativeTrees: {value: 0},
    uFieldStart:{value:25},uFieldEnd:{value:40},
    uModelStart: {value: 111}, uModelEnd: {value: 154},
    uRockEnd: {value: 112}, uSampleCoverage: {value:0},
    uWalkingCameraClearance: {value: 0},
  };
  const hikerUniforms = {
    uHikerSightline: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
    uHikerSightlineBounds: { value: new THREE.Vector4() },
    uHikerSightlineDepth: { value: 0 },
  };
  const fieldTrees = await fieldTreesPromise;
  const arborMap=fieldTrees?.barkMaps?.arbor;
  const fieldTreeEnd = 52;
  const plants = createLandscapePlants(withPlantTextures);
  const belt=(i,x)=>forestBelt(x,heights[i],field?.zones[i],coverClasses?.[i]);
  const firstLower=plants.trees.length, montaneTrunks=[];
  // Keep the tree indices aligned across Canvas depth meshes, WebGL field
  // models, shadows and wildlife perches, including when textures fail.
  if(field && landCover)for(let i=0;i<canopyNames.length;i++){
    const tree=forestTree(i,Boolean(arborMap));
    montaneTrunks.push(tree.trunkAt);
    const coarse=closeTree(tree.model,withPlantTextures);
    plants.trees.push(arborMap?infillSprays(coarse,tree,i):coarse);
    fieldTrees?.forms.push(tree.parts);
  }
  function woodlandHabit(x,z){
    if(x>0 && plants.trees.length>firstLower){
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      if(belt(i,x)==='montane')return firstLower+Number(hash(x+47,z-138)>.51);
    }
    return treeHabit(x,z);
  }
  // Native tree cover closes over the lower valley walls. Retain gaps on
  // rock, in marsh and around the trail. A taper keeps the treeline broken.
  function valleyWood(i,x,z) {
    if (!lowland || x<7650 || coverClasses?.[i]!==COVER.nativeForest || Math.abs(z-4500)>1850) return 0;
    return smoothstep(7650,8250,x)*smoothstep(3580,3380,heights[i])*smoothstep(1850,1100,Math.abs(z-4500))
      * smoothstep(.29,.86,landCover.woodland[i]/255)*(1-lowland[i]/255);
  }
  const heightGain=(i,x,z)=>Math.max(belt(i,x)==='montane'?1.54:1,1+valleyWood(i,x,z)*.97);
  function overhangsTrail(i,x,z,h,turn) {
    if (!withEastValley || x<7550 || z<3200 || z>5300) return false;
    // High grove forms fork near the ground and can reach across a path.
    // The lower forest's upright trunks leave room under the canopy.
    const clearance=nearTrail.clearance(x,z);
    if(belt(i,x)==='montane')return clearance<1.6;
    if(clearance<Math.max(2.1,h*.69))return true;
    if(clearance>1.25*h || treeHabit(x,z)!==2)return false;
    // The reclining Polylepis has a long, low lateral fork. Check its
    // actual direction so an equally close tree facing uphill can stay.
    const c=Math.cos(turn)*h,s=Math.sin(turn)*h;
    return [[-.72,.12],[-.90,.21],[-1.09,.29]].some(([dx,dz])=>
      nearTrail.clearance(x+c*dx+s*dz,z+c*dz-s*dx)<.19*h);
  }
  // Ease long grass out of the line between a close lens and a small subject.
  const wildlifeFocus = {value:new THREE.Vector4(),basal:{value:new THREE.Vector4()},portrait:{value:new THREE.Vector4(0,0,0,-1)},flower:{value:new THREE.Vector4(0,0,0,0)}};
  const animalAxis = {value:new THREE.Vector2()};
  const forager={uForager:{value:new THREE.Vector4(0,0,0,0)},uForagerPose:{value:new THREE.Vector4()}};
  const paintedPlants = [];
  const crownMotion=wind.motion,crownEye={value:new THREE.Vector2()};
  function bindSway(shader){
    Object.assign(shader.uniforms,wind.shelter,{uCrownTime:wind,uCrownMotion:crownMotion,uCrownEye:crownEye,uWindGain:wind.gain});
    shader.vertexShader='#define CAJAS_SHELTER\n'+crownWindGLSL+shader.vertexShader;
  }
  function distanceMaterial(material, layer, rockReach) {
    // Preserve depth writes through the tree transition. On MSAA views
    // fractional coverage replaces the isolated dots of screen-door fading.
    const fieldLayer = layer === 'field-wood' || layer === 'field-crown';
    // The optional Taller artwork shares the infill ranges, but uses its
    // own Lambert cards without plantKind or the modeled canopy replacement.
    const nativeModel = layer === 'tree-infill' && material.isMeshBasicMaterial;
    const fieldTransition = Boolean(fieldTrees && (fieldLayer || nativeModel));
    const grassLayer=grassLayers.has(layer) && layer!=='rosette-infill';
    const card=grassLayer && material.isMeshBasicMaterial;
    const cardEnd=layer==='shore-grass'?distanceUniforms.uShoreGrassEnd:
      layer==='grass-skirt'?distanceUniforms.uSwardEnd:
      layer==='grass'?distanceUniforms.uGrassEnd:distanceUniforms.uGrassInfillEnd;
    const crownCard=['near','far','tree-canopy'].includes(layer);
    const smoothEdges=fieldTransition || grassLayer || crownCard;
    if (smoothEdges) material.alphaToCoverage=true;
    const originalCompile = material.onBeforeCompile;
    material.onBeforeCompile = shader => {
      originalCompile.call(material, shader);
      if(shader.uniforms.uShootFilm)shader.uniforms.uShootFilm=alpine.uWetness;
      if(nativeModel&&arborMap){
        shader.uniforms.uMontaneSprays={value:arborMap};
        shader.fragmentShader='uniform sampler2D uMontaneSprays;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          if(vMapUv.x<0.){
            diffuseColor*=texture2D(uMontaneSprays,vec2(-vMapUv.x,vMapUv.y));
          }else{
            #include <map_fragment>
          }
        `);
      }
      if(rockReach){
        // The old tile test could remove a whole wall of rock on one
        // frame. Settle each slab into its own footprint before the last
        // visible pixel. Contacts and the rock-smash slots stay intact.
        shader.uniforms.uRockReach=rockReach;
        shader.vertexShader='uniform float uRockReach;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 anchor=(modelMatrix*instanceMatrix[3]).xyz;
            float seed=fract(dot(fract(anchor.xz*vec2(.077,.153)),vec2(14.1,32.7)));
            float sink=smoothstep(.74+.09*seed,.93+.06*seed,distance(cameraPosition,anchor)/uRockReach);
            transformed=mix(transformed,vec3(0.,${layer==='bedrock'?'-1.2':'-.24'},0.),sink);
          #endif
        `);
      }
      if(grassLayer) addBrushContact(shader,brush);
      Object.assign(shader.uniforms, distanceUniforms);
      const canopy = layer==='tree-canopy';
      const modelTransition = views && (canopy || nativeModel);
      const stoneTransition = views && (layer==='field-rock' || layer==='field-rock-far');
      const rootDistance = fieldTransition || modelTransition || stoneTransition;
      const treeLayer = fieldLayer || canopy || ['near','tree-art','tree-infill'].includes(layer);
      const foliage=crownCard || nativeModel || layer==='field-crown';
      if(foliage)shader.uniforms.uCrownSun=sky.uniforms.uSun;
      if (treeLayer){
        Object.assign(shader.uniforms, hikerUniforms);
        bindSway(shader);
      }
      shader.uniforms.uWildlife = wildlifeFocus;
      if(grassLayer){shader.uniforms.uFlower=wildlifeFocus.flower;shader.uniforms.uPortrait=wildlifeFocus.portrait;}
      // The same local water levels that stain the bank darken only
      // the foot of an exposed rock, even on a tilted or split face.
      const stain = lakeMargin && ['plain','pavement','field-rock','field-rock-far','bank-crust'].includes(layer);
      if (stain) {
        const varying='varying vec3 vRockContact;\n';
        Object.assign(shader.uniforms,lakeMargin.uniforms);
        if (streamBanks) Object.assign(shader.uniforms,streamBanks.uniforms);
        shader.vertexShader=varying+shader.vertexShader;
        shader.fragmentShader=varying+lakeSampleGLSL+(streamBanks ? bankSampleGLSL : '')+
          shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec4 lake=lakeEdge(vRockContact);
            float stain=lake.w*(1.-smoothstep(.08,.56,lake.y))*(1.-smoothstep(.42,2.54,lake.x));
            ${streamBanks ? `
            vec4 margin=bankSample(vRockContact);
            stain=max(stain,margin.w*(1.-smoothstep(.09,.48,margin.y))*(1.-smoothstep(.35,1.65,margin.x)));
            ` : ''}
            outgoingLight*=mix(vec3(1.),vec3(.46,.54,.56),stain);
            #include <opaque_fragment>
          `);
      }
      const rootVarying = rootDistance ? 'varying float vRootDistance;\n' : '';
      const crownVarying = crownCard ? 'varying float vCrownFacing;\n' : '';
      const treeVarying = treeLayer ? 'varying vec3 vTreeEye;\n' : '';
      const isNear = layer === 'near', isFar = layer === 'far';
      if(card){
        shader.uniforms.uCardEnd=cardEnd;
        shader.uniforms.uCardInfill={value:Number(layer==='grass-infill')};
        if(landTexture){
          shader.uniforms.uHabitat={value:landTexture};
          shader.uniforms.uHabitatSize=habitatSize;
          shader.uniforms.uGroundGrid=shoreUniforms.uGroundGrid;
          shader.vertexShader='uniform sampler2D uHabitat; uniform vec3 uGroundGrid;\n'+sampleLandGLSL+shader.vertexShader;
        }
      }
      const groundDetail = layer === 'detail-rock';

      const isPlantInstance = treeLayer || grassLayer || layer === 'rosette-infill' || layer === 'ground-art';
      const rangeReject = stoneTransition
        ? (layer==='field-rock' ? 'instRootDist > uRockEnd' : 'instRootDist < .69*uRockEnd')
        : canopy ? 'instRootDist < uModelStart || instDist > uTreeInfillEnd + instRad'
        : isFar
        ? 'instDist < uForestStart - instRad || instDist > uVegetationView + instRad'
        : isNear
        ? 'instDist > uForestEnd + instRad || (uNativeTrees > .99 && instDist < uTreeInfillEnd * .60 - instRad) || (uPlantArtwork > .99 && instDist < uTreeArtRange * .65 - instRad)'
        : layer === 'tree-infill'
        ? `instDist > uTreeInfillEnd + instRad${modelTransition ? ' || instRootDist > uModelEnd' : ''}${fieldTransition ? ' || (uNativeTrees > .99 && instRootDist < uFieldStart)' : ''}`
        : fieldLayer
        ? `uNativeTrees > .99 && instRootDist > uFieldEnd`
        : layer === 'tree-art'
        ? 'uPlantArtwork < .01 || instDist > uTreeArtRange + instRad'
        : layer === 'ground-art'
        ? 'uPlantArtwork < .01 || instDist > uGroundArtRange + instRad'
        : card
        ? 'instDist > uCardEnd + instRad || (uCardInfill < .5 && uPlantArtwork > .99 && instDist < uGroundArtRange * .65 - instRad)'
        : layer === 'detail-rock'
        ? 'instDist > uGrassEnd + instRad'
        : layer === 'rosette-infill' ? 'instDist > uRosetteEnd + instRad'
        : layer === 'grass-infill'
        ? 'instDist > uGrassInfillEnd + instRad'
        : 'instDist > uVegetationView + instRad';
      shader.vertexShader = rootVarying + crownVarying + treeVarying + `varying float vVegetationDistance;
        ${card ? 'varying float vGrassFilter,vCardKeep;' : ''}
        ${foliage ? 'uniform vec3 uCrownSun;' : ''}
        ${isFar && views ? 'attribute float crownLimit; uniform float uCrownRange;' : ''}
        uniform float uCardEnd,uCardInfill,uRosetteEnd; uniform vec4 uWildlife;
        ${grassLayer?'uniform vec4 uFlower,uPortrait;\n'+grassPortraitGLSL:''}
        uniform float uVegetationView, uForestStart, uForestEnd, uGrassEnd, uShoreGrassEnd;
        uniform float uPlantArtwork, uGroundArtRange, uTreeArtRange;
        uniform float uGrassInfillEnd, uTreeInfillEnd, uNativeTrees, uFieldStart, uFieldEnd, uModelStart, uModelEnd, uRockEnd, uSampleCoverage;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
        bool instCulled = false;
        ${card ? 'vGrassFilter=0.;vCardKeep=1.;' : ''}
        #ifdef USE_INSTANCING
          {
            vec3 instRoot = (modelMatrix * instanceMatrix[3]).xyz;
            ${rootDistance ? 'float instRootDist = distance(cameraPosition, instRoot); vRootDistance = instRootDist;' : ''}
            ${treeLayer ? `
              float instH = abs(instanceMatrix[1][1]);
              vec3 instCenter = instRoot + vec3(0.0, instH * 0.52, 0.0);
              float instRad = instH * 1.55 + 1.0;
            ` : isPlantInstance ? `
              float instH = abs(instanceMatrix[1][1]);
              vec3 instCenter = instRoot + vec3(0.0, instH * 0.45, 0.0);
              float instRad = instH * 2.0 + 0.8;
            ` : `
              float rockScale = max(length(instanceMatrix[0].xyz), max(length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)));
              vec3 instCenter = instRoot;
              float instRad = rockScale * 2.4 + 1.0;
            `}
            float instDist = distance(instCenter, cameraPosition);
            vec4 instMv = viewMatrix * vec4(instCenter, 1.0);
            instCulled = (${rangeReject}) || instMv.z > instRad ||
              abs(instMv.x) * projectionMatrix[0][0] > -instMv.z + instRad * (1.0 + projectionMatrix[0][0]) ||
              abs(instMv.y) * projectionMatrix[1][1] > -instMv.z + instRad * (1.0 + projectionMatrix[1][1]);
            ${card ? `
            if(!instCulled){
              // Fade each whole plant on its own world-locked schedule.
              // A screen-space stipple here reads as a moving line in flight.
              float d=distance(cameraPosition,instRoot);
              float site=fract(dot(fract(instRoot.xz*vec2(.371,.163)),vec2(31.85,19.74)));
              float band=.5+.28*sin(.069*instRoot.x+.083*instRoot.z)
                +.22*sin(-.211*instRoot.x+.137*instRoot.z);
              float phase=.64*site+.36*band;
              // Filter by projected size. The lens and each fan's seeded
              // height variation determine how quickly its straw merges
              // into the field. A single distance ramp left a moving band.
              float span=projectionMatrix[1][1]*mix(20.,33.,phase);
              vGrassFilter=d*d/(d*d+span*span);
              if(plantKind<2.){
                // A pocket of sheltered green carries across the individual
                // fans. Younger tips break up repeated painted silhouettes.
                vec3 tone=mix(vec3(.64,.79,.69),vec3(1.12,1.,.91),band);
                vColor.rgb*=tone*(.79+.38*site);
                // The tops of the distant cards and the textured turf
                // underneath them must carry comparable light. Avoid
                // isolated bright dots as a whole fan falls below a pixel.
                vec3 straw=vec3(.83,.86,.91);
                ${landTexture ? `
                vec4 slope=landLight((instRoot.xz-vec2(uGroundGrid.z,0.))*uGroundGrid.xy+.5);
                // A warm, exposed shoulder and a green hollow should not
                // resolve into exactly the same painted stalks in flight.
                float pocket=clamp(.61*slope.r+.43*slope.b+.46*slope.a,0.,.85);
                straw*=mix(vec3(.63,.84,.79),vec3(1.15,1.06,.95),slope.g);
                straw*=mix(vec3(1.),vec3(.34,.44,.59),pocket);
                ` : ''}
                vColor.rgb*=mix(vec3(1.),straw,vGrassFilter);
                // Each patch carries a mix of wind-pruned clumps and tall
                // stems. Vary the silhouette even at atlas distances.
                float tip=max(0.,transformed.y);
                transformed.xz+=tip*vec2(site-.5,band-.5)*.26;
                transformed.y+=tip*(phase-.5)*.53;
              }
              float end=uCardEnd*(.67+.33*phase);
              // Ease each fan down into its own patch of coloured turf.
              float weight=1.-smoothstep((.30+.19*site+.07*band)*uCardEnd,end,d);
              // The modeled rosette has reached its full size by .60. Dissolve
              // the card around it after that. Never shrink one into the other.
              if(uCardInfill>.5 && plantKind==3.)
                vCardKeep=smoothstep(.40*uRosetteEnd,.58*uRosetteEnd,d);
              if(uCardInfill<.5 && uPlantArtwork>.0)
                weight*=1.-uPlantArtwork*(1.-smoothstep(.65*uGroundArtRange,uGroundArtRange,d));
              ${views ? `
              // Likewise, a modeled tussock is complete at tuft. The card
              // keeps its size and dissolves over the next few strides.
              if(plantKind<2.0 && uPlantArtwork<.5){
                float tuft=${tuftFull.toFixed(1)}*(.68+.32*site)*(1.+2.5*${grassLensGLSL});
                vCardKeep*=smoothstep(.60*tuft,.97*tuft,d);
              }
              ` : ''}
              if(weight<.003 || vCardKeep<=0.)instCulled=true;
              transformed.xz*=sqrt(weight);
              transformed.y*=weight*(1.32-.32*weight);
            }
            ` : layer==='rosette-infill' ? `
              transformed*=1.-smoothstep(.60*uRosetteEnd,uRosetteEnd,distance(cameraPosition,instRoot));
            ` : ''}
            ${crownCard?`
            // At grazing angles the plan view turns into a stripe. Fade it
            // against the two upright views using one angle per tree.
            vCrownFacing=1.;
            if(!instCulled){
              vec3 fromCrown=cameraPosition-instRoot-vec3(0.,.60*instanceMatrix[1].y,0.);
              float distanceToEye=max(.01,length(fromCrown));
              if(uv.y<.5){
                vCrownFacing=smoothstep(.12,.34,abs(fromCrown.y)/distanceToEye);
              }
              ${!isFar?`else{
                vec3 axis=uv.y>.75?instanceMatrix[2].xyz:instanceMatrix[0].xyz;
                float cosine=abs(dot(fromCrown,axis))/max(.0001,distanceToEye*length(axis));
                vCrownFacing=smoothstep(.18,.39,cosine);
              }`:''}
              if(vCrownFacing<.002)instCulled=true;
            }`:''}
            ${treeLayer ? 'if(!instCulled)swayCrown(transformed,instRoot.xz);' : ''}
            ${foliage ? `
            // A canopy has a sheltered skirt and a sun-facing shoulder.
            // Keep the same root colour and light axis across all models.
            #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR) || defined(USE_COLOR_ALPHA)
              if(!instCulled){
                vec3 arm=mat3(modelMatrix*instanceMatrix)*transformed;
                float h=max(.1,abs(instanceMatrix[1].y));
                float habit=fract(dot(fract(instRoot.xz*vec2(.143,.467)),vec2(23.8,9.6)));
                float sky=smoothstep(.23,1.03,arm.y/h);
                float sunward=clamp(dot(arm.xz/h,uCrownSun.xz)*1.6,-1.,1.);
                vec3 foliageTone=mix(vec3(.74,.89,.92),vec3(1.16,1.05,.80),habit);
                vColor.rgb*=foliageTone*mix(vec3(.41,.54,.56),vec3(1.23,1.16,1.02),
                  clamp(sky+.37*sunward*smoothstep(.0,.23,uCrownSun.y),.0,1.));
              }
            #endif
            ` : ''}
            ${isFar && views ? `
            float crownEnd=crownLimit*uCrownRange;
            float weight=1.-smoothstep(.79*crownEnd,crownEnd,distance(instRoot,cameraPosition));
            if(weight<=0.)instCulled=true;
            transformed*=sqrt(weight);
            ` : ''}
            ${grassLayer ? `
              if (!instCulled) {
                transformed=bendForHiker(transformed,instRoot,mat3(modelMatrix*instanceMatrix),${material.isMeshBasicMaterial ? 'plantKind<2.0 ? .95 : .5' : '.88'});
                if(uPortrait.w>=0.){
                  float keep=portraitHeight(instRoot,abs(instanceMatrix[1].y)*.75,uWildlife.w);
                  transformed.y*=keep;
                  transformed.xz*=.61+.39*keep;
                }else if (uWildlife.w > 0.) {
                  vec3 ray = uWildlife.xyz - cameraPosition;
                  float section = clamp(dot(instRoot-cameraPosition,ray)/max(.001,dot(ray,ray)),0.,1.);
                  float d = distance(instRoot.xz,cameraPosition.xz+ray.xz*section);
                  transformed *= smoothstep(.22,uWildlife.w+.6,d);
                }
                if(uFlower.w>.35){
                  float studyGap=distance(instRoot.xz,uFlower.xz);
                  transformed*=smoothstep(uFlower.w*.63,uFlower.w+ .38,studyGap);
                }
              }
            ` : ''}
          }
        #endif
        vec4 vegetationPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          vegetationPosition = instanceMatrix * vegetationPosition;
        #endif
        vegetationPosition = modelMatrix * vegetationPosition;
        ${stain ? 'vRockContact=vegetationPosition.xyz;' : ''}
        vVegetationDistance = length(vegetationPosition.xyz - cameraPosition);
        #include <project_vertex>
        if (instCulled) { mvPosition.z = 1e6; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        ${treeLayer ? 'vTreeEye = mvPosition.xyz;' : ''}
      `);
      shader.fragmentShader = rootVarying + crownVarying + (treeLayer ? hikerSightlineGLSL : '') + `varying float vVegetationDistance;
        ${card ? 'varying float vGrassFilter,vCardKeep;' : ''}
        ${grassLayer ? 'uniform float uWalkingCameraClearance;' : ''}
        uniform float uVegetationView, uForestStart, uForestEnd, uGrassEnd, uShoreGrassEnd;
        uniform float uPlantArtwork, uGroundArtRange, uTreeArtRange;
        uniform float uGrassInfillEnd, uTreeInfillEnd, uNativeTrees, uFieldStart, uFieldEnd, uModelStart, uModelEnd, uRockEnd, uSampleCoverage;\n` + shader.fragmentShader;
      // At field-camera distances a screen-door pattern can be visible across
      // the whole canopy. Let the coverage samples carry those transitions.
      // On single-sample targets keep complementary thresholds and depth writes.
      const body = isNear || isFar ? `
        float nearDetail = 1.0 - smoothstep(uForestStart, uForestEnd, vVegetationDistance);
        ${isNear ? 'if (vegetationDither >= nearDetail) discard;' : 'if (vegetationDither < nearDetail) discard;'}
      ` : groundDetail ? `
        float groundDetail = 1.0 - smoothstep(uGrassEnd * .55, uGrassEnd, vVegetationDistance);
        if (vegetationDither >= groundDetail) discard;
      ` : '';
      const artRange = isNear || layer === 'tree-art' ? 'uTreeArtRange'
        : layer === 'ground-art' ? 'uGroundArtRange' : null;
      const artFade = artRange ? `
        float artDetail = uPlantArtwork * (1.0 - smoothstep(${artRange} * .65, ${artRange}, vVegetationDistance));
        ${isNear ? 'if (vegetationDither < artDetail) discard;' : 'if (vegetationDither >= artDetail) discard;'}
      ` : '';
      const infillEnd = layer === 'grass-infill' && !card ? 'uGrassInfillEnd'
        : layer === 'tree-infill' || canopy ? 'uTreeInfillEnd' : null;
      const infillFade = infillEnd ? `
        float infill = 1.0 - smoothstep(${infillEnd} * .60, ${infillEnd}, vVegetationDistance);
        ${canopy||fieldTransition?'if(uSampleCoverage>.5) treeCoverage*=infill; else ':''}if (vegetationDither >= infill) discard;
      ` : '';
      const closeTrees = isNear ? `
        float modeledTree = uNativeTrees * (1.0 - smoothstep(uTreeInfillEnd*.60, uTreeInfillEnd, vVegetationDistance));
        if(uSampleCoverage>.5) treeCoverage*=1.-modeledTree;
        else if (vegetationDither < modeledTree) discard;
      ` : '';
      const foregroundFade = treeLayer ? `
        float treeDepth = -vTreeEye.z;
        if (treeDepth > 0.0 && treeDepth < uHikerSightlineDepth) {
          vec2 ray = vTreeEye.xy / treeDepth;
          if (all(greaterThan(ray, uHikerSightlineBounds.xy)) && all(lessThan(ray, uHikerSightlineBounds.zw))) {
            vec3 hips = uHikerSightline[1];
            float torso = hikerOcclusion(ray, treeDepth, uHikerSightline[0], hips, vec2(.23, .37));
            float left = hikerOcclusion(ray, treeDepth, hips, uHikerSightline[2], vec2(.24, .17));
            float right = hikerOcclusion(ray, treeDepth, hips, uHikerSightline[3], vec2(.24, .17));
            if (vegetationDither >= 1.0 - max(torso, max(left, right))) discard;
          }
        }
      ` : '';
      shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        float vegetationDither = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
        ${isNear||canopy||fieldTransition?'float treeCoverage=1.;':''}
        ${body}
        ${artFade}
        ${infillFade}
        ${closeTrees}
        ${fieldTransition ? `float simpleTree = smoothstep(uFieldStart,uFieldEnd,vRootDistance);
          if(uNativeTrees>0.){
            float balance=${fieldLayer ? '1.-simpleTree' : 'simpleTree'};
            if(uSampleCoverage>.5){
              // The two crowns have different shapes. Let their silhouettes
              // overlap around the middle, then ease away the outgoing one.
              // The new crown is whole before the old one starts to thin.
              treeCoverage*=smoothstep(0.,.5,balance);
              if(treeCoverage<=0.)discard;
            } else if(vegetationDither ${fieldLayer ? '<' : '>='} simpleTree) discard;
          }` : ''}
        ${modelTransition ? `float canopyMix = smoothstep(uModelStart,uModelEnd,vRootDistance);
          ${smoothEdges?`if(uSampleCoverage>.5) treeCoverage*=${canopy?'canopyMix':'1.-canopyMix'};
          else `:''}if (vegetationDither ${canopy ? '>=' : '<'} canopyMix) discard;` : ''}
        ${stoneTransition ? `float stoneMix = smoothstep(.69*uRockEnd,uRockEnd,vRootDistance);
          if (vegetationDither ${layer==='field-rock-far' ? '>=' : '<'} stoneMix) discard;` : ''}
        ${foregroundFade}
        float worldVisibility = 1.0 - smoothstep(uVegetationView * .88, uVegetationView, vVegetationDistance);
        if (vegetationDither >= worldVisibility) discard;
      `);
      if(smoothEdges)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
        #ifdef USE_ALPHATEST
          ${crownCard?'diffuseColor.a*=vCrownFacing;':''}
          if(uSampleCoverage>.5){
            float leafEdge=max(.002,.52*fwidth(diffuseColor.a));
          // Let small ground cards pass through partial coverage even when
          // the atlas has averaged a whole whorl into a few texels.
          ${card ? 'leafEdge=max(leafEdge,.22*vGrassFilter*vGrassFilter);' : ''}
            diffuseColor.a=smoothstep(alphaTest-leafEdge,alphaTest+leafEdge,diffuseColor.a);
            if(diffuseColor.a<=0.)discard;
          }else if(diffuseColor.a<alphaTest)discard;
        #endif
        if(uSampleCoverage<.5)diffuseColor.a=1.;
        // A distant patch reads as mixed straw and leaf, not single
        // near-black stems. Reduce scintillation without thinning roots.
        ${card ? 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vColor.rgb*vec3(.203,.184,.083),.52*vGrassFilter);' : ''}
        ${isNear||canopy||fieldTransition?'diffuseColor.a*=treeCoverage;':''}
        ${grassLayer ? `
        // Plants keep their size. Only what touches the walking lens, or has
        // a finished model inside it, dissolves.
        float keep=${card ? 'vCardKeep' : '1.'};
        if(uWalkingCameraClearance>0.)keep*=smoothstep(.3,.8,vVegetationDistance);
        if(keep<.995){
          if(uSampleCoverage>.5){
            diffuseColor.a*=clamp(keep+.25*(vegetationDither-.5),0.,1.);
            if(diffuseColor.a<.1)discard;
          }else if(vegetationDither>=keep)discard;
        }
        ` : ''}
      `);
    };
    material.customProgramCacheKey = () => `cajas-vegetation-distance-v11-${card?'ground-atlas':layer}-${Boolean(fieldTrees)}-${!!rockReach}-${Boolean(nativeModel&&arborMap)}-${material===fieldTrees?.paperCrown}`;
    if (rockLayers.has(layer)) return lightRocks(material);
    // Plant cards and models share the weather tint at every distance.
    // Lambert artwork already takes its colour from the scene lights.
    if (material.isMeshBasicMaterial) paintedPlants.push(material);
    return lightPlants(material, leafLight(layer));
  }
  const grassLayers = new Set(['grass','shore-grass','grass-infill','rosette-infill','grass-skirt']);
  const rockLayers = new Set(['plain','pavement','bedrock','detail-rock','field-rock','field-rock-far','bank-crust']);
  // Painted crowns are flat cards, so they pass less light than modeled leaves.
  const leafLight = layer => ({
    leaf: layer === 'field-wood' ? 0 : layer === 'field-crown' || grassLayers.has(layer) ? 1 : .55,
    tips: grassLayers.has(layer), facets: layer === 'field-crown',
    grove: layer === 'field-wood' || layer === 'field-crown' || grassLayers.has(layer),
  });
  // The compact terrain draws without ridge shade or mist, so all on it does too.
  scene.add(sky.mesh);
  function lightPlants(material, options) {
    if(options?.painted){
      // Detail may arrive halfway through a held weather preset.
      if(paintedPlants.length)material.color.copy(paintedPlants[0].color);
      paintedPlants.push(material);
    }
    reliefLight?.light(material, options);
    worldStyle?.bind(material, options?.stone ? 'stone' : options?.ground ? 'trail' : 'plant');
    return material;
  }
  const stones=new Set();
  const lightRocks = material => {stones.add(material);return lightPlants(material, {stone:true});};
  const lightTrails = material => lightPlants(material, {ground:true});
  // Ahead of the frame's first draw, so no half-drawn frame is set aside for it.
  const vegetation=createPlantQuality(),growing=vegetation.current;
  const views = reliefLight && withPlantTextures ? createViewBatches(growing) : null;
  const lead=createPlantLead();
  wind.wetness=alpine.uWetness;
  const drawBatch = (mesh,end,options) => views?.add(mesh,{end,fade:!!options?.upright,...options}) ?? mesh;
  // Evaluate visibility for the actual lens, including the separate field
  // camera. Keep interaction data and the walking mesh independent of this.
  const frameFrustum=new THREE.Frustum(), frameMatrix=new THREE.Matrix4(), viewport=new THREE.Vector2();
  let hiddenByRidge=0, antialias;
  function inSight(eye,box){
    if(!frameFrustum.intersectsBox(box))return false;
    if(!ridges.hidden(eye,box))return true;
    hiddenByRidge++;
    return false;
  }
  if(views)scene.onAfterRender=finishOpaqueFrame;
  if (reliefLight) scene.onBeforeRender = (renderer, _, camera) => {
    antialias ??= Boolean(renderer.getContext().getContextAttributes()?.antialias);
    const target=renderer.getRenderTarget();
    distanceUniforms.uSampleCoverage.value=Number(target ? target.samples>1 : antialias);
    // Use the logical viewport while playing. An adaptive buffer resize
    // must not make the distant forests shift. Photo targets use real pixels.
    const reach=crownRange(forestDistance,camera.projectionMatrix.elements[5],target?.height??renderer.getSize(viewport).y);
    distanceUniforms.uCrownRange.value=reach;
    if (ridges) {
      hiddenByRidge=0;
      frameFrustum.setFromProjectionMatrix(frameMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for (const {mesh,update} of surfacesToCull) if(mesh.visible)update(camera.position,inSight);
      for (const {mesh,box,nearCount} of fixedTiles) {
        mesh.visible=inSight(camera.position,box);
        if(nearCount && mesh.visible){
          const g=mesh.geometry;
          if(box.distanceToPoint(camera.position)>2100)g.setDrawRange(nearCount,g.index.count-nearCount);
          else g.setDrawRange(0,nearCount);
        }
      }
      for (const tile of rockTiles) tile.visible=tile.userData.inRange && inSight(camera.position,tile.boundingBox);
      // The sculpted shore is 75,000 triangles. Skip it behind a ridge.
      for (const {mat} of togllacocha?.patches??[]) {
        if(!mat.geometry.boundingBox)mat.geometry.computeBoundingBox();
        mat.visible=inSight(camera.position,mat.geometry.boundingBox);
      }
    }
    if(views && vegetationEnabled)for(const tile of forestTiles){
      tile.group.visible=(tile.nearCrowns.visible || tile.farCrowns.visible) && (!ridges || inSight(camera.position,tile.bounds));
      if(!tile.group.visible || !tile.farCrowns.visible)continue;
      tile.farCrowns.count=crownCount(tile.limits,tile.activeCount,tile.bounds.distanceToPoint(camera.position),reach);
    }
    views?.update(camera);
    const lens=camera.isPerspectiveCamera?camera.projectionMatrix.elements[5]:0;
    groundLayers?.focusLens(lens);
    for(const {shape,source,count} of grassDraws)focusGrass(shape,source,lens,count);
    if(fringe)focusGrass(fringe.mesh.geometry,fringe.geometry,lens);
    if(fringe && growing.simple)fringe.mesh.visible=false;
    if(tussocks){
      tussocks.visible=growing.share.tussock>0 && vegetationEnabled && !distanceUniforms.uPlantArtwork.value && meadow.visible;
      if(tussocks.visible)fillTussocks(tussocks,tuftSources,camera.position,camera);
    }
    if(livingSky){
      cloudVolume??=createCloudVolume(renderer,sky.uniforms,compactSky,alpine);
      cloudVolume.render(camera,livingSky,quality);
    }
    world.illincocha?.imprint(renderer);
    reliefLight.update(renderer, camera);
  };
  if (streamBanks) {
    lightPlants(streamBanks.sedges.material, {tips:true});
    lightRocks(streamBanks.shingle.material);
    if(views){
      // Keep the flood and sediment raster untouched. Only upload the
      // camera-facing part of the 70 m bank window, including its current.
      const range={value:24};
      streamBanks.sedges.removeFromParent();
      streamBanks.shingle.removeFromParent();
      vegetationGroup.add(drawBatch(streamBanks.sedges,range,{layer:'shore',attribute:'bend',travel:1.75}));
      terrainGroup.add(drawBatch(streamBanks.shingle,range,{attribute:'shoal',travel:1.75}));
    }
  }
  if (lakeMargin) lightRocks(lakeMargin.gravel.material);
  for (const patch of togllacocha?.patches ?? []) {
    lightPlants(patch.mat.material);
    lightPlants(patch.detail.material);
  }
  const shoreReeds = withPlantTextures && shoreHabitat.patches.length
    ? createShoreReeds(vegetationGroup, shoreHabitat, shoreReedSites, wind, lightPlants, brush,{fringe:wetlandFringe,views,qualityState:growing,lake:waterMaterial.uniforms}) : null;
  const crownMaterial = distanceMaterial(plants.material('woodland'), 'near');
  const farCrownMaterial = distanceMaterial(plants.material('distant'), 'far');
  function rockMaterial(layer,reach) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true,
      color: layer === 'bedrock' ? '#d5d1c9' : '#ffffff', emissive: layer === 'bedrock' ? '#191a1c' : '#262523' });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uStone = { value: surfaces.stone };
      const summit=layer==='bedrock' && !reach && !!views;
      const ledge=layer==='bedrock' && !!reach && !!views;
      const varyings = 'varying vec3 vStoneWorld,vStoneNormal;\n'+(summit||ledge?'varying float vRockRise;\n':'');
      shader.vertexShader =
        varyings + (summit?'attribute float rockRise;\n':ledge?'attribute vec4 slabBed;\n':'') +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec4 stonePoint = vec4(transformed,1.);
        vec3 stoneNormal = normal;
        #ifdef USE_INSTANCING
          stonePoint = instanceMatrix * stonePoint;
          mat3 basis = mat3(instanceMatrix);
          stoneNormal = basis * (stoneNormal / vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        #endif
        ${summit?'vRockRise=rockRise;':ledge?`
        vRockRise=(transformed.y*instanceMatrix[1].y+slabBed.z-dot(transformed.xz,slabBed.xy))*slabBed.w;
        `:''}
        vStoneWorld=(modelMatrix*stonePoint).xyz;
        vStoneNormal=normalize(mat3(modelMatrix)*stoneNormal);
      `,
        );
      shader.fragmentShader = varyings + 'uniform sampler2D uStone;\n' + noiseGLSL + rockBedsGLSL + `
        float rockHash(vec3 i) {
          i=fract(mod(i,251.)*vec3(.1031,.1030,.0973));
          i+=dot(i,i.yxz+33.33);
          return fract((i.x+i.y)*i.z);
        }
        float rockNoise(vec3 p) {
          vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          vec3 a=vec3(1,0,0),b=a.zxy,c=a.yzx;
          return mix(mix(mix(rockHash(i),rockHash(i+a),f.x),mix(rockHash(i+b),rockHash(i+a+b),f.x),f.y),
                     mix(mix(rockHash(i+c),rockHash(i+c+a),f.x),mix(rockHash(i+b+c),rockHash(i+a+b+c),f.x),f.y),f.z);
        }
      ` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec3 p=vStoneWorld, n=normalize(vStoneNormal), w=n*n;
        vec3 grain=texture2D(uStone,p.zy*.20).rgb*w.x + texture2D(uStone,p.xz*.20).rgb*w.y + texture2D(uStone,p.xy*.20).rgb*w.z;
        vec2 face=vec2(dot(p.xz,vec2(.74,.67)),p.y), uv=p.xz+vec2(.47,-.56)*p.y;
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        float closeStone=(1.-smoothstep(20.,115.,distance(p,cameraPosition)))*(1.-smoothstep(.074,.36,footprint));
        float broad=n2(uv*.064), seam=n2(face*vec2(.15,.42)+broad*.5);
        float ledgeRelief=0.;
        vec3 mineral=mix(vec3(.119,.139,.148),vec3(.31,.282,.25),smoothstep(.20,.83,broad));
        mineral*=.62+grain*2.48;
        float rill=n2(face*vec2(.61,.078)+.56*broad+.27*seam);
        float runnel=smoothstep(.51,.83,rill)*(1.-smoothstep(.16,.71,n.y));
        mineral=rockBeds(mineral,p,runnel,broad,.73*seam+.27*rill,footprint);
        // Weathered turf collects on horizontal shelves, never painted
        // over a vertical joint. Keep the mineral visible through it.
        ${layer==='bedrock' ? `
        // At bank distance individual stone chips have fallen below a
        // pixel. Broken lips and longer dark joints still show through.
        // The same filtered mineral tile gives both. Project in world
        // metres so the marks hold still on a fly-by and under zoom.
        vec2 cut=vec2(dot(p.xz,vec2(-.63,.78)),dot(p,vec3(.21,.93,-.28)));
        float block=n2(cut*.017);
        vec2 displace=.024*vec2(broad-.5,block-.5)+.009*vec2(seam-.5,rill-.5);
        float lip=texture2D(uStone,cut*vec2(.0032,.0051)+displace+face*.00093).g-.163;
        float joint=texture2D(uStone,face*vec2(.0043,.00157)-displace*.95+uv*.0025).g-.163;
        float strands=clamp(lip*3.17+joint*2.82+(broad-.5)*.31+(seam-.5)*.21,-.48,.71);
        float breaks=smoothstep(.02,.26,-joint*1.9+.18*lip+.22*(block-.5));
        float above=smoothstep(.21,.89,n.y);
        float wall=1.-.58*above;
        float stain=clamp(${reliefLight?'vAir.w':'0.'},0.,1.)*wall*breaks;
        vec3 pale=vec3(.38,.382,.335)*(.81+.44*broad);
        float crust=smoothstep(.14,.68,strands)*(.36+.59*above);
        mineral=mix(mineral,pale,crust*.59);
        mineral*=max(.54,1.06+.81*strands-.24*breaks+.29*(block-.45));
        mineral*=mix(vec3(1.),vec3(.57,.68,.79),stain);
        float weathering=flakeRelief(uStone,p,broad,seam,footprint)*smoothstep(42.,121.,distance(p,cameraPosition));
        mineral=weatheredFace(mineral,weathering,broad,seam);
        ledgeRelief=(strands-.43*breaks+.69*weathering)*wall*(1.-smoothstep(6.,15.,footprint));
        float mat=smoothstep(.51,.92,n.y)*smoothstep(.24,.76,.39*seam+.49*broad+.12*block-.36*joint);
        mineral=mix(mineral,vec3(.17,.173,.073)*(.5+1.12*rill+.43*lip),.71*mat);
        float lipHeight=rockShoulder(mineral,p,n,${summit?'vRockRise*1.5':ledge?'vRockRise':'1.'},broad,seam,weathering,footprint);
        ledgeRelief+=lipHeight;
        ` : ''}
        if(closeStone>.001) {
          float speck=mix(rockNoise(p*10.6),.5,smoothstep(.034,.13,footprint));
          float colony=rockNoise(p*1.9)*.51+rockNoise(p*4.3)*.31+speck*.18;
          float crust=smoothstep(.53,.69,colony)*(.64+.30*max(0.,n.y));
          float rim=smoothstep(.54,.61,colony)*(1.-smoothstep(.61,.70,colony));
          vec3 chalk=mix(vec3(.36,.38,.338),vec3(.56,.58,.535),rim);
          mineral=mix(mineral,chalk*(.72+.44*speck),crust*closeStone);
          float moss=smoothstep(.60,.79,rockNoise(p*.72)+.24*(speck-.5))*smoothstep(.48,.89,n.y);
          ${layer === 'pavement' ? `
          float seamAxis=dot(p,vec3(.33,.58,-.71))+.94*rockNoise(p*.58)+.20*speck;
          float vein=1.0-smoothstep(.042,.18,abs(fract(seamAxis)-.5));
          float flake=smoothstep(.44,.70,colony+.24*rockNoise(p*.46));
          mineral=mix(mineral*.72,vec3(.69,.67,.60)*(.70+.35*speck),
            min(.90,vein*.80+flake*.53)*(.36+.64*max(n.y,0.0)));
          ` : ''}
          mineral=mix(mineral,vec3(.187,.203,.092)*(.63+.45*speck),moss*.57*closeStone);
        }
        diffuseColor.rgb*=mineral;
      `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal=fracturedNormal(normal,vViewPosition,grain.g+seam*.08+ledgeRelief*2.9,
          .025+.22*smoothstep(.018,.91,footprint));
      `,
      );
    };
    return distanceMaterial(mat, layer,reach);
  }

  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    position = new THREE.Vector3(),
    scale = new THREE.Vector3(),
    euler = new THREE.Euler();
  const up = new THREE.Vector3(0, 1, 0),
    forestTiles = [];
  const stoneReach={value:5200}, talusReach={value:2080}, fieldReach={value:2288}, screeReach={value:480};
  const rockMaterialSolid = rockMaterial('plain',stoneReach), shoreRockMaterial = rockMaterial('pavement',stoneReach);
  const talusMaterial=rockMaterial('plain',talusReach), rockTiles=[];
  const shapes = Object.fromEntries(
    ['shelf', 'pavement', 'erratic', 'split', 'block'].map(form => [form, createRockGeometry(form)]),
  );
  const fieldProps = await fieldPropsPromise;
  for (const form of fieldRockForms) shapes[form] = fieldProps[form];
  const fieldRockMaterial = distanceMaterial(mineralGrain(new THREE.MeshLambertMaterial({vertexColors:true})), 'field-rock');
  const distantStone=range=>views ? distanceMaterial(mineralGrain(new THREE.MeshLambertMaterial({vertexColors:true})), 'field-rock-far',range) : fieldRockMaterial;
  const distantRockMaterial=distantStone(fieldReach), screeMaterial=distantStone(screeReach);
  const wetOrBuilt = (x, z) => {
    const gx = Math.round((x + origin) / cell),
      gy = Math.round((depth / 2 - z) / cell),
      land = coverClasses?.[gy * nx + gx];
    return land === COVER.water || land === COVER.built || wetBed(x, z);
  };
  // Keep the regional pilot outside wetlands, trees, existing bedrock,
  // watercourses and built areas. Apply only on the registered Cajas grid.
  const registeredGrid=cell===40 && origin===10000 && ny===498 && meta.lakes?.some(l=>l.sourceId===5048);
  const regional = registeredGrid && coverClasses ? (ground,excluded,clearance)=>
    reviewedOutcrops(ground,(x,z)=>{
      // An unextended survey may stop west of some reviewed sites.
      if(x < -origin || x > (nx-1)*cell-origin || Math.abs(z)>depth/2)return true;
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      const land=coverClasses[i];
      if(land!==COVER.paramo && land!==COVER.bare && land!==COVER.shrubAndHerb)return true;
      const h=ground(x,z);
      return excluded(x,z) || wetlands?.field[i]>93 || banks.peat[i]>.49 ||
        rockSurface.heightAt(x,z,h)>h+.1;
    },clearance) : null;
  const crags = previewTerrain ? { summits: [], geometries: [] } : buildSummitCrags({
    meta,
    localRidge,regional,
    heights,
    habitat,
    sampleBase,
    excluded: wetOrBuilt,
    trailClearance: nearTrail.clearance,
    hash,
    surface: rockSurface,
  });
  await yieldFrame();
  const summitGroup = freezeStatic(new THREE.Group());
  summitGroup.name = 'Summit bedrock';
  const bedrockMaterial = rockMaterial('bedrock');
  for (const geometry of crags.geometries) {
    if(views)geometry.setAttribute('rockRise',new THREE.BufferAttribute(new Int8Array(geometry.attributes.position.count),1,true));
    const mesh=freezeStatic(new THREE.Mesh(geometry, bedrockMaterial));
    mesh.receiveShadow=true;
    if (ridges) {
      geometry.computeBoundingBox();
      fixedTiles.push({mesh,box:geometry.boundingBox});
    }
    summitGroup.add(mesh);
  }
  terrainGroup.add(summitGroup);
  // Extra game scenery is separate from reviewed traces and terrain exports.
  let mountainGroups=0,mountainBlocks=0,ridgeStats=null,ledgeSets=[];
  if(views && registeredGrid && coverClasses && !previewTerrain && rockDensity!=='off'){
    const reserved=new Uint8Array(nx*ny);
    const reserve=(x,z,r)=>{
      const cx=Math.round((x+origin)/cell),cy=Math.round((depth/2-z)/cell);
      for(let y=Math.max(0,cy-r);y<=Math.min(ny-1,cy+r);y++)
        for(let u=Math.max(0,cx-r);u<=Math.min(nx-1,cx+r);u++)reserved[y*nx+u]=1;
    };
    for(const [,,,line] of reviewedLedges){
      for(let j=0;j<line.length;j+=2)reserve(line[j],line[j+1],2);
    }
    for(const {pose} of crags.outcrops)reserve(pose.x,pose.z,1);
    function protectedGround(x,z){
      if(x< -origin || x>width-origin || Math.abs(z)>depth/2)return true;
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      const land=coverClasses[i];
      return reserved[i] || habitat[i*4+1]>135 ||
        (land!==COVER.paramo && land!==COVER.bare && land!==COVER.shrubAndHerb) ||
        wetlands?.field[i]>93 || banks.peat[i]>.49 || nearTrail(x,z) || wetBed(x,z);
    }
    const blocked=(x,z)=>localRidge?.contains(x,z)||protectedGround(x,z);
    if(withRidges){
      onProgress(63,'Shaping ridgelines and cliffs…');
      ridgeStats=await fracturedRidges({meta,heights,summits:crags.summits,hash,
        ground:sampleBase,blocked:protectedGround,surface:rockSurface,group:terrainGroup,
        lightRocks,stone:surfaces.stone,fixedTiles,yieldFrame});
    }
    const rock=mountainRock({meta,heights,habitat,ground:sampleBase,blocked,hash,noise,
      surface:rockSurface,density:rockDensity});
    mountainGroups=rock.groups;
    mountainBlocks=rock.blocks;
    ledgeSets=rock.sets;
    const ledgeReach={value:4850}, footReach={value:1650};
    const ledgeMaterial=rockMaterial('bedrock',ledgeReach), footMaterial=rockMaterial('bedrock',footReach);
    const travel=6, visibility=ridges && ledgeVisibility(ridges.hidden,travel);
    for(const [index,{geometry,instances,bed}] of rock.sets.entries()){
      if(!instances.length)continue;
      const toe=index===4;
      geometry.setAttribute('slabBed',new THREE.InstancedBufferAttribute(new Float32Array(bed),4));
      const source=freezeStatic(new THREE.InstancedMesh(geometry,toe?footMaterial:ledgeMaterial,instances.length/16));
      source.name='Mountain ledges '+index;
      source.receiveShadow=true;
      source.instanceMatrix.array.set(instances);
      ledgeSources.push(source);
      terrainGroup.add(drawBatch(source,toe?footReach:ledgeReach,{travel,attribute:'slabBed',visibleFrom:visibility?.(source)}));
    }
    await yieldFrame();
  }

  const bankRockMaterial = field && distanceMaterial(
    crustFinish(mineralGrain(new THREE.MeshLambertMaterial({vertexColors:true}))), 'bank-crust');
  const bankOptions = {
    ground:sampleBase, dry:(x,z)=>!wetOrBuilt(x,z), trailClearance:nearTrail.clearance,
    surface:rockSurface, material:bankRockMaterial, software:!withPlantTextures, light:lightRocks, quality:growing,
  };
  const llaviucuBoulders = field && !previewTerrain ? createLlaviucuBoulders(bankOptions) : null;
  // Keep walkable banks within the movement bounds, away from project edges.
  const dryBank=(x,z)=>Math.abs(x-centerX)<width/2-145 && Math.abs(z)<depth/2-145 && bankOptions.dry(x,z);
  const streamBoulders = streams && createStreamBoulders(
    streamBoulderBanks(flowingField,sampleBase,streams.contains,dryBank),
    {...bankOptions,dry:dryBank,cover:sampleLandCover,groundColor:sampleGroundColor,fieldProps});
  for (const patches of [llaviucuBoulders,streamBoulders]) {
    if (!patches) continue;
    terrainGroup.add(patches.rocks);
    vegetationGroup.add(patches.fringe);
  }
  const stoneTiles = new Map();
  let globalRocks = (llaviucuBoulders?.count ?? 0) + (streamBoulders?.count ?? 0);
  function colonyHabitat(i, bank) {
    return fungusHabitat(habitat[i*4+1]/255, habitat[i*4+2]/255, habitat[i*4]/255, bank);
  }
  function addStone(form, x, z, size, aspect, turn, seed, setting='slope', deposit=null) {
    const bankStone = ['lake-bank','stream-bar','stream-sill','stream-margin','trail'].includes(setting);
    if (Math.abs(x-centerX)>width/2-40 || Math.abs(z)>depth/2-40) return;
    const gx=Math.round((x+origin)/cell), gy=Math.round((depth/2-z)/cell), i=gy*nx+gx;
    if (coverClasses?.[i]===COVER.built || sampleWater(x,z)) return;
    const unit = field?.geology[field.zones[i] >> 4];
    const prominence = heights[i] - (groundAtIndex(gx+12,gy)+groundAtIndex(gx-12,gy)
      +groundAtIndex(gx,gy+12)+groundAtIndex(gx,gy-12))/4;
    const roll = hash(Math.round(x*3)+157,Math.round(z*3)-239);
    form = rockForm(form,setting,unit,slopes[i],prominence,habitat[i*4]/255,roll);
    const detailed = fieldRockForms.includes(form);
    // Studio meshes already carry nominal metre dimensions. The scatter's
    // size describes a procedural block radius and can't be used as their scale.
    if (deposit) {
      const bounds=shapes[form].boundingBox;
      size=deposit.diameter/(bounds.max.x-bounds.min.x);
    } else if (detailed) size = clamp(.58 + .14*size + .35*seed,.60,1.65);
    if (!bankStone && unit === 'Glaciar') aspect *= 1.16;
    const shape=shapes[form], bounds=shape.boundingBox;
    const reach=size*Math.hypot(Math.max(-bounds.min.x,bounds.max.x)*aspect,Math.max(-bounds.min.z,bounds.max.z));
    if (ford && ford.distance(x,z)<reach+11) return;
    if (llaviucuBoulders?.overlaps(x,z,reach) || streamBoulders?.overlaps(x,z,reach)) return;
    if (detailed && setting!=='stream-margin' && (wetBed(x,z) || nearTrail.clearance(x,z) < reach+.6)) return;
    if (bankStone ? nearTrail.clearance(x,z)<reach+.6 : nearTrail(x,z)||coverClasses?.[i]===COVER.water) return;
    if (reach>1.5 && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>sampleWater(x+reach*dx,z+reach*dz))) return;
    const ground = sampleBase(x, z);
    if (rockSurface.heightAt(x, z, ground) > ground + 0.2) return;
    const burial = deposit ? deposit.burial*size : (0.075 + 0.19 * Math.sin((slopes[i] * Math.PI) / 180)) * size;
    position.set(x, ground - (detailed ? burial*bounds.max.y : burial), z);
    rotation.setFromAxisAngle(up, turn);
    scale.set(size * aspect, size * (0.81 + seed * 0.45), size * (0.77 + seed * 0.26));
    const transform = new THREE.Matrix4().compose(position, rotation, scale);
    // Instance buffers use floats. Use those same coefficients for ground
    // contact, especially on almost-vertical faces at large world coordinates.
    transform.elements = transform.elements.map(Math.fround);
    if (!seatRock(shape,transform,sampleBase)) return;
    const sheltered = colonyHabitat(i,setting==='lake-bank' || setting==='stream-bar');
    const colonyRoll = hash(Math.round(x*4)+813,Math.round(z*4)+17);
    const fungus = detailed && reach > .46 && sheltered > .27 && !['talus','stream-sill'].includes(setting)
      && !['scree','cobble'].includes(form) && colonyRoll < .52*sheltered
      ? ledgeForms[Math.floor(hash(gx+153,gy-72)*ledgeForms.length)] : null;
    const stone = { form, geometry: shape, distantGeometry: detailed ? fieldProps[form+'-far'] : null,
      matrix: transform, seed, bankStone, fungus, setting, wetTint:deposit?.light ?? 1 };
    rockSurface.add(shape, transform, stone);
    const tileCells = detailed ? 16 : 64;
    const key = Math.floor(gx/tileCells) + Math.floor(gy/tileCells)*Math.ceil(nx/tileCells) + ':' + form;
    if (!stoneTiles.has(key)) stoneTiles.set(key, []);
    stoneTiles.get(key).push(stone);
    globalRocks++;
    return stone;
  }
  function talus(x, z, downX, downZ, reach, count, seedX, seedZ) {
    for (let k = 0; k < count; k++) {
      const seed = hash(seedX + 137 * k, seedZ + 23),
        t = (k + 0.35 + 0.52 * seed) / count;
      const spread = (hash(seedX + 19, seedZ + k * 109) - 0.5) * reach * (0.17 + 0.53 * t);
      const px = x + downX * reach * t + downZ * spread,
        pz = z + downZ * reach * t - downX * spread;
      const size = (0.48 + 2.65 * hash(seedX + 37 * k, seedZ + 59) ** 1.7) * (1.22 - 0.59 * t);
      addStone(seed > 0.74 ? 'split' : 'block', px, pz, size, 1 + 0.35 * seed, seed * 6.283, seed, 'talus');
    }
  }
  function stonePocket(x,z,turn,size,seed,setting) {
    addStone('pavement',x,z,size,1.40+.43*seed,turn,seed,setting);
    for(let j=0;j<3;j++) {
      const t=hash(x+21*j,z+103), angle=turn+1.5+t*3.6, r=size*(1.55+.72*j);
      addStone(j===0?'split':'block',x+Math.sin(angle)*r,z+Math.cos(angle)*r,
        size*(.15+t*.37),1.12,angle+.3,t,setting);
    }
  }
  visitBankSites(meta,hash,(x,z,nx,nz,seed,lake)=>{
    if (seed < (lake.name==='Toreadora'?.22:lake.name==='Unidas'?.57:.79)) return;
    const offset=5+seed*8;
    for(const sign of [1,-1]) {
      const px=x+nx*offset*sign,pz=z+nz*offset*sign;
      if(sampleWater(px,pz)) continue;
      stonePocket(px,pz,Math.atan2(nz,nx),.9+1.45*seed,seed,'lake-bank');
      break;
    }
  });
  if (banks.hike) {
    // Dark broken stone borders the tread. The biggest pale plates are at the Toreadora end.
    for(let station=11,j=0;station<banks.hike.end.s;j++,station+=21+hash(j,548)*26) {
      const a=banks.hike.at(station), b=banks.hike.at(Math.min(banks.hike.end.s,station+3));
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if (!len) continue;
      const seed=hash(j+91,244), side=j%3===1?-1:1;
      const spread=(j===0?6.5:5.4+seed*6.4)*side;
      stonePocket(a.x-dz/len*spread,a.z+dx/len*spread,Math.atan2(-dz,dx)+seed*.65,
        (station<280?1.5:1.0)+seed*.84,seed,'trail');
    }
  }
  for (const { gx, gy, x, z, dx, dz, breadth, length, seed } of crags.summits) {
    const shift = (seed - 0.5) * length * 0.65;
    talus(
      x + dx * breadth + dz * shift,
      z + dz * breadth - dx * shift,
      dx,
      dz,
      46 + seed * 58,
      10 + Math.floor(seed * 12),
      gx,
      gy,
    );
  }
  for (let gy = 2; !previewTerrain && gy < ny - 2; gy += 2)
    for (let gx = 2; gx < nx - 2; gx += 2) {
      const i = gy * nx + gx,
        exposure = habitat[i * 4] / 255,
        seed = hash(gx + 23, gy + 81);
      if (hash(gx + 401, gy + 19) > 0.027 + exposure * 0.29 || slopes[i] > 61) continue;
      const x = (gx + hash(gx, gy + 9) - 0.5) * cell - origin,
        z = depth / 2 - (gy + hash(gx + 9, gy) - 0.5) * cell;
      const type = hash(gx + 791, gy + 19),
        turn = Math.atan2(normals[i * 3], normals[i * 3 + 2]);
      const form = type < 0.23 || (exposure < 0.36 && type < 0.6) ? 'erratic' : type < 0.65 ? 'split' : 'shelf';
      const size = form === 'erratic' ? 1.05 + 5.8 * seed ** 1.8 : 1.4 + 3.2 * seed + exposure * 2.2;
      addStone(
        form,
        x,
        z,
        size,
        form === 'shelf' ? 1.42 : 1.02 + 0.21 * type,
        turn + (seed - 0.5) * (form === 'erratic' ? 4 : 1.1),
        seed,
      );
      if (exposure > 0.31 && type > 0.81)
        talus(x, z, Math.sin(turn), Math.cos(turn), 17 + seed * 32, 4 + Math.floor(seed * 6), gx, gy);
    }
  for(const reach of mappedReaches.values()) {
    if(reach===ford?.reach)continue;
    if(reach.stairs) {
      let rockCount=0;
      for(const [lip] of reach.lips) {
        for(const [offset,side,diameter] of [[-.45,-.95,1.65],[.18,.83,1.35],[.90,-.34,.86]]) {
          const s=lip+offset, [x,z]=reach.at(s,side*reach.width(s));
          const seed=hash(x,z);
          const stone=addStone(side>0?'split':'pavement',x,z,1,1.24,seed*3,seed,'stream-margin',
            {diameter,burial:.19,light:.73});
          if(stone && !reach.course && !streamSurface)streams.mesh.material.uniforms.sillRocks.value[rockCount++].set(x,z,reach.start+s,diameter*.55);
        }
      }
    } else {
      for(let i=0;i<(reach.course ? 42 : 140);i++) {
        const s=4+(reach.length-8)*hash(i,51), w=reach.width(s);
        const bar=reach.bar(s);
        // Exposed gravel narrows to a point. Thin out stones with the bar
        // there instead of stringing cobbles along a nearly straight bank.
        if(!bar || (reach.course && .5*hash(i,131)>Math.abs(bar)))continue;
        const u=Math.sign(bar)*(1-Math.abs(bar)*hash(i,77));
        const [x,z]=reach.at(s,w*u);
        const seed=hash(i,94);
        addStone('cobble',x,z,1,1.15,seed*6,seed,'stream-margin',
          {diameter:.06+.23*seed*seed,burial:.12,light:.88});
      }
    }
  }
  for (const {x,z,tx,tz,grade,side} of streams?.rockMargins || []) {
    const seed=hash(x,z);
    // One angular slab and its smaller neighbours interrupt only one bank.
    for(let j=0;j<3;j++) {
      const chip=hash(x+j*29,z+31);
      const along=(j-1.4)*1.15,across=side*(chip-.50)*1.50;
      addStone(j===1?'split':'cobble',x+tx*along+tz*across,z+tz*along-tx*across,
        1,1.18,Math.atan2(tx,tz)+chip*2,chip,'stream-margin',
        {diameter:.22+chip*.65,burial:.18,light:.50+chip*.25});
    }
    addStone('pavement',x,z,1,1.24,Math.atan2(tx,tz)+seed,seed,'stream-margin',
      {diameter:.55+Math.min(.75,grade)*1.4+seed*.45,burial:.18,light:.57+.15*seed});
  }
  for (const {x,z,tx,tz,side,width} of streams?.gravelBars || []) {
    const reach=Math.min(7,Math.max(2,width*1.65));
    for (let k=0;k<18;k++) {
      const seed=hash(x+k*17,z-93), along=2*hash(x+k*13,z+37)-1;
      const cross=hash(x+k*41,z-71);
      const offset=side*(cross*(1-along*along)*reach*.46+along*along*.45);
      addStone('cobble',x+tx*along*reach+tz*offset,z+tz*along*reach-tx*offset,
        1,1.08,Math.atan2(tx,tz)+seed,seed,'stream-bar',sediment(cross,seed));
    }
  }
  for (const {x,z,tx,tz,width,rise} of streams?.ledges || []) {
    const seed = hash(x,z), side = seed > .5 ? 1 : -1;
    const turn = Math.atan2(tx,tz);
    for (const bank of [-1,1]) {
      const offset = bank*width*(bank===side ? .7 : 1.13);
      addStone(bank===side ? 'pavement' : 'erratic',x+tz*offset,z-tx*offset,
        .46+rise*.65+seed*.27,1.12,turn+bank*.89,seed,'stream-sill');
    }
    // A broken sill leaves slots for the fall. Smaller angular stones trail
    // down one flank, keeping the middle of the receiving pool open.
    const count=2+Math.floor(3*seed);
    for (let j=0;j<count;j++) {
      const fleck=hash(x+j+11,z-23);
      const along=(j-1)*1.5+fleck*.8;
      const across=(j===1 ? -side : side)*width*(.26+.59*fleck);
      const form=j<2 ? 'pavement' : 'split';
      addStone(form,x+tx*along+tz*across,z+tz*along-tx*across,
        .43+rise*.51+fleck*.36,1.2,turn+1.8*(fleck-.5),fleck,'stream-sill');
    }
    addStone('block',x+tx*2-tz*width*.45,z+tz*2+tx*width*.45,.42+rise*.48,1.1,turn+.72,seed,'stream-sill');
  }
  for (const sites of stoneTiles.values()) {
    const form = sites[0].form;
    const detailed = fieldRockForms.includes(form);
    const small=form==='cobble'||form==='scree';
    const material = detailed ? (small?screeMaterial:distantRockMaterial)
      : form==='block'?talusMaterial:form==='pavement'?shoreRockMaterial:rockMaterialSolid;
    const nearGeometry = shareGeometry(sites[0].geometry);
    const mesh = freezeStatic(new THREE.InstancedMesh(nearGeometry, material, sites.length));
    mesh.name = 'Boulders: ' + form;
    // The hiker's existing local shadow must follow a step onto stone.
    // Distant copies are replaced by a separate close batch below.
    mesh.receiveShadow=!(detailed && views);
    if (detailed) {
      mesh.userData.fieldForm = form;
      mesh.userData.nearGeometry = nearGeometry;
      mesh.userData.farGeometry = shareGeometry(fieldProps[form+'-far']);
      if (views) mesh.geometry=mesh.userData.farGeometry;
    }
    mesh.userData.reach=detailed ? (small?screeReach:fieldReach) : form==='block'?talusReach:stoneReach;
    sites.forEach((stone, j) => {
      const {matrix,seed,wetTint}=stone;
      stone.mesh=mesh;
      stone.slot=j;
      mesh.setMatrixAt(j, matrix);
      mesh.setColorAt(j, color.setRGB(0.82 + seed * 0.25, 0.85 + seed * 0.2, 0.87 + seed * 0.18).multiplyScalar(wetTint));
    });
    mesh.computeBoundingSphere();
    if (ridges) {
      mesh.computeBoundingBox();
      mesh.boundingBox.expandByScalar(3);
      mesh.userData.inRange=true;
    }
    terrainGroup.add(mesh);
    rockTiles.push(mesh);
  }
  stoneTiles.clear();

  const TILE = 1280, TREE_SPACING = 24, tileMap = new Map();
  // These seeded Arrayanes carry birds along Ruta 7. Keep the live
  // supporting trunks in the prefix drawn even on Low.
  const perches=[
    {x:8298.37,z:4120.97}, // jay pair
    {x:8807.7035,z:4250.4856}, // feeding fork
    {x:8808.5699,z:4261.8361}, // opposite shelter
  ];
  for (let iz = Math.ceil((-depth / 2 + 45) / TREE_SPACING); !previewTerrain && iz < (depth / 2 - 45) / TREE_SPACING; iz++) {
    for (let ix = Math.ceil((-origin + 45) / TREE_SPACING); ix < (width - origin - 45) / TREE_SPACING; ix++) {
      const r = hash(ix + 401, iz + 19);
      if (r < .12) continue;
      const x = (ix + hash(ix + 31, iz + 7) * .82) * TREE_SPACING;
      const z = (iz + hash(ix + 17, iz + 71) * .82) * TREE_SPACING;
      const gx = (x + origin) / cell, gy = (depth / 2 - z) / cell;
      const i = Math.round(gy) * nx + Math.round(gx);
      const density=valleyWood(i,x,z);
      if (forests[i] <= .89 || slopes[i] >= 45+8*density) continue;
      const grove = noise(x/82,z/82);
      if(forests[i]+(grove-.5)*.50 < 1.03) continue;
      // A seed tree can have a nearby companion. Broken margins and denser
      // pockets persist from the detailed trees to the distant canopy.
      const companions = (grove>.52 && r>.46 ? 1 : 0) + Math.floor(density*(2.5+2*grove)+hash(ix,iz+127));
      for(let k=0;k<=companions;k++) {
        const theta=6.283*r+k*2.4, radius=6.8+hash(ix+61*k,iz)*8.2;
        const px=x+(k>1 ? radius*Math.cos(theta) : k ? (hash(ix,iz+37)-.5)*23 : 0);
        const pz=z+(k>1 ? radius*Math.sin(theta) : k ? (hash(ix+37,iz)-.5)*23 : 0);
        const site=Math.round((depth/2-pz)/cell)*nx+Math.round((px+origin)/cell);
        const local=valleyWood(site,px,pz);
        if(k>1 && local<.15)continue;
        if(forests[site]<.86 || slopes[site]>=45+8*local || nonVegetated(coverClasses?.[site]) || wetBed(px,pz) || onTrail(px,pz)) continue;
        const ground=sampleBase(px,pz);
        if(rockSurface.heightAt(px,pz,ground)>ground+.16)continue;
        const seed=hash(ix+743+k*79,iz+401);
        const shelter=1+.25*smoothstep(1.16,1.85,forests[site]);
        const h=(3.6+seed*4.8)*shelter*(k?.78:1)*heightGain(site,px,pz);
        const turn=hash(ix+k,iz+177)*Math.PI*2;
        if (overhangsTrail(site,px,pz,h,turn) || (withEastValley && withFieldSites && valleySightline(px,pz,Math.min(1.5,h*.14)))) continue;
        const tx=Math.floor((px+origin)/TILE), tz=Math.floor((pz+depth/2)/TILE), key=`${tx},${tz}`;
        if(!tileMap.has(key)) tileMap.set(key,{tx,tz,trees:[]});
        const tree={x:px,z:pz,y:ground,r:seed,local,h,
          turn,rank:hash(ix+911+k*67,iz+209)};
        if(withEastValley && px>8298 && px<8809 && pz>4120 && pz<4262){
          const site=perches.find(p=>Math.abs(px-p.x)<.1 && Math.abs(pz-p.z)<.1);
          if(site){
            tree.rank=-1;
            site.tree=tree;
          }
        }
        tileMap.get(key).trees.push(tree);
      }
    }
    if (iz % 160 === 0) await yieldFrame();
  }
  // Use the finished surface so mapped outcrops, ridges and wet beds
  // have priority. Extra tiles keep the old quality subsets unchanged.
  let groves, extraCapacity=()=>0;
  if(withGroves && !previewTerrain){
    const {plantGroves,groveSpacing}=await import('./vegetation/groves.js');
    onProgress(68,'Growing Polylepis across the highlands…');
    groves=await plantGroves({tiles:tileMap,hash,noise,yieldFrame,
      ground(x,z,h){
        if(Math.abs(x-centerX)>width/2-45 || Math.abs(z)>depth/2-45)return;
        const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
        const land=coverClasses?.[i];
        if(nonVegetated(land) || land===COVER.pasture || land===COVER.agriculture ||
           slopes[i]>=45 || wetlands?.field[i]>93 || banks.peat[i]>.49 ||
           banks.meadow[i]>.45 || nearTrail.clearance(x,z)<Math.max(2,h*.64))return;
        return turfAt(x,z);
      },
      add(tree){
        const tx=Math.floor((tree.x+origin)/TILE),tz=Math.floor((tree.z+depth/2)/TILE);
        const key='grove:'+tx+','+tz;
        if(!tileMap.has(key))tileMap.set(key,{tx,tz,trees:[]});
        tileMap.get(key).trees.push(tree);
      }
    });
    const count=groves.stats.trees;
    extraCapacity=range=>Math.min(count,infillCapacity(range,groveSpacing));
  }
  onProgress(70, 'Keeping near and distant woodland in place');
  let forestTileIndex = 0;
  for (const data of tileMap.values()) {
    // Prefixes of a deterministic ordering give quality presets a coherent
    // subset. Moving the camera never changes density or relocates instances.
    data.trees.sort((a,b) => a.rank - b.rank);
    const count = data.trees.length;
    const nearCrowns = freezeStatic(new THREE.InstancedMesh(shareGeometry(plants.woodland),crownMaterial,count));
    const farCrowns = freezeStatic(new THREE.InstancedMesh(shareGeometry(plants.distant),farCrownMaterial,count));
    const limits=views && crownLimits(count);
    if(limits)farCrowns.geometry.setAttribute('crownLimit',new THREE.InstancedBufferAttribute(limits,1));
    const tileGroup = freezeStatic(new THREE.Group()); tileGroup.name = `Resident woodland ${data.tx},${data.tz}`;
    nearCrowns.name='Woodland silhouettes';farCrowns.name='Distant woodland silhouettes';
    nearCrowns.renderOrder=DRAW_ORDER.woodland;farCrowns.renderOrder=DRAW_ORDER.skyline;
    for (let j=0;j<count;j++) {
      const {x,y,z,h,r,turn,local}=data.trees[j];
      position.set(x,y,z);rotation.setFromAxisAngle(up,turn);scale.setScalar(h);
      matrix.compose(position,rotation,scale);
      color.setRGB(.72+r*.27-local*.17,.76+r*.28-local*.07,.69+r*.28-local*.08);
      nearCrowns.setMatrixAt(j,matrix);nearCrowns.setColorAt(j,color);
    }
    // A felled tree changes one transform at all viewing distances.
    farCrowns.instanceMatrix=nearCrowns.instanceMatrix;
    farCrowns.instanceColor=nearCrowns.instanceColor;
    for (const mesh of [nearCrowns,farCrowns]) mesh.computeBoundingSphere();
    tileGroup.add(nearCrowns,farCrowns);vegetationGroup.add(tileGroup);
    // The sphere includes terrain relief; this ensures above-ground transitions
    // use actual distance, not an arbitrary camera-height switch.
    const bounds=new THREE.Box3().setFromObject(tileGroup), sphere=bounds.getBoundingSphere(new THREE.Sphere());
    forestTiles.push({group:tileGroup,nearCrowns,farCrowns,count,limits,sphere,bounds:bounds.expandByScalar(11),activeCount:count,trees:data.trees});
    if (++forestTileIndex % 30 === 0) await yieldFrame();
  }
  const globalTrees=forestTiles.reduce((total,tile)=>total+tile.count,0);
  if(views){
    const scale=compactSky || terrainTextureSize && terrainTextureSize<Math.max(2*nx,3*ny) ? 1 : 2;
    const relief=crags.geometries.concat(fixedTiles.filter(tile=>tile.nearCount).map(tile=>tile.mesh.geometry));
    const rises=includeHighGround(meta,heights,BASE,alpine.uMassif.value,relief);
    if(!terrainTextureSize || terrainTextureSize>=Math.max(nx,ny*2)){
      const atlas=terrainLightAtlas(meta,heights,habitat,ledgeSets,forestTiles,scale,rises);
      landTexture=new THREE.DataTexture(atlas.data,atlas.width,atlas.height);
      landTexture.minFilter=landTexture.magFilter=THREE.LinearFilter;
      landTexture.needsUpdate=true;
      updateLedgeField=ledgeField(meta,landTexture,ledgeSources,rockSurface,ledgeWindow.value);
    }
    ledgeSets=null;
  }
  // A sparse layer keeps grass and rocks visible beyond the close detail.
  function groundBatch(capacity, layer) {
    const geometry = plants.ground(layer !== 'grass-infill');
    geometry.setAttribute(
      'plantKind',
      new THREE.InstancedBufferAttribute(new Uint8Array(capacity), 1).setUsage(THREE.DynamicDrawUsage),
    );
    return bufferedMesh(
      geometry,
      distanceMaterial(plants.material('ground', wind), layer),
      capacity,
      'Páramo ground plants',
    );
  }
  const grassMesh = groundBatch(28000, 'grass');
  const localRocks = bufferedMesh(shareGeometry(shapes.block), rockMaterial('detail-rock'), 3600, 'Loose scree');
  localRocks.receiveShadow=true;
  const rockSmash=createRockSmash({surface:rockSurface,ground:sampleBase,loose:localRocks,parent:terrainGroup});
  const detailGroup = freezeStatic(new THREE.Group());
  detailGroup.name = 'Buffered grass detail';
  const tuftSources=[drawBatch(grassMesh,distanceUniforms.uGrassEnd,{mixed:true,upright:true,travel:9})];
  detailGroup.add(tuftSources[0]);
  vegetationGroup.add(detailGroup);
  terrainGroup.add(drawBatch(localRocks,distanceUniforms.uGrassEnd));
  const hillside=views && groundBatch(58500,'grass-skirt');
  if(hillside){
    hillside.name='Hillside grass';
    hillside.userData.vegetationLayer='tussock';
    const sides=drawBatch(hillside,distanceUniforms.uSwardEnd,{upright:true,travel:12});
    sides.userData.vegetationLayer='tussock';
    // These clumps also need modeled blades up close, or they vanish there.
    tuftSources.push(sides);
    detailGroup.add(sides);
  }
  const infillTussocks = groundBatch(MAX_INFILL.grass, 'grass-infill');
  const rosetteMaterial = distanceMaterial(
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }),
    'rosette-infill',
  );
  const puyaCapacity = Math.ceil(MAX_INFILL.grass * 0.25);
  const puyas = plants.puyas.map((geometry, i) =>
    bufferedMesh(geometry, rosetteMaterial, puyaCapacity, i ? 'Flowering Puya' : 'Basal Puya rosette'),
  );
  const modelMaterial = distanceMaterial(plants.material('close'), 'tree-infill');
  const treeCapacity = MAX_INFILL.trees + extraCapacity(INFILL_RANGES.high.trees) + (withEastValley?7:2) * infillCapacity(INFILL_RANGES.high.trees + 16, TREE_SPACING);
  const modeledTrees = plants.trees.map((g, i) =>
    bufferedMesh(g, modelMaterial, treeCapacity, i>=firstLower
      ? 'Montane woodland '+canopyNames[i-firstLower] : `Forked Polylepis ${i + 1}`),
  );
  // The Polylepis fallback may still share the original crown material.
  const evergreenCrown=arborMap?fieldTrees.crown.clone():fieldTrees?.crown;
  if(arborMap){
    evergreenCrown.map=arborMap;
    evergreenCrown.onBeforeCompile=fieldTrees.crown.onBeforeCompile;
  }
  // Keep the bark and moss shader before adding the instanced distance pass.
  const barkShader=fieldTrees?.wood.onBeforeCompile;
  const fieldMaterials = fieldTrees ? [distanceMaterial(fieldTrees.wood, 'field-wood'), distanceMaterial(evergreenCrown, 'field-crown')] : [];
  const compoundCrown=fieldTrees && fieldTrees.paperCrown!==evergreenCrown
    ? distanceMaterial(fieldTrees.paperCrown,'field-crown') : fieldMaterials[1];
  if(fieldTrees && plants.trees.length>firstLower)fieldMaterials.push(distanceMaterial(new THREE.MeshBasicMaterial({
    vertexColors:true,side:THREE.DoubleSide,
  }),'field-crown'));
  const fieldCapacity = extraCapacity(fieldTreeEnd) + infillCapacity(fieldTreeEnd, INFILL_TREE_SPACING) + (withEastValley?7:2) * infillCapacity(fieldTreeEnd+16, TREE_SPACING);
  const fieldBatches = fieldTrees?.forms.map((parts, i) => parts.map((g, j) => {
    const label=i<firstLower ? `Taller Polylepis ${i+1}` : 'Montane woodland '+canopyNames[i-firstLower];
    const pinnate=j===1 && i<firstLower;
    const batch = bufferedMesh(g, pinnate?compoundCrown:fieldMaterials[j], fieldCapacity, label+' '+['wood','crown','epiphytes'][j]);
    return batch;
  })) ?? [];
  const fieldGroup = freezeStatic(new THREE.Group());
  const fieldMeshes = fieldBatches.flat();
  for(let i=0;i<fieldBatches.length;i++){
    const shapes=views && i<firstLower && woodlandDetail(fieldTrees.forms[i]);
    for(const [j,batch] of fieldBatches[i].entries()){
      const shape=shapes?shapes[j]:batch.geometry;
      const display=drawBatch(batch,distanceUniforms.uFieldEnd,{shape});
      display.renderOrder=DRAW_ORDER.tree;
      fieldGroup.add(display);
    }
  }
  const fungiMaterial = withPlantTextures ? lightRocks(new THREE.MeshLambertMaterial({vertexColors:true})) : null;
  function fungiBatches(forms,capacity) {
    return forms.map(form => bufferedMesh(shareGeometry(fieldProps[form]),fungiMaterial,capacity,form));
  }
  const barkFungi = fungiMaterial ? fungiBatches(barkForms,fieldCapacity*3) : [];
  const rockFungi = fungiMaterial ? fungiBatches(ledgeForms,96) : [];
  for (const mesh of [...rockFungi,...barkFungi]) vegetationGroup.add(mesh);
  const rockColonies = new WeakMap();
  function fungiOnStone(stone) {
    if (!stone.fungus) return [];
    if (!rockColonies.has(stone)) {
      const geometry=fieldProps[stone.fungus];
      const colony=colonyMatrices(stone.geometry,stone.matrix,false,stone.contacts)
        .filter(({elements:e}) => e[13] >= sampleBase(e[12],e[14]))
        .map(matrix => ({geometry,matrix}));
      rockColonies.set(stone,colony);
    }
    return rockColonies.get(stone);
  }
  let lastColonyVersion=-1, lastRockRevision=-1;
  const lastRockEye = new THREE.Vector3(Infinity,Infinity,Infinity);
  const rockCentre = new THREE.Vector3();
  const detailForward = new THREE.Vector3(),nextInfill={x:0,z:0};
  const fieldCandidates = [];
  // Only the focused roots pick up the additional bark, terminals and
  // lichens. They inherit the original sun, wind, weather and sightline.
  const observedWood=views&&fieldTrees?observationGrove(
    vegetationGroup,fieldTrees,distanceMaterial(fieldTrees.observationMaterial,'field-wood'),
    root=>plantCuts.cutAt(root)
  ):null;
  const lastFieldEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const infillGroup = freezeStatic(new THREE.Group());
  infillGroup.name = 'Nearby vegetation';
  infillGroup.visible = false;
  const infillMeshes = [infillTussocks,...puyas,...modeledTrees];
  const tuftView=drawBatch(infillTussocks,distanceUniforms.uGrassInfillEnd,{mixed:true,upright:true,travel:5.5});
  tuftSources.push(tuftView);
  infillGroup.add(tuftView);
  for(const mesh of puyas)infillGroup.add(drawBatch(mesh,distanceUniforms.uRosetteEnd,{travel:3,layer:'puya'}));
  const canopyMaterial = views && distanceMaterial(plants.material('woodland'),'tree-canopy');
  for (const mesh of modeledTrees) {
    const stand=drawBatch(mesh,distanceUniforms.uModelEnd,fieldTrees ? {start:distanceUniforms.uFieldStart} : undefined);
    stand.renderOrder=DRAW_ORDER.infill;
    infillGroup.add(stand);
    if (!views) continue;
    const canopy=drawBatch(mesh,distanceUniforms.uTreeInfillEnd,{
      start:distanceUniforms.uModelStart,shape:plants.woodland,material:canopyMaterial,name:'Polylepis canopy',
    });
    canopy.renderOrder=DRAW_ORDER.canopy;
    infillGroup.add(canopy);
  }
  vegetationGroup.add(infillGroup, fieldGroup);
  fieldGroup.visible = false;
  // The plain infill trees cast all of the shade, at every distance.
  const casterSheet=views && fieldTrees && new THREE.MeshBasicMaterial({map:plants.texture,alphaTest:.25,side:THREE.DoubleSide});
  const casterDepthMaterial=casterSheet && casterDepth('grove-'+Boolean(arborMap),bindSway,
    'swayCrown(transformed,(modelMatrix*instanceMatrix[3]).xz);',arborMap && (shader=>{
      // Negative U marks a montane spray, on its own sheet.
      shader.uniforms.uMontaneSprays={value:arborMap};
      shader.fragmentShader='uniform sampler2D uMontaneSprays;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        if(vMapUv.x<0.)diffuseColor*=texture2D(uMontaneSprays,vec2(-vMapUv.x,vMapUv.y));
        else{
          #include <map_fragment>
        }
      `);
    }));
  const treeCasters=casterSheet ? plants.trees.map((geometry,i)=>
    treeCaster(geometry,casterSheet,casterDepthMaterial,256,'Tree shade '+(i+1))) : [];
  const casterGroup=freezeStatic(new THREE.Group());
  casterGroup.name='Tree shade';casterGroup.visible=false;
  for(const caster of treeCasters)casterGroup.add(caster.mesh);
  vegetationGroup.add(casterGroup);
  let castFrom=-1,castCuts=-1;
  function fillCasters(area){
    castFrom=area.revision;castCuts=plantCuts.revision;
    for(const caster of treeCasters)caster.clear();
    for(const tree of fieldCandidates){
      if(!area.covers(tree.x,tree.y,tree.z,tree.h) || plantCuts.cutAt(tree)?.felled)continue;
      treeCasters[tree.habit].add(tree.matrix);
    }
    for(const caster of treeCasters)caster.commit();
  }
  let treeShadowsActive = false;
  function canopyCover(x,z) {
    if (!vegetationEnabled || !fieldGroup.visible) return 0;
    let weight=0;
    for (const tree of fieldCandidates) {
      const d2=(tree.x-x)**2+(tree.z-z)**2;
      if (d2>=144 || plantCuts.cutAt(tree)?.felled) continue;
      weight+=(1-d2/144)**2;
    }
    return smoothstep(.7,5.3,weight);
  }
  function treesNear(x, z, radius = 16) {
    if (!vegetationEnabled || !fieldGroup.visible) return false;
    const r2 = radius * radius;
    for (const tree of fieldCandidates) {
      if ((tree.x - x) ** 2 + (tree.z - z) ** 2 <= r2 && !plantCuts.cutAt(tree)?.felled) return true;
    }
    return false;
  }
  // area: the window that playerShadows keeps ahead of the lens
  function setTreeShadows(active, area, strength=1) {
    treeShadowsActive = Boolean(active && vegetationEnabled && fieldGroup.visible && scenery.shadows);
    casterGroup.visible = treeShadowsActive;
    alpine.uTreeShade.value = treeShadowsActive && casterSheet ? strength : 0;
    world.valleyForest?.cast(treeShadowsActive ? area : null);
    if (treeShadowsActive && (castFrom!==area.revision || castCuts!==plantCuts.revision)) fillCasters(area);
  }

  let infillX = Infinity, infillZ = Infinity, loadedGrassRange = 0;
  let nativeTussocks=0;
  let lastDetailX=Infinity,lastDetailZ=Infinity,lastDetailAt=-10;
  let activeNearTiles=0,activeFarTiles=0;
  const treeArtwork = variation => variation < .55 ? 'polylepis-zigzag-3' : 'polylepis-windswept-42';
  function visitResidentTrees(cx, cz, range, visit) {
    // A dense grove can contain thousands of roots. Reject whole tiles
    // in the horizontal plane before scanning the active quality subset.
    const rangeSq=range*range;
    for (const tile of forestTiles) {
      const {min,max}=tile.bounds;
      if(cx+range<min.x || cx-range>max.x || cz+range<min.z || cz-range>max.z)continue;
      for (let i = 0; i < tile.activeCount; i++) {
        const tree = tile.trees[i];
        const dx=tree.x-cx,dz=tree.z-cz;
        if (dx*dx+dz*dz <= rangeSq) visit(tree,tile);
      }
    }
  }

  // Shore and stream cuts can be near vertical inside a gently sloping
  // grid cell. Check the local rooting surface only on fitted patches.
  function supportsTurf(x,z,y) {
    const gx=(x+origin)/cell, gy=(depth/2-z)/cell;
    const ix=Math.floor(gx), iy=Math.floor(gy);
    // Avoid materializing full triangle patches for individual blades.
    if (!shore.patchAt(ix,iy,gx-ix+gy-iy<=1?0:1) &&
        !beds?.has(ix,iy) && !bankFills?.has(ix,iy) && !meadowBank?.has(ix,iy) &&
        !osoBed?.has(ix,iy) && !cascadeBed?.has(ix,iy)) return true;
    const dx=sampleBase(x+.35,z)-y, dz=sampleBase(x,z+.35)-y;
    return dx*dx+dz*dz < .42*.42;
  }
  const bankPlantable = (i,land,x,z) => (!nonVegetated(land) || (land===COVER.water && banks.peat[i]>.13)) && !togllacocha?.onWaterline(x,z);
  const cushionPatch=i=>(banks.peat[i]>.49 || wetlands?.field[i]>122 || coverClasses?.[i]===COVER.pasture) &&
    cushionHabitat(heights[i],slopes[i],field?.zones[i]&15);
  // Peat at Togllacocha stands above the terrain mesh. Seat both the
  // plants and the grass around them on the same triangles as the hiker.
  const floraGround=(x,z,y=sampleBase(x,z))=>Math.max(y,togllacocha?.heightAt(x,z)??-Infinity);
  const plotX=(ix,iz,spacing)=>(ix+hash(ix+161,iz+73))*spacing;
  const plotZ=(ix,iz,spacing)=>(iz+hash(ix+97,iz+193))*spacing;
  const plotRoll=(ix,iz)=>hash(ix+59,iz+277);
  const floraSpacing=4.1;
  // The ferns and litter interrupt both layers of grass under the trees.
  const valleySward=(x,z)=>withEastValley&&withFieldSites&&x>11000&&z>4900?1-.94*fernFloor(x,z):1;
  // Peat hollows carry low turf between tall banks. Use the same stable
  // seed grid as the flowers, even if their detail level changes or a
  // visitor cuts a plant. Roots and surrounding tufts never jump on a pan.
  function grassHeight(i,x,z){
    let fen=1;
    const mat=mats?.at(x,z)??0;
    if(wetlands?.field[i]>28 || mat>.28) {
      const wet=Math.max(mat,wetlands.at(x,z))*(.63+.73*hollowAt(x,z,noise));
      fen=1-.91*smoothstep(.43,1.03,wet);
    }
    if(withFieldSites && Math.abs(x-2100)<130 && Math.abs(z+2280)<79)fen=Math.min(fen,illincochaTurf(x,z));
    fen=Math.min(fen,valleySward(x,z));
    if(togllacocha && Math.abs(x)<180 && Math.abs(z+150)<125){
      const turf=meadowCover(x,z);
      if(turf>0)return Math.min(1-.79*turf,fen);
    }
    if(!cushionPatch(i))return fen;
    const r=2.15,step=floraSpacing;
    let d2=r*r;
    const endX=Math.floor((x+r)/step),endZ=Math.floor((z+r)/step);
    for(let iz=Math.floor((z-r)/step);iz<=endZ;iz++){
      for(let ix=Math.floor((x-r)/step);ix<=endX;ix++){
        if(plotRoll(ix,iz)>.48)continue;
        d2=Math.min(d2,(plotX(ix,iz,step)-x)**2+(plotZ(ix,iz,step)-z)**2);
      }
    }
    const low=.08+.105*noise(x*2.71,z*2.63);
    return Math.min(fen,low+(1-low)*smoothstep(.86,r,Math.sqrt(d2)));
  }
  function streamPlantable(x,z,y) {
    const i=Math.round((depth/2-z)/cell)*nx+Math.round((x-centerX+width/2)/cell);
    return heights[i]<=4450 && slopes[i]<=37 && bankPlantable(i,coverClasses?.[i],x,z) && supportsTurf(x,z,y);
  }
  function groundArtwork(zone, elevation, variation, land) {
    if (land === COVER.pasture || land === COVER.agriculture) return 'paramo-tussock';
    if ((land === COVER.shrubAndHerb || land === COVER.nativeForest) && variation > .52 && elevation < 3940) return 'gynoxys-shrub';
    if (land === COVER.shrubAndHerb && variation > .52 && elevation <= 4150) return 'chuquiraga-sprig';
    if (zone === 1 && variation > .55) return 'paramo-cushion';
    if ((zone === 0 || zone === 2) && variation > .85 && elevation >= 3600 && elevation <= 4300) return 'puya-rosette';
    if (zone === 0 && variation > .65 && elevation <= 4150) return 'chuquiraga-sprig';
    return 'paramo-tussock';
  }

  function groundForm(i, x, z, variation) {
    const land = coverClasses?.[i],
      damp = habitat[i * 4 + 2] / 255,
      patch = noise(x / 16, z / 16);
    if (belt(i,x)) {
      // The dry tussocks and rounded high páramo cushions give way to
      // shorter green groundcover, with shrubs in the canopy openings.
      return variation < .11+.21*patch ? PLANT.shrub : PLANT.green;
    }
    if (cushionPatch(i))return PLANT.green;
    if (wetlands?.field[i]>93) return variation<.48+.42*patch ? PLANT.green : PLANT.straw;
    if (banks.meadow[i]>.34 && land!==COVER.agriculture) {
      if (variation>.86 && patch>.43) return PLANT.puya;
      if (variation<.075 && damp>.51) return PLANT.cushion;
      if (variation>.80 && patch<.34) return PLANT.shrub;
      return variation<.21+.18*(1-patch) ? PLANT.green : PLANT.straw;
    }
    if (land === COVER.pasture || land === COVER.agriculture) return PLANT.green;
    if (forests[i] > 1.32 && slopes[i] < 39) {
      if (variation < 0.16 + patch * 0.3) return PLANT.shrub;
      return variation < 0.58 ? PLANT.cushion : PLANT.green;
    }
    if (damp > 0.3 && variation < 0.12 + patch * 0.17) return PLANT.cushion;
    if (heights[i] > 3560 && heights[i] < 4310 && variation > 0.9 - patch * 0.07 && damp < 0.7)
      return PLANT.puya;
    if (heights[i] < 4170 && variation < 0.036 + patch * (land === COVER.shrubAndHerb ? 0.35 : 0.12))
      return PLANT.shrub;
    return variation + patch * 0.47 < 0.25 + damp * 0.83 ? PLANT.green : PLANT.straw;
  }
  const plantProportions = [
    [1.26, 0.96],
    [1.11, 0.88],
    [1.28, 0.4],
    [1.24, 1.17],
    [1.03, 1.16],
  ];
  const artworkByForm = ['paramo-tussock', 'paramo-tussock', 'paramo-cushion', 'puya-rosette', 'gynoxys-shrub'];
  function placeGround(mesh, j, kind, x, y, z, turn, size, orientation) {
    const shape=plantProportions[kind];
    uprightRoot(mesh.instanceMatrix.array,j,x,y-.025,z,turn,size*shape[0],size*shape[1],orientation);
    mesh.geometry.attributes.plantKind.array[j]=kind;
  }
  const trailPlantTiles = makeTrailPlantTiles(meta,banks,{
    hash, noise, ground:sampleBase,
    canGrow(x,z,i) {
      if (!bankPlantable(i,coverClasses?.[i],x,z) || slopes[i]>43 || onTrail(x,z) || wetBed(x,z)) return false;
      const y=sampleBase(x,z);
      return grassHeight(i,x,z)>.75 && rockSurface.heightAt(x,z,y)<y+.10 && supportsTurf(x,z,y);
    },
  });
  const shoreGrassMaterial = withPlantTextures ? distanceMaterial(plants.material('ground',wind),'shore-grass') : null;
  if (withPlantTextures) {
    // Each tile shares the grass-cross geometry and material. Roots are world-fixed through camera changes.
    const template=plants.ground(true);
    for(const tile of trailPlantTiles) {
      const geometry=new THREE.BufferGeometry();
      for(const [name,attribute] of Object.entries(template.attributes)) geometry.setAttribute(name,attribute);
      geometry.setIndex(template.index);
      geometry.setAttribute('plantKind',new THREE.InstancedBufferAttribute(new Uint8Array(tile.sites.length),1));
      const mesh=freezeStatic(new THREE.InstancedMesh(geometry,shoreGrassMaterial,tile.sites.length));
      mesh.name='Shore tussocks and rosettes';
      tile.sites.forEach((plant,j)=>{
        placeGround(mesh,j,plant.kind,plant.x,plant.y,plant.z,plant.turn,plant.size);
        const light=.46+.40*noise(plant.x/16,plant.z/12)+.14*hash(plant.x,plant.z);
        mesh.setColorAt(j,color.setRGB(light*.93,light*.88,light*.78));
      });
      mesh.computeBoundingSphere();
      tile.mesh=mesh;
      const display=drawBatch(mesh,distanceUniforms.uShoreGrassEnd,{travel:5,mixed:true,upright:'tinted',layer:'shore'});
      vegetationGroup.add(display);
      tuftSources.push(display);
    }
  }
  function placeModel(x, y, z, turn, h, r) {
    const habit = woodlandHabit(x,z);
    const mesh = modeledTrees[habit];
    position.set(x, y, z);
    rotation.setFromAxisAngle(up, turn);
    scale.setScalar(h);
    mesh.setMatrixAt(mesh.count, matrix.compose(position, rotation, scale));
    color.setRGB(0.72 + r * 0.27, 0.76 + r * 0.28, 0.69 + r * 0.28);
    mesh.setColorAt(mesh.count++, color);
    // The camera can move one infill step on each axis before the next rebuild.
    if (fieldTrees && Math.hypot(x-infillX, z-infillZ) <= fieldTreeEnd + Math.SQRT2 * INFILL_STEP + 4) {
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      const sheltered=colonyHabitat(i,false);
      const fungus=hash(x,z) < .08+.50*sheltered ? Math.floor(hash(x+143,z+331)*barkForms.length) : -1;
      fieldCandidates.push({x, y, z, h, habit, fungus, matrix: matrix.clone(), color: color.clone()});
    }
  }

  function uploadPlants(mesh){
    if(!mesh.count)return;
    const attr=mesh.instanceMatrix;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,mesh.count*16);
    attr.needsUpdate=true;
  }

  let lastCutRevision=-1,drips;
  function updateFieldTrees(eye) {
    if (eye.distanceToSquared(lastFieldEye) < 9 && lastCutRevision===plantCuts.revision) return;
    lastCutRevision=plantCuts.revision;
    lastFieldEye.copy(eye);
    if(drips?.drops.visible)drips.fill(fieldCandidates,eye,plantCuts);
    for (const batch of barkFungi) batch.count=0;
    for (const mesh of fieldMeshes) mesh.count = 0;
    for (const tree of fieldCandidates) {
      const distanceSq=(tree.x-eye.x)**2+(tree.y-eye.y)**2+(tree.z-eye.z)**2;
      if (distanceSq > (distanceUniforms.uFieldEnd.value + 3)**2) continue;
      if (distanceSq < 16**2 && tree.fungus >= 0 && !plantCuts.cutAt(tree)?.felled) {
        const batch=barkFungi[tree.fungus];
        for (const mount of colonyMatrices(fieldTrees.forms[tree.habit][0],tree.matrix,true)) {
          batch.setMatrixAt(batch.count++,mount);
        }
      }
      for (const mesh of fieldBatches[tree.habit]) {
        mesh.setMatrixAt(mesh.count, tree.matrix);
        mesh.setColorAt(mesh.count++, tree.color);
      }
    }
    for (const batch of barkFungi) uploadPlants(batch);
    for (const mesh of fieldMeshes) {
      if (!mesh.count) continue;
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }

  const detailSpacing=()=>scenery.vegetation==='low'?17:scenery.vegetation==='medium'?13:11.5;
  let horizon;
  function horizonCells(spacing){
    return habitatCells({name:'Hillside',spacing,limit:384,sample(ix,iz){
      const x=(ix+hash(ix+31,iz+7))*spacing,z=(iz+hash(ix+17,iz+71))*spacing;
      if(Math.abs(x-centerX)>width/2-45 || Math.abs(z)>depth/2-45)return;
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      const land=coverClasses?.[i];
      if((land===COVER.water && banks.peat[i]<.13) || land===COVER.built)return;
      const y=turfAt(x,z);
      if(y===undefined)return;
      const r=hash(ix,iz),exposure=habitat[i*4]/255,seed=hash(ix+15,iz+91);
      const plant=slopes[i]<41 && r>(land===COVER.agriculture?.58:.15) && bankPlantable(i,land,x,z);
      const stone=seed<.026+exposure*.34+(zones[i]===1?.038:0);
      if(!plant&&!stone)return;
      const short=land===COVER.pasture && banks.meadow[i]<.35 || land===COVER.agriculture;
      return {x,y,z,i,r,seed,kind:plant?groundForm(i,x,z,r):-1,
        size:(.6+hash(ix+51,iz+18)*.8)*(short?.58:1)*grassHeight(i,x,z),
        stone:stone?.16+hash(ix+61,iz+18)**2*(.40+.47*exposure):0};
    }});
  }
  function rebuildDetail(cx,cz) {
    let ng=0,nr=0;
    const snap=80,centerX=Math.round(cx/snap)*snap,centerZ=Math.round(cz/snap)*snap;
    lastDetailX=centerX;lastDetailZ=centerZ;
    const artEnabled=vegetationEnabled && distanceUniforms.uPlantArtwork.value>0;
    if(artEnabled)artwork.clear();
    const spacing=detailSpacing();
    if(!horizon || horizon.spacing!==spacing)horizon=horizonCells(spacing);
    const maxGrass=grassMesh.instanceMatrix.count,maxRocks=localRocks.instanceMatrix.count;
    const artLimitSq=(GROUND_ART_RANGE+ART_BUFFER)**2;
    horizon.visit(centerX,centerZ,GRASS_BUFFER_RADIUS,({x,y,z,i,r,seed,kind,size,stone},distSq)=>{
      if(vegetationEnabled && kind>=0 && ng<maxGrass){
        placeGround(grassMesh,ng++,kind,x,y,z,r*6.283,size*(forests[i]>1?.77:1));
        if(artEnabled && distSq<=artLimitSq)
          artwork.place(groundArtwork(zones[i],y+BASE,r,coverClasses?.[i]),x,y,z,r*Math.PI*2,size);
      }
      if(stone && nr<maxRocks){
        position.set(x,y-.13*stone,z);
        euler.set((seed-.3)*.3,r*6.283,(r-.5)*.2,'YXZ');
        rotation.setFromEuler(euler);
        scale.set(stone*1.15,stone*(.48+.30*r),stone*.8);
        localRocks.setMatrixAt(nr,matrix.compose(position,rotation,scale));
        localRocks.setColorAt(nr++,color.setRGB(.83+.16*r,.84+.15*r,.85+.14*r));
      }
    });
    grassMesh.count=ng;localRocks.count=nr;
    rockSmash.refill();
    grassMesh.instanceMatrix.clearUpdateRanges();
    grassMesh.instanceMatrix.addUpdateRange(0,ng*16);
    grassMesh.instanceMatrix.needsUpdate=true;localRocks.instanceMatrix.needsUpdate=true;
    grassMesh.geometry.attributes.plantKind.needsUpdate=true;
    if(localRocks.instanceColor)localRocks.instanceColor.needsUpdate=true;
    if (artEnabled) {
      visitResidentTrees(centerX,centerZ,TREE_ART_RANGE+ART_BUFFER,({x,y,z,r,turn,h})=>{
        artwork.place(treeArtwork(r),x,y,z,turn,h/5.5);
      });
      artwork.commit();
    }
  }

  // The muzzle and the short-blade scatter must agree on what can grow
  // here. Never debit a strip of open trail or the face of a boulder.
  function turfAt(x,z){
    if(onTrail(x,z) || wetBed(x,z))return;
    const y=sampleBase(x,z);
    if(rockSurface.heightAt(x,z,y,true)<=y+.14 && supportsTurf(x,z,y))return y;
  }
  function canGraze(x,z){
    const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
    return slopes[i]<=38 && turfAt(x,z)!==undefined && !sampleWater(x,z);
  }
  function scatterInfill(cx, cz, range, spacing, place, buffer = INFILL_BUFFER) {
    const radius = range + buffer;
    const maxX = Math.floor((cx + radius) / spacing);
    const maxZ = Math.floor((cz + radius) / spacing);
    for (let iz = Math.floor((cz - radius) / spacing); iz <= maxZ; iz++) {
      for (let ix = Math.floor((cx - radius) / spacing); ix <= maxX; ix++) {
        const x = plotX(ix,iz,spacing),z = plotZ(ix,iz,spacing);
        if ((x - cx) ** 2 + (z - cz) ** 2 > radius * radius) continue;
        if (Math.abs(x-centerX) > width/2 - 45 || Math.abs(z) > depth / 2 - 45) continue;
        const i = Math.round((depth / 2 - z) / cell) * nx + Math.round((x + origin) / cell);
        const y=turfAt(x,z);
        if(y!==undefined)place(x,z,i,plotRoll(ix,iz),y);
      }
    }
  }

  // Placement rules for the plants near the camera. Each candidate is seeded
  // by its world cell, so other systems (wildlife perches) can ask what grows
  // where without building meshes.
  function infillPlant(x, z, i, variation) {
    const clumps = noise(x / 19, z / 19);
    const cover = zones[i] === 3 ? .18 + clumps * .40 : .41 + smoothstep(.18,.77,clumps)*.55;
    const land = coverClasses?.[i];
    const shortGrass = (land === COVER.pasture && banks.meadow[i]<.35) || land === COVER.agriculture;
    const meadow=banks.meadow[i];
    const tussockBank=meadow*smoothstep(.30,.72,clumps);
    const density = (land === COVER.agriculture ? cover * .44 : land === COVER.shrubAndHerb ? cover * .72 : cover)+tussockBank*.17;
    if (!bankPlantable(i,land,x,z) || slopes[i] > 38 || variation > density) return null;
    const seed=hash(x + 761, z + 994);
    const size = (.60 + seed * .77) * (shortGrass ? .58 : belt(i,x) ? .72 : 1)*(1+tussockBank*.38)*grassHeight(i,x,z);
    const turn = hash(x+277,z+61) * Math.PI * 2;
    const kind=groundForm(i,x,z,hash(x+131,z+437));
    return { seed, size, turn, kind, tussockBank, flowering:seed>(meadow>.3?.965:.78) };
  }
  function infillTree(i, x, z, variation) {
    const cover = .21 + .62 * smoothstep(1.04, 1.7, forests[i]);
    if (nonVegetated(coverClasses?.[i]) || forests[i] <= 1.04 || slopes[i] >= 45 || variation > cover) return null;
    if(groves?.occupied(x,z))return null;
    const size = heightGain(i,x,z)*(.50 + hash(x + 709, z + 761) * .45) * (1+.28*smoothstep(1.16,1.85,forests[i]));
    const turn = variation * Math.PI * 2;
    if (overhangsTrail(i,x,z,5.8*size,turn) || (withEastValley && withFieldSites && valleySightline(x,z,size*.8))) return null;
    return {size,turn};
  }

  // Use the exact same candidate coordinates as wildlife queries. Mutable
  // cuts and animal visits are rebound after streaming, never cached here.
  function plots(name,spacing,limit,describe,side=12){
    return habitatCells({name,spacing,limit,side,sample(ix,iz){
      const x=plotX(ix,iz,spacing),z=plotZ(ix,iz,spacing);
      if(Math.abs(x-centerX)>width/2-45 || Math.abs(z)>depth/2-45)return;
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      const variation=plotRoll(ix,iz);
      const plant=describe(x,z,i,variation);
      if(!plant)return;
      const y=turfAt(x,z);
      if(y===undefined)return;
      plant.x=x;plant.y=cushionPatch(i)?floraGround(x,z,y):y;plant.z=z;plant.variation=variation;
      return plant;
    }});
  }
  const opening=flowerOpenings({plotX,plotZ,plotRoll},floraSpacing);
  // Sliding the source disk by 32 m reuses most of these roots. Cache
  // the immutable orientation once per resident site, never growth or cuts.
  const bunches=plots('Tussocks',TUSSOCK_SPACING,640,(x,z,i,roll)=>{
    const site=infillPlant(x,z,i,roll);
    if(site && withPlantTextures){
      site.sinHalf=Math.sin(.5*site.turn);
      site.cosHalf=Math.cos(.5*site.turn);
    }
    return site;
  });
  // On Canvas reuse the same rooted plants between the existing trail tiles.
  // Supply a single moving tile to the stamp painter, survey and cutting tools.
  const canvasSward=!withPlantTextures && {x:Infinity,z:Infinity,sites:[],meadow:true};
  if(canvasSward)trailPlantTiles.push(canvasSward);
  function canvasGrass(eye){
    if(!canvasSward)return;
    if(!vegetationEnabled||eye.y-sampleBase(eye.x,eye.z)>90){
      canvasSward.sites.length=0;
      canvasSward.x=Infinity;
      return;
    }
    if((eye.x-canvasSward.x)**2+(eye.z-canvasSward.z)**2>11**2){
      canvasSward.x=eye.x;canvasSward.z=eye.z;
      canvasSward.sites.length=0;
      bunches.visit(eye.x,eye.z,85,site=>{
        // Shrubs are already painted from their botanical plates.
        if(site.kind!==PLANT.shrub)canvasSward.sites.push(site);
      });
    }
    lead.warm(bunches,96,2,19);
  }

  // Coarse clumps overlap both the running meadow and the sparser, resident
  // horizon. Flat overhead leaves still register on an approaching slope.
  const shoulders=views && plots('Slopes',2.56,710,(x,z,i,v)=>{
    if(heights[i]>4430 || slopes[i]>39 || !bankPlantable(i,coverClasses?.[i],x,z))return;
    const heath=.62*noise(x/18,z/16)+.38*noise(x*.27,z*.20);
    const cover=.28+.60*smoothstep(.21,.68,heath);
    if(v>cover*(1-.61*habitat[i*4]/255)*(1-.62*smoothstep(1.1,1.9,forests[i])))return;
    const dye=hash(x*9+331,z*7+198),turn=6.283*hash(x*7-513,z*16);
    const size=(.57+.54*cover)*(.86+.72*dye)*(1-.63*smoothstep(4200,4430,heights[i]))*grassHeight(i,x,z);
    const kind=belt(i,x)||cushionPatch(i)||dye+.24*heath<.31+.66*habitat[i*4+2]/255 ? PLANT.green:PLANT.straw;
    return {turn,size,kind,rank:hash(x*11+22,z*27)};
  });
  let sideX=Infinity,sideZ=Infinity,sideVer=-1,sideRadius=0;
  function updateHillside(eye,height){
    const range=distanceUniforms.uSwardEnd;
    const reach=growing.reach*growing.budget, ratio=clamp((growing.density.tussock-1)*.59,0,1);
    range.value=Math.min(292,Math.round(268*reach));
    hillside.visible=growing.extra && ratio>0 && height<range.value+140;
    if(!hillside.visible){
      if(!growing.extra||!ratio){
        if(hillside.count)shoulders.clear();
        hillside.count=0;
        sideX=Infinity;
      }
      return;
    }
    const r=range.value+41;
    const margin=sideRadius-range.value-3;
    if(margin<0 || margin>67 || (eye.x-sideX)**2+(eye.z-sideZ)**2>margin**2 || sideVer!==growing.version){
      sideX=eye.x;sideZ=eye.z;sideVer=growing.version;
      sideRadius=r;
      hillside.count=0;
      shoulders.visit(sideX,sideZ,r,p=>{
        if(p.rank<ratio)placeGround(hillside,hillside.count++,p.kind,p.x,p.y,p.z,p.turn,p.size);
      });
      uploadPlants(hillside);
      hillside.geometry.attributes.plantKind.needsUpdate=true;
    }
    lead.warm(shoulders,r+31,4,37);
  }
  const copses=plots('Woodland',INFILL_TREE_SPACING,210,(x,z,i,v)=>infillTree(i,x,z,v));

  // Share tree positions between interaction, the lightweight renderer and birds.
  function visitTreesNear(cx,cz,range,visit) {
    visitResidentTrees(cx,cz,range,visit);
    scatterInfill(cx,cz,range,INFILL_TREE_SPACING,(x,z,i,variation,y)=>{
      const tree=infillTree(i,x,z,variation);
      if(tree)visit({x,y,z,turn:tree.turn,h:5.8*tree.size});
    },0);
  }

  // Wildlife perches: boulder tops, woodland crown tips and flowering Puya
  // spikes, in world space. The tips of each model are found once, at unit
  // scale, then placed with the same transform as the drawn instance.
  function topPoints(geometry, count, band) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox, pos = geometry.attributes.position;
    const cut = max.y - (max.y - min.y) * band, sectors = new Array(count).fill(null);
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      if (y < cut) continue;
      const s = Math.floor(((Math.atan2(z, x) / (Math.PI * 2)) + 1) % 1 * count) % count;
      // Prefer high, outward points: open branch tips, not the crown's middle.
      const score = y + Math.hypot(x, z) * .35;
      if (!sectors[s] || score > sectors[s].score) sectors[s] = { x, y, z, score };
    }
    return sectors.filter(Boolean).map(({ x, y, z }) => new THREE.Vector3(x, y, z));
  }
  const treePerchPoints = plants.trees.map(geometry => topPoints(geometry, 6, .22));
  const fieldPerches = fieldTrees?.forms.map(([wood]) => topPoints(wood, 6, .30));
  const puyaTop = topPoints(plants.puyas[1], 1, .02)[0], puyaFlowers = topPoints(plants.puyas[1], 5, .3);
  const perchVector = new THREE.Vector3();
  function perchesNear(cx, cz, range) {
    const out = [], inRange = (x, z) => (x - cx) ** 2 + (z - cz) ** 2 <= range * range;
    const place = (local, x, y, z, turn, scale) => {
      perchVector.copy(local).applyAxisAngle(up, turn).multiplyScalar(scale);
      return { x: x + perchVector.x, y: y + perchVector.y, z: z + perchVector.z };
    };
    for (const item of rockSurface.itemsNear(cx, cz, range)) {
      if(item.boulder?.broken)continue;
      const x = (item.box.min.x + item.box.max.x) / 2, z = (item.box.min.z + item.box.max.z) / 2;
      if (!inRange(x, z)) continue;
      const base = sampleBase(x, z), top = rockSurface.heightAt(x, z, base);
      const width = Math.min(item.box.max.x - item.box.min.x, item.box.max.z - item.box.min.z);
      if (top - base < .35 || width < .5) continue;
      out.push({ id: `rock:${x.toFixed(1)},${z.toFixed(1)}`, kind: 'rock', x, y: top, z, height: top - base });
    }
    // Loose scree drawn near the camera, from the same seeded grid as rebuildDetail.
    const spacing = detailSpacing();
    shapes.block.boundingBox ?? shapes.block.computeBoundingBox();
    const blockTop = shapes.block.boundingBox.max.y;
    for (let iz = Math.floor((cz - range) / spacing); iz <= Math.floor((cz + range) / spacing); iz++) {
      for (let ix = Math.floor((cx - range) / spacing); ix <= Math.floor((cx + range) / spacing); ix++) {
        const r = hash(ix, iz), x = (ix + hash(ix + 31, iz + 7)) * spacing, z = (iz + hash(ix + 17, iz + 71)) * spacing;
        if (!inRange(x, z) || Math.abs(x-centerX) > width/2 - 45 || Math.abs(z) > depth / 2 - 45) continue;
        const i = Math.round((depth / 2 - z) / cell) * nx + Math.round((x + origin) / cell), land = coverClasses?.[i];
        if (land === COVER.water || land === COVER.built || onTrail(x, z) || sampleWater(x, z)) continue;
        const y = sampleBase(x, z);
        if (rockSurface.heightAt(x,z,y,true)>y+.14 || !supportsTurf(x,z,y) || rockSmash.missingAt(x,z)) continue;
        const exposure = habitat[i * 4] / 255, seed = hash(ix + 15, iz + 91);
        if (seed >= .026 + exposure * .34 + (zones[i] === 1 ? .038 : 0)) continue;
        const size = .16 + hash(ix + 61, iz + 18) ** 2 * (.40 + .47 * exposure);
        const top = y - .13 * size + size * (.48 + .30 * r) * blockTop;
        if (top - y >= .2) out.push({ id: `scree:${ix},${iz},${spacing}`, kind: 'rock', x, y: top, z, height: top - y });
      }
    }
    // Plants are only perches while they are drawn.
    if (!vegetationEnabled) return out;
    const addTree = (id, x, y, z, turn, h) => {
      const nearField = fieldGroup.visible && Math.hypot(x-lastFieldEye.x, y-lastFieldEye.y, z-lastFieldEye.z) < 22;
      const habit=woodlandHabit(x,z);
      const points = (nearField ? fieldPerches : treePerchPoints)[habit].map(p => place(p, x, y, z, turn, h));
      out.push({ id, kind: 'tree', rootY:y, treeName:habit>=firstLower?'montane tree':'Polylepis', x, y: y + h, z, height: h, points });
    };
    visitTreesNear(cx,cz,range,({x,y,z,turn,h},tile)=>{
      if(!plantCuts.at(x,z)?.felled)addTree(`${tile?'tree':'itree'}:${x.toFixed(1)},${z.toFixed(1)}`,x,y,z,turn,h);
    });
    scatterInfill(cx, cz, Math.min(range, 70), TUSSOCK_SPACING, (x, z, i, variation, y) => {
      if (!inRange(x, z)) return;
      const plant = infillPlant(x, z, i, variation);
      if (!plant || plant.kind !== PLANT.puya || !plant.flowering) return;
      const top = place(puyaTop, x, y - .018, z, plant.turn, plant.size);
      out.push({ id: `puya:${x.toFixed(1)},${z.toFixed(1)}`, kind: 'puya', x, y: top.y, z, height: top.y - y, top,
        flowers: puyaFlowers.map(p => place(p, x, y - .018, z, plant.turn, plant.size)) });
    });
    return out;
  }

  // Keep just the stamps inside the texture. A cut, dig or broken rock
  // can then change its shadow without regenerating the plant buffers.
  const rootStamps=[];
  let rootsDirty=true, meadowDirty=true, lastFootprints=-1, lastStoneShade=-1;
  function recordRoot(x,z,radius,strength,crown=false){
    if(Math.max(Math.abs(x-infillX),Math.abs(z-infillZ))<floorSpan/2+radius)
      rootStamps.push(x,z,radius,strength,Number(crown));
  }
  function paintRoots(){
    // Move the shadow map together with its pixels, even when a fast
    // pass has already switched to the next disk of plant geometry.
    const texel=floorSpan/floorSize;
    floorCenter.value.set(Math.round(infillX/texel)*texel,Math.round(infillZ/texel)*texel);
    for(let i=0;i<floorData.length;i+=4)floorData[i]=floorData[i+2]=floorData[i+3]=0;
    hummocks?.roots(markRoot);
    world.valleyForest?.roots(markRoot);
    const changed=plantCuts.stats().shortened>0;
    for(let i=0;i<rootStamps.length;i+=5){
      const x=rootStamps[i], z=rootStamps[i+1];
      const width=changed ? plantCuts.at(x,z)?.width??1 : 1;
      if(width<=.05)continue;
      const radius=rootStamps[i+2]*width;
      markRoot(x,z,radius,rootStamps[i+3]*width);
      if(rootStamps[i+4])markRoot(x,z,.92*radius,.90*width,.87*radius,2);
    }
    // Place the occlusion on the real slope. The bounds include the
    // yawed footprint and second piece of split boulders and shelves.
    for (const {box,boulder} of rockSurface.itemsNear(infillX,infillZ,floorSpan/2)) {
      if (!boulder || boulder.broken) continue;
      const {min,max}=box, x=(min.x+max.x)*.5, z=(min.z+max.z)*.5;
      const radius=(max.x-min.x+max.z-min.z)*.37;
      if (radius>.28 && max.y>sampleBase(x,z)+.06){
        markRoot(x,z,(max.x-min.x)*.84+.29,.97,(max.z-min.z)*.84+.29);
        markRoot(x,z,(max.x-min.x)*.77,Math.min(.95,max.y-min.y),(max.z-min.z)*.77,3);
      }
    }
  }
  function updateFloor(deferRoots){
    const resized=lastFootprints!==plantCuts.footprintRevision;
    const changed=resized || lastStoneShade!==rockSmash.revision;
    rootsDirty ||= changed;
    meadowDirty ||= resized;
    const repaint=rootsDirty && (!deferRoots || changed);
    if(!repaint && !meadowDirty)return;
    if(repaint){paintRoots();rootsDirty=false;}
    if(meadowDirty)shadeMeadow(meadow,meadowCenter,growing.share.meadow);
    meadowDirty=false;
    lastFootprints=plantCuts.footprintRevision;
    lastStoneShade=rockSmash.revision;
    floorTexture.needsUpdate=true;
  }

  function rebuildInfill(cx, cz, workbenchPlants) {
    // Landmarks keep their layout as this small buffer follows the camera.
    // Every candidate is seeded by its world cell, even when quality changes.
    infillX = Math.round(cx / INFILL_STEP) * INFILL_STEP;
    infillZ = Math.round(cz / INFILL_STEP) * INFILL_STEP;
    rootStamps.length=0;
    rootsDirty=true;
    nativeTussocks=0;
    fieldCandidates.length = 0;
    castFrom=-1;
    lastFieldEye.set(Infinity, Infinity, Infinity);
    const grass=distanceUniforms.uGrassInfillEnd.value,trees=distanceUniforms.uTreeInfillEnd.value;
    loadedGrassRange=grass;
    const pool = workbenchPlants ? artwork.infill : null;
    if (pool) pool.clear();
    else for (const mesh of infillMeshes) mesh.count = 0;

    bunches.visit(infillX,infillZ,grass+INFILL_BUFFER,plant=>{
      const {x,y,z,turn,kind,tussockBank}=plant;
      const size=growing.extra && (kind===PLANT.green || kind===PLANT.straw)
        ? plant.size*(.32+.68*(plant.hollow??=opening(x,z))) : plant.size;
      const share=growing.share[pool?'taller':groundKinds[kind]];
      if(share>=1 || rootRank(x,z)<share)recordRoot(x,z,size*(kind===PLANT.cushion?.94:1.05)*(1+tussockBank*.52),.70);
      if (pool) {
        // The library Gynoxys is a mature 2.6 m specimen. The denser layer
        // represents undergrowth between the occasional full-height shrubs.
        const understorySize = kind === PLANT.shrub ? size * .46 : size;
        pool.place(artworkByForm[kind], x, y, z, turn, understorySize);
        return;
      }
      if(kind===PLANT.straw || kind===PLANT.green)nativeTussocks++;
      if(kind===PLANT.puya) {
        const mesh=puyas[Number(plant.flowering)];
        position.set(x,y-.018,z);rotation.setFromAxisAngle(up,turn);scale.setScalar(size);
        if(mesh.count<mesh.instanceMatrix.count)mesh.setMatrixAt(mesh.count++,matrix.compose(position,rotation,scale));
        // At the same root the atlas takes over from the folded rosette.
        if(!views)return;
      }
      placeGround(infillTussocks,infillTussocks.count++,kind,x,y,z,turn,size,plant);
    });

    copses.visit(infillX,infillZ,trees+INFILL_BUFFER,({x,y,z,variation,size,turn})=>{
      if(!pool && growing.share.wood<1 && rootRank(x,z)>=growing.share.wood)return;
      recordRoot(x,z,size*4.7,.45,true);
      recordRoot(x,z,size*1.52,.97);
      if (pool) {
        pool.place(treeArtwork(hash(x + 211, z + 389)), x, y, z, turn, size);
        return;
      }
      placeModel(x,y,z,turn,5.8*size,variation);
    });

    visitResidentTrees(infillX,infillZ,trees+INFILL_BUFFER,({x,y,z,turn,h,r})=>{
      recordRoot(x,z,h*.82,.49,true);
      recordRoot(x,z,h*.29,.98);
      if(!pool)placeModel(x,y,z,turn,h,r);
    });
    if (pool) {
      pool.commit();
    } else {
      for (const mesh of infillMeshes) {
        if (mesh.count === 0) continue;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
        if(mesh.instanceColor) {
          mesh.instanceColor.clearUpdateRanges();
          mesh.instanceColor.addUpdateRange(0,mesh.count*3);
          mesh.instanceColor.needsUpdate=true;
        }
      }
      infillTussocks.geometry.attributes.plantKind.needsUpdate=true;
    }
  }

  // The preview renderers skip updateMeadow and updateTurf. Avoid allocating
  // either instance buffer on those paths, especially on low-memory TVs.
  const grassDraws=[];
  function grassLayer(form,capacity,name){
    if(!withPlantTextures)return null;
    const {geometry,material,blades,end}=createGrassBlades(wind,wildlifeFocus,form,sky.uniforms.uSun,weatherLight,brush,true);
    lightPlants(material,{tips:true});
    const layer=bufferedMesh(geometry,material,capacity,name);
    layer.receiveShadow=true;
    const display=form==='tussock' ? layer : drawBatch(layer,{value:form==='short' ? 10 : end},{travel:2,optical:true,layer:'meadow',upright:form==='meadow'?'tinted':false});
    // Opaque blades write depth before the cutout-heavy distant crowns.
    display.renderOrder=DRAW_ORDER.turf;
    vegetationGroup.add(display);
    grassDraws.push({shape:display.geometry,source:geometry,blades,count:blades});
    return layer;
  }
  const meadow=grassLayer('meadow',14500,'Windblown grass');
  // Fine blades grow from the same slots as the meadow. The base remains
  // intact while this second, small ring rolls off at the edge of the lens.
  const fringeLimit={value:8};
  let fringe;
  if(views){
    fringe=createGrassBlades(wind,wildlifeFocus,'fringe',sky.uniforms.uSun,weatherLight,brush,true);
    lightPlants(fringe.material,{tips:true});
    fringe.mesh=drawBatch(meadow,fringeLimit,{layer:'meadow',upright:'tinted',shape:fringe.geometry,material:fringe.material,name:'Meadow seed heads'});
    fringe.mesh.userData.vegetationLayer='meadow';
    fringe.mesh.renderOrder=DRAW_ORDER.turf;
    vegetationGroup.add(fringe.mesh);
  }
  // One draw for the close blades in the ground, infill and shoreline
  // batches. The 14 m disk fits all three scatter grids, even at full density.
  const tussocks=views ? grassLayer('tussock',768,'Close tussocks') : null;
  const groundLayers=views && createGroundLayers({parent:vegetationGroup,views,light:lightPlants,plots,wind,focus:wildlifeFocus,
    grassHeight:(i,x,z)=>Math.min(grassHeight(i,x,z),opening(x,z)),
    sun:sky.uniforms.uSun,sunlight:weatherLight,brush,lead,quality:growing,painted:paintedPlants,sunTint:meadow?.material,hash,noise,bankPlantable,coverClasses,banks,wetlands,habitat,heights,slopes,forests});
  function feedingTurf(x,z,radius){
    const [px,pz]=valleyStops.pasture.look,[lx,lz]=valleyStops.log.look;
    const distance=Math.min(Math.hypot(x-px,z-pz),Math.hypot(x-lx,z-lz));
    return .27+.73*smoothstep(.55,1.52,distance-radius*.7);
  }
  const hummocks=wetlands && withPlantTextures && mireTurf({views,wind,
    tread:withEastValley&&withFieldSites?feedingTurf:null,
    wetlands,mats,plots,light:lightPlants,parent:vegetationGroup,quality:growing,noise,hash,
    ground:sampleBase,turf:surfaces.turf,suitable:(x,z,i)=>slopes[i]<14 && heights[i]<4440 &&
      bankPlantable(i,coverClasses?.[i],x,z) && !togllacocha?.onWaterline(x,z),
  });
  const nativeGround = meadow ? [[meadow,'grass'],[grassMesh],[infillTussocks]] : [];
  if(hillside)nativeGround.push([hillside]);
  if(hummocks)nativeGround.push([hummocks.mesh,'grass']);
  if(streamBanks)nativeGround.push([streamBanks.sedges,'grass']);
  const nativeTrees = [...modeledTrees,...fieldMeshes];
  let artworkGround, artworkTrees;
  const plantCuts=createPlantCuts({
    tiles:trailPlantTiles, parent:vegetationGroup, ground:sampleHeight,
    groundLayers(){
      if(!artwork?.group.visible)return groundLayers?[...nativeGround,...groundLayers.sources]:nativeGround;
      artworkGround??=[[meadow,'grass'],...(hummocks?[[hummocks.mesh,'grass']]:[]),...(streamBanks?[[streamBanks.sedges,'grass']]:[]), ...[artwork,artwork.infill].flatMap(pool=>[
        [pool.source('paramo-tussock'),'grass'],
        [pool.source('gynoxys-shrub'),'bush'],
      ]),[artwork.source('chuquiraga-sprig'),'bush']];
      return groundLayers?[...artworkGround,[hillside],...groundLayers.sources]:artworkGround;
    },
    otherLayers(active){
      const layers=[];
      if(active.tree){
        if(artwork?.group.visible){
          artworkTrees??=[artwork,artwork.infill].flatMap(pool=>
            pool.trees);
          layers.push(...artworkTrees);
        }else if(withPlantTextures)layers.push(...nativeTrees);
      }
      if(active.reed && shoreReeds)layers.push(shoreReeds.nearMesh,shoreReeds.youngMesh);
      if((active.tree || active.bush) && wildFlora)layers.push(...wildFlora.meshes);
      return layers;
    },
    visitNearby({x,z},visit){
      if(withPlantTextures)visitTreesNear(x,z,reach,(tree,tile)=>{
        visit({...tree,height:tree.h},'tree',tile && [tile.nearCrowns]);
      });
      for(const patch of shoreHabitat.patchesNear(x,z,reach)){
        const tile=shoreReeds?.tileFor(patch);
        for(const site of shoreReedSites(patch))visit(site,'reed',tile && [tile]);
        if(growing.extra && growing.density.shore>1){
          for(const site of wetlandFringe(patch))if(site.rank<growing.density.shore)visit(site,'reed');
        }
      }
      wildFlora?.visitPlants(x,z,reach,visit);
    },
  });
  const digging=createDigging({
    ground:sampleBase,parent:terrainGroup,clearGrass:plantCuts.clearGrass,
    obstacle(x,z,y,center){
      if(wetBed(x,z))return 'water';
      // A broken boulder still owns its seat until it returns.
      if(rockSurface.heightAt(x,z,y,true)>y+.045 || sampleHeight(x,z)>y+.045)return 'rock';
      if(!center)return;
      if(sampleLandCover(x,z)===COVER_NAMES[COVER.built])return 'hard';
      if(rockSmash.looseAt(x,z))return 'rock';
      if(!vegetationEnabled)return;
      let trunk=false;
      visitTreesNear(x,z,.68,()=>{trunk=true;});
      wildFlora?.visitPlants(x,z,.68,(_,kind)=>{if(kind==='tree')trunk=true;});
      if(trunk)return 'tree';
    },
  });
  const meadowCenter=new THREE.Vector3(Infinity,0,Infinity);
  let openMeadow;
  // Short blades below the tussocks restore scale at rabbit eye level.
  // Anchor samples in world space so orbiting never reshuffles the ground.
  const shortGrass=grassLayer('short',5900,'Meadow undergrowth');
  const mossBed=withPlantTextures?herbLayer(vegetationGroup,sampleHeight):null;
  const turfCenter=new THREE.Vector3(Infinity,0,Infinity);
  let turfRevision=-1;
  function updateTurf(eye) {
    const subject=wildlifeFocus.value;
    shortGrass.visible=vegetationEnabled && subject.w!==0 && Math.hypot(eye.x-subject.x,eye.z-subject.z)<10;
    if(!shortGrass.visible)return;
    const revision=world.habitats?.turfRevision;
    if(revision===turfRevision && Math.hypot(subject.x-turfCenter.x,subject.z-turfCenter.z)<.6)return;
    turfCenter.copy(subject);
    turfRevision=revision;
    shortGrass.count=0;
    scatterInfill(subject.x,subject.z,3.2,.14,(x,z,i,v,y)=>{
      if(shortGrass.count>=shortGrass.instanceMatrix.count || slopes[i]>38 || sampleWater(x,z))return;
      position.set(x,y,z);
      scale.setScalar(.12+.14*noise(x*2,z*2)+.09*v);
      scale.y*=.15+.85*(world.habitats?.forage(x,z)??1);
      rotation.setFromAxisAngle(up,v*9);
      shortGrass.setMatrixAt(shortGrass.count++,matrix.compose(position,rotation,scale));
    },1.1);
    shortGrass.instanceMatrix.needsUpdate=true;
  }
  const pasture=plots('Meadow',.44,360,(x,z,i,variation)=>{
    if(slopes[i]>36 || heights[i]>4450 || !bankPlantable(i,coverClasses?.[i],x,z))return;
    const clump=.62*noise(x/6.2,z/5.1)+.38*noise(x/1.13,z/1.31);
    if(variation>.36+.64*smoothstep(.14,.66,clump))return;
    const width=(.69+.62*clump)*(.65+.61*hash(x,z));
    const tall=smoothstep(.18,.81,clump+.16*(variation-.5));
    const dry=smoothstep(.18,.79,noise(x/9+7,z/7)+.21*tall+.12*(variation-.5));
    const light=.77+.30*noise(x*.96,z*.82);
    if(belt(i,x)){
      const shade=light*(1-.44*smoothstep(.98,1.7,forests[i]));
      const stature=valleySward(x,z);
      const spread=width*(.41+.59*stature);
      return {sin:Math.sin(variation*11)*spread,cos:Math.cos(variation*11)*spread,h:width*(.32+.46*tall)*stature,
        r:(.32+.23*dry)*shade,g:(.72+.13*dry)*shade,b:(.46+.18*dry)*shade};
    }
    const stature=grassHeight(i,x,z);
    const spread=width*(.41+.59*stature);
    return {sin:Math.sin(variation*11)*spread,cos:Math.cos(variation*11)*spread,h:width*(.56+.59*tall)*stature,
      r:(.39+.69*dry*stature)*light,g:(.71+.27*dry)*light,b:(.51+.33*dry*stature)*light};
  },10);
  const meadowPlane=new THREE.Vector3();
  function updateMeadow(camera,ground){
    const eye=camera.position;
    meadow.visible=vegetationEnabled && eye.y-ground<24 && meadowInView(camera,ground,floraGround,meadowPlane);
    if(!meadow.visible)return;
    if(eye.distanceToSquared(meadowCenter)<36)return;
    meadowCenter.copy(eye);
    // World-locked subtexels keep the ground contact stable between refills.
    meadowCenter.x=Math.round(eye.x*floorSize/meadowSpan)*meadowSpan/floorSize;
    meadowCenter.z=Math.round(eye.z*floorSize/meadowSpan)*meadowSpan/floorSize;
    meadowDirty=true;
    meadow.count=0;
    const m=meadow.instanceMatrix.array;
    pasture.visit(eye.x,eye.z,28,p=>{
      if(meadow.count>=meadow.instanceMatrix.count)return;
      const k=16*meadow.count;
      const height=growing.extra?(p.hollow??=opening(p.x,p.z)):1;
      m[k]=p.cos;m[k+2]=-p.sin;m[k+5]=p.h*height;m[k+8]=p.sin;m[k+10]=p.cos;
      m[k+12]=p.x;m[k+13]=p.y;m[k+14]=p.z;
      meadow.setColorAt(meadow.count++,color.setRGB(p.r,p.g,p.b));
    });
    meadow.instanceMatrix.clearUpdateRanges();
    meadow.instanceMatrix.addUpdateRange(0,meadow.count*16);
    meadow.instanceMatrix.needsUpdate=true;
    if(meadow.instanceColor){
      meadow.instanceColor.clearUpdateRanges();
      meadow.instanceColor.addUpdateRange(0,meadow.count*3);
      meadow.instanceColor.needsUpdate=true;
    }
  }

  function landInInfillRange(eye, ground,extent=INFILL_RANGES[scenery.vegetation].trees+8) {
    // Use the highest possible ground inside the draw radius so a nearby
    // hillside stays eligible even if the camera is high above a valley floor.
    if (eye.y - ground <= extent) return true;
    const minHeight = eye.y + BASE - extent;
    const x = eye.x + origin, y = depth / 2 - eye.z;
    const minX = Math.max(0, Math.floor((x - extent) / cell));
    const maxX = Math.min(nx - 1, Math.ceil((x + extent) / cell));
    const minY = Math.max(0, Math.floor((y - extent) / cell));
    const maxY = Math.min(ny - 1, Math.ceil((y + extent) / cell));
    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        if (heights[gy * nx + gx] >= minHeight) return true;
      }
    }
    return false;
  }

  const florist=plots('Flower sites',floraSpacing,190,(x,z,i,roll)=>roll<=.48?{i}:null,8);
  const wildFlora = withWildFlora ? createWildFlora({sampleCoverage:distanceUniforms.uSampleCoverage,
    parent:vegetationGroup, software:!withPlantTextures, ground:floraGround, hash,qualityState:growing,brush,wind,
    barkMaps:fieldTrees?.barkMaps,
    scatter(cx,cz,range,spacing,place,buffer=INFILL_BUFFER){
      florist.visit(cx,cz,range+buffer,p=>place(p.x,p.z,p.i,p.variation,p.y,p));
    },
    colonyGround(x,z,habitat){
      if(Math.abs(x-centerX)>width/2-45||Math.abs(z)>depth/2-45)return;
      const i=Math.round((depth/2-z)/cell)*nx+Math.round((x+origin)/cell);
      if(habitat==='cushions'&&!cushionPatch(i))return;
      if(slopes[i]>36 || heights[i]>4450 || !bankPlantable(i,coverClasses?.[i],x,z))return;
      const y=turfAt(x,z);
      if(y!==undefined)return cushionPatch(i)?floraGround(x,z,y):y;
    },
    activity:(x,z)=>world.habitats?.reading('flowers',x,z),
    cuts:plantCuts, canvasTrees:plants.trees, canvasHabit:woodlandHabit, light:lightPlants,
    // Canvas has no instanced woodland. Draw the same nearby trees and
    // shrubs with its existing botanical atlas, at the actual game roots.
    canvasSites(cx,cz,add){
      visitTreesNear(cx,cz,84,tree=>{
        const {x,y,z,h,turn}=tree;
        if(tree.rank<0 || rootRank(x,z)<growing.share.wood)add('polylepis-3d',x,y,z,h,turn);
      });
      scatterInfill(cx,cz,46,TUSSOCK_SPACING,(x,z,i,roll,y)=>{
        const plant=infillPlant(x,z,i,roll);
        if(plant?.kind===PLANT.shrub && rootRank(x,z)<growing.share.shrub)add('gynoxys-corymbs',x,y,z,plant.size,plant.turn);
      },0);
    },
    habitatAt(i,x,z) {
      const land=coverClasses?.[i];
      if(!bankPlantable(i,land,x,z) || land===COVER.agriculture || slopes[i]>36 || heights[i]>4450) return null;
      const ecosystem = (field?.zones[i] || 0) & 15;
      if(banks.peat[i]>.49 || wetlands?.field[i]>122 || land===COVER.pasture){
        return cushionPatch(i)?'cushions':'wet';
      }
      const lower=belt(i,x);
      if(lower)return lower;
      if (ecosystem === 3) return noise(x/34,z/34) < .42 ? null : 'subnival';
      if (ecosystem >= 4 && land !== COVER.bare) return 'woodland';
      if (ecosystem === 2 && noise(x/47,z/47) > .46) return 'scrub';
      if (ecosystem === 1 && banks.meadow[i] < .32) return 'open';
      if(forests[i]>1.19 || land===COVER.nativeForest) return 'woodland';
      if(land===COVER.shrubAndHerb || (forests[i]>.92 && noise(x/47,z/47)>.54)) return 'scrub';
      if(banks.meadow[i]>.32 || habitat[i*4+2]>126) return 'meadow';
      return 'open';
    },
  }) : null;
  if(meadow)paintedPlants.push(shortGrass.material,meadow.material);
  if(tussocks)paintedPlants.push(tussocks.material,fringe.material);
  if (wildFlora) paintedPlants.push(...wildFlora.materials);
  let nightSky=null;
  let disposed=false;
  const atmospheres={
    clear:{top:'#235885',horizon:'#c4dce3',cloud:'#fff5df',amount:.53,sun:1,water:'#164b4e',plants:'#ffffff'},
    golden:{top:'#384f77',horizon:'#ffcca1',cloud:'#ffd6aa',amount:.52,sun:1.2,water:'#27545a',plants:'#ffe2bb'},
    mist:{top:'#7b969e',horizon:'#bdcecc',cloud:'#d4dbd5',amount:.82,sun:.25,water:'#31565a',plants:'#cddbd8'},
  };
  function setNightSky(frame, atlas, guides, light) {
    alpine.uMist.value=alpine.uWetness.value=waterMaterial.uniforms.uRain.value=waterMaterial.uniforms.uHail.value=0;
    weatherLight.value=0;
    nightSky = { frame, atlas, guides, light };
    for (const material of paintedPlants) material.color.copy(light.plants);
    bindNight(sky.uniforms, frame, atlas, guides);
    sky.uniforms.uTop.value.copy(light.zenith);
    sky.uniforms.uHorizon.value.copy(light.horizon);
    sky.uniforms.uSun.value.copy(frame.sun);
    const water = waterMaterial.uniforms;
    water.uSky.value.copy(light.horizon);
    water.uDeep.value.copy(light.water);
    water.uSun.value.copy(frame.sun.y > 0 ? frame.sun : frame.moon);
    water.uSunStrength.value = frame.sun.y > 0 ? frame.day : frame.moonlight * 0.12;
  }

  let livingSky=null;
  function setLivingSky(frame,{top,horizon,cloud,water,plants,sunRay,strength,scans}) {
    livingSky=frame;
    const {cover,day,rainbow}=frame;
    const u=sky.uniforms, lake=waterMaterial.uniforms;
    const archive=frame.archive;
    u.uScans.value=scans??null;
    if(scans){
      u.uScan.value.set(archive.layer,archive.f,archive.dx,archive.dz);
      u.uDeck.value.set(archive.base,+archive.inversion,+archive.ridge,+archive.storm);
    }else u.uScan.value.x=-1;
    alpine.uMist.value=frame.mist*.72;
    alpine.uFrontCover.value=cover;
    const {origin,strike}=frame;
    alpine.uCell.value.set(origin.x,origin.z,frame.time,frame.front==='auto'?-1:cover);
    if(strike)alpine.uStrike.value.set(strike.x,strike.top-180,strike.z,strike.flash);
    else alpine.uStrike.value.w=0;
    wind.gain.value=frame.wind.gain;
    alpine.uWetness.value=frame.wetness;
    lake.uRain.value=Math.max(frame.rain,frame.hail);
    lake.uHail.value=frame.hail;
    weatherLight.value=strength;
    for(const material of paintedPlants)material.color.copy(plants);
    u.uTop.value.copy(top);
    u.uHorizon.value.copy(horizon);
    u.uCloud.value.copy(cloud);
    u.uSun.value.copy(sunRay);
    u.uSunStrength.value=strength+(day-strength)*frame.aloft;
    u.uCloudAmount.value=.46+.38*cover;
    u.uRainbow.value=rainbow;
    u.uNightAmount.value=1-day;
    lake.uSky.value.copy(horizon);
    lake.uDeep.value.copy(water);
    lake.uSun.value.copy(sunRay);
    lake.uSunStrength.value=strength;
  }
  function setAtmosphere(preset) {
    livingSky=null;
    sky.uniforms.uScan.value.x=-1;
    sky.uniforms.uScans.value=null;
    wind.gain.value=1;
    uCloudPixel.value.set(0,0);
    alpine.uFrontCover.value=-1;
    alpine.uCell.value.w=-2;
    alpine.uStrike.value.w=0;
    sky.uniforms.uRainbow.value=sky.uniforms.uNightAmount.value=0;
    nightSky=null;sky.uniforms.uDated.value=0;
    const name=/gold|dawn|sunset|warm/.test(preset)?'golden':/mist|overcast|fog/.test(preset)?'mist':'clear';
    alpine.uWetness.value=waterMaterial.uniforms.uRain.value=waterMaterial.uniforms.uHail.value=0;
    alpine.uMist.value=name==='mist'?1.1:name==='golden'?.55:.26;
    weatherLight.value=name==='clear'?1:name==='golden'?.65:.22;
    const a=atmospheres[name];sky.uniforms.uTop.value.set(a.top);sky.uniforms.uHorizon.value.set(a.horizon);sky.uniforms.uCloud.value.set(a.cloud);
    for(const material of paintedPlants) {
      material.color.set(a.plants);
    }
    sky.uniforms.uCloudAmount.value=a.amount;sky.uniforms.uSunStrength.value=a.sun;
    waterMaterial.uniforms.uSky.value.set(a.horizon);waterMaterial.uniforms.uDeep.value.set(a.water);waterMaterial.uniforms.uSunStrength.value=a.sun;
    const sun=name==='golden'?new THREE.Vector3(-9,3,2).normalize():new THREE.Vector3(-6,name==='mist'?9:6,-4).normalize();
    sky.uniforms.uSun.value.copy(sun);waterMaterial.uniforms.uSun.value.copy(sun);
  }
  let lastWood=-1,lastCover=null;
  function selectWood(fraction){
    lastWood=growing.share.wood;
    for(const tile of forestTiles) {
      const selected=Math.max(1,Math.floor(tile.count*fraction));
      tile.activeCount=Math.round(selected*lastWood);
      tile.nearCrowns.count=tile.activeCount;
      tile.farCrowns.count=tile.activeCount;
    }
    infillX=lastDetailX=Infinity;
  }
  function setQuality(value,preferences={}) {
    quality=value==='low'?'low':value==='medium'||value==='auto'?'medium':'high';
    stoneReach.value=quality==='low'?3100:5200;
    talusReach.value=stoneReach.value*.40;
    fieldReach.value=stoneReach.value*.44;
    alpine.uDetail.value=quality==='low'?0:1;
    const previous=scenery;
    scenery=sceneryQuality(quality,preferences);
    vegetation.follow(['photo','ultra'].includes(preferences.vegetationDetail)?preferences.vegetationDetail:scenery.vegetation);
    waterMaterial.uniforms.uDetail.value=scenery.water==='low'?0:1;
    fineShadows=scenery.shadows && (quality==='high' || preferences.shadowDetail==='high');
    if (!scenery.shadows) setTreeShadows(false);
    distanceUniforms.uShoreGrassEnd.value = scenery.vegetation==='low' ? 125 : 195;
    if (previous.vegetation===scenery.vegetation) return;
    distanceUniforms.uGrassInfillEnd.value = INFILL_RANGES[scenery.vegetation].grass;
    distanceUniforms.uTreeInfillEnd.value = INFILL_RANGES[scenery.vegetation].trees;
    infillX = Infinity;
    distanceUniforms.uModelEnd.value=Math.min(154,distanceUniforms.uTreeInfillEnd.value*.5);
    distanceUniforms.uModelStart.value=distanceUniforms.uModelEnd.value*.72;
    const fraction=scenery.vegetation==='low'?.40:scenery.vegetation==='medium'?.68:1;
    // The blades spiral around each root. Drawing a prefix keeps the
    // clump balanced and every cuttable position stable on all presets.
    for(const entry of grassDraws){
      entry.count=Math.round(entry.blades*(.4+.6*fraction));
      focusGrass(entry.shape,entry.source,0,entry.count);
    }
    selectWood(fraction);
    lastDetailZ=Infinity;
  }
  function setRenderDistances(settings={}) {
    if(Number.isFinite(settings.viewDistance))viewDistance=clamp(settings.viewDistance,8000,40000);
    if(Number.isFinite(settings.forestDistance))forestDistance=clamp(settings.forestDistance,500,5000);
    distanceUniforms.uVegetationView.value=viewDistance;
    distanceUniforms.uForestStart.value=forestDistance*.70;
    distanceUniforms.uForestEnd.value=forestDistance;
    return getRenderSettings();
  }
  function getRenderSettings() {
    const artVisible = vegetationEnabled && artwork?.group.visible;
    const plantArtworkInstances = artVisible ? artwork.counts() : {};
    const infillArtwork = artVisible && artwork.infill.group.visible ? artwork.infill.counts() : null;
    if (infillArtwork) {
      for (const [id, count] of Object.entries(infillArtwork)) plantArtworkInstances[id] += count;
    }
    const nativeInfill = vegetationEnabled && infillGroup.visible;
    return {viewDistance,forestDistance,quality,scenery:{...scenery},treeShadowsActive,vegetationEnabled,hiddenByRidge,
      forestLodStart:forestDistance*.70,forestLodEnd:forestDistance,
      residentForestTrees:globalTrees,forestTiles:forestTiles.length,
      visibleNearTiles:activeNearTiles,visibleFarTiles:activeFarTiles,
      selectedForestTrees:forestTiles.reduce((sum,tile)=>sum+tile.activeCount,0),
      grassInstances:grassMesh.count,grassFadeStart:distanceUniforms.uGrassEnd.value*.55,
      terrainStreaming:terrainSurface?.update?.stats?.(),
      grassFadeEnd:distanceUniforms.uGrassEnd.value,grassBufferRadius:GRASS_BUFFER_RADIUS,
      groundStyle, groundImageryAvailable, landCoverAvailable: Boolean(landCover),
      workbenchPlants:distanceUniforms.uPlantArtwork.value > 0,
      plantArtworkInstances, wildFlora:wildFlora?.stats(),
      shoreReeds: { patches: shoreHabitat.patches.length, ...shoreReeds?.stats() },
      nearbyVegetation: {
        paperwood:observedWood?{...observedWood.stats}:null,
        fieldTrees: nativeInfill ? fieldBatches.reduce((sum, [wood]) => sum + wood.count, 0) : 0,
        grassRange: distanceUniforms.uGrassInfillEnd.value,
        treeRange: INFILL_RANGES[scenery.vegetation].trees,
        tussocks: infillArtwork ? infillArtwork['paramo-tussock'] : nativeInfill ? nativeTussocks : 0,
        trees: infillArtwork ? infillArtwork['polylepis-zigzag-3'] + infillArtwork['polylepis-windswept-42'] : nativeInfill ? modeledTrees.reduce((n,mesh)=>n+mesh.count,0) : 0,
      },
      plantCells:plantGrids().map(grid=>grid.stats()),
      plantProfile:growing.name,plantTechnique:growing.method,
      preload:'all woodland placements resident',forestAltitudeCutoff:null};
  }
  function plantGrids(){
    return [pasture,bunches,copses,horizon,florist,shoulders,hummocks?.grid,...(groundLayers?.grids??[])].filter(Boolean);
  }
  // Only the optional survey asks for these snapshots. Keep diagnostics off
  // the frame path and never open a new page by inspecting a cached cell.
  vegetation.batches=()=>views?.summary()??[];
  vegetation.motion=lead.reading;
  vegetation.resume=()=>{lastDetailAt=-10;};
  vegetation.cells=(name,x,z,r,visit)=>plantGrids().find(grid=>grid.stats().name===name)?.survey(x,z,r,visit);
  vegetation.canopy=(x,z)=>{
    const ix=clamp(Math.round((x+origin)/cell),0,nx-1);
    const iy=clamp(Math.round((depth/2-z)/cell),0,ny-1);
    return habitat[(iy*nx+ix)*4+1]/255;
  };
  const airAt=(x,z,c)=>airSample(exposureMap,nx,ny,(x+origin)/cell,(depth/2-z)/cell,c);
  vegetation.windExposure=(x,z)=>airAt(x,z,0)/204;
  vegetation.windCanopy=(x,z)=>airAt(x,z,1)/255;
  vegetation.habitat=(x,z)=>{
    const ix=clamp(Math.round((x+origin)/cell),0,nx-1);
    const iy=clamp(Math.round((depth/2-z)/cell),0,ny-1);
    const i=iy*nx+ix;
    return {cover:sampleLandCover(x,z),elevation:sampleBase(x,z)+BASE,slope:slopes[i],
      treeName:canopyNames[woodlandHabit(x,z)-firstLower],forestBelt:belt(i,x),
      exposure:habitat[i*4]/255,canopy:habitat[i*4+1]/255,moisture:habitat[i*4+2]/255};
  };
  async function setPlantArtwork(enabled) {
    artworkRequested = enabled;
    if (enabled && !artwork) {
      const ranges={
        'ground-art':distanceUniforms.uGroundArtRange,'tree-art':distanceUniforms.uTreeArtRange,
        'grass-infill':distanceUniforms.uGrassInfillEnd,'tree-infill':distanceUniforms.uTreeInfillEnd,
      };
      artworkLoading ??= loadPlantArtwork(distanceMaterial,MAX_INFILL,
        views ? (mesh,family)=>drawBatch(mesh,ranges[family],{layer:'taller',travel:4}) : undefined
      ).then(layer => {
        if (disposed) {
          layer.dispose();
          return;
        }
        artwork = layer;
        artwork.group.visible = false;
        vegetationGroup.add(artwork.group);
      }).finally(() => { artworkLoading = null; });
      await artworkLoading;
    }
    if (disposed) return;
    distanceUniforms.uPlantArtwork.value = artworkRequested && artwork ? 1 : 0;
    if (artwork) artwork.group.visible = false;
    lastDetailX = Infinity;
    lastDetailZ = Infinity;
    lastDetailAt = -10;
    infillX = Infinity;
  }
  async function setGroundStyle(style) {
    if (disposed) return null;
    const request = ++groundRequest;
    const next = groundImageryAvailable && GROUND_STYLES.includes(style) ? style : 'illustrated';
    if (next === groundStyle) return next;
    let texture = null;
    try {
      if (next !== 'illustrated') texture = await loadGroundTexture(next,withEastValley);
    } catch (error) {
      if (disposed || request !== groundRequest) return null;
      throw error;
    }
    if (disposed || request !== groundRequest) {
      texture?.dispose();
      return null;
    }
    groundTexture.value?.dispose();
    groundTexture.value = texture;
    groundImageryMix.value = texture ? 1 : 0;
    groundStyle = next;
    return next;
  }
  function setVegetation(value) {
    vegetationEnabled=Boolean(value);
    vegetationGroup.visible=vegetationEnabled;
    lastDetailX=Infinity;
    lastDetailAt=-10;
    if(!vegetationEnabled)floorVisible.value=0;
  }
  function update(dt,elapsed,camera,reducedMotion=false,walkingCameraClearance=0,hikerSightline=null,subject=null,surveyClock,travelDt=dt) {
    const growthDt=surveyClock===undefined?dt:0;
    if(growthDt)world.habitats?.advance(growthDt,livingSky);
    const growthRate=world.habitats?.growthAt;
    if(disposed)return;
    const animationTime=fieldTime(elapsed,livingSky,surveyClock,reducedMotion);
    const skyTime=reducedMotion?0:livingSky?.clock??surveyClock??elapsed;
    crownMotion.value=Number(!reducedMotion);
    crownEye.value.set(camera.position.x,camera.position.z);
    updateLedgeField?.(camera.position);
    waterMaterial.uniforms.uTime.value=wind.value=animationTime;
    disturbances.update(animationTime,camera.position,reducedMotion);
    woodCover.value=vegetationEnabled?growing.share.wood:0;
    world.valleyForest?.update(camera.position,vegetationEnabled,growing,camera);
    world.valleyForest?.throughfall(animationTime,livingSky,camera.position,reducedMotion);
    heritage?.update(camera.position);
    if(world.illincocha){
      world.illincocha.update(camera.position,vegetationEnabled,growing,camera);
      waterMaterial.uniforms.uMilfoilRow.value=vegetationEnabled && growing.share.shore>0 ? world.illincocha.row : -1;
    }
    shadeEnabled.value=0;
    lead.update(camera.position,travelDt);
    const travel=lead.reading();
    terrainSurface?.update?.(camera,travel);
    world.valleyForest?.leafBed?.(camera,growing,animationTime,livingSky,reducedMotion);
    // Frame the selected flower through a narrow gap in foreground blades.
    // This applies to the field shutter too, without mutating the plants.
    const flower=camera.fov<=35&&wildFlora?.studiedFlower;
    const aim=wildlifeFocus.flower.value;
    const portrait=wildlifeFocus.portrait.value;
    if(subject?.kind==='portrait'){
      const {x,y,z}=subject.aim;
      portrait.set(x,y,z,subject.pressure);
    }
    else portrait.w=-1;
    const botanical=subject?.kind==='botanical';
    if(botanical){
      const {x,y,z}=subject.target;
      aim.set(x,y,z,subject.radius);
    }else if(flower){
      const size=flower.form.side*flower.scale;
      aim.set(flower.x,flower.y+.56*size,flower.z,clamp(size*.32,.18,.34));
    }else aim.w=0;
    const foot=botanical?subject.plant:flower;
    if(foot)wildlifeFocus.basal.value.set(foot.x,foot.y,foot.z,aim.w);
    else wildlifeFocus.basal.value.w=0;
    if(subject?.kind==='grazed' || subject?.kind==='grass'){
      // Keep the same ground cover on a return visit, without a shadow
      // or a cleared sight line for an animal that has since moved on.
      wildlifeFocus.value.set(subject.x,subject.y,subject.z,-1);
    }else if(subject && !botanical) {
      animalAxis.value.set(Math.sin(subject.heading),-Math.cos(subject.heading));
      wildlifeFocus.value.set(subject.x,subject.y,subject.z,subject.profile.body*(subject.member?.role==='Fawn' ? .26 : .45));
    }
    else wildlifeFocus.value.w=0;
    if(togllacocha){
      const low=camera.position.y-sampleBase(camera.position.x,camera.position.z)<55;
      for(const patch of togllacocha.patches)patch.detail.visible=vegetationEnabled && growing.share.shore>0 && low && patch.near(camera.position.x,camera.position.z,70);
    }
    llaviucuBoulders?.update(camera.position);
    streamBoulders?.update(camera.position);
    if(llaviucuBoulders && !growing.share.understory)llaviucuBoulders.fringe.visible=false;
    if(streamBoulders)streamBoulders.fringe.visible=growing.share.understory>0;
    if(streams){
      streams.runoff=assets?.streamRunoff(livingSky)??0;
      streams.climate.setMinute(assets?.weatherMinute(livingSky)??0);
      streams.climate.advance(skyTime);
      alpine.uMireWater.value=wetlands.charge=streams.climate.wetlandWater(livingSky?.wetness);
      streams.update(camera.position,scenery.water);
    }
    if (lakeMargin) lakeMargin.update(camera.position);
    streamSurface?.update(camera,livingSky,reducedMotion);
    streamBanks?.update(camera.position,vegetationEnabled && growing.share.shore>0,
      growing.extra ? growing.density.shore : 1,streamPlantable);
    streamBanks?.drift(dt,camera.position,reducedMotion);
    streamSpray?.(camera.position,reducedMotion);
    fordScene?.update(camera,livingSky,reducedMotion,vegetationEnabled);
    sky.mesh.position.copy(camera.position);
    sky.uniforms.uTime.value=skyTime;
    distanceUniforms.uWalkingCameraClearance.value = walkingCameraClearance;
    hikerUniforms.uHikerSightlineDepth.value = hikerSightline && withPlantTextures && vegetationEnabled
      ? projectHikerSightline(camera, hikerSightline, hikerUniforms.uHikerSightline.value, hikerUniforms.uHikerSightlineBounds.value)
      : 0;
    // Canvas returns before the instanced woodland pass. The supporting
    // branches use the same depth range as the actual close-up tree.
    if(jayTree)jayTree.group.visible=jayTree.inRange(camera.position) && !!world.jayTree;
    if(guanSite){
      const visible=guanSite.inRange(camera.position) && !!world.guanSite;
      for(const fork of guanSite.forks)fork.group.visible=visible;
    }
    if(wildFlora) {
      const lowEnough=camera.position.y-sampleBase(camera.position.x,camera.position.z)<120;
      wildFlora.update(camera,vegetationEnabled && lowEnough && (!withPlantTextures || growing.density.flower>0),scenery.vegetation,dt);
      if(lowEnough&&vegetationEnabled&&growing.density.flower>0)lead.warm(florist,152,1,20);
    }
    if(!withPlantTextures) {
      canvasGrass(camera.position);
      plantCuts.update(growthDt,growthRate);
      return;
    }
    if (vegetationEnabled) shoreReeds?.update(camera.position, scenery.vegetation, viewDistance);
    const grassRange=distanceUniforms.uShoreGrassEnd.value;
    for (const tile of trailPlantTiles) {
      tile.mesh.visible=vegetationEnabled && camera.position.distanceTo(tile.mesh.boundingSphere.center)<grassRange+tile.mesh.boundingSphere.radius;
    }
    const ground=sampleHeight(camera.position.x,camera.position.z);
    const heightAbove=camera.position.y-ground;
    // Keep the upcoming land sample on the curved travel track. A
    // downward dive and a ridge rising toward us both need preparation.
    let approach=heightAbove;
    if(travel.speed>18 && heightAbove<115){
      lead.project(.38,115,detailForward);
      const t=Math.min(.38,115/travel.speed);
      approach=camera.position.y+travel.vy*t-sampleBase(camera.position.x+detailForward.x,camera.position.z+detailForward.z);
    }
    if(views){
      const range=INFILL_RANGES[scenery.vegetation].grass;
      const reach=growing.extra?Math.min(176,Math.round(range*1.29*growing.reach*growing.budget)):range;
      if(distanceUniforms.uGrassInfillEnd.value!==reach){
        distanceUniforms.uGrassInfillEnd.value=reach;
        // The old disk still covers a small increase, including a diagonal
        // move to the next grid boundary. Decreases only change selection.
        if(reach>loadedGrassRange+INFILL_BUFFER-Math.SQRT2*INFILL_STEP-2)infillX=Infinity;
      }
      const zoom=clamp(camera.projectionMatrix.elements[5]/1.51,1,2);
      distanceUniforms.uRosetteEnd.value=Math.min(reach,42*growing.lod*zoom);
      const end=clamp(Math.round(38*growing.lod*zoom),30,fieldTreeEnd);
      if(end!==distanceUniforms.uFieldEnd.value){
        distanceUniforms.uFieldEnd.value=end;
        distanceUniforms.uFieldStart.value=Math.max(22,end*.63);
        lastFieldEye.x=Infinity;
      }
    }
    if(lastWood!==growing.share.wood)selectWood(scenery.vegetation==='low'?.4:scenery.vegetation==='medium'?.68:1);
    if(lastCover!==growing.share){
      if(lastCover && (lastCover.meadow!==growing.share.meadow || lastCover.tussock!==growing.share.tussock ||
          lastCover.shrub!==growing.share.shrub || lastCover.puya!==growing.share.puya ||
          lastCover.cushion!==growing.share.cushion || lastCover.taller!==growing.share.taller)){
        meadowDirty=true;infillX=Infinity;
      }
      lastCover=growing.share;
    }
    const groundDetail=camera.position.y-ground<distanceUniforms.uGrassEnd.value+180;
    localRocks.visible=groundDetail;
    for(const tile of rockTiles) {
      const distance=camera.position.distanceTo(tile.boundingSphere.center)-tile.boundingSphere.radius;
      const form=tile.userData.fieldForm;
      if (form && views) {
        // A large tile can touch the observer even while most of its
        // boulders are hundreds of metres away. Compact just the close
        // stones, preserving the far mesh's original rock-smash slots.
        if (!tile.userData.hasCloseMesh && distance<145) {
          tile.userData.hasCloseMesh=true;
          const close=drawBatch(tile,distanceUniforms.uRockEnd,{
            shape:tile.userData.nearGeometry,material:fieldRockMaterial,name:'Nearby '+form,
          });
          close.receiveShadow=true;
          terrainGroup.add(close);
        }
      } else if (form) tile.geometry=distance<110 ? tile.userData.nearGeometry : tile.userData.farGeometry;
      tile.visible=tile.userData.inRange=distance<tile.userData.reach.value;
    }
    if(groundDetail&&(elapsed-lastDetailAt>.08 || Math.abs(camera.position.x-lastDetailX)>125 || Math.abs(camera.position.z-lastDetailZ)>125)) {
      // Follow ground travel, including a sideways run or banking turn.
      // Rotating a stationary camera must never rebuild the grass disk.
      lead.project(.38,GRASS_LOOKAHEAD,detailForward);
      const targetX=camera.position.x+detailForward.x,targetZ=camera.position.z+detailForward.z;
      if(Math.abs(targetX-lastDetailX)>72||Math.abs(targetZ-lastDetailZ)>72) {
        rebuildDetail(targetX,targetZ);lastDetailAt=elapsed;
      }
    }
    if(groundDetail && horizon)lead.warm(horizon,GRASS_BUFFER_RADIUS+85,2,95);
    bankGrowth.value=vegetationEnabled && growing.extra?growing.share.shore:0;
    sward.value=vegetationEnabled && growing.extra?Math.min(1,.24*growing.density.meadow+.37*growing.density.tussock):0;
    if(!vegetationEnabled){lakeMargin?.reeds(camera.position,null);plantCuts.update(growthDt,growthRate);return;}
    if(openMeadow!==growing.extra){
      openMeadow=growing.extra;
      infillX=meadowCenter.x=Infinity;
    }
    if(hillside)updateHillside(camera.position,camera.position.y-ground);
    updateTurf(camera.position);
    mossBed?.update(botanical?subject.plant:flower||wildFlora?.inspectedPlant,camera,vegetationEnabled);
    updateMeadow(camera,ground);
    if(fringe){
      const lod=growing.lod;
      fringe.range.value.x=fringe.full*lod;
      fringe.range.value.y=fringeLimit.value=growing.simple?0:fringe.end*lod;
    }
    if(hummocks?.update(camera.position,camera.position.y-ground))rootsDirty=true;
    groundLayers?.update(camera.position,heightAbove,true,camera.projectionMatrix.elements[5],approach);
    activeNearTiles=0;activeFarTiles=0;
    for(const tile of forestTiles) {
      const centerDistance=camera.position.distanceTo(tile.sphere.center),radius=tile.sphere.radius;
      // LOD geometry is active well before its first nonzero fade pixel. All
      // instances already exist; visibility changes below never generate trees.
      const near=centerDistance-radius<forestDistance+80;
      const far=centerDistance+radius>forestDistance*.70-80&&centerDistance-radius<viewDistance+80;
      tile.nearCrowns.visible=near;tile.farCrowns.visible=far;
      tile.group.visible=near||far;
      if(near)activeNearTiles++;if(far)activeFarTiles++;
    }
    detailGroup.visible=groundDetail;
    const workbenchPlants = distanceUniforms.uPlantArtwork.value > 0;
    const showInfill = groundDetail && landInInfillRange(camera.position, ground);
    // The last contact-shadow sample is 71 m away. Higher passes still
    // need woodland, but not a 384² repaint unless a nearby slope can
    // actually enter the shadow volume. Preserve dirty flags for descent.
    const contacts=showInfill && landInInfillRange(camera.position,ground,84);
    floorVisible.value=Number(contacts);
    shadeEnabled.value=Number(contacts && scenery.shadows && quality!=='low');
    infillGroup.visible = showInfill && !workbenchPlants;
    fieldGroup.visible = Boolean(fieldTrees) && infillGroup.visible;
    distanceUniforms.uNativeTrees.value = infillGroup.visible ? 1 : 0;
    if (artwork) {
      artwork.group.visible = groundDetail && workbenchPlants;
      artwork.infill.group.visible = showInfill && workbenchPlants;
    }
    const shifted=showInfill && (Math.abs(camera.position.x - infillX) > INFILL_STEP || Math.abs(camera.position.z - infillZ) > INFILL_STEP);
    // The old 216 m map can still cover the full 71 m contact radius
    // for one frame. Separate its repaint from the costly buffer change.
    // Never defer a cut, a rock edit, a teleport, or two frames in a row.
    const deferRoots=shifted && !rootsDirty && travel.speed>45 && heightAbove>10 &&
      Math.max(Math.abs(camera.position.x-floorCenter.value.x),Math.abs(camera.position.z-floorCenter.value.y))<floorSpan*.495-71;
    if (shifted) {
      rebuildInfill(camera.position.x, camera.position.z, workbenchPlants);
    }
    if(showInfill){
      const ranges=INFILL_RANGES[scenery.vegetation];
      const advance=travel.speed*Math.min(travelDt,.06);
      if((!shifted || advance>10) && lead.nextWindow(infillX,infillZ,INFILL_STEP,nextInfill)){
        const pages=clamp(Math.ceil(advance*1.15),4,16);
        bunches.warm(nextInfill.x,nextInfill.z,distanceUniforms.uGrassInfillEnd.value+INFILL_BUFFER,pages);
        copses.warm(nextInfill.x,nextInfill.z,ranges.trees+INFILL_BUFFER,2);
      }else if(travel.speed<18){
        lead.warm(bunches,distanceUniforms.uGrassInfillEnd.value+INFILL_BUFFER+24,4,28);
        lead.warm(copses,ranges.trees+INFILL_BUFFER+30,1,31);
      }
      if(meadow.visible)lead.warm(pasture,34,5,8);
      else if(approach<23 && travel.speed>18 && heightAbove<44){
        lead.project(.12,19,detailForward);
        pasture.warm(camera.position.x+detailForward.x,camera.position.z+detailForward.z,28,9);
      }
    }
    for (const batch of barkFungi) batch.visible=fieldGroup.visible && growing.share.understory>0;
    const dripping=fieldGroup.visible && !reducedMotion && quality!=='low' && livingSky?.wetness>.15;
    if(dripping && !drips){
      drips=canopyRain(fieldTrees,wind,alpine.uWetness,world,firstLower);
      drips.drops.visible=false;
      vegetationGroup.add(drips.drops);
    }
    if(drips){
      if(dripping && !drips.drops.visible)lastCutRevision=-1;
      drips.drops.visible=dripping;
    }
    if (fieldGroup.visible) updateFieldTrees(camera.position);
    if(dripping)drips.update(camera.position);
    observedWood?.update(camera,fieldGroup.visible?fieldCandidates:null,growing,distanceUniforms.uFieldStart.value,dt);
    plantCuts.update(growthDt,growthRate);
    // Match the stand after a cut, including the frame in which it changes.
    lakeMargin?.reeds(camera.position,shoreReeds?.nearMesh,shoreReeds?.youngMesh,growing.share.shore);
    if(contacts)updateFloor(deferRoots);
    for (const batch of rockFungi) batch.visible=groundDetail && growing.share.understory>0;
    if (groundDetail && (camera.position.distanceToSquared(lastRockEye)>4 || lastColonyVersion!==streamBoulders?.colonyVersion || lastRockRevision!==rockSmash.revision)) {
      lastRockRevision=rockSmash.revision;
      lastColonyVersion=streamBoulders?.colonyVersion;
      lastRockEye.copy(camera.position);
      for (const batch of rockFungi) batch.count=0;
      for (const stone of rockSurface.nearbyBoulders(lastRockEye.x,lastRockEye.z,18)) {
        rockCentre.setFromMatrixPosition(stone.matrix);
        if (rockCentre.distanceToSquared(lastRockEye) >= 18**2) continue;
        for (const {matrix} of fungiOnStone(stone)) {
          const batch=rockFungi[ledgeForms.indexOf(stone.fungus)];
          if (batch.count < batch.instanceMatrix.count) batch.setMatrixAt(batch.count++,matrix);
        }
      }
      for (const batch of rockFungi) uploadPlants(batch);
    }
  }

  function dispose() {
    if(disposed)return;disposed=true;
    rockSmash.dispose();
    digging.dispose();
    terrainSurface?.maps?.dispose();
    mossBed?.dispose();
    observedWood?.dispose();
    for (const texture of fieldTrees?.textures ?? []) texture.dispose();
    llaviucuBoulders?.dispose();
    world.valleyFauna?.dispose();
    world.illincocha?.dispose();
    streamBoulders?.dispose();
    fordScene?.dispose();
    streamSurface?.dispose();
    streamBanks?.dispose();
    if (lakeMargin) lakeMargin.dispose();
    togllacocha?.patches[0].mat.material.map.dispose();
    artwork?.dispose();
    wildFlora?.dispose();
    plantCuts.dispose();
    groundTexture.value?.dispose();
    alpine.uMassif.value.dispose();
    cloudVolume?.dispose();
    if (reliefLight) { reliefLight.dispose(); scene.onBeforeRender = () => {}; }
    if(views)scene.onAfterRender=()=>{};
    lakeMesh.userData.lakeShadows.dispose?.();
    waterMaterial.uniforms.uWaves.value.dispose();
    waterMaterial.uniforms.uBanks.value.dispose();
    waterMaterial.uniforms.uRidges.value.dispose();
    airMap.dispose();shoreTexture.dispose();habitatTexture.dispose();landTexture?.dispose();floorTexture.dispose();surfaces.turf?.dispose();surfaces.stone?.dispose();plants.texture?.dispose();
    for (const caster of treeCasters) caster.mesh.dispose();
    casterSheet?.dispose();casterDepthMaterial?.dispose();
    const geometries=new Set(),materials=new Set();
    for (const tile of rockTiles) {
      if (tile.userData.nearGeometry) {
        geometries.add(tile.userData.nearGeometry);
        geometries.add(tile.userData.farGeometry);
      }
    }
    for(const group of [terrainGroup,vegetationGroup,waterGroup,sky.mesh]) {
      group.traverse(obj=>{if(obj.isInstancedMesh)obj.dispose();if(obj.geometry)geometries.add(obj.geometry);if(obj.material)materials.add(obj.material);});scene.remove(group);
    }
    if (streamMesh?.geometry) geometries.add(streamMesh.geometry);
    for(const g of Object.values(fieldProps))geometries.add(g);
    materials.add(fieldRockMaterial);materials.add(distantRockMaterial);
    if (bankRockMaterial) materials.add(bankRockMaterial);
    for(const g of [plants.woodland,plants.distant,...plants.trees])geometries.add(g);
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
  }
  // Perching geometry follows the same trunk curve and transform as the
  // forest mesh. Missing branches cannot support an encounter.
  function liveTree({tree}){
    if(!tree)return null;
    const {x,y,z,turn,h}=tree;
    const trunk=montaneTrunks[woodlandHabit(x,z)-firstLower];
    if(!trunk)return null;
    const tile=forestTiles.find(tile=>tile.trees.includes(tree));
    const index=tile.trees.indexOf(tree);
    const root=new THREE.Vector3(x,y,z);
    const trunkAt=t=>trunk(t).applyAxisAngle(up,turn).multiplyScalar(h).add(root);
    const wood=fieldTrees?.wood.clone() ?? new THREE.MeshStandardMaterial({color:0x655335});
    if(barkShader)wood.onBeforeCompile=barkShader;
    const living=()=>tile.activeCount>index && growing.share.wood>0 && vegetationEnabled &&
      !distanceUniforms.uPlantArtwork.value && !plantCuts.at(x,z)?.felled;
    return {x,z,h,root,trunkAt,wood,living};
  }
  const [lookout,feeding,shelter]=perches.map(liveTree);
  const jayTree=lookout && jayBoughs(lookout,lookout.wood,!withPlantTextures);
  if(jayTree){
    const reach=withPlantTextures?42:13;
    jayTree.inRange=eye=>lookout.root.distanceToSquared(eye)<reach*reach;
    jayTree.group.visible=false;
    vegetationGroup.add(jayTree.group);
  }
  const guanSite=feeding && shelter && guanPerches(feeding,shelter,!withPlantTextures);
  if(guanSite)for(const fork of guanSite.forks){
    fork.group.visible=false;
    vegetationGroup.add(fork.group);
  }
  const world = {
    forager,barkMaps:fieldTrees?.barkMaps,
    wingLight:{uWingSun:sky.uniforms.uSun,uWingPower:sky.uniforms.uSunStrength,
      uWingNight:sky.uniforms.uNightAmount,uWingMotion:crownMotion},
    get jayTree(){return jayTree && lookout.living() ? jayTree : null;},
    get guanSite(){return guanSite && feeding.living() && shelter.living() ? guanSite : null;},
    get windTime(){return wind.value;},
    get skyTime(){return sky.uniforms.uTime.value;},
    onTrail,canGraze,brush,shallowsAt,disturbances,lakeShadows:lakeMesh.userData.lakeShadows,
    field,localZone,wetlands,streams,mappedReaches,mappedWalkViews,streamMesh,bankFringe,streamBanks,ford,togllacocha,meta,width,depth,centerX,baseElevation:BASE,sampleBase,sampleHeight,sampleWater,sampleWaterLevel,perchesNear,sampleCoverClass,sampleLandCover,sampleGroundColor,gridToWorld,worldToGeo,lakes,
    nearbyTussocks:tussocks,vegetation,plantCuts,rockSmash,digging,shoreHabitat,shoreReedSites,wetlandFringe,trailPlantTiles,wildFlora,get vegetationEnabled(){return vegetationEnabled;},get localShadows(){return scenery.shadows;},
    llaviucuBoulders,streamBoulders,summitGroup,outcrops:crags.outcrops??[],fungiOnStone,hasRock:rockSurface.hasRock,nearbyBoulders:rockSurface.nearbyBoulders,
    fittedPatch:(x,z)=>terrainSurface?.update?.patchAt?.(x,z),
    terrainPatch,terrainElevation:hills.elevation,terrainMaterial,groundFit,lightPlants,lightRocks,lightTrails,trackSurface,treesNear,canopyCover,setTreeShadows,get fineShadows(){return fineShadows;},sampleCoverage:distanceUniforms.uSampleCoverage,
    terrainGroup,vegetationGroup,waterGroup,update,setAtmosphere,setLivingSky,get livingSky(){return livingSky;},setNightSky,get nightSky(){return nightSky;},setVegetation,setPlantArtwork,setGroundStyle,setQuality,setRenderDistances,getRenderSettings,dispose,
    groundImageryAvailable, landCoverAvailable: Boolean(landCover), get groundStyle() { return groundStyle; },
    stats:{mireCells:mats?.counts,terrainVertices:nx*ny,terrainTriangles,lakes:lakes.length,globalTrees,groves:groves?.stats,globalRocks,summitCrags:crags.summits.length,mountainGroups,mountainBlocks,ridgeStats},
  };
  if(withPlantTextures && !previewTerrain)world.boughs=createBoughs(world);
  if(withFieldSites && !previewTerrain)world.illincocha=createIllincocha(world,!withPlantTextures,plants.texture,crownMotion,bindSway);
  if(withFieldSites && !previewTerrain && world.lakes.some(l=>l.sourceId===llaviucuId)){
    world.heritage=heritage=createHeritage(world,!withPlantTextures);
    terrainGroup.add(heritage.group);
    world.valleyForest=createValleyForest(world,!withPlantTextures,plants.texture,bindSway);
    world.valleyFauna=createValleyFauna(world);
    scene.add(world.valleyFauna.group);
  }
  let terrainSurface;
  if (groundFit && walkingDetail) {
    onProgress(86,'Fitting paths and banks');
    await yieldFrame();
    terrainSurface = prepareTerrain(world, terrainTextureSize, {shoreEdges});
  }
  if (worldStyle) {
    worldStyle.bind(sky.mesh.material, 'sky');
    worldStyle.bind(terrainMaterial, 'terrain');
    worldStyle.bind(waterMaterial, 'lake');
    if (streamMesh) worldStyle.bind(streamMesh.material, 'stream');
  }
  for(const group of [terrainGroup,vegetationGroup]){
    group.traverse(o=>{if(stones.has(o.material))o.renderOrder=DRAW_ORDER.rock;});
  }
  onProgress(90, 'The Cajas world is ready');
  await yieldFrame();
  return world;
}
