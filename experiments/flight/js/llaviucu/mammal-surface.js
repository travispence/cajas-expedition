import {tailChain} from '../../vendor/procedural-animals/src/core/rig/quadruped.js';
// Ring coordinates are in cm, with +X toward the muzzle. The section plane
// can rake forward under the throat or sweep back across the shoulders.
import {BufferGeometry,Color,Float32BufferAttribute,Mesh} from '../../vendor/three.module.js';

export const tau=Math.PI*2;
const inks=new Map();
function pigment(value){
  if(value.isColor)return value;
  if(!inks.has(value))inks.set(value,new Color(value));
  return inks.get(value);
}
export function mix(a,b,t){
  return pigment(a).clone().lerp(pigment(b),Math.max(0,Math.min(1,t)));
}
export function smooth(x,a,b){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}
export function stream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// Area-weighted normals in the same triangle order as Three. These few
// moving surfaces are always indexed, packed XYZ with a preallocated normal
// buffer. Touch the arrays once rather than reading back through Vector3s.
export function refreshNormals(g){
  const ix=g.index.array,verts=g.attributes.position.array,n=g.attributes.normal.array;
  n.fill(0);
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
    const x=verts[c]-verts[b],y=verts[c+1]-verts[b+1],z=verts[c+2]-verts[b+2];
    const u=verts[a]-verts[b],v=verts[a+1]-verts[b+1],w=verts[a+2]-verts[b+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
    n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
    n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
  }
  for(let j=0;j<n.length;j+=3){
    const x=n[j],y=n[j+1],z=n[j+2];
    const inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[j]=x*inv;n[j+1]=y*inv;n[j+2]=z*inv;
  }
  g.attributes.normal.needsUpdate=true;
}

export function surface(parent,material,name){
  const pos=[],colors=[],indices=[];
  function point(x,y,z,ink){
    pigment(ink).toArray(colors,colors.length);
    pos.push(x,y,z);
    return pos.length/3-1;
  }
  function ring(n,draw,first=false){
    const start=pos.length/3;
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      draw(Math.cos(a),Math.sin(a),i);
      if(first)continue;
      const j=start+i,k=start+(i+1)%n;
      indices.push(j-n,k-n,j,k-n,k,j);
    }
    return start;
  }
  function cap(start,n,last){
    for(let i=1;i<n-1;i++){
      if(last)indices.push(start,start+i,start+i+1);
      else indices.push(start,start+i+1,start+i);
    }
  }
  function bake(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(pos,3));
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new Mesh(g,material);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
  return {point,ring,cap,bake,pos,indices};
}

// A single hide from haunch to lip. Vary the width below the rib cage and
// over the cheeks, instead of sweeping an unchanging elliptical section.
export function mantle(parent,material,p,color){
  const m=surface(parent,material,'Mantle');
  const n=22;
  const [sx,sy]=p.shoulder,[dx,dy]=p.head;
  const hx=sx+dx,hy=sy+dy;
  const sections=[];
  // Three close rails at either side of the mouth. A recessed middle
  // rail opens between a fixed upper lip and the mobile jaw. Redistribute
  // the angles of the ring to keep cheek and chin smooth on both sides.
  const hinge=p.jaw&&[];
  function mouthSection(x,top,bottom){
    const [start,height,slope,tip]=p.lip;
    const f=(x-start)/(tip-start);
    const crease=height+slope*(x-start)+(tip-start<3?.19:.31)*smooth(f,.65,.98);
    const blend=smooth(f,.04,.38)*smooth(crease-bottom,.08,.54);
    const centre=Math.max(-.91,Math.min(.75,(2*crease-top-bottom)/(top-bottom)));
    const gap=Math.min(.27/(top-bottom),.999-Math.abs(centre));
    const above=Math.acos(centre+gap),below=Math.acos(centre-gap);
    return {above,below,centre:Math.acos(centre),blend};
  }
  for(const [x,top,bottom,width,rake=0,fullness=0] of p.body){
    const first=!sections.length;
    const cut=p.lip&&x>p.lip[0]?mouthSection(x,top,bottom):null;
    const start=m.ring(n,(h,z,i)=>{
      let shadow=0;
      const rail=Math.min(i,n-i);
      if(cut?.blend){
        const angle=rail<=7?cut.above*rail/7:rail===8?cut.centre:
          cut.below+(Math.PI-cut.below)*(rail-9)/2;
        const a=Math.PI*rail/11+cut.blend*(angle-Math.PI*rail/11);
        h=Math.cos(a);
        shadow=rail===8?cut.blend:0;
        z=(i>11?-1:1)*Math.sin(a)*(1-.097*shadow);
      }
      const y=.5*(top+bottom+h*(top-bottom));
      if(hinge){
        const [pivot,lip]=p.jaw;
        const joint=smooth(x,pivot,hx+p.nose[0]);
        const wrap=smooth(y,lip+.6,lip-1);
        const open=rail<8?0:rail===8?.49:1;
        hinge.push(joint*(wrap+(open-wrap)*(cut?.blend??0)));
      }
      const ink=color(x,h,z,i);
      m.point(x+rake*h,y,width*z*(1-fullness*h),shadow?mix(ink,0x1a0f0b,.46*shadow):ink);
    },first);
    if(first)m.cap(start,n,false);
    const ribs=smooth(x,p.hips[0],sx*.1)*smooth(x,sx*1.4,sx*.53);
    const weight=smooth(x,p.hips[0]+3,sx);
    sections.push({start:start*3,ribs,weight,neck:smooth(x,sx-dx*.68,hx-dx*.27),
      skull:smooth(x,hx-dx*.26,hx+dx*.17),tip:smooth(x-hx,5.7,10.69)});
  }
  m.cap(m.pos.length/3-n,n,true);
  const mesh=m.bake(),g=mesh.geometry;
  // Anchor the nape to the shoulders and the face to the same pivot as
  // ears and eyes. A gradient of angles keeps collars round through a dip.
  const rest=g.attributes.position.array.slice();
  // Only the lower edge of the muzzle follows the mandible. Weight
  // stretches from the hinge to the chin with the nose and eye rigid.
  const mandible=hinge&&new Float32Array(hinge);
  function bend(neck,head,breath,lean,gather,open,grind,dig){
    const positions=g.attributes.position;
    for(const section of sections){
      const {start,neck:w,skull:q,ribs,weight}=section;
      if(!w&&!ribs&&!weight)continue;
      const inhale=.017*ribs*breath;
      const up=dig?dig.up*section.tip:0,across=dig?dig.across*section.tip:0;
      const c=Math.cos(neck*w),s=Math.sin(neck*w);
      const cy=Math.cos(head.y*q),syaw=Math.sin(head.y*q);
      const cz=Math.cos(head.z*q),sz=Math.sin(head.z*q);
      for(let i=start;i<start+n*3;i+=3){
        const x=rest[i]-hx;
        let y=rest[i+1]-hy+inhale*(rest[i+1]-sy)+up,z=rest[i+2]*(1+inhale)+across;
        if(mandible&&mandible[i/3]){
          y-=mandible[i/3]*p.jaw[2]*open;
          z+=mandible[i/3]*p.jaw[3]*grind;
        }
        const u=cz*x-sz*y,v=sz*x+cz*y+dy;
        const forward=cy*u+syaw*z+dx;
        positions.setXYZ(i/3,sx+c*forward-s*v,sy+s*forward+c*v-weight*lean+ribs*gather,-syaw*u+cy*z);
      }
    }
    positions.needsUpdate=true;
    refreshNormals(g);
    g.boundingSphere.radius=p.extent;
  }
  return {mesh,bend};
}

// A tail chain in the project's forward-X coordinates. Each section is
// perpendicular to the chain tangent. Travelling yaw and pitch waves bend
// the tip, while fixed lengths keep the tail attached during a head dip.

export function brush(parent,material,id,p,seed){
  const fox=id==='culpeo',coati=id==='mountain-coati';
  const rand=stream(213147^seed);
  const [x,top,bottom]=p.body[0],y=(top+bottom)*.5;
  const base=[0,y+(fox?1.8:1.3),x+(fox?5.1:2.6)];
  const angles=fox?[-12,-22,-31,-38,-39,-39,-36,-34,-32,-29,-25,-20,-15,-9]:
    coati?[21,38,58,74,83,90,92,94,95,95,93,86,73,66,59,52,47,42,34,28]:
    [-19,-41,-66,-77,-81,-84];
  const length=fox?49:coati?27+rand()*3.8:9;
  const spacing=length/angles.length;
  const joints=tailChain({root:base},'root',angles,angles.map(()=>spacing));
  const n=fox?12:9,rows=angles.length+1;
  const m=surface(parent,material,'Brush');
  const phase=rand()*3;
  const bars=29.2+rand()*4.8,bias=rand()*2.6;
  const charcoal=.61+.1*rand();
  // Some individuals hook the last third a little more strongly.
  // Vary the bend rather than scaling a finished tail silhouette.
  const crook=coati?(rand()-.42)*1.07:0;
  const list=coati?(rand()-.5)*.68:0;
  const sections=[];
  for(let j=0;j<rows;j++){
    const u=j/angles.length,a=angles[Math.min(j,angles.length-1)]*Math.PI/180;
    const [z,y,x]=joints['tail'+j];
    const radius=fox?(3.3+1.85*Math.sin(u*3.19))*(1-.95*smooth(u,.77,1)):
      coati?(1.98-.35*u)*(1-.81*smooth(u,.91,1)):
      3.02*(1-.9*smooth(u,.26,1));
    const band=.5+.5*Math.cos(u*bars+bias+.38*Math.sin(u*9+bias));
    const start=m.ring(n,(h,d)=>{
      let ink;
      if(fox){
        ink=mix(p.side,p.back,smooth(h,-.1,.81));
        ink=mix(ink,0xaa6837,smooth(h,.13,-.63));
        ink=mix(ink,0x2a211e,smooth(u,charcoal,charcoal+.15));
      }else if(coati)ink=mix(0x30271e,0x79673f,smooth(band,.09,.91)*smooth(u,1,.87));
      else ink=mix(0xe3c9ad,p.side,smooth(h,-.63,.27));
      m.point(x+h*radius*Math.sin(a),y+h*radius*Math.cos(a),z-d*radius,ink);
    },!j);
    if(!j)m.cap(start,n,false);
    sections.push({u,a:a+crook*smooth(u,.51,.91),start,radius});
  }
  m.cap(m.pos.length/3-n,n,true);
  const mesh=m.bake(),g=mesh.geometry,pos=g.attributes.position;
  g.boundingSphere.radius=p.extent;
  function pose(t,drive,lower,cycle,running=false){
    let [z,y,x]=base;
    for(const {u,a,start,radius} of sections){
      const quiet=coati?1-.68*lower:1;
      const pitch=a+(running?drive*((coati?.42:fox?-.05:-.38)+.16*Math.sin(cycle-3*u)):0)+
        quiet*(.05+.11*u)*Math.sin(t*1.72-2.7*u+phase)+
        (coati?-.22*drive+.13*lower+.17*quiet*u*Math.sin(t*2.46-4.6*u):fox?.24*drive:.21*drive)+drive*.07*Math.sin(cycle-3*u);
      const yaw=list*u*u+(coati?.48*quiet:.21)*Math.sin(t*1.51-2.84*u)+drive*.12*Math.sin(cycle+1.7*u);
      const c=Math.cos(pitch),s=Math.sin(pitch),b=Math.sin(yaw),d=Math.cos(yaw);
      for(let i=0;i<n;i++){
        const h=Math.cos(tau*i/n)*radius,w=Math.sin(tau*i/n)*radius;
        pos.setXYZ(start+i,x+h*s*d-w*b,y+h*c,z-h*s*b-w*d);
      }
      x-=spacing*c*d;y+=spacing*s;z+=spacing*c*b;
    }
    pos.needsUpdate=true;
    refreshNormals(g);
  }
  return {mesh,pose};
}
