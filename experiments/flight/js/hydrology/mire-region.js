// A sparse 10 m field for the whole expedition. Keep each occupied 100 m
// square and a one-sample border so linear filtering can cross tile seams.
// The tile lookup and the tiles live in the existing shore texture.
const west=-10000,north=-9940,step=10;
const side=10,pitch=side+2,cols=232,rows=199,span=step*side;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

export function mireRegion(runs,{ground,water,trail,eligible,noise},exclude){
  const lookup=new Uint16Array(cols*rows),tiles=[null];
  const counts={northwest:0,northeast:0,southwest:0,southeast:0};
  function put(i,j,r,g){
    // Also write the halo of every adjacent tile sharing this texel.
    const x0=Math.max(0,Math.floor((i-1)/side)),x1=Math.min(cols-1,Math.floor((i+1)/side));
    const y0=Math.max(0,Math.floor((j-1)/side)),y1=Math.min(rows-1,Math.floor((j+1)/side));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const id=y*cols+x;
      if(!lookup[id]){
        lookup[id]=tiles.length;
        tiles.push(new Uint8Array(2*pitch*pitch));
      }
      const data=tiles[lookup[id]],p=((j-y*side+1)*pitch+i-x*side+1)*2;
      data[p]=r;
      data[p+1]=g;
    }
  }
  for(const row of runs){
    const j=row[0],z=north+(j+.5)*step;
    for(let k=1;k<row.length;k+=2)for(let i=row[k];i<row[k+1];i++){
      const x=west+(i+.5)*step;
      if(exclude(x,z)||!eligible(x,z)||water(x,z)||trail(x,z))continue;
      const grade=Math.hypot(ground(x+3,z)-ground(x-3,z),ground(x,z+3)-ground(x,z-3))/6;
      const level=1-smooth((grade-.105)/.19);
      if(!level)continue;
      // Break up long valleys with smaller, interleaved dry hummocks.
      // The same weather and fine peat shader as the three hand-shaped sites
      // supplies the metre-scale torn edges and rain-filled depressions.
      const fold=noise(x*.023,z*.018);
      const bend=noise(z*.024,x*.019);
      const pocket=noise((x+33*(fold-.5))*.038,(z+32*(bend-.5))*.028);
      const raft=.62*fold+.38*bend;
      const mat=level*(.77+.2*fold)*(.54+.46*smooth((raft-.17)/.32));
      const basin=level*smooth((raft-.35)/.35)*smooth((pocket-.29)/.39);
      const r=Math.round(255*mat);
      if(!r)continue;
      put(i,j,r,Math.round(255*basin));
      if(r>127)counts[(z<0?'north':'south')+(x<1600?'west':'east')]++;
    }
  }

  function at(x,z){
    const u=(x-west)/span,v=(z-north)/span;
    if(u<0||v<0||u>=cols||v>=rows)return 0;
    const tx=Math.floor(u),tz=Math.floor(v);
    const data=tiles[lookup[tz*cols+tx]];
    if(!data)return 0;
    const a=(u-tx)*side+.5,b=(v-tz)*side+.5;
    const i=Math.floor(a),j=Math.floor(b),s=a-i,t=b-j;
    const p=(j*pitch+i)*2,q=p+pitch*2;
    const sample=k=>data[k]+.25*data[k+1];
    return Math.min(1,((sample(p)*(1-s)+sample(p+2)*s)*(1-t)+
      (sample(q)*(1-s)+sample(q+2)*s)*t)/255);
  }
  function height(width){
    return rows+pitch*Math.ceil((tiles.length-1)/Math.floor(width/pitch));
  }
  function pack(pixels,width,top){
    const perRow=Math.floor(width/pitch);
    if(width<cols||perRow>255||height(width)>rows+pitch*255)throw Error('Invalid wetland atlas size');
    for(let id=0;id<lookup.length;id++){
      const tile=lookup[id]-1;
      if(tile<0)continue;
      const a=tile%perRow,b=Math.floor(tile/perRow);
      const key=((top+Math.floor(id/cols))*width+id%cols)*4;
      pixels[key]=a+1;
      pixels[key+1]=b;
      const data=tiles[tile+1];
      for(let j=0;j<pitch;j++)for(let i=0;i<pitch;i++){
        const dest=((top+rows+b*pitch+j)*width+a*pitch+i)*4;
        const src=(j*pitch+i)*2;
        pixels[dest]=data[src];
        pixels[dest+1]=data[src+1];
      }
    }
  }
  return {at,counts,height,pack,tiles:tiles.length-1};
}

// The lookup starts immediately below the original terrain rows. Explicit
// level zero keeps sampling stable when neighbouring pixels use different tiles.
export const regionalGLSL=`
  vec2 cell=(pos-vec2(${west}.0,${north}.0))/${span}.0;
  if(any(lessThan(cell,vec2(0.)))||any(greaterThanEqual(cell,vec2(${cols}.0,${rows}.0))))return vec2(0.);
  vec2 extent=vec2(textureSize(uShoreHabitat,0));
  float top=round(uShoreRows.x*extent.y);
  vec2 page=round(texelFetch(uShoreHabitat,ivec2(cell)+ivec2(0,int(top)),0).rg*255.);
  if(page.x<.5)return vec2(0.);
  vec2 start=vec2(0.,top+${rows}.0)+(page-vec2(1.,0.))*${pitch}.0;
  return textureLod(uShoreHabitat,(start+1.+fract(cell)*${side}.0)/extent,0.).rg;
`;
