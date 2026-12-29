// Render the same fur as the larger Cajas mammals on our light, directly
// posed surfaces. The MIT library's strand grid stays in metres, fixed to
// the resting skin. No skeleton texture, second gait engine or animal bake.
// See vendor/procedural-animals/{LICENSE,VERSION}, Majid Manzarpour et al.
import {Color,DoubleSide,DataTexture,RGFormat,LinearFilter,BufferGeometry,Float32BufferAttribute,InstancedMesh,Vector3,Vector4} from '../../vendor/three.module.js';
import {createCoatMaterials,makeCoatUniforms} from '../../vendor/procedural-animals/src/core/render/coatMaterial.js';
import {DQS_ATTR_GLSL,DQS_GLSL} from '../../vendor/procedural-animals/src/core/render/dqs.js';
import {limitFurSlope} from '../../vendor/procedural-animals/src/core/build/furSlope.js';
import {smooth,stream} from './mammal-surface.js';

// A short crease in the hide, registered to the bind surface so it
// follows a probe and is never drawn over the far side of the snout.
// [start x, start y, slope, tip x]. Centimetres. The paca's short
// upper lip bends over two full cheeks and a small central cleft.
export const mouths={
  llama:[22.5,-2.33,.033,33],
  culpeo:[43.7,39.84,.08,54],
  'mountain-coati':[22.1,11.94,-.024,28.1],
  'mountain-paca':[28.75,12.51,.09,30.86],
  brocket:[40,47.82,-.034,48.2],
};
const upperLip=`
  vec3 base = vTint.rgb;
  if(uMouth.w > 0. && vRest.x * 100. > uMouth.x){
    vec3 q=vRest*100.;
    float span=uMouth.w-uMouth.x;
    float f=(q.x-uMouth.x)/span;
    float shortLip=1.-smoothstep(2.5,4.,span);
    float arc=mix(.31,.19,shortLip) * smoothstep(.65,.98,f);
    float cleft=1.-smoothstep(.025,.24,abs(q.z));
    float e=q.y-uMouth.y-uMouth.z*(q.x-uMouth.x)-arc-.19*cleft;
    float edge=max(.055,.58*fwidth(e));
    float gape=uTraits.z*smoothstep(.1,.62,f);
    float crease=1.-smoothstep(.04,.14+edge+.19*gape,abs(e+.08*gape));
    float line=crease*smoothstep(.01,.31,f)*min(1.,.12/edge);
    float groove=cleft*smoothstep(.7,.94,f)*smoothstep(-.07,.16,e)*(1.-smoothstep(.8,uMouth.y < 0.?4.5:1.62,e));
    base=mix(base,vec3(.016,.008,.006),max(.72*line,(uMouth.y < 0.?.92:.41)*groove));
  }`;

function fitVertexShader(material){
  // The game deforms the positions and normals on CPU for both renderers.
  // Only the strand coordinates should come from the undeformed surface.
  const original=material.vertexShader;
  if(!original.includes('dqsSkin(sP, sN, sC);'))throw new Error('Update mammal coat adapter for new vertex shader');
  material.vertexShader='attribute vec3 aBind, aBindN;\n'+original
    .replace(DQS_ATTR_GLSL,'').replace(DQS_GLSL,'')
    .replace('debugColour(skinIndex, skinWeight);','')
    .replace('dqsSkin(sP, sN, sC);','')
    .replace('furForce(position, sN)','furForce(aBind, sN)')
    .replace('vRest = position;','vRest = aBind;')
    .replace('vRestN = normal;','vRestN = aBindN;')
    // Offset hairs from the double-precision model-view transform, not
    // from positions already rounded to the nearest millimetre in world.
    .replace('vec3 wp = sP;', 'vec3 wp = sP; vec3 furDelta = vec3(0.0);')
    .replace('wp = sP + hairOffset(sN, sC, force, L, h);',
      'furDelta = hairOffset(sN, sC, force, L, h); wp = sP + furDelta;')
    .replace('vec4 mvPosition = viewMatrix * worldPosition;',
      'vec4 mvPosition = modelViewMatrix * vec4(position, 1.0) + viewMatrix * vec4(furDelta, 0.0);');
  // Fade optical depth with apparent size. A binary switch at a
  // fractional shell count was darkening the skin in one frame. Exposed
  // digits and short-haired areas should keep the base's own streaks.
  material.fragmentShader='uniform vec4 uMouth;\n'+material.fragmentShader
    .replace('vec3 base = vTint.rgb;',upperLip)
    // The valley hemisphere takes all its sky colour from the horizon.
    // During a red sunset a coat also reflects some of the cool zenith.
    // Recover a broad, neutral sheen from the local light on those fibres.
    .replace('gl_FragColor = vec4(col, alpha);',`
      if(mat<.5){
        float dusk=smoothstep(.14,.55,(fillIrr.r-fillIrr.b)/max(.02,fillIrr.r));
        float bounce=dot(col,vec3(.3,.58,.12));
        col=mix(col,vec3(.95,1.,1.1)*bounce,.27*dusk);
      }
      gl_FragColor = vec4(col, alpha);`)
    .replace('alpha *= vFin.z;', 'alpha *= vFin.z * uShellsOn;')
    .replace('if (uShellsOn > 0.5) {', `
      float cover = uShellsOn * smoothstep(.0025,.006,furLen);
      if (cover > .9999) {`)
    .replace('occl = 0.8;\n      h = 0.6;',`
      occl = mix(.8,.32,cover);
      h = .6 * (1.-cover);`)
    .replace('else if (uShellsOn < 0.5) N = normalize(Nw + Bw * pert.y);',
      'else N = normalize(Nw + Bw * pert.y * (1. - uShellsOn));');
  // The Canvas renderer reads the base pigment independently of the shader.
  material.vertexColors=!material.transparent;
  material.color=new Color(0xffffff);
}

// Signed distance in each flank's bind plane. Broken rows follow the arch
// of the back. Each fleck is a pair of soft, often overlapping ellipses.
// Pack both sides in one small RG image. It moves with the coat and also
// supplies the vertex pigment for Canvas, with no floating decal meshes.
function pacaSpots(seed){
  const w=192,h=120,data=new Uint8Array(w*h*2).fill(255),random=stream(70769^seed);
  for(let side=0;side<2;side++)for(let row=0;row<4;row++){
    const spacing=3.4+random()*1.65;
    for(let x=-21+random()*3;x<15-row;x+=spacing*(.76+.59*random())){
      if(random()<.1)continue;
      const arch=2.9*Math.cos((x+10)*.081);
      const y=21+arch-row*3.63+random()*1.42-.77;
      const rx=.61+random()*.88,ry=.52+random()*.56;
      const skew=(random()-.5)*.37-.11;
      for(let i=Math.floor((x+24)*4)-12;i<=(x+24)*4+12;i++){
        if(i<0||i>=w)continue;
        for(let j=Math.floor(y*4)-10;j<=y*4+10;j++){
          const dx=(i+.5)*.25-24-x,dy=(j+.5)*.25-y-skew*dx;
          const d=Math.min(Math.hypot(dx/rx,dy/ry)-1,
            Math.hypot(dx/rx-.67,dy/ry+.22)-.58);
          const k=2*(j*w+i)+side;
          data[k]=Math.min(data[k],Math.max(0,128+61*d));
        }
      }
    }
  }
  const texture=new DataTexture(data,w,h,RGFormat);
  texture.magFilter=texture.minFilter=LinearFilter;
  texture.needsUpdate=true;
  return {
    texture,
    paint(i,position,color,ink){
      const x=Math.floor((position.getX(i)+24)*4),y=Math.floor(position.getY(i)*4);
      if(x<0||x>=w||y<0||y>=h)return;
      const value=data[2*(y*w+x)+(position.getZ(i)<0?1:0)];
      const c=new Color().fromBufferAttribute(color,i).lerp(ink,smooth(value,213,63)*.74);
      color.setXYZ(i,c.r,c.g,c.b);
    },
  };
}

function patternShader(mat){
  mat.fragmentShader='uniform sampler2D uFleck; uniform vec4 uTraits;\n'+mat.fragmentShader
    .replace('float pw = max(fwidth(vCoat.x)',`
      float spotD=vCoat.x;
      if(uTraits.w>0.){
        vec2 pairD = texture2D(uFleck, (vRest.xy + vec2(.24,0.0)) / vec2(.48,.3)).rg;
        spotD = ((vRest.z < 0.0 ? pairD.y : pairD.x) - .5) * .038;
      }
      float pw = max(fwidth(spotD)`)
    .replace('vCoat.x + jitS','spotD + jitS');
}

// On a short muzzle, the shell hash resolves into dots at 24×. Give
// neighbouring fibres a shared light and dark grain *along* the lay of
// the hair. Use the same bind-space anchors through every layer and fade
// before this reaches a pixel. Leave the protective long guard hair alone.
export function sleekFur(material,strength=0.86){
  material.uniforms.uGrain={value:strength};
  material.fragmentShader='uniform float uGrain;\n'+material.fragmentShader
    .replace('float agouti = surf.z;', 'float agouti = surf.z * (uGrain>0.?smoothstep(.003,.014,furLen):1.);')
    .replace('alb *= (0.8 + 0.4 * sv)', `
      float silk=(1.-smoothstep(.005,.031,furLen))*detailFade(570.);
      if(uGrain>0. && silk>0. && mat<.5){
        float grain=streak(vRest,Tr,1180.,7.);
        alb*=1.+(grain-.5)*uGrain*silk;
        sv=mix(sv,.5,.75*silk);
      }
      alb *= (0.8 + 0.4 * sv)`);
}

export function growCoat(mesh,p,id,seed,role,upper){
  const leather=role==='nose',ear=role==='pinna';
  const brush=role==='brush',legs=role==='legs',llama=id==='llama';
  const fox=id==='culpeo',coati=id==='mountain-coati',paca=id==='mountain-paca';
  const g=mesh.geometry,{position,color,normal}=g.attributes,count=position.count;
  const random=stream(seed^0x39eb28ea),tint=[],comb=[],coat=[],pat=[],surface=[];
  const lengths=new Float32Array(count);
  const rest=position.array.map(x=>x*.01);
  const [shoulder]=p.shoulder;
  const n=new Vector3(),d=new Vector3(),cream=new Color(p.patch??0xd3bca0);
  const mask=paca&&!role?pacaSpots(seed):null;
  const noise=()=>random()+random()-1;
  const variation=.88+random()*.22;
  for(let i=0;i<count;i++){
    const x=position.getX(i);
    const head=role?0:smooth(x,shoulder,shoulder+p.head[0]+.7);
    const h=normal.getY(i),s=Math.abs(normal.getZ(i));
    const ruff=Math.exp(-(((x-shoulder)/8)**2))*s;
    const thigh=smooth(position.getY(i),p.shoulder[1]*.38,p.shoulder[1]*.87);
    const length=llama?(legs?.003+.047*thigh:role==='cheeks'?.006+.009*smooth(x,24,5):.069):
      brush?(fox?.041:coati?.013:.008):
      legs?.002+(fox?.019:coati?.01:.008)*thigh:
      fox?.028+.012*ruff:coati?.017:paca?.014:.009;
    const faceLength=fox?.0032+.0045*s*s*smooth(x,48,40):
      coati?.003+.005*smooth(x,24,19):paca?.004+.004*smooth(x,29,23):.004;
    lengths[i]=(length*(1-head)+faceLength*head)*variation*(1+.09*noise());
    // Guard hairs point along the back, then fall over the shoulders.
    n.fromBufferAttribute(normal,i);
    if(llama&&role==='fleece')d.set(-.31,-1,.12*noise());
    else if(ear)d.set(-.2,1,.18*noise());
    else if(legs)d.set(-.19,-1,.07*noise());
    else if(brush)d.set(coati?-.18:-1,coati?1:-.52,.07*noise());
    else if(fox&&head>.78)d.set(-1,-.44*s+.12*noise(),.15*noise());
    else d.set(-1,-.35*s-.64*ruff+.12*noise(),.12*noise());
    d.addScaledVector(n,-d.dot(n)).normalize();
    comb.push(d.x,d.y,d.z);
    const value=leather?1:ear?1+noise()*.17:1+noise()*(fox||coati?.48:.26);
    if(fox&&!role&&x<20&&h>-.35&&random()>.76){
      const russet=.07+random()*.31;
      color.setXYZ(i,color.getX(i)+russet*.4,color.getY(i)+russet*.068,color.getZ(i));
    }
    // The nose is the first region of the face buffer. Other features
    // retain their vertex pigments, including the whiskers and spikes.
    const type=leather?(i<upper?1:4):0;
    tint.push(value*color.getX(i),value*color.getY(i),value*color.getZ(i),type);
    mask?.paint(i,position,color,cream);
    const signed=p.marking?.(role,x,position.getY(i),position.getZ(i));
    if(signed!==undefined){
      const base=new Color().fromBufferAttribute(color,i).lerp(cream,smooth(signed,4,-4)*.94);
      color.setXYZ(i,base.r,base.g,base.b);
    }
    coat.push(signed===undefined?1:signed*.01,1,0,1);
    pat.push(cream.r,cream.g,cream.b,mask?.79:signed===undefined?0:.95);
    surface.push(0,0,(fox?.94:coati?.75:.24)*(.5+.45*h),.44);
  }
  limitFurSlope(lengths,rest,g.index.array,count,tint,{slope:.55});
  for(let i=0;i<count;i++)coat[i*4+2]=lengths[i];
  g.setAttribute('aBind',new Float32BufferAttribute(rest,3));
  g.setAttribute('aBindN',normal.clone());
  g.setAttribute('aTint',new Float32BufferAttribute(tint,4));
  g.setAttribute('aCoat',new Float32BufferAttribute(coat,4));
  g.setAttribute('aComb',new Float32BufferAttribute(comb,3));
  g.setAttribute('aPat',new Float32BufferAttribute(pat,4));
  g.setAttribute('aSurf',new Float32BufferAttribute(surface,4));
  const uniforms=makeCoatUniforms({strandDensity:llama?740:fox?1060:1380,clumpDensity:llama?.73:1.1,undercoat:2.9});
  // Avoid searching for clumps below the length of a muzzle hair.
  // Tiny fibres take their direction from the continuous short grain.
  if(paca||coati||id==='brocket')uniforms.uClumpLen.value.set(.0085,.016);
  // Match the bare-coat value in broad daylight to the furred animal.
  uniforms.uBaseTone.value.setScalar(llama?.94:fox?.66:coati?.56:paca?.62:.81);
  uniforms.uMouth={value:role&&role!=='cheeks'?new Vector4(0,0,0,0):new Vector4(...mouths[id])};
  if(leather){
    uniforms.uLeatherTint.value=fox?.59:1;
    uniforms.uLeatherRelief.value=.75;
    uniforms.uNoseRough.value=fox?.43:.34;
  }
  // One family of programs across body parts and species. Previously
  // literal brush strength and local patches recompiled at each encounter.
  uniforms.uFleck={value:mask?.texture??null};
  uniforms.uTraits={value:new Vector4(id==='brocket'&&!role?1:0,
    (fox||id==='brocket')&&leather?1:0,0,mask?1:0)};
  const materials=createCoatMaterials(uniforms);
  patternShader(materials.base);
  patternShader(materials.shells);
  // A pale border on the hair beside the nasal pad, fading into the
  // chin. The first raised crescents read as ivory teeth at close range.
  for(const material of [materials.base,materials.shells]){
    material.fragmentShader=material.fragmentShader.replace('vec3 base = vTint.rgb;',`
      vec3 base = vTint.rgb;
      if(uTraits.x>0.){
        vec3 q=vec3(vRest.xy,abs(vRest.z))*100.-vec3(47.7,49.6,0.);
        float curl=length(q.yz*vec2(1.24,1.));
        float hair=(1.-smoothstep(.12,.61,abs(curl-2.28)))
          * smoothstep(-1.46,-.83,q.x)*(1.-smoothstep(-.31,.52,q.y));
        base=mix(base,vec3(.42,.37,.31),.75*hair*smoothstep(.36,1.65,q.z));
      }`);
  }
  sleekFur(materials.shells,role?0:fox?.86:coati?.93:paca?.81:.61);
  // The broad upper plane catches the sky, leaving a dark slit under
  // its edge. Keep the wet highlight even under a warm, low light.
  materials.base.fragmentShader=materials.base.fragmentShader.replace(
    'col = (alb * irr + alb * fill) * aoAmb + gDirect + envSpec * aoAmb;', `
    col = (alb * irr + alb * fill) * aoAmb + gDirect + envSpec * aoAmb;
    if(uTraits.y>0.&&mat<1.5){
      float ridge=smoothstep(-.12,.66,vRestN.y);
      col+=envIrr*vec3(.051,.057,.07)*ridge*aoAmb;
    }`);
  fitVertexShader(materials.base);
  fitVertexShader(materials.shells);
  mesh.material=materials.base;
  if(ear){
    materials.base.side=DoubleSide;
    uniforms.uShellsOn.value=0;
    uniforms.uBaseTone.value.setScalar(.92);
  }
  if(leather||ear)return {
    dispose(){for(const material of Object.values(materials))material.dispose();},
  };
  const fur=new BufferGeometry();
  fur.setIndex(upper??g.index);
  for(const [key,attr] of Object.entries(g.attributes))fur.setAttribute(key,attr);
  fur.boundingSphere=g.boundingSphere;
  // Shorter coats need fewer depth samples. At the paca's very close
  // feeding station the face can fill the frame under a 24× lens.
  const maxLayers=legs||paca||id==='brocket'?8:coati?10:12;
  const layers=new InstancedMesh(fur,materials.shells,maxLayers);
  layers.name=mesh.name+' fur';
  layers.renderOrder=10;
  mesh.add(layers);
  const cameraAt=new Vector3(),origin=new Vector3();
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    camera.getWorldPosition(cameraAt);
    mesh.getWorldPosition(origin);
    const dist=Math.max(.05,cameraAt.distanceTo(origin));
    const diameter=(p.body.at(-1)[0]-p.body[0][0])*.01;
    const span=diameter*camera.projectionMatrix.elements[5]/(camera.isOrthographicCamera?1:dist);
    const near=smooth(span,.14,.52);
    const count=near>.02?2+near*(2+(maxLayers-4)*smooth(span,.39,1.65)):0;
    layers.count=Math.ceil(count);
    uniforms.uShells.value=Math.max(count,.01);
    uniforms.uShellsOn.value=near;
    uniforms.uFurScale.value=near;
  };
  return {
    update(t){uniforms.uTime.value=t;},
    gape(amount){uniforms.uTraits.value.z=amount;},
    dispose(){mask?.texture.dispose();layers.dispose();for(const material of Object.values(materials))material.dispose();},
  };
}
