// A view-independent light field for the continuous terrain. Distances and
// heights are game metres. Only the elevation grid is surveyed. Occlusion,
// rock aprons and canopy cover are visual estimates, never contact or habitat.
const clamp=x=>Math.max(0,Math.min(1,x));
const steps=[1,3,9,22];
const axes=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];

// The highest terrain angle in eight directions limits the diffuse sky.
// Opposed slopes cancel on an inclined plane, but distinguish a cool hollow
// from a convex, wind-exposed shoulder. Skip missing rays at the map edge.
export function skyExposure({nx,ny,cell},height){
  const field=new Uint8Array(nx*ny*2);
  const offsets=axes.map(([dx,dy])=>steps.map(step=>({
    dx:dx*step,dy:dy*step,stride:(dy*nx+dx)*step,
    scale:1/(cell*step*Math.hypot(dx,dy))
  })));
  for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
    let shelter=0,curvature=0,samples=0,rays=0;
    const h=height[i];
    for(let k=0;k<8;k++){
      let crest=0;
      const ray=offsets[k];
      for(let m=0;m<ray.length;m++){
        const {dx,dy,stride,scale}=ray[m];
        if(x+dx<0 || x+dx>=nx || y+dy<0 || y+dy>=ny)break;
        const grade=(height[i+stride]-h)*scale;
        crest=Math.max(crest,grade);
        if(!m)rays++;
        if(k<4 && x-dx>=0 && x-dx<nx && y-dy>=0 && y-dy<ny){
          curvature+=(2*h-height[i+stride]-height[i-stride])*scale;
          samples++;
        }
      }
      shelter+=crest*crest/(1+crest*crest);
    }
    field[2*i]=Math.round(255*clamp(3.6*shelter/Math.max(1,rays)));
    const bend=curvature/Math.max(1,samples);
    field[2*i+1]=Math.round(127.5*(1+bend/Math.sqrt(.034+bend*bend)));
  }
  return field;
}

// Include the tops of the static crags in the skyline seen by the sun,
// cloud layers and reflected rays. Project only height *above* the DEM:
// splatting absolute altitude would turn a steep plane into a false ridge.
// The original DEM, collision mesh and every water level remain unchanged.
export function includeHighGround({nx,ny,cell,originX=(nx-1)/2},heights,base,massif,geometry){
  const pixels=massif.image.data;
  const rises=new Float32Array(nx*ny);
  for(const {attributes:{position}} of geometry){
    const p=position.array;
    for(let i=0;i<p.length;i+=3){
      const x=p[i]/cell+originX,y=(ny-1)*.5-p[i+2]/cell;
      const ix=Math.floor(x),iy=Math.floor(y);
      if(ix<0 || iy<0 || ix>=nx-1 || iy>=ny-1)continue;
      const k=iy*nx+ix,s=x-ix,t=y-iy;
      const a=heights[k]*(1-s)+heights[k+1]*s;
      const b=heights[k+nx]*(1-s)+heights[k+nx+1]*s;
      const lift=p[i+1]+base-a*(1-t)-b*t;
      if(lift<=1)continue;
      for(let j=0;j<4;j++){
        const u=j&1,v=j>>1,at=k+v*nx+u;
        const weight=Math.max(0,1-(s-u)**2-(t-v)**2);
        rises[at]=Math.max(rises[at],lift*weight);
      }
    }
  }
  for(let i=0;i<rises.length;i++){
    if(!rises[i])continue;
    const h=Math.round((heights[i]+rises[i])*8);
    pixels[2*i]=h>>8;
    pixels[2*i+1]=h&255;
  }
  massif.needsUpdate=true;
  return rises;
}

// No additional fragment sampler. The first ny rows contain the original
// habitat, including its east extension. The rest use a finer grid for the
// light field. Keep both lookups half a texel inside their own rectangle.
export function terrainLightAtlas(meta,heights,habitat,shelves,woodland,scale=2,rises){
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  const width=nx*scale,height=ny*(1+scale),pitch=cell/scale;
  const data=new Uint8Array(width*height*4);
  for(let j=0;j<ny;j++)data.set(habitat.subarray(j*nx*4,(j+1)*nx*4),j*width*4);
  const relief=skyExposure(meta,heights);
  const start=ny*width*4;
  // Scale about texel centres, preserving the 40 m DEM's exact position.
  for(let j=0,k=start;j<ny*scale;j++){
    const y=Math.max(0,(j+.5)/scale-.5),iy=Math.floor(y),ty=y-iy;
    const dy=iy<ny-1 ? nx*2 : 0;
    for(let i=0;i<width;i++,k+=4){
      const x=Math.max(0,(i+.5)/scale-.5),ix=Math.floor(x),tx=x-ix;
      const dx=ix<nx-1?2:0;
      for(let c=0;c<2;c++){
        const a=(iy*nx+ix)*2+c;
        const top=relief[a]*(1-tx)+relief[a+dx]*tx;
        const bottom=relief[a+dy]*(1-tx)+relief[a+dy+dx]*tx;
        data[k+c]=Math.round(top*(1-ty)+bottom*ty);
      }
      if(rises){
        const a=iy*nx+ix;
        const top=rises[a]*(1-tx)+rises[a+dx/2]*tx;
        const bottom=rises[a+dy/2]*(1-tx)+rises[a+(dy+dx)/2]*tx;
        data[k+2]=Math.round(255*clamp((top*(1-ty)+bottom*ty)/32));
      }
    }
  }
  const left=(originX+.5)*scale-.5,north=ny*scale*.5-.5;
  // Orient each apron along the same bedding plane as the drawn slab.
  // A union avoids double darkening where adjoining slabs overlap.
  for(const {instances:m} of shelves){
    for(let k=0;k<m.length;k+=16){
      const x=left+m[k+12]/pitch,y=north-m[k+14]/pitch;
      const length=Math.hypot(m[k],m[k+2]),depth=Math.hypot(m[k+8],m[k+10]);
      const c=m[k]/length,s=m[k+2]/length;
      const w=length/pitch+1.05,d=depth/pitch+1.05,r=Math.max(w,d);
      const weight=clamp(m[k+5]/24)*clamp(length*depth/(pitch*pitch));
      for(let j=Math.max(0,Math.ceil(y-r));j<=Math.min(ny*scale-1,y+r);j++){
        for(let i=Math.max(0,Math.ceil(x-r));i<=Math.min(width-1,x+r);i++){
          const u=(c*(i-x)-s*(j-y))/w,v=(s*(i-x)+c*(j-y))/d;
          const f=1-u*u-v*v;
          if(f<=0)continue;
          const at=start+4*(j*width+i)+2;
          data[at]=Math.max(data[at],Math.round(255*weight*f*f));
        }
      }
    }
  }
  // Splat crown area into the four surrounding samples. This is the mass of
  // a distant stand. Individual felled trees use the live local map instead.
  for(const {trees} of woodland)for(const {x,z,h} of trees){
    const u=left+x/pitch,v=north-z/pitch,ix=Math.floor(u),iy=Math.floor(v);
    const area=255*1.15*h*h/(pitch*pitch);
    for(let j=iy;j<=iy+1;j++)for(let i=ix;i<=ix+1;i++){
      if(i<0 || j<0 || i>=width || j>=ny*scale)continue;
      const at=start+4*(j*width+i)+3;
      data[at]=Math.min(255,data[at]+Math.round(area*(1-Math.abs(u-i))*(1-Math.abs(v-j))));
    }
  }
  return {width,height,data};
}

export const sampleLandGLSL=`
  vec4 landLight(vec2 uv){
    vec2 size=vec2(textureSize(uHabitat,0));
    vec2 region=1./(abs(uGroundGrid.xy)*size);
    if(region.y>.99)return vec4(0.,.5,0.,0.);
    vec2 coord=vec2(uv.x,region.y+uv.y*(1.-region.y));
    return texture2D(uHabitat,clamp(coord,vec2(0.,region.y)+.5/size,1.-.5/size));
  }
`;

export const landLightGLSL=`
  uniform float uWoodCover,uUnderstoryActive,uTreeShade,uCrownRange;
  ${sampleLandGLSL}
  vec4 terrainCover(vec2 uv){
    vec2 size=vec2(textureSize(uHabitat,0));
    vec2 region=1./(abs(uGroundGrid.xy)*size);
    return texture2D(uHabitat,clamp(uv*region,.5/size,region-.5/size));
  }
`;

// The fractured skyline, summit meshes and smaller exposed ledges follow
// one dip. An oxidised lip sits just above the darker seam. Integrate the
// unresolved chips back into the parent pigment before they can shimmer.
export const rockBedsGLSL=`
  vec3 rockBeds(vec3 pigment,vec3 p,float wetSide,float fold,float grain,float footprint){
    float layer=dot(p,vec3(.022,.118,-.026))+.39*fold+.24*grain;
    float lip=fract(layer)-.5;
    float split=abs(fract(dot(p,vec3(-.101,.013,.087))+.29*grain)-.5);
    float seen=1.-smoothstep(.38,2.33,footprint);
    float crack=(1.-smoothstep(.006,.066,abs(lip)))*smoothstep(.08,.51,grain)
      +(1.-smoothstep(.005,.062,split))*smoothstep(.32,.78,fold);
    float rust=smoothstep(.012,.095,lip)*(1.-smoothstep(.11,.24,lip));
    vec3 iron=mix(vec3(.85,.93,1.),vec3(1.16,1.07,.93),smoothstep(.19,.78,fold));
    vec3 band=mix(pigment,vec3(.22,.166,.102),rust*.20*seen);
    return band*iron*(1.-.31*seen*crack)*(1.-.23*wetSide);
  }
  // Perturb the view normal in its tangent plane. World-anchored relief
  // survives an orbit, while subpixel grain loses influence with distance.
  vec3 fracturedNormal(vec3 n,vec3 eye,float detail,float strength){
    vec3 dx=dFdx(-eye),dy=dFdy(-eye);
    vec3 u=cross(dy,n),v=cross(n,dx);
    float det=dot(dx,u);
    vec3 gradient=dFdx(detail)*u+dFdy(detail)*v;
    return normalize(n-sign(det)*strength*gradient/max(.0000001,abs(det)));
  }
`;
