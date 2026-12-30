import * as T from '../../../vendor/three.module.js';
import {drawFish} from '../fish.js';

// Wrap the field guide's own trout illustration around a tapered body.
// The section centres follow the lateral line. Fins have separate roots,
// including the small adipose fin, and the caudal fin has a shallow fork.
function troutBody() {
  const pos=[],uv=[],index=[],fins=[];
  const add=(x,y,t,fin=0) => {
    pos.push(x,y,.39-t);
    uv.push((12+1000*t)/1024,.5+y*1000/416);
    fins.push(fin);
    return fins.length-1;
  };
  const sections=[
    [0,.005,.009], [.031,.026,.032], [.09,.041,.061],
    [.15,.048,.082], [.25,.058,.101], [.35,.061,.105],
    [.46,.056,.097], [.56,.049,.079], [.67,.035,.052],
    [.75,.023,.036], [.806,.012,.029], [.835,.002,.014],
  ];
  const n=24;
  for (const [t,w,h] of sections) {
    for(let j=0;j<n;j++) {
      const a=j*2*Math.PI/n;
      const i=add(Math.cos(a)*w,Math.sin(a)*h,t);
      if(t>0){
        const k=j===n-1?i-n+1:i+1;
        index.push(i-n,i,k, i-n,k,k-n);
      }
    }
  }
  function fin(points,side=0) {
    const base=fins.length;
    points.forEach(([t,y,x=0],i)=>{
      const edge=side && i>0 && i<points.length-1;
      add(x*side,y,t,edge?side:0);
      if(i>=2)index.push(base,base+i-1,base+i);
    });
  }
  fin([[.353,.08],[.403,.173],[.453,.172],[.544,.122],[.553,.063]]);
  fin([[.694,.03],[.722,.08],[.745,.072],[.76,.034]]);
  fin([[.623,-.038],[.666,-.105],[.741,-.118],[.70,-.035]]);
  fin([[.78,.025],[.982,.096],[.953,0],[.989,-.097],[.78,-.026]]);
  for(const side of [1,-1]){
    fin([[.195,-.02,.04],[.26,-.085,.135],[.355,-.087,.118],[.30,-.05,.044]],side);
    fin([[.39,-.068,.018],[.436,-.145,.068],[.516,-.094,.063],[.485,-.068,.018]],side);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('fin',new T.Float32BufferAttribute(fins,1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function paint(kind) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=416;
  const c=canvas.getContext('2d');
  drawFish(c,kind,512,208,1000,0);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

// Travelling wave, centre-of-mass correction, bend derivative and paired
// fin motion adapted from River Morning src/fish/FishMaterial.ts, MIT.
// Copyright (c) 2026 Prasenjit, see vendor/river-morning/LICENSE.txt.
const vertexShader=`
  uniform vec4 motion;
  uniform float water,clock,held;
  attribute float fin;
  varying vec2 skin;
  varying vec3 vN,point;
  varying float depth;
  float envelope(float s){return s*(s*1.3-.45)+.15;}
  void main(){
    float s=clamp(.39-position.z,0.,1.);
    float k=6.2831853/.95, a=s*k-motion.x, ds=s-.39;
    float side=motion.y*(envelope(s)*sin(a)-envelope(.39)*sin(.39*k-motion.x))+motion.z*ds*ds;
    float slope=motion.y*((2.6*s-.45)*sin(a)+envelope(s)*k*cos(a))+motion.z*ds*2.;
    vec3 p=position+vec3(side,.016*abs(fin)*sin(motion.w+fin*.6),0.);
    p.y-=held*ds*ds*.123;
    vN=normalize(normalMatrix*vec3(normal.xy, normal.z+normal.x*slope));
    skin=uv;
    point=(modelMatrix*vec4(p,1.)).xyz;
    depth=max(0.,water-point.y);
    vec3 apparent=point;
    if(depth>0.){
      // At an opaque lake, draw each submerged vertex where its refracted
      // ray meets the surface. Reeds in front still win the depth test.
      vec3 eye=normalize(cameraPosition-point);
      vec3 beam=refract(-eye,vec3(0.,1.,0.),.751);
      apparent.xz-=beam.xz*depth/max(.55,-beam.y);
      apparent.y=water+.028;
      float wave=sin(14.*point.x+3.*clock)+sin(20.*point.z-4.1*clock);
      apparent.xz+=vec2(.008,.015)*wave*min(depth*4.,1.);
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(apparent,1.);
  }`;
const fragmentShader=`
  uniform sampler2D coat;
  uniform float clock,light,held;
  varying vec2 skin;
  varying vec3 vN,point;
  varying float depth;
  void main(){
    vec4 pic=texture2D(coat,skin);
    vec3 N=normalize(vN);
    if(!gl_FrontFacing)N=-N;
    vec3 L=normalize(vec3(-.5,.74,.38));
    vec3 albedo=mix(vec3(.095,.112,.055),pic.rgb,smoothstep(.08,.65,pic.a));
    float gloss=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),32.);
    vec3 color=albedo*(.60+.64*max(0.,dot(N,L)))+vec3(.16,.15,.10)*gloss;
    float band=sin(12.*point.x+clock)+cos(8.*point.z-clock*.6);
    float lens=pow(1.-min(1.,abs(band)*.94),5.);
    vec3 attenuation=exp(-depth*vec3(2.12,.99,.82));
    color=mix(vec3(.012,.041,.037),color*(.89+lens*.48),attenuation);
    color*=mix(.52,1.,light);
    gl_FragColor=vec4(color,mix(1.,.69,clamp(depth,0.,1.)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function troutMeshes(group,game,light) {
  const shape=troutBody(), coats={rainbow:paint('rainbow'),brown:paint('brown')};
  const clock={value:0};
  const fish=game.school.fish.map(f=>{
    const uniforms={motion:{value:new T.Vector4()},clock,light:{value:light},
      held:{value:0},water:{value:game.pool.level},coat:{value:coats[f.sp.id]}};
    const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
      side:T.DoubleSide,transparent:true,depthWrite:true,forceSinglePass:true});
    const mesh=new T.Mesh(shape,material);
    mesh.name=f.sp.name;
    mesh.frustumCulled=false;
    mesh.renderOrder=23;
    group.add(mesh);
    return mesh;
  });
  return {
    update(s,hand) {
      clock.value=game.reduced?0:game.school.time;
      fish.forEach((m,i)=>{
        const f=game.school.fish[i], u=m.material.uniforms;
        const held=f.state==='held'||(i===s.fishId && s.lift>0);
        const amp=game.reduced?.2:1;
        u.motion.value.set(f.phase,amp*f.amp,amp*f.bend,f.finPhase);
        u.held.value=held?1:0;
        m.position.copy(held?hand:f.pos);
        m.rotation.set(held?-.022:-f.pitch,held?-1.58:f.yaw,held?-.12:f.roll,'YXZ');
        // A slight enlargement keeps the flanks readable against glints.
        m.scale.setScalar(f.length*(held?1:1.43));
        m.renderOrder=held?30:23;
      });
    },
    dispose(){for(const t of Object.values(coats))t.dispose();}
  };
}
