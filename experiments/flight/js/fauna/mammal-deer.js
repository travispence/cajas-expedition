// Bind-space Cajas markings for the white-tailed deer. Each skin and
// each fur layer uses the same coordinates, including the moving jaw.
import {stream} from '../llaviucu/mammal-surface.js';
import {furNoise} from './mammal-highlands.js';
import {Vector3,Vector4} from '../../vendor/three.module.js';

const muzzleBand=`
  if(mat<.5){
    vec3 delta=(vRest-uDeerTip)/uDeerSize;
    float back=dot(delta.yz,vec2(.766,-.643));
    float low=dot(delta.yz,vec2(-.643,-.766));
    float extent=length(delta);
    float field=(1.-smoothstep(.059,.087,extent))*(1.-smoothstep(.024,.036,low));
    float flank=smoothstep(.004,.025,abs(delta.x));
    float edge=streak(delta,Tr,883.,2.9);
    float arch=smoothstep(-.033,.001,low);
    float bend=.028+.009*flank+.004*arch+.002*sin(245.*delta.x+85.*low+6.*uHerd.w);
    float rim=1.-smoothstep(.002,.008+.011*flank,abs(back-bend+jitS+.005*(edge-.5)));
    spot*=1.-field;
    base*=1.-field*.28;
    base=mix(base,vec3(.619,.51,.39)*(.69+.59*edge),rim*(.07+.43*flank+.32*arch)*field);
    // The fawn's back is mottled. Keep the library's unique seed,
    // losing some marks into the darker quarters and shoulder.
    float side=vRest.z/uHerd.x;
    float calf=uHerd.y*smoothstep(.62,.75,vRest.y/uHerd.x)*(1.-smoothstep(.19,.33,side));
    float wear=vnoise(vRest*78.+uHerd.w);
    spot*=1.-calf*(.64-.37*wear);
    // The paper-white inner stripe on the forelegs survived into
    // the distance even after the narrow outer leg vanished.
    float stockings=1.-smoothstep(.34,.63,vRest.y/uHerd.x);
    spot*=1.-.79*stockings;
    // White in the ear follows the cup and its long, darker rim.
    vec3 ear=vec3(abs(vRest.x),vRest.yz)-uEarRoot;
    vec3 axis=normalize(uEarTip-uEarRoot);
    float hEar=dot(ear,axis)/length(uEarTip-uEarRoot);
    float uEar=dot(ear,normalize(cross(axis,vec3(.28,0.,1.))))/uDeerSize;
    float cup=smoothstep(.1,.31,hEar)*(1.-smoothstep(.045,.071,length(cross(ear,axis))/uDeerSize));
    float vein=.41+.14*sin(234.*uEar+hEar*2.)+.44*(edge-.5);
    float halo=smoothstep(.015,.033,abs(uEar));
    spot*=1.-cup*clamp(vein+.48*halo,.16,.97);
  }`;

// The baked material ID jumps from coat to wet mouth across coarse
// triangles. Carry one continuous lip colour over both moving surfaces
// in head coordinates. Keep the white band, chin and darker corners.
const deerLip=`
  vec3 muzzle=(vRest-uDeerTip)/uDeerSize;
  if (dot(muzzle,muzzle)<.011) {
    float low=dot(muzzle.yz,vec2(-.643,-.766));
    float back=dot(muzzle.yz,vec2(.766,-.643));
    float chin=smoothstep(.017,.029,low)*(1.-smoothstep(.060,.087,back));
    float whorl=1.-smoothstep(.002,.012,abs(back-.047));
    float line=low-.038+.008*smoothstep(.026,.074,back);
    float corner=1.-smoothstep(.025,.056,back);
    float seam=(1.-smoothstep(.0006,.0036,abs(line)))*(.49+.51*corner);
    vec3 jaw=mix(vec3(.20,.127,.079),vec3(.59,.5,.4),smoothstep(.022,.041,low));
    jaw*=1.-.53*whorl*smoothstep(.03,.041,low);
    jaw=mix(jaw,vec3(.034,.018,.013),seam);
    alb=mix(alb,jaw,chin*.84);
    gF0*=1.-.73*chin;
    gCoat*=1.-chin;
    // Suppress the sky reflection inside the nostril, including
    // the little triangles between bare leather and the dark rim.
    vec2 lip=vec2(abs(muzzle.x)-.014+.36*(low-.005),low-.005);
    float interior=(1.-smoothstep(.68,1.38,length(lip/vec2(.0068,.011))))
        * (1.-smoothstep(.003,.011,back));
    // Waxy, pebbled nose pad with a softer highlight. Leave the
    // deep opening alone and draw the central notch into the lip.
    float pad=(1.-smoothstep(.016,.026,back))*(1.-smoothstep(.019,.032,low));
    vec3 pores=muzzle*655.;
    float grain=vnoise(pores);
    float notch=(1.-smoothstep(.0005,.0029,abs(muzzle.x)))*smoothstep(.004,.018,low);
    alb*=1.+pad*(.84*(grain-.53)-.56*notch);
    vec2 bump=vec2(vnoise(pores+.31),vnoise(pores-.28))-.5;
    N=normalize(N+.27*(bump.x*Tb+bump.y*Bw)*pad*detailFade(720.));
    gRough=mix(gRough,.36+.24*(grain-.5),pad);
    gF0*=1.-pad*.24;
    gCoat*=1.-pad*.58;
    alb=mix(alb,vec3(.006,.004,.003),interior);
    gF0*=1.-interior;
    aoAmb*=1.-.83*interior;
    gRough=mix(gRough,.74,interior);
  }`;

const coat=`
  // Grey veil over the warm undercoat, longer guard hairs around
  // the withers, a broken pale eye arc and dark tear channel.
  if(mat<.5){
    vec3 p=vRest/uHerd.x;
    float calf=uHerd.y, buck=uHerd.z;
    float grey=lum(base);
    float grain=streak(p+uHerd.w,Tr,691.,4.8);
    float lock=streak(p,Tr,178.,3.7);
    float wool=vnoise(p*26.+uHerd.w);
    float tip=smoothstep(.59,.79,.54*grain+.31*lock+.15*wool);
    tip=mix(.16,tip,detailFade(308.));
    float body=smoothstep(.26,.51,p.y);
    float back=smoothstep(.65,.9,p.y)*(1.-smoothstep(.19,.45,p.z));
    float hair=.66+.47*lock+.21*grain;
    vec3 sable=mix(base,vec3(grey*.94,grey*.92,grey*.9),.37+.14*uHerd.w-.21*calf);
    base=sable*hair*(1.-.18*back);
    base+=mix(vec3(.167,.141,.119),vec3(.24,.159,.083),calf)*tip*body;
    // A lighter, rather coarse throat and a warmer lower leg.
    vec3 g=(vRest-vec3(0.,uEarRoot.yz))/uDeerSize;
    float gorge=length((g-vec3(0.,-.205,-.039))/vec3(.079,.163,.101));
    float bib=1.-smoothstep(.32,1.28,gorge+.36*(lock-.5));
    base=mix(base,vec3(.415,.365,.30)*hair,bib*.82);
    float leg=1.-smoothstep(.36,.6,p.y);
    base*=1.-.2*leg;
    surf.z=min(1.,surf.z+.19);

    vec3 d=(vec3(abs(vRest.x),vRest.yz)-vec3(abs(uEyes[0].x),uEyes[0].yz))/uDeerSize;
    float bridge=dot(d.yz,vec2(-.766,.643));
    float high=dot(d.yz,vec2(.643,.766));
    float lid=length(vec2(bridge,high*1.36));
    float duct=length(vec2((bridge-.033)/.014,(high+.01)/.007));
    base=mix(base,vec3(.134,.098,.073)*hair,.72*(1.-smoothstep(.44,1.36,duct)));
    float side=smoothstep(.013,.042,abs(vRest.x)/uDeerSize);
    float brow=smoothstep(.013,.022,lid)*(1.-smoothstep(.024,.047,lid+.012*(lock-.5)));
    base=mix(base,vec3(.48,.395,.30)*hair,brow*side*(.86-.16*buck));
    float recess=1.-smoothstep(.012,.027,lid);
    base*=1.-.42*side*recess;
    vec3 pad=(vRest-uDeerTip)/uDeerSize;
    float low=dot(pad.yz,vec2(-.643,-.766));
    float ash=1.-smoothstep(.018,.058,abs(low));
    ash*=smoothstep(.027,.098,bridge)*(1.-smoothstep(.144,.22,bridge));
    base=mix(base,vec3(.147,.128,.108)*hair+.16*tip,ash*(.61+.24*buck));
    float forehead=length((d-vec3(-.05,.026,.022))/vec3(.05,.043,.059));
    base*=1.-(.27+.26*buck)*(1.-smoothstep(.38,1.12,forehead));

    // Sparse golden hair on the inner ridges. Dark shell at the tip.
    vec3 ear=vec3(abs(vRest.x),vRest.yz)-uEarRoot;
    vec3 along=normalize(uEarTip-uEarRoot);
    float t=dot(ear,along)/length(uEarTip-uEarRoot);
    float u=dot(ear,normalize(cross(along,vec3(.28,0.,1.))))/uDeerSize;
    float cup=smoothstep(.17,.41,t)*(1.-smoothstep(.047,.07,length(cross(ear,along))/uDeerSize));

    float seam=smoothstep(.017,.032,abs(u-.003*sin(7.*t)));
    float edge=max(seam,smoothstep(.81,1.,t));
    vec3 hairline=vec3(.117,.093,.071)*(.67+lock);
    base=mix(base,hairline,cup*edge*.82);
    base+=cup*(1.-edge)*tip*vec3(.25,.25,.21);
  }`;

export function deerCoat({render,params},seed){
  const {base,shells,fins}=render.materials;
  const {nose,earBaseL,earTipL}=render.skeleton.joints;
  const root=new Vector3(...earBaseL),top=new Vector3(...earTipL);
  const tip=new Vector3(...nose);
  const rand=stream(seed^0x6170af);
  rand();
  const herd=new Vector4(params.size,Number(params.age==='juvenile'),Number(params.sex==='male'),rand());
  const field=furNoise(base);
  const lids=render.eyeUniforms;
  lids.uIrisMid.value.multiplyScalar(1.91);
  lids.uIrisHi.value.multiplyScalar(1.68);
  lids.uLidColor.value.setRGB(.103,.074,.052);
  lids.uLidHair.value=.94;
  lids.uLidFill.value=.89;
  lids.uLidClump.value=.9;
  lids.uLidFur.value=1;
  lids.uLidSeam.value=.00064;
  lids.uLidFlat.value=.72;
  lids.uLidSpec.value=.13;
  for(const eye of render.eyes)eye.material.defines.LID_ARC=1;
  for(const m of [base,shells,fins]){
    m.uniforms.uEarRoot={value:root};
    m.uniforms.uEarTip={value:top};
    m.uniforms.uHerd={value:herd};
    m.uniforms.uCombNoise={value:field.noise};
    m.fragmentShader=m.fragmentShader.replace(/float vnoise\(vec3 p\) \{[^}]+}/,field.glsl);
    m.uniforms.uDeerTip={value:tip};
    m.uniforms.uDeerSize={value:tip.distanceTo(render.eyes[0].userData.c)/.197};
    m.uniforms.uNoseMarks.value=1;
    m.fragmentShader='uniform vec4 uHerd; uniform vec3 uDeerTip,uEarRoot,uEarTip; uniform float uDeerSize;\n'+m.fragmentShader
      .replace('vec3 alb = mix(base, vPat.rgb, spot);',muzzleBand+'\n  vec3 alb = mix(base, vPat.rgb, spot);')
      .replace('alb = mix(alb, uMarkColor, mark);',
        `vec3 gland=(vec3(abs(vRest.x),vRest.yz)-vec3(abs(uEyes[0].x),uEyes[0].yz))/uDeerSize;
         float duct=1.-smoothstep(.007,.022,length(gland-vec3(-.006,-.032,.014)));
         alb=mix(alb,mix(uMarkColor,vec3(.078,.053,.036),duct*.84),mark);`)
      .replace('gN = N; gNc =',deerLip+'\n  gN = N; gNc =');
  }
  return coat;
}

// Find real skin vertices on each whisker pad. The fawn's nasal
// bridge has different proportions, so a scaled adult arc floats.
export function vibrissae(animal,part,rand){
  const {geometry,skeleton,eyes}=animal.render;
  const {position:p,aTint}=geometry.attributes;
  const nose=new Vector3(...skeleton.joints.nose);
  const scale=nose.distanceTo(eyes[0].userData.c)/.197;
  const pads=[[],[]],delta=new Vector3();
  for(let i=0;i<p.count;i++){
    if(aTint.getW(i)>.5)continue;
    delta.fromBufferAttribute(p,i).sub(nose).divideScalar(scale);
    const back=.766*delta.y-.643*delta.z,low=-.643*delta.y-.766*delta.z;
    if(back<.021||back>.043||low<-.002||low>.029||Math.abs(delta.x)<.019)continue;
    pads[delta.x<0?0:1].push(i);
  }
  for(const pad of pads){
    const count=Math.min(18,pad.length);
    for(let k=0;k<count;k++){
      const i=pad[Math.floor(k*pad.length/count)];
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const side=Math.sign(x),tint=rand()<.45?0xecd5aa:0x4b382b;
      const length=(.017+.022*rand())*scale;
      const f=(k+rand())/count,width=(.00014+.00018*rand())*scale;
      const arc=t=>{
        const w=width*(1-.86*t);
        return [x+side*(length*t-.001*scale),y+length*t*(.29-.97*f-.19*t),
          z+length*(.38-.85*f)*t*t,w,w,tint];
      };
      part.sweep([arc(0),arc(.34),arc(.72),arc(1)],3);
    }
  }
}
