// Individual coat colour fields in the bind frame. Keep every seed
// independent of the bear's shared high-resolution bake. Colour boundaries
// use the same comb as the waving hair and remain on the animal in motion.
import {Data3DTexture,LinearFilter,RedFormat,RepeatWrapping,Vector3,Vector4} from '../../vendor/three.module.js';
import {stream} from '../llaviucu/mammal-surface.js';

// Pass these through the library's own build pipeline. Its workers
// transform skeleton, skin, normals and eye sockets together. The two
// residents share the scale of the study rabbit but differ in proportions.
export function highlandShape(config,seed,variant){
  const o=config.overrides;
  if(config.species!=='rabbit'||variant!=='wild'||!o||o.warps)return o;
  const rand=stream(seed^0x23a8af);
  rand();
  return {
    ...o,
    earLen:(o.earLen??1)*(.91+.17*rand()),
    earWidth:(o.earWidth??1)*(1.+.18*rand()),
    warps:[
      {type:'legs',k:.908+.052*rand(),top:.077},
      {type:'length',k:.945+.06*rand(),z0:-.12,z1:.07},
      {type:'girth',k:1.05+.051*rand(),cy:.13,z0:-.136,z1:-.018,fade:.068},
      {type:'girth',k:.914+.051*rand(),cy:.092,z0:.021,z1:.069,fade:.034},
      {type:'scaleAbout',k:1.025+.044*rand(),c:[0,.219,.145],r0:.038,r1:.076},
    ],
  };
}

const rabbitCoat=`
if(mat<.5){
  vec3 pos=vRest;
  vec3 fleckPos=pos+uIndividual.xyz;
  float warm=.14+.48*uIndividual.y;
  float flank=smoothstep(.058,.102,pos.y)*(1.-smoothstep(.069,.105,pos.z));
  float back=smoothstep(.087,.176,pos.y)*(1.-smoothstep(.038,.102,pos.z));
  float head=smoothstep(.083,.102,pos.z)*(1.-smoothstep(.207,.226,pos.y));
  float guard=streak(pos+.013*uIndividual.xyz,Tr,1535.,3.);
  float coat=streak(pos+.02*uIndividual.yzw,Tr,508.,2.8);
  float cloud=vnoise(fleckPos*143.);
  float tips=smoothstep(.62,.77,.64*guard+.34*coat+.16*cloud);
  tips=mix(.22,tips,detailFade(530.));
  float moss=smoothstep(.27,.77,.48*cloud+.52*coat);
  float grey=lum(base);
  vec3 chestnut=mix(vec3(1.11,1.,.94),vec3(1.4,.99,.74),warm);
  vec3 wool=vec3(grey*.64+.014)*chestnut;
  wool*=mix(.56,1.18,moss);
  wool+=mix(vec3(.51,.45,.36),vec3(.52,.42,.31),warm)*tips*(1.-.68*head);
  base=mix(base,wool,max(head*.96,flank*.96));
  base*=1.-.12*back;
  // Continue the shoulder's dark guard hairs over the outside of
  // the folded forearm. Fade into pale, close fur at the fingers.
  vec3 elbow=(vec3(abs(pos.x),pos.yz)-vec3(.042,.048,.062))/vec3(.026,.055,.034);
  float arm=(1.-smoothstep(.64,1.13,length(elbow)));
  float fingers=(1.-smoothstep(.008,.025,pos.y)) * smoothstep(.043,.079,pos.z);
  float outer=smoothstep(.025,.045,abs(pos.x));
  vec3 tawny=vec3(.176,.112,.067)*(.49+1.02*coat)+tips*vec3(.30,.24,.18);
  base=mix(base,tawny,arm*(.34+.56*outer)*(1.-fingers));
  base*=1.-fingers*(.15+.28*(.58-guard));
  // Warm nape, freckled forehead and interrupted straw-coloured brow.
  vec3 off=vec3(abs(pos.x),pos.yz)-vec3(abs(uEyes[0].x),uEyes[0].yz);
  vec3 nape=(pos-vec3(0.,.201,.085))/vec3(.032,.035,.028);
  float rust=1.-smoothstep(.56,1.2,length(nape)+.26*(cloud-.5));
  base=mix(base,vec3(.235,.097,.048)*(.6+.92*guard),rust*.81);
  float cheek=1.-smoothstep(.007,.012,length(off));
  float brow=1.-smoothstep(.003,.016,length(off-vec3(.007,.007,.006)));
  brow*=smoothstep(.0002,.005,off.y+2.e-3*(guard-.5));
  base=mix(base,vec3(.58,.47,.32)*(.63+.7*guard),brow*.93);
  base*=1.-cheek*.27;
  // Sparse hair over the ear cup leaves a warm translucent-looking edge.
  vec3 ear=vec3(abs(pos.x),pos.yz)-earRoot;
  vec3 axis=normalize(earTip-earRoot);
  float height=length(earTip-earRoot);
  float v=dot(ear,axis)/height;
  float w=dot(ear,normalize(cross(axis,vec3(.78,0.,.62))))/height;
  float cup=smoothstep(.12,.28,v)*smoothstep(.16,.27,vTint.b);
  float stem=w-.023*sin(v*9.+sign(pos.x))-.013;
  float branch=abs(w)-.42*(v-.35-.13*sign(w));
  float width=.004+fwidth(stem);
  float vessel=(1.-smoothstep(.002,width,abs(stem)))+
      .68*(1.-smoothstep(.001,width,abs(branch)));
  float crease=exp(-72.*w*w-15.*(v-.33)*(v-.33));
  base*=1.-cup*crease*.37;
  base=mix(base,base*vec3(.82,.58,.5),cup*(.75+vessel*.24));
  base=mix(base,vec3(.12,.08,.06),cup*smoothstep(.08,.17,abs(w))*.76);
  float scut=1.-smoothstep(-.147,-.124,pos.z);
  base=mix(base,vec3(.101,.082,.066)*(.57+tips),scut*.95);
  surf.z=min(1.,surf.z+.1);
}`;

const bearCoat=`
if(mat<.5){
  float dark=1.-smoothstep(.016,.08,lum(base));
  base+=dark*vec3(.032,.029,.025);
  base*=1.+.16*surf.w;
  float locks=streak(vRest,Tr,66.,4.);
  if(vRest.z>.279){
    float hair=streak(vRest,Tr,455.,6.);
    float rough=(hair-.5)*.016+(locks-.5)*.023;
    float side=sign(vRest.x);
    float extent=mix(.016,.71,uIndividual.x*uIndividual.x);
    float asymmetry=side*(uIndividual.z-.5);
    float stripe=clamp(extent+.68*asymmetry,0.,1.);
    // Landmarks come from the visible eye and nostril of this individual.
    vec3 d=vec3(abs(vRest.x),vRest.yz)-vec3(abs(uEyes[0].x),uEyes[0].yz);
    float x=abs(vRest.x);
    vec3 nose=vec3(x,vRest.yz)-uTip;
    float face=smoothstep(-.105,-.017,d.z);
    float bridge=1.-smoothstep(.003,.017,x+.07*d.z+rough);
    float lens=length(vec2(d.x-.42*d.z,d.y*1.08));
    float ring=1.-smoothstep(.004,.021,abs(lens+rough-.045));
    float slash=smoothstep(.015,.034,d.y+.069*d.z+.9*rough);
    float cheekSpot=smoothstep(.032,.062,d.x-d.z*.54-.87*rough);
    float arch=.018+.035*uIndividual.y;
    float angle=d.y-arch+.25*x+.54*side*(x-.018)*(.5-uIndividual.w);
    angle+=.011*cos(x*82.+uIndividual.z*4. +.44*side);
    float reach=.037+.054*stripe+.025*uIndividual.y;
    float blaze=(1.-smoothstep(.002,.009+.008*stripe,abs(angle+.91*rough)))*(1.-smoothstep(reach-.018,reach+.022,x));
    float cheek=1.-smoothstep(.043,.095,length(vec3(x,nose.y+.01,nose.z*.82))+rough);
    float muzzle=smoothstep(-.037,.029,d.z)*(1.-smoothstep(.043,.078,x+rough));
    float gap=smoothstep(.008,.031,d.x+d.z*.27+rough)*smoothstep(-.018,.012,d.y*side);
    float forehead=bridge*smoothstep(-.047,.009,d.y)*(1.-smoothstep(arch,arch+.018,d.y));
    float arc=stripe*ring*max(slash,cheekSpot*.44)*(1.-gap*.87);
    float fleck=smoothstep(.19,.73,locks+rough*9.);
    float field=max(forehead*(.34+.61*uIndividual.x),max(arc,blaze*(.58+.42*fleck)));
    float spot=1.-smoothstep(.008,.044,abs(d.y+.061+side*.013+rough*1.8));
    spot*=1.-smoothstep(.05,.112,x);
    field=max(field,cheek*(.095+.28*uIndividual.y));
    field*=.76+.23*smoothstep(.23,.7,hair);
    field=max(field,spot*(.13+uIndividual.y*.42)*smoothstep(.017,.038,x));
    float mask=smoothstep(.11,.75,lum(base));
    vec3 ink=vec3(.031,.028,.026)*(.68+.84*locks);
    vec3 cream=mix(vec3(.52,.485,.409),vec3(.81,.66,.443),uIndividual.y);
    vec3 guard=mix(ink,cream,max(field,mask*stripe*.14));
    float grizzle=.09+(.42+.45*uIndividual.y)*smoothstep(.025,.088,d.z);
    guard=mix(guard,vec3(.23,.19,.15)*(.42+1.35*hair),muzzle*grizzle);
    guard*=.72+.55*hair;
    // Protect the dark eye aperture, nose, lower lip and throat.
    guard=mix(ink,guard,smoothstep(.023,.045,length(d)));
    float lip=smoothstep(.039,.065,-nose.y)*smoothstep(.018,.079,d.z);
    guard=mix(guard,ink,lip*.9);
    // Narrow or split the lower end of this bear's bib into tapered
    // streaks that follow the long hair over the sternum.
    float chest=smoothstep(.28,.37,vRest.z)*(1.-smoothstep(.55,.68,vRest.z));
    float low=1.-smoothstep(.445,.704,vRest.y);
    float taper=x+.019*side*(uIndividual.y-.5)+.041*low+rough*2.1;
    float split=.75*low*(1.-smoothstep(.005,.032,abs(vRest.x+.027*uIndividual.z+rough)));
    float black=max(smoothstep(.028+.025*uIndividual.z,.071+.04*uIndividual.y,taper),split);
    vec3 bib=mix(base,ink,black);
    bib=mix(bib,bib*cream*(.94+.54*uIndividual.y),mask*.4);
    base=mix(base,bib,chest*mask);
    base=mix(base,guard,face);
  }
  float lap=smoothstep(.2,.68,vRest.y)*(1.-smoothstep(.48,.69,vRest.z));
  base+=dark*vec3(.014,.019,.028)*locks;
  base*=1.+dark*lap*(locks-.46)*.79;
  surf.w=min(1.,surf.w+.25*dark);
}`;

// The medium rabbit has no nose material vertices at all. Shape two
// oblique slits over the moving cleft. Keep the fine muzzle hair short
// here and soften the old vertical stroke where the lip divides.
const rabbitNose=`
{
  vec3 tip=(vRest-uTip)*1000.;
  if(tip.z>-9.1){
    float x=abs(tip.x);
    float zone=smoothstep(-1.8,.3,tip.z)*(1.-smoothstep(3.8,6.2,length(vec2(x,(tip.y-1.)*1.23))));
    float z=tip.y-1.-.49*(x-3.);
    float opening=1.-smoothstep(.36,1.1,length(vec2(.39*(x-3.),z)));
    float centre=1.-smoothstep(.16,.85,x);
    opening=max(opening,centre*(1.-smoothstep(-2.,1.1,tip.y)));
    float edge=.14*exp(-1.8*(z+1.3)*(z+1.3));
    vec3 pad=vec3(.103,.064,.058)*(.7+.5*vnoise(vRest*2160.))+vec3(edge*.45);
    alb=mix(alb,mix(pad,vec3(.004,.002,.003),opening),zone);
    float cleft=1.-smoothstep(3.,6.,abs(tip.y+6.));
    alb+=vec3(.064,.047,.035)*cleft*smoothstep(.22,.86,x)*(1.-smoothstep(1.,2.,x))*smoothstep(-3.,-1.,tip.z);
    gRough=mix(gRough,.38,zone);
    occl=mix(occl,.82-.7*opening,zone);
  }
}`;

// The baked nostril's interior crosses several triangles classified as
// cream fur. Carry the leather around that lip, then shade the aperture.
const bearNose=`
{
  vec3 tip=(vRest-uTip)*100.;
  if(tip.z>-5.2){
    float x=abs(tip.x);
    float z=tip.y-.26-.38*(x-1.6);
    float slot=length(vec2((x-1.66)*.93,z*1.19));
    float edge=smoothstep(-1.3,-.12,tip.z)*(1.-smoothstep(.92,1.38,slot));
    float opening=1.-smoothstep(.57,.82,slot);
    float tint=.74+.53*uIndividual.w;
    vec3 leather=vec3(.094,.059,.052)*tint*(.79+.34*vnoise(vRest*930.));
    alb=mix(alb,leather,.41*float(mat>.5&&mat<1.5));
    alb=mix(alb,mix(leather,vec3(.003,.002,.002),opening),edge);
    occl=mix(occl,.82-.72*opening,edge);
    gF0*=1.-edge*opening;
  }
}`;

// The 3-D value noise inside the library's comb is evaluated twice
// per lock and over every layer of the coat. A tiny lattice gives
// the same cubic interpolation with hardware filtering in WebGL2.
let lattice;
export function furNoise(base){
  const side=40;
  if(!lattice){
    const random=stream(0x373ad7da);
    lattice=new Uint8Array(side**3);
    for(let i=0;i<lattice.length;i++)lattice[i]=random()*256;
  }
  const noise=new Data3DTexture(lattice,side,side,side);
  noise.format=RedFormat;
  noise.wrapS=noise.wrapT=noise.wrapR=RepeatWrapping;
  noise.minFilter=noise.magFilter=LinearFilter;
  noise.needsUpdate=true;
  base.addEventListener('dispose',()=>noise.dispose());
  return {noise,glsl:`
    uniform highp sampler3D uCombNoise;
    float vnoise(vec3 p) {
      vec3 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return texture(uCombNoise,(i+f+.5)/${side}.).r;
    }`};
}

export function highlandCoat(animal,seed){
  const rand=stream(seed^0x4f697361);
  rand();
  const marks=new Vector4(rand(),rand(),rand(),rand());
  const rabbit=animal.id==='rabbit';
  const {base,shells,fins}=animal.render.materials;
  const eyeLight=animal.render.eyeUniforms;
  eyeLight.uIrisMid.value.multiplyScalar(rabbit?1.49:1.68);
  eyeLight.uIrisHi.value.multiplyScalar(1.34);
  // Let the lids meet in a curved seam. The default aperture closes
  // at a point and retains a glossy black hemisphere under the paw.
  eyeLight.uLidColor.value.setRGB(...(rabbit?[.131,.106,.091]:[.025,.021,.019]));
  eyeLight.uLidMeet.value=.54;
  eyeLight.uLidHair.value=.94;
  eyeLight.uLidClump.value=1;
  eyeLight.uLidFur.value=1;
  eyeLight.uLidFill.value=.89;
  eyeLight.uLidFlat.value=.73;
  eyeLight.uLidSpec.value=.08;
  eyeLight.uLidSeam.value=rabbit?.00043:.00065;
  for(const eye of animal.render.eyes){
    eye.material.defines.LID_ARC=1;
    if(rabbit){
      eye.userData.scale*=1.056;
      const own=eye.userData.own;
      own.uLensR.value=.00847;
      own.uLensD.value=.00291;
      own.uLidTravel.value=2*(own.uLensR.value-own.uLensD.value);
    }
  }
  const tip=new Vector3(...animal.render.skeleton.joints.nose);
  const field=furNoise(base);
  for(const m of [base,shells,fins]){
    // These recipes use a single comb plane. The library also supports
    // two blended planes. Omit the second strand search on this profile.
    if(m===shells&&animal.render.uniforms.uStrandBlend.value===0){
      m.fragmentShader=m.fragmentShader.replace('if (uStrandBlend > 0.0)', 'if (false)');
    }
    m.uniforms.uCombNoise={value:field.noise};
    m.fragmentShader=m.fragmentShader.replace(/float vnoise\(vec3 p\) \{[^}]+}/,field.glsl);
    m.uniforms.uIndividual={value:marks};
    m.uniforms.uTip={value:tip};
    if(rabbit&&m===base){
      // At this scale the rim triangles are almost 1 mm wide. Warm
      // the skin around the lid when it shuts and lose the wet glint.
      m.uniforms.uEyeClosed=eyeLight.uBlink;
      m.fragmentShader='uniform float uEyeClosed;\n'+m.fragmentShader.replace(
        'if (painted > 0.5) { alb = eyeAlb;',`
        vec3 side=vec3(abs(vRest.x),vRest.yz)-vec3(abs(uEyes[0].x),uEyes[0].yz);
        float lid=1.-smoothstep(.011,.017,length(side));
        float hair=streak(vRest,Tr,1440.,4.);
        float k=lid*(.27+.73*uEyeClosed);
        alb=mix(alb,vec3(.139,.101,.082)*(.52+hair*.85),k);
        gRough+=k*.56;
        gF0*=1.-k;
        occl=mix(occl,.91,k);
        if (painted > 0.5) { alb = eyeAlb;`);
    }
    m.fragmentShader=m.fragmentShader.replace('gN = N; gNc =',(rabbit?rabbitNose:bearNose)+'\n  gN = N; gNc =');
    m.fragmentShader='uniform vec4 uIndividual; uniform vec3 uTip;\n'+m.fragmentShader;
  }
  return rabbit?rabbitCoat:bearCoat;
}
