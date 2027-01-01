// Fictional bedrock between mapped features. Metres, with local +Z downhill.
// A few shared profiles keep both ray contacts and view batches lightweight.
import * as T from '../../vendor/three.module.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));

// Each pair of rows forms one plane of the rock. Split the vertices at the
// shoulders so a vertical joint casts a hard edge against the worn crown.
function slab(form,hash){
  const points=[],colors=[],indices=[];
  const cap=[
    [.55,.91,1,.65],    // broad cap
    [.49,.87,.98,.58],  // weathered buttress
    [.88,.81,.66,.40],  // joint
    [.35,.69,.92,.99],  // tilted shelf
    [.48,.89,.82,.48],  // low broken foot
  ][form];
  // Give each crown two rows across the slope so it reads as a worn
  // ledge even in profile. Reuse the former upper face row for the lip.
  const lip=[.17,-.10,.04,.25,.07][form];
  const rows=[[-1,-2],[-.66,.56],[lip-.20,.96],[lip+.15,1],[.66,.38],[.87,-.12],[1,-2]];
  const vertices=rows.map(([cross,lift],j)=>Array.from({length:6},(_,i)=>{
    const end=i===0||i===5;
    const rand=n=>hash(i*37+form*149+25,n+form*69);
    // A joint through the shoulder continues across two broken steps.
    // Vary the height and setback together. The skirt still reaches
    // below the slope, within the existing protected footprint.
    const skew=(rand(3)-.5)*.17,step=rand(11),split=rand(23);
    const x=(i-2.5)*.4+(end?0:(rand(1)-.5)*.31)+cross*.087;
    const z=(end?.45:1)*(j===6?1.045:j===5?.61+.27*split:j===4?.39+.178*step:
      cross*(.61+.26*rand(6)))+skew;
    const y=end?-2:j===5?-.65+.97*split:j===4?(.072+.74*step)*cap[i-1]:
      lift<0?lift:cap[i-1]*lift*(.8+.24*rand(13+j));
    return [x,y,z];
  }));
  const tint=[1.04,1.48,1.28,1.14,1.01,.93];
  for(let j=0;j<rows.length-1;j++){
    for(let i=0;i<vertices[j].length;i++){
      const a=points.length/3;
      for(let k=0;k<2;k++){
        const p=vertices[j+k][i];
        const v=tint[j]*(.71+.48*hash(i+form*79,j+k+8))*(p[1]<0?.80:1);
        points.push(...p);
        colors.push(v,v*.99,v*.96);
      }
      if(i)indices.push(a-2,a-1,a, a,a-1,a+1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Blend the shoulders down to the last exposed step.
  // The two copies of a shared vertex belong to adjacent strips.
  const normals=geometry.attributes.normal;
  for(let j=1;j<=4;j++)for(let i=1;i<=4;i++){
    const a=(j-1)*12+2*i+1,b=a+11;
    const u=new T.Vector3().fromBufferAttribute(normals,a);
    const v=new T.Vector3().fromBufferAttribute(normals,b);
    const mid=u.clone().add(v).normalize();
    u.lerp(mid,.64).normalize();
    v.lerp(mid,.64).normalize();
    normals.setXYZ(a,u.x,u.y,u.z);
    normals.setXYZ(b,v.x,v.y,v.z);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function mountainRock({meta,heights,habitat,ground,blocked,hash,noise,surface,density}){
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  const half=(ny-1)*cell/2;
  const shapes=Array.from({length:5},(_,i)=>slab(i,hash));
  const sets=shapes.map(geometry=>({geometry,instances:[],bed:[]}));
  const matrix=new T.Matrix4();
  let groups=0,blocks=0;
  const amount=density==='extreme'?1:density==='light'?.25:density==='dense'?.60:0;
  if(!amount)return {sets,groups,blocks};
  // Keep adjacent instances together for the renderer's block culling.
  for(let by=3;by<ny-3;by+=16)for(let bx=3;bx<nx-3;bx+=16)
  for(let gy=by;gy<Math.min(by+16,ny-3);gy++)for(let gx=bx;gx<Math.min(bx+16,nx-3);gx++){
    const i=gx+gy*nx,h=heights[i];
    if(h<3550||habitat[4*i+1]>127)continue;
    const x=(gx-originX)*cell,z=half-gy*cell;
    const dx=(heights[i-1]-heights[i+1])/(2*cell);
    const dz=(heights[i+nx]-heights[i-nx])/(2*cell);
    const grade=Math.hypot(dx,dz);
    const shoulder=h-(heights[i+3]+heights[i-3]+heights[i+3*nx]+heights[i-3*nx])*.25;
    if(grade<.26&&shoulder<13)continue;
    // Broad masses of resistant stone, then thinner belts that cut across
    // local contours. Leave sheltered valleys and saddles mostly open.
    const mass=noise(x/460+43,z/460-19);
    const bed=noise((x*.38+z*.92)/155,h/41+(x*.92-z*.38)/610);
    const exposure=clamp(.8*ease((grade-.23)/.56)+.51*ease((shoulder-3)/39)+.12*ease((h-3950)/400));
    const field=ease((.63*mass+.37*bed-.24)/.50);
    const chance=exposure*(.064+.93*field)*ease((h-3550)/410);
    if(hash(gx+5701,gy-926)>chance*amount)continue;
    const rand=n=>hash(13*gx+121*n+396,gy*19+57*n);
    const cx=x+(rand(1)-.5)*cell,cz=z+(rand(2)-.5)*cell;
    if(blocked(cx,cz))continue;
    const bearing=Math.atan2(dx,dz)+(bed-.5)*.8+(rand(3)-.5)*.55;
    const fx=Math.sin(bearing),fz=Math.cos(bearing);
    const scale=(.53+.66*exposure)*(.56+.73*rand(4));
    const length=scale*(14+rand(5)*19);
    const width=scale*(11+rand(6)*16);
    const lift=scale*(6+12*rand(7)+clamp(shoulder/44)*(14+21*field));
    const size=2+Math.floor(rand(8)*3);
    const type=Math.floor(rand(9)*4);
    let placed=false;
    // Overlapping ledges share a strike and dip. Step the lower slabs out
    // toward the fall line, leaving gullies through the broken band.
    const fragments=2+Math.floor(3*rand(10)+field);
    for(let k=0;k<size+fragments;k++){
      const foot=k>=size;
      const n=20+11*k;
      const t=foot?(rand(n)-.5)*size:(k-(size-1)*.5);
      const along=t*length*(.82+.33*rand(n+1));
      const across=width*((foot?.94+rand(n+2)*1.47:0)+.88*(rand(n+3)-.5));
      const a=cx+fz*along+fx*across,b=cz-fx*along+fz*across;
      const factor=(.65+.54*rand(n+4))*(foot?.27+.37*rand(n+9):1);
      const l=length*factor,w=width*factor;
      const angle=bearing+(rand(n+5)-.5)*(foot?1.23:.69);
      const s=Math.sin(angle),c=Math.cos(angle);
      // Check the whole footprint, including the tapered ends and apron.
      const steps=Math.ceil(l/6),rows=Math.ceil(w/6);
      let veto=false;
      for(let u=-steps;u<=steps&&!veto;u++)for(let v=-rows;v<=rows;v++){
        const p=1.12*l*u/steps,q=1.14*w*v/rows;
        if(blocked(a+c*p+s*q,b-s*p+c*q)){veto=true;break}
      }
      if(veto)continue;
      // Taper the tallest outliers without shrinking the footprint.
      // A narrow slab should never stretch into a freestanding needle.
      const rawRise=Math.max(2.5,lift*factor*(.68+.56*rand(n+6)));
      const limit=1.24*Math.min(l,w);
      const rise=Math.min(rawRise,limit*(.93+.07*rand(n+6)));
      const shape=foot?4:rand(n+7)<.6?type:Math.floor(rand(n+8)*4);
      const set=sets[shape];
      const y=ground(a,b);
      // Extend the skirt on steep slopes. Sink the back into uphill turf.
      const left=ground(a-c*l,b+s*l),right=ground(a+c*l,b-s*l);
      const lower=ground(a+s*w,b+c*w),upper=ground(a-s*w,b-c*w);
      const drop=y-Math.min(lower,right,left);
      const height=Math.max(rise,(rise+drop+3)*.45,grade*(w*.57+l*.17));
      matrix.set(c*l,0,s*w,a, 0,height,0,y+rise-height, -s*l,0,c*w,b, 0,0,0,1);
      surface.add(set.geometry,matrix);
      matrix.toArray(set.instances,set.instances.length);
      // Height above a tangent plane through the actual seat of this slab.
      // The two gradients are in its rotated, scaled X and Z coordinates.
      // Keep the signed distance until after the triangle is interpolated.
      set.bed.push((right-left)*.5,(lower-upper)*.5,rise-height,1/Math.max(1.4,Math.min(10,rise*.69)));
      blocks++;
      placed=true;
    }
    if(!placed)continue;
    groups++;
    const radius=Math.min(3,1+Math.floor(length*size*.65/cell));
    for(let u=-radius;u<=radius;u++)for(let v=-radius;v<=radius;v++){
      const du=x+u*cell-cx,dv=z+v*cell-cz;
      const along=du*fz-dv*fx,across=du*fx+dv*fz;
      const r=Math.hypot(along/(length*size*.75+24),(across-width*.41)/(width*3.2+18));
      if(r>=1.15 || blocked(x+u*cell,z+v*cell))continue;
      const channel=4*(i+u-v*nx)+3;
      habitat[channel]=Math.max(habitat[channel],Math.round(255*ease(1.15-r)));
    }
  }
  return {sets,groups,blocks};
}
