import { shadowVertex, shadowFragment, lakeDisturbances, ringGLSL, waveSlopes, gravityGLSL } from './hydrology/surface.js';
import { rainRippleGLSL, windGLSL } from './landscape-weather.js';
import { milfoilGLSL } from './illincocha/milfoil.js';
import { cloudFogGLSL } from './weather-volume.js';
import { alpineGLSL, freezeStatic } from './alpine-light.js';
import { lakeEdgeGLSL, lakeJoinGLSL } from './lake-margin.js';
import { bedRange, lakeBedGLSL, lakeRows, lakeShadows } from './lake-bed.js';
import * as THREE from '../vendor/three.module.js';

function dataTexture(bytes, width, height, format=THREE.RedFormat) {
  const texture = new THREE.DataTexture(bytes, width, height, format);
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
  const rows = lakeRows(meta.lakes, layout.directions, new Uint8Array(buffer, shoreBytes));
  const ridges = dataTexture(rows, layout.directions, count, THREE.RGFormat);
  ridges.wrapS = THREE.RepeatWrapping;
  const disturbances=lakeDisturbances();
  const shadows=lakeShadows();
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights,THREE.UniformsLib.fog, {
    uTime: {value: 0}, uDeep: {value: new THREE.Color('#154b4c')},
    uSky: {value: new THREE.Color('#adccd0')}, uSun: {value: new THREE.Vector3(-.53, .69, -.49).normalize()},
    uSunStrength: {value: 1}, uRidgeOffset: {value: .5 / layout.directions},
  }]);
  Object.assign(uniforms,disturbances.uniforms,shadows.uniforms);
  uniforms.uWaves={value:waveSlopes()};
  shadows.surface={uTime:uniforms.uTime,uWaves:uniforms.uWaves};
  uniforms.uMilfoilRow={value:-1};
  uniforms.uBedDetail={value:0};
  uniforms.uBanks = { value: banks };
  uniforms.uRidges = { value: ridges };
  const material = new THREE.ShaderMaterial({
    uniforms, lights:true, fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      ${shadowVertex}
      attribute vec3 lakeUv;
      varying vec3 vLake,vWorld;
      #include <fog_pars_vertex>
      void main(){
        vec4 world=modelMatrix*vec4(position,1.0);
        vLake=lakeUv; vWorld=world.xyz;
        waterShadowAt(vWorld);
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vLake,vWorld;
      uniform float uTime,uSkyClock,uSunStrength,uRidgeOffset;
      uniform vec3 uDeep,uSky,uSun,uCloud,uTop;
      uniform float uRain,uHail;
      uniform mat4 uCloudView;
      uniform vec4 uStrike;
      uniform sampler2D uBanks,uRidges,uWaves,uLakeCover;
      #include <fog_pars_fragment>
      ${shadowFragment}
      ${ringGLSL}
      ${gravityGLSL}
      ${noiseGLSL}
      #ifdef LAKE_MARGIN
        uniform sampler2D uLakeStone;
      #endif
      ${milfoilGLSL}
      ${rainRippleGLSL}
      ${windGLSL}
      ${alpineGLSL}
      ${lakeBedGLSL}
      #ifdef LAKE_MARGIN
        uniform sampler2D uReedShade;
        uniform vec3 uReedWindow;
        ${lakeEdgeGLSL}
        ${lakeJoinGLSL}
      #endif
      // A returning jet is upright, while a ring lies flat. Intersect the
      // view ray halfway up a cell's maximum column to find its parent.
      // Bound that column before it could be cut by the next cell.
      float rainJet(vec2 p,vec3 view,float clock,float pixel){
        float across=length(view.xz);
        float scale=1.-smoothstep(.0029,.0083,pixel);
        if(scale<=0. || view.y<=.004 || across<.08)return 0.;
        float peak=min(.023,.219*view.y);
        vec4 hit=rainCell(p+view.xz*(peak*.5/view.y),clock);
        float t=hit.z/hit.w;
        if(t<.027 || t>.151)return 0.;
        // The base flares over the crater. The neck narrows just before
        // separation, then the bead falls independently of the column.
        float size=.48+.52*fract(hit.w*32.17);
        float top=peak*size;
        float rise=smoothstep(.027,.076,t)*(1.-smoothstep(.077,.139,t));
        float stem=top*rise*across;
        float parted=smoothstep(.085,.096,t);
        float elapsed=max(0.,t-.088);
        float arc=max(0.,.93*top+.035*elapsed-4.905*elapsed*elapsed);
        float centre=mix(stem,arc*across,parted);
        vec2 axis=view.xz/across,delta=hit.xy/rainRate;
        float u=dot(delta,vec2(axis.y,-axis.x));
        float h=.5*peak*across-dot(delta,axis)*view.y;
        float width=.0019*size;
        float along=clamp(h/max(.0001,stem),0.,1.);
        float waist=width*(.67+1.81*(1.-smoothstep(0.,.43,along))-.26*along*parted);
        u+=width*along*.29*sin(6.28*hit.w);
        float edge=max(.00008,.61*pixel);
        float shaft=length(vec2(u,h-clamp(h,0.,stem)));
        float cap=length(vec2(u,h-centre));
        float stalk=1.-smoothstep(waist-edge,waist+edge,shaft);
        float head=1.-smoothstep(1.24*width-edge,1.24*width+edge,cap);
        float gleam=1.-smoothstep(.0001,.65*width+edge,length(vec2(u+.43*width,h-centre-.46*width)));
        float shine=1.-smoothstep(.0001,waist+.7*edge,abs(u+.51*waist));
        float bead=smoothstep(0.,1.9*width,centre)*(.47*head+.82*gleam);
        return scale*min(1.,2.*width/edge)*(bead+(.12+.57*shine)*stalk*rise);
      }
      void main(){
        vec2 p=vWorld.xz;
        vec3 eye=cameraPosition-vWorld, V=normalize(eye);
        float d=length(eye);
        vec2 windSpace=windFrame(p);
        float gust=mix(windGust(p,uTime),n2(windSpace*vec2(.016,.027)-vec2(.074*uTime,0.)),.24+.76*smoothstep(85.,770.,d));
        float bank=clamp((texture2D(uBanks,vLake.xy).r*255.0-32.0)/216.0,0.0,1.0);
        float coast=bank*30.;
        #ifdef COAST_ATLAS
          if(bank<.92)coast=mix(bankDistances(p).x,coast,smoothstep(.16,.91,bank));
        #endif
        vec4 shore=vec4(5.,0.,0.,0.);
        #ifdef LAKE_MARGIN
          shore=lakeEdge(vWorld);
          coast=mix(coast,shore.x,shore.w);
        #endif
        // Invert the screen derivatives to recover the local shore
        // normal in metres, even along oblique coves and island rims.
        vec2 px=dFdx(p),py=dFdy(p);
        float footprint=max(length(px),length(py));
        vec2 normalOut=vec2(py.y,-py.x)*dFdx(coast)+vec2(-px.y,px.x)*dFdy(coast);
        normalOut*=sign(px.x*py.y-px.y*py.x)/max(.0000001,length(normalOut));
        float onshore=-dot(normalOut,downwind)*(1.-smoothstep(.5,11.,coast));
        float resolved=1.0-smoothstep(.35,2.8,footprint);
        float drift=n2(windSpace*vec2(.136,.073)-vec2(uTime*.079,0.));
        float shelter=texture2D(uRidges,vec2(atan(-downwind.x,downwind.y)/6.2831853+uRidgeOffset,vLake.z)).r;
        float fetch=mix(.47,1.,smoothstep(.15,13.,coast))*(1.-.58*smoothstep(.09,.61,shelter));
        fetch*=1.+.23*onshore;
        float shelfNoise=n2(p*.085+19.)*.64+n2(p*.241)*.36;
        float shelf=smoothstep(.01,.82,bank*(.58+1.24*shelfNoise)+.32*smoothstep(.3,10.,coast));
        // R follows the horizon around a full circle. G is a clamped
        // transect, indexed by the distance to a bank on this lake.
        float section=mix(uRidgeOffset,1.-uRidgeOffset,clamp(coast/30.,0.,1.));
        float bedDepth=texture2D(uRidges,vec2(section,vLake.z)).g*${bedRange.toFixed(1)};
        shelf=mix(shelf,smoothstep(.07,2.85,bedDepth),.48*(1.-smoothstep(90.,550.,d)));
        float rain=uRain,hail=uHail;
        if(uCell.w==-1.){
          vec4 band=weatherBand(p);
          rain=max(band.y,band.z);
          hail=band.z;
        }
        float wind=(.31+.86*gust*mix(1.,uWindGain,.49)+.36*rain)*fetch;
        // Wind sea, oblique short waves, then the millimetre-scale ripples.
        // Warp the phase slowly to break the crests without boiling in place.
        float weave=n2(windSpace*vec2(.39,.24)-vec2(uTime*.22,.08));
        vec2 q=windSpace+vec2(.47*drift+.18*weave,.33*weave);
        vec2 swell=texture2D(uWaves,(q-vec2(uTime*2.14,0.))*.048).xy-.5;
        vec2 shortWave=texture2D(uWaves,(q-vec2(uTime*1.16,.074*uTime))*.118).zw-.5;
        bool hasBeds=abs(vLake.z-uMilfoilRow)<.00001;
        float coverHere=0.,lee=0.;
        if(hasBeds){
          coverHere=bedDensity(p);
          lee=matShelter(coverHere,bedDensity(p-1.42*downwind));
        }
        #ifdef LAKE_MARGIN
          vec2 reedUV=(p-uReedWindow.xy)/64.+.5;
          vec2 reed=vec2(0.);
          float reedFade=1.-smoothstep(17.,26.,d);
          if(uReedWindow.z>0. && d<26.){
            reed=texture2D(uReedShade,reedUV).rg;
            lee+=(1.-lee)*reed.g*reedFade;
          }
        #endif
        vec2 gradient=.19*swell*(1.-.38*lee)+.271*shortWave*(1.-.66*lee);
        // Fade trains spanning fewer than about three pixels before
        // evaluating the reflection. Account for the turn of the crest.
        vec2 turns=waveTurns(windSpace,uTime);
        vec2 phase=wavePhase(windSpace,uTime,turns);
        vec2 band=1.-smoothstep(vec2(.62),vec2(2.72),fwidth(phase));
        gradient+=waveNormal(phase,turns,band);
        if(uDetail>.5){
          vec2 fine=windSpace+.076*shortWave+.10*swell;
          // Short wind chop and capillary ripples. An oblique train
          // breaks the long unbroken bands seen at grazing angles.
          const mat2 turn=mat2(.8,.6,-.6,.8);
          vec2 crossing=texture2D(uWaves,(turn*fine-vec2(.94*uTime,0.))*.196).zw-.5;
          gradient+=(1.-.81*lee)*(.149*(crossing*turn)+.233*(texture2D(uWaves,(fine-vec2(uTime*.76,0.))*.319).xy-.5)
                   +.145*(texture2D(uWaves,(fine-vec2(uTime*.43,0.))*.816).zw-.5));
        }
        float chop=shortWave.x;
        gradient+=vec2(.017*(drift-.5),.014*(gust-.5));
        // Signed phase advances toward *decreasing* offshore distance.
        float lineNoise=n2(p*.69+shelfNoise)+.38*n2(p*2.36);
        float beat=coast*3.84+shelfNoise*6.4+lineNoise*1.64+uTime*3.76;
        float wash=(1.-smoothstep(.12,2.28+shelfNoise,coast))*(1.-smoothstep(.27,1.87,footprint));
        float shoreWave=sin(beat)*wash;
        vec2 slopeWave=(downwind*gradient.x+acrossWind*gradient.y)*wind;
        slopeWave+=normalOut*shoreWave*(.038+.019*onshore);
        if(uRingCount>0 && d<48.)slopeWave+=surfaceRings(p);
        vec3 N=normalize(vec3(slopeWave.x,1.,slopeWave.y));
        float splash=0.;
        if(rain>0. && footprint<.178 && uDetail>.5){
          vec3 impact=rainRipple(p,uTime,rain,hail,px,py);
          // In heavier rain, finer impacts disturb the open spaces
          // between the larger rings. Resolve only what the lens can see.
          if(rain>.34 && footprint<.042){
            float fine=smoothstep(.34,.95,rain)*(1.-smoothstep(.015,.042,footprint));
            impact+=.46*fine*rainRipple(p*1.71+vec2(7.3,-9.4),uTime*1.46,rain,0.,px*1.71,py*1.71);
          }
          N.xz+=impact.xy;
          N=normalize(N);
          float pixel=sqrt(abs((px.x*py.y-px.y*py.x)*V.y));
          splash=impact.z+rain*rainJet(p,V,uTime,pixel)*(1.-smoothstep(.11,.178,footprint));
        }
        vec3 reflected=reflect(-V,N);
        float azimuth=atan(reflected.x,-reflected.z)/6.2831853+uRidgeOffset;
        float crest=texture2D(uRidges,vec2(azimuth,vLake.z)).r;
        // Trace the actual view from this patch of water. From a high
        // overlook, blend into the precomputed lake-wide horizon instead.
        float landHit=0.;
        if(reflected.y<.68 && d<2400. && uMist>0.){
          vec2 nearby=reliefTrace(vWorld,reflected);
          crest=mix(max(.015,nearby.x),crest,smoothstep(950.,2400.,d));
          landHit=nearby.y;
        }
        float softness=.009+.035*gust+.065*(1.-resolved)+.062*smoothstep(12.,180.,d);
        float ridge=1.0-smoothstep(crest-softness,crest+softness,reflected.y);
        float streak=n2(windSpace*vec2(.018,.18)+drift*.35+uTime*.026);
        float slope=clamp(reflected.y/max(.04,crest),0.0,1.0);
        vec3 reflectedLand=mix(uDeep*.35+uSky*vec3(.062,.088,.056),uSky*vec3(.21,.25,.245),slope);
        vec3 reflectedSky=mix(uSky,uTop,1.-exp(-4.75*max(0.,reflected.y)));
        if(uMist>0. && ridge<.999){
          vec2 uv=cloudPoint(vWorld,reflected,uSkyClock);
          float body=uDetail>.5 ? cloudBody(uv) : n2(uv);
          float shape=smoothstep(cloudEdge()-.095,cloudEdge()+.14,body)*smoothstep(.022,.171,reflected.y);
          vec3 cloud=mix(uSky*vec3(.39,.46,.58),uCloud,clamp(.69+(cloudEdge()-body)*1.82,0.,1.));
          if(uScan.x>=0.){
            vec2 at=p+reflected.xz*max(110.,uDeck.x+180.-vWorld.y)/max(.06,reflected.y);
            vec4 obs=scanAt(at);
            shape=clamp(.85*obs.r+.56*(body-.5),0.,1.);
            reflectedSky=mountainSky(reflected,uSun,uSky,uTop,vWorld.y);
          }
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
        float shade=waterShadow();
        float directSun=uSunStrength*(1.-cover)*(1.-shade);
        // The silhouettes stay anchored to the actual lake horizon, while
        // the ripples stretch the reflected bands below them.
        // Sample the horizontal vector itself across the azimuth seam.
        float flank=n2(13.37*reflected.xz+vec2(.52,2.91)*slope+streak*.11);
        reflectedLand*=vec3(.81,.91,.91)*(.52+.67*flank+.27*streak);
        reflectedLand+=vec3(.055,.042,.013)*directSun*streak*slope;
        // Sample the same woodland, exposure and cloud shadow as the
        // reflected hillside. Avoid another scene render or cube camera.
        if(landHit>0. && uDetail>.5 && d<760.){
          vec2 hit=p+normalize(reflected.xz)*landHit;
          vec2 uv=(hit-vec2(uMapScale.z,0.))*uMapScale.xy+.5;
          vec3 habitat=texture2D(uLakeCover,uv).rgb;
          vec3 grass=mix(vec3(.24,.211,.102),vec3(.112,.136,.058),habitat.b);
          vec3 terrain=mix(grass,vec3(.048,.078,.046),habitat.g);
          terrain=mix(terrain,vec3(.183,.175,.16),habitat.r);
          float exposure=uSunStrength;
          #ifdef USE_AIR_MAP
            exposure*=1.-.88*sunlightBlocked(texture2D(uAirMap,uv));
          #endif
          float slopeLight=.49+.56*flank+.19*streak;
          terrain*=slopeLight*(.34*uSky+vec3(.73,.685,.58)*exposure);
          terrain+=uSky*vec3(.039,.065,.089)*smoothstep(90.,2400.,landHit);
          float resolvedHit=(1.-smoothstep(230.,760.,d))*smoothstep(.13,.88,ridge);
          reflectedLand=mix(reflectedLand,terrain,.68*resolvedHit);
        }
        // Small waves roughen the distant reflected sky without wiping
        // out the cool mountain silhouette right at the shore.
        vec3 reflection=mix(reflectedSky,reflectedLand,ridge);
        reflection*=1.-(.26+.13*gust)*smoothstep(35.,720.,d);
        float bedTexture=n2(p*.18)*.22+shelfNoise*.27;
        vec3 bed=uSky*vec3(.19,.20,.106)*(.70+bedTexture)+uDeep*.32;
        // Let the shallow bed show at the wet edge. The patchy extent follows
        // the baked shore field so it meets the ground even around islands.
        float sediment=n2(p*.53+vec2(7.2,2.8));
        float wetEdge=1.0-smoothstep(.019,1.3+2.53*sediment,coast);
        float skyLight=min(1.,dot(uSky,vec3(.45,.75,.35)));
        vec3 peat=vec3(.107,.105,.063)*(.77+.43*sediment)*skyLight;
        bed=mix(bed,peat,wetEdge*.66);
        vec3 openWater=(uDeep*vec3(.64,.69,.80)+uSky*vec3(.028,.048,.075))*(.65+.51*gust+.16*streak);
        openWater*=vec3(.65,1.03,1.14);
        openWater+=vec3(.003,.049,.040)*(1.-smoothstep(.42,1.,bank))*(.4+gust)*directSun;
        openWater*=mix(vec3(1.),vec3(.49,.60,.76),cover*uSunStrength);
        float fresnel=(.052+.91*pow(1.0-clamp(dot(N,V),0.0,1.0),2.95))*(1.0-.74*wetEdge);
        float trough=smoothstep(.4,5.6+5.1*shelfNoise,coast);
        openWater*=mix(vec3(.52,.67,.66),vec3(1.),trough);
        openWater*=.86+.16*shelfNoise+.13*gust;
        vec3 col=mix(mix(bed,openWater,shelf),reflection,fresnel);
        col*=1.-(.17+.15*shelfNoise)*wetEdge;
        col=throughLake(col,V,N,bedDepth,d,footprint,fresnel,directSun,skyLight,sediment);
        float sun=pow(max(dot(N,normalize(V+uSun)),0.0),mix(100.0,220.0,resolved));
        col+=vec3(1.0,.90,.75)*sun*directSun*(.18+.38*resolved)*(.72+.42*gust);
        float sparkle=pow(max(dot(N,normalize(V+uSun)),0.),1250.);
        col+=vec3(1.,.92,.75)*sparkle*directSun*(.44+2.1*streak);
        #ifdef LAKE_MARGIN
          if(shore.w>0.) {
            // Submerged shingle stays put while the view through it shifts.
            float edge=max(0.,coast+.22*(lineNoise-.73)+.069*shoreWave);
            float depth=max(0.,bedDepth+(edge-coast)*.25);
            vec2 under=p+refract(-V,N,.751).xz*min(.7,depth);
            float clear=exp(-depth*(1.68+.94*sediment)/max(.51,V.y+.37));
            vec3 gravel=lakeSediment(under,uLakeStone,d)*vec3(.65,.82,.79)*sqrt(uSky);
            float lens=pow(max(0.,1.-abs(gradient.x*11.+gradient.y*6.+chop*.4)),5.);
            gravel*=.83+.51*lens*directSun-.32*cover*uSunStrength;
            gravel+=uSky*vec3(.004,.04,.043)*smoothstep(.0,1.2,edge);
            col=mix(col,gravel,clear*shore.w*(.96-.38*fresnel));
            col*=1.-.73*shore.z*shore.w;
          }
        #endif
        // Foam gathers on the leading edge and lingers in broken clusters
        // among rocks. A sheltered lake gets short lace, never an ocean rim.
        if(coast<5. && footprint<1.87){
          float ebb=sin(beat-.86);
          float bubble=n2(p*6.3+vec2(.1*uTime,ebb*.24))*.62+.38*n2(p*21.+.14*ebb);
          float ruffle=n2(p*2.3+vec2(.22*ebb,.16*drift));
          float raft=smoothstep(.46,.81,.38*lineNoise+.62*ruffle+.14*(bubble-.5));
          float lip=1.-smoothstep(.012,.077+.116*ruffle+footprint*.41,
             abs(coast-.19-.12*ebb-.16*(lineNoise-.65)));
          float front=smoothstep(.84,1.,sin(beat+1.12*(ruffle-.5)));
          float trail=smoothstep(.26,.98,ebb)*smoothstep(.55,.81,bubble);
          float froth=(.42+.69*wind+.32*rain)*(.94+.29*onshore)*wash*raft*(.69*lip+.43*front+.74*trail);
          // Perforate the scalloped front with short-lived clear windows
          // and a thin silver edge. Resolve those only within a few metres.
          float nearLace=(1.-smoothstep(.013,.062,footprint))*uDetail;
          if(nearLace>0.){
            float pores=n2(p*32.1+2.2*gradient+vec2(.5*ebb,.19*drift));
            float holes=smoothstep(.36,.76,pores+.46*(bubble-.5));
            float pearls=1.-smoothstep(.0,.096,abs(holes-.53));
            froth*=mix(1.,.28+1.08*holes+.89*pearls,nearLace);
          }
          froth*=.16+1.17*bubble+.34*shore.z;
          vec3 pearl=mix(uSky,uCloud,.53)*(.76+.35*directSun);
          col=mix(col,pearl,clamp(froth,0.,.88));
        }
        #ifdef LAKE_MARGIN
          if(uReedWindow.z>0. && d<26.){
            vec2 uv=reedUV;
            float root=reed.r;
            float stemShade=texture2D(uReedShade,uv+uSun.xz*(.28/max(.26,uSun.y))/64.).r;
            // The root stays put. The diffuse reflection contains the
            // upper stand and follows its downwind displacement.
            float bow=.084*windGust(p,uTime-.23);
            vec2 q=reflected.xz*(.34/max(.14,reflected.y))+.18*gradient-downwind*bow;
            float mirrored=texture2D(uReedShade,uv+q/64.).r;
            float fade=reedFade;
            col=mix(col,uSky*vec3(.052,.059,.022),mirrored*fade*(.58+.29*weave));
            col*=1.-fade*min(.79,root*.5+stemShade*.42*directSun);
          }
        #endif
        if(hasBeds){
          col=floatingBeds(col,p,footprint,directSun,slopeWave,coverHere,px,py);
        }
        col=feedingRing(col,gradient,footprint,.6*skyLight+.52*directSun);
        col*=mix(vec3(1.),vec3(.34,.47,.61),shade);
        col+=splash*(.51+.88*hail)*uSky;
        col=valleyLight(col,vWorld,uSun,uSkyClock);
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #ifdef LAKE_MARGIN
          gl_FragColor.rgb=wetShingle(gl_FragColor.rgb,vWorld,shore,uSky,uLakeStone);
          gl_FragColor.rgb=mixLakeFlow(gl_FragColor.rgb,vWorld,uSky);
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
  mesh.receiveShadow=true;
  mesh.userData.disturbances=disturbances;
  mesh.userData.lakeShadows=shadows;
  mesh.userData.atlasSpacing=layout.spacing;
  mesh.name = 'Mapped Cajas lakes'; mesh.renderOrder = 1;
  return mesh;
}
