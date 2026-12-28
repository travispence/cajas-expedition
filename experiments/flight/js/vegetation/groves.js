// Start on the open side of the hillside. Keep the course identical
// when comparing with the old distribution, including launch altitude.
const flights={
  unidas:[3510,-3510,1085,201,-7],
  barrancos:[7990,155,909,51,-8],
  hunanchi:[1120,8140,967,44,-5],
  south:[6040,6030,960,203,-5],
  east:[6030,2380,975,301,-6],
  north:[6440,-4290,1100,289,-5],
};
export function groveFlight(site){
  const [x,z,y,az,tilt]=flights[Object.hasOwn(flights,site)?site:'unidas'];
  return {mode:'flight',x,z,y,heading:az*Math.PI/180,pitch:tilt*Math.PI/180};
}

export const groveSpacing=5;
const key=(x,z)=>Math.floor(z/groveSpacing)*10000+Math.floor(x/groveSpacing);
const square=(x,z)=>Math.floor(z/10)*10000+Math.floor(x/10);

// The new lattice has at most one root per 5 m bucket. Reuse the actual
// tree records for the near-detail check instead of duplicating positions.
function nearby(roots,x,z){
  const id=key(x,z);
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const tree=roots.get(id+j*10000+i);
    if(tree && (tree.x-x)**2+(tree.z-z)**2<2.9**2)return true;
  }
  return false;
}

export async function plantGroves({tiles,hash,noise,ground,add,yieldFrame}){
  const {groveRows}=await import('./grove-rows.js');
  const mask=new Set(),roots=new Map(),originals=new Map();
  for(const row of groveRows){
    for(let i=1;i<row.length;i+=2)for(let x=row[i];x<row[i+1];x+=10)
      mask.add(square(x,row[0]));
  }
  // Original companion trees may share a bucket. Index only those near
  // a mapped stand and release this temporary index after planting.
  for(const tile of tiles.values())for(const tree of tile.trees){
    const {x,z}=tree;
    if(!mask.has(square(x-3,z-3)) && !mask.has(square(x+3,z-3)) &&
       !mask.has(square(x-3,z+3)) && !mask.has(square(x+3,z+3)))continue;
    const id=key(x,z);
    if(!originals.has(id))originals.set(id,[]);
    originals.get(id).push(tree);
  }
  function existing(x,z){
    const id=key(x,z);
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const bucket=originals.get(id+j*10000+i);
      if(bucket)for(const p of bucket)if((p.x-x)**2+(p.z-z)**2<2.9**2)return true;
    }
    return false;
  }
  let work=0;
  for(const row of groveRows){
    for(let i=1;i<row.length;i+=2){
      const left=row[i],right=row[i+1];
      work+=(right-left)/10;
      for(let b=row[0];b<row[0]+10;b+=groveSpacing)for(let a=left;a<right;a+=groveSpacing){
        // Four jittered roots per sample. Let crowns fall away near
        // clearings, including holes within a stand.
        const x=a+.4+4.2*hash(a+71,b+3),z=b+.4+4.2*hash(a-24,b+131);
        let inside=0;
        for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)
          if(mask.has(square(x+k*8,z+j*8)))inside++;
        const depth=inside/9,patch=noise(x/26+17,z/26);
        if(hash(a+37,b+79)>.08+.73*depth+.31*patch || nearby(roots,x,z) || existing(x,z))continue;
        const r=hash(a+321,b-79),h=(4.7+3.6*r)*(.57+.55*depth+.26*patch);
        const y=ground(x,z,h);
        if(!Number.isFinite(y))continue;
        const tree={x,y,z,h,r,turn:hash(a-26,b+37)*Math.PI*2,
          local:depth*.53,rank:hash(a+71,b+29)};
        add(tree);
        roots.set(key(x,z),tree);
      }
    }
    if(work>=4000 && yieldFrame){await yieldFrame();work=0}
  }
  return {stats:{cells:mask.size,trees:roots.size},occupied:(x,z)=>nearby(roots,x,z)};
}
