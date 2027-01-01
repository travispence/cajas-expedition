import { addBrushContact } from './brush-contact.js';
import {ringGLSL} from './hydrology/surface.js';
import {lakeSampleGLSL} from './lake-margin.js';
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

function createGeometry(build,indexed=true) {
  const xyz = [], rgb = [], indices=[], points=new Map();
  // Only weld the very same section of a blade. Neighbouring leaves
  // and crossed culms can occupy the same point with different normals.
  function vertex(p,colour){
    let palette=points.get(p);
    if(indexed && palette?.has(colour))return palette.get(colour);
    const i=xyz.length/3;
    xyz.push(...p);
    rgb.push(colour.r,colour.g,colour.b);
    if(indexed){
      if(!palette)points.set(p,palette=new Map());
      palette.set(colour,i);
    }
    return i;
  }
  build((a,b,c,colourA,colourB=colourA,colourC=colourB)=>{
    indices.push(vertex(a,colourA),vertex(b,colourB),vertex(c,colourC));
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  if(indexed)geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// A narrow blade with a shallow channel, a pale keel and a fine point.
// The sides roll together as the tip turns. Both halves share the same
// axis all the way back to the sheath on the culm.
function ribbon(triangle,base,dx,dz,length,lift,fall,turn,half,root,green,tip,high=false){
  const seam=green.clone().multiplyScalar(1.32);
  let lower=base,port=base,starboard=base;
  for(const t of high?[.24,.55,.81]:[.39,.74]){
    const s=t*t,reach=length*t*(.15+.85*t),drift=turn*length*s;
    const x=base[0]+dx*reach-dz*drift,z=base[2]+dz*reach+dx*drift;
    const y=base[1]+lift*t-fall*s;
    const axis=[x+dx*half*.22,y,z+dz*half*.22];
    const width=half*(1-.64*s),twist=turn*(t-.43);
    const a=(dz+dx*twist)*width,b=(dz*twist-dx)*width;
    const left=[x+a,y,z+b],right=[x-a,y,z-b];
    const start=lower===base;
    if(!start){
      triangle(port,lower,left,green,seam,green);
      triangle(lower,starboard,right,seam,green,green);
    }
    triangle(lower,axis,left,start?root:seam,seam,green);
    triangle(lower,right,axis,start?root:seam,green,seam);
    lower=axis;port=left;starboard=right;
  }
  const end=[base[0]+length*(dx-dz*turn),base[1]+lift-fall,base[2]+length*(dz+dx*turn)];
  triangle(port,lower,end,green,seam,tip);
  triangle(lower,starboard,end,seam,green,tip);
}

// A pair of unequal, tapered brown spikelets. Let a short green bract
// project beyond the lower one instead of treating the head as a flag.
function spikelets(triangle,base,tip,dx,dz,half,colour,straw){
  const brown=colour.clone().multiplyScalar(.57);
  const point=(t,x)=>[base[0]+t*(tip[0]-base[0])+dx*x,base[1]+t*(tip[1]-base[1]),base[2]+t*(tip[2]-base[2])+dz*x];
  const joint=point(.12,0),low=point(.30,-half*.73),high=point(.85,-half*.32);
  const rim=point(.33,half),lip=point(.79,half*.84);
  triangle(joint,low,rim,brown,brown,colour);
  triangle(low,high,rim,brown,colour,colour);
  triangle(rim,high,lip,colour,brown,colour);
  triangle(high,tip,lip,brown,straw,colour);
  const spur=point(.53,-half*2.54);
  triangle(base,spur,point(.3,-half*.64),brown,colour,colour);
  triangle(base,point(.24,-half*1.96),spur,brown,brown,colour);
  triangle(base,point(.13,half),point(.55,half*4.51),brown,colour,straw);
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
        // The two rendered stem sections meet at .59. Evaluate a
        // side leaf or a seed head on those sections, including in wind.
        const reach = radius + lean * (t<.59 ? .59*t : .59*.59+(t-.59)*1.59);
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
      const width = .0046 + .0035 * random();
      const side=Math.sign(span);
      ribbon(triangle,foot,-side*dz,side*dx,Math.abs(span),.253,.036+Math.abs(span)*.46,
        -.27*side,width,root,colour,straw);
      if (stem % 3 !== 0) {
        const half = .005 + .004 * random();
        const base=stalk(.86,0,false);
        spikelets(triangle,base,stalk(1.01,0,false),-dz,dx,half,seeds,straw);
      }
    }
  });
}

function emergentGeometry(){
  const random=randomFor(23784);
  const wet=new THREE.Color('#493f29'),young=new THREE.Color('#879948'),old=new THREE.Color('#a0924e');
  const straw=new THREE.Color('#ccb775'),seed=new THREE.Color('#754928');
  return createGeometry(triangle=>{
    // Inner shoots stand upright. Older leaves spread outwards then
    // sink towards the water. A narrow fold keeps an edge in side view.
    for(let j=0;j<12;j++){
      const a=j*2.399963+random()*.65,dx=Math.sin(a),dz=Math.cos(a);
      const age=(j+.52*random())/12;
      const r=.006+.043*age;
      const foot=[r*dx,0,r*dz];
      const reach=.021+.026*random()+age*(.084+.061*random());
      const height=(.98-.39*age)*(.79+.22*random());
      const arch=.035+age*age*(.21+.22*random());
      const colour=young.clone().lerp(old,age*age).multiplyScalar(.76+.44*random());
      ribbon(triangle,foot,dx,dz,reach,height,arch,random()-.5,.0043+.0026*random(),
        wet,colour,age>.52?straw:colour,age>.53);
    }
    const neck=[.028,.88,.015],point=[.034,1.08,.018];
    const left=[-.003,0,0],right=[.003,0,0],edge=[.025,.88,.015];
    triangle(left,right,neck,wet,wet,young);
    triangle(left,neck,edge,wet,young,old);
    triangle(edge,neck,point,old,young,straw);
    const flank=[0,0,.003],lip=[.028,.88,.017];
    triangle(left,flank,lip,wet,wet,old);
    triangle(left,lip,edge,wet,old,old);
    spikelets(triangle,neck,point,.86,-.51,.0047,seed,old);
  });
}

function farGeometry() {
  // Six bent sheaves occupy the old mass's 18 triangles. Leave gaps at
  // the roots and break the crest up along and across the shoreline.
  const random=randomFor(44179);
  const dark=new THREE.Color('#544e37'),green=new THREE.Color('#849056');
  const straw=new THREE.Color('#b7a56c'),tips=new THREE.Color('#b8ab78');
  const joints=[];
  const geometry=createGeometry(triangle=>{
    for(let i=0;i<6;i++){
      const a=i*2.399963+.52*random(),r=.20*Math.sqrt(i/6);
      const dx=Math.cos(a),dz=Math.sin(a);
      const angle=1.71*i+.37*random(),u=Math.cos(angle),v=Math.sin(angle);
      const lean=.026+.166*random(),h=(.61+.47*random())*(1-.22*r);
      const broad=.082+.037*random(),q=random();
      const blade=green.clone().lerp(straw,q*q*.9);
      function side(t,s){
        const d=r+lean*t*t,w=(.36+.96*t)*broad*s;
        return [dx*d+u*w,h*t,dz*d+v*w];
      }
      const l=side(0,-1),b=side(0,1),m=side(.62,-1),n=side(.62,1),tip=side(1,0);
      triangle(l,b,m,dark,dark,blade);
      triangle(m,b,n,blade,dark,blade);
      triangle(m,n,tip,blade,blade,tips);
      joints.push(-1,0,q,1,0,q,-1,.62,q, -1,.62,q,1,0,q,1,.62,q, -1,.62,q,1,.62,q,0,1,q);
    }
  },false);
  geometry.setAttribute('sheaf',new THREE.Float32BufferAttribute(joints,3));
  return geometry;
}

// Split a sheaf into culms only where the camera can resolve them.
// At aerial distance the fine gaps close before they can shimmer. The
// lateral blade and seed are anchored in local coordinates during sway.
const farCulms=`
  varying vec3 vSheaf;
  vec3 reedPigment(vec3 sheet){
    float x=sheet.x,t=sheet.y;
    float column=3.5*x+(sheet.z-.5)*1.5*t*(1.-t);
    float footprint=fwidth(column)+.8*fwidth(t);
    float merge=smoothstep(.54,1.62,footprint);
    float i=floor(column+.5);
    float k=fract(.618034*i+sheet.z);
    float height=1.-.103*abs(i)-.127*k;
    float y=t/height;
    float stem=column-i+.086*sin(4.7*y+18.*k);
    float rib=abs(stem);
    float width=(.137+.136*k)*(1.-.72*y);
    float spread=(y-.27-.08*k)*1.02;
    float leaf=abs(stem-(k>.47?spread:-spread));
    float blade=max(leaf-.073,max(-spread,spread-.38));
    float seed=length(vec2(7.*stem,16.*(y-.906)));
    float cut=max(rib-width,(y-1.)*3.);
    cut=min(cut,blade);
    if(k>.37)cut=min(cut,(seed-1.)*.095);
    float silhouette=abs(x)-.975+.45*t;
    if(mix(cut-.076*min(1.,footprint),silhouette,merge)>0.)discard;
    vec3 tone=vec3(.84+.29*k+.21*(1.-smoothstep(0.,.14,rib)));
    if(k>.37 && seed<1.)tone*=vec3(1.07,.65,.43);
    return mix(tone,vec3(.92),merge);
  }
`;

// The reflected tip uses precisely the same wind and hiker as the plant.
// Use the real stem joints, including their height after trimming.
const sway=near=>`
          float h=max(0.,transformed.y);
          float scaleY=length(instanceMatrix[1].xyz);
          float t=uReedTime-.11-.14*h-.1*uReedWet;
          float gust=windGust(reedRoot.xz,t);
          vec2 flow=bendInWind(reedRoot.xz,t,gust);
          float tremor=sin(dot(reedRoot.xz,vec2(.44,.26))+dot(position.xz,vec2(2.2,4.7))-5.6*t);
          float fade=1.-smoothstep(93.,216.,vReedDistance);
          vec2 bend=(flow+.18*tremor*vec2(-flow.y,flow.x))*(.208*h*h*fade);
          // Match the displacement in metres across clump widths.
          vec2 dims=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
          transformed.xz+=bend*scaleY/max(vec2(.04),dims);
          transformed.y-=.48*dot(bend,bend)/max(.08,h)+.011*h*h*uReedWet;
          vColor.rgb*=1.+fade*h*(.054+.32*length(flow)*(.72+.28*tremor));
          ${near?'transformed=bendForHiker(transformed,reedRoot,mat3(modelMatrix*instanceMatrix),.82);':''}
`;

// Intersect the ray to the virtual image with the water. Project the
// immersed part with signed height too, then clip it at the surface in
// the fragment shader. Clamping the endpoints would leave a visible gap
// from the foot of a leaning stem to its reflection at shallow angles.
function reflectReeds(uniforms,lake,brush,depth,reach){
  const {uWaves,uSunStrength,uSky,uRingCount,uRings,uLakeEdge,uLakeWindow,uReedWindow,uReedShade}=lake;
  const shader={
    uniforms:{...uniforms,uWaves,uSunStrength,uSky,uRingCount,uRings,uLakeEdge,uLakeWindow,uReedWindow,uReedShade,
      uReach:reach,uDepth:{value:depth}},
    vertexShader:''
  };
  shader.vertexShader=plantWind(shader,uniforms.uReedTime)+ringGLSL+`
    uniform float uReedMotion,uReedTime,uReedWet,uDepth,uReach;
    uniform sampler2D uWaves,uReedShade;
    uniform vec3 uReedWindow;
    varying vec3 vColor,vPoint;
    varying float vHeight,vStrength;
    void main(){
      vec3 reedRoot=(modelMatrix*instanceMatrix[3]).xyz;
      float vReedDistance=distance(cameraPosition,reedRoot);
      vec3 transformed=position;
      vColor=color;
      #ifdef USE_INSTANCING_COLOR
        vColor*=instanceColor;
      #endif
      if(uReedMotion>0.){${sway(true)}}
      vec3 stem=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      float level=reedRoot.y+uDepth;
      float eye=cameraPosition.y-level;
      vHeight=stem.y-level;
      vec2 offset=(cameraPosition.xz-stem.xz)*(vHeight/max(.09,eye+vHeight));
      vec2 wet=stem.xz+offset;
      // A bird's wake can still interrupt sheltered water.
      vec2 q=windFrame(wet);
      vec2 chop=texture2D(uWaves,(q-vec2(1.16,.074)*uReedTime)*.118).zw-.5;
      float lee=texture2D(uReedShade,(wet-uReedWindow.xy)/64.+.5).g;
      vec2 rip=(downwind*chop.x+acrossWind*chop.y)*(.30-.17*lee);
      if(uRingCount>0)rip+=.76*surfaceRings(wet);
      wet+=rip*vHeight;
      vPoint=vec3(wet.x,level+.00025,wet.y);
      vStrength=(1.-smoothstep(.56*uReach,uReach,vReedDistance))*smoothstep(.10,.5,eye);
      vStrength*=1.-smoothstep(.54,1.42,length(offset));
      gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
    }
  `;
  addBrushContact(shader,brush);
  const material=new THREE.ShaderMaterial({
    ...shader,
    transparent:true,side:THREE.DoubleSide,depthWrite:false,vertexColors:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    fragmentShader:lakeSampleGLSL+`
      uniform vec3 uSky;
      uniform float uReedTime,uSunStrength;
      varying vec3 vColor,vPoint;
      varying float vHeight,vStrength;
      void main(){
        if(vHeight<0. || vStrength<.001)discard;
        vec4 bank=lakeEdge(vPoint);
        float wet=1.-bank.w*(1.-smoothstep(.04,.38,bank.x));
        float stripe=sin(dot(vPoint.xz,vec2(29.,41.))-uReedTime*5.13);
        float sheen=sin(dot(vPoint.xz,vec2(49.,-24.))+uReedTime*3.54+stripe);
        float band=.34+.12*stripe+.11*sheen;
        float opacity=mix(.64,band,smoothstep(0.,.058,vHeight))*exp(-1.66*vHeight);
        vec3 reflected=vColor*(.27*uSky+.12*uSunStrength);
        gl_FragColor=vec4(reflected,opacity*wet*vStrength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  material.forceSinglePass=true;
  return material;
}

function reedMaterial(uniforms, near, brush) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    if(near) addBrushContact(shader,brush);
    else shader.vertexShader='attribute vec3 sheaf; varying vec3 vSheaf;\n'+shader.vertexShader;
    shader.vertexShader = plantWind(shader,uniforms.uReedTime) + 'uniform float uReedTime, uReedNear, uReedFar, uReedMotion, uReedWet;\nvarying float vReedDistance;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      bool reedCulled = false;
      #ifdef USE_INSTANCING
        vec3 reedRoot = (modelMatrix * instanceMatrix[3]).xyz;
        vReedDistance = distance(reedRoot, cameraPosition);
        ${near?'':'vSheaf=vec3(sheaf.xy,fract(sheaf.z+dot(reedRoot.xz,vec2(.231,.641))));'}
        vec4 reedMv = viewMatrix * vec4(reedRoot + vec3(0., .45, 0.), 1.0);
        float reedRad = 2.2;
        reedCulled = (${near ? 'vReedDistance > uReedNear + reedRad' : 'vReedDistance < uReedNear * .70 - reedRad || vReedDistance > uReedFar + reedRad'}) ||
          reedMv.z > reedRad ||
          abs(reedMv.x) * projectionMatrix[0][0] > -reedMv.z + reedRad * (1.0 + projectionMatrix[0][0]) ||
          abs(reedMv.y) * projectionMatrix[1][1] > -reedMv.z + reedRad * (1.0 + projectionMatrix[1][1]);
        if(!reedCulled && uReedMotion>0. && vReedDistance<216.){
          ${sway(near)}
        }
      #endif
      #include <project_vertex>
      if (reedCulled) { mvPosition.z = 1e6; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
    `);
    if(!near)shader.fragmentShader=farCulms+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=reedPigment(vSheaf);');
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
export function createShoreReeds(parent, habitat, sitesFor, wind, light = material => material, brush, {fringe,views,qualityState,lake}={}) {
  function display(mesh,end,travel){
    const visible=views?.add(mesh,{end,travel,layer:'shore'})??mesh;
    parent.add(visible);
    return visible;
  }
  const uniforms = { uReedTime: wind, uWindGain:wind.gain??{value:1},
    uReedMotion:wind.motion??{value:1},uReedWet:wind.wetness??{value:0},uReedNear: { value: 52 }, uReedFar: { value: 1450 } };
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
    transform.rotation.y = site.turn + TAU * site.colour;
    const spread = .68 + site.colour * .63;
    transform.scale.set(
      near ? spread : site.width, site.height + (near ? 0 : .045), near ? 1.16 - site.colour * .25 : site.depth,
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
  // Reuse each live source batch. Only collect the close stems, including
  // room for the end of a reflection when the upright tip is off screen.
  const reach={value:0};
  if(views && lake?.uReedShade)for(const source of [nearMesh,youngMesh]){
    if(!source)continue;
    const depth=source===nearMesh ? .075 : .028;
    const mesh=views.add(source,{layer:'shore',end:reach,travel:1.65,name:source.name+' · reflection',
      material:reflectReeds(uniforms,lake,brush,depth,reach)});
    mesh.renderOrder=2;
    mesh.raycast=()=>{};
    parent.add(mesh);
  }
  const nearEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const farEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const candidates = [];
  let lastQuality = null, visibleTiles = 0, lastVersion=-1;
  const farCount = farTiles.reduce((sum, tile) => sum + tile.count, 0);

  function update(eye, quality, viewDistance) {
    const [detail,range]=qualityRanges[quality];
    reach.value=qualityState?.simple || quality==='low'?0:quality==='high'?12:7;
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
