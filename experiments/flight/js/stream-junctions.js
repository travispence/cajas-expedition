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
