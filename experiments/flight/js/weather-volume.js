import * as THREE from '../vendor/three.module.js';
import { satelliteVolumeGLSL, resolveScansGLSL } from './satellite-light.js';
import { frontGLSL } from './landscape-weather.js';

// One small periodic volume, generated only when the living sky is visited.
// R carries the broad billows, G erodes their edges. Trilinear interpolation
// keeps the field continuous through a bank, even when flying straight up.
function turbulence(){
  const side=64, count=side**3;
  const density=new Float32Array(count),detail=new Float32Array(count);
  let seed=7919;
  for(const [size,weight,erosion] of [[4,.55,0],[8,.25,0],[16,.13,.52],[32,.07,.30],[64,0,.18]]){
    const grid=new Float32Array(size**3);
    for(let i=0;i<grid.length;i++){
      seed=seed*16807%2147483647;
      grid[i]=seed/2147483647;
    }
    const lo=[],hi=[],t=[];
    for(let i=0;i<side;i++){
      const cell=i*size/side, floor=Math.floor(cell),f=cell-floor;
      lo.push(floor);hi.push((floor+1)%size);t.push(f*f*(3-2*f));
    }
    let index=0;
    for(let z=0;z<side;z++)for(let y=0;y<side;y++){
      const a=(lo[z]*size+lo[y])*size,b=(lo[z]*size+hi[y])*size;
      const c=(hi[z]*size+lo[y])*size,d=(hi[z]*size+hi[y])*size;
      const wa=(1-t[z])*(1-t[y]),wb=(1-t[z])*t[y],wc=t[z]*(1-t[y]),wd=t[z]*t[y];
      for(let x=0;x<side;x++,index++){
        const l=lo[x],h=hi[x];
        const low=grid[a+l]*wa+grid[b+l]*wb+grid[c+l]*wc+grid[d+l]*wd;
        const high=grid[a+h]*wa+grid[b+h]*wb+grid[c+h]*wc+grid[d+h]*wd;
        const value=low+(high-low)*t[x];
        density[index]+=value*weight;
        detail[index]+=value*erosion;
      }
    }
  }
  const data=new Uint8Array(count*2);
  for(let i=0;i<count;i++){
    data[2*i]=Math.round(density[i]*255);
    data[2*i+1]=Math.round(detail[i]*255);
  }
  const map=new THREE.Data3DTexture(data,side,side,side);
  map.format=THREE.RGFormat;
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.wrapS=map.wrapT=map.wrapR=THREE.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

// March once, retaining both the full sky and the light in front of the
// mapped relief. Surface shaders sample the shorter integral at their own
// full-resolution silhouette. A cloud on the far side cannot tint a near
// ridge, even when both share a pixel with rain at a different depth.
export function volumeUniforms(){
  return {
    uCloudLight:{value:null},uCloudDepth:{value:null},
    uCloudPixel:{value:new THREE.Vector2()},
  };
}
export const volumeGLSL=`
uniform sampler2D uCloudLight,uCloudDepth;
uniform vec2 uCloudPixel;
float cloudTransmission=1.;
vec4 resolveLayer(sampler2D image,vec2 uv){
  // Resolve the four interleaved offsets before upsampling the weather.
  vec2 h=.59/vec2(textureSize(image,0));
  return .25*(texture2D(image,uv+h)+texture2D(image,uv-h)
    +texture2D(image,uv+vec2(h.x,-h.y))+texture2D(image,uv+vec2(-h.x,h.y)));
}
vec3 throughCloud(vec3 sky, float depth){
  if(uCloudPixel.x==0. || depth<28.)return sky;
  vec2 uv=gl_FragCoord.xy*uCloudPixel;
  vec4 layer=depth>50000. ? resolveLayer(uCloudLight,uv) : resolveLayer(uCloudDepth,uv)*smoothstep(28.,195.,depth);
  cloudTransmission=1.-layer.a;
  return sky*cloudTransmission+layer.rgb;
}
`;

// Three applies distance fog after tone mapping. A distant mountain's fog
// belongs behind the cloud in front of it. Otherwise the hill's silhouette
// reappears as a flat patch of fog when seen from above a storm.
export const cloudFogGLSL=`
  vec3 beforeFog=gl_FragColor.rgb;
  #include <fog_fragment>
  gl_FragColor.rgb=mix(beforeFog,gl_FragColor.rgb,cloudTransmission);
`;

const scatter=`
precision highp sampler3D;
uniform sampler3D uNoise;
uniform sampler2D uMassif;
uniform vec3 uMapScale;
uniform float uDatum;
uniform mat4 uRay;
uniform vec3 uEye, uSun, uHorizon;
uniform vec4 uStrike;
uniform float uTime, uDay, uGold, uMist, uSteps, uRainbow;
in vec2 vScreen;
layout(location=0) out vec4 radiance;
layout(location=1) out vec4 valley;

${frontGLSL}
const float extent=12500.;
float cloudProfile(float height,float cover,float billow){
  float bottom=1540.-350.*cover;
  float top=2340.+805.*cover+clamp((billow-.58)*1160.,-440.,110.);
  return smoothstep(bottom-90.,bottom+145.,height)*(1.-smoothstep(top-470.,top+20.,height));
}
float body(vec3 uvw,float y,float cover){
  float noise=texture(uNoise,uvw).r;
  return clamp((noise-.544+.242*cover)*4.9-(1.-cloudProfile(y,cover,noise))*1.65,0.,1.);
}

// Red on the outside of the primary, reversed in a much fainter outer bow.
vec3 bowColour(float band){
  vec3 offset=(band-vec3(.21,.49,.77))*vec3(4.25,3.85,4.);
  return exp(-offset*offset)*vec3(.48,.40,.43);
}

void main(){
  vec3 ray=normalize((uRay*vec4(vScreen,1.,1.)).xyz);
  radiance=valley=vec4(0.);
  float invY=1./(abs(ray.y)<.0001?.0001:ray.y);
  vec2 slab=(vec2(610.,3250.)-uEye.y)*invY;
  float nearD=max(8.,min(slab.x,slab.y));
  float farD=min(extent,max(slab.x,slab.y));
  if(farD<=nearD)return;
  // Interleaved gradient noise breaks up coherent slices. The offset stays
  // fixed while the view is held, including for a field-camera exposure.
  float jitter=.06+.88*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float solar=dot(ray,uSun),facing=max(0.,solar);
  vec3 bow=vec3(0.);
  if(uRainbow>0. && solar<-.54 && solar>-.80){
    bow=uRainbow*(bowColour((-solar-.738)/.032)+.135*bowColour((solar+.635)/.058));
  }
  float rim=pow(facing,14.);
  float sunlit=smoothstep(-.12,.12,uSun.y);
  vec3 sunColour=mix(vec3(1.,.94,.81),vec3(1.,.38,.102),uGold);
  vec3 zenith=mix(vec3(.017,.026,.064),vec3(.33,.47,.67),uDay);
  vec3 shade=mix(vec3(.012,.021,.05),mix(vec3(.050,.087,.16),vec3(.085,.059,.106),uGold),uDay);
  vec3 backLight=sunColour*sunlit*(1.38+1.94*rim+2.45*pow(facing,72.));
  float stepCount=ceil(clamp((farD-nearD)/90.,uSteps*.5,uSteps));
  float stepSize=(farD-nearD)/stepCount;
  // For grazing views bias samples towards the camera and the near ridge.
  float bias=smoothstep(2800.,10500.,farD-nearD)*.69;
  float trans=1.,visible=1.;
  float shaft=smoothstep(.55,.94,facing)*smoothstep(.02,.23,uSun.y)*sunlit*(.47+.75*uGold);
  // Resolve the narrowest gaps across the direction of the sunlight. This
  // projection stays anchored in the moving cloud field as the lens turns.
  // The march below accumulates the light only in visible, humid air.
  float shafts=0.;
  if(shaft>.001 && uEye.y<1750.){
    vec3 radial=ray-uSun*facing;
    float spread=length(radial);
    vec3 spoke=radial/max(.001,spread);
    float reach=5200.-2350.*uSun.y;
    vec3 aperture=uEye+uSun*reach;
    vec3 uv=airCoord(aperture+spoke*reach*.138,uTime);
    vec2 broad=texture(uNoise,uv).rg;
    vec2 fine=texture(uNoise,uv*3.41+vec3(.02,uTime*.00089,-.23)).rg;
    float edge=texture(uNoise,airCoord(aperture+spoke*reach*.127,uTime)).g;
    float density=dot(broad-.5,vec2(.36,.42))+.46*(edge-.5)+dot(fine-.5,vec2(.6,.31));
    float opening=smoothstep(-.125,.17,-density);
    shafts=opening*opening*(1.-smoothstep(-.05,.36,spoke.y)*.84)*smoothstep(.015,.072,spread)
      *(1.-smoothstep(.40,.82,spread))*(1.-smoothstep(1310.,1750.,uEye.y));
  }
  vec3 light=vec3(0.);
  for(int i=0;i<64;i++){
    if(float(i)>=stepCount || trans<.012)break;
    float f=(float(i)+jitter)/stepCount;
    float d=nearD+(farD-nearD)*mix(f,f*f,bias);
    float ds=stepSize*mix(1.,2.*f,bias);
    vec3 p=uEye+ray*d;
    if(visible>.001 && p.y<1750.){
      float ground=dot(texture(uMassif,(p.xz-vec2(uMapScale.z,0.))*uMapScale.xy+.5).rg,vec2(256.,1.))*(255./8.)-uDatum;
      // Smooth a final partial step across the DEM's 40 m cells.
      float bias=smoothstep(130.,550.,d);
      visible=min(visible,smoothstep(-12.+bias*15.,10.+bias*(26.+.06*ds),p.y-ground));
    }
    // A rising ray above the highest neighbouring crest belongs only to sky.
    visible*=1.-smoothstep(1360.,1480.,p.y)*smoothstep(.001,.06,ray.y);
    float cover=front(p.xz);
    vec3 uvw=airCoord(p,uTime);
    vec2 n=texture(uNoise,uvw).rg;
    // The bow belongs to suspended droplets between the eye and the hills.
    // Let it continue down across distant ridges and fade against near ones.
    if(uRainbow>0. && solar<-.54 && solar>-.80 && p.y<2080.){
      float droplets=.15+.85*smoothstep(.29,.67,n.r+.25*(n.g-.5));
      droplets*=smoothstep(200.,920.,d)*smoothstep(820.,1100.,p.y)*(1.-smoothstep(1470.,2080.,p.y));
      vec3 arc=bow*trans*ds*.00071*exp(-d*.00044)*droplets;
      light+=arc;
      valley.rgb+=arc*visible;
    }
    float profile=cloudProfile(p.y,cover,n.r);
    float base=(n.r-.562+.251*cover)*4.77-(1.-profile)*1.64;
    float cloud=0.;
    if(base>-.25 && profile>0.){
      vec2 fine=texture(uNoise,uvw*3.41+vec3(.02,uTime*.00089,-.23)).rg;
      cloud=smoothstep(.01,.78,base+.93*(n.g-.5)+1.12*(fine.r-.5)+.65*(fine.g-.5));
    }
    float column=0.,scud=0.;
    if(p.y<1780.){
      // Thin vertical curtains of precipitation below the cloud, streaked by
      // the same crosswind that tips the foreground drops.
      vec2 xz=p.xz-flow*(uTime*14.-(1550.-p.y)*.34);
      vec2 rainNoise=texture(uNoise,vec3(xz*.00059,.24)).rg;
      column=smoothstep(.16,.93,cover)*smoothstep(.355,.68,rainNoise.r+.45*(rainNoise.g-.5))
        *(1.-smoothstep(1250.,1780.,p.y));
      // Slender strands collect along the lake basins. Warm air tears
      // them apart from above, leaving a few lit wisps against the ridge.
      float bank=1.-smoothstep(13.,125.,abs(p.y-988.-207.*(n.r-.5)-80.*(rainNoise.g-.5)));
      scud=bank*smoothstep(.455,.76,n.r+.32*(n.g-.5)+.48*(rainNoise.r-.5))*uMist*smoothstep(145.,650.,d);
    }
    float tau=cloud*.0082+column*.00077+scud*.00235;
    if(shaft>.001 && p.y<1660. && cover<.55 && d>120.){
      // Crepuscular rays are lit gaps in moist air. Sample back towards the
      // sun so the shafts converge on the sun as the lens rolls and pans.
      float rise=max(120.,1720.-p.y);
      vec3 ceiling=p+uSun*min(5400.,rise/max(.085,uSun.y));
      vec2 opening=texture(uNoise,airCoord(ceiling,uTime)).rg;
      float gap=1.-smoothstep(.425,.525,opening.r+.61*(opening.g-.5)+.24*front(ceiling.xz));
      vec3 beam=sunColour*shaft*trans*(.68*gap*gap+.52*shafts)*(1.-smoothstep(1210.,1660.,p.y))
        *(1.-smoothstep(.09,.55,cover))*smoothstep(120.,470.,d)*ds*.00030;
      light+=beam;
      valley.rgb+=beam*visible;
    }
    if(tau<.000002)continue;
    float opacity=1.-exp(-tau*ds);
    float contribution=opacity*trans;
    float beam=0.;
    // The storm blocks light under its base, but an observer flying above it
    // still sees the sunlit tops and their shadows on neighbouring towers.
    float overcast=cover*(1.-smoothstep(1890.,2880.,p.y));
    if(sunlit>0. && overcast<.98){
      vec3 towards=airCoord(p+uSun*155.,uTime);
      float close=body(towards,p.y+uSun.y*155.,cover);
      vec3 farPoint=p+uSun*490.;
      float upper=body(airCoord(farPoint,uTime),farPoint.y,front(farPoint.xz));
      beam=exp(-close*1.85-upper*2.2-overcast*2.2-cloud*.69)*(1.-smoothstep(.7,.98,overcast));
    }
    float high=smoothstep(1110.,2460.,p.y);
    vec3 sky=mix(shade,zenith,high*.73+.15*(1.-cloud));
    vec3 local=sky*(1.-.68*overcast)+backLight*beam*(.29+.86*high+.27*cloud+.25*scud);
    local+=vec3(.05,.075,.10)*column*uDay;
    if(uStrike.w>0.){
      vec3 delta=(p-uStrike.xyz)*vec3(.002,.0027,.002);
      local+=vec3(.63,.77,1.)*uStrike.w*6.0*exp(-dot(delta,delta));
    }
    float haze=1.-exp(-d*(.000053+.000015*cover));
    vec3 lit=mix(local,uHorizon,haze)*contribution;
    light+=lit;
    valley+=vec4(lit,contribution)*visible;
    trans*=1.-opacity;
  }
  radiance=vec4(light,1.-trans);
}
`;

// Bounded by the long edge on portrait as well as landscape displays. Keep
// the framebuffer lazy and reuse a paused view until the lens or sky changes.
export function volumeBudget(width,height,quality,compact){
  const small=compact || Math.min(width,height)<490;
  const [edge,steps]=quality==='low'?[288,18]:small?[384,24]:quality==='medium'?[512,32]:[768,48];
  const scale=Math.min(1,edge/Math.max(width,height));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)),steps];
}

export function createCloudVolume(renderer,sky,compact,alpine){
  const supportsFloat=renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const target=new THREE.WebGLRenderTarget(1,1,{
    count:2,depthBuffer:false,type:supportsFloat?THREE.HalfFloatType:THREE.UnsignedByteType,
  });
  const noise=turbulence();
  alpine.uWeatherNoise.value=noise;
  const quad=new THREE.PlaneGeometry(2,2);
  const u={
    uMassif:alpine.uMassif,uMapScale:alpine.uMapScale,uDatum:alpine.uDatum,
    uNoise:{value:noise},uEye:{value:new THREE.Vector3()},uRay:{value:new THREE.Matrix4()},
    uCell:alpine.uCell,uStrike:alpine.uStrike,
    uScans:alpine.uScans,uScan:alpine.uScan,uDeck:alpine.uDeck,uCeiling:{value:0},
    uSun:sky.uSun,uHorizon:sky.uHorizon,uDay:{value:0},uGold:{value:0},
    uMist:{value:0},uSteps:{value:0},uTime:{value:-Infinity},uRainbow:sky.uRainbow,
  };
  const material=new THREE.ShaderMaterial({
    glslVersion:THREE.GLSL3,uniforms:u,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'out vec2 vScreen; void main(){ vScreen=position.xy; gl_Position=vec4(vScreen,0.,1.); }',
    fragmentShader:scatter,
  });
  let satellite,raw,resolve;
  const mesh=new THREE.Mesh(quad,material);
  mesh.frustumCulled=false;
  const pass=new THREE.Scene(),lens=new THREE.Camera();
  pass.add(mesh);
  const size=new THREE.Vector2(),ray=new THREE.Matrix4();
  sky.uCloudLight.value=target.textures[0];
  sky.uCloudDepth.value=target.textures[1];
  let last=null;
  function render(camera,frame,quality){
    const previous=renderer.getRenderTarget();
    if(previous)size.set(previous.width,previous.height);
    else renderer.getDrawingBufferSize(size);
    if(!size.x || !size.y)return;
    const [w,h,steps]=volumeBudget(size.x,size.y,quality,compact);
    const observed=alpine.uScan.value.x>=0.;
    if(observed){
      satellite??=new THREE.ShaderMaterial({
        glslVersion:THREE.GLSL3,uniforms:u,depthTest:false,depthWrite:false,toneMapped:false,
        vertexShader:material.vertexShader,fragmentShader:satelliteVolumeGLSL,
      });
      raw??=target.clone();
      resolve??=new THREE.ShaderMaterial({
        glslVersion:THREE.GLSL3,depthTest:false,depthWrite:false,toneMapped:false,
        uniforms:{litSky:{value:raw.textures[0]},litGround:{value:raw.textures[1]}},
        vertexShader:material.vertexShader,fragmentShader:resolveScansGLSL,
      });
      u.uCeiling.value=frame.archive.inversion?1530.:frame.archive.ridge?3200.:
        frame.archive.name==='morning'?3900.:13500.;
    }
    mesh.material=observed?satellite:material;
    const eye=camera.position;
    const {time,clock,hour,day,gold,origin,mist,strike,front}=frame;
    ray.copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse);
    sky.uCloudPixel.value.set(1/size.x,1/size.y);
    if(last && w===target.width && h===target.height && steps===u.uSteps.value &&
      frame.archive?.name===last.archive?.name && frame.archive?.reference===last.archive?.reference &&
      time===last.time && clock===last.clock && hour===last.hour && front===last.front &&
      origin.x===last.origin.x && origin.z===last.origin.z && strike?.flash===last.strike?.flash &&
      eye.equals(u.uEye.value) && ray.equals(u.uRay.value) && renderer.properties.get(target).__webglFramebuffer)return;
    target.setSize(w,h);
    u.uEye.value.copy(eye);
    u.uRay.value.copy(ray);
    alpine.uCloudView.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.uTime.value=clock;
    u.uSteps.value=steps;
    u.uDay.value=day;
    u.uGold.value=gold;
    u.uMist.value=mist;
    if(observed){
      raw.setSize(w,h);
      renderer.setRenderTarget(raw);
      renderer.render(pass,lens);
      mesh.material=resolve;
    }
    renderer.setRenderTarget(target);
    renderer.render(pass,lens);
    renderer.setRenderTarget(previous);
    last=frame;
  }
  function dispose(){
    noise.dispose();
    target.dispose();
    quad.dispose();
    material.dispose();
    satellite?.dispose();
    raw?.dispose();
    resolve?.dispose();
  }
  return {render,dispose};
}
