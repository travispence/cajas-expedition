// Camera detail for Cajas' existing MIT procedural-animals rigs. Preserve
// movement, packed bind coordinates and the selected variants. In particular,
// never mutate the shared high-resolution bear bake or its palette arrays.
import {BufferAttribute,BufferGeometry,InstancedBufferGeometry,MathUtils,Matrix4,Mesh,Vector3,Vector4} from '../../vendor/three.module.js';
import {rig,sides} from '../llaviucu/fauna-shapes.js';
import {sleekFur} from '../llaviucu/mammal-coat.js';
import {stream} from '../llaviucu/mammal-surface.js';
import {deerCoat,vibrissae} from './mammal-deer.js';
import {highlandCoat} from './mammal-highlands.js';
import {skyReflection} from '../llaviucu/mammal-face.js';

const large=new Set(['bear','deer','horse','rabbit']);
const ndc=new Vector3();

// Project the actual subject, not a fixed radius around the photographer.
// Only one centred mammal can spend the extra triangle budget per frame.
// Full-screen studies and pinned encounters keep their own quality policy.
export function portraitOf(animals,camera,studying,pinned){
  if(!camera?.isPerspectiveCamera||pinned||studying||camera.projectionMatrix.elements[5]<3)return null;
  let pick=null,best=Infinity;
  for(const a of animals){
    if(!large.has(a.speciesId)||!a.visual?.animal||a.staging||a.removed)continue;
    ndc.set(a.x,a.y+a.profile.body*.48,a.z);
    const dist=camera.position.distanceTo(ndc);
    if(dist<6||dist>220)continue;
    const height=a.profile.body*camera.projectionMatrix.elements[5]/(2*dist);
    if(height<.14)continue;
    ndc.project(camera);
    if(ndc.z< -1||ndc.z>1)continue;
    if(Math.max(Math.abs(ndc.x),Math.abs(ndc.y))>1+height*.5){
      // In a tight three-quarter crop of a digging bear, both forepaws
      // can be centred while the body's midpoint is outside the lens.
      // Keep the same single portrait budget through the whole stroke.
      if(a.speciesId!=='bear')continue;
      const m=a.visual.animal.motion;
      if(!m?.actionsLayer.oneshots.some(action=>action.name==='dig'))continue;
      ndc.lerpVectors(m.legs[0].jp[4],m.legs[1].jp[4],.5).project(camera);
      if(ndc.z< -1||ndc.z>1||Math.max(Math.abs(ndc.x),Math.abs(ndc.y))>1)continue;
    }
    const score=(.03+ndc.x**2+ndc.y**2)/Math.min(height,1);
    if(score<best){pick=a;best=score;}
  }
  return pick;
}

// Two sparse layers on the full baked bear gave a dark, detached rim.
// Keep all 147k skin triangles, but share the same position, colour and
// DQS buffers with a smaller shell index. Preserve bone boundaries and
// use half-size cells over the face and ears. Cache only for this rig.
function portraitFur(source){
  const shell=new InstancedBufferGeometry();
  for(const [k,a] of Object.entries(source.attributes))shell.setAttribute(k,a);
  const {position:p,aTint,skinIndex}=source.attributes;
  const sites=new Map(),nearest=new Uint32Array(p.count);
  const representatives=new Uint32Array(p.count),distance=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const step=p.getZ(i)>.57?.008:.0175;
    const x=p.getX(i)/step,y=p.getY(i)/step,z=p.getZ(i)/step;
    const u=Math.round(x),v=Math.round(y),w=Math.round(z);
    const region=skinIndex.getX(i)*16+Math.round(aTint.getW(i));
    const key=(u+256)+512*((v+256)+512*((w+256)+512*region));
    const d=(x-u)**2+(y-v)**2+(z-w)**2;
    let index=sites.get(key);
    if(index===undefined){
      index=sites.size;
      sites.set(key,index);
    }else if(d>=distance[index]){
      nearest[i]=index;
      continue;
    }
    nearest[i]=index;
    representatives[index]=i;
    distance[index]=d;
  }
  const triangles=source.index.array,out=[];
  for(let i=0;i<triangles.length;i+=3){
    const a=representatives[nearest[triangles[i]]];
    const b=representatives[nearest[triangles[i+1]]];
    const c=representatives[nearest[triangles[i+2]]];
    if(a!==b&&a!==c&&b!==c)out.push(a,b,c);
  }
  shell.setIndex(out);
  source.addEventListener('dispose',()=>shell.dispose());
  return shell;
}

// Reserve both eyes plus trim before determining how many fur layers fit.
// Below two layers the base coat and real eyes give a cleaner silhouette.
export function setAnimalTier(animal,quality,budget=0){
  const r=animal.render;
  if(r.portraitFur)r.shells.geometry=r.shellGeometry;
  if(!budget){animal.setQuality(quality);return;}
  const target=r.portraitFur??r.shellGeometry;
  const triangles=target.index?target.index.count/3:animal.stats.triangles;
  const layers=Math.min(8,Math.floor((budget-12000)/triangles));
  if(layers<2){
    animal.setQuality('crowd');
    for(const eye of r.eyes)eye.visible=true;
    r.uniforms.uPaintEyes.value=0;
  }else{
    animal.setQuality('low');
    if(r.portraitFur)r.shells.geometry=target;
    target.instanceCount=layers;
    r.uniforms.uShells.value=layers;
  }
}

// The rabbit's muzzle has its own moving bone. Grow two offset fans from
// the whisker pads, corrected by the bind inverse before each twitch.
function whiskers(animal){
  const sk=animal.render.skeleton,b=sk.index.snout;
  if(b===undefined)return;
  const {part,finish}=rig('Rabbit vibrissae');
  const fur=part(),size=animal.params.size||1;
  const [x,y,z]=sk.joints.nose;
  const random=stream(animal.seed);
  for(const s of sides)for(let i=0;i<11;i++){
    const f=(i+random()*.4)/11,reach=.027+.023*random();
    const y0=-.008+.003*random(),z0=-.011+.003*random();
    const at=t=>{
      const dx=.0102+reach*t;
      const dy=y0+(.015-.038*f)*t+.013*t*(1-t);
      const dz=z0-(f*.023+.004)*t*t;
      const r=.00018*(1-.91*t);
      return [x+dx*s*size,y+dy*size,z+dz*size,r,r,i%3?0xcab894:0x564534];
    };
    fur.sweep([at(0),at(.2),at(.4),at(.6),at(.8),at(1)],3);
  }
  const model=finish(),g=model.group;
  g.matrixAutoUpdate=false;
  animal.object.add(g);
  return {
    update(){
      g.visible=animal.render.eyes[0]?.visible??false;
      g.matrix.multiplyMatrices(sk.bones[b].matrixWorld,sk.inverses[b]);
      g.matrixWorldNeedsUpdate=true;
    },
    dispose:model.dispose,
  };
}

// Hair rooted in the bind frame of the head. A separate eyelid pivot
// follows the library's blink parameter while the eyeball looks around.
function facialHair(animal,fringe){
  const r=animal.render,sk=r.skeleton,b=sk.index.head;
  if(b===undefined)return;
  const horse=animal.id==='horse',bear=animal.id==='spectacled-bear';
  const crest=horse?grazingCrest(animal):null;
  const random=stream(animal.seed^0x42173);
  const {part,finish}=rig('Muzzle and upper lashes');
  const face=part(),lids=[];
  const [x,y,z]=sk.joints.nose;
  const length=(horse?.094:.074)*(animal.params.size||1);
  if(animal.id==='deer')vibrissae(animal,face,random);
  else for(const s of sides){
    for(let j=0;j<11;j++){
      const u=(j+random())/11;
      const dx=horse?.31:.45,dy=-.16-.24*random();
      const dz=-(bear?.24:.35)-.16*random();
      const w=length*(horse?.0054:.007);
      const reach=.5+.26*random();
      const at=t=>{
        const breadth=w*(1-.91*t);
        return [
          x+s*length*(dx+t*reach),y+length*(dy+(.06-.86*u)*t-.19*t*t),
          z+length*(dz+(.64-.91*u)*t*t),
          breadth,breadth,j%3?0x604839:0xb9a58e,
        ];
      };
      face.sweep([at(0),at(.28),at(.71),at(1)],3);
    }
  }
  if(!bear)for(const e of r.eyes){
    const {c,socketQ,scale,r:radius,own}=e.userData;
    const socket=part(face.mesh,c.x,c.y,c.z);
    socket.mesh.scale.setScalar(scale);
    const R=own.uLensR.value,D=own.uLensD.value;
    for(let i=0;i<15;i++){
      const f=(i+random()*.43)/15,along=radius*(f-.5)*1.46;
      const y=Math.sqrt(R*R-along*along)-D+own.uLensOff.value;
      const depth=Math.sqrt(Math.max(0,radius*radius-along*along-y*y));
      const length=radius*(.17+.31*Math.sin(f*Math.PI))*(.72+random()*.7);
      const at=t=>{
        const w=radius*.026*(1-.89*t);
        return [along*(1+.23*t),y+length*(.12*t+.42*t*t),
          depth+length*(t-.04),w,w,0x211915];
      };
      socket.sweep([at(0),at(.46),at(1)],3);
    }
    lids.push({mesh:socket.mesh,socketQ});
  }
  const model=finish(),g=model.group;
  g.matrixAutoUpdate=false;
  animal.object.add(g);
  return {
    update(){
      crest?.();
      g.visible=r.eyes[0]?.visible??false;
      if(fringe){
        fringe.visible=g.visible;
        if(g.visible)fringe.userData.settle?.();
      }
      if(!g.visible)return;
      g.matrix.multiplyMatrices(sk.bones[b].matrixWorld,sk.inverses[b]);
      g.matrixWorldNeedsUpdate=true;
      for(const {mesh,socketQ} of lids){
        mesh.quaternion.copy(socketQ);
        mesh.rotateX(.82*r.eyeUniforms.uBlink.value);
      }
    },
    dispose:model.dispose,
  };
}

// In the lowered pose the shoulder and poll bend through a very wide
// arc. The two neck bones leave the skin of the upright crest hanging
// over the ears. Redistribute that surplus over the length of the mane.
// The three coat layers and the loose ends read the same live landmarks.
function grazingCrest(animal){
  const wither=new Vector4(),poll=new Vector4(),motion=animal.motion;
  const {base,shells,fins}=animal.render.materials;
  const world='sP = (modelMatrix * vec4(sP, 1.0)).xyz;';
  const settle=`
    if(uWither.w>.001&&sP.y>uPoll.y){
      vec2 span=uPoll.xz-uWither.xz;
      vec2 axis=span/max(dot(span,span),.1);
      float u=dot(sP.xz-uWither.xz,axis);
      float a=smoothstep(-.02,.26,u);
      float crest=mix(uWither.y,uPoll.y,u)+(.27+.31*u*(1.-u))*uPoll.w;
      float gap=sP.y-crest;
      float radius=sqrt(gap*gap+.014*uPoll.w*uPoll.w);
      float weight=a*uWither.w*smoothstep(.02,.183,(sP.y-uPoll.y)/uPoll.w);
      float drop=.5*weight*(gap+radius);
      float slope=.5*weight*(1.+gap/radius);
      float change=uPoll.y-uWither.y+.31*(1.-2.*u)*uPoll.w;
      vec3 grad=vec3(-axis.x*change,1.,-axis.y*change);
      vec3 move=mix(vec3(0.,1.,0.),grad,.45);
      move/=dot(grad,move);
      sP-=move*drop;
      // Shear the comb along the new surface and carry the normal
      // by the inverse transpose so the sheen follows the hair.
      sN=sN*(1.-slope)+grad*dot(sN,move)*slope;
      sC-=move*dot(grad,sC)*slope;
    }
    `;
  for(const m of [base,shells,fins]){
    m.uniforms.uWither={value:wither};
    m.uniforms.uPoll={value:poll};
    m.vertexShader='uniform vec4 uWither,uPoll;\n'+m.vertexShader.replace(world,settle+world);
  }
  return ()=>{
    const b=motion.bone;
    wither.fromArray(b.chest.matrixWorld.elements,12);
    poll.fromArray(b.head.matrixWorld.elements,12);
    poll.w=motion.cfg.s;
    wither.w=.87*MathUtils.smoothstep(motion.P.headW,.02,.99);
  };
}

// Trace the lower boundary of the actual mane on each generated bay.
// Seed groups of loose hairs at these vertices, inheriting every bone
// weight of that root. A single extra draw uses the same DQS program.
// No extra bones, no hair drifting off the neck through a turn.
function flyaways(animal,roots){
  const r=animal.render,side=animal.params.maneSide;
  const src=r.geometry.attributes;
  const random=stream(animal.seed^0xa736dc);
  const g=new BufferGeometry(),tracks=[],index=[];
  for(const i of roots.values()){
    const x=src.position.getX(i),y=src.position.getY(i),z=src.position.getZ(i);
    const direction=.19+.22*random(),length=.047+.047*random();
    for(let lock=0;lock<7;lock++){
      const height=length*(.69+.39*random()),lead=.006+.018*random();
      const spread=.031*(random()-.5),width=.00058+.00137*random();
      const tint=.018+.018*random(),curl=.022*(random()-.5);
      for(let j=0;j<=3;j++){
        const t=j/3,at=tracks.length;
        for(const s of sides){
          tracks.push({i,x:x+side*(lead*t+.027*t*(2-t)-.006),
            y:y-t*height,z:z+spread*t-height*t*direction+curl*t*(1-t)*4+s*width*(1.04-t),tint});
        }
        if(j)for(const k of (side>0?[-2,-1,0,0,-1,1]:[-2,0,-1,0,1,-1]))index.push(at+k);
      }
    }
  }
  // The vendor's free tail already has four moving segments. Give
  // the lowest section a tapered switch using its own skin weights
  // and the remaining space in this same portrait draw.
  const start=tracks.length,{skeleton}=r,end=skeleton.joints.tail10;
  if(end){
    const last=skeleton.index.tail9,candidates=[];
    const p=src.position;
    for(let i=0;i<p.count;i++){
      if(src.skinIndex.getX(i)===last&&src.skinWeight.getX(i)>.97)candidates.push(i);
    }
    const scale=animal.params.size;
    const budget=Math.floor((1872-index.length/3)/6);
    for(let j=0;j<Math.min(budget,120)&&candidates.length;j++){
      const i=candidates[j%candidates.length];
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const angle=random()*Math.PI*2,dx=Math.cos(angle),dz=Math.sin(angle);
      const width=scale*(.0012+.0032*random());
      const length=y-end[1]+scale*(.087+.142*random());
      const fan=(random()-.5)*scale*.073;
      const curl=(.042+.039*random())*scale;
      const tint=.012+.019*random();
      for(let k=0;k<=3;k++){
        const t=k/3,at=tracks.length;
        const push=1-t*.26;
        for(const sign of sides){
          const w=sign*width*(1.045-t);
          tracks.push({i,nx:dz,nz:-dx,x:x*push+fan*t*t+dx*w,
            y:y-length*t,z:z-curl*t*t+dz*w,tint:tint*(.68+.55*t)});
        }
        if(k)for(const q of [-2,-1,0,0,-1,1])index.push(at+q);
      }
    }
  }
  if(!tracks.length)return;
  for(const [name,a] of Object.entries(src)){
    const out=new BufferAttribute(new a.array.constructor(tracks.length*a.itemSize),a.itemSize,a.normalized);
    tracks.forEach(({i},j)=>out.copyAt(j,a,i));
    g.setAttribute(name,out);
  }
  const {position,normal,aCoat,aTint,aComb}=g.attributes;
  tracks.forEach(({x,y,z,tint,nx=side,nz=0},j)=>{
    position.setXYZ(j,x,y,z);normal.setXYZ(j,nx,.08,nz);
    aCoat.setZ(j,.016);aComb.setXYZ(j,0,-1,-.34);
    aTint.setXYZ(j,tint,tint*.87,tint*.82);
  });
  g.setIndex(index);
  const mesh=new Mesh(g,r.materials.base);
  mesh.name='Loose mane ends';mesh.frustumCulled=false;
  if(start<tracks.length){
    // Only the new, long tips can cross the soil as the horse lies
    // down. Lay them over a tangent plane at the end of the switch.
    // Most of the time the tail is high and this costs no uploads.
    const last=skeleton.index.tail9,e=animal.motion;
    const m=new Matrix4(),tip=new Vector3(),normal=new Vector3();
    const source=position.array.slice(3*start);
    let pressed=false;
    mesh.userData.settle=()=>{
      const low=e.P.dropH>.1||e.P.groundW>.05;
      const restore=pressed;
      if(!restore&&!low)return;
      if(restore)position.array.set(source,3*start);
      pressed=false;
      if(low){
        m.multiplyMatrices(skeleton.bones[last].matrixWorld,skeleton.inverses[last]);
        tip.fromArray(end).applyMatrix4(m);
        const y=e.terrainH(tip.x,tip.z);
        if(tip.y-y<.32){
          e.terrainN(tip.x,tip.z,normal);
          const a=m.elements;
          for(let k=0;k<source.length;k+=3){
            const x=source[k],z=source[k+2],v=source[k+1];
            const dx=a[0]*x+a[4]*v+a[8]*z+a[12]-tip.x;
            const dy=a[1]*x+a[5]*v+a[9]*z+a[13]-y;
            const dz=a[2]*x+a[6]*v+a[10]*z+a[14]-tip.z;
            const lift=.006-(dx*normal.x+dy*normal.y+dz*normal.z)/normal.y;
            if(lift>0){
              position.setXYZ(start+k/3,x+lift*a[1],v+lift*a[5],z+lift*a[9]);
              pressed=true;
            }
          }
        }
      }
      if(!restore&&!pressed)return;
      position.clearUpdateRanges();
      position.addUpdateRange(3*start,source.length);
      position.needsUpdate=true;
    };
  }
  r.base.add(mesh);
  r.geometry.addEventListener('dispose',()=>{mesh.removeFromParent();g.dispose();});
  return mesh;
}

// Clump outer fibres on the existing mane sheet. Copy the length and
// comb fields so poses and markings stay independent between horses.
function mane(animal){
  const {geometry,shellGeometry,skeleton}=animal.render;
  const {position:p,aCoat:rest,aTint:tint,normal}=geometry.attributes;
  const lengths=rest.clone(),comb=geometry.attributes.aComb.clone();
  const {neckBase:base,earBaseL:ear}=skeleton.joints;
  const side=animal.params.maneSide;
  const seed=(animal.seed%23)*.32,roots=new Map();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y<base[1]+.09||z<.28||z>ear[2]+.17||tint.getX(i)>.018||tint.getW(i)>.5)continue;
    const length=rest.getZ(i);
    if(length<.008||length>.028)continue;
    const lock=z-y*.16+seed;
    const fan=.5+.25*Math.sin(lock*69+x*8)+.16*Math.sin(lock*147)+.09*Math.cos(z*181-y*21);
    const hanging=x*side>.02&&z<ear[2]-.055;
    const gain=z>ear[2]?.012:hanging?.065:.024;
    lengths.setZ(i,length+gain*fan);
    if(hanging){
      comb.setXYZ(i,side*(.31+.08*Math.sin(lock*43)),-1,-.31+.28*Math.cos(lock*48));
      const key=Math.round(z*36);
      if(normal.getX(i)*side>.32&&(!roots.has(key)||p.getY(roots.get(key))>y))roots.set(key,i);
    }
  }
  geometry.setAttribute('aComb',comb);
  shellGeometry.setAttribute('aComb',comb);
  geometry.setAttribute('aCoat',lengths);
  shellGeometry.setAttribute('aCoat',lengths);
  return flyaways(animal,roots);
}

const pigment={
  horse:`if (mat < .5) {
    float black = 1.-smoothstep(.01,.05,lum(base));
    base += black*vec3(.005,.003,.002);
    // Break up the surface of the dark mane with light following
    // the comb. Keep the eye rims and the skin of the muzzle dark.
    if(black>.0 && furLen>.008 && (vRest.y>1.15||vRest.z<-.84)){
      float locks=streak(vRest,Tr,81.,8.);
      float fibre=streak(vRest,Tr,610.,8.);
      float glint=.37+1.08*locks*locks+.43*fibre;
      base+=vec3(.031,.03,.031)*glint*black*smoothstep(.008,.017,furLen);
    }
    surf.w = min(1.,surf.w+.21*black);
  }`,
};

export function dressAnimal(animal,seed=animal.seed){
  const mountain=animal.id==='spectacled-bear'||animal.id==='rabbit'&&animal.params.variant==='wild';
  const patch=animal.id==='deer'?deerCoat(animal,seed):mountain?highlandCoat(animal,seed):pigment[animal.id];
  if(!patch)return;
  const {render}=animal;
  const fringe=animal.id==='horse'&&animal.params.coat==='bay'?mane(animal):null;
  if(animal.id==='spectacled-bear'&&animal.stats.triangles>100000){
    render.portraitFur=portraitFur(render.shellGeometry);
  }
  if(animal.id==='rabbit')sleekFur(render.materials.shells,.45);
  for(const m of [render.materials.base,render.materials.shells,render.materials.fins]){
    // The library can interpolate material membership, preserving the
    // boundary of a lip or lid instead of crossing unrelated materials.
    if(mountain||animal.id==='horse'||animal.id==='deer'){
      m.defines.PA_MAT_BORDERS=1;
      // The light pink inner mouth stood out in isolated triangles
      // along the closed jaw. Leave a warm shadow between the lips.
      m.fragmentShader=m.fragmentShader.replace('alb = vec3(0.25, 0.08, 0.08);',
        'alb = vec3(.046,.017,.014);');
    }
    if(animal.id==='spectacled-bear'){
      // Dark hair reflects a broad stripe of skylight across the
      // shoulder, even on the side facing away from the sun. The
      // material's ordinary diffuse term alone crushed those shadows.
      m.fragmentShader=m.fragmentShader.replace('col = alb * irr * pow(occl, 0.75) + alb * fill + gDirect;', `
        col = alb * irr * pow(occl,.75) + alb * fill + gDirect;
        float dark=1.-smoothstep(.024,.105,lum(alb));
        float rim=pow(1.-clamp(dot(N,V),0.,1.),2.);
        float comb=dot(Tb,normalize(V+vec3(0.,.88,.15)));
        float shine=.32+.68*exp(-4.5*comb*comb);
        col+=dark*envIrr*shine*(.025+.064*rim)*occl;`);
    }
    if(animal.id==='rabbit'){
      m.uniforms.earRoot={value:new Vector3(...render.skeleton.joints.earBaseL)};
      m.uniforms.earTip={value:new Vector3(...render.skeleton.joints.earTipL)};
      m.fragmentShader='uniform vec3 earRoot,earTip;\n'+m.fragmentShader;
    }
    if(animal.id==='horse')m.fragmentShader=m.fragmentShader.replace('vCoat.x + jitS',
      'vCoat.x + jitS + .0038 * sin(dot(vRest, vec3(87.,43.,-16.)))');
    m.fragmentShader=m.fragmentShader.replace('vec3 base = vTint.rgb;', 'vec3 base = vTint.rgb;\n'+patch);
  }
  // The field renderer often has no environment map. Keep a view-dependent
  // glint on an open cornea while retaining the original lid and eye rig.
  const glint=animal.id==='horse'?new Vector3(.07,-.135,1.1):
    animal.id==='spectacled-bear'?new Vector3(-.14,.11,1.52):new Vector3(.18,.22,.78);
  for(const eye of render.eyes){
    const mat=eye.material,compile=mat.onBeforeCompile,key=mat.customProgramCacheKey;
    mat.customProgramCacheKey=()=>key()+'-field';
    mat.onBeforeCompile=shader=>{
      compile(shader);
      // Eyeball and lid share an origin. Cancel the translation before
      // sending coordinates to the GPU so a 1 cm pupil remains precise
      // at world coordinates thousands of metres from the origin.
      shader.vertexShader=shader.vertexShader
        .replace('inverse(modelMatrix) * vec4(cameraPosition, 1.0)',
          'inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)')
        .replace('vEyeWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
          'vEyeWorld = mat3(modelMatrix) * position;');
      shader.uniforms.uFieldGlint={value:glint};
      shader.fragmentShader=skyReflection(shader.fragmentShader,true)
        .replace('uSocketInv * vec4(vEyeWorld, 1.0)','uSocketInv * vec4(vEyeWorld, 0.0)');
    };
  }
  return animal.id==='rabbit'?whiskers(animal):facialHair(animal,fringe);
}
