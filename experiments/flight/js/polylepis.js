// Stage 34 trees baked from Taller del Páramo. Positions are in units of tree height.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

import {mountainBark} from './foliar-material.js';
import {paperwoodStudy,readAxes} from './polylepis-detail.js';

const assets = new URL('../data/polylepis/', import.meta.url);

export async function loadPolylepis(sun={value:new THREE.Vector3(-.53,.69,-.49).normalize()},strength={value:1},withSprays=true) {
  const loader = new THREE.TextureLoader();
  const textures = [];
  const results = await Promise.allSettled([
    new GLTFLoader().loadAsync(new URL('trees.gltf', assets).href),
    ...['bark', 'moss', 'leaves'].map(async name => {
      const texture = await loader.loadAsync(new URL(name + '.webp', assets).href);
      texture.colorSpace = THREE.SRGBColorSpace;
      if (name !== 'leaves') texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = name === 'moss' ? 2 : 4;
      textures.push(texture);
      return texture;
    }),
    ...['shoots.webp','../flora/arbor-sprays.webp','../flora/arbor-grain.webp'].map(async name=>{
      if(!withSprays)return null;
      const sheet=await loader.loadAsync(new URL(name,assets).href).catch(()=>null);
      if(sheet){
        sheet.anisotropy=4;
        if(name.endsWith('arbor-grain.webp')){
          // Three independent mask channels. Preserve linear samples.
          sheet.colorSpace=THREE.NoColorSpace;
          sheet.wrapS=sheet.wrapT=THREE.RepeatWrapping;
        }else sheet.colorSpace=THREE.SRGBColorSpace;
        textures.push(sheet);
      }
      return sheet;
    }),
  ]);
  const failure = results.find(result => result.status === 'rejected');
  if (failure) {
    for (const texture of textures) texture.dispose();
    results[0].value?.scene.traverse(mesh => { mesh.geometry?.dispose(); mesh.material?.dispose(); });
    throw failure.reason;
  }
  const [model, bark, moss, leaves, sprays, arbor, grain] = results.map(result => result.value);
  const forms = ['zigzag', 'leaning', 'reclining'].map(habit =>
    ['wood', 'crown'].map(part => {
      const geometry = model.scene.getObjectByName(habit + '_' + part).geometry;
      geometry.computeVertexNormals();
      return geometry;
    }));
  const wood = new THREE.MeshBasicMaterial({map: bark, side: THREE.DoubleSide});
  wood.customProgramCacheKey=()=> 'wood-grain-'+Boolean(grain);
  wood.onBeforeCompile = shader => {
    shader.uniforms.mossMap = {value: moss};
    shader.uniforms.uTreeSun = sun;
    shader.uniforms.uTreeSunlight = strength;
    shader.vertexShader = 'attribute float _cover, _light; uniform vec3 uTreeSun; uniform float uTreeSunlight; varying float vCover, vLight;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 woodAxis = normal;
        #ifdef USE_INSTANCING
          woodAxis = mat3(instanceMatrix) * woodAxis;
        #endif
        woodAxis = mat3(modelMatrix) * woodAxis;
        woodAxis /= max(1e-4, length(woodAxis));
        float wrap = clamp(dot(woodAxis, uTreeSun) * .55 + .45, 0., 1.);
        float skyFill = .66 + .34 * clamp(woodAxis.y * .5 + .5, 0., 1.);
        float rootAo = .76 + .24 * smoothstep(0., .24, position.y);
        vCover = _cover;
        vLight = _light * rootAo * mix(skyFill * .92, skyFill * (.68 + .64 * wrap), uTreeSunlight);
      `);
    const nativeBark=grain?mountainBark(shader,grain):'';
    shader.fragmentShader = 'uniform sampler2D mossMap; varying float vCover, vLight;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        ${nativeBark||''}
        vec3 bark = texture2D(map, vMapUv).rgb;
        vec2 uv = vMapUv;
        vec3 moss = texture2D(mossMap, uv * vec2(2., 7.)).rgb;
        // Fine lines resolve on the trunk at reading range. Fade them
        // on thin high branches according to texel footprint.
        float closeGrain = 1. - smoothstep(.0035,.023,max(fwidth(uv.x),fwidth(uv.y)*3.));
        if(closeGrain>.001){
          vec2 flakeUV = uv * vec2(5., 1.71) + vec2(.034 * sin(uv.y*21.),.25);
          vec3 plate = texture2D(map, flakeUV).rgb;
          vec3 scale = texture2D(mossMap,uv*vec2(7.,27.)).rgb;
          float lip = plate.g - texture2D(map,flakeUV-vec2(.003,.0005)).g;
          vec3 warm = mix(bark,plate,.37)*vec3(1.25,1.,.86);
          bark = mix(bark,warm*clamp(1.+2.1*lip,.48,1.5),closeGrain);
          moss = mix(moss,mix(moss,scale,.47)*vec3(.94,1.,.87),closeGrain);
        }
        float cover = smoothstep(.23, .71, vCover + (moss.g - .15) * 1.3);
        diffuseColor.rgb *= mix(bark, moss, cover) * vLight;
        ${nativeBark?'}':''}
      `);
  };
  const crown = new THREE.MeshBasicMaterial({map: leaves, side: THREE.DoubleSide, alphaTest: .2});
  crown.onBeforeCompile = shader => {
    shader.uniforms.uTreeSun = sun;
    shader.uniforms.uTreeSunlight = strength;
    shader.vertexShader = 'uniform vec3 uTreeSun; uniform float uTreeSunlight; varying float vCrownLight, vSpray;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 crownDir = vec3(position.x, max(.06, position.y - .38), position.z);
        vec3 leafNormal = normal;
        #ifdef USE_INSTANCING
          crownDir = mat3(instanceMatrix) * crownDir;
          leafNormal = mat3(instanceMatrix) * leafNormal;
        #endif
        crownDir = mat3(modelMatrix) * crownDir;
        crownDir /= max(1e-4, length(crownDir));
        leafNormal = mat3(modelMatrix) * leafNormal;
        leafNormal /= max(1e-4, length(leafNormal));
        float canopyAo = .64 + .36 * clamp(smoothstep(.12, .95, position.y) * .68 + smoothstep(.08, .54, length(position.xz)) * .32, 0., 1.);
        float sunSide = clamp(dot(crownDir, uTreeSun) * .5 + .5, 0., 1.);
        float facet = abs(dot(leafNormal, uTreeSun));
        vCrownLight = canopyAo * mix(.94, (.74 + .52 * sunSide) * (.90 + .20 * facet), uTreeSunlight);
      `);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
       vec3 spray=mat3(viewMatrix*modelMatrix)*normal;
       #ifdef USE_INSTANCING
         spray=mat3(viewMatrix*modelMatrix*instanceMatrix)*normal;
       #endif
       vSpray=smoothstep(.078,.245,abs(dot(normalize(spray),normalize(mvPosition.xyz))));
    `);
    shader.fragmentShader = 'varying float vCrownLight, vSpray;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vCrownLight * vec3(1.12,1.15,.89); diffuseColor.a *= vSpray;');
  };
  // Montane evergreen trees still use their own broadleaf sheet.
  const paperCrown=sprays ? crown.clone() : crown;
  if(sprays){paperCrown.map=sprays;paperCrown.onBeforeCompile=crown.onBeforeCompile;}
  const imported = new Set();
  model.scene.traverse(mesh => { if (mesh.material) imported.add(mesh.material); });
  for (const material of imported) material.dispose();
  const barkMaps={bark,moss,leaves,arbor,grain,sun,strength};
  const detail=paperwoodStudy(forms,barkMaps);
  textures.push(detail.observationMaterial.userData.felt);
  return {forms,wood,crown,paperCrown,textures,barkMaps,...detail};
}

// Extend the *display* geometry only. Bird perches, mounted fungi and tree
// tools keep the unaltered Taller positions, indices and coordinate system.
// Short forks join actual branches to the outer groups of leaf cards.
export function woodlandDetail([wood,crown]){
  const v=()=>new THREE.Vector3();
  const w=wood.attributes.position,c=crown.attributes.position,uv=crown.attributes.uv;
  const bark={position:[],uv:[],_cover:[],_light:[],index:[]};
  const leaves={position:[],uv:[],index:[]};
  let state=3947+w.count;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  function limb(a,b,wide,tip){
    const dir=v().subVectors(b,a).normalize();
    const left=v().crossVectors(dir,v().set(0,0,1)).normalize();
    const face=v().crossVectors(left,dir).normalize();
    const start=w.count+bark.position.length/3;
    for(let i=0;i<3;i++){
      const angle=i*Math.PI*2/3;
      const radial=left.clone().multiplyScalar(Math.cos(angle)).addScaledVector(face,Math.sin(angle));
      bark.position.push(...a.clone().addScaledVector(radial,wide).toArray(),...b.clone().addScaledVector(radial,tip).toArray());
      bark.uv.push(.18+.14*i,.14,.18+.14*i,.82);
      bark._light.push(.72+.21*radial.y,.79+.21*radial.y);
      bark._cover.push(.32,.04);
      const j=start+2*i,k=start+2*((i+1)%3);
      bark.index.push(j,k,j+1,k,k+1,j+1);
    }
  }
  function spray(first,center,at,axis,turn){
    const start=c.count+leaves.position.length/3;
    const scale=.51+.46*roll();
    for(let i=first;i<first+4;i++){
      const p=v().fromBufferAttribute(c,i).sub(center);
      p.applyAxisAngle(axis,turn).multiplyScalar(scale).add(at);
      leaves.position.push(p.x,p.y,p.z);
      leaves.uv.push(uv.getX(i),uv.getY(i));
    }
    leaves.index.push(start,start+1,start+2,start,start+2,start+3);
  }
  // The cached world model exports one independent quad per leaf cluster.
  // A differently packed asset keeps its original geometry.
  if(c.count%4 || !wood.index || !crown.index || !wood.attributes._light || !wood.attributes._cover)return [wood,crown];
  // Start inside a living section of an axis. A nearest surface vertex
  // can be an almost weightless tip, which would put the square end of
  // the new fork in clear air and make the shoot wider than its parent.
  const rings=readAxes(wood).flat().filter(r=>r.radius>.0011);
  const base=v();
  for(let n=0;n<44;n++){
    const first=4*Math.floor((n+roll())*c.count/(44*4));
    const center=v().fromBufferAttribute(c,first).lerp(v().fromBufferAttribute(c,first+2),.5);
    if(center.y<.16 || center.y>.88)continue;
    let best=.18**2;
    let thickness=0;
    for(const ring of rings){
      const d2=ring.center.distanceToSquared(center);
      if(d2<best){best=d2;base.copy(ring.center);thickness=ring.radius;}
    }
    if(best<.043**2 || best>=.18**2)continue;
    const axis=v().subVectors(center,base).normalize();
    const side=v().crossVectors(axis,v().set(0,1,0)).normalize();
    const bend=base.clone().lerp(center,.54).addScaledVector(side,(roll()-.5)*.035);
    bend.y-=.012;
    const fork=bend.clone().lerp(center,.55).addScaledVector(side,(n%2?1:-1)*(.023+.038*roll()));
    fork.y+=.019+.028*roll();
    const radius=Math.min(.00184,thickness*.72,.00051+.014*Math.sqrt(best));
    limb(base,bend,radius,radius*.66);
    limb(bend,center,radius*.69,radius*.10);
    limb(bend,fork,radius*.50,radius*.08);
    spray(first,center,fork,axis,.77+roll());
    spray(first,center,fork,axis,-.87-roll());
    spray(first,center,bend,axis,1.76);
  }
  return [combine(wood,bark,.90),combine(crown,leaves,.78)];
}

function combine(source,extra,retain){
  const shape=new THREE.BufferGeometry();
  for(const [name,values] of Object.entries(extra)){
    if(name==='index')continue;
    const a=source.attributes[name],data=new Float32Array(a.array.length+values.length);
    data.set(a.array);data.set(values,a.array.length);
    shape.setAttribute(name,new THREE.BufferAttribute(data,a.itemSize));
  }
  // Draw the largest complete facets first. Keep a prefix carrying the
  // bulk of the surface area in the shadow map. Never reduce the main view.
  const faces=[...source.index.array,...extra.index];
  const pos=shape.attributes.position;
  const origin=new THREE.Vector3(),a=origin.clone(),b=origin.clone();
  const groups=[];
  let total=0;
  for(let i=0;i<faces.length;i+=6){
    let area=0;
    for(let k=i;k<Math.min(i+6,faces.length);k+=3){
      origin.fromBufferAttribute(pos,faces[k]);
      a.fromBufferAttribute(pos,faces[k+1]).sub(origin);
      b.fromBufferAttribute(pos,faces[k+2]).sub(origin);
      area+=a.cross(b).length();
    }
    groups.push({i,area});
    total+=area;
  }
  groups.sort((a,b)=>b.area-a.area);
  const indices=[];
  let coverage=0,shadow=0;
  for(const {i,area} of groups){
    for(let j=i;j<Math.min(i+6,faces.length);j++)indices.push(faces[j]);
    if(coverage<retain*total){
      shadow=indices.length;
      coverage+=area;
    }
  }
  shape.setIndex(indices);
  shape.userData.shadowCount=shadow;
  shape.computeVertexNormals();
  return shape;
}
