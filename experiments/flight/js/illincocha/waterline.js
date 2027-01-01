// Contact geometry for one 40 cm bed under the lens. The generator
// supplies millimetre paths in the same local coordinates as its leaves.
// The surface is translucent, and never contributes to depth or picking.
import {BufferGeometry,Float32BufferAttribute,Mesh,ShaderMaterial,DoubleSide,Color,Vector3} from '../../vendor/three.module.js';
import { FLOW } from '../weather-field.js';
import {bedMotionGLSL,bedUniforms} from './water-motion.js';

export function waterline(){
  // Positive shore.y packs surface type plus opacity (0 = meniscus,
  // 1 = pad rim, 2 = diffuse shade, 3 = ripples). The x and zw values
  // are distance across the band and normal. Negative tags use xzw for
  // pigment instead (-1 = submerged tissue, -2 = virtual reflection).
  const p=[],t=[],idx=[],mirrorIds=[];
  function echo(a,b,c,d){
    mirrorIds.push(a,b,c);
    if(d!==undefined)mirrorIds.push(c,d,a);
  }
  function point(x,z,r,a,nx=0,nz=0){
    p.push(x*.001,0,z*.001);
    t.push(r,a,nx,nz);
    return p.length/3-1;
  }
  // Fine glints fade inside the inscribed circle, before the edge of
  // the same water footprint required for a placeable plant.
  for(const x of [-279,279])for(const z of [-279,279])point(x,z,0,3);
  idx.push(0,1,2,1,2,3);
  // A continuous, narrow band follows the curvature of each stalk.
  function trail(path,width,shade,lip=true){
    const n=path.length;
    for(let j=0;j<n;j++){
      const q=path[j],u=path[Math.max(j-1,0)],v=path[Math.min(j+1,n-1)];
      const a=Math.atan2(v.z-u.z,v.x-u.x),x=-Math.sin(a),z=Math.cos(a);
      const dip=Math.max(0,Math.min(1,1+.36*q.y));
      for(const sign of [-1,1]){
        const k=point(q.x+sign*x*width,q.z+sign*z*width,sign,(lip?0:2)+shade*dip,x,z);
        if(j&&sign>0)idx.push(k-3,k-1,k,k-3,k,k-2);
      }
    }
  }
  function pool(q,a,w,h,shade,pad=false){
    shade+=pad?1:w>6?2:0;
    const x=Math.cos(a),z=Math.sin(a);
    const base=point(q.x,q.z,0,shade);
    for(let j=0;j<16;j++){
      const b=Math.PI*j/8,c=Math.cos(b),s=Math.sin(b);
      const i=point(q.x+x*w*c-z*h*s,q.z+z*w*c+x*h*s,1,shade,x*c-z*s,z*c+x*s);
      idx.push(base,i,j===15?base+1:i+1);
    }
  }
  // Retain only surfaces that reach the water or rise far enough to
  // reflect. The shader projects them for the current viewing angle.
  function project(shape,mirror){
    const {position,color}=shape.attributes;
    const ids=mirror&&mirrorIds.length ? mirrorIds : shape.index.array;
    const copy=new Uint16Array(position.count);
    for(let i=0;i<ids.length;i+=3){
      const a=position.getY(ids[i]),b=position.getY(ids[i+1]),c=position.getY(ids[i+2]);
      if(mirror?Math.max(a,b,c)<.002:Math.min(a,b,c)>=-.00016)continue;
      for(let j=i;j<i+3;j++){
        const k=ids[j];
        if(!copy[k]){
          p.push(position.getX(k),position.getY(k),position.getZ(k));
          t.push(color.getX(k),mirror?-2:-1,color.getY(k),color.getZ(k));
          copy[k]=p.length/3;
        }
        idx.push(copy[k]-1);
      }
    }
  }
  function geometry(shape,body){
    project(shape,false);
    // For the dense whorls, use a subset of the real serrated leaves.
    // The buttercup's upright blooms use the aligned shore proxy.
    project(mirrorIds.length?shape:body,true);
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(p,3));
    g.setAttribute('shore',new Float32BufferAttribute(t,4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  return {trail,pool,echo,geometry};
}

export function marginMesh(world,geometry,currents){
  // Borrow, never change, the lake's current lighting and wave clock.
  const lake=world.waterGroup?.children.find(m=>m.material?.uniforms?.uMilfoilRow)?.material.uniforms;
  // Put the contact sheet 0.15 mm above the opaque plane, below even
  // the rolled pad margins. At grazing angles use the same slope bias
  // as the lake, with one further depth unit to avoid self-intersection.
  const material=new ShaderMaterial({
    uniforms:{
      ...(currents??bedUniforms(lake)),
      uTime:lake?.uTime??{value:0},
      uWaves:lake?.uWaves??{value:null},
      uSky:lake?.uSky??{value:new Color(0xb6c6c8)},
      uSun:lake?.uSun??{value:new Vector3(-.6,.6,-.5)},
      uSunStrength:lake?.uSunStrength??{value:1},
    },
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      ${bedMotionGLSL}
      attribute vec4 shore;
      uniform float uTime;
      varying vec4 vShore;
      varying vec2 vLocal;
      varying float vDepth;
      void main(){
        vec3 moving=shore.y>2.9?position:waterFlex(position,modelMatrix);
        vLocal=moving.xz*1000.;
        vec2 wet=moving.xz;
        vDepth=-moving.y*1000.;
        if(shore.y>2.9){
          vec2 dir=vec2(${FLOW.x},${FLOW.z});
          vec2 offset=(mat3(modelMatrix)*position).xz;
          vShore=vec4(shore.xy,dot(offset,dir),dot(offset,vec2(-dir.y,dir.x)));
        }else if(shore.y<0.){
          vShore=shore;
          // Work in the patch frame to keep
          // the last tenths of a millimetre at the lake's world elevation.
          vec3 at=cameraPosition-modelMatrix[3].xyz-mat3(modelMatrix)*vec3(moving.x,0.,moving.z);
          vec3 eye=normalize(at);
          vec2 ray=vec2(dot(eye,normalize(modelMatrix[0].xyz)),dot(eye,normalize(modelMatrix[2].xyz)));
          if(shore.y< -1.5){
            wet+=moving.y*ray/max(.27,eye.y);
            vec2 ripple=wet*1000.;
            float wave=sin(dot(ripple,vec2(.037,.15))+uTime*2.1);
            float chop=sin(dot(ripple,vec2(-.31,.043))-uTime*3.6);
            wet+=moving.y*vec2(.067*wave+.069*chop,.067*chop);
            vLocal=wet*1000.;
          }else{
            // Snell's law at the air-to-water boundary.
            ray*=.751;
            wet-=moving.y*ray/sqrt(1.-dot(ray,ray));
          }
        }else{
          vShore=vec4(shore.xy,normalize(modelMatrix[0].xz)*shore.z + normalize(modelMatrix[2].xz)*shore.w);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(wet.x,.00015,wet.y,1.);
      }
    `,
    fragmentShader:`
      varying vec4 vShore;
      varying vec2 vLocal;
      varying float vDepth;
      uniform vec3 uSky,uSun;
      uniform sampler2D uWaves;
      uniform float uSunStrength,uTime;
      void main(){
        if(vShore.y>2.9){
          vec2 v=vShore.zw;
          vec2 swell=texture2D(uWaves,v*vec2(1.67,2.1)-uTime*vec2(.13,.025)).zw-.5;
          vec2 c=mat2(.31,.95,-.95,.31)*v;
          vec2 ripple=texture2D(uWaves,c*vec2(9.87,4.73)+.128*swell-uTime*vec2(.28,.012)).zw-.5;
          vec2 crossing=texture2D(uWaves,v*vec2(12.1,15.46)+.026*ripple-vec2(.23*uTime,0.)).xy-.5;
          float fade=1.-smoothstep(129.,275.,length(vLocal));
          float slope=ripple.x+.51*crossing.y+.36*swell.x;
          float sky=smoothstep(.11,.57,slope);
          float sun=smoothstep(.39,.69,slope+.56*crossing.x);
          float trough=smoothstep(.09,.48,-slope);
          float glint=.073*sky+.175*sun*uSunStrength;
          vec3 shade=.028*uSky*vec3(.39,.91,1.);
          gl_FragColor=vec4(mix(shade,uSky,step(.0,slope)),fade*(glint+.105*trough));
        }else if(vShore.y< -1.5){
          if(vDepth>=0.)discard;
          float slow=sin(dot(vLocal,vec2(.11,.082))+uTime*.71);
          float waves=sin(dot(vLocal,vec2(.48,.81))+1.9*uTime+1.54*slow+.91*sin(vLocal.y*.27));
          float reflectance=(.31+.102*waves+.076*slow)*exp(.044*vDepth);
          vec3 leaf=vShore.xzw*(.28*uSky+.134*uSunStrength);
          gl_FragColor=vec4(leaf,reflectance);
        }else if(vShore.y<0.){
          if(vDepth<0.)discard;
          float transmission=.43*exp(-vDepth*.26)*(1.-smoothstep(1.7,5.,vDepth));
          vec3 leaf=vShore.xzw*vec3(.46,.59,.47);
          gl_FragColor=vec4(leaf*(.47*uSky+.61*uSunStrength),transmission);
        }else{
          float r=abs(vShore.x);
          float fall=1.-smoothstep(.04,1.,r);
          vec2 lateral=vShore.zw*sign(vShore.x)/max(.01,length(vShore.zw));
          float light=clamp(dot(lateral,uSun.xz),0.,1.);
          float slow=sin(dot(vLocal,vec2(.11,.082))+uTime*.71);
          float wave=.57+.43*sin(dot(vLocal,vec2(.54,.62))+uTime*1.8+1.4*slow);
          bool pad=vShore.y>1.;
          float rim=(pad ? .62 : .42)+.074*wave;
          float crest=1.-smoothstep(.009,pad ? .13 : .17,abs(r-rim));
          float gleam=crest*(.16+.96*light*light)*wave*(.79+.21*slow);
          vec3 deep=vec3(.007,.022,.016)*uSky;
          float a=fall*fract(vShore.y)*.69;
          float edge=vShore.y<2. ? gleam*fract(vShore.y)*(.29+.33*min(1.,uSunStrength)) : 0.;
          gl_FragColor=vec4(mix(deep,uSky,edge/(a+edge+.0001)),a+edge);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new Mesh(geometry,material);
  mesh.name='Illincocha · plant silhouettes on water';
  mesh.matrixAutoUpdate=false;
  mesh.raycast=()=>{};
  return mesh;
}
