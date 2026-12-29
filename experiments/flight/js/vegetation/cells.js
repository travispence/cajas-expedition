// Cache surveyed terrain, never the current growth or a GPU slot. The grid
// indices identify a plant even when an entire page has been evicted.
// The numeric key has room for over 1,000 km at our finest grid spacing.
export function habitatCells({spacing, sample, side=12, limit, name}) {
  const width=spacing*side, cells=new Map();
  let sampled=0, hits=0, reused=0, built=0, prefetched=0, evicted=0, roots=0;
  let queue=[],cursor=0,planX=Infinity,planZ=Infinity,planRadius=-1;
  const key=(ix,iz)=>iz*1048576+ix;
  function fill(ix,iz,id) {
    const sites=[];
    for(let z=iz*side;z<(iz+1)*side;z++){
      for(let x=ix*side;x<(ix+1)*side;x++){
        const site=sample(x,z);
        if(site)sites.push(site);
      }
    }
    if(cells.size>=limit){
      const oldest=cells.keys().next().value;
      roots-=cells.get(oldest).sites.length;
      cells.delete(oldest);
      evicted++;
    }
    const cell={ix,iz,sites};
    cells.set(id,cell);
    sampled+=side*side;
    roots+=sites.length;
    built++;
    return cell;
  }

  // Reject the whole square before visiting its plants. The extra boundary
  // check keeps the disk identical to a direct scatter on sloping terrain.
  function disk(cx,cz,r,each){
    const highX=Math.floor((cx+r)/width),highZ=Math.floor((cz+r)/width);
    for(let iz=Math.floor((cz-r)/width);iz<=highZ;iz++){
      const dz=Math.max(0,Math.abs((iz+.5)*width-cz)-width*.5);
      for(let ix=Math.floor((cx-r)/width);ix<=highX;ix++){
        const dx=Math.max(0,Math.abs((ix+.5)*width-cx)-width*.5);
        if(dx*dx+dz*dz<=r*r)each(ix,iz,key(ix,iz));
      }
    }
  }
  function visit(cx,cz,r,accept,cachedOnly=false){
    const rr=r*r;
    let complete=true;
    disk(cx,cz,r,(ix,iz,id)=>{
      let cell=cells.get(id);
      if(cell){
        hits++;
        reused+=cell.sites.length;
        cells.delete(id);
        cells.set(id,cell);
      }else if(cachedOnly){
        complete=false;
        return;
      }else cell=fill(ix,iz,id);
      for(const site of cell.sites){
        const d2=(site.x-cx)**2+(site.z-cz)**2;
        if(d2<=rr)accept(site,d2);
      }
    });
    return complete;
  }
  // Move the expensive bank, trail and rock queries for the incoming edge
  // across earlier frames. Never wait on idle callbacks to draw the next view.
  function warm(cx,cz,r,pages,aim){
    if((cx-planX)**2+(cz-planZ)**2>=width*width*.09 || planRadius!==r){
      planX=cx;planZ=cz;planRadius=r;
      queue.length=cursor=0;
      const x=cx+(aim?.x??0),z=cz+(aim?.z??0);
      disk(cx,cz,r,(ix,iz,id)=>{
        if(!cells.has(id))queue.push({ix,iz,id,d2:((ix+.5)*width-x)**2+((iz+.5)*width-z)**2});
      });
      if(queue.length>1)queue.sort((a,b)=>a.d2-b.d2);
    }
    while(pages>0 && cursor<queue.length){
      const {ix,iz,id}=queue[cursor++];
      if(cells.has(id))continue;
      fill(ix,iz,id);
      prefetched++;
      pages--;
    }
  }
  function clear(){
    cells.clear();
    planX=Infinity;
    queue.length=cursor=roots=0;
  }
  const stats=()=>({name,spacing,width,resident:cells.size,limit,roots,sampled,hits,built,prefetched,reused,evicted,pending:queue.length-cursor});
  function survey(cx,cz,r,fn){
    disk(cx,cz,r,(ix,iz,id)=>{
      const cell=cells.get(id);
      if(cell)fn(ix*width,iz*width,width,cell.sites);
    });
  }
  return {spacing,width,visit,warm,stats,clear,survey};
}

// Measure camera travel, including sideways runs and glides in a crosswind.
// Never move the visible disk. Only the next, still invisible cells get a lead.
export function createPlantLead(){
  let x=NaN,y=NaN,z=NaN,vx=0,vy=0,vz=0,speed=0,advance=0,turn=0;
  const offset={x:0,z:0};
  function update(eye,dt){
    const dx=eye.x-x,dy=(eye.y??0)-y,dz=eye.z-z;
    x=eye.x;y=eye.y??0;z=eye.z;
    const distance=Math.sqrt(dx*dx+dz*dz);
    if(!(dt>0 && distance<=2+dt*530 && Math.abs(dy)<=6+dt*175)){
      vx=vy=vz=speed=advance=turn=0;
      return;
    }
    const a=1-Math.exp(-dt*(speed>65 ? 24 : 13));
    // Filtered velocity lags a banking camera by a few frames. Turn the
    // prediction through half the expected arc, never the visible disk.
    const angle=distance>dt*12 && speed>12 ? Math.atan2(vx*dz-vz*dx,vx*dx+vz*dz) : 0;
    turn+=(Math.max(-1.25,Math.min(1.25,angle*a/dt))-turn)*a;
    vx+=(dx/dt-vx)*a;
    vz+=(dz/dt-vz)*a;
    vy+=(dy/dt-vy)*a;
    speed=Math.sqrt(vx*vx+vz*vz);
    advance=Math.min(dt,.06)*speed;
  }
  function warm(grid,radius,pages,margin){
    project(.24,margin,offset);
    // The incoming strip has area ≈ diameter × travel per frame. At
    // altitude one update can cross several rows on a slower display.
    // Protect the frame budget on a dive, and never prefetch on a teleport.
    const cells=grid.width ? Math.ceil(2*radius*advance/(grid.width*grid.width)) : 0;
    grid.warm(x+offset.x,z+offset.z,radius,Math.max(pages,Math.min(cells,2*pages)));
  }
  function project(seconds,limit,output){
    const gain=Math.min(seconds,limit/Math.max(1,speed));
    const angle=.5*turn*gain,cos=Math.cos(angle),sin=Math.sin(angle);
    output.x=(vx*cos-vz*sin)*gain;output.z=(vz*cos+vx*sin)*gain;
    return output;
  }
  // Predict the exact next snapped source disk. Warming a larger circle
  // centred on the eye wastes pages on the receding bank at boost speed.
  function nextWindow(cx,cz,size,out){
    if(speed<18 || !Number.isFinite(cx+cz))return false;
    const tx=vx ? (cx+Math.sign(vx)*size-x)/vx : Infinity;
    const tz=vz ? (cz+Math.sign(vz)*size-z)/vz : Infinity;
    const seconds=Math.min(tx,tz);
    if(seconds<0 || seconds>1.15)return false;
    project(seconds+.012,size*2,out);
    out.x=Math.round((x+out.x)/size)*size;
    out.z=Math.round((z+out.z)/size)*size;
    return out.x!==cx || out.z!==cz;
  }
  return {update,warm,project,nextWindow,reading:()=>({vx,vy,vz,speed,turn})};
}

// Grasses compete with colonies for the same patch of ground. Use the
// flower candidates even when the atlas is loading, the camera turns or a
// flower is cut. A small direct-mapped cache shares the seed lookup between
// hundreds of nearby shoots. Evicting a slot never changes the result.
export function flowerOpenings({plotX,plotZ,plotRoll},spacing){
  const keys=new Int32Array(4096),xs=new Float64Array(4096),zs=new Float64Array(4096);
  const r=1.46;
  return function height(x,z){
    const endX=Math.floor((x+r)/spacing),endZ=Math.floor((z+r)/spacing);
    let dist=r*r;
    for(let j=Math.floor((z-r)/spacing);j<=endZ;j++){
      for(let i=Math.floor((x-r)/spacing);i<=endX;i++){
        const key=(j+16384)*32768+i+16384,k=(i&63)+((j&63)<<6);
        if(keys[k]!==key){
          keys[k]=key;
          if(plotRoll(i,j)>.48){xs[k]=Infinity;continue;}
          xs[k]=plotX(i,j,spacing);
          zs[k]=plotZ(i,j,spacing);
        }
        const dx=xs[k]-x,dz=zs[k]-z;
        dist=Math.min(dist,dx*dx+dz*dz);
      }
    }
    if(dist>=r*r)return 1;
    const t=Math.max(0,(Math.sqrt(dist)-.27)/(r-.27));
    return .08+.92*t*t*(3-2*t);
  };
}

// Root shade ends at 21 m, blades at 20 m. Test the lower frustum plane
// before refilling the whole 28 m disk. Keep a square's full half-diagonal
// in the test, plus a vertical allowance for tips and relief between probes.
// Tilting down, rolling the camera or crossing a steep bank keeps the layer.
export function meadowInView(camera,ground,terrain,normal){
  const eye=camera.position;
  if(eye.y-ground<14 || !camera.isPerspectiveCamera)return true;
  const p=camera.projectionMatrix.elements;
  normal.set(0,p[5],p[9]-1).normalize().applyQuaternion(camera.quaternion);
  if(normal.y<=0)return true;
  const downward=Math.hypot(normal.x,normal.z);
  const depth=21*downward;
  const height=eye.y-2.8;
  if(height-ground<=depth)return true;
  const radius=2*Math.SQRT2;
  for(let dz=-20;dz<=20;dz+=4){
    for(let dx=-20;dx<=20;dx+=4){
      if(dx*dx+dz*dz>24*24)continue;
      const drop=height-terrain(eye.x+dx,eye.z+dz);
      if(drop>depth)continue;
      if(drop<0)return true;
      if(normal.x*dx+normal.z*dz+radius*downward<normal.y*drop)continue;
      const distance=Math.max(0,Math.sqrt(dx*dx+dz*dz)-radius);
      if(distance*distance+drop*drop<=21*21)return true;
    }
  }
  return false;
}
