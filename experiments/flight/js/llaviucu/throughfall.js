// The upper millimetres of an epiphyte can shed a drop long before the
// whole cushion is wet. Keep that memory through a change in weather.
// All stores are fractions in the game's compressed storm, not rainfall
// measurements. A small reserve seeds a visit made just after a shower.
import {DynamicDrawUsage,InstancedMesh,Matrix4,ShaderMaterial,SphereGeometry,Vector2,Vector3} from '../../vendor/three.module.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const wetting=sky=>clamp((sky?.rainHere??sky?.rain??0)+.5*(sky?.hailHere??sky?.hail??0));
export function sponge(sky,out=new Vector2()){
  const rain=wetting(sky),wet=sky?.wetness??0;
  return out.set(clamp(.91*wet+.42*rain),clamp(.58*wet));
}
export function soak(state,sky,dt){
  const rain=wetting(sky);
  // Intercept incoming rain first. Then water can soak into the cushion
  // or drain. A clearing sky never adds water back to the outer film.
  const film=state.x+(1-state.x)*(1-Math.exp(-1.6*rain*dt));
  const intake=Math.max(0,film-state.y)*(1-Math.exp(-.19*dt));
  const drain=.088+.19*Math.max(0,film-.65);
  state.x=clamp((film-intake)*Math.exp(-drain*dt));
  state.y=clamp((state.y+intake)*Math.exp(-.014*dt));
  return state;
}

// Find low points on the overhanging edge of the actual moss geometry.
// The bare underside is often buried in wood. Prefer outlying fronds.
// Choose one support in each sector, once per shared mesh, at every LOD.
const tips=new WeakMap(),crowns=new WeakMap();
const rows=4,cols=6;
export function rimTips(geometry){
  let points=tips.get(geometry);
  if(points)return points;
  const {position:a,uv}=geometry.attributes;
  const scores=Array(n).fill(-Infinity),cap=Array(rows*cols);
  // A few small beads stay on the highest actual frond in each patch.
  // Break ties by height, so no random numbers enter the game sequence.
  points=scores.map(()=>new Vector3());
  for(let i=0;i<a.count;i++){
    // The outer corners of a graded shoot are transparent. Its centre
    // and apical leaf are solid and stay attached at every lens power.
    const u=uv?.getX(i);
    if(u< -7.5 && u> -11.5 && Number.isInteger(u))continue;
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
    const angle=Math.atan2(z,x)+Math.PI;
    const j=Math.min(n-1,Math.floor(angle*n/(2*Math.PI)));
    const ix=Math.floor((x+.268)*cols/.536),iz=Math.floor((z+.21)*rows/.42);
    if(y>0&&ix>=0&&iz>=0&&ix<cols&&iz<rows){
      const k=ix+iz*cols;
      if(!cap[k]||y>cap[k].y)(cap[k]??=new Vector3()).set(x,y,z);
    }
    const score=.78*Math.hypot(x,z)-y;
    if(score>scores[j]){
      points[j].set(x,y,z);
      scores[j]=score;
    }
  }
  tips.set(geometry,points);
  crowns.set(geometry,cap.filter(Boolean));
  return points;
}

// Mass grows slowly, surface tension draws out a neck, then the drop
// detaches. The fall has its own origin, even if a higher LOD comes in.
export function dropPose(mass,age=0){
  const r=.0033*Math.cbrt(mass);
  const stretch=age>0?1+.12*Math.sin(57*age):1+.76*mass**4;
  return {width:r/Math.sqrt(stretch),height:r*stretch,
    fall:age>0?.00581+.023*age+4.905*age*age:r*stretch};
}

const limit=4,n=7,sprayLimit=16,fallLimit=limit*n;
const fract=x=>x-Math.floor(x);
function dropBatch(){
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      #include <logdepthbuf_pars_vertex>
      varying vec3 viewNormal;
      void main(){
        mat3 axes=mat3(instanceMatrix);
        vec3 scale2=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
        viewNormal=normalize(mat3(modelViewMatrix)*axes*(normal/max(vec3(.000000001),scale2)));
        vec3 p=position;
        float neck=smoothstep(1.08,1.62,sqrt(scale2.y/scale2.x));
        p.xz*=1.-.29*neck*smoothstep(-.16,1.,p.y);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec3 viewNormal;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 N=normalize(viewNormal);
        float rim=pow(1.-abs(N.z),2.);
        float sky=smoothstep(.21,.66,N.y);
        float glint=pow(max(0.,dot(N,normalize(vec3(-.31,.51,.8)))),28.);
        float caustic=pow(max(0.,dot(N,normalize(vec3(.16,-.56,.81)))),8.);
        vec3 light=mix(vec3(.022,.056,.031),vec3(.47,.65,.73),sky);
        gl_FragColor=vec4(light+vec3(.63,.76,.84)*(.82*rim+.77*caustic)+glint*2.1,clamp(.53+.48*rim+.63*glint+.22*caustic,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh=new InstancedMesh(new SphereGeometry(1,10,8),material,(n+rows*cols)*limit+sprayLimit+fallLimit);
  mesh.name='Llaviucu · shaken and hanging drops';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  mesh.count=0;
  return mesh;
}

function startPatch(plant,wet){
  return {
    store:wet.clone(),
    drops:Array.from({length:n},(_,i)=>{
      const seed=fract(plant.x*.9123+plant.z*.339+i*.618);
      return {mass:seed*clamp(wet.x*1.3),seed,origin:new Vector3(),age:0};
    }),
  };
}

// Scatter a cool sky glint across wet, sky-facing leaves. Only the
// cushion keeps a darker tone after the water has stopped draining.
export function wetFoliage(shader,wet){
  shader.uniforms.uRetained={value:wet};
  shader.vertexShader='uniform vec2 uRetained; varying vec2 vRain;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    vRain=vec2(0.);
    #ifdef USE_INSTANCING
      bool moss=flexion.y==2.;
      vRain.x=moss?.33*uRetained.y+.11*uRetained.x:.085*uRetained.x;
      if(uRetained.x>.02 && mvPosition.z> -24.){
        vec3 N=mat3(modelViewMatrix)*mat3(instanceMatrix)*normal;
        vec3 V=normalize(-mvPosition.xyz);
        vec3 halfLight=normalize(V+mat3(viewMatrix)*vec3(-.28,.94,-.19));
        float angle=dot(N,halfLight)*inversesqrt(max(.00001,dot(N,N)));
        float shimmer=pow(clamp(angle,0.,1.),24.);
        // Droplets sit on the shoots. The fine felt below absorbs
        // water and darkens, with little of the sky glint of a leaf.
        vRain.y=shimmer*uRetained.x*(uv.x< -11.5?.014:moss?.17:.11)*(1.-smoothstep(8.,24.,-mvPosition.z));
      }
    #endif
  `);
  shader.fragmentShader='varying vec2 vRain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    diffuseColor.rgb=diffuseColor.rgb*(1.-vRain.x)+vRain.y*vec3(.71,.87,1.);
  `);
}

// Work only on the nearby, visible cushions. Droplets are much smaller
// than a few steps of float precision here. Keep the batch by the eye.
export function createThroughfall(world){
  const wet=new Vector2(),place=new Matrix4(),point=new Vector3();
  const patches=[],spray=[],falling=[];
  let last,states=new WeakMap(),mesh,fallen=0,landed=0,impact=null;
  // At a reversal the head is almost still. Release on the way through
  // centre, with successive throws on opposite sides. Store the origin
  // in world space once so a wing or a camera cannot carry a free drop.
  function shedDrops(b,dt,elapsed=b.actT){
    if(!(dt>0) || last===undefined || elapsed<.175 || elapsed>.7)return;
    for(let i=1;i<=7;i++){
      const age=elapsed-(.105+.07*i);
      if(age<0 || age>=dt)continue;
      const head=b.model.group.getObjectByName('Head');
      if(!head)return;
      const h=b.sp.head,sign=i%2?1:-1;
      for(let k=0;k<(i<5?2:1)&&spray.length<sprayLimit;k++){
        const angle=2.39996*(3*i+k);
        const p=new Vector3(h.r*.54*sign,h.up+h.r*(k?.48:.79),-h.forward+h.r*.22*Math.sin(angle));
        head.localToWorld(p);
        const speed=(.53+.17*Math.sin(angle))*(1-.049*i);
        const c=Math.cos(b.heading),s=Math.sin(b.heading);
        const across=speed*sign,along=.43*Math.cos(angle);
        const v=new Vector3(across*c-along*s,.39+.38*Math.sin(angle+.8),across*s+along*c);
        spray.push({p,v,born:last+dt-age,r:.00135*(1-.063*i)*(k?.74:1)});
      }
    }
  }
  function select(visible){
    patches.length=0;
    for(const p of visible){
      if(p.id!=='moss'||p.distance>=13)continue;
      patches.push(p);
    }
    patches.sort((a,b)=>a.distance-b.distance);
    patches.length=Math.min(limit,patches.length);
  }
  function drawDrop(drop,shape,eye){
    const {width,height,fall}=shape;
    point.subVectors(drop.origin,eye);
    point.y-=fall;
    place.makeScale(width,height,width).setPosition(point);
    mesh.setMatrixAt(mesh.count++,place);
  }
  function advanceDrops(dt,eye){
    // A turn can hide the branch after a bead breaks away. Carry the
    // free drop to its original landing point even when that happens.
    let nearest=5.5**2;
    for(let i=falling.length-1;i>=0;i--){
      const drop=falling[i];
      drop.age+=dt;
      const {origin,floor,seed}=drop,shape=dropPose(1,drop.age);
      if(origin.y-shape.fall-shape.height>floor){
        drawDrop(drop,shape,eye);
        continue;
      }
      falling.splice(i,1);
      drop.age=drop.mass=0;
      landed++;
      const d=(origin.x-eye.x)**2+(origin.z-eye.z)**2+(floor-eye.y)**2;
      if(d<nearest && origin.y-floor>.12){
        nearest=d;
        impact={x:origin.x,y:floor,z:origin.z,height:origin.y-floor,seed};
      }
    }
  }
  function update(time,sky,eye,enabled,reduced=false){
    impact=null;
    if(mesh)mesh.visible=false;
    if(!enabled){
      if(last!==undefined){states=new WeakMap();last=undefined;}
      spray.length=falling.length=0;
      wet.set(0,0);
      return;
    }
    if(reduced){sponge(sky,wet);last=undefined;spray.length=falling.length=0;return;}
    const reset=last===undefined||time<last||time-last>1;
    const dt=reset?0:time-last;
    if(reset){
      sponge(sky,wet);
      states=new WeakMap();
      spray.length=falling.length=0;
    }else soak(wet,sky,dt);
    last=time;
    const dripping=patches.length && wet.x>=.018;
    if(!dripping && !spray.length && !falling.length)return;
    if(!mesh){mesh=dropBatch();world.vegetationGroup.add(mesh);}
    mesh.count=0;
    mesh.matrix.makeTranslation(eye.x,eye.y,eye.z);
    mesh.matrixWorldNeedsUpdate=true;
    advanceDrops(dt,eye);
    for(let i=spray.length-1;i>=0;i--){
      const drop=spray[i],t=Math.max(0,time-drop.born);
      if(t>=.26){spray.splice(i,1);continue;}
      point.subVectors(drop.p,eye).addScaledVector(drop.v,t);
      point.y-=4.905*t*t;
      const size=drop.r*clamp((.26-t)/.07);
      mesh.setMatrixAt(mesh.count++,place.makeScale(size,size*(1+.78*t),size).setPosition(point));
    }
    if(dripping)for(const p of patches){
      let state=states.get(p);
      if(!state||time-state.last>1){
        state=startPatch(p,wet);states.set(p,state);
      }
      state.last=time;
      const store=soak(state.store,sky,dt),points=rimTips(p.mesh.geometry);
      const crown=crowns.get(p.mesh.geometry);
      if(p.distance<6 && store.x>.11)for(let i=0;i<crown.length;i++){
        const tip=crown[i],size=fract(i*.618+tip.x*11.6);
        const r=.0022*Math.sqrt(clamp((store.x-.11-.31*size)*1.74))*(.61+.47*size);
        if(r<.00047)continue;
        point.copy(tip).applyMatrix4(p.matrix).sub(eye);
        point.y+=.42*r;
        mesh.setMatrixAt(mesh.count++,place.makeScale(r,.75*r,r).setPosition(point));
      }
      for(let i=0;i<n;i++){
        const drop=state.drops[i];
        if(drop.age>0)continue;
        const {seed,origin}=drop;
        const supply=clamp((store.x-.32-.24*seed)*2.3);
        if(supply>0)drop.mass=Math.min(1,drop.mass+dt*supply*(.78-.46*seed));
        else drop.mass=Math.max(0,drop.mass-dt*.26);
        if(drop.mass<.012)continue;
        origin.copy(points[i]).applyMatrix4(p.matrix);
        if(drop.mass>=1 && falling.length<fallLimit){
          drop.age=.00001;
          drop.floor=Math.max(world.sampleHeight(origin.x,origin.z),
            world.sampleWaterLevel?.(origin.x,origin.z)??-Infinity);
          store.x=Math.max(0,store.x-.018);
          falling.push(drop);
          fallen++;
        }
        drawDrop(drop,dropPose(drop.mass,drop.age),eye);
      }
    }
    if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.visible=true;}
  }
  return {wet,select,shedDrops,update,get impact(){return impact;},diagnostics:()=>({
    film:wet.x,interior:wet.y,near:patches.length,beads:mesh?.visible?mesh.count:0,fallen,landed,falling:falling.length,spray:spray.length,
  })};
}
