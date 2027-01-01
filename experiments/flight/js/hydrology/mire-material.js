import {ringGLSL} from './surface.js';

// WebGL2 version of the integer hash used by world.noise. Keeping the
// same four corner samples makes the wet hollows line up with grass height
// and cushion roots across streaming, camera movement and photo captures.
export const peatFunctions=`
  float mireSeed(ivec2 p) {
    uint n=uint(p.x)*374761393u+uint(p.y)*668265263u;
    n=(n^(n>>13u))*1274126177u;
    return float(n^(n>>16u))*(1./4294967296.);
  }
  float peatNoise(vec2 p) {
    vec2 f=fract(p);
    ivec2 c=ivec2(floor(p));
    f=f*f*(3.-2.*f);
    return mix(mix(mireSeed(c),mireSeed(c+ivec2(1,0)),f.x),
      mix(mireSeed(c+ivec2(0,1)),mireSeed(c+ivec2(1)),f.x),f.y);
  }
  float peatHollow(vec2 p) {
    float fold=peatNoise(p*.049);
    vec2 q=mat2(.78,-.63,.63,.78)*p;
    float band=peatNoise(q*vec2(.104,.228)+vec2(.81,1.32)*fold);
    return .26*fold+.48*band+.26*peatNoise(p*.425+vec2(.63,-.44)*band);
  }
  uniform float uMireWater;
  uniform vec2 uShoreRows;
  vec2 shoreUv(vec2 uv){
    return vec2(uv.x,min(uv.y*uShoreRows.x,uShoreRows.y));
  }
`;

export const mireNoise=ringGLSL+peatFunctions+'uniform vec3 uMireSky;\n';

// Carry the moss and the standing pools up to the stream on low, wet
// ground. This field remains available beyond the moving 96 m bank map.
// Only slow flats sample the finer folds. Retain a connected core of water.
export const mireBank=`
  float habitat=texture2D(uShoreHabitat,shoreUv((w-vec2(uGroundGrid.z,0.))*uGroundGrid.xy+.5)).a;
  float fen=smoothstep(.13,.62,habitat)*(1.-smoothstep(.024,.129,grade));
  if(fen>.01 && dist<1100.){
    float groove=peatHollow(w);
    float cover=smoothstep(.24,.73,.56*beach.g+.29*ragged+.15*pattern+.27*(.55-groove));
    float rushes=smoothstep(.27,.76,.46*groove+.54*beach.a);
    float under=habitat*(.63+.73*groove+.16*uMireWater);
    float hollow=smoothstep(.913,1.027,under+.079*(ragged-.5));
    float drift=.46*(.5-groove)+.74*(beach.x-.5)+.54*(ragged-.5)-.19*uMireWater;
    float mat=smoothstep(.31,1.05,edge+drift)*smoothstep(.083,.41,edge);
    float poolEdge=smoothstep(.04,.58,edge);
    float h=smoothstep(3.,57.,dist);
    float openFen=smoothstep(.62,.94,habitat);
    float spread=fen*mix(.26+.74*h,.82+.18*h,openFen)*(1.-smoothstep(670.,1100.,dist));
    vec3 moss=mix(vec3(.13,.16,.052),vec3(.42,.427,.155),cover);
    vec3 mud=mix(vec3(.113,.086,.044),vec3(.348,.282,.119),rushes);
    vec3 turf=mix(mud,moss,.72)*(.6+.62*ragged+.33*beach.y);
    vec3 tea=mix(vec3(.14,.189,.134),vec3(.472,.599,.66),.36+.47*beach.g);
    vec3 poolWater=mix(tea*light,surface*vec3(.85,.97,.87),.75-.44*h);
    vec3 spongy=mix(turf*mix(vec3(.95),light,.42),tea*light,hollow*.81);
    vec3 marshWater=mix(poolWater,spongy,mat*(.81+.19*cover));
    // In a flooded hollow the bed is tea-coloured but both waters
    // reflect the same sky. Let irregular pools swallow the last thread.
    float sky=.33+.39*pow(1.-abs(V.y),3.)+.11*(ragged-.5);
    vec3 shared=light*vec3(.82,.94,.98)*sky+surface*.23;
    marshWater=mix(marshWater,shared,hollow*(.42+.46*openFen));
    float flanks=mix(.48+.52*poolEdge,.84+.16*poolEdge,hollow);
    surface=mix(surface,marshWater,spread*flanks);
  }
`;

// Small patches of standing water are a material on the actual ground,
// so they never bridge a ditch, protrude past a bank or cover an island.
// On inclined peat retain only wet soil. Swales expand as the mire wets.
export const mireGround=`
  vec4 mireReflection=vec4(0.);
  #ifdef MIRE_TRIAL
    bool pilotMire;
    vec2 bog=mireDetail(p,pilotMire);
    float cushionCover=bog.r;
    if(cushionCover>.0){
      float edgeBreak=.23*(hummock-.5)+.18*(tuft-.5);
      shore.a=max(shore.a,clamp(cushionCover+.25*bog.g+edgeBreak,0.,1.));
    }
  #endif
  if(shore.a>.065) {
    float inclination=abs(normalize(vSlopeNormal).y);
    float level=smoothstep(.923,.989,inclination)*(1.-wall);
    float hollow=mix(.5,peatHollow(p),1.-smoothstep(1.65,6.,footprint));
    float wet=shore.a*(.63+.73*hollow+.16*uMireWater);
    #ifdef FITTED_WETLANDS
      wet*=1.-.82*vContact*smoothstep(.12,.89,vFit.x+.22*(tuft-.5));
    #endif
    float open=smoothstep(.18,.74,wet)*level*(1.-.7*cover.g);
    float mat=smoothstep(.29,.78,.36*hummock+.28*drift+.36*tuft+.17*(.51-hollow));
    float under=1.-smoothstep(.14,.67,abs(hollow-.53)*2.);
    float straw=smoothstep(.48,.8,broad*.36+hummock*.45+tuft*.19);
    vec3 cushion=mix(vec3(.065,.087,.018),vec3(.195,.217,.051),mat);
    vec3 rush=mix(vec3(.084,.133,.044),vec3(.311,.215,.078),straw);
    vec3 fen=mix(cushion,rush,1.-under*.83)*(.68+.47*tuft+.16*mat);
    vec3 peat=mix(vec3(.026,.020,.013),vec3(.088,.059,.028),.64*tuft+.36*drift);
    float margin=smoothstep(.69,.98,wet+.095*(tuft-.5));
    vec3 mirePatch=mix(fen,peat,margin*(.68+.29*hummock));
    #ifdef MIRE_TRIAL
      // Broad lime and ochre rafts separated by sinuous peat seams.
      // Leaves and rain ripples resolve only on the close approach.
      if(cushionCover>.01){
        float braid=peatNoise(p*vec2(.062,.094)+1.72*broad+.46*drift);
        float raft=smoothstep(.21,.79,.5*braid+.29*mat+.21*tuft);
        vec3 moss=mix(vec3(.064,.103,.028),vec3(.292,.294,.068),raft);
        moss=mix(moss,vec3(.304,.205,.065),.73*straw);
        float seam=smoothstep(.63,.84,.52*hollow+.27*braid+.21*bog.g);
        mirePatch=mix(mirePatch,mix(moss,peat,seam),smoothstep(.0,.72,cushionCover));
        wet+=.12*bog.g*(.4+.6*braid);
      }
    #endif
    mirePatch*=.81+.31*litter.g+.27*mat;
    // Reuse the strand height in the turf mip chain. A low mat both
    // bridges and breaks up the joins around the raised peat cushions.
    if(open>.01 && footprint<.095){
      vec4 litterMat=texture2D(uTurf,p*.39+.17*hummock);
      vec4 fibres=texture2D(uTurf,mat2(.93,.63,-.63,.93)*p+.026*litterMat.r);
      float threads=smoothstep(.21,.61,.57*litterMat.a+.43*fibres.a);
      float islands=smoothstep(.16,.38,.7*litterMat.g+.3*fibres.r+.13*mat);
      float detail=(1.-smoothstep(.021,.095,footprint))*closeGround;
      vec3 nap=mix(mirePatch*.64,vec3(.168,.202,.049),islands*(1.-.72*margin));
      nap*=.51+.79*threads+.83*litterMat.r;
      nap+=vec3(.112,.08,.041)*smoothstep(.39,.72,fibres.a);
      mirePatch=mix(mirePatch,nap,.9*detail);
    }
    ground=mix(ground,mirePatch,open*(.84+.13*closeGround));
    float quiet=smoothstep(.987,.9995,inclination)*level;
    #ifdef MIRE_TRIAL
      // Keep broad still pools visible above the fine ripple cutoff.
      // A fitted channel can cut a steep face into an otherwise flat DEM
      // cell. Leave it mossy but fade out standing reflections on the bank.
      if(!pilotMire)quiet*=smoothstep(.993,.9992,abs(faceNormal.y));
      quiet*=1.-.72*cushionCover*(1.-smoothstep(.993,.999,inclination));
      float ribbon=smoothstep(.42,.86,bog.g+.32*(hollow-.5));
      float glint=ribbon*quiet*smoothstep(.3,1.6,footprint);
      mireReflection=vec4(mix(vec3(.033,.065,.051),uMireSky,.26),glint*.84);
    #endif
    if(wet>.78 && quiet>.0 && footprint<2.7){
      float pores=n2(p*3.22);
      float grit=n2(p*27.6);
      float fringe=.104*(tuft-.5)+.091*(hummock-.5)+(.102*(pores-.5)+.035*(grit-.5))*tuftMix;
      float edge=wet+fringe;
      float pool=smoothstep(.94,1.008,edge)*quiet*(1.-smoothstep(.65,2.7,footprint));
      float stain=1.-smoothstep(.0,.074,abs(edge-.967));
      vec3 eye=normalize(cameraPosition-vGroundWorld);
      vec2 gust=windFrame(p);
      vec2 wave=slopeNoise(gust*vec2(1.84,3.13)-vec2(uWeatherTime*.91,0.)).yz;
      wave+=slopeNoise(gust*vec2(4.61,2.41)+vec2(-uWeatherTime*1.79,drift)).yz*.45;
      wave+=slopeNoise(gust*vec2(10.4,9.2)+vec2(-uWeatherTime*1.67,0.)).yz*.21*tuftMix;
      vec2 slopes=wave*.071;
      float splash=0.;
      if(uRingCount>0 && groundDistance<16.)slopes+=surfaceRings(p);
      #ifdef MIRE_RAIN
        if(uRain>.01 && footprint<.088 && uDetail>.5){
          vec3 drop=rainRipple(p,uWeatherTime,uRain,uHail,footprint);
          slopes+=drop.xy;
          splash=drop.z;
        }
      #endif
      vec3 puddleNormal=normalize(vec3(slopes.x,1.,slopes.y));
      vec3 look=reflect(-eye,puddleNormal);
      float angle=pow(1.-clamp(dot(eye,puddleNormal),0.,1.),3.);
      vec3 poolBed=vec3(.023,.033,.021)*(.44+.81*tuft+.43*pores);
      poolBed+=vec3(.026,.025,.012)*stain;
      vec3 mirror=mix(vec3(.048,.069,.044),uMireSky,smoothstep(.026,.26,look.y));
      vec3 poolColor=mix(poolBed,mirror,.13+.39*angle+.069*wave.y);
      poolColor*=vec3(.65,.91,1.1)*(.9+.2*grit);
      poolColor+=.46*splash*uMireSky;
      float sparkle=.44;
      #ifdef MIRE_TRIAL
        sparkle*=1.-.64*cushionCover*smoothstep(.05,.4,footprint);
      #endif
      poolColor+=vec3(1.,.91,.69)*pow(max(0.,dot(look,uWeatherSun)),184.)*sparkle;
      ground*=1.-.41*stain;
      ground=mix(ground,poolBed,pool*.87);
      mireReflection=vec4(poolColor,max(mireReflection.a,pool*.88));
    }
  }
`;
