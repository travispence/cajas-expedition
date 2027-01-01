// One optical model for the Taller channel in local metres and for the
// mapped network in world metres. Only the ford needs a sampled bed field.
import * as T from '../../vendor/three.module.js';
import {count,nx,nz,X,Z,clamp,sample,smooth,grade,ground,bedHeight,rocks,crown,center} from './bed.mjs';
import {viewOfLeaf} from './tracer.mjs';
import {barLimit} from './memory.mjs';
import {bar} from './reach-weather.js';
import {joinLevel} from './crossing.js';
import {horizonGLSL,mistColourGLSL,filmGLSL} from '../alpine-light.js';
import {cloudFogGLSL,volumeGLSL} from '../weather-volume.js';
import {lakeJoinGLSL} from '../lake-margin.js';
import {stageHeight} from '../hydrology/channel.js';
import {spillSheets} from '../hydrology/cascades.js';
import {shadowVertex,shadowFragment} from '../hydrology/surface.js';
import {bankGLSL} from '../meadow-bank.js';

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

function geometry(points,index,attributes={}) {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  if(index) g.setIndex(index);
  for(const [key,[data,k]] of Object.entries(attributes)) g.setAttribute(key,new T.Float32BufferAttribute(data,k));
  return g;
}
function lattice(cols,rows) {
  const ids=[];
  for(let j=0;j<rows-1;j++) for(let i=0;i<cols-1;i++){
    const k=j*cols+i;
    ids.push(k,k+cols,k+1, k+1,k+cols,k+cols+1);
  }
  return ids;
}

// Repeatable cloud, mineral and current noise. Four independent channels.
function noiseMap() {
  const n=256,rng=random(1827);
  const bytes=Uint8Array.from({length:n*n*4},()=>rng()*256);
  const map=new T.DataTexture(bytes,n,n);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipMapLinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

const vertexShader=`
  uniform float time;
  attribute vec4 drift;
  varying vec4 vFlow;
  varying vec3 p,n;
  void main(){
    vFlow=drift;
    p=position;
    n=normal;
    float speed=length(drift.xy);
    float a=min(.035,drift.z*.13)*(.18+.4*speed+drift.w);
    p.y+=a*(sin(dot(p.xz,vec2(8.3,13.2))-time*(1.+speed*3.))*.43
           +sin(dot(p.xz,vec2(17.2,-6.8))+time*4.6)*.24);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;

const waterOptics=`
  uniform sampler2D grainMap,stoneTile;
  vec4 grain(vec2 t){return texture2D(grainMap,t/256.);}
  #ifdef MAPPED_STREAM
    varying vec2 channel;
    varying vec4 section;
    varying float arrival;
    flat varying float reachTime;
    // A continuous train of stretched bubbles. The across-stream
    // coordinate follows the banks, the other follows time of flight.
    vec4 driftLines(vec2 uv,float moving) {
      // One clock per triangle. Interpolating two tributaries' elapsed
      // times across a join could invert the gradient at the storm peak.
      vec2 t=vec2(uv.x,moving>.001 ? arrival-reachTime : uv.y);
      vec2 fold=grain(t*vec2(1.85,1.24)).xy-.5;
      vec2 q=t+vec2(.16,.08)*fold;
      vec4 tongue=grain(q*vec2(4.1,2.24));
      vec4 lace=grain((q+vec2(.035,.07)*(tongue.gb-.5))*vec2(16.5,6.1));
      return vec4(tongue.r,lace.g,tongue.b*.58+lace.r*.42,lace.a);
    }
  #endif
  uniform float time,rain;
  uniform vec3 sun,uSky,uDeep;
  uniform float uSunStrength;
  // Two overlapping advections reset out of phase, so the noise travels
  // around the rock without indefinitely stretching each streak.
  vec4 carry(vec2 point,vec2 speed,float scale,float clock){
    float a=fract(clock),b=fract(clock+.5);
    vec4 r=grain((point-(a-.5)*speed)*scale);
    vec4 s=grain((point-(b-.5)*speed)*scale+74.1);
    return mix(r,s,abs(a*2.-1.));
  }
  vec3 reflectSky(vec3 dir,float hills) {
    vec3 sky=sqrt(uSky)*(.91+.12*sin(dir.x*9.+dir.z*7.));
    return mix(vec3(.22,.26,.16)*sqrt(uSky),sky,smoothstep(hills-.115,hills+.144,dir.y));
  }
  vec3 bounce(vec3 point,vec3 dir);
  vec3 waterLight(vec3 point,vec3 normal,vec2 u,float depth,float rapids,vec3 V,float dist){
    float speed=length(u);
    vec2 w=point.xz;
    float clock=time*.97*step(.0001,speed);
    vec4 longWave=carry(w,u*.61,3.4,clock);
    vec2 warp=(longWave.xy-.5)*.095;
    vec4 wave=carry(w+warp,u*.53,11.3,clock*1.21);
    vec4 chop=carry(w+warp*.6,u*.29,30.,clock*1.74);
    vec4 fizz=carry(w+warp,u*.17,68.,clock*2.9);
    vec2 slope=(longWave.yw-.5)*.32+(wave.xy-.5)*.47+(chop.zw-.5)*.34+(fizz.xy-.5)*.15;
    slope*=.36+min(1.25,speed*.52)+rapids*.56;
    #ifdef MAPPED_STREAM
      if(dist<12.)for(int i=0;i<12;i++){
        if(i>=uStepCount)break;
        vec4 foot=uSteps[i];
        if(foot.w<=0.)continue;
        float age=1.-foot.w;
        vec2 d=w-foot.xy-u*age*.29;
        float gap=length(d)-age*1.18;
        slope+=normalize(d+.00001)*sin(gap*47.)*exp(-gap*gap*58.)*.86*foot.w;
      }
      vec4 run=driftLines(channel,speed);
      vec2 axis=u/max(.3,speed);
      slope*=.58+.19*rapids;
      slope+=axis*((run.z-.5)*.26+(run.y-.5)*.085);
      slope+=vec2(axis.y,-axis.x)*.068*(run.x-.5);

    #else
      slope.y+=.042*sin(w.y*38.+longWave.r*8.-time*6.);
    #endif
    // Expanding rain rings are evaluated on the moving sheet itself.
    if(rain>.01){
      vec2 tile=floor(w*4.);
      vec4 drop=grain(tile+.5);
      vec2 dp=fract(w*4.)-.5-(drop.xy-.5)*.19;
      float f=fract(time*1.83+drop.b), dr=length(dp)-f*.4;
      slope+=normalize(dp+.00001)*cos(dr*63.)*exp(-dr*dr*620.)*(1.-f)*.43*step(drop.w,rain);
    }
    vec3 N=normalize(vec3(normal.x*.74+slope.x,max(.52,normal.y),normal.z*.74+slope.y));
    vec3 reflected=reflect(-V,N);
    float cosEye=clamp(dot(V,N),0.,1.);
    float fres=.034+.87*pow(1.-cosEye,4.5);
    // Refraction limits the apparent path at a grazing angle.
    float path=depth*inversesqrt(.44+.56*cosEye*cosEye);
    vec2 under=w+refract(-V,N,.752).xz*min(.9,path);
    vec3 gravel=sqrt(texture2D(stoneTile,under*.8).rgb)*(.66+.4*grain(under*21.).r);
    // Refract into a fixed bed of submerged cobbles. Each stone has its
    // own rim shadow and upper face. Only the ray into it moves.
    if(dist<22. && path<.94){
      vec2 t=under*vec2(5.3,6.7)+grain(under*2.1).xy*.45;
      vec4 id=grain(floor(t)+.5);
      vec2 d=(fract(t)-.5-(id.xy-.5)*.27)*vec2(.89,1.13);
      float r=length(d)+.028*(grain(under*47.).b-.5);
      float radius=.15+.21*id.b;
      float stone=(1.-smoothstep(radius-.022,radius+.021,r))*smoothstep(.14,.46,id.a);
      float ao=smoothstep(radius+.008,radius+.094,r);
      float light=smoothstep(-radius,radius,d.y-d.x*.7);
      vec3 face=mix(vec3(.237,.208,.166),vec3(.64,.60,.48),id.g);
      face*=.54+.64*light+.28*grain(under*38.).x;
      gravel=mix(gravel,mix(gravel*(.72+.28*ao),face,stone),1.-smoothstep(10.,22.,dist));
    }
    float caustic=pow(max(0.,1.-abs(longWave.g+wave.y*.36-.67)*4.1),5.);
    gravel*=.87+caustic*.47;
    vec3 tr=exp(-path*vec3(5.6,2.86,2.54));
    vec3 pool=mix(sqrt(uDeep)*vec3(.59,.86,.82),gravel*vec3(.94,1.06,1.04)*sqrt(uSky),tr);
    vec3 light=bounce(point,reflected);
    #ifdef MAPPED_STREAM
      float bowl=smoothstep(.18,.78,depth);
      pool+=sqrt(uSky)*vec3(.026,.082,.036)*(.32+.68*bowl);
      pool*=mix(vec3(1.),vec3(.55,.72,.77),bowl);
    #endif
    vec3 c=mix(pool,light,clamp(fres+.065+.079*speed,0.,.94));
    float glint=pow(max(dot(reflected,sun),0.),148.);
    c+=vec3(1.,.953,.833)*uSunStrength*glint*1.36;
    float wisps=.27*longWave.x+.4*wave.w+.23*chop.y+.1*fizz.g;
    float line=1.-smoothstep(.004,.052,path);
    #ifdef MAPPED_STREAM
      float threads=.46*run.x+.54*run.y;
      wisps=mix(wisps,.52*run.z+.48*run.w,.49+.29*rapids);
    #else
      float threads=grain(vec2(w.x*17.+1.73*longWave.r,w.y*4.-time*5.)).b;
    #endif
    float foam=smoothstep(.68,1.01,wisps*.87+rapids*.51+line*.08+(threads-.55)*.34);
    float flecks=smoothstep(.80,.99,fizz.x*chop.z)*clamp(speed,0.,1.);
    foam=clamp(foam+rapids*.107+flecks+line*.37,0.,1.);
    #ifdef MAPPED_STREAM
      float activeRun=smoothstep(.04,.24,speed);
      float lace=smoothstep(.58,.85,run.x*.45+run.y*.43+fizz.z*.12);
      float tongue=smoothstep(.24,.82,run.z+.14*(run.x-.5));
      float frothing=section.z*(.22+.64*tongue+.32*lace);
      float ribbons=section.w*(.09+.46*tongue+.3*threads);
      foam=max(foam*.86,activeRun*max(frothing,ribbons)*smoothstep(.13,.89,rapids+.28*section.z));
      foam+=activeRun*lace*(.109+.34*rapids+.36*section.z);
      foam*=1.-section.w*(1.-smoothstep(.07,.71,rapids))*.54;
      foam=clamp(foam,0.,1.);
    #endif
    vec3 froth=mix(vec3(.50,.637,.665),vec3(1.,1.,.97),.14+.48*fizz.y+.22*chop.x+.22*threads);
    c=mix(c,froth*min(vec3(1.),sqrt(uSky)*1.14),foam);
    return mix(c,sqrt(uSky),.14*smoothstep(4.,25.,dist));
  }`;

const fragmentShader=`
  ${waterOptics}
  uniform sampler2D bedMap;
  uniform vec3 eye;
  varying vec4 vFlow;
  varying vec3 p,n;
  vec3 bounce(vec3 point,vec3 dir) {
    float hills=.146+.066*sin(dir.x*9.+dir.z*12.)+.04*sin(dir.x*23.-dir.z*7.);
    vec3 c=reflectSky(dir,hills);
    // A short reflected ray in the actual bed height field. This also works
    // outside the frame and in high-resolution Field Camera captures.
    float t=.085;
    for(int i=0;i<7;i++){
      vec3 q=point+dir*t;
      vec2 st=(q.xz*8.+vec2(32.5,84.5))/vec2(65.,169.);
      float y=texture2D(bedMap,st).r*6.-3.;
      if(y>q.y+.018){
        float fleck=grain(q.xz*9.).x;
        c=mix(c,sqrt(uSky)*vec3(.27,.273,.24)*(.71+.52*fleck),.85);break;
      }
      t*=1.86;
    }
    return c;
  }
  void main(){
    if(vFlow.z<.0018)discard;
    gl_FragColor=vec4(waterLight(p,n,vFlow.xy,vFlow.z,clamp(vFlow.w,0.,1.),normalize(eye-p),distance(eye,p)),1.);
  }`;

// Network vertices keep their original banks, gravel bars and welded mouths.
// Avoid adding a separate mesh or running a water solver for every catchment.
const streamVertex=`
  ${shadowVertex}
  attribute vec4 hydraulic;
  attribute float transit;
  uniform float uFlowTime[5];
  varying vec4 section;
  varying float arrival;
  flat varying float reachTime;
  attribute float bedrock,flowing,wetSide,margin,junction;
  attribute vec3 current;
  attribute vec4 river;
  varying vec4 profile,bank;
  varying vec3 point;
  varying vec2 currentMask,channel;
  attribute float response;
  uniform vec4 uStages[5];
  varying vec4 localStage;
  attribute float stageLift;
  varying float waterRise;
  #include <fog_pars_vertex>
  void main(){
    profile=river;
    section=hydraulic;
    arrival=transit;
    reachTime=uFlowTime[int(response)];
    channel=vec2(current.x*river.w*8.,current.y);
    bank=vec4(wetSide,margin,junction,bedrock);
    currentMask=vec2(current.z,flowing);
    point=position;
    localStage=uStages[int(response)];
    waterRise=localStage.x*${stageHeight}*stageLift;
    point.y+=waterRise;
    waterShadowAt(point);
    vec4 mvPosition=modelViewMatrix*vec4(point,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }`;

const streamFragment=`
  ${shadowFragment}
  ${bankGLSL}
  #ifdef LAKE_MARGIN
    ${lakeJoinGLSL}
  #endif
  ${waterOptics}
  ${horizonGLSL}
  #ifdef USE_AIR_MAP
    uniform sampler2D uAirMap;
    ${mistColourGLSL}
    ${volumeGLSL}
    ${filmGLSL}
  #endif
  varying vec4 profile,bank;
  varying vec3 point;
  varying vec2 currentMask;
  varying vec4 localStage;
  varying float waterRise;
  uniform vec2 uBar;
  uniform vec4 obstacles[12];
  uniform int obstacleCount;
  #include <fog_pars_fragment>
  vec3 bounce(vec3 here,vec3 dir){
    float ridge=dir.y<.68 ? max(.025,horizon(here,dir)) : .025;
    float across=dot(dir.xz,vec2(profile.y,-profile.x));
    float bankDistance=max(.02,(1.-sign(across)*bank.x)*profile.w*8.);
    float lip=.18*abs(across)*(1.-bank.z);
    float bankHorizon=lip*inversesqrt(bankDistance*bankDistance+lip*lip);
    return reflectSky(dir,max(ridge,bankHorizon));
  }
  void main(){
    vec3 eye=cameraPosition-point;
    float dist=length(eye);
    vec3 V=eye/max(.001,dist);
    vec2 w=point.xz;
    float detail=1.-smoothstep(35.,100.,dist);
    float motion=smoothstep(.35,.96,currentMask.y);
    float runoff=localStage.x;
    float grade=profile.z;
    float width=profile.w*16.;
    float pattern=grain(w*1.46).x;
    vec4 contact=dist<84. ? bankSample(point) : vec4(4.,0.,0.,0.);
    float ragged=.47*pattern+.31*grain(w*.68).b+.22*grain(w*6.8).a;
    float inset=smoothstep(.23,.78,ragged)*min(.26,.46/max(width,.2));
    float edge=abs(bank.x)*(1.04-.26*runoff+inset)+.055*(pattern-.5);
    float rim=smoothstep(.46,1.,edge);
    float fall=smoothstep(.035,.32,grade);
    float broken=max(currentMask.x,max(fall*.62,section.w));
    float bowl=smoothstep(.13,.68,section.x);
    float lipShadow=(.37*section.z+.22*section.w)*(.72+.28*pattern);
    float rapids=clamp(broken*(.68+.53*pattern)+.54*runoff,0.,1.)*(1.-.76*rim)*motion;
    // Roughness streaks bend with a channel, leaving dark, fast slots
    // between the foaming tongues along a long continuous chute.
    float chute=grain(w*.46+pattern*.15).b;
    float slot=grain(vec2(channel.x*1.41+chute*.94,channel.y*.21)).g;
    float comb=smoothstep(.28,.69,.47*chute+.53*slot);
    rapids*=1.-section.w*(1.-comb)*.74;
    rapids=max(rapids,.94*section.z*(1.-.91*rim)*motion);
    rapids*=1.-.37*bank.z;
    // From the air keep the broad pools and the white tongues over sills.
    // Temper the sqrt toe in deep twilight and night so distant rivers match dark hills.
    float nightDim=smoothstep(0.,.15,max(uSky.r,max(uSky.g,uSky.b))+.03);
    vec3 light=sqrt(uSky)*(.32+.68*nightDim);
    vec3 pool=mix(sqrt(uDeep)*vec3(.68,.89,.88)*(.32+.68*nightDim),light,.13+.21*pow(1.-abs(V.y),3.));
    pool*=mix(vec3(1.),vec3(.57,.71,.76),bowl);
    vec3 surface=mix(pool,light,rapids*.74);
    if(detail>0. && edge<1.05 && bank.y<.62){
      vec2 dir=profile.xy/max(.001,length(profile.xy));
      vec2 crossDir=vec2(dir.y,-dir.x);
      float speed=section.y*4.5*(1.+.68*runoff)*(1.-.61*rim);
      float depth=1.2*section.x*pow(max(.001,1.-min(1.,edge)),1.24)+waterRise;
      depth=(.043+max(.0,depth-.043))*(.91+.18*pattern);
      // Turn the surface around nearby rocks. A narrow wake broadens and
      // dissipates downstream, with calmer water in the lee of the stone.
      float deflect=0.,wake=0.;
      if(dist<30.)for(int i=0;i<12;i++){
        if(i>=obstacleCount)break;
        vec4 rock=obstacles[i];
        vec2 delta=(w-rock.xy)/rock.w;
        float along=dot(delta,dir),side=dot(delta,crossDir);
        float influence=1.-smoothstep(18.,30.,dist);
        if(abs(point.y-rock.z)>rock.w*2.+.36)continue;
        deflect+=side*(1.-smoothstep(.5,2.2,length(delta)))*clamp(.6-along,-.6,1.)*influence;
        float trail=(1.-smoothstep(.4,1.3+.22*max(0.,along),abs(side)))*
          smoothstep(-1.4,-.6,along)*(1.-smoothstep(.75,4.5,along));
        wake=max(wake,trail*influence);
        float occlusion=1.-smoothstep(.77,1.75,length(delta+.59*sun.xz));
        lipShadow=max(lipShadow,occlusion*.56*influence);
      }
      vec2 velocity=(dir*(1.-wake*.34)+crossDir*deflect)*speed*motion*(1.-.32*bank.z);
      rapids=clamp(rapids+.52*wake*motion,0.,1.);
      vec3 N=normalize(vec3(dir.x*grade,1.,dir.y*grade));
      vec3 nearWater=waterLight(point,N,velocity,depth,rapids,V,dist);
      surface=mix(surface,nearWater,detail);
    }
    float dry=max(smoothstep(.946,1.02,edge),smoothstep(.0,.51,bank.y));
    // A welded mouth can have a shoreline without a surviving side vertex.
    // Wash a narrow fringe of that actual boundary with the same wet gravel.
    float fringe=contact.w*(1.-smoothstep(.015,.23+.23*ragged,contact.x));
    dry=max(dry,fringe*smoothstep(.38,1.6,width)*(.91-.48*runoff));
    float wetLip=1.-smoothstep(.012,.14,abs(edge-.96));
    float rimShade=max(1.-smoothstep(.0,.18+.32*ragged,contact.x),rim*.66);
    surface*=1.-.21*wetLip;
    surface*=mix(vec3(1.),vec3(.46,.57,.67),min(.92,.48*rimShade+lipShadow)*(1.-.48*rapids));
    surface+=light*.12*(1.-dry)*fringe*rapids;
    if(dry>0.){
      float rock=clamp(bank.w,0.,1.);
      vec3 grit=dist<145. ? sqrt(texture2D(stoneTile,w*.82).rgb) : vec3(.52,.50,.46);
      vec3 gravel=mix(vec3(.49,.43,.34),grit,.65)*(.64+.44*pattern);
      vec3 earth=mix(vec3(.48,.41,.256),grit*.88,rock)*(.66+.42*pattern);
      vec3 bed=mix(gravel,earth,smoothstep(.04,.7,bank.y));
      if(contact.w>0.){
        vec4 finish=bankFinish(point,contact,localStage,stoneTile,grainMap,uSky);
        surface=mix(surface,mix(bed*light,finish.rgb,finish.a),dry);
      } else {
        surface=mix(surface,bed*light,dry);
      }
    }
    // An authored low gravel ridge across the west channel. The saddle
    // submerges at the same stage used by the walking rule.
    if(dist<160.){
      vec2 pos=w-uBar;
      if(abs(pos.x)<3.35 && abs(pos.y)<3.){
        float side=abs(pos.x-${bar.skew}*pos.y+.14*sin(pos.y*3.1));
        float tail=smoothstep(.35,2.,abs(pos.y));
        float crest=${barLimit}+.22*tail+.16*(ragged-.5);
        float height=crest-max(0.,side-.52-tail*.16)*.72;
        float shoal=smoothstep(-.034,.028,height-uStages[0].x);
        if(shoal>0.){
          vec4 weather=uStages[0];
          vec4 bed=vec4(.2+max(0.,height-weather.x)*.97,0.,0.,1.);
          vec3 barStone=bankFinish(point,bed,weather,stoneTile,grainMap,uSky).rgb;
          barStone=mix(barStone,vec3(.65,.59,.49)*light,.13+.19*grain(w*37.).g);
          barStone*=.68+.4*smoothstep(.0,.12,height-uStages[0].x);
          surface=mix(surface,barStone,shoal);
          dry*=1.-shoal;
        }
      }
    }
    // The final centimetres meet the same substrate on either side of the
    // ribbon, even on a raised bar and at the untrimmed side of a mouth.
    if(contact.w>0. && contact.x<.29 && dry<.99){
      float toe=contact.w*(1.-smoothstep(.026,.115+.16*ragged,contact.x));
      vec3 soil=bankFinish(point,contact,bankState(point),stoneTile,grainMap,uSky).rgb;
      surface=mix(surface,soil,toe*(1.-.22*runoff));
    }
    if(uStepCount>0 && dist<13.)surface*=1.-.57*prints(w);
    surface*=1.-.58*contact.z*contact.w;
    surface*=mix(vec3(1.),vec3(.54,.65,.77),waterShadow());
    gl_FragColor=vec4(surface,1.);
    #ifdef USE_AIR_MAP
      {
        vec4 air=texture2D(uAirMap,(w-vec2(uMapScale.z,0.))*uMapScale.xy+.5);
        float shade=sunlightBlocked(air)*smoothstep(0.,.69,uSunStrength);
        float farHaze=(1.-exp(-max(0.,dist-220.)*.000095))*.52*smoothstep(0.,.8,uSunStrength);
        if(air.x+air.y+shade+farHaze>.002 || uCloudPixel.x>0.){
          // The stream and its bank are painted in sRGB. Undo both the
          // display transfer and ACES before adding light from the air.
          vec3 sceneCol=sceneLight(sRGBTransferEOTF(gl_FragColor).rgb);
          sceneCol*=mix(vec3(1.),vec3(.45,.62,.85),shade);
          sceneCol=mix(sceneCol,vec3(.155,.245,.34),farHaze);
          vec4 mist=mistColour(vec2(air.x,air.y*2.),sun);
          sceneCol=sceneCol*(1.-mist.a)+mist.rgb;
          gl_FragColor.rgb=displayLight(throughCloud(sceneCol,dist));
          #include <colorspace_fragment>
        }
      }
    #endif
    #ifdef LAKE_MARGIN
      // Mix the two display colours at the same point in the light pass.
      gl_FragColor.rgb=mixLakeFlow(gl_FragColor.rgb,point,uSky);
    #endif
    #ifdef USE_AIR_MAP
      ${cloudFogGLSL}
    #else
      #include <fog_fragment>
    #endif
  }`;

export function createStreamSurface(lake,stone,rocks) {
  const grain=noiseMap();
  const obstacles=Array.from({length:12},()=>new T.Vector4());
  const uniforms={
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    ...T.UniformsUtils.clone(T.UniformsLib.lights),
    grainMap:{value:grain},stoneTile:{value:stone},rain:{value:0},
    uBar:{value:new T.Vector2(1e6,1e6)},
    obstacles:{value:obstacles},obstacleCount:{value:0},pixels:{value:new T.Vector2()},
    uSky:lake.uSky,uDeep:lake.uDeep,uSunStrength:lake.uSunStrength,sun:lake.uSun,time:lake.uTime,uTime:lake.uTime,
    uMassif:lake.uMassif,uMapScale:lake.uMapScale,uDatum:lake.uDatum,uDetail:lake.uDetail,
    uCloudLight:lake.uCloudLight,uCloudDepth:lake.uCloudDepth,uCloudPixel:lake.uCloudPixel,uFrontCover:lake.uFrontCover,
  };
  const material=new T.ShaderMaterial({
    name:'After the rain · mapped streams',uniforms,lights:true,defines:{MAPPED_STREAM:1},
    // The stream already outputs display colours. Its mist pass supplies its own
    // exposure uniform and ACES conversion, so skip Three's tone mapping prefix.
    toneMapped:false,
    side:T.DoubleSide,fog:true,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-1,
    vertexShader:streamVertex,fragmentShader:streamFragment,
  });
  const last=new T.Vector3(Infinity,Infinity,Infinity);
  function update(camera,sky,reduced){
    uniforms.rain.value=reduced ? 0 : sky?.rain??0;
    if(last.distanceToSquared(camera.position)<4)return;
    const {x,y,z}=last.copy(camera.position);
    const nearby=[];
    for(const {box,boulder} of rocks.itemsNear(x,z,30)){
      if(!boulder?.bankStone || boulder.setting==='trail' || boulder.setting==='lake-bank')continue;
      const {min,max}=box;
      const a=(min.x+max.x)/2,b=(min.z+max.z)/2,h=(min.y+max.y)/2;
      const r=.21*(max.x-min.x+max.z-min.z);
      const d=(a-x)**2+(b-z)**2+(h-y)**2;
      if(r>.13 && d<900)nearby.push({a,b,h,r,d});
    }
    nearby.sort((a,b)=>a.d-b.d);
    uniforms.obstacleCount.value=Math.min(obstacles.length,nearby.length);
    for(let i=0;i<uniforms.obstacleCount.value;i++){
      const {a,b,h,r}=nearby[i];
      obstacles[i].set(a,b,h,r);
    }
  }
  return {material,grain,update,addSpray:(group,streams)=>streamSpray(group,streams,uniforms),dispose(){grain.dispose();}};
}

function waterMesh(field,uniforms) {
  const pos=new Float32Array(count*3);
  for(let i=0;i<count;i++){pos[3*i]=X(i);pos[3*i+2]=Z(i);}
  const g=geometry(pos,lattice(nx,nz),{drift:[new Float32Array(count*4),4]});
  const water=new T.Mesh(g,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide}));
  g.boundingSphere=new T.Sphere(new T.Vector3(),12);
  const {ux,uz,y,depth}=field;
  const froth=new Float32Array(count);
  const emitters=[];
  function update() {
    const {position,drift}=g.attributes;
    emitters.length=0;
    // Seed foam from surface drop along flow and shear around obstructions.
    for(let i=0;i<count;i++){
      const x=X(i),z=Z(i);
      const join=smooth(8.9,10.5,Math.abs(z));
      position.setY(i,y[i]*(1-join)+(joinLevel(z)+.008)*join);
      if(depth[i]<.004||i<nx||i>=count-nx){froth[i]=0;continue;}
      const v=Math.hypot(ux[i],uz[i]),k=.21/(v+.01);
      const drop=(y[i]-sample(y,x-k*ux[i],z-k*uz[i]))/-.21;
      const shear=Math.hypot(uz[i+1]-uz[i-1],ux[i+nx]-ux[i-nx]);
      froth[i]=clamp(smooth(.24,1.48,v)*(.08+.79*smooth(.02,.30,drop)+.37*smooth(.28,1.5,shear))+.3*smooth(1.18,2,v));
      if(froth[i]>.48) emitters.push(i);
    }
    for(let i=0;i<count;i++){
      const tail=sample(froth,X(i)-.26*ux[i],Z(i)-.26*uz[i]);
      const join=smooth(8.9,10.5,Math.abs(Z(i)));
      const h=depth[i]*(1-join)+Math.max(0,.108-.12*X(i)*X(i))*join;
      drift.setXYZW(i,ux[i],uz[i],h,Math.max(froth[i],.69*tail));
    }
    position.needsUpdate=drift.needsUpdate=true;
    g.computeVertexNormals();
  }
  return { water, update, emitters };
}

function sprayCloud(uniforms,N,mapped=false){
  const rng=random(12923);
  const points=new Float32Array(N*3),seeds=Float32Array.from({length:N*4},rng);
  const g=geometry(points,null,{seed:[seeds,4]});
  if(mapped)g.setAttribute('chute',new T.BufferAttribute(new Float32Array(N*4),4));
  const dust=new T.Points(g,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    defines:mapped ? {MAPPED_STREAM:1} : {},
    vertexShader:`attribute vec4 seed;uniform float time;uniform vec2 pixels;varying float opacity;
      #ifdef MAPPED_STREAM
        attribute vec4 chute;
        uniform vec4 uStages[5];
      #endif
      void main(){
        float f=fract(time*(1.55+seed.b)+seed.r);
        vec3 v=position;
        vec2 drift=vec2((seed.g-.5)*(.147+.23*f),f*(.132+seed.a*.237));
        float lift=f*(1.-f)*(.09+seed.g*.49)-.066*f;
        opacity=.86*(1.-f*f);
        #ifdef MAPPED_STREAM
          float runoff=uStages[int(chute.w)].x;
          float fine=step(.71,seed.a);
          drift*=1.16+.52*runoff+.34*fine;
          v.xz+=mat2(chute.y,-chute.x,chute.x,chute.y)*drift;
          v.y+=lift*(1.36+runoff*.83+fine*.94)+.057*runoff-chute.z*drift.y;
          opacity*=(1.-smoothstep(14.,31.,distance(cameraPosition,v)))*(.61+.39*runoff)*(1.-.87*fine);
        #else
          v.xz+=drift;
          v.y+=lift;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
        float size=(.002+.013*seed.b)*pixels.y/gl_Position.w;
        #ifdef MAPPED_STREAM
          size*=1.32+fine*(7.+10.*f);
          gl_PointSize=clamp(size,1.,46.);
        #else
          gl_PointSize=clamp(size,1.,8.);
        #endif
      }`,fragmentShader:`varying float opacity;uniform vec3 uSky;void main(){
        float d=length(gl_PointCoord-.5);gl_FragColor=vec4(sqrt(uSky),opacity*(1.-smoothstep(.21,.5,d)));}`}));
  dust.onBeforeRender=renderer=>renderer.getDrawingBufferSize(uniforms.pixels.value);
  return {dust,g,seeds};
}

// Keep one small particle pool for all falls. Bin only the broken lips,
// then resample their actual cross-sections as the eye moves between valleys.
function streamSpray(group,streams,uniforms){
  const attributes=streams.mesh.geometry.attributes;
  const {position:p,river,current,flowing,wetSide,response,hydraulic}=attributes;
  const bins=new Map(),cell=x=>Math.floor(x/36);
  for(let i=1;i<streams.sections*5;i+=5){
    if(!flowing.getX(i) || (hydraulic.getZ(i)<.14 && (current.getZ(i)<.52 || river.getZ(i)<.09)))continue;
    const key=cell(p.getX(i))+65536*cell(p.getZ(i));
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(i);
  }
  const N=1152;
  const {dust,g}=sprayCloud(uniforms,N,true);
  const {position,chute}=g.attributes;
  const last=new T.Vector3(Infinity,Infinity,Infinity);
  dust.name='Spray over stream ledges';
  dust.frustumCulled=false;
  g.setDrawRange(0,0);
  group.add(dust);
  const spills=spillSheets(group,streams,uniforms);
  return (eye,reduced)=>{
    spills(eye);
    if(reduced){dust.visible=false;g.setDrawRange(0,0);last.x=Infinity;return;}
    if(last.distanceToSquared(eye)<9)return;
    const {x,y,z}=last.copy(eye);
    const nearby=[];
    for(let u=cell(x)-1;u<=cell(x)+1;u++)for(let v=cell(z)-1;v<=cell(z)+1;v++){
      for(const i of bins.get(u+65536*v)??[]){
        const d=(p.getX(i)-x)**2+(p.getY(i)-y)**2+(p.getZ(i)-z)**2;
        if(d<34**2)nearby.push({i,d});
      }
    }
    nearby.sort((a,b)=>a.d-b.d);
    let n=0;
    for(const {i} of nearby){
      const impact=hydraulic.getZ(i),rng=random(i);
      const count=Math.ceil((24*current.getZ(i)+54*impact)*river.getW(i)*8);
      for(let j=0;j<count && n<N;j++){
        const edge=i+(rng()>.5?1:-1);
        const t=.75*rng()/Math.abs(wetSide.getX(edge)||1);
        for(let k=0;k<3;k++)position.array[3*n+k]=p.array[3*i+k]*(1-t)+p.array[3*edge+k]*t;
        if(attributes.studyCut)position.array[3*n+1]-=attributes.studyCut.getX(i)*(1-t)+attributes.studyCut.getX(edge)*t;
        chute.setXYZW(n++,river.getX(i),river.getY(i),river.getZ(i),response.getX(i));
      }
      if(n===N)break;
    }
    dust.visible=n>0;
    g.setDrawRange(0,n);
    if(n)position.needsUpdate=chute.needsUpdate=true;
  };
}

function particles(field,emitters,uniforms){
  const N=1650;
  const {dust,g,seeds}=sprayCloud(uniforms,N);
  g.boundingSphere=new T.Sphere(new T.Vector3(),12);
  return {dust,update(){
    const n=Math.min(emitters.length*3,N);
    g.setDrawRange(0,n);
    for(let k=0;k<n;k++){
      const i=emitters[Math.floor(seeds[4*k+1]*emitters.length)];
      g.attributes.position.setXYZ(k,X(i),field.y[i]+.012,Z(i));
    }
    g.attributes.position.needsUpdate=true;
  }};
}

function floatLeaf(scene) {
  const shape=new T.Shape();
  shape.moveTo(0,-.096);shape.quadraticCurveTo(-.128,0,0,.125);shape.quadraticCurveTo(.128,0,0,-.096);
  const leaf=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({color:0xffb522,side:T.DoubleSide}));
  leaf.geometry.rotateX(-Math.PI/2);
  const ridge=new T.Line(geometry([0,.003,-.128,0,.003,.133]),new T.LineBasicMaterial({color:0x99400b}));
  leaf.add(ridge);
  const trail=new T.Mesh(geometry(new Float32Array(1152*6),lattice(2,1152)),
    new T.MeshBasicMaterial({color:0xffca31,side:T.DoubleSide}));
  const old=new T.Points(geometry(new Float32Array(1152*3)),
    new T.PointsMaterial({size:4,sizeAttenuation:false,color:0xfff8db}));
  trail.frustumCulled=old.frustumCulled=false;
  scene.add(leaf,trail,old);
  return (field,probe,reference)=>{
    leaf.visible=trail.visible=!!probe;
    old.visible=!!reference;
    if(reference){
      const attr=old.geometry.attributes.position;
      let k=0;
      for(let j=0;j<reference.path.length;j+=3){
        const [x,z]=reference.path[j];
        attr.setXYZ(k++,x,sample(field.y,x,z)+.047,z);
      }
      attr.needsUpdate=true;old.geometry.setDrawRange(0,k);
    }
    if(probe) {
      const {y,spin}=viewOfLeaf(field,probe);
      leaf.position.set(probe.x,y,probe.z);leaf.rotation.y=spin;
      leaf.scale.setScalar(1.65);
      const g=trail.geometry,p=g.attributes.position;
      const points=probe.path.slice(-p.count/2);
      for(let i=0;i<points.length;i++){
        const [x,z]=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
        const vx=b[0]-a[0],vz=b[1]-a[1],w=.024/(Math.hypot(vx,vz)||1);
        const y=sample(field.y,x,z)+.034;
        p.setXYZ(i*2,x+vz*w,y,z-vx*w);
        p.setXYZ(i*2+1,x-vz*w,y,z+vx*w);
      }
      p.needsUpdate=true;g.setDrawRange(0,Math.max(0,points.length-1)*6);
    }
  };
}

function banks(uniforms) {
  const rng=random(13641),points=[],tones=[],indices=[];
  function grid(n,vertex) {
    const first=points.length/3;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
      const [x,y,z,tint]=vertex(i*2/(n-1)-1,j*2/(n-1)-1);
      points.push(x,y,z);
      tones.push(tint);
    }
    for(const k of lattice(n,n))indices.push(first+k);
  }
  for(const rock of rocks){
    const tint=rock.step?.49:.29+.17*rng();
    grid(rock.step?14:19,(u,v)=>{
      const l=rock.a*1.35*u,t=rock.b*1.35*v;
      const x=rock.x+l*rock.c-t*rock.s,z=rock.z+t*rock.c+l*rock.s;
      const y=crown(rock,x,z);
      const c=tint*(.69+.31*smooth(-.02,.4,y-grade(z)))*(.90+.16*rng());
      return [x,y,z,c];
    });
  }
  // Low irregular cobbles in the shallows, concentrated along the margins.
  for(let i=0;i<690;i++) {
    const z=rng()*17.8-8.9,x=center(z)+(rng()-.5)*6.2,y=ground(x,z);
    if(bedHeight(x,z)>y+.015 || Math.abs(z-2.2)<.68)continue;
    const a=.043+rng()**2*(Math.abs(x-center(z))>1.65?.28:.092);
    const b=a*(.6+rng()*.68),h=a*(.36+rng()*.52),tint=.22+.26*rng();
    grid(5,(u,v)=>[x+a*u,y+h*(.82+.23*u+.28*rng()-1.62*Math.hypot(u,v)**2.86),z+b*v,tint]);
  }
  const g=geometry(points,indices,{tint:[tones,1]});
  g.computeVertexNormals();
  return new T.Mesh(g,new T.ShaderMaterial({uniforms,
    vertexShader:`
      attribute float tint;
      varying vec3 pt,n;
      varying float pigment;
      void main(){
        pigment=tint;pt=position;n=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grainMap,stoneTile,bedMap;
      uniform vec3 eye,sun,uSky;
      uniform float uSunStrength;
      varying vec3 pt,n;
      varying float pigment;
      float grain(vec2 p){return texture2D(grainMap,p/256.).r;}
      void main() {
        vec3 normal=normalize(n);
        vec2 p=pt.xz+pt.y*vec2(.13,.19);
        vec3 axis=pow(abs(normal),vec3(4.));
        axis/=max(.001,axis.x+axis.y+axis.z);
        vec3 grit3=vec3(texture2D(stoneTile,pt.zy*.88).r,texture2D(stoneTile,p*.91).r,texture2D(stoneTile,pt.xy*.92).r);
        float grit=sqrt(dot(axis,grit3));
        float fleck=.54*grain(p*7.+pt.y*4.)+.25*grain(p*15.)+.21*grain(p*46.);
        float vein=abs(fract(dot(pt,vec3(1.55,3.77,.58))+.34*fleck)-.5);
        vec4 band=texture2D(bedMap,(pt.xz*8.+vec2(32.5,84.5))/vec2(65.,169.));
        float damp=(1.-smoothstep(-.025,.085,pt.y-band.g*6.+3.-.08*grit))*band.b;
        float moss=smoothstep(.60,.80,.66*fleck+.44*grit+.18*normal.y);
        vec3 c=pigment*vec3(1.,.97,.92)*(.36+1.18*grit+fleck*.33);
        c*=.67+.33*smoothstep(.009,.056,vein);
        c=mix(c,vec3(.39,.40,.174)*(.42+grit),moss*(1.-damp));
        c+=.16*smoothstep(.71,.79,grit*.4+grain(p*26.)*.6)*smoothstep(.3,.8,normal.y);
        c*=vec3(.62,.68,.74)*sqrt(uSky)+vec3(.61,.54,.45)*max(0.,dot(normal,sun))*uSunStrength;
        c*=1.-.35*damp;
        c+=.09*sqrt(uSky)*damp*pow(1.-max(0.,dot(normal,normalize(eye-pt))),3.);
        gl_FragColor=vec4(c,1.);
      }`}));
}

// Root short tussocks in the final triangulated bank, including the wet
// bench. At high water the channel can pass between and over their tips.
function tussocks(ford,base,uniforms) {
  const rng=random(7412),points=[],colors=[],indices=[];
  for(let i=0;i<1210;i++) {
    const z=rng()*21-10.5,x=(rng()>.5?1:-1)*(1.22+3.12*rng());
    const y=base(...ford.world(x,z))-ford.y0;
    const height=y-grade(z);
    if(height<.31 || bedHeight(x,z)>y+.09 || Math.abs(z-2.2+.15*x)<.38)continue;
    const size=(.1+.55*rng()**1.45)*(.36+.64*smooth(.32,.76,height));
    const tint=.64+.65*rng(),green=.125*rng()+(height<.55?.12:0);
    for(let j=0;j<17;j++) {
      const angle=rng()*6.283,c=Math.cos(angle),s=Math.sin(angle);
      const reach=size*(.19+rng()*.78),h=(.34+.87*rng())*size;
      const w=size*.013*(.8+rng()*.66);
      const light=tint*(.70+.44*rng());
      for(let row=0;row<=3;row++) {
        const v=row/3,spread=reach*(.08+v**1.67),lift=h*Math.sin(v*(1.54+.99*reach/size));
        const l=(.28+.91*v)*light,k=points.length/3;
        for(const dir of [-1,1]) {
          const side=dir*w*(1-v*v*.998);
          points.push(x+c*spread-side*s+.22*size*v*v,y+lift-.037,z+s*spread+side*c);
          colors.push(l*(.79-green*1.36),l*(.63+green*.29),l*.32);
        }
        if(row)indices.push(k-2,k,k-1,k,k+1,k-1);
      }
    }
  }
  return new T.Mesh(geometry(points,indices,{tone:[colors,3]}),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 tone;
      uniform vec3 uSky;
      uniform float uSunStrength;
      varying vec3 tint;
      void main() {
        tint=tone*sqrt(uSky)*(.74+.36*uSunStrength);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,
  }));
}

export function addCrossing(parent,ford,stone,lake,base,grain) {
  const {field,cx,cz,y0,yaw}=ford;
  const group=new T.Group();
  group.name='After the rain · Toreadora west';
  group.position.set(cx,y0,cz);
  group.rotation.y=yaw;
  parent.add(group);
  const bytes=new Uint8Array(count*4);
  for(let i=0;i<count;i++)bytes[4*i]=clamp((field.bed[i]+3)*42.5,0,255);
  const bed=new T.DataTexture(bytes,nx,nz);
  bed.minFilter=bed.magFilter=T.LinearFilter;
  const uniforms={
    grainMap:{value:grain},bedMap:{value:bed},stoneTile:{value:stone},
    eye:{value:new T.Vector3()},sun:{value:new T.Vector3()},rain:{value:0},
    uSky:lake.uSky,uDeep:lake.uDeep,uSunStrength:lake.uSunStrength,time:lake.uTime,
    pixels:{value:new T.Vector2()},
  };
  const sheet=waterMesh(field,uniforms);
  const spray=particles(field,sheet.emitters,uniforms);
  const drawLeaf=floatLeaf(group);
  const grass=tussocks(ford,base,uniforms);
  group.add(grass,banks(uniforms),sheet.water,spray.dust);
  const inverse=group.quaternion.clone().invert();
  let lastQ;
  function update(camera,sky,reduced,vegetation) {
    const eye=uniforms.eye.value.copy(camera.position).sub(group.position).applyQuaternion(inverse);
    group.visible=eye.lengthSq()<1200**2;
    if(!group.visible)return;
    uniforms.sun.value.copy(lake.uSun.value).applyQuaternion(inverse);
    uniforms.rain.value=reduced?0:sky?.rain??0;
    spray.dust.visible=!reduced && eye.lengthSq()<65**2;
    grass.visible=vegetation && eye.lengthSq()<85**2;
    if(lastQ!==ford.q) {
      const history=ford.minute>17?Math.exp(-(ford.minute-17)/26):0;
      for(let i=0;i<count;i++) {
        const receding=history && ford.peak.depth[i]>.002;
        const mark=receding?ford.peak.y[i]:field.y[i];
        bytes[4*i+1]=clamp((mark+3)*42.5,0,255);
        bytes[4*i+2]=field.depth[i]>.002?255:receding?255*history:20;
      }
      bed.needsUpdate=true;
      sheet.update();
      spray.update();
      lastQ=ford.q;
    }
    drawLeaf(field,ford.leaf,ford.leaf && ford.q>.106?ford.reference:null);
  }
  return {update,dispose(){bed.dispose();}};
}
