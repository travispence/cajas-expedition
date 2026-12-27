import * as T from '../../vendor/three.module.js';
import {addBrushContact} from '../brush-contact.js';
import {plantWind} from '../landscape-weather.js';

// Each row is a mesh, not a shader permutation. Different parts of a clump
// can disappear independently without changing the outline of the rest.
const shapes={
  // leaves, segments, full range, end, mode, flexibility
  meadow:  [10,2,14,20,0,1.08],
  fringe:  [12,3,4.6,8.6,4,1.1],
  tussock: [99,3,9,14,1,.81],
  short:   [6,2,2.1,3.6,2,1.05],
  fine:    [5,2,11,16,0,1.2],
  stand:   [5,1,43,93,3,.74],
  thread:  [4,3,4.1,9,0,1.25],
  young:   [8,2,15,32,0,.93],
  fern:    [6,2,8,16,0,.42],
  rush:    [8,2,11,29,0,.72],
};
function grassGeometry(form){
  const [leaves,joints]=shapes[form];
  const tussock=form==='tussock',fine=form==='fine'||form==='short',far=form==='stand',reeds=form==='rush';
  const points=[],pigment=[],indices=[],ends=[];
  let panicle=-1;
  let seed=412+leaves*331;
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function vertex(x,y,z,color,light){
    points.push(x,y,z);
    pigment.push(...[color.r,color.g,color.b].map(c=>Math.round(Math.min(1,c*light)*255)));
  }
  function strip(start,n){
    for(let k=0;k<n-1;k++){
      const i=start+2*k;
      indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    const i=start+2*n-2;
    indices.push(i,i+1,i+2);
  }
  // A few of the broad close blades have a folded centre. A ridge
  // catches the sunlight on one side while the other side stays darker.
  function folded(start,n){
    for(let j=0;j<n-1;j++){
      const a=start+3*j;
      for(const b of [a,a+1])indices.push(b,b+1,b+3,b+3,b+1,b+4);
    }
    const a=start+3*(n-1);
    indices.push(a,a+1,a+3,a+1,a+2,a+3);
  }
  const olive=new T.Color('#899452'),ochre=new T.Color('#ebcd89'),old=new T.Color('#aa7442');
  const head=new T.Color('#e9ca85'),green=new T.Color('#588038'),shoot=new T.Color('#bbc47c');
  const tint=new T.Color();
  for(let i=0;i<leaves;i++){
    ends.push(indices.length);
    const a=i*2.39996323+(roll()-.5)*.6,x=Math.sin(a),z=Math.cos(a);
    if(form==='fern'){
      // Each pinna tilts out of the plane of its frond.
      tint.lerpColors(green,shoot,.16+.51*roll());
      const length=.18+.22*roll(),height=.15+.23*roll();
      const back=points.length/3;
      for(let j=0;j<=6;j++){
        const t=j/6,r=t*length,y=t*(2.1-1.34*t)*height-.018;
        for(const sign of j===6?[0]:[-1,1])vertex(x*r+.004*z*sign,y,z*r-.004*x*sign,tint,.35+.58*t);
      }
      strip(back,6);
      for(let j=1;j<6;j++){
        const t=j/6,r=t*length,y=t*(2.1-1.34*t)*height-.018;
        const size=length*.24*Math.sin(t*2.6+.53);
        for(const sign of [-1,1]){
          const k=points.length/3;
          vertex(x*r,y,z*r,tint,.43);
          vertex(x*(r+.046)+z*sign*size,y+.017,z*(r+.046)-x*sign*size,tint,.92+.2*t);
          vertex(x*(r+.036),y+.009,z*(r+.036),tint,.67);
          indices.push(k,k+1,k+2);
        }
      }
      continue;
    }
    const flowering=form==='fringe' && i===leaves-1;
    const stalk=(tussock && i%23===7)||flowering||(reeds&&i===5);
    const ring=Math.sqrt(roll());
    const spread=stalk?.1+.19*roll():reeds?.05+.21*roll():
      tussock?.12+.66*ring*ring*(.62+.44*roll()):far?.15+.42*roll():.078+.36*roll();
    const height=stalk?(tussock?1.21:.74)+roll()*.28:
      tussock?.73+.41*roll()-.16*ring:reeds?.36+.39*roll():.57-spread*.58+roll()*.27;
    const curl=stalk||reeds?0:roll()**1.6*.285;
    const twist=(roll()-.5)*(stalk?.04:.18);
    const thickness=flowering?.00245:stalk?.0039:(.007+roll()*.009)*(far?6.25:form==='meadow'?1.18:fine?1.19:form==='thread'?.59:.85);
    tint.lerpColors(olive,ochre,roll()**(form==='fine'||form==='fringe'?1.36:form==='meadow'?1.18:.97));
    if(tussock && ring>.74)tint.lerp(old,.64);
    if(form==='meadow' && i%4===2)tint.lerp(old,.41);
    if(fine || reeds)tint.lerp(shoot,reeds?.54:.28);
    const start=points.length/3;
    if(far){
      // Broad basal fans viewed across a ridge or overhead. Lift the outer
      // shoulder so the whole triangle never disappears below a steep slope.
      const foot=.076*ring,tip=.02+.15*roll();
      vertex(x*foot-z*thickness,-.047,z*foot+x*thickness,tint,.18);
      vertex(x*.19+z*thickness,.17+tip,z*.19-x*thickness,tint,.49);
      vertex(x*spread+z*twist,height,z*spread-x*twist,tint,1.03);
      indices.push(start,start+1,start+2);
      continue;
    }
    // The longest leaves arc through more points. Keep the short
    // new growth cheap and connect grain to its original joints.
    const turf=form==='meadow'||form==='fringe'||form==='fine'||form==='young'||form==='thread';
    const segments=form==='meadow'?(height>.58?4:3):
      form==='fine' && height>.62?3:joints;
    const arch=turf && !stalk;
    const fold=!stalk && (form==='meadow' && i===4 || form==='fringe'&&(i===2||i===7) || tussock&&i%9===2);
    const side=i%2?1:-1;
    for(let j=0;j<=segments;j++){
      const u=j/segments;
      // A long blade turns most tightly near its tip.
      const t=arch?u*(1.22-.22*u):u;
      const reach=tussock && !stalk ? .08*ring*(1-t)+spread*t*(.63+.37*t):spread*(.075+.925*t*t);
      const rise=arch ? height*t*(1.62-.62*t)-.042-curl*t*t*t:
        tussock && !stalk ? height*(2.7*t*(1-t)+t*t*(1-.87*ring))-.096*(1-t)
        :height*(1.58*t-.58*t*t)-.062-curl*t*t*t;
      const width=thickness*(arch?(.92-.56*t-.2*t*t):1-.66*t*t)*(stalk && j===segments-1?1.85:fold?1.16:1);
      const light=stalk?.41+.62*t:arch?.18+.85*t*(1.38-.38*t):.255+.79*t*(1.51-.51*t);
      // Blades twist as they taper. Older edges turn pale on the arch.
      // The stalk keeps its original joints so that the seed head stays on it.
      const curlSide=stalk?0:side*(arch?.19+.64*t:.82*t);
      const flat=Math.sqrt(1-curlSide*curlSide);
      for(const sign of j===segments?[0]:fold?[-1,0,1]:[-1,1]){
        const offset=width*sign*flat+twist*t*t;
        const depth=reach*(arch?1.26:1)+width*(sign*curlSide+(!sign&&fold?.49:0));
        const edge=sign*side;
        const glint=stalk?1:fold?(edge>0?.86:edge<0?.5:1.35):1+edge*.31;
        vertex(x*depth+z*offset,rise,z*depth-x*offset,tint,light*glint);
      }
    }
    if(fold)folded(start,segments);
    else strip(start,segments);
    if(flowering){
      panicle=start;
      // Radiate the glumes around the stalk. Interpolate between its actual
      // joints so each twig meets even a wind-bent, low-polygon stem.
      for(let j=0;j<14;j++){
        const f=(j+.69*roll())/14,q=(.57+.4*f)*segments;
        const joint=Math.floor(q),weight=q-joint;
        const at=(i,k)=>{
          const first=(start+i*2)*3+k;
          return i===segments?points[first]:(points[first]+points[first+3])*.5;
        };
        const onStem=k=>at(joint,k)*(1-weight)+at(joint+1,k)*weight;
        const u=onStem(0),v=onStem(1),d=onStem(2);
        const a=j*2.399963+.67*roll(),dx=Math.sin(a),dz=Math.cos(a);
        const span=(.012+.028*(1-f))*(.75+.5*roll());
        const rise=.035+.034*roll()-.016*f,width=.0021+.0028*roll();
        const bx=u+dx*span*.69,bz=d+dz*span*.69,by=v+rise*.48;
        const k=points.length/3;
        vertex(u,v,d,ochre,.68);
        vertex(bx-dz*width,by,bz+dx*width,ochre,.92);
        vertex(bx+dz*width,by,bz-dx*width,head,1.1);
        vertex(u+dx*span,v+rise,d+dz*span,head,1.02);
        vertex(bx+dx*width*1.3,by+.012,bz+dz*width*1.3,ochre,.76);
        indices.push(k,k+1,k+2,k+1,k+2,k+3,k+1,k+3,k+4);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Uint8BufferAttribute(pigment,3,true));
  // One static byte per vertex, shared by every instance of the shape.
  const plume=new Uint8Array(points.length/3);
  if(panicle>=0)plume.fill(1,panicle);
  geometry.setAttribute('plume',new T.Uint8BufferAttribute(plume,1));
  geometry.setIndex(indices);
  ends.push(indices.length);
  // A quality prefix must stop on a complete blade, even when the
  // previous leaf had a fold, pinnae or a seed head.
  geometry.userData.bladeEnds=ends;
  geometry.computeVertexNormals();
  return geometry;
}

// A sunlit blade can project to less than a shadow texel. Sample four
// neighboring depths and interpolate the comparison at the true tip,
// preserving contact under the hiker. Keep Three's filter for other rigs.
const filteredBladeShadow=`
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
float bladeLight(){
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS == 1 && NUM_SPOT_LIGHT_SHADOWS == 0 && NUM_POINT_LIGHT_SHADOWS == 0
    DirectionalLightShadow sun=directionalLightShadows[0];
    if(!receiveShadow || sun.shadowIntensity<=.0)return 1.;
    vec3 p=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
    p.z+=sun.shadowBias;
    if(any(lessThan(p.xy,vec2(0.))) || any(greaterThan(p,vec3(1.))))return 1.;
    vec2 t=p.xy*sun.shadowMapSize-.5;
    vec2 w=fract(t);
    vec2 stepUV=1./sun.shadowMapSize;
    vec2 uv=(floor(t)+.5)*stepUV;
    float lit=mix(
      mix(texture2DCompare(directionalShadowMap[0],uv,p.z),
          texture2DCompare(directionalShadowMap[0],uv+vec2(stepUV.x,0.),p.z),w.x),
      mix(texture2DCompare(directionalShadowMap[0],uv+vec2(0.,stepUV.y),p.z),
          texture2DCompare(directionalShadowMap[0],uv+stepUV,p.z),w.x),w.y);
    return mix(1.,lit,sun.shadowIntensity);
  #else
    return getShadowMask();
  #endif
}
`;

// A single binary handles blades, seed heads, ferns and bankside shoots.
// Size, pigment, distance and stiffness come from attributes and uniforms.
export function createGrassBlades(wind,focus,form='meadow',sun={value:new T.Vector3(-.53,.69,-.49).normalize()},sunlight={value:1},brush){
  const [blades,,full,end,mode,flex]=shapes[form];
  const geometry=grassGeometry(form);
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false});
  const range={value:new T.Vector4(full,end,mode,flex)};
  material.customProgramCacheKey=()=>'grass-family';
  material.onBeforeCompile=shader=>{
    addBrushContact(shader,brush);
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',filteredBladeShadow)
      .replace('#include <opaque_fragment>',`
        outgoingLight=diffuseColor.rgb*mix(vec3(.44,.55,.70),vec3(1.),bladeLight());
        #include <opaque_fragment>
      `);
    Object.assign(shader.uniforms,{uBladeRange:range,uPigment:{value:material.userData.gain??1},uLift:material.userData.altitude??{value:1},uBreeze:wind,uWindGain:wind.gain??{value:1},
      uWildlife:focus,uFlower:focus.flower??{value:new T.Vector4(0,0,0,0)},uGrassSun:sun,uGrassSunlight:sunlight,uDamp:wind.wetness??{value:0}});
    shader.vertexShader=plantWind(shader,wind)+`
      attribute float plume;
      uniform float uBreeze,uGrassSunlight,uDamp,uLift,uPigment;
      uniform vec3 uGrassSun;
      uniform vec4 uWildlife,uBladeRange,uFlower;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=(modelMatrix*instanceMatrix[3]).xyz;
      float rootDist=distance(root,uBladeRange.z==2. ? uWildlife.xyz:cameraPosition);
      // Root-anchored variation makes every boundary irregular in world space.
      float seed=fract(dot(fract(root.xz*vec2(.371,.163)),vec2(31.85,19.74)));
      float fade=uLift*(1.-smoothstep(uBladeRange.x*(.68+.32*seed),uBladeRange.y*(.78+.22*seed),rootDist));
      bool grassCulled=fade<=.001;
      if(!grassCulled){
        if(uBladeRange.z==3.)fade*=smoothstep(3.5+seed*2.,13.+seed*5.,rootDist);
        float gust=windGust(root.xz,uBreeze);
        if(uBladeRange.z==4. && plume>.5){
          float ripe=smoothstep(.24,.72,fract(seed*3.73));
          transformed.y*=.63+.56*ripe;
          transformed.xz*=.58+.58*ripe;
          vColor.rgb*=mix(vec3(.4,.65,.34),vec3(1.05,1.,.9),ripe);
        }
        float tip=max(0.,transformed.y);
        float flex=uBladeRange.w;
        // Root-locked posture breaks up repeated, upright fans. The two
        // heights at one root share age, lean and the same gust.
        float age=seed-.5;
        transformed.y+=tip*age*.33;
        transformed.xz+=tip*tip*vec2(age,.28-abs(age))*.34;
        transformed.xz+=tip*tip*flex*bendInWind(root.xz,uBreeze,gust);
        transformed.y-=uDamp*tip*tip*.052*flex;
        transformed=bendForHiker(transformed,root,mat3(modelMatrix*instanceMatrix),flex);
        vec3 vein=mat3(instanceMatrix)*vec3(position.x,.36,position.z);
        float bladeSun=dot(vein,uGrassSun)*inversesqrt(.0001+dot(vein,vein));
        vColor.rgb*=uPigment*(.86+.28*gust)*mix(1.,1.02+.16*bladeSun,uGrassSunlight);
        vColor.rgb*=mix(vec3(.76,.86,.73),vec3(1.09,1.,.94),seed);
        if(uWildlife.w>0.){
          vec2 ray=uWildlife.xz-cameraPosition.xz;
          float s=clamp(dot(root.xz-cameraPosition.xz,ray)/max(.001,dot(ray,ray)),0.,1.);
          float d=length(root.xz-cameraPosition.xz-ray*s);
          fade*=mix(.28,1.,smoothstep(.18,uWildlife.w+.44,d));
        }
        if(uFlower.w>0. && rootDist<3.){
          vec3 sight=uFlower.xyz-cameraPosition;
          float t=clamp(dot(root.xz-cameraPosition.xz,sight.xz)/max(.00001,dot(sight.xz,sight.xz)),0.,1.);
          float d=length(root.xz-cameraPosition.xz-sight.xz*t);
          float pressure=(1.-smoothstep(.1,uFlower.w+.28,d))*(1.-smoothstep(1.35,2.9,length(sight)));
          fade*=1.-.84*pressure;
        }
        if(uBladeRange.z==1.)fade*=smoothstep(.53,2.1,max(distance(root.xz,cameraPosition.xz),abs(root.y-cameraPosition.y)-1.6));
        transformed*=fade;
      }
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      if(grassCulled){mvPosition.z=1e6;gl_Position=vec4(2.,2.,2.,1.);}
    `);
  };
  return {geometry,material,blades,range,full,end};
}
