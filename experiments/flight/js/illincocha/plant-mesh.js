// Small plants and feeding branches in metres. Bake a whole branch into
// one indexed geometry, including its pale leaf backs and flower stalks.
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from '../../vendor/three.module.js';

export const vec=(x,y,z)=>new Vector3(x,y,z);
export const offset=(v,x,y,z)=>vec(v.x+x,v.y+y,v.z+z);
export const ray=(v,a,r,h)=>offset(v,Math.cos(a)*r,h,Math.sin(a)*r);
export const turn=2*Math.PI;
const up=vec(0,1,0),east=vec(1,0,0);
const pigments=new Map();
function pigment(hex) {
  if(!pigments.has(hex))pigments.set(hex,new Color(hex));
  return pigments.get(hex);
}

export function plantMesh(random) {
  const positions=[],colors=[],indices=[],uv=[];
  function vertex(v,hex,light=1,u=-1,vCoord=0){
    positions.push(v.x,v.y,v.z);
    uv.push(u,vCoord);
    const c=pigment(hex);
    colors.push(c.r*light,c.g*light,c.b*light);
    return positions.length/3-1;
  }
  function face(a,b,c){indices.push(a,b,c);}
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
  function blade(start,tip,width,color,rise=0,shade=1) {
    const mid=start.clone().lerp(tip,.53);
    mid.y+=rise;
    const delta=vec(tip.z-start.z,0,start.x-tip.x).setLength(width);
    const a=vertex(start,color,shade*.62),b=vertex(mid.clone().sub(delta),color,shade),
      c=vertex(tip,color,shade*1.19),d=vertex(mid.add(delta),color,shade*.83);
    quad(a,b,c,d);
  }
  // Follow the same cross-section around bends, even on a vertical trunk.
  function branch(nodes,radii,color,sides=5) {
    const stripe=Array.from({length:sides},()=>.72+random()*.45);
    const bark=radii[0]>=.009;
    let right,run=0;
    for(let i=0;i<nodes.length;i++){
      if(i)run+=nodes[i].distanceTo(nodes[i-1]);
      const ax=(nodes[i+1]??nodes[i]).clone().sub(nodes[i-1]??nodes[i]).normalize();
      if(!right)right=ax.clone().cross(Math.abs(ax.y)>.93?east:up);
      const other=ax.clone().cross(right).normalize();
      right=other.clone().cross(ax);
      const base=positions.length/3;
      for(let j=0;j<sides;j++){
        const a=j*turn/sides, r=radii[i];
        const p=nodes[i].clone().addScaledVector(right,Math.cos(a)*r).addScaledVector(other,Math.sin(a)*r);
        vertex(p,color,stripe[j]*(.87+random()*.25));
        if(bark){
          // Mirror around the seam. Cell (1,3) contains only opaque bark.
          const u=1-Math.abs(2*j/sides-1),v=1-Math.abs(run%2-1);
          uv[uv.length-2]=(1.012+.976*u)/8;
          uv[uv.length-1]=(.012+.976*v)/4;
        }
        const k=base+j,l=base+(j+1)%sides;
        if(i)quad(k-sides,l-sides,l,k);
      }
    }
  }
  function twig(a,b,r,color,sides=4){branch([a,b],[r,.48*r],color,sides);}
  // A shallow cup around the midrib. The offset lower surface has its
  // own pigment, so looking up at a leaf differs from looking down on it.
  function leaf(a,b,width,green,back,curve=0,vein=false){
    const cross=vec(b.z-a.z,0,a.x-b.x).normalize();
    const vertical=cross.clone().cross(b.clone().sub(a)).normalize().negate();
    const shade=.79+.35*random(),fold=.14+random()*.14;
    const steps=vein?6:3;
    for(const side of [1,-1]){
      const color=side>0?green:back;
      const base=positions.length/3;
      for(let i=0;i<=steps;i++){
        const f=i/steps, bow=Math.sin(f*Math.PI),w=width*bow**.68;
        const mid=a.clone().lerp(b,f).addScaledVector(vertical,bow*curve+(side-1)*.00027);
        const edge=mid.clone().addScaledVector(vertical,w*fold);
        const left=edge.clone().addScaledVector(cross,-w),right=edge.clone().addScaledVector(cross,w);
        vertex(left,color,shade*(.9+f*.16));
        vertex(mid,color,shade*(.68+f*.37));
        vertex(right,color,shade*(.82+f*.28));
        if(i){
          const k=base+i*3;
          quad(k-3,k,k+1,k-2);
          quad(k-2,k+1,k+2,k-1);
        }
      }
    }
    if(vein){
      const middle=a.clone().lerp(b,.48).addScaledVector(vertical,curve);
      branch([a,middle,b],[.00135,.001,.00018],0xb6bb75,4);
      for(let j=1;j<=4;j++)for(const sign of [-1,1]){
        const f=j*.17;
        const p=a.clone().lerp(b,f).addScaledVector(vertical,curve*Math.sin(Math.PI*f));
        const q=a.clone().lerp(b,f+.14).addScaledVector(cross,sign*width*.86*Math.sin(Math.PI*(f+.14)))
          .addScaledVector(vertical,(curve+fold*width)*Math.sin(Math.PI*(f+.14)));
        twig(p,q,.00046,0xbfc68b,3);
      }
    }
  }
  function bud(p,w,h,color,n=5){
    const bottom=vertex(offset(p,0,-h,0),color,.55),top=vertex(offset(p,0,h,0),color,1.3);
    for(let j=0;j<n;j++){
      const k=vertex(ray(p,turn*j/n,w,0),color,.83+random()*.3);
      const other=top+1+(j+1)%n;
      face(k,other,top);face(other,k,bottom);
    }
  }
  // Reuse the park's painted aerial and side views of leaf clusters in
  // cell (0,3) of the shared vegetation sheet. The twig stays solid.
  function crown(p,w,h,a,tint=0xffffff){
    for(let i=0;i<3;i++){
      const b=a+i*Math.PI/3;
      const axis=vec(w*Math.cos(b),0,w*Math.sin(b));
      const v=vec(-w*Math.sin(b),0,w*Math.cos(b)).multiplyScalar(i===2?.86:.21);
      v.y=i===2?h*.32:h;
      const k=positions.length/3;
      for(let j=0;j<4;j++){
        const x=Number(j===1||j===2),y=Number(j>=2);
        vertex(p.clone().addScaledVector(axis,2*x-1).addScaledVector(v,2*y-1),tint,.74+.42*y);
        uv[uv.length-2]=(.008+.984*x)/8;
        uv[uv.length-1]=(.008+.984*y)/4;
      }
      quad(k,k+1,k+2,k+3);
    }
  }
  function geometry(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
  return {vertex,face,quad,blade,branch,twig,leaf,bud,crown,geometry,get vertexCount(){return positions.length/3;}};
}
