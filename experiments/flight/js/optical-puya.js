import {CanvasTexture} from '../vendor/three.module.js';

// The visitor has its own pre-existing plants and bracts. These IDs are
// deliberately distinct from the two botanical walk rosettes.
export const puyaId='puya-clava-herculis';
const url=name=>new URL('../data/flora/optical/'+name+'.glb',import.meta.url);
export function opticalPuyaURL(id,variant=0){
  if(id===puyaId&&(variant===0||variant===1))return url(id+'-'+variant).href;
  return null;
}
export function floweringSpike(seed){
  if(seed===2611||seed===7319)return url('estrellascocha-'+seed);
  throw Error('Unknown Estrellascocha plant');
}
export function attachPuya(g){
  const runs=g.userData.puyaRuns;
  if(!runs)return g;
  const base=g.attributes.position;
  const segments=new Float32Array(base.count*3);
  for(const [offset,width,height,kind] of runs){
    if(offset<0||offset+width*height>base.count||width<2||height<2)throw Error('Invalid Puya patch');
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const k=(offset+i+width*j)*3;
      segments[k]=i/(width-1);
      segments[k+1]=j/(height-1);
      segments[k+2]=kind;
    }
  }
  g.setAttribute('puyaSurface',new base.constructor(segments,3));
  delete g.userData.puyaRuns;
  return g;
}


// Eight compact fibre bundles. A single texture sample returns a mottled
// near-white core, loose outer fibres and flyaways at different lengths.
function trichomes(){
  const canvas=document.createElement('canvas');
  const width=160,height=320;
  canvas.width=4*width;canvas.height=height*2;
  const ctx=canvas.getContext('2d');
  ctx.lineCap='round';
  let seed=150591;
  const pick=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let n=0;n<8;n++){
    ctx.save();ctx.translate(width*(n%4),height*Math.floor(n/4));
    ctx.beginPath();ctx.rect(2,2,width-4,height-4);ctx.clip();
    const drift=(pick()-.5)*32,phase=pick()*6.28;
    // A denser, waved core. The long tips appear individually and the
    // wispy edge is irregular along its length, including a few loops.
    for(let i=0;i<281;i++){
      const guard=i<97,fly=i>177;
      const radius=guard?.55:fly?.83:.66;
      const side=(pick()-.5)*radius;
      const lean=drift+(pick()-.5)*(fly?72:29);
      const tall=(height-6)*Math.min(1,(fly?.44:.69)+pick()*.39)*(1-Math.abs(side)**1.7*.43);
      const hue=(fly?152:98)+pick()*(fly?102:148),a=pick()*6.28;
      const period=19+pick()*44,amplitude=fly?2.8+9*pick():1.4+3.4*pick();
      const tangles=pick()*2.4+(fly?3.2:1.6);
      ctx.lineWidth=guard?1.5+2.9*pick():.51+1.56*pick();
      ctx.strokeStyle='rgb('+hue+','+hue+','+hue+')';
      ctx.beginPath();
      for(let k=0;k<=75;k++){
        const t=k/75,d=t*t;
        const wave=period*t+a+Math.sin(19*t+phase)*1.58;
        const curve=6.9*t+phase+side*2.7;
        const turn=Math.sin(wave)*amplitude*(.7+.7*t);
        const x=width*(.5+side*(.68+.47*t))+lean*d+Math.sin(curve)*8.1+turn+Math.sin(86*t+a)*tangles;
        const y=height-5-t*tall+amplitude*Math.cos(wave)*1.21+tangles*Math.sin(35*t+a);
        if(k)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  const map=new CanvasTexture(canvas);
  map.name='Puya · loose white fibres';
  map.anisotropy=4;
  return map;
}

// Use a separate material only for the selected Puya, avoiding another
// texture binding in the shared meadow and broadleaf shaders.
export function puyaFleece(material){
  const base=material.onBeforeCompile,program=material.customProgramCacheKey();
  let sheet;
  material.customProgramCacheKey=()=>program+'-puya-fleece-v1';
  material.defaultAttributeValues={...material.defaultAttributeValues,puyaSurface:[0,0,0]};
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);
    sheet??=trichomes();
    shader.uniforms.puyaHair={value:sheet};
    const axis='varying vec3 puyaBand;\n';
    shader.vertexShader=axis+'attribute vec3 puyaSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npuyaBand=puyaSurface;');
    shader.fragmentShader=axis+'uniform sampler2D puyaHair;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      // A subpixel bract can cover an MSAA sample without covering the
      // pixel centre. Extrapolated negative pigment must never enter the
      // square root or a single bad pixel can spread across the lens blur.
      diffuseColor.rgb=max(diffuseColor.rgb,vec3(0.));
      vec2 puyaUV=clamp(puyaBand.xy,0.,1.);
      float organ=puyaBand.z;
      if(organ>11.5){
        // Broader bract surfaces reserve an outer rim for frayed hairs.
        float u=abs(puyaUV.x-.5)*2., v=puyaUV.y;
        vec2 nap=vec2(.278+.19*puyaUV.y,.539+.404*puyaUV.x);
        vec4 wool=texture2D(puyaHair,nap);
        vec2 along=vec2(.274+.19*puyaUV.x,.041+.415*puyaUV.y);
        vec4 felt=texture2D(puyaHair,along);
        float curl=.28*sin(16.*v+puyaUV.x)+.72*sin(30.*v+1.6*sin(v*11.));
        float fray=clamp(felt.r*.62+wool.r*.38+.16*curl,.0,1.);
        if(u>.56+.44*fray&&u>.66&&felt.a<.95)discard;
        if(u>.67+.33*fray||v>.94+.06*fray)discard;
        float rib=1.-smoothstep(.013,.076,abs(u+.04*curl));
        float tip=smoothstep(.7,.97,v);
        vec3 core=mix(diffuseColor.rgb*.74,vec3(.167,.109,.059),rib*tip*.85);
        float fringe=smoothstep(.11,.69,u);
        vec3 fibres=sqrt(diffuseColor.rgb)*vec3(1.,.993,.942);
        diffuseColor.rgb=mix(core,fibres,.21+.66*fringe+.08*tip);
        diffuseColor.rgb*=clamp(.1+.64*wool.r+.88*felt.r,.47,1.48);
      }else if(organ>3.5){
        float bundle=floor(organ+.5)-4.;
        vec2 offset=vec2(mod(bundle,4.),1.-floor(bundle*.25));
        vec4 wool=texture2D(puyaHair,(offset+.012+.976*puyaUV)*vec2(.25,.5));
        if(wool.a<.39)discard;
        diffuseColor.rgb*=(.16+1.18*wool.r)*(.82+.26*smoothstep(.03,.53,puyaUV.y));
      }else if(organ>2.5){
        float rib=smoothstep(.4,1.,cos(51.*puyaUV.x+sin(puyaUV.y*5.)));
        diffuseColor.rgb*=.9+.18*rib;
        diffuseColor.rgb+=vec3(.02,.05,.076)*puyaUV.y;
      }else if(organ>1.5){
        vec4 hair=texture2D(puyaHair,vec2(.043+.132*puyaUV.x,.032+.389*puyaUV.y));
        vec4 lock=texture2D(puyaHair,vec2(.55+.141*puyaUV.x,.543+.28*puyaUV.y));
        float fold=smoothstep(.04,.31,abs(puyaUV.x-.5));
        float edge=smoothstep(.23,.85,puyaUV.y+.15*fold);
        float felt=smoothstep(.1,1.,.71*fold+.44*edge+.42*(hair.r-.7));
        diffuseColor.rgb=mix(diffuseColor.rgb*.83,sqrt(diffuseColor.rgb)*vec3(1.,1.,.97),.83*felt);
        diffuseColor.rgb*=clamp(.16+.73*hair.r+.53*lock.r,.49,1.52);
      }else if(organ>.5){
        float height=puyaUV.y;
        float contour=abs(puyaUV.x-.5)*2.;
        float grain=48.*puyaUV.x+height*1.9+sin(15.*height)*.18;
        float width=fwidth(grain);
        float ridge=pow(max(0.,.5+.5*cos(grain*6.283185)),5.)*(1.-smoothstep(.1,.55,width));
        float vein=1.-smoothstep(.004,.027,contour);
        float edge=smoothstep(.95,.999,contour);
        diffuseColor.rgb*=.89+.25*ridge+.12*sin(38.*puyaUV.x+.47*sin(16.*height));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.52,.215),.42*edge+.21*vein);
      }
    `);
  };
  material.addEventListener('dispose',()=>{sheet?.dispose();sheet=null;});
  return material;
}
