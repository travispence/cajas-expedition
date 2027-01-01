import * as T from '../../vendor/three.module.js';
import {addBrushContact} from '../brush-contact.js';
import {plantWind} from '../landscape-weather.js';

// Each row is a mesh, not a shader permutation. Different parts of a clump
// can disappear independently without changing the outline of the rest.
// In a 56° walking lens the vertical projection is about 1.88. Increase
// the radius of resolved tufts only as the cone of view narrows. The card
// shader and the CPU copy exactly the same roots during this transition.
export function grassLens(projection){
  const x=Math.min(1,Math.max(0,(Math.abs(projection)-2.55)/6.45));
  return x*x*(3-2*x);
}
export const grassLensGLSL='smoothstep(2.55,9.,abs(projectionMatrix[1][1]))';

// Unlike the dedicated wildlife watch, the ordinary field camera has
// no reason to clear a bare aisle. Lower just the portion of a blade
// crossing the sight line. Keep the grass roots and a fringe in silhouette.
export const grassPortraitGLSL=`
  float portraitHeight(vec3 root,float tipHeight,float width) {
    vec3 ray=uPortrait.xyz-cameraPosition;
    vec3 delta=root-cameraPosition;
    float t=clamp(dot(delta.xz,ray.xz)/max(.001,dot(ray.xz,ray.xz)),0.,1.);
    vec3 gap=delta-ray*t;
    float radius=clamp(.15+width*1.12,.28,.84)*(.56+.44*t);
    float overlap=1.-smoothstep(.66*radius,radius+.40,length(gap.xz));
    float need=smoothstep(-.23,.15,gap.y+tipHeight*1.4);
    float shelter=1.-smoothstep(.14,.74,gap.y);
    float keep=clamp((-gap.y-.055)/max(.15,tipHeight*1.3),.075,.86);
    return mix(1.,keep,uPortrait.w*overlap*need*shelter);
  }
`;
// The furthest any vertex lies from the middle of its blade, in blade units.
const spineReach=.5;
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
// A modeled tussock is complete inside this distance, times .68 to 1 by site.
export const tuftFull=shapes.tussock[2];
function grassGeometry(form,magnified=false){
  const [leaves,joints]=shapes[form];
  const tussock=form==='tussock',fine=form==='fine'||form==='short',far=form==='stand',reeds=form==='rush';
  const points=[],pigment=[],indices=[],ends=[];
  let panicle=-1;
  const fans=[];
  let seed=412+leaves*331;
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // Each vertex also keeps its offset from the middle of its own blade. The
  // shader thins a blade by drawing its edges in, and never changes its height.
  const spine=[],middle=[0,0,0];
  let pliancy=0;
  const centreOn=(x,y,z)=>{middle[0]=x;middle[1]=y;middle[2]=z;};
  function vertex(x,y,z,color,light){
    points.push(x,y,z);
    for(const e of [x-middle[0],y-middle[1],z-middle[2]])spine.push(Math.round(Math.max(-1,Math.min(1,e/spineReach))*32767));
    // One signed response per blade in the spare component. Keep both
    // sides, the seed head and the extra lens samples on the same stem.
    spine.push(pliancy);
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
    pliancy=Math.round(Math.sin(3.73*i+.8)*32767);
    ends.push(indices.length);
    const a=i*2.39996323+(roll()-.5)*.6,x=Math.sin(a),z=Math.cos(a);
    if(form==='fern'){
      // Each pinna tilts out of the plane of its frond.
      tint.lerpColors(green,shoot,.16+.51*roll());
      const length=.18+.22*roll(),height=.15+.23*roll();
      const back=points.length/3;
      for(let j=0;j<=6;j++){
        const t=j/6,r=t*length,y=t*(2.1-1.34*t)*height-.018;
        const w=magnified?.0035-.00275*t:.004;
        centreOn(x*r,y,z*r);
        for(const sign of j===6?[0]:[-1,1])vertex(x*r+w*z*sign,y,z*r-w*x*sign,tint,.35+.58*t);
      }
      strip(back,6);
      for(let j=1;j<6;j++){
        const t=j/6,r=t*length,y=t*(2.1-1.34*t)*height-.018;
        const size=length*.24*Math.sin(t*2.6+.53);
        centreOn(x*r,y,z*r);
        for(const sign of [-1,1]){
          const k=points.length/3;
          if(magnified){
            // Both sides start on a real node of the arched rachis. Roll
            // each leaflet about its midrib and ease the tip forward.
            const phase=i*2.5+j*1.3+sign;
            const slope=(2.1-2.68*t)*height/length;
            const span=size*(1+.09*Math.sin(phase));
            const breadth=Math.min(.014,.043*length)*Math.sin(.42+2.45*t);
            const segments=j===5?5:8;
            for(let l=0;l<=segments;l++){
              const f=l/segments;
              const reach=r+length*(.068*f+.091*f*f);
              const centre=sign*span*f;
              const up=y+slope*(reach-r)*.43+f*(.036+.013*Math.cos(phase)-f*.028);
              const half=breadth*Math.sin(.06+f*3.08)**.75;
              for(const side of l===segments?[0]:[-1,0,1]){
                // The margin turns up towards each vein then recedes in
                // a shallow sinus. Stagger the two margins slightly.
                const notch=l===0?1:l%2?.58+.08*Math.sin(phase+l*3):1.08;
                const dr=side*half*notch;
                const R=reach+dr,D=centre+sign*(Math.abs(dr)*.39-dr*.4);
                const Y=up+dr*(slope*.6+.29*Math.cos(phase+f*1.25))-(side?.21:0)*half;
                vertex(x*R+z*D,Y,z*R-x*D,tint,(.46+.34*t+.2*f)*(side?.77+.26*side+.23*notch:1.45));
              }
            }
            folded(k,segments);
            continue;
          }
          vertex(x*r,y,z*r,tint,.43);
          vertex(x*(r+.046)+z*sign*size,y+.017,z*(r+.046)-x*sign*size,tint,.92+.2*t);
          vertex(x*(r+.036),y+.009,z*(r+.036),tint,.67);
          indices.push(k,k+1,k+2);
        }
      }
      if(magnified){
        const k=points.length/3;
        for(let l=0;l<=7;l++){
          const f=l/7,t=(5+f)/6;
          const r=t*length,y=t*(2.1-1.34*t)*height-.018;
          const w=(l%2?.83:1.14)*.034*length*Math.sin(.028+3.1*f);
          centreOn(x*r,y,z*r);
          for(const s of l===7?[0]:[-1,0,1])
            vertex(x*r+z*w*s,y-Math.abs(s)*.22*w,z*r-x*w*s,tint,s===0?1.54:.98+s*.18);
        }
        folded(k,7);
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
      const end=[x*spread+z*twist,height,z*spread-x*twist];
      // A thin fan folds its shoulder down to the foot. Left halfway up, the
      // bend in the wind would open the triangle again.
      centreOn(x*foot,-.047,z*foot);
      vertex(x*foot-z*thickness,-.047,z*foot+x*thickness,tint,.18);
      vertex(x*.19+z*thickness,.17+tip,z*.19-x*thickness,tint,.49);
      centreOn(...end);
      vertex(...end,tint,1.03);
      indices.push(start,start+1,start+2);
      fans.push({a,foot,spread,height,twist,tint:tint.clone(),pliancy});
      continue;
    }
    // The longest leaves arc through more points. Keep the short
    // new growth cheap and connect grain to its original joints.
    const turf=form==='meadow'||form==='fringe'||form==='fine'||form==='young'||form==='thread';
    // Spend joints at the shoulder of an old straw and on the tips
    // which curl back. Upright leaves turn less, so three sections can
    // describe a young plant. Leave the seed-bearing knots intact.
    const arch=turf && !stalk;
    const returnLeaf=tussock && !stalk;
    const deep=curl>.11 || spread>.32;
    const baseSteps=returnLeaf?(ring>.56?5:4):
      form==='meadow'?(height>.58?4:3):
      form==='fine'?(deep?4:3):form==='young'?3:joints;
    const segments=!magnified?baseSteps:returnLeaf?10:Math.max(6,baseSteps*2);
    const fold=!stalk && (form==='meadow' && i===4 || form==='fringe'&&(i===2||i===7) || tussock&&(i%9===2||magnified&&i%4===1));
    const side=i%2?1:-1;
    for(let j=0;j<=segments;j++){
      const u=j/segments;
      // A long blade turns most tightly near its tip.
      const t=arch?u+.22*u*(1-u)+(deep?.034:.014)*Math.sin(6.283185*u):returnLeaf?
        u+.076*Math.sin(6.283185*u)+.27*u*(1-u)*(1-ring):u;
      const reach=tussock && !stalk ? .08*ring*(1-t)+spread*t*(.63+.37*t):spread*(.075+.925*t*t);
      const rise=arch ? height*t*(1.62-.62*t)-.042-curl*t*t*t:
        tussock && !stalk ? height*(2.7*t*(1-t)+t*t*(1-.87*ring))-.096*(1-t)
        :height*(1.58*t-.58*t*t)-.062-curl*t*t*t;
      const linear=!magnified||stalk?1:tussock?.55:fine?.60:.69;
      const width=linear*thickness*(arch?(.92-.56*t-.2*t*t):1-.66*t*t)*(stalk && j===segments-1&&!magnified?1.85:fold?1.16:1);
      const light=stalk?.41+.62*t:arch?.18+.85*t*(1.38-.38*t):.255+.79*t*(1.51-.51*t);
      // Blades twist as they taper. Older edges turn pale on the arch.
      // The stalk keeps its original joints so that the seed head stays on it.
      const curlSide=stalk?0:side*(arch?.19+.64*t:.82*t);
      const flat=Math.sqrt(1-curlSide*curlSide);
      centreOn(x*reach*(arch?1.26:1)+z*twist*t*t,rise,z*reach*(arch?1.26:1)-x*twist*t*t);
      for(const sign of j===segments?[0]:fold?[-1,0,1]:[-1,1]){
        const offset=width*sign*flat+twist*t*t;
        const depth=reach*(arch?1.26:1)+width*(sign*curlSide+(!sign&&fold?(magnified&&tussock?.83:.49):0));
        const edge=sign*side;
        const glint=stalk?1:fold?(edge>0?.86:edge<0?.5:1.35):1+edge*.31;
        vertex(x*depth+z*offset,rise,z*depth-x*offset,tint,light*glint);
      }
    }
    if(fold)folded(start,segments);
    else strip(start,segments);
    if(magnified && tussock && stalk){
      // A compound panicle attaches to the same culm knots as its field
      // silhouette. A separate random stream preserves every later blade.
      let state=(i+1)*713;
      const pr=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
      const colour=new T.Color().lerpColors(ochre,old,.24+.24*pr());
      const at=(j,k)=>{
        const p=(start+2*j)*3+k;
        return j===segments?points[p]:(points[p]+points[p+3])*.5;
      };
      for(let j=0;j<13;j++){
        const f=(j+.45*pr())/13,along=(.53+.455*f)*segments;
        const joint=Math.floor(along),weight=along-joint;
        const on=k=>at(joint,k)*(1-weight)+at(joint+1,k)*weight;
        const u=on(0),v=on(1),d=on(2);
        centreOn(u,v,d);
        const a=j*2.4+.7*pr(),dx=Math.sin(a),dz=Math.cos(a);
        const length=(.026+.047*(1-f))*(.46+.54*pr());
        const h=.021+.056*(1-f)+.023*pr();
        const w=.00115;
        let k=points.length/3;
        vertex(u-dz*w,v,d+dx*w,colour,.68);
        vertex(u+dz*w,v,d-dx*w,colour,.79);
        vertex(u+dx*length,v+h,d+dz*length,head,.98);
        indices.push(k,k+1,k+2);
        for(let n=0;n<3;n++){
          const t=.34+.33*n,side=n%2?1:-1;
          const bx=u+dx*length*t,by=v+h*t,bz=d+dz*length*t;
          const tilt=.003+pr()*.006,scale=.62+.47*pr();
          const ex=dx*.005+dz*side*tilt,ez=dz*.005-dx*side*tilt;
          k=points.length/3;
          vertex(bx,by,bz,colour,.76);
          vertex(bx+ex*.61-dz*.0023,by+scale*.009,bz+ez*.61+dx*.0023,head,1.22);
          vertex(bx+ex*.61+dz*.0023,by+scale*.009,bz+ez*.61-dx*.0023,colour,.98);
          vertex(bx+ex,by+scale*.018,bz+ez,head,.94);
          indices.push(k,k+1,k+2,k+1,k+2,k+3);
        }
      }
    }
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
        centreOn(u,v,d);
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
  // Five cheap faces still suffice across a valley. At long focal
  // lengths each face opens into a small spray. Reuse its exact tip so
  // the grass continues to move on the same gust at every magnification.
  const across=indices.length,fineStart=points.length/3;
  if(far)for(const fan of fans){
    pliancy=fan.pliancy;
    for(let blade=0;blade<4;blade++){
      ends.push(indices.length);
      const a=fan.a+(blade===0?0:(blade-2)*.38+(roll()-.5)*.4);
      const x=Math.sin(a),z=Math.cos(a);
      const outward=blade===0?fan.spread:fan.spread*(.55+roll()*.83);
      const tall=blade===0?fan.height:fan.height*(.56+.46*roll());
      const width=.006+roll()*.008,twist=blade===0?fan.twist:(roll()-.5)*.24;
      const dry=blade===3;
      tint.copy(fan.tint).lerp(dry?old:green,dry?.35:.08*roll());
      const start=points.length/3;
      const steps=5;
      for(let j=0;j<=steps;j++){
        const t=j/steps,reach=fan.foot*(1-t)+outward*t*(.48+.52*t);
        const rise=tall*t*(1.44-.44*t)-.047*(1-t)-(dry?.128:0)*t*t*t;
        const w=width*(1-.66*t);
        centreOn(x*reach+z*twist*t*t,rise,z*reach-x*twist*t*t);
        for(const edge of j===steps?[0]:[-1,1]){
          const dx=twist*t*t+edge*w*(1-.41*t);
          const r=reach+edge*w*t*.64;
          vertex(x*r+z*dx,rise,z*r-x*dx,tint,(.22+.84*t)*(1+edge*.21));
        }
      }
      strip(start,steps);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Uint8BufferAttribute(pigment,3,true));
  geometry.setAttribute('spine',new T.Int16BufferAttribute(spine,4,true));
  // One static byte per vertex, shared by every instance of the shape.
  const plume=new Uint8Array(points.length/3);
  if(panicle>=0)plume.fill(1,panicle);
  if(far){
    plume.fill(2,fineStart);
    geometry.userData.fanPrefix=across;
    geometry.setDrawRange(0,across);
  }
  geometry.setAttribute('plume',new T.Uint8BufferAttribute(plume,1));
  geometry.setIndex(indices);
  ends.push(indices.length);
  // A quality prefix must stop on a complete blade, even when the
  // previous leaf had a fold, pinnae or a seed head.
  geometry.userData.bladeEnds=ends;
  geometry.computeVertexNormals();
  return geometry;
}

// Store both index ranges in one GPU buffer. Neither the roots nor the
// number of draws change as the camera closes in. The walking range still
// uses its original joints. Optical edges sample the same curve twice as
// often and close around a narrow roll, especially on the big tussocks.
function opticalGrass(form){
  const base=grassGeometry(form);
  if(form==='stand')return base;
  const detail=grassGeometry(form,true),offset=base.attributes.position.count;
  for(const key of Object.keys(base.attributes)){
    const a=base.attributes[key],b=detail.attributes[key];
    const values=new a.array.constructor(a.array.length+b.array.length);
    values.set(a.array);values.set(b.array,a.array.length);
    base.setAttribute(key,new T.BufferAttribute(values,a.itemSize,a.normalized));
  }
  const start=base.index.count,indices=new Uint16Array(start+detail.index.count);
  indices.set(base.index.array);
  for(let i=0;i<detail.index.count;i++)indices[start+i]=offset+detail.index.array[i];
  base.setIndex(new T.BufferAttribute(indices,1));
  base.userData.meadow={start,offset,ends:detail.userData.bladeEnds};
  base.setDrawRange(0,start);
  return base;
}

export function focusGrass(display,source,projection,bladeCount){
  const {bladeEnds,meadow}=source.userData;
  if(!meadow)return;
  // Above about 2.2× the blades are large enough to resolve the folded
  // edge. Seed heads have their own stream, so which of the blades flowers
  // never affects the resampling of another.
  const close=projection>4.1;
  const n=bladeCount??bladeEnds.length-1;
  const start=close?meadow.start:0,count=(close?meadow.ends:bladeEnds)[n];
  if(display.drawRange.start!==start||display.drawRange.count!==count)display.setDrawRange(start,count);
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
    return mix(1.,lit,sun.shadowIntensity*shadowReach(p.xy));
  #else
    return getShadowMask();
  #endif
}
`;

// A single binary handles blades, seed heads, ferns and bankside shoots.
// Size, pigment, distance and stiffness come from attributes and uniforms.
export function createGrassBlades(wind,focus,form='meadow',sun={value:new T.Vector3(-.53,.69,-.49).normalize()},sunlight={value:1},brush,optical=false){
  const [blades,,full,end,mode,flex]=shapes[form];
  const geometry=optical?opticalGrass(form):grassGeometry(form);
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
      uWildlife:focus,uPortrait:focus.portrait??{value:new T.Vector4(0,0,0,-1)},uFlower:focus.flower??{value:new T.Vector4(0,0,0,0)},uGrassSun:sun,uGrassSunlight:sunlight,uDamp:wind.wetness??{value:0}});
    shader.vertexShader=plantWind(shader,wind)+`
      attribute float plume;
      attribute vec4 spine;
      uniform float uBreeze,uGrassSunlight,uDamp,uLift,uPigment;
      uniform vec3 uGrassSun;
      uniform vec4 uWildlife,uBladeRange,uFlower,uPortrait;
      ${grassPortraitGLSL}
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=(modelMatrix*instanceMatrix[3]).xyz;
      float rootDist=distance(root,uBladeRange.z==2. ? uWildlife.xyz:cameraPosition);
      // Root-anchored variation makes every boundary irregular in world space.
      float seed=fract(dot(fract(root.xz*vec2(.371,.163)),vec2(31.85,19.74)));
      float fieldLens=${grassLensGLSL};
      float effectiveDistance=uBladeRange.z==1. ? rootDist/(1.+2.5*fieldLens) : rootDist;
      // Distance changes the width of a blade and never its height, so a
      // clump neither sprouts nor sinks as the hiker walks up to it.
      float slim=1.-smoothstep(uBladeRange.x*(.68+.32*seed),uBladeRange.y*(.78+.22*seed),effectiveDistance);
      // The broad far fans are plain up close. Narrow them to fine stems that
      // stand among the modeled blades.
      if(uBladeRange.z==3.)slim*=(plume>1.5 ? fieldLens : 1.-fieldLens)*mix(.045,1.,smoothstep(3.5+seed*2.,13.+seed*5.,rootDist));
      float fade=uLift;
      bool grassCulled=fade*slim<=.001;
      if(!grassCulled){
        if((uBladeRange.z==1. || uBladeRange.z==3.) && rootDist<3.4){
          // Only the part of a blade right at the lens thins out of view.
          vec3 near=root+mat3(modelMatrix*instanceMatrix)*transformed-cameraPosition;
          slim*=smoothstep(.09,.6,dot(near,near));
        }
        transformed-=${spineReach.toFixed(1)}*spine.xyz*(1.-slim);
        // A whole patch receives the same push. The stiffer blades catch
        // up before the heavy stems. Avoid a discontinuity at a lens swap.
        float lag=.115+.072*spine.w+.044*seed+.092*uDamp;
        float gust=windGust(root.xz,uBreeze-lag);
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
        vec2 air=bendInWind(root.xz,uBreeze-lag,gust);
        float shiver=sin(5.8*uBreeze+6.28*seed+4.1*spine.w-1.62*tip);
        vec2 lean=air*(1.+.19*spine.w)+vec2(-air.y,air.x)*(.19*shiver);
        // Rotate about the basal node, with the angle increasing towards
        // the tip. A straight push stretched tall flowering stalks most
        // when they were already leaning in the direction of the gust.
        vec2 halfTurn=lean*(.39*flex*tip/(1.+.33*tip*tip));
        float proj=dot(transformed.xz,halfTurn);
        float k=2./(1.+dot(halfTurn,halfTurn));
        float standing=max(0.,transformed.y);
        float lift=(standing-proj)*k;
        transformed.xz+=lift*halfTurn;
        transformed.y+=lift-2.*standing;
        transformed.y-=uDamp*tip*tip*.052*flex;
        transformed=bendForHiker(transformed,root,mat3(modelMatrix*instanceMatrix),flex);
        vec3 vein=mat3(instanceMatrix)*vec3(position.x,.36,position.z);
        float bladeSun=dot(vein,uGrassSun)*inversesqrt(.0001+dot(vein,vein));
        float roll=clamp(length(air)*tip*flex,0.,1.);
        vColor.rgb*=uPigment*(.91+roll*(.37+.13*shiver))*mix(1.,1.02+.16*bladeSun,uGrassSunlight);
        vColor.rgb*=mix(vec3(.76,.86,.73),vec3(1.09,1.,.94),seed);
        if(uPortrait.w>=0.){
          float stature=abs(instanceMatrix[1].y);
          float keep=portraitHeight(root,stature*.76,uWildlife.w);
          // The arch of an old straw can reach across the eye from well
          // outside the clump's foot. Test the span at the shoulder too.
          vec3 elbow=root+mat3(modelMatrix*instanceMatrix)*vec3(transformed.x*.73,0.,transformed.z*.73);
          float fringe=portraitHeight(elbow,stature*.81,uWildlife.w);
          keep=min(keep,.07+.93*fringe);
          transformed.y*=keep;
          transformed.xz*=.36+.64*keep;
        }else if(uWildlife.w>0.){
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
          if(uFlower.w>.35){
            // On the botanical walk the subject can be only 5 cm tall.
            // Keep the surrounding meadow and a rim of fine basal shoots.
            float side=length(root.xz-uFlower.xz);
            fade*=mix(.028,1.,smoothstep(.63*uFlower.w,uFlower.w+.36,side));
          }else fade*=1.-.84*pressure;
        }
        transformed*=fade;
      }
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      if(grassCulled){mvPosition.z=1e6;gl_Position=vec4(2.,2.,2.,1.);}
    `);
  };
  return {geometry,material,blades,range,full,end};
}
