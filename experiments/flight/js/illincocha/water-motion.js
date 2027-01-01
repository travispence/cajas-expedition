import {Camera,Color,DoubleSide,InstancedMesh,Matrix4,Mesh,PlaneGeometry,RepeatWrapping,LinearMipmapLinearFilter,
  Scene,ShaderMaterial,WebGLRenderTarget} from '../../vendor/three.module.js';
import {windGLSL} from '../landscape-weather.js';
import {lakeDisturbances,ringGLSL,gravityGLSL} from '../hydrology/surface.js';
import {bedShapeGLSL} from './milfoil.js';

// A low, continuous layer under the individually modelled stems. Print
// the existing watermilfoil from above into one wrapping tile. Project
// the different leaf heights, stem tones and whorls from the real mesh,
// so the moving midground keeps the same forms as the optical view.
// This texture never creates extra plants or new journal targets.
// The lake already fills 16 fragment texture units. Its gravel sample
// uses RGB only. Copy that mineral to a local tile with the aquatic
// silhouette in alpha. Keep the source stone for terrain and streams.
export function bedLace(renderer,shapes,stone){
  const scene=new Scene(),camera=new Camera(),basis=new Matrix4(),span=.64;
  const sheet=new WebGLRenderTarget(stone.image.width,stone.image.height,{
    wrapS:RepeatWrapping,wrapT:RepeatWrapping,anisotropy:4,
    minFilter:LinearMipmapLinearFilter,generateMipmaps:true,
  });
  sheet.texture.name='Illincocha · submerged whorls';
  const ink=new ShaderMaterial({
    vertexColors:true,side:DoubleSide,uniforms:{mineral:{value:stone}},
    vertexShader:`
      varying float whorl;
      varying vec2 gravel;
      void main(){
        #ifdef USE_INSTANCING
          vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
          whorl=clamp(.54+9.*p.y+.66*color.g,0.,1.);
          gl_Position=vec4(p.xz*(2./${span}),-p.y*12.,1.);
        #else
          whorl=0.;
          gl_Position=vec4(position.xy,.99,1.);
        #endif
        gravel=gl_Position.xy*.5+.5;
      }`,
    fragmentShader:`
      uniform sampler2D mineral;
      varying float whorl;
      varying vec2 gravel;
      void main(){gl_FragColor=vec4(textureLod(mineral,gravel,0.).rgb,whorl);}
    `,
  });
  const background=new Mesh(new PlaneGeometry(2,2),ink);
  background.frustumCulled=false;
  scene.add(background);
  for(let i=0;i<shapes.length;i++){
    const mesh=new InstancedMesh(shapes[i],ink,4*Math.ceil(24/shapes.length));
    mesh.frustumCulled=false;
    mesh.count=0;
    for(let j=i;j<24;j+=shapes.length){
      const a=j*2.39996,size=.82+.33*Math.sin(3.73*j)**2;
      const x=Math.sin(j*17.718)*.46,z=Math.cos(j*8.873)*.49;
      const c=Math.cos(a)*size,s=Math.sin(a)*size;
      // Include a bounding radius at the edges to make the print tile.
      for(let k=-1;k<=1;k++)for(let l=-1;l<=1;l++){
        if(Math.max(Math.abs(x+k),Math.abs(z+l))>.82)continue;
        basis.set(c,0,-s,(x+k)*span,0,1,0,0,s,0,c,(z+l)*span,0,0,0,1);
        mesh.setMatrixAt(mesh.count++,basis);
      }
    }
    scene.add(mesh);
  }
  const target=renderer.getRenderTarget(),clear=renderer.getClearColor(new Color());
  const alpha=renderer.getClearAlpha();
  try{
    renderer.setRenderTarget(sheet);
    renderer.setClearColor(0,0);
    if(!renderer.autoClear)renderer.clear();
    renderer.render(scene,camera);
  }catch(e){
    sheet.dispose();throw e;
  }finally{
    renderer.setRenderTarget(target);
    renderer.setClearColor(clear,alpha);
    for(const mesh of scene.children)if(mesh.isInstancedMesh)mesh.dispose();
    background.geometry.dispose();
    ink.dispose();
  }
  return sheet;
}

// Use the lake's clock and its live impacts. The isolated botanical
// exercises also run with an unlit stand and no lake surface.
export function bedUniforms(lake,motion){
  const rings=lake?.uRings?lake:lakeDisturbances().uniforms;
  return {uBedTime:lake?.uTime??{value:0},uBedMotion:motion??{value:1},
    uWindGain:lake?.uWindGain??{value:1},uRings:rings.uRings,uRingCount:rings.uRingCount};
}

// A sprig and its contact sheet both go through this transform *before*
// reflection or refraction. Work on offsets in the small plant frame to
// keep the last tenths of a millimetre at the lake's world elevation.
export const bedMotionGLSL=windGLSL+ringGLSL+gravityGLSL+bedShapeGLSL+`
  uniform float uBedTime,uBedMotion;
  vec3 waterFlex(vec3 p,mat4 frame){
    if(uBedMotion<.5)return p;
    vec2 anchor=frame[3].xz;
    vec2 dr=anchor-cameraPosition.xz;
    if(dot(dr,dr)>34.*34.)return p;
    vec3 offset=mat3(frame)*p;
    vec2 q=anchor+offset.xz;
    vec2 along=windFrame(anchor),local=windFrame(offset.xz);
    float t=uBedTime;
    float lee=matShelter(bedDensity(anchor),bedDensity(anchor-1.42*downwind));
    float gust=windGust(anchor,t-.16);
    float exposure=(1.-.53*lee)*(1.-smoothstep(22.,34.,length(dr)));
    // The contact sheet bends at the same crest as the rooted stem.
    vec2 at=along+local;
    vec2 phase=wavePhase(at,t,waveTurns(at,t));
    float freeStem=smoothstep(-.013,0.,p.y);
    float tip=smoothstep(.002,.035,p.y);
    float lag=.48*(1.-freeStem)+.17*tip;
    float roll=sin(phase.x+lag);
    float sway=sin(phase.y+lag);
    vec2 drift=downwind*(.58*gust+.41*roll+.27*sway)+acrossWind*(.37*sway-.18*roll);
    vec2 shift=drift*exposure*(.00084+.00114*tip);
    // A real pulse can still cross sheltered water. It only bends a
    // shoot where the existing packet arrives. Never create a new ring.
    if(uRingCount>0)shift+=surfaceRings(q)*(.011+.009*tip)*(1.-.45*lee);
    vec2 x=frame[0].xz,z=frame[2].xz;
    p.xz+=vec2(dot(shift,x),dot(shift,z))*freeStem/max(.00001,dot(x,x));
    p.y-=tip*(.00018*exposure*(1.+roll)+.09*length(shift));
    return p;
  }
`;

export function bendSprigs(material,uniforms){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'-aquatic';
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=bedMotionGLSL+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        transformed=waterFlex(transformed,modelMatrix*instanceMatrix);
      #else
        transformed=waterFlex(transformed,modelMatrix);
      #endif
    `);
  };
  return material;
}
