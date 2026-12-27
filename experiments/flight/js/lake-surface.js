import { rainRippleGLSL, windGLSL } from './landscape-weather.js';
import { cloudFogGLSL } from './weather-volume.js';
import { alpineGLSL, freezeStatic } from './alpine-light.js';
import { lakeEdgeGLSL, lakeJoinGLSL } from './lake-margin.js';
import * as THREE from '../vendor/three.module.js';

function dataTexture(bytes, width, height) {
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createLakeSurface(shore, layout, buffer, meta, base, noiseGLSL) {
  const [width, height] = layout.size, count = meta.lakes.length;
  const shoreBytes = width * height;
  if (layout.origins.length !== count || buffer.byteLength !== shoreBytes + count * layout.directions) {
    throw new Error('The water atlas does not match the fitted lake polygons.');
  }
  const banks = dataTexture(new Uint8Array(buffer, 0, shoreBytes), width, height);
  const ridges = dataTexture(new Uint8Array(buffer, shoreBytes), layout.directions, count);
  ridges.wrapS = THREE.RepeatWrapping;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: {value: 0}, uDeep: {value: new THREE.Color('#154b4c')},
    uSky: {value: new THREE.Color('#adccd0')}, uSun: {value: new THREE.Vector3(-.53, .69, -.49).normalize()},
    uSunStrength: {value: 1}, uRidgeOffset: {value: .5 / layout.directions},
  }]);
  uniforms.uBanks = { value: banks };
  uniforms.uRidges = { value: ridges };
  const material = new THREE.ShaderMaterial({
    uniforms, fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      attribute vec3 lakeUv;
      varying vec3 vLake,vWorld;
      #include <fog_pars_vertex>
      void main(){
        vec4 world=modelMatrix*vec4(position,1.0);
        vLake=lakeUv; vWorld=world.xyz;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vLake,vWorld;
      uniform float uTime,uSunStrength,uRidgeOffset;
      uniform vec3 uDeep,uSky,uSun,uCloud,uTop;
      uniform float uRain,uHail;
      uniform mat4 uCloudView;
      uniform vec4 uStrike;
      uniform sampler2D uBanks,uRidges;
      #include <fog_pars_fragment>
      ${noiseGLSL}
      ${rainRippleGLSL}
      ${windGLSL}
      ${alpineGLSL}
      #ifdef LAKE_MARGIN
        uniform sampler2D uLakeStone;
        ${lakeEdgeGLSL}
        ${lakeJoinGLSL}
      #endif
      // Suppress wave frequencies too small to resolve in an airborne view.
      float ripple(float phase){return sin(phase)*(1.0-smoothstep(.45,2.7,fwidth(phase)));}
      void main(){
        vec2 p=vWorld.xz;
        vec3 eye=cameraPosition-vWorld, V=normalize(eye);
        float d=length(eye);
        float gust=mix(windGust(p,uTime),n2((p-vec2(6.,-3.6)*uTime)*.009),.46+.54*smoothstep(240.,770.,d));
        float bank=clamp((texture2D(uBanks,vLake.xy).r*255.0-32.0)/216.0,0.0,1.0);
        float shelf=smoothstep(.02,.99,bank);
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        float resolved=1.0-smoothstep(.35,2.8,footprint);
        vec2 windSpace=windFrame(p);
        float drift=n2(windSpace*.080-vec2(uTime*.061,0.));
        // Crests run across the gust, with slower, broader swells below.
        float chop=2.*n2(windSpace*vec2(1.15,.31)+vec2(drift*1.7-uTime*.82,drift))-1.;
        float capillary=2.*n2(windSpace*vec2(2.35,.72)+vec2(drift*.92-uTime*1.39,8.))-1.;
        float swell=n2(windSpace*vec2(.077,.042)-vec2(uTime*.066,0.))-.5;
        float shoreWave=ripple(bank*22.0+drift*6.2+gust*3.6-uTime*1.5)*(1.0-smoothstep(.14,.72,bank));
        float rain=uRain,hail=uHail;
        if(uCell.w==-1.){
          vec4 band=weatherBand(p);
          rain=max(band.y,band.z);
          hail=band.z;
        }
        float wind=.21+.96*gust*mix(1.,uWindGain,.45)+.47*rain;
        float smallWaves=0.;
        if(uDetail>.5 && d<95.){
          float phase=dot(windSpace,vec2(17.,3.8))+drift*4.1-uTime*5.7;
          smallWaves=(ripple(phase)*.016+ripple(phase*1.68-windSpace.y*11.-uTime*1.1)*.008)
            *(1.-smoothstep(28.,95.,d));
        }
        vec2 slopeWave=downwind*((.058*chop+.025*capillary+smallWaves)*resolved+.054*swell)
          +acrossWind*((.023*chop-.027*capillary+.010*shoreWave)*resolved+.033*(drift-.5));
        vec3 N=normalize(vec3(slopeWave.x*wind,1.,slopeWave.y*wind));
        float splash=0.;
        if(rain>0. && footprint<.088 && uDetail>.5){
          vec3 impact=rainRipple(p,uTime,rain,hail,footprint);
          N.xz+=impact.xy;
          N=normalize(N);
          splash=impact.z;
        }
        vec3 reflected=reflect(-V,N);
        float azimuth=atan(reflected.x,-reflected.z)/6.2831853+uRidgeOffset;
        float crest=texture2D(uRidges,vec2(azimuth,vLake.z)).r;
        // Trace the actual view from this patch of water. From a high
        // overlook, blend into the precomputed lake-wide horizon instead.
        if(reflected.y<.68 && d<2400. && uMist>0.){
          float nearby=horizon(vWorld,reflected);
          crest=mix(max(.015,nearby),crest,smoothstep(950.,2400.,d));
        }
        float softness=.006+.014*gust+.022*(1.-resolved);
        float ridge=1.0-smoothstep(crest-softness,crest+softness,reflected.y);
        float streak=n2(windSpace*vec2(.018,.18)+drift*.35+uTime*.026);
        float slope=clamp(reflected.y/max(.04,crest),0.0,1.0);
        vec3 reflectedLand=mix(uDeep*.35+uSky*vec3(.062,.088,.056),uSky*vec3(.21,.25,.245),slope);
        vec3 reflectedSky=mix(uSky,uTop,1.-exp(-4.75*max(0.,reflected.y)));
        if(uMist>0. && ridge<.999){
          vec2 uv=cloudPoint(vWorld,reflected,uTime);
          float body=uDetail>.5 ? cloudBody(uv) : n2(uv);
          float shape=smoothstep(cloudEdge()-.095,cloudEdge()+.14,body)*smoothstep(.022,.171,reflected.y);
          vec3 cloud=mix(uSky*vec3(.39,.46,.58),uCloud,clamp(.69+(cloudEdge()-body)*1.82,0.,1.));
          reflectedSky=mix(reflectedSky,cloud,shape);
          if(uCloudPixel.x>0.){
            // Reflect the same lit volume where it is in the camera's field
            // of view. Off screen, retain the procedural horizon and cloud.
            float reach=max(260.,1730.-310.*front(p)-vWorld.y)/max(.08,reflected.y);
            vec4 h=uCloudView*vec4(vWorld+reach*reflected,1.);
            if(h.w>0.){
              vec2 ndc=h.xy/h.w;
              float edge=1.-smoothstep(.78,1.,max(abs(ndc.x),abs(ndc.y)));
              vec4 cloudLight=texture2D(uCloudLight,ndc*.5+.5);
              vec3 reflectedBase=mix(uSky,uTop,1.-exp(-4.75*max(0.,reflected.y)));
              reflectedSky=mix(reflectedSky,reflectedBase*(1.-cloudLight.a)+cloudLight.rgb,edge);
            }
            if(uStrike.w>0.){
              vec3 bolt=normalize(uStrike.xyz-vWorld);
              float streak=pow(max(0.,dot(normalize(bolt.xz),normalize(reflected.xz))),1050.);
              reflectedSky+=vec3(.65,.8,1.)*streak*exp(-4.*abs(bolt.y-reflected.y))*uStrike.w*2.6;
            }
          }
        }
        float cover=ridgeShadow(vWorld,uSun);
        float directSun=uSunStrength*(1.-cover);
        // The silhouettes stay anchored to the actual lake horizon, while
        // the ripples stretch the reflected bands below them.
        float flank=n2(vec2(azimuth*84.,slope*3.)+streak*.11);
        reflectedLand*=vec3(.81,.91,.91)*(.52+.67*flank+.27*streak);
        reflectedLand+=vec3(.055,.042,.013)*directSun*streak*slope;
        // Small waves roughen the distant reflected sky without wiping
        // out the cool mountain silhouette right at the shore.
        vec3 reflection=mix(reflectedSky,reflectedLand,ridge);
        reflection*=1.-(.26+.13*gust)*smoothstep(35.,720.,d);
        float bedTexture=n2(p*.18)*.22+gust*.20;
        vec3 bed=uSky*vec3(.19,.20,.106)*(.70+bedTexture)+uDeep*.32;
        // Let the shallow bed show at the wet edge. The patchy extent follows
        // the baked shore field so it meets the ground even around islands.
        float sediment=n2(p*.53+vec2(7.2,2.8));
        float wetEdge=1.0-smoothstep(.015,.13+.07*sediment,bank);
        float skyLight=min(1.,dot(uSky,vec3(.45,.75,.35)));
        vec3 peat=vec3(.107,.105,.063)*(.77+.43*sediment)*skyLight;
        bed=mix(bed,peat,wetEdge*.66);
        vec3 openWater=(uDeep*vec3(.64,.69,.80)+uSky*vec3(.028,.048,.075))*(.65+.51*gust+.16*streak);
        openWater*=vec3(.65,1.03,1.14);
        openWater+=vec3(.003,.049,.040)*(1.-smoothstep(.42,1.,bank))*(.4+gust)*directSun;
        openWater*=mix(vec3(1.),vec3(.49,.60,.76),cover*uSunStrength);
        float fresnel=(.072+.86*pow(1.0-clamp(dot(N,V),0.0,1.0),2.32))*(1.0-.66*wetEdge);
        vec3 col=mix(mix(bed,openWater,shelf),reflection,fresnel);
        col+=uSky*.023*max(0.0,shoreWave)*wind*(1.0-smoothstep(65.0,480.0,d));
        float sun=pow(max(dot(N,normalize(V+uSun)),0.0),mix(100.0,220.0,resolved));
        col+=vec3(1.0,.90,.75)*sun*directSun*(.18+.38*resolved)*(.72+.42*gust);
        float sparkle=pow(max(dot(N,normalize(V+uSun)),0.),1250.);
        col+=vec3(1.,.92,.75)*sparkle*directSun*(.44+2.1*streak);
        // Short, broken wave crests run along the mapped shelf.
        float wash=1.-smoothstep(.01,.2,bank);
        col+=uSky*.12*wash*resolved*pow(max(0.,shoreWave),4.)*smoothstep(.24,.7,sediment);
        #ifdef LAKE_MARGIN
          vec4 shore=lakeEdge(vWorld);
          if(shore.w>0.) {
            // Keep the same grain across the wet edge, then lose sight of
            // the bottom as the reflected sky takes over further offshore.
            float rough=n2(p*1.08)+.53*n2(p*4.9);
            float edge=shore.x+.27*(rough-.76)+.069*shoreWave;
            float clear=1.-smoothstep(.08,1.18+.73*rough,edge);
            vec3 gravel=lakeSediment(p,uLakeStone,d)*vec3(.56,.78,.83)*sqrt(uSky)*(1.-.35*cover*uSunStrength);
            gravel+=uSky*vec3(.012,.045,.047)*smoothstep(.0,.88,edge);
            col=mix(col,gravel,clear*shore.w*(.93-.41*fresnel));
            float lap=ripple(edge*11.+rough*2.3+uTime*2.);
            col+=uSky*shore.w*.085*max(0.,lap)*clear*smoothstep(.65,1.1,rough);
            col*=1.-.64*shore.z*shore.w;
          }
        #endif
        col+=splash*(.51+.88*hail)*uSky;
        col=valleyLight(col,vWorld,uSun,uTime);
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #ifdef LAKE_MARGIN
          gl_FragColor.rgb=mixLakeFlow(gl_FragColor.rgb,vWorld,uSky,uTime);
        #endif
        ${cloudFogGLSL}
      }`,
  });
  const positions = new Float32Array(shore.waterTriangles.length);
  const coordinates = new Float32Array(positions.length);
  const step = meta.cell / layout.spacing;
  for (let i = 0; i < positions.length; i += 3) {
    const x = shore.waterTriangles[i], y = shore.waterTriangles[i + 1];
    const lake = shore.waterLake[Math.floor(i / 9)], [gx, gy, ax, ay] = layout.origins[lake];
    positions[i] = (x - (meta.originX ?? (meta.nx - 1) / 2)) * meta.cell;
    positions[i + 1] = shore.waterTriangles[i + 2] - base;
    positions[i + 2] = ((meta.ny - 1) / 2 - y) * meta.cell;
    coordinates[i] = (x * step - gx + ax + .5) / width;
    coordinates[i + 1] = (y * step - gy + ay + .5) / height;
    coordinates[i + 2] = (lake + .5) / count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('lakeUv', new THREE.BufferAttribute(coordinates, 3));
  const mesh = freezeStatic(new THREE.Mesh(geometry, material));
  mesh.name = 'Mapped Cajas lakes'; mesh.renderOrder = 1;
  return mesh;
}
