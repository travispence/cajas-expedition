// Loose cut ends pulled outwards by a low, retreating claw. Local to
// an observed bear. The plant, turf and world are never changed here.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshLambertMaterial} from '../../vendor/three.module.js';
import {stream} from '../llaviucu/mammal-surface.js';

function cutEnds(animal){
  const count=8;
  const geom=new BufferGeometry();
  const pos=new Float32BufferAttribute(new Float32Array(count*5*3),3);
  const colour=[],index=[],rgb=new Color();
  for(let j=0;j<count;j++){
    const k=j*5;
    index.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
    const tint=[0xd0b36b,0x937239,0x968c4c,0xe5c98b][j%4];
    for(const t of [.55,.64,.95,1,.84])colour.push(...rgb.setHex(tint).multiplyScalar(t).toArray());
  }
  geom.setIndex(index);
  geom.setAttribute('position',pos);
  geom.setAttribute('color',new Float32BufferAttribute(colour,3));
  const mat=new MeshLambertMaterial({side:DoubleSide,vertexColors:true});
  const mesh=new Mesh(geom,mat);
  mesh.name='Raked stems';mesh.frustumCulled=false;mesh.visible=false;
  animal.object.add(mesh);
  return {mesh,pos,dispose(){
    mesh.removeFromParent();geom.dispose();mat.dispose();
  }};
}

export function bearRake(animal,canGraze,seed){
  if(!canGraze||animal.id!=='spectacled-bear')return;
  const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const rand=stream(seed^0xaa1427);
  const shoots=[];
  let draw,ready=false,reduced,age=1;
  const disabled=()=>!ready||(reduced??media?.matches);
  const lifetime=.339;
  return {
    detail(on,reducedMotion){
      ready=on;reduced=reducedMotion;
      if(disabled()){
        age=1;
        if(draw)draw.mesh.visible=false;
      }
    },
    contact(e,i,p){
      if(disabled()||age<lifetime||!canGraze(p.x,p.z))return;
      const side=i===0?1:-1,F=e.fr.F,L=e.fr.Lf;
      shoots.length=0;
      for(let j=0;j<8;j++){
        // A few cut ends turn out past the wrist while thinner leaves
        // are carried straight back and disappear under the forearm.
        const along=-.018-.173*rand(),out=side*(.133+.172*rand());
        const dx=along*F.x+out*L.x,dz=along*F.z+out*L.z;
        const dest=e.terrainH(p.x+dx,p.z+dz);
        if(Math.abs(dest-p.y)>.076||!canGraze(p.x+dx,p.z+dz))continue;
        shoots.push({dx,dz,dy:dest-p.y,size:.061+.096*rand(),w:.0025+.0029*rand(),
          spin:side*(1.75+rand()*2.44),angle:rand()*6.28,time:.19+.11*rand()});
      }
      if(!shoots.length)return;
      draw??=cutEnds(animal);
      draw.mesh.position.copy(p);
      draw.mesh.geometry.setDrawRange(0,shoots.length*9);
      age=0;
    },
    update(dt){
      age+=dt;
      if(!draw)return;
      draw.mesh.visible=!disabled()&&age<lifetime;
      if(!draw.mesh.visible)return;
      const {pos}=draw;
      shoots.forEach(({dx,dz,dy,size,w,angle,spin,time},j)=>{
        const t=Math.min(1,age/time),a=angle+t*spin;
        const x=dx*t,z=dz*t,y=dy*t+4.905*time*time*t*(1-t);
        const settle=Math.min(1,Math.max(0,(age-time)/(lifetime-time)));
        const sx=Math.cos(a),sz=Math.sin(a),length=size*(1-settle);
        const roll=.77*Math.sin(2*a+.32*j);
        const k=j*5;
        for(const sign of [-1,1]){
          const d=sign<0?0:1;
          pos.setXYZ(k+d,x-sz*w*sign,y+Math.abs(roll*w)+w*roll*sign,z+sx*w*sign);
          pos.setXYZ(k+d+2,x+length*sx*.49-sz*w*sign,
            y+length*(.32-.27*t)+w*roll*sign,z+length*sz*.49+sx*w*sign);
        }
        pos.setXYZ(k+4,x+length*sx,y+length*.33*(1-t),z+length*sz);
      });
      pos.needsUpdate=true;
      draw.mesh.geometry.computeVertexNormals();
    },
    dispose(){draw?.dispose();},
  };
}
