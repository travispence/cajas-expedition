// Shared local frames for flowers and foliage. The camera and the insects
// use the same point in metres. Changing the surface resolution must never
// reroll the shoot or move the organ carried at its tip.
import { vec, turn } from '../illincocha/plant-mesh.js';

export function growthStream(random) {
  let seed=(random()*4294967296)>>>0;
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// Single skin, signed width. Wind from base to tip then left to right.
// For a horizontal leaf pointing east, positive width points south (-Z).
// UV flags are never mixed across a face. Older/canvas materials use pigment.
export function lamina(m,rows,cols,point,flag=-2) {
  const stride=cols+1;
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const [p,pigment,light]=point(i/rows,j*2/cols-1,i,j);
    const k=m.vertex(p,pigment,light,flag);
    if(i&&j)m.quad(k-stride-1,k-1,k,k-stride);
  }
}

// Radial sections follow a common unit axis. A row can turn inward to
// give a throat or bell a shaded interior without capping its aperture.
export function section(m,origin,axis,rows,n,flag=-3) {
  const left=vec(1,0,0);
  if(Math.abs(axis.x)>.9)left.set(0,1,0);
  const front=axis.clone().cross(left).normalize();
  left.crossVectors(front,axis);
  for(const [i,[depth,r,color,gain=1,squash=1]] of rows.entries()){
    const centre=origin.clone().addScaledVector(axis,depth);
    if(r===0&&i===rows.length-1){
      const k=m.vertex(centre,color,gain,flag);
      for(let j=0;j<n;j++)m.face(k-n+j,k-n+(j+1)%n,k);
      continue;
    }
    for(let j=0;j<n;j++){
      const a=turn*j/n,u=Math.cos(a),v=Math.sin(a);
      const point=centre.clone().addScaledVector(left,r*u).addScaledVector(front,r*v*squash);
      const k=m.vertex(point,color,gain*(.91-.15*u+.18*v),flag);
      const next=j<n-1?k+1:k+1-n;
      if(i)m.quad(k-n,next-n,next,k);
    }
  }
}

export function grain(m,at,dir,len,w,color,sides=5,flat=1) {
  section(m,at,dir,[[-len,.19*w,color,.69,flat],[-len*.46,w,color,.86,flat],
    [len*.55,.94*w,color,1.17,flat],[len,.21*w,color,1.25,flat]],sides);
}

// Follow each node exactly. Limiting the tangent to the shorter internode
// prevents a curved, long leader from looping at the next short pedicel.
// Positions returned by this sweep are also the attachment points for leaves.
export function stemCurve(m,nodes,radii,color,sides,steps){
  const tangents=nodes.map((p,i)=>{
    const before=p.clone().sub(nodes[i-1]??p),after=(nodes[i+1]??p).clone().sub(p);
    if(!i)return after;
    if(i===nodes.length-1)return before;
    const span=Math.min(before.length(),after.length());
    return before.normalize().add(after.normalize()).multiplyScalar(.51*span);
  });
  const path=[],widths=[];
  for(let i=0;i<nodes.length-1;i++){
    const here=nodes[i],there=nodes[i+1];
    for(let k=0;k<steps;k++){
      const t=k/steps,s=1-t;
      const p=here.clone().lerp(there,t*t*(3-2*t))
        .addScaledVector(tangents[i],s*s*t).addScaledVector(tangents[i+1],-t*t*s);
      path.push(p);
      widths.push((radii[i]*s+radii[i+1]*t)*(1-.092*Math.sin(Math.PI*t)**.7));
    }
  }
  path.push(nodes.at(-1));widths.push(radii.at(-1));
  m.branch(path,widths,color,sides);
  return path;
}
