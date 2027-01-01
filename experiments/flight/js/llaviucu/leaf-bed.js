// The valley's newest litter. The older, finely broken layer remains in
// the terrain. A blade belongs to a patch of ground, even on a return walk.
import {BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Float32BufferAttribute,Frustum,Sphere,
  InstancedBufferAttribute,InstancedMesh,Matrix4,MeshBasicMaterial,Quaternion,Vector3,Vector4} from '../../vendor/three.module.js';
import {DRAW_ORDER} from '../alpine-light.js';
import {windGLSL,windShelter} from '../landscape-weather.js';
import {valleyHabitat} from './geography.js';
import {fernFloor} from './forest-plan.js';
import {stops} from './site.js';

const clamp=n=>Math.max(0,Math.min(1,n));
const ramp=n=>{const r=clamp(n);return r*r*(3-2*r);};
const pitch=2,capacity=1900;
const index=new WeakMap();
const cell=(x,z)=>Math.floor(x/pitch)+Math.floor(z/pitch)*16384;

// Bin the near triangles once when a trail or stream first needs them.
// Use the same Float32 positions as the drawn surface, including the rut.
// The bins disappear with their terrain cell on leaving the area.
function faces({positions:p,ids}){
  const buckets=new Map();
  for(let i=0;i<ids.length;i+=3){
    const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2];
    const x0=Math.floor(Math.min(p[a],p[b],p[c])/pitch);
    const z0=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])/pitch);
    const x1=Math.floor(Math.max(p[a],p[b],p[c])/pitch);
    const z1=Math.floor(Math.max(p[a+2],p[b+2],p[c+2])/pitch);
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const key=x+z*16384;
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(i);
    }
  }
  return buckets;
}
export function leafPlane(world,x,z){
  const patch=world.fittedPatch?.(x,z);
  if(patch){
    if(!index.has(patch))index.set(patch,faces(patch));
    const {positions:p,ids}=patch;
    for(const i of index.get(patch).get(cell(x,z))??[]){
      const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2];
      const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2];
      const det=ux*vz-uz*vx;
      if(Math.abs(det)<1e-9)continue;
      const u=((x-p[a])*vz-(z-p[a+2])*vx)/det;
      const v=((z-p[a+2])*ux-(x-p[a])*uz)/det;
      if(u<-.00001 || v<-.00001 || u+v>1.00001)continue;
      const uy=p[b+1]-p[a+1],vy=p[c+1]-p[a+1];
      return {y:p[a+1]+u*uy+v*vy,dx:(uy*vz-uz*vy)/det,dz:(ux*vy-uy*vx)/det};
    }
  }
  // Outside a fitted cell the base sampler already uses the face diagonal.
  const y=world.sampleBase(x,z);
  return {y,dx:(world.sampleBase(x+.04,z)-y)*25,dz:(world.sampleBase(x,z+.04)-y)*25};
}

function stream(x,z){
  let s=Math.imul(x+39,17537)^Math.imul(z-651,170273);
  return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
}
// In one small pocket several blades can collect against the same stem.
// Keep the worn line through a trail, including where two paths meet.
function scatter(world,i,j){
  const mx=(i+.5)*pitch,mz=(j+.5)*pitch;
  const zone=valleyHabitat(mx,mz);
  if(zone==='excluded')return [];
  const pocket=fernFloor(mx,mz);
  const wood=zone==='forest'?1:zone==='edge'?.64:zone==='bank'?.27:.12;
  const rand=stream(i,j),mass=.45+rand()*.89;
  const count=Math.ceil((34*wood+9+24*pocket)*mass);
  const air=world.vegetation;
  const exposure=(air?.windExposure?.(mx,mz)??1)*(1-windShelter(air?.windCanopy?.(mx,mz)??0));
  const leaves=[];
  for(let n=0;n<count;n++){
    const x0=mx+(rand()-.5)*pitch,z0=mz+(rand()-.5)*pitch;
    const litter=fernFloor(x0,z0);
    const border=world.onTrail?.clearance?.(x0,z0)??(world.onTrail?.(x0,z0)?-1:Infinity);
    if(border<-.73 && rand()<.83)continue;
    const verge=1-ramp(Math.abs(border+.17)/.88);
    const cluster=1+Math.floor((1.2+3.4*verge+3*litter)*rand()**1.4);
    const turn=rand()*Math.PI*2;
    for(let k=0;k<cluster;k++){
      const x=x0+(k?.33*(rand()-.5):0),z=z0+(k?.33*(rand()-.5):0);
      const rank=rand();
      const narrow=rand()<.27;
      const length=(.052+.105*rand()**1.3)*(narrow?1.21:1);
      const width=length*(narrow?.038+rand()*.066:.14+.126*rand());
      const angle=turn+(k?rand()*4.8-2.4:0);
      const tint=rand(),curl=rand(),seed=rand();
      // Retain a fraction of the larger silhouettes farther uphill.
      const end=4.2+7.8*(1-rank)**2+Math.min(1,length*5.5)+8.9*litter;
      leaves.push({x,z,length,width,angle,tint,curl,seed,end,exposure,rank});
    }
  }
  // Small, darker fragments on the sheltered side of the ferns. Use an
  // independent stream so they cannot change any whole leaf or tree.
  const [cx,cz]=stops.litter.look;
  if(Math.abs(mx-cx)<4.2 && Math.abs(mz-cz)<4.2){
    const bits=stream(i+1023,j-311);
    for(let k=0;k<148;k++){
      const x=mx+pitch*(bits()-.5),z=mz+pitch*(bits()-.5);
      if(fernFloor(x,z)<bits()||world.onTrail?.clearance?.(x,z)<-.25)continue;
      const length=.052+bits()**1.56*.06;
      const width=length*(.116+.177*bits());
      const rank=bits()*.69;
      leaves.push({x,z,length,width,rank,angle:bits()*Math.PI*2,
        tint:.838-bits()*.61,curl:.127+.87*bits(),seed:bits(),end:13.5+6*bits(),exposure});
    }
  }
  return leaves;
}

// Resolve a contact only on the first approach. Cutting a new bank or
// adjusting the worn trail cannot change the random stream downstream.
function place(world,blade){
  if(blade.y!==undefined)return blade.y!==null;
  const {x,z}=blade;
  blade.y=null;
  if(world.sampleWater(x,z)||world.streams?.contains(x,z))return false;
  const {dx,dz,y}=leafPlane(world,x,z);
  if(dx*dx+dz*dz>.53||world.sampleHeight(x,z)>y+.045)return false;
  blade.dx=dx;blade.dz=dz;blade.y=y;
  return true;
}
export function leafPatch(world,i,j){
  return scatter(world,i,j).filter(leaf=>place(world,leaf));
}

// Sample the same forest floor on Canvas and WebGL. Search just ahead
// of the bird, independent of camera, plant density and streaming order.
// The bill can turn over the loose end of a leaf within one or two hops.
export function searchLitter(world,b){
  const {x,z,heading,sp}=b;
  const {reach}=sp.groundProbe;
  const range=sp.stride*2.35+reach;
  let best,score=Infinity;
  const radial=range+.22; // a petiole can cross the cell edge
  for(let i=Math.floor((x-radial)/pitch);i<=Math.floor((x+radial)/pitch);i++)
    for(let j=Math.floor((z-radial)/pitch);j<=Math.floor((z+radial)/pitch);j++){
      for(const blade of scatter(world,i,j)){
        if(blade.length<.034||blade.rank>.71||blade.end<14.2)continue;
        const tip=blade.length*.21;
        const dx=blade.x-x+Math.sin(blade.angle)*tip;
        const dz=blade.z-z+Math.cos(blade.angle)*tip;
        const d=Math.hypot(dx,dz);
        if(d>range||d<reach+.57*sp.stride)continue;
        const align=(Math.sin(heading)*dx-Math.cos(heading)*dz)/d;
        if(align<.58)continue;
        const cost=.25*(1-align)+Math.abs(d-reach-1.2*sp.stride)-blade.length*.63;
        if(cost>=score||!place(world,blade))continue;
        const lead=1-reach/d;
        const tx=x+lead*dx,tz=z+lead*dz;
        if(world.sampleWater(tx,tz)||world.streams?.contains(tx,tz))continue;
        if(Math.abs(world.sampleHeight(tx,tz)-b.y)>.36*sp.length)continue;
        score=cost;
        best={x:tx,z:tz,leaf:{x:blade.x,z:blade.z}};
      }
    }
  return best;
}

// Folded sides meet at a low rib. A narrow petiole runs back past the
// blade. The second, shorter silhouette rests underneath in the same draw.
export function fallenLeaf(){
  const pos=[],uv=[],ids=[];
  const add=(x,y,z,u,v)=>{pos.push(x,y,z);uv.push(u,v);return pos.length/3-1;};
  const rows=[[0,.025],[.19,.76],[.4,1],[.65,.87],[.85,.45],[1,.009]];
  for(const [t,w] of rows){
    const i=add(-w,1,t-.5,-1,t);
    add(0,1,t-.5,0,t);
    add(w,1,t-.5,1,t);
    if(t>0)ids.push(i-3,i,i-2,i-2,i,i+1,i-2,i+1,i-1,i-1,i+1,i+2);
  }
  const p=add(-.034,1,-.62,-1,-.12);
  add(.034,1,-.62,1,-.12);
  ids.push(0,2,p,2,p+1,p);
  const a=add(0,0,-.56,0,0);
  add(-1.27,0,-.13,-1,.37);add(1.27,0,-.13,1,.37);
  add(-.91,0,.21,-1,.71);add(.91,0,.21,1,.71);add(0,0,.53,0,1);
  ids.push(a,a+1,a+2,a+1,a+3,a+2,a+2,a+3,a+4,a+3,a+5,a+4);
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setIndex(ids);
  return g;
}

// Ground and leaf tops receive the same diffuse occlusion. The narrow
// terms are the two feet, at 0.38 of the bird's body radius either side
// of the centre. They fall away rapidly once the toes clear the ground.
export const foragerShadeGLSL=`
  uniform vec4 uForager, uForagerPose;
  float foragerShade(vec2 spot){
    vec2 d=spot-uForager.xy;
    float size=uForager.z;
    if(size<=0. || dot(d,d)>.76*size*size)return 1.;
    vec2 along=uForagerPose.xy;
    vec2 q=vec2(dot(d,along),abs(dot(d,vec2(along.y,-along.x))))/size;
    float lift=uForagerPose.z, lean=uForagerPose.w;
    vec2 body=q-vec2(.106*lean,0.);
    float down=exp(-dot(body*body,vec2(8.7,18.))/(1.+lift));
    vec2 foot=q-vec2(.018,.074);
    float feet=exp(-dot(foot*foot,vec2(103.,613.)));
    vec2 head=q-vec2(.286,.0);
    float shade=(.38+.12*lean)*down+lean*.26*exp(-dot(head,head)*39.);
    float hold=(1.-uForager.w*shade*(1.-.45*lift));
    return hold*(1.-uForager.w*.63*feet*(1.-smoothstep(0.,.18,lift)));
  }
`;

const pigment=[0x725438,0xa0743d,0x846238,0x875938,0x665431,0x6f6430,0x675334,0xb5894e,0x524124,0x7c703d];
function carpet(world,weather,gain,probe){
  const shape=fallenLeaf();
  const detail=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage);
  shape.setAttribute('fold',detail);
  // Draw each leaf and its soft underside in one pass. The blade writes
  // depth, the low fringe blends with the local colour of the path.
  const material=new MeshBasicMaterial({side:DoubleSide,toneMapped:false,transparent:true});
  material.forceSinglePass=true;
  material.customProgramCacheKey=()=>'llaviucu-leaf-bed';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uFloorAir:weather,uWindGain:gain,uFloorTouch:probe,...world.forager});
    if(world.brush)shader.uniforms.uFootpath=world.brush.uniform;
    const fields='varying vec4 vBlade; varying vec3 vRelief; varying vec2 vBladeSite; uniform vec3 uFloorAir;\n';
    shader.vertexShader=fields+windGLSL+`
      attribute vec4 fold;
      uniform vec4 uFloorTouch;
      ${world.brush?'uniform vec4 uFootpath[4];':''}
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 anchor=(modelMatrix*instanceMatrix[3]).xyz;
      float span=length((modelViewMatrix*instanceMatrix[3]).xyz);
      float grown=1.-smoothstep(.68*fold.z,fold.z,span);
      float t=max(0.,uv.y),s=uv.x,key=fold.x;
      float tilt=2.*key-1.;
      float tip=t*t,side=abs(s);
      float cup=fold.y;
      float edge=side*(.023+.068*cup)*(.54+.46*sin(12.*t+16.*key+1.9*s));
      float curl=.014*(1.-t)+.22*tip*t*cup*cup;
      float wobble=0.;
      if(uFloorAir.z>0. && fold.w>.01 && key>.31){
        float gust=windGust(anchor.xz,uFloorAir.x)*fold.w;
        float air=smoothstep(.2,.98,gust)*(1.-.94*uFloorAir.y);
        float flap=.62+.29*sin(uFloorAir.x*12.+34.*key)+.09*sin(uFloorAir.x*24.+4.*key);
        wobble=air*flap*tip*(.24+.18*cup);
      }
      if(position.y>.5){
        transformed.x*=1.+(t-.46)*tilt*.92+side*.11*cos(10.*t+18.*cup+2.*s);
        transformed.x+=tilt*.39*tip;
        transformed.z-=tip*(.036*cup+.49*wobble);
        transformed.y=.009+edge+curl+wobble+.013*side+.011*tilt*s;
        // A short bill depresses one particular curl. It flexes back
        // when the head rises. Keep its petiole and both neighbours still.
        if(uFloorTouch.z+uFloorTouch.w>0. && distance(anchor.xz,uFloorTouch.xy)<.002){
          float contact=smoothstep(.08,.71,t)*uFloorTouch.z;
          transformed.y=mix(transformed.y,.006,contact)+.31*uFloorTouch.w*tip;
          transformed.z+=tip*(.035*cup*contact-.092*uFloorTouch.w);
        }
        ${world.brush?`
        if(span<4. && uFloorAir.z>0.){
          // A heel flattens the curled edges it crosses. Keep the
          // petiole pinned to its original patch of earth.
          float pressed=0.;
          vec3 point=anchor+(mat3(instanceMatrix)*transformed);
          for(int i=1;i<4;i++){
            vec3 d=point-uFootpath[i].xyz;
            pressed=max(pressed,uFootpath[i].w*(1.-smoothstep(.012,.063,dot(d,d))));
          }
          transformed.y=mix(transformed.y,.007,pressed);
          transformed.z+=tip*pressed*(.036*cup+.49*wobble);
          wobble*=1.-pressed;
        }`:''}
      }else{
        transformed.z-=tip*(.09*cup+.37*wobble);
        transformed.x=transformed.x*(.9+.04*cup)+tilt*.34*tip+.036;
      }
      transformed*=grown;
      vBladeSite=anchor.xz+(mat3(instanceMatrix)*transformed).xz;
      vBlade=vec4(s,uv.y,position.y,key);
      vRelief=vec3(wobble,cup,length(instanceMatrix[0].xz)/length(instanceMatrix[2].xz));
    `);
    // Smooth noise in leaf space. The same stain stays between the same
    // pair of veins when the blade curls. Fade fine detail before it shimmers.
    shader.fragmentShader=fields+foragerShadeGLSL+`
      float fleck(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float stainAt(vec2 p){
        vec2 k=floor(p),f=fract(p);
        f*=f*(3.-2.*f);
        return mix(mix(fleck(k),fleck(k+vec2(1.,0.)),f.x),
                   mix(fleck(k+vec2(0.,1.)),fleck(k+1.),f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float side=abs(vBlade.x),v=vBlade.y,key=vBlade.w;
      float width=vRelief.z;
      float grain=max(max(fwidth(v),width*fwidth(vBlade.x)),.0003);
      float fine=1.-smoothstep(.012,.07,grain);
      if(vBlade.z<.5){
        // A cool contact under the leaf. Keep the raised, sunlit edge
        // distinct from the dark earth without a second leaf-shaped decal.
        float edge=max(side,2.*abs(v-.5));
        float shade=(1.-smoothstep(.52,1.,edge))*(1.-.62*vRelief.y*v*v);
        diffuseColor.a=shade*max(.0,.64-1.36*vRelief.x);
        if(diffuseColor.a<.045)discard;
        diffuseColor.rgb=vec3(.004,.003,.002);
      }else{
        float dry=1.-uFloorAir.y;
        float twist=(key-.5)*1.94;
        float age=fract(13.631*key+8.7*vRelief.y);
        vec2 st=vec2(width*vBlade.x,v);
        vec2 q=st*vec2(9.,6.)+vec2(51.*key,83.*vRelief.y);
        float broad=stainAt(q);
        float flecks=0.;
        float ribs=0.;
        float decay=.24*age;
        if(fine>0.){
          float uneven=stainAt(q*3.7)-.5;
          float dust=stainAt(q*9.7)-.5;
          float wash=broad+.39*uneven+.21*dust;
          float notch=age*age*smoothstep(.46,.89,wash);
          // The largest missing pieces run in from a lateral margin.
          if(v>.024 && side>1.-fine*(.58*notch+.045*abs(uneven))
             && side>.26)discard;
          if(age>.68 && side>.23 && fine*(wash+.17*uneven)>1.047)discard;
          decay+=fine*(.54*smoothstep(.56,.86,wash)*(.39+.61*age)
            +.22*notch-.21*uneven-.32*dust);
          float curve=v-side*(.095+.092*key)-side*side*.064;
          float fork=curve*(5.+floor(5.*key))+.14*twist*vBlade.x+.17*sign(vBlade.x);
          float mid=1.-smoothstep(.001,.006+grain*.69,abs(st.x));
          float lateral=1.-smoothstep(.0,.032+grain*3.7,abs(fract(fork+.06*uneven)-.48));
          float fringe=1.-smoothstep(.0,.053+grain,1.-side);
          ribs=fine*(.55*mid+.28*lateral*(1.-side*.9)+.18*fringe*(1.-age));
          flecks=fine*smoothstep(.78,.96,wash+.26*dust);
        }
        float tilt=twist*vBlade.x;
        float form=.94+.28*tilt-.26*side*side+.16*vRelief.y+.31*(broad-.5);
        form*=.58+.42*dry;
        diffuseColor.rgb*=max(.08,form)*mix(vec3(1.),vec3(.22,.13,.084),clamp(decay,0.,1.));
        diffuseColor.rgb+=diffuse*vec3(.163,.106,.052)*(.46+.54*dry)*
          (ribs+.09*vRelief.x+.20*flecks);
        if(v<0.)diffuseColor.rgb*=.56;
        diffuseColor.rgb*=foragerShade(vBladeSite);
      }
    `);
  };
  world.lightPlants(material,{leaf:.14,facets:true,grove:true,painted:true});
  const mesh=new InstancedMesh(shape,material,capacity);
  mesh.name='Llaviucu · fallen leaves';
  mesh.renderOrder=DRAW_ORDER.grove;
  mesh.count=0;
  mesh.setColorAt(0,new Color());
  for(const a of [mesh.instanceMatrix,mesh.instanceColor])a.setUsage(DynamicDrawUsage);
  mesh.matrixAutoUpdate=false;
  mesh.frustumCulled=false;
  return mesh;
}

export function createLeafBed(world,group){
  let mesh,version=-1,layers;
  const oldEye=new Vector3(Infinity,Infinity,Infinity);
  const last=new Quaternion();
  const frustum=new Frustum(),lens=new Matrix4(),bounds=new Sphere();
  const projection=new Matrix4();
  const weather={value:new Vector3()},gain={value:0},probe={value:new Vector4(0,0,0,0)};
  const color=new Color(),pose=new Matrix4();
  const tiles=new Map();
  const away=[];
  function update(camera,quality,time,sky,reduced,trees){
    const eye=camera.position;
    if(!group.visible||!quality.extra||quality.simple||!quality.share.understory||!quality.share.wood||
       eye.y-world.sampleBase(eye.x,eye.z)>12){
      if(mesh)mesh.visible=false;
      tiles.clear();
      return;
    }
    gain.value=sky?.wind?.gain??1;
    weather.value.set(time,clamp((sky?.wetness??0)+.4*(sky?.rainHere??0)),reduced?0:1);
    const current=world.groundFit?.field?.layers;
    if(layers!==current||version!==quality.version){tiles.clear();layers=current;}
    // Fit the field camera too. A margin of 70 cm of travel, 6.8° of pan
    // and half a blade covers the whole interval between visibility checks.
    if(tiles.size && Math.abs(last.dot(camera.quaternion))>.99825 &&
       oldEye.distanceToSquared(eye)<.49 && lens.equals(camera.projectionMatrix))return;
    camera.updateWorldMatrix(true,false);
    lens.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(lens,camera.matrixWorldInverse));
    oldEye.copy(eye);last.copy(camera.quaternion);version=quality.version;
    const ox=Math.floor(eye.x/pitch),oz=Math.floor(eye.z/pitch);
    const [lx,lz]=stops.litter.look;
    const extent=Math.hypot(lx-eye.x,lz-eye.z)<26?12:quality.lod>=.95?9:8;
    const focus=Math.min(1,.16+.85*quality.lod);
    const density=clamp(quality.share.understory*quality.share.wood);
    away.length=0;
    for(const tile of tiles.values())tile.keep=false;
    // Include a wide collar, even on a narrow lens. A slow turn must not
    // reveal the edge of the fitted patch. Contact geometry never moves.
    for(let i=ox-extent;i<=ox+extent;i++)for(let j=oz-extent;j<=oz+extent;j++){
      const mx=(i+.5)*pitch,mz=(j+.5)*pitch;
      const dx=mx-eye.x,dz=mz-eye.z,d=Math.hypot(dx,dz);
      const hollow=(mx-lx)**2+(mz-lz)**2<16;
      if(d>focus*(hollow?21.9:13.7)+2.1)continue;
      // The pitched camera can look back underneath the observer.
      // Include the relief of the tile and the fringe of the next turn.
      bounds.center.set(mx,world.sampleBase(mx,mz),mz);
      bounds.radius=3.44+.125*d;
      if(!frustum.intersectsSphere(bounds))continue;
      const id=i+j*16384;
      let tile=tiles.get(id);
      if(!tile){
        const cover=trees.some(p=>(mx-p.x)**2+(mz-p.z)**2<(p.size*p.form.radius+8.5)**2);
        tile={leaves:hollow||cover?scatter(world,i,j):[]};
        tiles.set(id,tile);
      }
      tile.keep=true;
      for(const blade of tile.leaves){
        if(blade.rank>=density)continue;
        const reach=blade.end*focus;
        const horizontal=(blade.x-eye.x)**2+(blade.z-eye.z)**2;
        if(horizontal>=(reach+.8)**2||!place(world,blade))continue;
        const d2=horizontal+(blade.y-eye.y)**2;
        if(d2>=(reach+.8)**2)continue;
        bounds.center.set(blade.x,blade.y,blade.z);
        bounds.radius=.84+.12*Math.sqrt(d2);
        if(!frustum.intersectsSphere(bounds))continue;
        blade.depth=d2;
        away.push(blade);
      }
    }
    for(const [id,tile] of tiles)if(!tile.keep)tiles.delete(id);
    if(!away.length){if(mesh)mesh.visible=false;return;}
    if(!mesh){mesh=carpet(world,weather,gain,probe);group.add(mesh);}
    if(away.length>capacity)away.sort((a,b)=>a.depth-b.depth);
    mesh.visible=true;
    mesh.count=Math.min(capacity,away.length);
    // Rebase for millimetre contacts at an easting of eleven kilometres.
    const cx=ox*pitch,cz=oz*pitch,cy=Math.floor(eye.y);
    mesh.matrix.makeTranslation(cx,cy,cz);
    mesh.matrixWorldNeedsUpdate=true;
    const fold=mesh.geometry.attributes.fold;
    for(let n=0;n<mesh.count;n++){
      const {x,y,z,dx,dz,length,width,angle,tint,seed,curl,end,exposure}=away[n];
      const c=Math.cos(angle),s=Math.sin(angle);
      pose.set(c*width,0,s*length,x-cx,
        (dx*c-dz*s)*width,length,(dx*s+dz*c)*length,y-cy+.0009,
        -s*width,0,c*length,z-cz,0,0,0,1);
      mesh.setMatrixAt(n,pose);
      color.set(pigment[Math.floor(tint*pigment.length)]).multiplyScalar(.72+.43*seed);
      mesh.setColorAt(n,color);
      fold.setXYZW(n,seed,curl,end*focus,exposure);
    }
    for(const attr of [fold,mesh.instanceColor,mesh.instanceMatrix]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,mesh.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  return {update,touch:probe.value,get count(){return mesh?.visible?mesh.count:0;}};
}
