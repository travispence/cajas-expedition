// Local units are chosen for each species. A change of units on the root
// group returns all geometry to metres. +X points to the nose, +Y is up.
// Bake each rigid part to one vertex-coloured mesh for both renderers.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshLambertMaterial,Vector3}
  from '../../vendor/three.module.js';

const tau=Math.PI*2;
const paint=new Color();
export const sides=[-1,1];

export function rig(name,scale=1) {
  const group=new Group();
  group.name=name;
  group.scale.setScalar(scale);
  const material=new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
  const parts=[];
  function part(parent=group,x=0,y=0,z=0){
    const mesh=new Mesh(new BufferGeometry(),material);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    const points=[],colors=[],indices=[];
    function vertex(x,y,z,color){
      points.push(x,y,z);
      paint.set(color).toArray(colors,colors.length);
      return points.length/3-1;
    }
    function triangle(a,b,c,color){
      indices.push(vertex(...a,color),vertex(...b,color),vertex(...c,color));
    }
    function join(start,n){
      for(let i=0;i<n;i++){
        const a=start+i,b=start+(i+1)%n;
        indices.push(a,b,a+n,b,b+n,a+n);
      }
    }
    // Elliptical stations along a changing profile. The optional callback
    // assigns pigment to each sector (countershading, eye stripes, belly).
    function loft(rows,color,n=10,z=0,angle=0,offsetX=0,offsetY=0){
      const cs=Math.cos(angle),sn=Math.sin(angle),start=points.length/3;
      for(let k=0;k<rows.length;k++){
        const [x,y,h,w]=rows[k];
        for(let i=0;i<n;i++){
          const f=Math.cos(tau*i/n),d=Math.sin(tau*i/n);
          vertex(offsetX+cs*x-sn*(y+f*h),offsetY+sn*x+cs*(y+f*h),z+w*d,
            typeof color==='function'?color(k,f,d,i):color);
        }
        if(k>0)join(start+(k-1)*n,n);
      }
      // Close the two ends, using vertices on the rim to avoid pole seams.
      const last=start+(rows.length-1)*n;
      for(let i=1;i<n-1;i++)indices.push(start,start+i+1,start+i,last,last+i,last+i+1);
    }
    function oval(x,y,z,a,b,c,color,angle=0,n=7,rings=5){
      const rows=[];
      for(let i=0;i<rings;i++){
        const u=Math.PI*((i+.1)/(rings-.8)-.5);
        rows.push([a*Math.sin(u),0,b*Math.cos(u),c*Math.cos(u)]);
      }
      loft(rows,color,n,z,angle,x,y);
    }
    // Tapered rods. Optional bands follow the limb along its own axis.
    function rod(a,b,r,s,color,n=6,bands){
      const A=new Vector3(...a),B=new Vector3(...b),p=new Vector3();
      const w=B.clone().sub(A).normalize();
      const u=new Vector3(0,0,1);
      if(Math.abs(w.z)>.94)u.set(0,1,0);
      u.cross(w).normalize();
      const v=w.clone().cross(u);
      const start=points.length/3;
      const stops=bands??[[0,color],[1,color]];
      for(let k=0;k<stops.length;k++){
        const [t,ink]=stops[k],radius=r+t*(s-r);
        for(let i=0;i<n;i++){
          p.lerpVectors(A,B,t).addScaledVector(u,radius*Math.cos(tau*i/n))
            .addScaledVector(v,radius*Math.sin(tau*i/n));
          vertex(p.x,p.y,p.z,ink);
        }
        if(k>0)join(start+(k-1)*n,n);
      }
      const last=start+(stops.length-1)*n;
      for(let i=1;i<n-1;i++)indices.push(start,start+i+1,start+i,last,last+i,last+i+1);
    }
    function eye(x,y,z,r,iris,side){
      oval(x,y,z,r,r*.93,r*.72,0x1a1211,0,8);
      oval(x,y,z+side*r*.38,r*.81,r*.78,r*.49,iris,0,8);
      oval(x+r*.09,y,z+side*r*.75,r*.56,r*.61,r*.22,0x0d0909,0,7);
      oval(x+r*.35,y+r*.29,z+side*r*.92,r*.19,r*.17,r*.11,0xfff5d6,0,5,3);
    }
    parts.push(()=>{
      const g=mesh.geometry;
      g.setAttribute('position',new Float32BufferAttribute(points,3));
      g.setAttribute('color',new Float32BufferAttribute(colors,3));
      g.setIndex(indices);
      g.computeVertexNormals();g.computeBoundingSphere();
    });
    return {mesh,loft,oval,rod,triangle,eye};
  }
  function finish(animate=()=>{}){
    for(const bake of parts)bake();
    parts.length=0;
    return {group,animate,dispose(){
      group.removeFromParent();
      group.traverse(o=>o.geometry?.dispose());material.dispose();
    }};
  }
  return {part,finish,group};
}
