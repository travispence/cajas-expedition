import * as T from '../vendor/three.module.js';
import {golden,randomStream,tau,radial,v,plantMesh} from '../js/montane/mesh.js';
import {forestPlant} from '../js/montane/plants.js';
import {closeTree,createGrassBlades,createLandscapePlants} from '../js/plant-art.js';
import {forestTree,lookoutBranch} from '../js/montane/trees.js';
import {perchedJay} from '../js/montane/jay.js';
import {smooth} from './landscape.js';

// This gap gives the walk an unobstructed sightline across the moraine.
// Origins and scale are illustrative, in local metres. The DEM places the
// two belts on opposite slopes. The valley floor stays open between them.
export const trail=[[-86,207],[-83,202],[-81,196],[-85,188],[-107,161],[-134,129]];
// The tread fades out before the gravel bar. Use the same line for the
// surface and the plant clearance so neither can drift from the other.
export const tread=[...trail,[-155,109],[-161,76],[-160.65,64],[-157.8,56.9]];
export function pathDistance(x,z){
  let d=Infinity;
  for(let i=1;i<tread.length;i++){
    const [a,b]=tread[i-1],dx=tread[i][0]-a,dz=tread[i][1]-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
    d=Math.min(d,Math.hypot(x-a-t*dx,z-b-t*dz));
  }
  return d;
}
const treeLine=x=>-106+Math.sin(x*.02)*17+Math.sin(x*.061)*9;
const gap=(x,z)=>z>120 && z<191 && Math.abs(x+85-.44*(188-z))<2+(191-z)*.71;

export function forestSites({height,channel}){
  const roll=randomStream(61517),sites=[];
  function plant(id,x,z,size,variant,turn=tau*roll(),tone=.76+roll()*.45,detail){
    sites.push({id,x,y:height(x,z),z,size,variant,turn,tone,detail});
  }
  // Keep the two subjects rooted in living trees through changes to the
  // surrounding stand.
  plant('tree',-79.52,195,9.4,1,0,1,'close');
  sites.at(-1).host='bromeliad';
  plant('tree',-85.1,198.8,11,0,.85,1,'close');
  sites.at(-1).host='jay';
  plant('tree',-81.4,204.1,12.1,0,4.8,.93,'close');
  plant('tree',-88.6,205.4,10.4,1,2.9,1,'close');
  plant('vallea',-86.1,203.7,1.23,1);
  plant('salvia',-84,205.45,1.22,0);
  plant('forest-fern',-83.55,204.38,1.19,1);
  plant('forest-fern',-85.93,204.85,1.16,0);
  plant('salvia',-82.87,194.7,1.13,1);
  plant('vallea',-80.65,192.3,1.06,0);
  plant('barnadesia',-81.53,202.1,.87,0,2.18,.95);
  plant('barnadesia',-87.4,199.7,1.04,1,4.21,.85);
  plant('barnadesia',-85.47,191.5,.88,0,.63,.91);
  for(let x=-745;x<865;x+=8)for(let z=-555;z<275;z+=8){
    const px=x+roll()*7.6,pz=z+roll()*7.6;
    if(px>218 && pz>-165 || pz>0 && Math.abs(px+85)>136)continue;
    const north=pz<treeLine(px),south=pz>170+Math.sin(px*.065)*12;
    if(!north&&!south || height(px,pz)>241+roll()*48 || gap(px,pz))continue;
    const distance=Math.hypot(px+83,pz-199);
    if(distance<12 || roll()<.095)continue;
    const core=smooth(((north?treeLine(px)-pz:pz-170))/52);
    const patch=.63*Math.sin(px*.046+pz*.02)+.37*Math.cos(px*.017-pz*.08);
    const gapLight=.37*Math.cos(px*.094-pz*.121)+.63*Math.sin(px*.047+pz*.092);
    if(north && patch<-.38 && gapLight>.41 && roll()<.84)continue;
    plant('tree',px,pz,(.77+.27*core)*(8+roll()*7+2.8*patch),Number(roll()<.48),roll()*tau,
      (.55+.66*roll())*(.95+.46*patch+.28*gapLight),distance<22?'close':distance<60?'mid':'far');
  }
  // Young scrub extends in ragged fingers below the mature woodland.
  for(let i=0;i<640;i++){
    const x=-565+roll()*780,z=treeLine(x)+roll()*42;
    if(channel(x,z).edge<9)continue;
    plant('scrub',x,z,1.7+roll()*3.7,0);
  }
  for(let i=0;i<240;i++){
    const x=-122+roll()*75,z=152+roll()*67;
    const d=pathDistance(x,z);
    if(d<2.6 || gap(x,z) || Math.hypot(x+83,z-199)<11)continue;
    const nearby=d<24;
    plant('scrub',x,z,1.2+roll()*3.45,Number(roll()<.55),roll()*tau,.67+.42*roll(),nearby?'mid':'far');
  }
  for(let i=0;i<120;i++){
    const x=-97+roll()*28,z=182+roll()*31,d=pathDistance(x,z);
    if(d<1.35 || gap(x,z) || d>8 || Math.hypot(x+80,z-195)<2)continue;
    const id=z<193?'salvia':roll()<.7?'forest-fern':'vallea';
    plant(id,x,z,.56+roll()*.72,Number(roll()<.5));
  }
  return sites;
}

export function addForest(scene,terrain,timber) {
  const sites=forestSites(terrain);
  const forms=[forestTree(0),forestTree(1)];
  const plants=createLandscapePlants(true);
  const floor=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1,flatShading:true});
  const clump=plants.material('woodland'),branch=plants.material('close');
  branch.customProgramCacheKey=()=>'llaviucu-branch';
  clump.customProgramCacheKey=()=>'llaviucu-stand';
  clump.color.setRGB(.39,.48,.45);
  branch.color.setRGB(.74,.86,.72);
  // The original field photos show dark glades beneath sunlit crowns.
  // Bake the gradient into the distant cards only.
  const {position,color}=plants.woodland.attributes;
  for(let i=0;i<color.count;i++){
    const shade=.23+1.06*smooth(position.getY(i));
    color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*(.19+shade));
  }
  const mid=forms.map(({model})=>closeTree(model,true));
  // Primary and field cameras see the same material and model tiers as
  // free exploration. This short walk only needs detail along the rail.
  const grouped=new Map(),pose=new T.Object3D();
  for(const site of sites){
    const key=site.id+site.variant+(site.detail??'');
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key).push(site);
  }
  for(const group of grouped.values()){
    const {id,variant,detail}=group[0];
    const form=forms[variant];
    const layers=detail==='close'?[[form.parts[0],timber.wood],[form.parts[1],timber.crown],[form.parts[2],floor]]:
      detail==='mid'?[[mid[variant],branch]]:
      detail==='far'||id==='scrub'?[[plants.woodland,clump]]:[[forestPlant(id,variant),floor]];
    for(const [shape,material] of layers){
      const mesh=new T.InstancedMesh(shape,material,group.length);
      mesh.name=id;
      mesh.castShadow=mesh.receiveShadow=detail==='close'||material===floor;
      group.forEach(({x,y,z,size,turn,tone},i)=>{
        pose.position.set(x,y,z);pose.rotation.y=turn;
        if(id==='scrub'){
          pose.scale.set(size,size*.71,size);
          pose.position.y-=size*.13;
        }
        else pose.scale.setScalar(size);
        pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
        mesh.setColorAt(i,new T.Color(tone,tone,tone*(.92+.12*Math.sin(x))));
      });
      scene.add(mesh);
    }
  }
  function mount(host,t){
    const {x,y,z,variant,size,turn}=sites.find(s=>s.host===host);
    const at=forms[variant].trunkAt(t).multiplyScalar(size).applyAxisAngle(v(0,1,0),turn);
    return {at:at.add(v(x,y,z)),size};
  }
  const face=-.84,root=mount('bromeliad',.38).at.add(radial(face,.196));
  const plant=new T.Mesh(forestPlant('bromeliad'),new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.66,
  }));
  plant.position.copy(root);plant.scale.setScalar(1.29);plant.rotation.y=face;
  plant.castShadow=plant.receiveShadow=true;
  scene.add(plant);
  const {at,size}=mount('jay',.45);
  const {geometry,perch,tips}=lookoutBranch();
  const twig=new T.Mesh(geometry,timber.wood);
  twig.position.copy(at);twig.scale.setScalar(size);
  twig.castShadow=twig.receiveShadow=true;
  scene.add(twig);
  const leaves=plantMesh(),roll=randomStream(8113);
  for(const tip of tips){
    const p=tip.multiplyScalar(size);
    for(let j=0;j<7;j++)leaves.leaf(p,j*2.39,.08+.082*roll(),.13*roll()-.061,
      .022+.013*roll(),j%3?0x4b7939:0x70883e,.8+.6*roll());
  }
  const spray=new T.Mesh(leaves.finish('Lookout foliage'),floor);
  spray.position.copy(at);scene.add(spray);
  const bird=perchedJay();
  bird.group.position.copy(perch).multiplyScalar(size).add(at);
  bird.group.rotation.y=2.10;
  scene.add(bird.group);
  const lookout=bird.group.position.clone().add(v(.016,.067,0));
  addUnderstory(scene,terrain);
  return {tank:root.clone().add(v(0,.17,0)),lookout,scan:bird.update,shade:forestFloor(scene,terrain,sites)};
}

function addUnderstory(scene,{height,channel,gravelAt}){
  const roll=randomStream(13291),pose=new T.Object3D();
  const wind={value:4.1},focus={value:new T.Vector4()};
  for(const [form,count] of [['tussock',315],['meadow',7850],['fern',850],['stand',16500]]){
    const {geometry,material}=createGrassBlades(wind,focus,form);
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.count=0;mesh.receiveShadow=true;
    const far=form==='stand',ferns=form==='fern';
    for(let i=0;i<count;i++){
      const x=far?-215+roll()*162:-97+roll()*30;
      const z=far?22+roll()*177:176+roll()*38;
      const distance=pathDistance(x,z);
      if(distance<.61+.27*roll() || far&&channel(x,z).edge<6.4)continue;
      const forest=smooth((z-174)/22);
      if(ferns && roll()>forest)continue;
      const size=.65+roll()*.82+.22*Math.sin(x*1.2+Math.sin(z));
      const h=ferns?size*1.33:form==='tussock'?size*.75:size*.68;
      pose.position.set(x,height(x,z),z);
      pose.rotation.y=roll()*tau;
      pose.scale.set(size,far?h*.53:h,size);
      pose.updateMatrix();
      const tone=.81+.35*roll()-.24*forest;
      mesh.setColorAt(mesh.count,new T.Color(tone*(far?.69:1-.43*forest),tone,tone*.82));
      mesh.setMatrixAt(mesh.count++,pose.matrix);
    }
    scene.add(mesh);
  }
  // Clusters of rushes hug the damp toe. Keep the inside of the bend
  // and the graded gravel exposed. The open sward reaches the dry bank.
  for(const [form,count] of [['rush',3800],['meadow',6900],['fine',6900]]){
    const {geometry,material}=createGrassBlades(wind,focus,form);
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.receiveShadow=true;mesh.count=0;
    for(let i=0;i<count;i++){
      const x=-181+roll()*44,z=32+roll()*39;
      const e=channel(x,z).edge;
      if(e<.16 || pathDistance(x,z)<.65 || Math.hypot(x+158.2,z-63.4)<1.21)continue;
      const bank=form==='rush';
      if(bank&&e>2.22)continue;
      const patch=.5+.25*Math.sin(x*1.2-z*.21)+.25*Math.cos(z*.8+Math.sin(x*.62));
      if(bank && patch<.4)continue;
      // Only the inside of the bend has a gravel fan. The far shore can
      // support short rushes almost to the waterline.
      if(gravelAt(x,z,bank?1.04:.76+patch*.25))continue;
      const size=.47+.31*roll()+.54*patch;
      pose.position.set(x,height(x,z),z);
      pose.rotation.y=roll()*tau;
      pose.scale.set(size*.86,bank?size*.94:size*(.27+patch*.36),size*.86);
      pose.updateMatrix();
      const yellow=.33+.49*roll();
      mesh.setColorAt(mesh.count,new T.Color(yellow*(bank?.72:1),.78+.2*patch,.61));
      mesh.setMatrixAt(mesh.count++,pose.matrix);
    }
    scene.add(mesh);
  }
}

// Grow a fine mat on the studio's actual moss mask. Sampling in proportion
// to triangle area avoids piling shoots on subdivided parts of the rock.
// The mesh stays local to its host so it can share the same transform.
export function seamGrowth(geometry,centre){
  const {position,_moss_joint:mask}=geometry.attributes,indices=geometry.index;
  const m=plantMesh(),roll=randomStream(4741),tri=new T.Triangle(),normal=v(),p=v();
  for(let i=0;i<indices.count;i+=3){
    const a=indices.getX(i),b=indices.getX(i+1),c=indices.getX(i+2);
    if(Math.max(mask.getX(a),mask.getX(b),mask.getX(c))<.51 ||
      Math.max(mask.getY(a),mask.getY(b),mask.getY(c))<.035)continue;
    tri.setFromAttributeAndIndices(position,a,b,c);
    tri.getNormal(normal);
    if(normal.y<-.16 || tri.getMidpoint(p).distanceTo(centre)>1.12)continue;
    const count=Math.floor(tri.getArea()*17900+roll());
    const side=tri.b.clone().sub(tri.a).normalize(),across=v().crossVectors(side,normal);
    for(let j=0;j<count;j++){
      const r=Math.sqrt(roll()),u=1-r,w=r*roll(),q=r-w;
      const cover=u*mask.getX(a)+w*mask.getX(b)+q*mask.getX(c);
      const joint=u*mask.getY(a)+w*mask.getY(b)+q*mask.getY(c);
      if(cover<.51+.21*roll() || joint<.035+.05*roll())continue;
      p.copy(tri.a).multiplyScalar(u).addScaledVector(tri.b,w).addScaledVector(tri.c,q);
      const patch=.51+.24*Math.cos(p.z*41+p.x*17)+.25*Math.sin(p.y*70+p.x*33);
      if(roll()>.39+.74*patch)continue;
      const stem=normal.clone().lerp(v(0,1,0),.41).normalize();
      const h=(.007+.007*roll()+.010*patch)*cover;
      const base=p.clone().addScaledVector(normal,-.0012);
      const hex=roll()<.17?0xaca54b:patch>.47?0x809835:0x526c27;
      const bottom=m.point(base,0x283819,.51);
      const phase=roll()*tau;
      for(let k=0;k<5;k++){
        const angle=k*golden+phase;
        const aim=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle));
        const wide=v().crossVectors(aim,stem).multiplyScalar(.15*h);
        const tip=base.clone().addScaledVector(stem,h*(.88+.4*roll())).addScaledVector(aim,h*(.2+.4*roll()));
        const mid=tip.clone().lerp(base,.36);
        const n=m.point(mid.clone().sub(wide),hex,.52);
        m.point(tip,hex,1.09+.36*roll());m.point(mid.add(wide),hex,.84);
        m.quad(bottom,n,n+1,n+2);
      }
      if(roll()<.020){
        const capsule=p.clone().addScaledVector(stem,h+.014+.018*roll());
        m.stem(p,capsule,.00068,.00045,0x9c552b,3);
        m.stem(capsule,capsule.clone().addScaledVector(stem,.004).addScaledVector(side,.002),
          .0016,.00085,0xe3ae53,4);
      }
    }
  }
  return m.finish('Moss shoots and capsules');
}

// Under each tree, cast a wide patch of shade and a tighter contact shadow.
// Keep these in terrain space so they also work when the sun's small shadow
// frustum is resolving the fungi instead. Red is shade, green is leaf litter
// and blue is the worn tread. The terrain itself carries all three.
export function forestFloor(scene,terrain,sites){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=2048;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.globalCompositeOperation='screen';
  ctx.scale(8,8);ctx.translate(190,28);
  ctx.beginPath();ctx.lineJoin='round';ctx.lineCap='round';
  for(const [x,z] of tread)ctx.lineTo(x,z);
  for(const [width,colour] of [[2.2,'#00002a'],[1.8,'#00004a'],[1.52,'#0000aa'],[1.1,'#0000ff']]){
    ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.stroke();
  }
  const roll=randomStream(3917);
  function dab(x,z,r,value){
    if(x<-129-r||x>-65+r||z<160-r||z>224+r)return;
    const patch=ctx.createRadialGradient(x,z,0,x,z,r);
    patch.addColorStop(0,value);patch.addColorStop(1,'#000');
    ctx.fillStyle=patch;
    ctx.fillRect(x-r,z-r,2*r,2*r);
  }
  for(const {x,z,size,id} of sites){
    if(id==='tree'){
      dab(x,z,size*.81,'#acab00');dab(x,z,size*.18,'#ffee00');
    }else dab(x,z,size*.68,'#df7a00');
  }
  const litter=plantMesh();
  for(let i=0;i<4300;i++){
    const x=-99+roll()*31,z=174+roll()*39;
    if(pathDistance(x,z)>10 || pathDistance(x,z)<.58+roll()*.37 || z<186&&roll()<.83)continue;
    const point=(a,b)=>v(a,terrain.height(a,b)+.018,b);
    const a=roll()*tau,size=.065+.126*roll();
    const leaf=roll()<.62;
    const color=leaf?[0x946033,0x826036,0x503922,0xb58442][i%4]:i%3?0x607c2c:0x394e29;
    const side=radial(a+Math.PI/2,size*.23);
    const start=point(x,z),end=start.clone().add(radial(a,size));
    end.y=terrain.height(end.x,end.z)+.012+(leaf?0:.09);
    const mid=start.clone().lerp(end,.45);
    mid.y+=leaf?.01:.053;
    const left=mid.clone().sub(side),right=mid.clone().add(side);
    if(leaf){
      left.y=terrain.height(left.x,left.z)+.011;
      right.y=terrain.height(right.x,right.z)+.011;
    }
    const k=litter.point(start,color,.47);
    litter.point(left,color,.75);litter.point(mid,color,.98);litter.point(right,color,.58);
    litter.point(end,color,.83);
    litter.quad(k,k+1,k+4,k+2);litter.quad(k,k+2,k+4,k+3);
    if(!leaf)dab(x,z,size*1.6,'#632500');
  }
  const debris=new T.Mesh(litter.finish('Fallen leaves and new growth'),
    new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
  debris.receiveShadow=true;
  scene.add(debris);
  return new T.CanvasTexture(canvas);
}

export const forestSurface=`
  uniform sampler2D litterShade;
  float fleck(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec4 a=fract(sin(vec4(0.,31.,73.,104.)+dot(i,vec2(31.,73.)))*1375.313);
    return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
  }
  vec3 tintFloor(vec3 ground,vec2 p,float distanceM){
    vec2 uv=(p+vec2(190.,28.))/vec2(128.,256.);
    float ripple=fleck(p*.66)*.54+fleck(p*1.7)*.3+fleck(p*.12)*.16;
    float fringe=fleck(p*.033)+.45*fleck(p*.084)+ripple*.44;
    float wall=max(1.-smoothstep(-164.,-56.,p.y-31.*fringe),smoothstep(157.,235.,p.y+21.*fringe));
    vec3 leaves=mix(vec3(.033,.041,.013),vec3(.17,.138,.066),ripple);
    vec3 slope=mix(vec3(.014,.045,.033),vec3(.062,.105,.054),fringe*.63);
    float local=1.-smoothstep(.45,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    vec3 roots=texture2D(litterShade,vec2(uv.x,1.-uv.y)).rgb*local;
    vec3 meadow=mix(ground,ground*vec3(.78,.96,.65)+vec3(.07,.065,.021),.4);
    meadow*=.62+.52*ripple+.14*fringe;
    ground=mix(meadow,slope,wall*(1.-local)*(.69+.21*ripple));
    ground=mix(ground,leaves*(.44+1.9*ground.g),clamp((roots.g+.37*(ripple-.4))*1.21,0.,.94)*local);
    ground*=1.-roots.r*.74;
    if(roots.b>0.){
      float grit=fleck(p*9.);
      float tread=smoothstep(.09,1.,roots.b+.34*(fleck(p*2.3)-.5)+.12*(grit-.45));
      vec3 earth=mix(vec3(.099,.067,.035),vec3(.24,.175,.09),ripple)*(.72+.47*grit);
      earth+=.085*smoothstep(.77,.93,fleck(p*16.))*(1.-smoothstep(3.,14.,distanceM));
      ground=mix(ground,earth*(1.-.57*roots.r),tread*smoothstep(57.,68.,p.y+2.*ripple));
    }
    return ground*(.92+.29*(ripple-.5));
  }
`;
