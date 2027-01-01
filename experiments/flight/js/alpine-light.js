import {cloudGLSL} from './landscape-weather.js';
import {cloudFogGLSL,volumeGLSL} from './weather-volume.js';
import * as THREE from '../vendor/three.module.js';
import {createShadowWindow} from './shadow-window.js';

// Let the shadow map end in a soft rim everywhere it is read. The painted
// shade under distant trees takes over across the same few metres.
// shadowReach is 1 inside the map and 0 past its edge.
const lookup='return mix( 1.0, shadow, shadowIntensity );';
const shadowChunk=THREE.ShaderChunk.shadowmap_pars_fragment;
if(!shadowChunk.includes(lookup))throw Error('Three.js changed its shadow lookup.');
THREE.ShaderChunk.shadowmap_pars_fragment=shadowChunk
  .replace('float getShadow(',`float shadowReach(vec2 at){
    vec2 rim=abs(at-.5);
    return 1.-smoothstep(.39,.5,max(rim.x,rim.y));
  }
  float getShadow(`)
  .replace(lookup,'return mix( 1.0, shadow, shadowIntensity*shadowReach(shadowCoord.xy) );');

// The ground reads the sun's depth buffer directly. The GPU compares and blends
// four texels in one lookup, so five of these match the softness of the seventeen
// single lookups in getShadow. The spacing gives both the same spread.
// A plant study uses Three's own packed shadow texture. Only the player
// creates a depth comparison target. Keep it with the renderer that owns it.
const playerMaps=new WeakMap();
export function playerSun(renderer) {
  return renderer?.shadowMap?.enabled ? playerMaps.get(renderer) : undefined;
}
// A woodland window is already rendered for the trail. Where it reaches
// young trees, show the same openings in the branches on the bark and
// foliage. Its orthographic matrix stays with the last drawn depth map,
// including the frames between two shadow updates.
const sunbreakGLSL=`
  uniform highp sampler2DShadow uSunDepth;
  uniform float uTreeShade,uLandSunlight;
  vec2 sunlightInGaps(float coarse){
    vec2 rim=abs(vGrove.xy-.5);
    float reach=(1.-smoothstep(.38,.5,max(rim.x,rim.y)))*uTreeShade*(1.-smoothstep(46.,71.,vAirDistance));
    if(reach<=.001 || uLandSunlight<=.001 || vGrove.w>.999 || vGrove.z<0. || vGrove.z>1.)return vec2(coarse,0.);
    // Three comparisons in an equilateral triangle keep the penumbra
    // soft on the slope, with the comparison sampler filtering each.
    vec2 pitch=1.32/vec2(textureSize(uSunDepth,0));
    vec3 p=vGrove.xyz;
    float gap=(texture(uSunDepth,p+vec3(0.,pitch.y,0.))
      +texture(uSunDepth,p+vec3(pitch*vec2(.866,-.5),0.))
      +texture(uSunDepth,p+vec3(pitch*vec2(-.866,-.5),0.)))/3.;
    // Keep the occlusion from mountains, clouds and boulders in
    // vGrove.w. Replace only the coarse crown footprint, once.
    float shade=(1.-(1.-vGrove.w)*gap)*uLandSunlight;
    // A shaft is warm against the cool filtered light. In a clearing
    // there was no crown footprint to lift, so keep its existing light.
    float canopy=smoothstep(.005,.59,coarse-vGrove.w*uLandSunlight);
    return vec2(mix(coarse,shade,.84*reach),canopy*reach*gap*(1.-vGrove.w)*uLandSunlight);
  }
`;
export const groundShadeGLSL=`
  uniform highp sampler2DShadow uSunDepth;
  float groundShade(vec2 size,float strength,float bias,float radius,vec4 coord){
    vec3 at=coord.xyz/coord.w;
    at.z+=bias;
    float weight=strength*shadowReach(at.xy);
    if(weight<=0. || at.z>1.)return 1.;
    vec2 far=.9*radius/size, near=.5*far;
    float lit=texture(uSunDepth,at)
      +texture(uSunDepth,at+vec3(near.x,far.y,0.))+texture(uSunDepth,at+vec3(far.x,-near.y,0.))
      +texture(uSunDepth,at-vec3(near.x,far.y,0.))+texture(uSunDepth,at-vec3(far.x,-near.y,0.));
    return mix(1.,.2*lit,weight);
  }
  #define getShadow(map,size,strength,bias,radius,coord) groundShade(size,strength,bias,radius,coord)
`;
function shadowTarget(size){
  const depth=new THREE.DepthTexture(size,size,THREE.UnsignedIntType);
  depth.compareFunction=THREE.LessEqualCompare;
  depth.minFilter=depth.magFilter=THREE.LinearFilter;
  const map=new THREE.WebGLRenderTarget(size,size,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthTexture:depth});
  map.texture.name='Sun shadow map';
  return map;
}

export function shareGeometry(source) {
  const geometry=new THREE.BufferGeometry();
  for(const [name,attr] of Object.entries(source.attributes))geometry.setAttribute(name,attr);
  if(source.index)geometry.setIndex(source.index);
  if(source.boundingBox)geometry.boundingBox=source.boundingBox.clone();
  if(source.boundingSphere)geometry.boundingSphere=source.boundingSphere.clone();
  for(const group of source.groups)geometry.addGroup(group.start,group.count,group.materialIndex);
  return geometry;
}

// Three draws the lowest number first. Leaves are cut out of their cards in the
// fragment shader, so the GPU can only skip a hidden one if whatever covers it
// is already drawn. Work outwards from the lens, then fill what is left with
// the costly ground and sky. All of these test depth, so only speed depends on it.
export const DRAW_ORDER={turf:-1,tree:-.8,grove:-.7,infill:-.5,rock:.5,canopy:.6,woodland:.7,skyline:.8,ground:5,sky:6};

export function freezeStatic(object) {
  object.updateMatrix();
  object.matrixWorld.copy(object.matrix);
  object.matrixAutoUpdate=false;
  object.matrixWorldAutoUpdate=false;
  object.matrixWorldNeedsUpdate=false;
  return object;
}

// MSAA cutouts use alpha to decide which samples to cover. Some browsers
// expose that alpha in an opaque canvas snapshot and unpremultiply it into
// bright edges. Restore only the canvas alpha once, after Three has restored
// its full colour mask. Leave offscreen targets and their alpha intact.
export function finishOpaqueFrame(renderer){
  if(renderer.getRenderTarget() || renderer.getClearAlpha()!==1)return;
  const gl=renderer.getContext();
  gl.colorMask(false,false,false,true);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.colorMask(true,true,true,true);
}

// Linear filtering of two packed bytes keeps sub-metre heights available on
// WebGL devices without depending on floating point texture filtering.
export function mountainLight(meta,heights,base) {
  const data=new Uint8Array(heights.length*2);
  for(let i=0;i<heights.length;i++){
    const h=Math.round(heights[i]*8);
    data[i*2]=h>>8;
    data[i*2+1]=h&255;
  }
  const map=new THREE.DataTexture(data,meta.nx,meta.ny,THREE.RGFormat);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return {
    uMassif:{value:map},
    uMapScale:{value:new THREE.Vector3(1/(meta.nx*meta.cell),-1/(meta.ny*meta.cell),((meta.nx-1)/2-(meta.originX??(meta.nx-1)/2))*meta.cell)},
    uDatum:{value:base}, uMist:{value:.25}, uDetail:{value:1}, uFrontCover:{value:-1}
  };
}

// The same relief field casts distant shadows and traces reflected skylines.
export const horizonGLSL=`
uniform sampler2D uMassif;
uniform vec3 uMapScale;
uniform float uDatum,uMist,uDetail;
// RG hold integrated mist and rays, B holds ridge cover, A holds cloud cover.
// B stores the combined ridge and cloud shadow. A is local wetness.
float sunlightBlocked(vec4 air){return air.b;}
float mountain(vec2 p){
  return dot(texture2D(uMassif,(p-vec2(uMapScale.z,0.))*uMapScale.xy+.5).rg,vec2(256.,1.))*(255./8.)-uDatum;
}
// Keep the first intersection as well as the highest crest. Only the
// lake uses the distance. Other shaders discard the second component.
vec2 reliefTrace(vec3 eye, vec3 ray){
  float slope=-2., hit=0., previous=0., prior=-4.;
  float stepLength=55.;
  float span=max(.001,length(ray.xz));
  vec2 heading=ray.xz/span;
  float rise=max(.007,ray.y/span);
  for(int i=0;i<11;i++){
    if(i>=7 && uDetail<.5)break;
    float h=mountain(eye.xz+heading*stepLength);
    float offset=h-eye.y-4.;
    slope=max(slope,offset/stepLength);
    float crossing=offset-stepLength*rise;
    if(hit==0. && crossing>=0.)hit=mix(previous,stepLength,-prior/max(.001,crossing-prior));
    prior=crossing;
    previous=stepLength;
    stepLength*=uDetail<.5?1.91:1.53;
  }
  return vec2(slope*inversesqrt(1.+slope*slope),hit);
}
float horizon(vec3 eye,vec3 ray){return reliefTrace(eye,ray).x;}
`;
// For the valley mist, integrate only the visible part of the view ray,
// with density concentrated above the ground and below the cloud ceiling.
// Returns how much the mist hides, then the sunbeams that cross it.
const mistGLSL=`${cloudGLSL}
vec2 valleyMist(vec3 point,vec3 sun,float time){
  vec3 delta=point-cameraPosition;
  float d=length(delta);
  if(d<60. || uMist<=0.)return vec2(0.);
  vec3 dir=delta/d;
  float viewLight=sun.y>-.04 ? pow(max(0.,dot(dir,sun)),5.) : 0.;
  float extent=min(d,6500.);
  float mist=0., rays=0.;
  float samples=uDetail<.5?3.:6.;
  for(int i=0;i<6;i++){
    if(float(i)>=samples)break;
    vec3 p=cameraPosition+dir*((float(i)+.5)*extent/samples);
    vec2 flow=(p.xz-vec2(4.7,-2.82)*time)*.0019;
    float billow=n2(flow);
    float floorHeight=mountain(p.xz);
    float layer=1.-smoothstep(28.,228.,abs(p.y-floorHeight-40.-145.*(billow-.5)));
    float density=layer*smoothstep(.42-.12*uMist,.83,billow)*(1.-smoothstep(1010.,1420.,p.y));
    mist+=density;
    if(viewLight>1e-4){
      float gap=1.-smoothstep(cloudEdge()-.12,cloudEdge()+.08,n2(cloudPoint(p,sun,time)));
      rays+=gap*(.14+density);
    }
  }
  float path=extent/samples;
  // A cool, thin layer grows between ridges even above the valley fog.
  // Clear air nearby keeps the outlines on the near ridge distinct.
  float high=smoothstep(1250.,2200.,.5*(point.y+cameraPosition.y));
  // The short ray to a nearby shoulder stays clear. Low, long paths
  // collect more light between successive crests, even from the air.
  float basin=(1.-smoothstep(510.,1240.,point.y))*smoothstep(320.,2600.,d);
  float air=max(0.,d-420.)*(.000029+.000062*uMist)*(1.-.52*high+.61*basin);
  float optical=air+mist*path*(.00059+.00078*uMist)*uMist*smoothstep(180.,720.,d);
  // A shallow pocket of mist at Izhincocha. Integrate a second, shorter
  // section of the same ray. Long rays should not step over a 200 m lake.
  vec3 eye=cameraPosition-vec3(2111.,3983.-uDatum,-2346.);
  if(uMist>.54 && dot(eye,eye)<160000.){
    float reach=min(d,335.);
    float lowMist=0.;
    for(int k=0;k<4;k++){
      vec3 q=eye+dir*(reach*(float(k)+.5)/4.);
      float lake=1.-smoothstep(.42,1.,length(q.xz/vec2(130.,132.)));
      float drift=n2((q.xz-vec2(1.9,-.78)*time)*.038);
      float height=1.-smoothstep(1.,5.+11.*drift,abs(q.y-3.));
      lowMist+=lake*height*(.28+.83*drift);
    }
    optical+=.00187*lowMist*reach*smoothstep(.54,.97,uMist)*smoothstep(60.,118.,d)
      *(1.-smoothstep(290.,400.,length(eye)));
  }
  float veil=min(.94,1.-exp(-optical));
  return vec2(veil,min(.24,rays*path*.00018*viewLight*uMist));
}
`;
// The light added by both, with the veil in alpha. Cool the mist after sunset
// and fade out sunbeams as the sun drops below the ridge line.
export const mistColourGLSL=`
uniform float uFrontCover;
vec4 mistColour(vec2 mist,vec3 sun){
  vec3 day=mix(vec3(.38,.54,.65),vec3(.72,.55,.38),1.-smoothstep(.26,.61,sun.y));
  if(uFrontCover>=0.){
    day=mix(vec3(.24,.355,.51),vec3(.63,.37,.225),1.-smoothstep(.035,.48,sun.y));
    day=mix(day,vec3(.075,.113,.17),smoothstep(.04,.72,uFrontCover));
    mist.y*=1.-smoothstep(.08,.52,uFrontCover);
  }
  vec3 ambient=mix(vec3(.020,.033,.072),day,smoothstep(-.20,.14,sun.y));
  return vec4(ambient*mist.x+vec3(1.,.82,.56)*mist.y*smoothstep(-.04,.16,sun.y),mist.x);
}
`;
export const alpineGLSL=horizonGLSL+mistGLSL+mistColourGLSL+volumeGLSL+`
#ifdef USE_AIR_MAP
uniform sampler2D uAirMap;
float ridgeShadow(vec3 point,vec3 sun){
  return sunlightBlocked(texture2D(uAirMap,(point.xz-vec2(uMapScale.z,0.))*uMapScale.xy+.5));
}
#else
float ridgeShadow(vec3 point,vec3 sun){
  return sun.y<.91 ? smoothstep(sun.y-.055,sun.y+.05,horizon(point,sun)) : 0.;
}
#endif
vec3 valleyLight(vec3 col,vec3 point,vec3 sun,float time){
  #ifdef USE_AIR_MAP
    vec2 air=texture2D(uAirMap,(point.xz-vec2(uMapScale.z,0.))*uMapScale.xy+.5).rg;
    vec4 mist=mistColour(vec2(air.x,air.y*2.),sun);
  #else
    vec4 mist=mistColour(valleyMist(point,sun,time),sun);
  #endif
  return throughCloud(col*(1.-mist.a)+mist.rgb,length(point-cameraPosition));
}
`;

// Most painted plants hold display colours and skip tone mapping. Take them
// back to scene light so shade and mist change them exactly like the ground.
// These are the ACES curve from three.js and its inverse.
export const filmGLSL=`
uniform float toneMappingExposure;
vec3 displayLight(vec3 c){
  c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c*toneMappingExposure/.6;
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
}
vec3 sceneLight(vec3 c){
  c=mat3(.64304,.05927,.00596,.31119,.93144,.06393,.04578,.00929,.93012)*min(c,vec3(.98));
  vec3 a=.0245786-.4329510*c,b=1.-.983729*c;
  c=(sqrt(max(vec3(0.),a*a+4.*b*(.000090537+.238081*c)))-a)/(2.*b);
  return max(vec3(0.),mat3(1.76474,-.14703,-.03634,-.67578,1.16025,-.16244,-.08896,-.01322,1.19877)*c)*.6/toneMappingExposure;
}
`;

// Give plants, rocks and trails the ridge shade and mist of the ground at their
// feet, and let low sun shine through leaves. Ridge shade only changes when the
// sun moves, so cache it separately and combine it with the camera's mist map.
export function landscapeLight({alpine,noiseGLSL,sun,strength,time,cloudAmount={value:.53}}) {
  const {width,height}=alpine.uMassif.value.image;
  const shadeMap=new THREE.WebGLRenderTarget(width,height,{format:THREE.RedFormat,depthBuffer:false});
  const map=new THREE.WebGLRenderTarget(width,height,{type:THREE.HalfFloatType,depthBuffer:false});
  const quad=new THREE.PlaneGeometry(2,2);
  const vertexShader='varying vec2 vMap; void main(){ vMap=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const shadePass=new THREE.Mesh(quad,new THREE.ShaderMaterial({
    uniforms:{...alpine,uLandSun:sun,uLandSunlight:strength},
    depthTest:false,depthWrite:false,toneMapped:false,vertexShader,
    fragmentShader:`
      varying vec2 vMap;
      uniform vec3 uLandSun;
      uniform float uLandSunlight;
      ${horizonGLSL}
      void main(){
        float shade=0.;
        if(uLandSunlight>0. && uLandSun.y<.91){
          vec2 p=(vMap-.5)/uMapScale.xy+vec2(uMapScale.z,0.);
          float crest=horizon(vec3(p.x,mountain(p),p.y),uLandSun);
          shade=smoothstep(uLandSun.y-.055,uLandSun.y+.05,crest);
        }
        gl_FragColor=vec4(shade,0.,0.,1.);
      }`,
  }));
  const wetness=alpine.uWetness??{value:0};
  const pass=new THREE.Mesh(quad,new THREE.ShaderMaterial({
    uniforms:{...alpine,uWetness:wetness,uShadeMap:{value:shadeMap.texture},uLandSun:sun,uLandTime:time,uCloudAmount:cloudAmount},
    depthTest:false,depthWrite:false,toneMapped:false,vertexShader,
    fragmentShader:`
      varying vec2 vMap;
      uniform sampler2D uShadeMap;
      uniform vec3 uLandSun;
      uniform float uLandTime,uWetness;
      ${noiseGLSL}${horizonGLSL}${mistGLSL}
      void main(){
        vec2 p=(vMap-.5)/uMapScale.xy+vec2(uMapScale.z,0.);
        vec3 root=vec3(p.x,mountain(p),p.y);
        vec2 mist=valleyMist(root,uLandSun,uLandTime);
        float cover=uMist>0. ? cloudShade(root,uLandSun,uLandTime) : 0.;
        float ridge=texture2D(uShadeMap,vMap).r;
        // Resolve illumination once per ground cell. That leaves one
        // channel for rain without adding a sampler to plants or lakes.
        gl_FragColor=vec4(mist.x,mist.y*.5,ridge+(1.-ridge)*cover,surfaceFilm(p,uWetness));
      }`,
  }));
  shadePass.frustumCulled=pass.frustumCulled=false;
  const shadeScene=new THREE.Scene(), scene=new THREE.Scene(), lens=new THREE.Camera();
  shadeScene.add(shadePass);
  scene.add(pass);
  const lastSun=new THREE.Vector3(Infinity,Infinity,Infinity);
  const lastEye=new THREE.Vector3(Infinity,Infinity,Infinity);
  let lastLit=-1, lastDetail=-1, lastMist=-1, lastCloud=-1, lastTime=Infinity, checkedFormat=false;
  let lastScans,lastFilm;
  const lastFront=new THREE.Vector4();
  function update(renderer,camera) {
    if(!checkedFormat && renderer.extensions){
      checkedFormat=true;
      if(!renderer.extensions.has('EXT_color_buffer_half_float') && !renderer.extensions.has('EXT_color_buffer_float')){
        map.texture.type=THREE.UnsignedByteType;
      }
    }
    lens.position.setFromMatrixPosition(camera.matrixWorld);
    const s=sun.value, lit=Number(strength.value>0 && s.y<.91);
    const detail=alpine.uDetail.value, mist=alpine.uMist.value, t=time.value;
    const lost=Boolean(renderer.properties &&
      (!renderer.properties.get(map).__webglFramebuffer || !renderer.properties.get(shadeMap).__webglFramebuffer));
    const shadeMoved=lost || lit!==lastLit || detail!==lastDetail ||
      (lit && lastSun.distanceToSquared(s)>2e-6);
    // Comparing the two skies can change the shadow field at a fixed instant.
    const front=alpine.uCell?.value;
    const moved=front && (front.w!==lastFront.w || (front.w===-1 &&
      (Math.abs(front.z-lastFront.z)>=.03 || front.x!==lastFront.x || front.y!==lastFront.y)));
    const airMoved=shadeMoved || moved || (front?.w!==-1 && wetness.value!==lastFilm) || alpine.uScans?.value!==lastScans || mist!==lastMist || cloudAmount.value!==lastCloud ||
      (mist>0 && (lens.position.distanceToSquared(lastEye)>.06 || Math.abs(t-lastTime)>=.03 ||
        lastSun.distanceToSquared(s)>2e-6));
    if(!shadeMoved && !airMoved)return;
    const target=renderer.getRenderTarget();
    if(shadeMoved){
      renderer.setRenderTarget(shadeMap);
      renderer.render(shadeScene,lens);
      lastLit=lit;
      if(lit)lastSun.copy(s);
    }
    if(airMoved){
      renderer.setRenderTarget(map);
      renderer.render(scene,lens);
      lastEye.copy(lens.position);
      lastScans=alpine.uScans?.value;lastFilm=wetness.value;
      if(front)lastFront.copy(front);
      lastMist=mist;lastDetail=detail;lastTime=t;lastCloud=cloudAmount.value;
      if(!lit)lastSun.copy(s);
    }
    renderer.setRenderTarget(target);
  }
  //   leaf: how much light passes through (0 for bare wood)
  //   tips: grass that thins toward the top of the blade
  //   facets: modeled leaves, each catching the light at its own angle
  //   stone: solid, and lit by the scene's own sun. A ridge takes that away
  //     and leaves the sky, so shaded rock turns flat instead of only dimmer
  //   ground: draped paths that share the terrain's full mist veil and haze
  //   grove: fine, moving gaps in the near canopy on understorey plants
  function light(material,{leaf=1,tips=false,facets=false,stone=false,ground=false,grove=false}={}) {
    const solid=stone || ground;
    const understory=!stone && Boolean(alpine.uUnderstory);
    const underCanopy=Boolean(grove && understory && !solid && material.isMeshBasicMaterial && alpine.uTreeShade);
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>`${key}-landscape-light-${leaf}-${tips}-${facets}-${solid}-${ground}-${understory}-${underCanopy}`;
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      Object.assign(shader.uniforms,{uAirMap:{value:map.texture},uMapScale:alpine.uMapScale,
        uCloudLight:alpine.uCloudLight,uCloudDepth:alpine.uCloudDepth,uCloudPixel:alpine.uCloudPixel,uFrontCover:alpine.uFrontCover,
        uDetail:alpine.uDetail,uLandSun:sun,uLandSunlight:strength});
      if(understory)for(const key of ['uUnderstory','uUnderstoryOrigin','uUnderstoryScale','uUnderstoryActive']){
        shader.uniforms[key]=alpine[key];
      }
      // WebGL checks a comparison sampler even at zero strength.
      const windows=underCanopy && playerSun(renderer);
      if(windows)Object.assign(shader.uniforms,{uGroveMatrix:windows.matrix,uSunDepth:windows.depth,uTreeShade:alpine.uTreeShade});
      // Millions of vertices carry these, so keep them few:
      // mist, sunbeams, ridge shade, and sun coming through from behind (or ground haze).
      const varyings='centroid varying vec4 vAir;\nvarying float vAirDistance;\nuniform vec3 uLandSun;\n'
        +(windows ? 'centroid varying vec4 vGrove;\n' : '')
        +(ground ? 'centroid varying float vTreadFilm;\n' : '')
        +(tips ? 'varying float vTip;\n' : '')+(facets ? 'varying vec3 vEyePoint;\n' : '');
      const painted=!material.toneMapped;
      const veil=ground ? '1.' : '.78', beams=ground ? '2.' : '1.56';
      shader.vertexShader=varyings+`
        uniform sampler2D uAirMap;
        uniform vec3 uMapScale;
        uniform float uLandSunlight,uDetail;
        ${windows ? 'uniform mat4 uGroveMatrix; uniform float uTreeShade;' : ''}
        ${understory ? `
        uniform sampler2D uUnderstory;
        uniform vec2 uUnderstoryOrigin;
        uniform float uUnderstoryScale,uUnderstoryActive;
        ` : ''}
      `+shader.vertexShader.replace('#include <fog_vertex>',`
        #include <fog_vertex>
        vAir=vec4(0.);
        vAirDistance=length(mvPosition.xyz);
        ${tips ? 'vTip=smoothstep(-.02,.62,position.y);' : ''}
        ${facets ? 'vEyePoint=mvPosition.xyz;' : ''}
        ${ground ? 'vTreadFilm=0.;' : ''}
        ${windows ? 'vGrove=vec4(0.);' : ''}
        if(mvPosition.z<1e5){
          #ifdef USE_INSTANCING
            vec3 foot=(modelMatrix*instanceMatrix[3]).xyz;
          #else
            vec3 foot=(modelMatrix*vec4(transformed,1.)).xyz;
          #endif
          vec4 air=texture2D(uAirMap,(foot.xz-vec2(uMapScale.z,0.))*uMapScale.xy+.5);
          ${!solid ? `
          #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
            // One sample for the whole clump, including the painted cards.
            vColor.rgb*=mix(vec3(1.),vec3(.75,.85,.87),air.w);
          #endif
          ` : ''}
          ${understory ? `
          ${windows ? `
          if(uTreeShade>.001) {
            vec4 receiver=vec4(transformed,1.);
            #ifdef USE_INSTANCING
              receiver=instanceMatrix*receiver;
            #endif
            vGrove.xyz=(uGroveMatrix*(modelMatrix*receiver)).xyz;
            // Keep the receiver just in front of its coarser casting model.
            vGrove.z-=.054*length(vec3(uGroveMatrix[0].z,uGroveMatrix[1].z,uGroveMatrix[2].z));
            vGrove.w=air.z;
          }
          ` : ''}
          // Project the live crown and boulder footprints towards the sun.
          // Sample at the stem so a whole blade moves in the same light.
          // The upper canopy rises out of its own shade.
          if(uUnderstoryActive>.5 && vAirDistance<71. && uLandSunlight>.001){
            float low=1.;
            #ifdef USE_INSTANCING
              low=1.-smoothstep(.42,3.65,transformed.y*instanceMatrix[1].y);
            #endif
            vec2 uv=(foot.xz-uUnderstoryOrigin)*uUnderstoryScale+.5;
            vec2 ray=uLandSun.xz/max(.36,uLandSun.y)*uUnderstoryScale;
            float shade=texture2D(uUnderstory,uv+ray*3.8).b;
            float rock=texture2D(uUnderstory,uv+ray*.85).a;
            float near=1.-smoothstep(32.,71.,vAirDistance);
            ${windows ? 'vGrove.w=air.z+(1.-air.z)*.79*rock*near*low;' : ''}
            air.z+=(1.-air.z)*min(.94,.98*shade+.79*rock)*near*low;
          }
          ` : ''}
          float fourth=0.;
          ${solid ? (ground ? `
          vTreadFilm=air.w;
          fourth=(1.-exp(-max(0.,length(mvPosition.xyz)-220.)*.000095))*.52*uLandSunlight;
          ` : 'fourth=air.w;') : `
          // Single leaves transmit light. A whole crown far away does not.
          if(uDetail>=.5){
            float facing=max(0.,dot(normalize(mvPosition.xyz),mat3(viewMatrix)*uLandSun));
            fourth=facing*facing*facing*(1.-air.z)*(1.-smoothstep(45.,380.,length(mvPosition.xyz)))*uLandSunlight;
          }
          `}
          // Hold the mist back a little on upright silhouettes; trails match the ground.
          vAir=vec4(${veil}*air.x,${beams}*air.y,air.z*${solid ? 'smoothstep(0.,.69,uLandSunlight)' : 'uLandSunlight'},fourth);
        }
      `);
      let fragment=shader.fragmentShader;
      if(ground){
        fragment=fragment.replace('#include <color_fragment>',`
          #include <color_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.155,.245,.34),vAir.w);
        `);
      }
      const wet=solid && (material.isMeshLambertMaterial || material.isMeshStandardMaterial || material.isMeshPhongMaterial);
      shader.fragmentShader=varyings+(windows ? sunbreakGLSL : '')+mistColourGLSL+volumeGLSL+(painted ? filmGLSL : '')+fragment.replace('#include <opaque_fragment>',`
        ${facets ? 'vec3 blade=cross(dFdx(vEyePoint),dFdy(vEyePoint))+vec3(0.,0.,1e-9);' : ''}
        ${solid ? `
        // Take out blocked direct light before applying water absorption,
        // or subtracting a dry highlight can turn shaded wet rock black.
        outgoingLight=outgoingLight-(reflectedLight.directDiffuse+reflectedLight.directSpecular)*vAir.z;
        ${stone && wet ? 'outgoingLight-=totalEmissiveRadiance*(1.-smoothstep(-.04,.30,uLandSun.y));' : ''}
        ` : ''}
        ${wet ? `
        // A wet surface absorbs more diffuse light. Only grazing angles
        // and faces pointing toward the sun catch the water film.
        float localWet=clamp(${ground?'vTreadFilm':'vAir.w'},0.,1.);
        if(localWet>.001){
          vec3 wetView=normalize(vViewPosition);
          vec3 wetSun=mat3(viewMatrix)*uLandSun;
          float grazing=pow(1.-clamp(dot(normal,wetView),0.,1.),4.);
          float porous=smoothstep(.98,1.54,diffuseColor.g/max(.012,diffuseColor.r));
          float gloss=pow(max(0.,dot(normal,normalize(wetSun+wetView))),32.);
          float film=localWet*(1.-.82*porous);
          outgoingLight*=mix(vec3(1.),vec3(.54,.59,.64),localWet*(1.-.34*porous));
          outgoingLight+=film*(.18*grazing*outgoingLight+max(0.,uLandSun.y)*
            (vec3(.083,.078,.066)*gloss*(1.-vAir.z)+vec3(.024,.040,.061)*grazing));
        }` : ''}
        if(dot(vAir,vec4(1.,1.,1.,${solid ? '0.' : '1.'}))>.002 || uCloudPixel.x>0. && vAirDistance>28.${windows ? ' || (uTreeShade>.001 && vAirDistance<71.)' : ''}){
          ${solid ? `
          // What is left is sky, as cool as the shade on the ground beside it.
          vec3 lit=outgoingLight*mix(vec3(1.),vec3(.66,.82,1.),vAir.z);
          ` : `
          vec3 body=${painted ? 'sceneLight(outgoingLight)' : 'outgoingLight'};
          ${leaf>0 ? `
          vec3 lit=body;
          if(vAir.w>.001){
            // Against the light, bark and the foot of a tussock stay dark while
            // thin green and straw tissue glows. Read the pigment before the
            // weather tints it.
            vec3 pigment=diffuseColor.rgb/max(vec3(.02),diffuse);
            float thin=${leaf.toFixed(2)}${tips ? '*vTip' : ''}*smoothstep(.34,.62,pigment.g/max(.004,pigment.r));
            ${facets ? 'thin*=.1+abs(dot(normalize(blade),mat3(viewMatrix)*uLandSun));' : ''}
            // MSAA edge samples can extrapolate a pigment below zero.
            lit+=vAir.w*(body*(.62*thin-.48)+sqrt(max(vec3(0.),body))*vec3(.40,.40,.11)*thin);
          }
          ` : 'vec3 lit=body*(1.-.48*vAir.w);'}
          ${windows ? `
          vec2 patchLight=sunlightInGaps(vAir.z);
          lit*=mix(vec3(1.),vec3(.3,.452,.643),patchLight.x);
          lit*=1.+vec3(.215,.142,.056)*patchLight.y;
          ` : 'lit*=mix(vec3(1.),vec3(.36,.51,.74),vAir.z);'}
          `}
          vec4 mist=mistColour(vAir.xy,uLandSun);
          lit=lit*(1.-mist.a)+mist.rgb;
          lit=throughCloud(lit,vAirDistance);
          outgoingLight=${painted ? 'displayLight(lit)' : 'lit'};
        }
        #include <opaque_fragment>
      `).replace('#include <fog_fragment>',cloudFogGLSL);
    };
    return material;
  }
  return {light,update,texture:map.texture,dispose(){
    shadeMap.dispose();map.dispose();quad.dispose();shadePass.material.dispose();pass.material.dispose();
  }};
}

export function ridgeSunlight(sampleGround,point,ray) {
  if(ray.y>=.91 || !sampleGround)return 1;
  const horiz=Math.hypot(ray.x,ray.z);
  if(horiz<.001)return 1;
  const hx=ray.x/horiz, hz=ray.z/horiz;
  let slope=-2, step=55;
  for(let i=0;i<11;i++){
    const h=sampleGround(point.x+hx*step,point.z+hz*step);
    slope=Math.max(slope,(h-point.y-4)/step);
    step*=1.53;
  }
  const crest=slope/Math.hypot(1,slope);
  return 1-THREE.MathUtils.smoothstep(crest,ray.y-.055,ray.y+.05);
}

// A moving shadow frustum resolves feet and feather tips without drawing the
// entire massif into a shadow map. Ridges use the DEM above.
// Among trees it widens and slides ahead of the lens. Shade is then already
// on the ground when it comes into view, instead of growing in on approach.
const closeSpan=5, woodLead=15;
const upright=new THREE.Vector3(0,1,0);
export function playerShadows(renderer,scene,sun,world,condor,hiker,camera) {
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  sun.castShadow=true;
  scene.add(sun.target);
  const shadow=sun.shadow;
  const sunDepth={value:null};
  playerMaps.set(renderer,{depth:sunDepth,matrix:{value:shadow.matrix}});
  shadow.normalBias=.022;
  shadow.autoUpdate=false;
  shadow.needsUpdate=true;
  shadow.intensity=0;
  let span=closeSpan,depth=0,resting=false;
  // Make the map here, before the first frame. Three would make one without a
  // depth texture, and the browser refuses to draw the ground without it.
  function setSize(size){
    shadow.mapSize.set(size,size);
    shadow.map?.dispose?.();
    shadow.map=shadowTarget(size);
    sunDepth.value=shadow.map.depthTexture;
  }
  function frame(size,distance){
    span=size;depth=distance;
    Object.assign(shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:2*depth+30});
    shadow.camera.updateProjectionMatrix();
    // The bias is a fraction of the depth range. Keep it at 19 mm.
    shadow.bias=-.019/(shadow.camera.far-1);
  }
  setSize(1024);
  frame(closeSpan,44);
  const direction=new THREE.Vector3(),cast=new THREE.Vector3(0,1,0);
  const focus=new THREE.Vector3(),centre=new THREE.Vector3();
  const right=new THREE.Vector3(),up=new THREE.Vector3();
  const woods=createShadowWindow();
  return (light,enabled,subject,firstPerson=false)=>{
    const actor=condor.group.visible?condor.group:hiker.group;
    const p=subject ? focus.set(subject.x,subject.y,subject.z) : actor.position;
    const altitude=p.y-world.sampleHeight(p.x,p.z);
    direction.copy(light).normalize();
    // In the walking lens the avatar is deliberately hidden. Its position
    // remains the focus for the canopy, with no invisible hiker caster.
    const walk=firstPerson && !subject && !condor.group.visible && actor.parent.visible;
    // Look past the edge of the shadow window, so it is never seen to open.
    const nearby=enabled && !condor.group.visible && Boolean(world.treesNear?.(p.x,p.z,58) || world.valleyForest?.treesNear?.(p.x,p.z,58));
    const active=enabled && (subject || (actor.visible && actor.parent.visible) || (walk && nearby)) &&
      altitude<28 && direction.y>.15;
    const lit=active ? ridgeSunlight(world.sampleBase,p,direction) : 0;
    const intensity=lit>.005 ? .83*lit*(1-THREE.MathUtils.smoothstep(altitude,16,28)) : 0;
    const woodland=intensity>0 && nearby;
    const fine=world.fineShadows ?? false;
    // Half the width of the window. Both sizes keep about 3 cm to a texel.
    const wide=fine ? 32 : 18;
    const size=woodland && fine ? 2048 : 1024;
    if(shadow.mapSize.x!==size)setSize(size);
    const target=woodland ? wide : closeSpan;
    // Ease between the two only while a shadow is already on screen.
    const next=!shadow.intensity || Math.abs(target-span)<=.02 ? target : span+(target-span)*.18;
    // Hold the light still between steps too small to see. Together with whole
    // texel steps below, this keeps the edges of the shade from crawling.
    if(cast.dot(direction)<1-1e-6)cast.copy(direction);
    // At a low sun the window lies along the ground, and needs more depth.
    const reach=Math.max(44,Math.min(230,next/Math.tan(Math.asin(Math.min(.999,cast.y)))+26));
    if(next!==span || Math.abs(reach-depth)>1)frame(next,reach);
    centre.copy(p);
    if(woodland && camera && !subject){
      camera.getWorldDirection(focus).setY(0);
      if(focus.lengthSq()>1e-6)centre.addScaledVector(focus.normalize(),woodLead*wide/32);
      centre.y=world.sampleBase(centre.x,centre.z);
    }
    right.crossVectors(upright,cast).normalize();
    up.crossVectors(cast,right);
    const texel=2*span/shadow.mapSize.x;
    for(const axis of [right,up]){
      const at=centre.dot(axis);
      centre.addScaledVector(axis,Math.round(at/texel)*texel-at);
    }
    if(woodland)woods.place(centre,cast,span);
    woods.active=woodland;
    world.setTreeShadows?.(woodland,woods,intensity/.83);
    shadow.radius=woodland ? 1.45 : 1;
    shadow.intensity=intensity;
    // The ground samples this map even with no shadow in it. Draw a new one, or
    // one lost with the graphics context, whatever the sun is doing.
    const blank=Boolean(renderer.properties && !renderer.properties.get(shadow.map).__webglFramebuffer);
    // In the first person only the wind stirs this map. Redraw it on every
    // second frame. The old one stays registered with the ground until then.
    resting=walk && woodland && next===wide && !blank && !resting;
    shadow.needsUpdate=intensity>0 && !resting || blank;
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(cast,depth);
  };
}
