// The first part of Ruta 1 is a dolly. At the original near stop change
// focal length instead, so the eye cannot walk through a leaf or a stem.
// All powers here are relative to each specimen's starting view.
import {Matrix4,Vector2,Vector3,Raycaster,MathUtils} from '../vendor/three.module.js';

const close=.4,limit=24;
const powers=[3,4,6,8,12,16,24];
export function stepLens(zoom,factor,power=1,stepped=true){
  const next=zoom*factor;
  if(stepped&&power>1&&((factor<1&&zoom<=1)||(factor>1&&zoom<1))){
    // Oreocallis already pushes in on an upper raceme. Invert its
    // smooth travel so the same stops (notably 6×) remain accessible.
    const stops=[1,1.25,1.5625,1.953125,2.44140625,...powers];
    const current=lensSettings(zoom,power).magnification;
    const target=factor<1?stops.find(k=>k>current+.0001)??limit:stops.filter(k=>k<current-.0001).at(-1)??1;
    if(target===1)return 1;
    if(target>=power/close)return power/target;
    let lo=close,hi=1;
    for(let i=0;i<26;i++){
      const mid=(lo+hi)/2;
      if(lensSettings(mid,power).magnification<target)hi=mid;else lo=mid;
    }
    return (lo+hi)/2;
  }
  if(stepped&&factor<1&&next<close)
    return power/(powers.find(p=>p>power/zoom+.001)??limit);
  if(stepped&&factor>1&&zoom<close){
    const prev=powers.filter(p=>p<power/zoom-.001).at(-1);
    return prev>power/close?power/prev:close;
  }
  return MathUtils.clamp(next,power/limit,3.2);
}

export function lensSettings(zoom,power=1){
  const distance=Math.max(close,zoom);
  const t=MathUtils.clamp((.78-zoom)/.38,0,1);
  const lens=(1+(power-1)*t*t*(3-2*t))*distance/zoom;
  return {distance,lens,magnification:lens/distance};
}

// An explicit pick is a ray against the specimen alone. Ignore empty
// landscape and the neighbouring stand. The world point stays fixed
// through an orbit. A plant promotion uses the same site and orientation.
export function pickTissue(mesh,camera,x,y){
  if(!mesh)return;
  mesh.updateWorldMatrix(true,false);
  const ray=new Raycaster();
  ray.setFromCamera(new Vector2(x,y),camera);
  ray.near=camera.near;
  const hit=ray.intersectObject(mesh,false)[0];
  return hit?.point??null;
}

// A tiny, transient depth image at the hand-off to the long lens. Work
// from the actual pose and the baker's index ranges, so a leaf in front
// of a blossom wins its own pixels. No GPU readback or work per frame.
// The depth image is solely for composition. The shutter still uses the
// rendered view and the real visibility test.
function tissueMap(mesh,camera){
  const h=144,w=Math.round(h*MathUtils.clamp(camera.aspect,.4,2.5));
  const g=mesh.geometry,xyz=g.attributes.position,index=g.index.array;
  const spans=g.userData.studySpans??[];
  const matrix=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
  const p=new Vector3(),projected=new Float32Array(xyz.count*3);
  const z=new Float32Array(w*h).fill(Infinity),tissue=new Uint16Array(w*h);
  const hair=g.attributes.puyaSurface;
  for(let i=0;i<xyz.count;i++){
    p.fromBufferAttribute(xyz,i).applyMatrix4(matrix);
    const j=3*i;
    projected[j]=(1+p.x)*.5*w-.5;projected[j+1]=(1+p.y)*.5*h-.5;projected[j+2]=p.z;
  }
  let n=0;
  for(let i=0;i<index.length;i+=3){
    while(n<spans.length&&i>=spans[n][1])n++;
    const id=n<spans.length&&i>=spans[n][0]?n+1:0;
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    if(projected[a+2]>1||projected[b+2]>1||projected[c+2]>1)continue;
    const ax=projected[a],ay=projected[a+1],bx=projected[b],by=projected[b+1],cx=projected[c],cy=projected[c+1];
    const loX=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),hiX=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
    const loY=Math.max(0,Math.ceil(Math.min(ay,by,cy))),hiY=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
    if(loX>hiX||loY>hiY)continue;
    const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-vx*uy;
    if(Math.abs(det)<1e-7)continue;
    // A tuft's far edge is cut away by the material. Prefer clear openings
    // and avoid focusing a transparent fringe.
    const tag=hair?.getZ(index[i])??0;
    for(let y=loY;y<=hiY;y++)for(let x=loX;x<=hiX;x++){
      const s=((x-ax)*vy-(y-ay)*vx)/det,t=((y-ay)*ux-(x-ax)*uy)/det;
      if(s<0||t<0||s+t>1)continue;
      const pixel=x+y*w;
      const d=(1-s-t)*projected[a+2]+s*projected[b+2]+t*projected[c+2];
      if(d< -1||d>=z[pixel])continue;
      if(tag>=4&&tag<12){
        const u=(1-s-t)*hair.getX(index[i])+s*hair.getX(index[i+1])+t*hair.getX(index[i+2]);
        if(Math.abs(.5-u)>.32)continue;
      }
      z[pixel]=d;
      tissue[pixel]=id;
    }
  }
  return {w,h,z,tissue,spans};
}

export function frameTissue(mesh,camera){
  if(!mesh?.geometry?.index)return null;
  mesh.updateWorldMatrix(true,false);
  const {w,h,tissue,z,spans}=tissueMap(mesh,camera);
  const cx=w/2,cy=.57*h;
  const stats=spans.map(()=>({x:0,y:0,area:0}));
  let nearest=-1,distance=Infinity;
  for(let i=0;i<z.length;i++){
    if(!Number.isFinite(z[i]))continue;
    const x=i%w,y=Math.floor(i/w);
    if(tissue[i]){
      const a=stats[tissue[i]-1];
      a.x+=x;a.y+=y;a.area++;
    }
    const d=(x-cx)**2+(y-cy)**2;
    if(d<distance){distance=d;nearest=i;}
  }
  let subject=0,best=Infinity,tx=cx,ty=cy;
  // The scar on a ripe berry can eclipse a whole flower in the urn
  // study. Prefer an open corolla only when its own surface is visible.
  const urn=stats.some(({area},i)=>area>=5&&spans[i][2]==='urn');
  for(let i=0;i<stats.length;i++){
    const {x,y,area}=stats[i];
    if(area<3||urn&&spans[i][2]==='fruit')continue;
    // The visible area counts, not the number of triangles in the bake.
    // Large, intact groups near the centre usually give the best view.
    const u=x/area,v=y/area;
    let score=((u-cx)**2+(v-cy)**2+.06*h*h)/Math.min(25,Math.sqrt(area));
    const [,,,apex,bearing]=spans[i];
    if(apex&&bearing){
      // Nodding urns overlap. A bright back is a poor guide to where
      // the opening is. Prefer a mouth facing us, with exposed tissue
      // in the neighbourhood of its lip. Fall back to the side view.
      const point=new Vector3().fromArray(apex).applyMatrix4(mesh.matrixWorld);
      const eye=new Vector3().setFromMatrixPosition(camera.matrixWorld).sub(point).normalize();
      const cosine=eye.dot(new Vector3().fromArray(bearing).transformDirection(mesh.matrixWorld));
      point.project(camera);
      const px=Math.floor((1+point.x)*.5*w),py=Math.floor((1+point.y)*.5*h);
      let visible=false;
      for(let y=py-1;y<=py+1;y++)for(let x=px-1;x<=px+1;x++)
        if(x>=0&&x<w&&y>=0&&y<h&&tissue[y*w+x]===i+1)visible=true;
      score*=(visible?1:5)/(1+6*Math.max(0,cosine)**2);
    }
    if(score<best){best=score;subject=i+1;tx=u;ty=v;}
  }
  if(subject){
    const apex=spans[subject-1][3];
    if(apex){
      const p=new Vector3().fromArray(apex).applyMatrix4(mesh.matrixWorld).project(camera);
      tx=(1+p.x)*.5*w-.5;ty=(1+p.y)*.5*h-.5;
    }
    distance=Infinity;
    for(let i=0;i<tissue.length;i++)if(tissue[i]===subject){
      const d=(i%w-tx)**2+(Math.floor(i/w)-ty)**2;
      if(d<distance){nearest=i;distance=d;}
    }
  }
  return nearest<0?null:new Vector3(
    (nearest%w+.5)*2/w-1,(Math.floor(nearest/w)+.5)*2/h-1,z[nearest]).unproject(camera);
}

