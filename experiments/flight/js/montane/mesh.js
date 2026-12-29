// Y up. Herb meshes are in metres. Trees are in units of adult height.
import * as T from '../../vendor/three.module.js';

export const tau=Math.PI*2, golden=Math.PI*(3-Math.sqrt(5));
export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const radial=(angle,r,y=0)=>v(r*Math.sin(angle),y,r*Math.cos(angle));
export function randomStream(seed) {
  let state=seed>>>0;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}

// Per-vertex pigment retains root shade, new growth and the two halves of a
// folded leaf even in the unlit distant views.
export function plantMesh() {
  const pos=[],col=[],idx=[],pigments=new Map();
  function point(p,hex,gain=1){
    let color=hex;
    if(!color.isColor){
      if(!pigments.has(hex))pigments.set(hex,new T.Color(hex));
      color=pigments.get(hex);
    }
    pos.push(p.x,p.y,p.z);
    col.push(color.r*gain,color.g*gain,color.b*gain);
    return pos.length/3-1;
  }
  function quad(a,b,c,d){idx.push(a,b,c,a,c,d);}
  function stem(a,b,r,s,color,faces=4,gain=1,cap) {
    const direction=b.clone().sub(a).normalize();
    const right=v().crossVectors(direction,Math.abs(direction.y)>.9?v(0,0,1):v(0,1,0)).normalize();
    const normal=v().crossVectors(direction,right);
    const first=pos.length/3;
    for(let i=0;i<faces;i++){
      const turn=i*tau/faces;
      const side=right.clone().multiplyScalar(Math.cos(turn)).addScaledVector(normal,Math.sin(turn));
      const lit=gain*(.86+.17*side.y-.16*side.x+.09*side.z);
      const k=point(a.clone().addScaledVector(side,r),color,lit*.84);
      point(b.clone().addScaledVector(side,s),color,lit);
      const next=first+2*((i+1)%faces);
      quad(k,next,next+1,k+1);
    }
    if(cap!==undefined){
      // Split the hard edge from the side wall. An animal resting
      // on the lip sees one solid plane, at exactly the stem end.
      const start=pos.length/3;
      for(let i=0;i<faces;i++){
        point(v().fromArray(pos,3*(first+2*i+1)),cap,gain);
        if(i>1)idx.push(start,start+i-1,start+i);
      }
    }
  }
  // The left and right edges share a raised midrib. Heart-shaped blades
  // have two basal lobes behind the petiole, sage leaves have pleated margins.
  function leaf(a,angle,length,rise,width,color,gain,form='blade'){
    const shape=form==='heart'?[[-.12,.46],[.12,1],[.54,.73]]:
      form==='sage'?[[.09,.5],[.22,.88],[.36,1],[.47,.93],[.60,.97],[.72,.71],[.86,.53]]:
      [[.29,.88],[.64,.84]];
    const base=point(a,color,gain*.51);
    let row;
    for(const [t,w] of shape){
      const bend=Math.sin(t*Math.PI);
      const p=a.clone().add(radial(angle,length*t,rise*t+width*.59*bend));
      const pleat=form==='sage'&&row%2 ? .35 : 0;
      const side=radial(angle+Math.PI/2,w*width);
      const left=point(p.clone().sub(side),color,gain*(.73-pleat));
      point(p.clone().add(v(0,width*.27*w,0)),color,gain*1.17);
      point(p.clone().add(side),color,gain*(.93-pleat));
      if(row===undefined)idx.push(base,left,left+1,base,left+1,left+2);
      else{quad(row,left,left+1,row+1);quad(row+1,left+1,left+2,row+2);}
      row=left;
    }
    const tip=point(a.clone().add(radial(angle,length,rise)),color,gain*.85);
    idx.push(row,tip,row+1,row+1,tip,row+2);
  }
  function finish(name) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setIndex(idx);
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    g.name=name;
    return g;
  }
  return {point,quad,stem,leaf,idx,finish};
}
