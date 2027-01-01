// Wind and a visitor load meet on the low, fruit-bearing arms of a tree.
// Never move the survey markers or the route a bird flies. A small translation
// is shared by the end of the limb, the fruit and the bird's planted feet.
import {Vector3,Vector4,Uint8BufferAttribute} from '../../vendor/three.module.js';
import {windAt,crownAt,fieldTime} from '../landscape-weather.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ramp=x=>{const k=clamp(x);return k*k*(3-2*k);};

// Distances are local to the generator, in metres. Load travels down a limb,
// not through an unrelated branch on the other side of the same tree.
// The rigid centre includes the Miconia fruit, 25 cm ahead and 10 cm up.
const grip=.34,hinge=1.09;
export function branchWeight(d){
  return 1-ramp((d*d-grip*grip)/(hinge*hinge-grip*grip));
}

// A short damped response to arrival and release. This describes a game
// bough. The timing is a visual interpretation, not a measured stiffness.
export function landingLoad(age){
  return 1-Math.exp(-10*age)*(Math.cos(18*age)-.37*Math.sin(18*age));
}
export function releaseLoad(age){
  return Math.exp(-7.8*age)*Math.cos(18*age)*(1-ramp((age-.43)/.2));
}

// Use an existing geometry's local height at all levels of detail. The
// low forks carrying epiphytes stay fixed, as do the frog's seat, root
// cushions, fruit and nectar contacts until a specific bough is loaded.
export function forestFlex(geometry,form){
  const pos=geometry.attributes.position;
  const attr=new Uint8Array(pos.count*2);
  const tree=form.kind==='tree',h=form.height;
  const rigid=form.kind==='log'||['moss','passiflora','piper','baccharis'].includes(form.id);
  const reach=tree?.025*h:form.kind==='epiphyte'?.012:form.kind==='wetland'?.11:.054;
  // Channel Y tags the support. Only ground vegetation can be brushed.
  const arm=tree?1:form.kind==='epiphyte'?3:0;
  if(form.id==='moss')for(let i=0;i<pos.count;i++)attr[2*i+1]=2;
  for(let i=0;!rigid&&i<pos.count;i++){
    const y=form.id==='lichen'?-pos.getY(i):pos.getY(i);
    const f=tree?ramp((y-4)/Math.max(1,h-4)):clamp(y/Math.max(.1,h));
    attr[2*i]=Math.round(255*Math.min(1,f*f*reach/.48));
    attr[2*i+1]=arm;
  }
  // Each fruit is made from separate vertices. Keep the pedicel, leaf
  // and neighbouring berries intact when a bird takes one from a batch.
  geometry.userData.ripe?.forEach(({first,end},k)=>{
    for(let i=first;i<end;i++)attr[2*i+1]=4+k;
  });
  geometry.setAttribute('flexion',new Uint8BufferAttribute(attr,2,false));
}

// Three residents in the mixed flock can be coming and going together.
// Keep one previous support per bird until it has sprung back.
const limit=6;
export function createBoughs(world){
  const origins=Array.from({length:limit},()=>new Vector4());
  const bends=Array.from({length:limit},()=>new Vector4());
  const harvest=Array.from({length:3},()=>new Vector3());
  const uniforms={uPerches:{value:origins},uLoads:{value:bends},uOccupied:{value:0},uHarvest:{value:harvest}};
  const seats=new Map();
  let departing=new WeakMap();
  let time=0,enabled=false,eye;
  function clear(){
    seats.clear();
    departing=new WeakMap();
    uniforms.uOccupied.value=0;
    for(const cluster of harvest)cluster.set(0,0,0);
    enabled=false;
  }
  function begin(elapsed,reduced,camera){
    const next=fieldTime(elapsed,world.livingSky,undefined,reduced);
    if((reduced&&enabled)||next<time)clear();
    time=next;eye=camera;
    enabled=!reduced;
    for(const state of seats.values())state.present=false;
  }
  function touch(bird,pose) {
    if(!enabled)return;
    const slot=bird.slot,flight=bird.mode==='air'?bird.path:null;
    const perched=bird.mode==='perch';
    const reaching=flight?.end==='perch'&&flight.u>.76;
    const prior=departing.get(bird);
    if(!perched&&prior){
      departing.delete(bird);
      // Carry the previous displacement into the first few centimetres
      // of flight. Release the spring under the departing toes.
      if(flight)flight.fromLimb=prior.shift.clone();
    }
    if(!slot||(!perched&&!reaching))return;
    const v=world.vegetation??{},gain=world.livingSky?.wind?.gain??1;
    const coupling=perched?1:ramp((flight.u-.76)/.24);
    if(slot.crownHeight!=null){
      const {rootX:x,rootZ:z,height:h}=slot;
      const range=eye?Math.hypot(eye.x-x,eye.z-z):0;
      const offset=crownAt(x,z,slot.crownHeight,time,gain,
        v.windCanopy?.(x,z)??0,v.windExposure?.(x,z)??1,range);
      const stem=bird.crown??={shift:new Vector3()};
      stem.shift.set(offset.x*h*coupling,0,offset.z*h*coupling);
      if(perched)departing.set(bird,stem);
      return stem.shift;
    }
    if(!slot.bearingArm)return;
    let s=seats.get(slot);
    if(!s){
      if(seats.size>=limit)return;
      s={shift:new Vector3(),rest:new Vector3(),start:time,loaded:false};
      seats.set(slot,s);
    }
    s.present=true;
    s.left=undefined;
    const air=windAt(slot.x,slot.z,time-.21,gain,
      v.windCanopy?.(slot.rootX,slot.rootZ)??v.canopy?.(slot.rootX,slot.rootZ)??.72,
      v.windExposure?.(slot.rootX,slot.rootZ)??1);
    const length=bird.sp.length??.2;
    if(perched&&!s.loaded){
      s.start=bird.act==='settle'?time:time-1;
      s.loaded=true;
    }
    const age=time-s.start;
    const load=perched?landingLoad(age):0;
    const beam=slot.twig?.59:1;
    const flex=coupling*beam*(.046+.016*(1-Math.min(1,length/.48)));
    const effort=bird.act==='pluck'?ramp((bird.actT-.38)/.4)*(1-ramp((bird.actT-1.18)/.32)):0;
    const weight=beam*(.004+Math.min(.024,.056*length))*load;
    const lateral=air.x*Math.cos(bird.heading)+air.z*Math.sin(bird.heading);
    s.shift.set(air.x*flex,-weight*(1+.29*effort)-.004*coupling*Math.hypot(air.x,air.z),air.z*flex);
    if(perched){
      departing.set(bird,s);
      // Counterbalance across the toes. During a pluck, leave the exact
      // bill trajectory to the existing feeding solver.
      const brace=bird.act==='pluck'||bird.act==='glean'?0:load;
      const roll=lateral*.107*brace;
      const check=Math.exp(-9*age)*Math.sin(18*age);
      pose.bodyRoll=(pose.bodyRoll??0)-roll;
      pose.tailRoll=(pose.tailRoll??0)+.18*lateral*brace;
      pose.tailPitch=(pose.tailPitch??0)+.19*check;
      pose.crouch=(pose.crouch??0)+.1*check;
    }
    return s.shift;
  }
  function finish(route){
    // The fruit remains gone when a branch springs back and in reduced
    // motion. Releasing the resident clears this visit's three clusters.
    for(let i=0;i<harvest.length;i++){
      const slot=route?.[i];
      if(slot)harvest[i].set(slot.rootX,slot.rootZ,slot.picked??0);
      else harvest[i].z=0;
    }
    let n=0;
    for(const [slot,s] of seats){
      if(!s.present){
        if(s.left===undefined){s.left=time;s.rest.copy(s.shift);}
        if(time-s.left>=.63){seats.delete(slot);continue;}
        s.shift.copy(s.rest).multiplyScalar(releaseLoad(time-s.left));
      }
      origins[n].set(slot.x,slot.y,slot.z,slot.twig?.x??slot.rootX);
      bends[n++].set(s.shift.x,s.shift.y,s.shift.z,slot.twig?.z??slot.rootZ);
    }
    uniforms.uOccupied.value=n;
  }
  return {begin,touch,finish,clear,uniforms};
}

export function carryBird(bird,delta){
  const path=bird.path,g=bird.model.group;
  if(path?.fromLimb&&path.u<.23)g.position.addScaledVector(path.fromLimb,1-ramp(path.u/.23));
  if(delta)g.position.add(delta);
}

// Supports in both valleys use a local influence radius. A leaf under
// inspection is much closer to its neighbouring twig than a fruiting arm.
const occupiedGLSL=`
uniform vec4 uPerches[${limit}],uLoads[${limit}];
uniform int uOccupied;
vec3 limbShift(vec3 root,vec3 local,vec2 reach){
  vec3 offset=vec3(0.);
  for(int i=0;i<uOccupied;i++){
    vec4 seat=uPerches[i], shift=uLoads[i];
    vec2 dr=root.xz-vec2(seat.w,shift.w);
    if(dot(dr,dr)<.0001){
      vec3 d=(root-seat.xyz)+local;
      offset+=shift.xyz*(1.-smoothstep(reach.x,reach.y,dot(d,d)));
    }
  }
  return offset;
}
`;

// In the numbered Illincocha trees the mesh origin is the first
// observation point. Keep the shaft and lookout fixed. On Gynoxys a
// pair of dacnis can inspect two leaves only half a metre apart.
export function bendGrove(material,boughs,bindSway){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'-grove';
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    Object.assign(shader.uniforms,boughs.uniforms);
    bindSway(shader);
    shader.vertexShader=occupiedGLSL+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        // The surrounding, unoccupied stand uses metre-sized models.
        vec3 root=(modelMatrix*instanceMatrix[3]).xyz;
        float range=distance(root.xz,uCrownEye);
        if(uCrownMotion>0. && range<124. && position.y>.45){
          float h=smoothstep(.45,4.1,position.y);
          float t=uCrownTime-.18*h;
          vec2 arm=bendInWind(root.xz,t,windGust(root.xz,t));
          float tip=sin(dot(position,vec3(1.1,1.2,1.4))+root.z*.26-5.31*t);
          transformed.xz+=(arm+vec2(-arm.y,arm.x)*.25*tip)*.18*h*h*(1.-smoothstep(45.,124.,range));
        }
      #else
        if(uCrownMotion>0.){
          vec3 root=modelMatrix[3].xyz;
          if(uOccupied>0)transformed+=limbShift(root,position,vec2(.021025,.1024));
          // Upper sprays clear the rigid snag, bark and feeding points.
          if(position.y>.91){
            float t=uCrownTime-.31;
            float h=smoothstep(.91,2.9,position.y);
            transformed.xz+=downwind*.106*h*windGust(root.xz,t);
          }
        }
      #endif
    `);
  };
  return material;
}

// The identical transformation runs on the visible stand and its depth
// casters. Crown flutter depends on position along the spray, so cutouts
// on both sides of an edge travel together. The true camera, not the sun's
// shadow camera, determines the distance at which leaf motion falls away.
export const forestBendGLSL=`
attribute vec2 flexion;
uniform vec3 uHarvest[3];
${occupiedGLSL}
#ifdef USE_INSTANCING
void swayCrown(inout vec3 p,vec3 root){
  if(flexion.y>=4.){
    for(int i=0;i<3;i++){
      if(uHarvest[i].z>flexion.y-4. && distance(root.xz,uHarvest[i].xy)<.01){
        p=vec3(0.);
        return;
      }
    }
  }
  if(uCrownMotion<=0.)return;
  vec3 local=mat3(instanceMatrix)*p;
  float range=length(root.xz-uCrownEye);
  if(flexion.x>.5 && range<122.){
    float t=uCrownTime-.12-.23*flexion.x/255.;
    float gust=windGust(root.xz,t);
    vec2 push=bendInWind(root.xz,t,gust);
    float wave=sin(dot(root.xz,vec2(.38,.76))+dot(local,vec3(1.54,.8,1.1))-4.6*t);
    vec2 side=vec2(-push.y,push.x);
    float travel=flexion.x*(.48/255.)*(1.-smoothstep(54.,122.,range));
    p.xz+=(push+side*wave*.30)*travel;
    p.y-=travel*length(push)*(.2-.11*wave);
  }
  if(flexion.y<.5 && flexion.x>0. && range<21.){
    p=bendForHiker(p,root,mat3(modelMatrix*instanceMatrix),.53);
  }
  if((flexion.y==1. || flexion.y>=4.) && uOccupied>0 && position.y>1. && position.y<5.5){
    vec3 shift=limbShift(root,local,vec2(${grip*grip},${hinge*hinge}));
    p+=vec3(dot(instanceMatrix[0].xyz,shift),dot(instanceMatrix[1].xyz,shift),
            dot(instanceMatrix[2].xyz,shift))/max(.001,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz));
  }
}
#endif
`;
