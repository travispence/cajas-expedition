import * as THREE from '../vendor/three.module.js';
import {crownAt,windAt} from './landscape-weather.js';

const capacity=240;
const fract=x=>x-Math.floor(x);

// Read the same alpha cutout the player sees. Corners of a textured
// spray are often clear. Cache a small mask once per local leaf sheet.
const masks=new WeakMap();
function opaqueLeaf(map){
  if(!map?.image)return null;
  if(masks.has(map))return masks.get(map);
  const canvas=document.createElement('canvas');
  const w=canvas.width=map.image.width,h=canvas.height=map.image.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return null;
  ctx.drawImage(map.image,0,0,w,h);
  const data=ctx.getImageData(0,0,w,h).data;
  const alpha=new Uint8Array(w*h);
  for(let i=0;i<alpha.length;i++)alpha[i]=data[4*i+3];
  const inside=(u,v)=>{
    const x=Math.min(w-1,Math.floor(u*w)),y=Math.min(h-1,Math.floor((map.flipY?1-v:v)*h));
    return alpha[y*w+x]>153;
  };
  masks.set(map,inside);
  return inside;
}

// Retain barycentric weights. During a gust the three vertices of
// a leaf move by slightly different amounts. The bead stays on it.
export function canopyTips(crown,inside){
  const {position,uv}=crown.attributes,index=crown.index;
  if(!inside || !uv || !index)return [];
  const tips=[];
  for(let i=0;i<12;i++){
    let best;
    for(let k=0;k<3;k++){
      const tri=3*Math.floor((i+.19+.26*k)*index.count/36);
      const a=index.getX(tri),b=index.getX(tri+1),c=index.getX(tri+2);
      let candidate;
      const h=[position.getY(a),position.getY(b),position.getY(c)];
      const u=[uv.getX(a),uv.getX(b),uv.getX(c)],v=[uv.getY(a),uv.getY(b),uv.getY(c)];
      const on=(x,y,z)=>inside(x*u[0]+y*u[1]+z*u[2],x*v[0]+y*v[1]+z*v[2]);
      for(let j=0;j<30;j++){
        const t=Math.sqrt(.08+.84*fract(.618034*j+i*.34));
        const x=1-t,y=t*(.07+.86*fract(.41421*j+.19*k)),z=t-y;
        if(!on(x,y,z))continue;
        const height=x*h[0]+y*h[1]+z*h[2];
        if(!candidate || height<candidate.height)candidate={weights:[x,y,z],height};
      }
      if(!candidate)continue;
      // Walk downhill inside this one blade, stopping at its first clear
      // texel. The lowest vertex itself may be far outside the silhouette.
      const corner=h.indexOf(Math.min(...h));
      const step=candidate.weights.map((w,j)=>((j===corner?1:0)-w)/224);
      let weights=candidate.weights;
      for(let j=0;j<32;j++){
        const next=weights.map((w,i)=>w+step[i]);
        if(!on(...next))break;
        weights=next;
      }
      const p=new THREE.Vector3(),pa=new THREE.Vector3().fromBufferAttribute(position,a);
      const pb=new THREE.Vector3().fromBufferAttribute(position,b);
      const pc=new THREE.Vector3().fromBufferAttribute(position,c);
      p.addScaledVector(pa,weights[0]).addScaledVector(pb,weights[1]).addScaledVector(pc,weights[2]);
      const normal=pb.sub(pa).cross(pc.sub(pa)).normalize();
      best={p,h,weights,normal};
      break;
    }
    if(best)tips.push(best);
  }
  return tips;
}

export function onLeaf(drop,t,gain,out){
  const {tip,root,canopy,relief,anchor}=drop;
  out.copy(anchor);
  for(let j=0;j<3;j++){
    const w=crownAt(root.x,root.z,tip.h[j],t,gain,canopy,relief,0);
    const weight=tip.weights[j]*root.h;
    out.x+=w.x*weight;out.z+=w.z*weight;
  }
  return out;
}

// While gathering, the bead follows the branch. After release it
// keeps the leaf's velocity, loses it to drag and falls independently.
const previous=new THREE.Vector3();
export function fallingBead(drop,clock,gain,point){
  const {period,wait,seed,root,canopy,relief}=drop;
  const cycle=Math.floor(clock/period+seed);
  const release=(cycle-seed)*period+wait;
  const t=clock-release;
  drop.age=t;
  if(t<0){
    onLeaf(drop,clock,gain,point);
    return Math.cbrt(Math.max(0,1+t/wait));
  }
  if(drop.release!==release){
    drop.release=release;
    onLeaf(drop,release,gain,drop.start);
    onLeaf(drop,release-.025,gain,previous);
    drop.v.subVectors(drop.start,previous).multiplyScalar(40);
    const air=windAt(root.x,root.z,release,gain,canopy,relief);
    drop.v.x+=.31*air.x;drop.v.z+=.31*air.z;
  }
  point.copy(drop.start).addScaledVector(drop.v,.38*(1-Math.exp(-t/.38)));
  point.y-=4.905*t*t;
  return 1;
}

export function canopyRain(trees,clock,wetness,world,firstLower){
  const points=[],tips=new WeakMap(),point=new THREE.Vector3(),size=new THREE.Vector2();
  const positions=new THREE.BufferAttribute(new Float32Array(capacity*3),3);
  const beads=new THREE.BufferAttribute(new Float32Array(capacity*4),4);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',positions.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('bead',beads.setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const uViewportHeight={value:720};
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{wetness,uViewportHeight},
    vertexShader:`
      uniform float wetness,uViewportHeight;
      attribute vec4 bead;
      varying float alpha,stretch;
      varying vec2 down;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float d=length(p.xyz);
        float span=bead.x*.5*uViewportHeight*projectionMatrix[1].y/max(.05,-p.z);
        vec2 vertical=viewMatrix[1].xy-p.xy*viewMatrix[1].z/min(-.05,p.z);
        float projection=length(vertical);
        down=projection>.001 ? vec2(-vertical.x,vertical.y)/projection : vec2(0.,1.);
        stretch=bead.z*min(1.,projection);
        alpha=smoothstep(.14,.72,wetness-bead.y*.34)*smoothstep(.19,1.05,span)
          *(1.-smoothstep(4.,12.,d))*smoothstep(.28,.7,d)*bead.w;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(span*(1.+.57*stretch),1.,56.);
      }`,
    fragmentShader:`
      varying float alpha,stretch;
      varying vec2 down;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        vec2 q=vec2(dot(uv,vec2(down.y,-down.x)),dot(uv,down));
        // Surface tension pulls a neck towards the leaf. As soon as
        // the bead is free the weight returns to the centre.
        q.x*=1.+stretch*(.38+.87*(1.-smoothstep(-.87,.28,q.y)));
        float r=length(q);
        float rim=smoothstep(.68,.98,r);
        float flash=1.-smoothstep(.04,.34,length(q+vec2(.29,.24)));
        float sky=smoothstep(-.06,.69,q.y+.22*q.x+.15*r);
        float caustic=1.-smoothstep(.0,.2,abs(r-.74)+.44*abs(q.x-.16)+.48*max(0.,-q.y));
        vec3 hue=mix(vec3(.075,.16,.113),vec3(.71,.84,.92),sky);
        hue+=.72*flash+.38*caustic+.31*rim;
        gl_FragColor=vec4(hue,alpha*(.63+.15*rim+.35*flash)*(1.-smoothstep(.84,1.,r)));
      }`,
  });
  const drops=new THREE.Points(geometry,material);
  drops.onBeforeRender=renderer=>{uViewportHeight.value=renderer.getDrawingBufferSize(size).y;};
  drops.frustumCulled=drops.matrixAutoUpdate=false;
  drops.name='Dripping Polylepis leaves';
  function fill(candidates,eye,cuts){
    points.length=0;
    for(const tree of candidates){
      if(Math.hypot(tree.x-eye.x,tree.z-eye.z)>14 || cuts.cutAt(tree)?.felled)continue;
      const crown=trees.forms[tree.habit][1];
      if(!tips.has(crown)){
        const map=tree.habit<firstLower?trees.paperCrown.map:trees.barkMaps.arbor??trees.crown.map;
        tips.set(crown,canopyTips(crown,opaqueLeaf(map)));
      }
      const canopy=world.vegetation.windCanopy(tree.x,tree.z);
      const relief=world.vegetation.windExposure(tree.x,tree.z);
      for(const tip of tips.get(crown)){
        const anchor=tip.p.clone().applyMatrix4(tree.matrix);
        const floor=Math.max(world.sampleHeight(anchor.x,anchor.z),world.sampleWaterLevel(anchor.x,anchor.z)??-Infinity);
        if(anchor.y-floor<.08)continue;
        const seed=fract(anchor.x*.273+anchor.y*.561+anchor.z*.167);
        const wait=1.06+2.31*seed;
        const period=wait+Math.sqrt((anchor.y-floor)/4.905);
        const normal=tip.normal.clone().transformDirection(tree.matrix);
        points.push({root:tree,tip,anchor,normal,seed,period,wait,canopy,relief,start:new THREE.Vector3(),v:new THREE.Vector3()});
        if(points.length===capacity)return;
      }
    }
  }
  function update(eye){
    drops.matrix.makeTranslation(eye.x,eye.y,eye.z);
    drops.matrixWorldNeedsUpdate=true;
    let n=0;
    for(const drop of points){
      if(wetness.value<=.14+drop.seed*.34)continue;
      const growth=fallingBead(drop,clock.value,clock.gain.value,point);
      point.sub(eye);
      if(point.lengthSq()>144 || growth<.02)continue;
      const diameter=(.0036+.0017*drop.seed)*growth;
      const stretch=drop.age<0 ? .19+.81*growth**8 : Math.max(0,1-drop.age*14);
      // The two-sided sheet itself fades edge-on, ahead of the alpha test.
      const facing=Math.abs(point.dot(drop.normal))/Math.max(.01,point.length());
      const visible=drop.age<0 ? THREE.MathUtils.smoothstep(facing,.12,.24) : 1;
      if(!visible)continue;
      positions.setXYZ(n,point.x,point.y-diameter*(.36+.27*stretch),point.z);
      beads.setXYZW(n++,diameter,drop.seed,stretch,visible);
    }
    geometry.setDrawRange(0,n);
    if(n){positions.needsUpdate=true;beads.needsUpdate=true;}
  }
  return {drops,fill,update};
}
