// Local metres east and south of the published G12 point.
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
export const smooth = t => {t=clamp(t,0,1); return t*t*(3-2*t);};
export const crestX = z => 4-.0028*z*z+.035*z;

// Fit the outside edge of each inset to the triangles in the coarser grid.
// The ridge and stream cut are curved, so just resampling the same function
// along both edges leaves slivers of sky between their chords.
export function terrainPatch(height,bounds,spacing,outer){
  const [left,top,right,bottom]=bounds,[dx,dz]=spacing;
  const cols=(right-left)/dx,rows=(bottom-top)/dz;
  function point(u,v){
    const i=Math.round(u*cols),j=Math.round(v*rows);
    const x=left+i*dx,z=top+j*dz;
    let y;
    if(outer && (i===0||i===cols)){
      const a=top+Math.floor((z-top)/outer[1])*outer[1],t=(z-a)/outer[1];
      y=height(x,a)*(1-t)+height(x,a+outer[1])*t;
    }else if(outer && (j===0||j===rows)){
      const a=left+Math.floor((x-left)/outer[0])*outer[0],t=(x-a)/outer[0];
      y=height(a,z)*(1-t)+height(a+outer[0],z)*t;
    }else y=height(x,z);
    return [x,y,z];
  }
  return {cols,rows,point,inside:(x,z)=>x>=left && x<right && z>=top && z<bottom};
}
export function makeLandscape(data) {
  const {count:n,cell,radius,elevationDm:h,bend}=data;
  function dem(x,z) {
    const u=clamp((x+radius)/cell,0,n-1.00001),v=clamp((z+radius)/cell,0,n-1.00001);
    const i=Math.floor(u),j=Math.floor(v),dx=u-i,dz=v-j;
    const k=j*n+i;
    return ((h[k]*(1-dx)+h[k+1]*dx)*(1-dz)+(h[k+n]*(1-dx)+h[k+n+1]*dx)*dz)*.1-3140;
  }
  const segments=bend.slice(1).map(([x,z],i)=>{
    const [ax,az]=bend[i],dx=x-ax,dz=z-az;
    return {ax,az,dx,dz,length2:dx*dx+dz*dz};
  });
  function channel(x,z) {
    let best=Infinity, cx=0,cz=0,segment=-1;
    for (let i=0;i<segments.length;i++) {
      const {ax,az,dx,dz,length2}=segments[i];
      const t=clamp(((x-ax)*dx+(z-az)*dz)/length2,0,1);
      const sx=ax+dx*t,sz=az+dz*t,d2=(x-sx)**2+(z-sz)**2;
      if(d2<best) {best=d2; cx=sx; cz=sz; segment=i;}
    }
    const width=2.55+.32*Math.sin(cx*.07+cz*.10);
    return {edge:Math.sqrt(best)-width,level:dem(cx,cz)-.33,segment};
  }
  function height(x,z) {
    const base=dem(x,z);
    const ridge=8.2*Math.exp(-((x-crestX(z))**2)/410-(z*z)/7200);
    if (x < -355 || x > 209 || z < 13 || z > 113) return base+ridge;
    const {edge,level}=channel(x,z);
    const rise=clamp(.095*edge,-.48,.53);
    const influence=1-smooth((edge-2.8)/6);
    return (base+ridge)*(1-influence)+(level+rise)*influence;
  }
  // The mapped hairpin turns clockwise. Offset each section toward its inside,
  // tapering the deposit to a point at either end of the bend.
  const barRows=bend.slice(9,16).map(([x,z],i)=>{
    const [a,b]=bend[i+8], [c,d]=bend[i+10], dx=c-a,dz=d-b, length=Math.hypot(dx,dz);
    const nx=-dz/length,nz=dx/length;
    return {x,z,nx,nz,span:.5+5.4*Math.sin(Math.PI*i/6)};
  });
  function barPoint(i,t,cross) {
    const a=barRows[i], b=barRows[i+1],mix=(key)=>a[key]+(b[key]-a[key])*t;
    const x=mix('x'),z=mix('z'), nx=mix('nx'),nz=mix('nz'),mag=Math.hypot(nx,nz);
    const offset=(2.55+.32*Math.sin(x*.07+z*.10)) + cross*mix('span');
    return [x+nx*offset/mag,z+nz*offset/mag];
  }
  // Intersect a horizontal line through the plant with the same two
  // curves that bound the visible deposit. Leave the opposite bank free.
  function gravelAt(x,z,extent=1){
    let inside=false;
    const cross=([ax,az],[bx,bz])=>{
      if((az>z)!==(bz>z) && x<ax+(bx-ax)*(z-az)/(bz-az))inside=!inside;
    };
    for(let i=0;i<barRows.length-1;i++){
      const a=barRows[i],b=barRows[i+1];
      cross([a.x,a.z],[b.x,b.z]);
      cross(barPoint(i,0,extent),barPoint(i,1,extent));
    }
    const last=barRows.length-2;
    cross([barRows[0].x,barRows[0].z],barPoint(0,0,extent));
    cross([barRows.at(-1).x,barRows.at(-1).z],barPoint(last,1,extent));
    return inside;
  }
  return {height,dem,channel,barPoint,barRows,gravelAt};
}
