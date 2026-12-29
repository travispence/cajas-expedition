// Tissue coordinates come from the same swept grids as the blades
// and petal lobes. The maps travel with their organ through a bend.
// Keep closed rings welded. Interpolating the cosine and sine of the
// angle avoids a dropped stitch along the join of a tubular corolla.
import {Uint16BufferAttribute} from '../vendor/three.module.js';

export function leafCoordinates(geometry,runs=geometry.userData.surfacesAt){
  if(!runs?.length)return geometry;
  const count=geometry.attributes.position.count;
  const data=new Uint16Array(count*4);
  let previous=0;
  for(const [first,width,rows,kind,path,pointed] of runs){
    const height=width?rows:rows.length;
    const end=first+(width?width*height:rows.reduce((a,b)=>a+b,0));
    if(first<previous||end>count||height<2||kind<1||kind>8)throw Error('Invalid optical surface');
    previous=end;
    const seed=((Math.imul(first+23,2654435761)>>>0)/4294967296);
    // Woody rings reserve the fractional channel for the length of
    // the parent axis in metres. All other tissues retain their seed.
    const reach=path?.at(-1)||0;
    // Four high bits identify a tissue. Twelve remain for the seed or grain length.
    const code=Math.round((kind+(kind===7?Math.min(.98,.024+reach*.31):.13+.74*seed))*4096);
    let k=first*4;
    for(let y=0;y<height;y++){
      const columns=width||rows[y],h=Math.round(65535*(reach?path[y]/reach:y/(height-1)));
      for(let x=0;x<columns;x++){
        const u=columns===1?.5:x/(columns-(width||pointed?1:0));
        data[k++]=Math.round(65535*(kind===5||kind===7?.5+.5*Math.cos(6.283185307*u):u));
        data[k++]=Math.round(65535*(kind===5||kind===7?.5+.5*Math.sin(6.283185307*u):seed));
        data[k++]=h;data[k++]=code;
      }
    }
  }
  geometry.setAttribute('lamina',new Uint16BufferAttribute(data,4,true));
  return geometry;
}

export const bladeNoiseGLSL=`
float bladeSeed(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float laminaNoise(vec2 p) {
  vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(bladeSeed(a),bladeSeed(a+vec2(1,0)),f.x),
    mix(bladeSeed(a+vec2(0,1)),bladeSeed(a+1.),f.x),f.y);
}
float twigLine(float d,float radius,float footprint) {
  float w=max(.0001,footprint*.62);
  return (1.-smoothstep(max(0.,radius-w),radius+w,d))*min(1.,1.8*radius/w);
}
`;

const surface=bladeNoiseGLSL+`
varying vec4 vLamina;
uniform float uCuticleWet;
`;

const pigment=`
float bladeType=floor(vLamina.w);
float glistening=0., dewBead=0., translucence=0., dewGlint=0.;
if(bladeType>.5){
  bool flower=bladeType==4.||bladeType==5.;
  bool twig=bladeType==7.;
  float seed=fract(vLamina.w);
  vec2 across=vLamina.xy*2.-1.;
  float x=across.x,t=vLamina.z;
  float u=abs(x);
  float du=length(fwidth(across)),dt=fwidth(t);
  float visible=1.-smoothstep(.034,.14,max(du*.45,dt));
  // Ripple at two scales. At grazing angles the footprint filter
  // removes engraving before it aliases across the margin.
  vec2 uv=vec2(x,t);
  vec2 tissue=bladeType==5.?across*4.2+vec2(2.4*t,-3.1*t):uv*vec2(3.2,11.);
  tissue+=vec2(seed*117.,seed*75.);
  float patina=laminaNoise(tissue);
  float fine=laminaNoise(6.17*tissue);
  float crest=.0;
  if(twig){
    // Long fibres split around the swelling of a young cane. The same
    // two angular coordinates work across the seam of a bent shoot.
    float span=max(.48,(seed-.024)*27.);
    float s=t*span;
    vec2 along=across*vec2(4.7,5.6)+vec2(.54,-1.65)*s+vec2(seed*27.);
    float wave=laminaNoise(along*.51);
    float grain=laminaNoise(along*vec2(2.,1.8)+vec2(1.72*s,wave-.31*s));
    float mark=laminaNoise(across*6.1+vec2(s*31.,-s*8.));
    float relief=.52*(wave-.5)+.46*(grain-.5);
    float show=1.-smoothstep(.043,.19,max(du,dt*span));
    float slit=smoothstep(.54,.7,wave)*smoothstep(.46,.87,grain);
    float pore=smoothstep(.81,.938,mark)*smoothstep(.24,.71,wave);
    diffuseColor.rgb*=vec3(1.)+show*(vec3(relief)-vec3(.26,.33,.24)*slit);
    diffuseColor.rgb+=show*.143*pore*vec3(.74,.61,.47);
  }else if(!flower){
    float mid=twigLine(u,.032-.02*t,du);
    float rim=smoothstep(.9,.99,u);
    float outer=(1.-smoothstep(.78,1.,u))*smoothstep(.01,.09,u);
    if(bladeType==6.||bladeType==8.){
      // Melastome blades carry a pair of submarginal main veins.
      float edge=abs(u-(.69-.24*pow(abs(2.*t-1.),3.)));
      float shortRibs=abs(fract(t*11.-.56*u+.09*patina)-.5);
      crest=.91*twigLine(edge,.031,du+dt)+.28*twigLine(shortRibs,.031,11.*dt+du)*outer;
    }else if(bladeType==1.){
      float ribs=5.+floor(4.*seed);
      float where=t*ribs-u*(.73+.64*t)-.38*u*u+.056*(patina-.5)+.066*sin(8.*t)+.16*step(0.,x);
      float lines=abs(fract(where+.5)-.5);
      float veins=twigLine(lines,.027*(1.-.5*u),dt*ribs+du);
      float lace=abs(fract(u*8.-where*1.75+fine*.21)-.5);
      crest=veins*outer+.4*twigLine(lace,.048,du*8.+dt*ribs)*outer;
    }else{
      float lines=abs(fract(x*5.4+.12*sin(4.*t)*x+.034*fine)-.5);
      crest=twigLine(lines,.083,du*5.4)*.67;
    }
    float vein=visible*(mid*.41+crest*.32+rim*.10);
    diffuseColor.rgb*=1.+visible*(.28*(patina-.5)+.12*(fine-.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.46,1.23,.97)+vec3(.057,.051,.021),vein);
    // The original upward faces carry the green pigment. A pale,
    // diffuse underside remains visible even against an unlit slope.
    if(!gl_FrontFacing)diffuseColor.rgb=diffuseColor.rgb*vec3(1.09,1.02,.94)+vec3(.011,.014,.007);
    if(bladeType==6.&&!gl_FrontFacing){
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.127,.044)*(.68+.58*fine),.68);
      diffuseColor.rgb+=visible*.038*smoothstep(.7,.91,patina);
    }
    if(bladeType==8.){
      // The paired lanceolate leaves of the zarcillo have a pale
      // indumentum. Keep the rust felt for the willow-leaved Miconia.
      float nap=.32+.47*fine+.21*patina;
      vec3 pale=vec3(.32,.33,.19)*nap;
      if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,pale,.38);
      float fuzzy=smoothstep(.64,.99,u)*visible;
      diffuseColor.rgb+=vec3(.23,.225,.195)*nap*fuzzy;
    }
    translucence=.082;
  }else{
    // Striae fan from the base of an individual lobe. A floret created
    // with rings has no open margin across the tube.
    float mode=bladeType>4.5?across.x+.71*across.y:x;
    float arch=4.*t*(1.-t);
    float line=mode*(3.4+2.4*seed+.87*arch)+.24*patina+.052*fine+.12*sin(4.*mode+2.*seed);
    float secondary=mode*(14.+7.*seed)+.13*patina-.7*arch*mode;
    float heart=cos(6.2831853*line);
    float ridge=pow(max(0.,.5+.5*heart),3.)-.31;
    float tissueFade=visible*(1.-smoothstep(.024,.081,du));
    float pigment=mix(.036,.124,patina*patina)*(bladeType>4.5?.56:1.);
    float subsidiary=.023*(1.-smoothstep(.007,.03,du))*sin(6.2831853*secondary);
    float flutes=(pigment*ridge+subsidiary*arch+.17*(patina-.5)+.112*(fine-.5))*tissueFade;
    diffuseColor.rgb*=vec3(1.+flutes*.69,1.+flutes,1.+flutes*.89);
    translucence=.11;
  }
  float damp=bladeType==3.?1.:uCuticleWet;
  glistening=(twig?.024:flower?.12:.24)+.39*damp;
  if(damp>.12&&visible>.01){
    // Isolated menisci, with a faint opposite rim. Droplet positions
    // stay fixed as rain changes. Sticky rosettes retain their own dew.
    vec2 grid=tissue*(bladeType==3.?3.36:1.63);
    vec2 cell=floor(grid);
    vec2 offset=vec2(bladeSeed(cell+41.),bladeSeed(cell-89.));
    vec2 p=fract(grid)-.5-(offset-.5)*.46;
    float radius=(.08+.143*offset.x)*smoothstep(.1,.87,damp);
    float fade=visible*(1.-smoothstep(.006,.039,max(du*.55,dt)))*smoothstep(.83-.24*damp,.96,bladeSeed(cell));
    float r=length(p);
    dewBead=(1.-smoothstep(radius*.71,radius+.016,r))*fade;
    dewGlint=(1.-smoothstep(.005,.051,length(p+vec2(.28,-.36)*radius)))*dewBead;
    diffuseColor.rgb*=1.+dewBead*clamp((p.y-p.x)*2.1,-.34,.41);
  }
}
`;

// Compose with wind, sunlight filtering and the wood material. An
// ordinary stem and a mesh without coordinates both keep their pigment.
export function cuticle(material,wetness={value:0}){
  const before=material.onBeforeCompile,program=material.customProgramCacheKey();
  material.defaultAttributeValues={...material.defaultAttributeValues,lamina:[0,0,0,0]};
  material.customProgramCacheKey=()=>program+'-cuticle-v4';
  material.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer);
    shader.uniforms.uCuticleWet=wetness;
    shader.vertexShader='attribute vec4 lamina; varying vec4 vLamina;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLamina=vec4(lamina.xyz,lamina.w*16.);');
    shader.fragmentShader=surface+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+pigment)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-glistening*.66-dewBead*.42,.19,1.);
      `)
      .replace('#include <opaque_fragment>',`
        if(bladeType>.5){
          float silk=1.-abs(dot(normal,normalize(vViewPosition)));
          float rimGlow=translucence*silk*silk;
          outgoingLight+=diffuseColor.rgb*(.026+rimGlow)+vec3(.85,.96,1.)*(.59*dewGlint+.05*dewBead);
        }
        #include <opaque_fragment>
      `);
  };
  return material;
}
