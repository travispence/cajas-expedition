import * as THREE from '../vendor/three.module.js';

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
    uMapScale:{value:new THREE.Vector2(1/(meta.nx*meta.cell),-1/(meta.ny*meta.cell))},
    uDatum:{value:base}, uMist:{value:.25}, uDetail:{value:1}
  };
}

// The same relief field casts distant shadows and traces reflected skylines.
export const horizonGLSL=`
uniform sampler2D uMassif;
uniform vec2 uMapScale;
uniform float uDatum,uMist,uDetail;
float mountain(vec2 p){
  return dot(texture2D(uMassif,p*uMapScale+.5).rg,vec2(256.,1.))*(255./8.)-uDatum;
}
float horizon(vec3 eye, vec3 ray){
  float slope=-2.;
  float stepLength=55.;
  vec2 heading=ray.xz/max(.001,length(ray.xz));
  for(int i=0;i<11;i++){
    if(i>=7 && uDetail<.5)break;
    float h=mountain(eye.xz+heading*stepLength);
    slope=max(slope,(h-eye.y-4.)/stepLength);
    stepLength*=uDetail<.5?1.91:1.53;
  }
  return slope*inversesqrt(1.+slope*slope);
}
`;
// For the valley mist, integrate only the visible part of the view ray,
// with density concentrated above the ground and below the cloud ceiling.
// Returns how much the mist hides, then the sunbeams that cross it.
const mistGLSL=`
vec2 valleyMist(vec3 point,vec3 sun,float time){
  vec3 delta=point-cameraPosition;
  float d=length(delta);
  if(d<60. || uMist<=0.)return vec2(0.);
  vec3 dir=delta/d;
  float viewLight=pow(max(0.,dot(dir,sun)),5.);
  float extent=min(d,5200.);
  float mist=0., rays=0.;
  float samples=uDetail<.5?3.:6.;
  for(int i=0;i<6;i++){
    if(float(i)>=samples)break;
    vec3 p=cameraPosition+dir*((float(i)+.5)*extent/samples);
    vec2 flow=p.xz*.0018+time*vec2(-.007,.004);
    float billow=n2(flow);
    float floorHeight=mountain(p.xz);
    float layer=1.-smoothstep(22.,265.,abs(p.y-floorHeight-65.-100.*(billow-.5)));
    float density=layer*smoothstep(.26,.77,billow)*(1.-smoothstep(1040.,1420.,p.y));
    mist+=density;
    vec2 cloudUV=(p.xz-sun.xz*p.y/max(.18,sun.y))*.003+time*vec2(-.009,.003);
    rays+=smoothstep(.48,.70,n2(cloudUV))*(.24+density);
  }
  float path=extent/samples;
  float veil=min(.77,1.-exp(-mist*path*.00155*uMist));
  return vec2(veil,rays*path*.00023*viewLight*uMist);
}
`;
// The light added by both, with the veil in alpha.
const mistColourGLSL=`
vec4 mistColour(vec2 mist,vec3 sun){
  vec3 ambient=mix(vec3(.38,.54,.65),vec3(.72,.55,.38),1.-smoothstep(.26,.61,sun.y));
  return vec4(ambient*mist.x+vec3(1.,.82,.56)*mist.y,mist.x);
}
`;
export const alpineGLSL=horizonGLSL+mistGLSL+mistColourGLSL+`
vec3 valleyLight(vec3 col,vec3 point,vec3 sun,float time){
  vec4 mist=mistColour(valleyMist(point,sun,time),sun);
  return col*(1.-mist.a)+mist.rgb;
}
`;

// Most painted plants hold display colours and skip tone mapping. Take them
// back to scene light so shade and mist change them exactly like the ground.
// These are the ACES curve from three.js and its inverse.
const filmGLSL=`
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

// Give plants and rocks the ridge shade and mist of the ground at their feet,
// and let low sun shine through leaves. Tracing the relief from every blade of
// grass is slow, so one small map of the massif holds the mist, sunbeams and
// ridge shade seen from the current camera. Each plant or rock reads it once.
export function landscapeLight({alpine,noiseGLSL,sun,strength,time}) {
  const {width,height}=alpine.uMassif.value.image;
  const map=new THREE.WebGLRenderTarget(width,height,{depthBuffer:false});
  const uniforms={...alpine,uLandSun:sun,uLandSunlight:strength,uLandTime:time};
  const pass=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 vMap; void main(){ vMap=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:`
      varying vec2 vMap;
      uniform vec3 uLandSun;
      uniform float uLandSunlight,uLandTime;
      ${noiseGLSL}${horizonGLSL}${mistGLSL}
      void main(){
        vec2 p=(vMap-.5)/uMapScale;
        vec3 root=vec3(p.x,mountain(p),p.y);
        vec2 mist=valleyMist(root,uLandSun,uLandTime);
        float shade=0.;
        if(uLandSunlight>0. && uLandSun.y<.91){
          float crest=horizon(root,uLandSun);
          shade=smoothstep(uLandSun.y-.055,uLandSun.y+.05,crest);
        }
        gl_FragColor=vec4(mist.x,mist.y*.5,shade,1.);
      }`,
  }));
  pass.frustumCulled=false;
  const scene=new THREE.Scene(), lens=new THREE.Camera();
  scene.add(pass);
  function update(renderer,camera) {
    const target=renderer.getRenderTarget();
    lens.position.setFromMatrixPosition(camera.matrixWorld);
    renderer.setRenderTarget(map);
    renderer.render(scene,lens);
    renderer.setRenderTarget(target);
  }
  //   leaf: how much light passes through (0 for bare wood)
  //   tips: grass that thins toward the top of the blade
  //   facets: modeled leaves, each catching the light at its own angle
  //   stone: solid, and lit by the scene's own sun. A ridge takes that away
  //     and leaves the sky, so shaded rock turns flat instead of only dimmer
  function light(material,{leaf=1,tips=false,facets=false,stone=false}={}) {
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>`${key}-landscape-light-${leaf}-${tips}-${facets}-${stone}`;
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      Object.assign(shader.uniforms,{uAirMap:{value:map.texture},uMapScale:alpine.uMapScale,
        uLandSun:sun,uLandSunlight:strength});
      // Millions of vertices carry these, so keep them few:
      // mist, sunbeams, ridge shade, and sun coming through from behind.
      const varyings='varying vec4 vAir;\nuniform vec3 uLandSun;\n'
        +(tips ? 'varying float vTip;\n' : '')+(facets ? 'varying vec3 vEyePoint;\n' : '');
      const painted=!material.toneMapped;
      shader.vertexShader=varyings+`
        uniform sampler2D uAirMap;
        uniform vec2 uMapScale;
        uniform float uLandSunlight;
      `+shader.vertexShader.replace('#include <fog_vertex>',`
        #include <fog_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 foot=(modelMatrix*instanceMatrix[3]).xyz;
          #else
            vec3 foot=(modelMatrix*vec4(transformed,1.)).xyz;
          #endif
          vec3 air=texture2D(uAirMap,foot.xz*uMapScale+.5).rgb;
          float through=0.;
          ${stone ? '' : `
          // Single leaves transmit light. A whole crown far away does not.
          float facing=max(0.,dot(normalize(mvPosition.xyz),mat3(viewMatrix)*uLandSun));
          through=facing*facing*facing*(1.-air.z)*(1.-smoothstep(45.,380.,length(mvPosition.xyz)));
          `}
          // Hold the mist back a little, so a far forest keeps a soft outline.
          vAir=vec4(.78*air.x,1.56*air.y,air.z*uLandSunlight,through*uLandSunlight);
          ${stone ? `// The scene's sun already dims with the weather, so block all of it.
          vAir.z=air.z*smoothstep(0.,.5,uLandSunlight);` : ''}
          ${tips ? 'vTip=smoothstep(-.02,.62,position.y);' : ''}
          ${facets ? 'vEyePoint=mvPosition.xyz;' : ''}
        }
      `);
      shader.fragmentShader=varyings+mistColourGLSL+(painted ? filmGLSL : '')+shader.fragmentShader.replace('#include <opaque_fragment>',`
        ${facets ? 'vec3 blade=cross(dFdx(vEyePoint),dFdy(vEyePoint))+vec3(0.,0.,1e-9);' : ''}
        if(dot(vAir,vec4(1.))>.002){
          ${stone ? `
          vec3 lit=outgoingLight-(reflectedLight.directDiffuse+reflectedLight.directSpecular)*vAir.z;
          // What is left is sky, as cool as the shade on the ground beside it.
          lit*=mix(vec3(1.),vec3(.66,.82,1.),vAir.z);
          ` : `
          vec3 body=${painted ? 'sceneLight(outgoingLight)' : 'outgoingLight'};
          // Against the light, bark and the foot of a tussock stay dark while
          // thin green and straw tissue glows. Read the pigment before the
          // weather tints it.
          vec3 pigment=diffuseColor.rgb/max(vec3(.02),diffuse);
          float thin=${leaf.toFixed(2)}${tips ? '*vTip' : ''}*smoothstep(.34,.62,pigment.g/max(.004,pigment.r));
          ${facets ? 'thin*=.1+abs(dot(normalize(blade),mat3(viewMatrix)*uLandSun));' : ''}
          vec3 lit=body+vAir.w*(body*(.62*thin-.48)+sqrt(body)*vec3(.40,.40,.11)*thin);
          lit*=mix(vec3(1.),vec3(.36,.51,.74),vAir.z);
          `}
          vec4 mist=mistColour(vAir.xy,uLandSun);
          lit=lit*(1.-mist.a)+mist.rgb;
          outgoingLight=${painted ? 'displayLight(lit)' : 'lit'};
        }
        #include <opaque_fragment>
      `);
    };
    return material;
  }
  return {light,update,dispose(){map.dispose();pass.geometry.dispose();pass.material.dispose();}};
}

// A small moving shadow frustum resolves feet and feather tips without
// drawing the entire massif into a shadow map. Ridges use the DEM above.
export function playerShadows(renderer,scene,sun,world,condor,hiker) {
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  sun.castShadow=true;
  scene.add(sun.target);
  const shadow=sun.shadow;
  shadow.mapSize.set(512,512);
  Object.assign(shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:118});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias=.022;
  shadow.bias=-.00016;
  shadow.autoUpdate=false;
  shadow.needsUpdate=true;
  shadow.intensity=0;
  const direction=new THREE.Vector3();
  const focus=new THREE.Vector3();
  return (light,enabled,subject)=>{
    const actor=condor.group.visible?condor.group:hiker.group;
    const p=subject ? focus.set(subject.x,subject.y,subject.z) : actor.position;
    const altitude=p.y-world.sampleHeight(p.x,p.z);
    direction.copy(light).normalize();
    const casts=enabled && (subject || (actor.visible && actor.parent.visible)) && altitude<28 && direction.y>.15;
    shadow.intensity=casts ? .83*(1-THREE.MathUtils.smoothstep(altitude,16,28)) : 0;
    shadow.needsUpdate=casts || !shadow.map;
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(direction,44);
  };
}
