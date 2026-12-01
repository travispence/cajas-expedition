// Work in plan view. At a confluence (or a folded inside bend) keep the
// first sheet and cut its footprint out of subsequent ones. Water is opaque.
export function joinStreamTriangles(positions, indices, interpolate) {
  const size=12, bins=new Map(), result=[];
  const x=i=>positions[3*i], z=i=>positions[3*i+2];
  const cross=(a,b,p)=>(x(b)-x(a))*(z(p)-z(a))-(z(b)-z(a))*(x(p)-x(a));
  const epsilon=1e-7;
  function split(polygon,a,b,sign) {
    const inside=[], outside=[];
    for(let i=0;i<polygon.length;i++) {
      const p=polygon[i], q=polygon[(i+1)%polygon.length];
      const dp=sign*cross(a,b,p),dq=sign*cross(a,b,q);
      if(dp>=-epsilon)inside.push(p);
      if(dp<=epsilon)outside.push(p);
      if((dp>epsilon && dq< -epsilon)||(dp< -epsilon && dq>epsilon)) {
        const v=interpolate(p,q,dp/(dp-dq));
        inside.push(v);outside.push(v);
      }
    }
    return [inside,outside];
  }
  function subtract(polygon,clip) {
    // Touching at a corner or a shared edge has no area. Test both polygons'
    // edge normals before splitting so adjacent strip triangles stay intact.
    const sign=Math.sign(cross(polygon[0],polygon[1],polygon[2])) ||
      Math.sign(polygon.reduce((s,a,i)=>s+cross(polygon[0],a,polygon[(i+1)%polygon.length]),0));
    for(let i=0;i<polygon.length;i++) {
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      if(a!==b && clip.ids.every(p=>sign*cross(a,b,p)<=epsilon))return [polygon];
    }
    for(let i=0;i<3;i++) {
      const a=clip.ids[i],b=clip.ids[(i+1)%3];
      if(polygon.every(p=>clip.sign*cross(a,b,p)<=epsilon))return [polygon];
    }
    const kept=[];
    let remainder=polygon;
    for(let i=0;i<3 && remainder.length>=3;i++) {
      const [inside,outside]=split(remainder,clip.ids[i],clip.ids[(i+1)%3],clip.sign);
      if(outside.length>=3)kept.push(outside);
      remainder=inside;
    }
    return kept;
  }
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2],area=cross(a,b,c);
    if(Math.abs(area)<=epsilon)continue;
    const xmin=Math.min(x(a),x(b),x(c)),xmax=Math.max(x(a),x(b),x(c));
    const zmin=Math.min(z(a),z(b),z(c)),zmax=Math.max(z(a),z(b),z(c));
    const tri={ids:[a,b,c],sign:Math.sign(area),xmin,xmax,zmin,zmax,seen:-1};
    let pieces=[tri.ids];
    for(let iz=Math.floor(zmin/size);iz<=Math.floor(zmax/size);iz++)
      for(let ix=Math.floor(xmin/size);ix<=Math.floor(xmax/size);ix++) {
        const key=ix+iz*65536;
        let bin=bins.get(key);
        if(!bin){bin=[];bins.set(key,bin);}
        for(const prev of bin) {
          if(!pieces.length)break;
          if(prev.seen===i || prev.xmax<=xmin || prev.xmin>=xmax || prev.zmax<=zmin || prev.zmin>=zmax)continue;
          prev.seen=i;
          pieces=pieces.flatMap(p=>subtract(p,prev));
        }
        bin.push(tri);
      }
    for(const poly of pieces)for(let j=1;j+1<poly.length;j++)
      if(Math.abs(cross(poly[0],poly[j],poly[j+1]))>epsilon)result.push(poly[0],poly[j],poly[j+1]);
  }
  // Snap a trimmed tributary lip to the receiving triangle's plane. Preserve
  // the tributary's own texture coordinates for the approach to the seam.
  const resolved=new Map();
  for(let i=0;i<result.length;i++) {
    const v=result[i];
    if(resolved.has(v)){result[i]=resolved.get(v);continue;}
    const bin=bins.get(Math.floor(x(v)/size)+Math.floor(z(v)/size)*65536);
    let replacement=v;
    for(const tri of bin??[]) {
      if(x(v)<tri.xmin-epsilon || x(v)>tri.xmax+epsilon ||
         z(v)<tri.zmin-epsilon || z(v)>tri.zmax+epsilon)continue;
      const [a,b,c]=tri.ids;
      if(v===a || v===b || v===c)break;
      const ab=cross(a,b,v),bc=cross(b,c,v),ca=cross(c,a,v);
      if(Math.min(ab*tri.sign,bc*tri.sign,ca*tri.sign)<-epsilon)continue;
      const y=(bc*positions[3*a+1]+ca*positions[3*b+1]+ab*positions[3*c+1])/(ab+bc+ca);
      if(Math.abs(y-positions[3*v+1])>.0001) {
        replacement=interpolate(v,v,0);
        positions[3*replacement+1]=y;
      }
      break;
    }
    result[i]=replacement;resolved.set(v,replacement);
  }
  return result;
}

// Ground-fitted corner guides at the confluence walking site. The last two
// components are the sum of the unit directions along the two shore edges.
// A quadratic fillet meets both edges tangentially at the trim distance.
const poolCorners = [
  // x, z, trim (metres), bisector X and Z
  [5761.41,2836.61,1.45,-1.30,.77],
  [5760.66,2838.77,2.05,1.26,-.62],
  [5767.53,2841.17,4.00,-1.78,.21],
  [5768.48,2853.28,1.85,1.36,-.85],
  [5776.74,2847.19,2.60,-.01,.84],
  [5780.52,2845.80,2.90,1.70,.13],
  [5785.92,2839.56,2.10,-.99,.25],
  [5764.38,2829.75,1.45,1.35,-.81],
];

export function roundConfluenceBanks(positions, indices, interpolate, margin, ground) {
  const result=[], moved=new Set(), midpoints=new Map();
  const x=id=>positions[3*id], z=id=>positions[3*id+2];
  function refine(a,b,c,corners) {
    const minX=Math.min(x(a),x(b),x(c)),maxX=Math.max(x(a),x(b),x(c));
    const minZ=Math.min(z(a),z(b),z(c)),maxZ=Math.max(z(a),z(b),z(c));
    const nearby=corners.filter(([cx,cz,r])=>minX<=cx+r && maxX>=cx-r && minZ<=cz+r && maxZ>=cz-r);
    if(nearby.length) {
      const ids=[a,b,c];
      let longest=.48**2,edge=-1;
      for(let j=0;j<3;j++) {
        const p=ids[j],q=ids[(j+1)%3];
        const length=(x(q)-x(p))**2+(z(q)-z(p))**2;
        if(length>longest){longest=length;edge=j;}
      }
      if(edge>=0) {
        const p=ids[edge],q=ids[(edge+1)%3],opposite=ids[(edge+2)%3];
        const key=Math.min(p,q)+','+Math.max(p,q);
        if(!midpoints.has(key))midpoints.set(key,interpolate(p,q,.5));
        const mid=midpoints.get(key);
        refine(p,mid,opposite,nearby);
        refine(mid,q,opposite,nearby);
        return;
      }
      moved.add(a);moved.add(b);moved.add(c);
    }
    result.push(a,b,c);
  }
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    // Only this pool uses the hand-fitted curves. Keep distant triangles intact.
    if(Math.min(x(a),x(b),x(c))<5790 && Math.max(x(a),x(b),x(c))>5757 &&
       Math.min(z(a),z(b),z(c))<2856 && Math.max(z(a),z(b),z(c))>2827)
      refine(a,b,c,poolCorners);
    else result.push(a,b,c);
  }
  // Deform all incident water and soil together before resolving overlaps.
  for(const id of moved) {
    const px=x(id),pz=z(id);
    let dx=0,dz=0;
    for(const [cx,cz,trim,bx,bz] of poolCorners) {
      const t=Math.max(0,1-Math.hypot(px-cx,pz-cz)/trim);
      dx+=.25*trim*t*t*bx;dz+=.25*trim*t*t*bz;
    }
    if(!dx && !dz)continue;
    if(margin[id])positions[3*id+1]+=margin[id]*(ground(px+dx,pz+dz)-ground(px,pz));
    positions[3*id]=Math.fround(px+dx);positions[3*id+2]=Math.fround(pz+dz);
  }
  return result;
}
