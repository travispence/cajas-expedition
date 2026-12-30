import {Vector4} from '../vendor/three.module.js';
import {survey} from './lake-survey.js';

export function lakeProfile(lake) {
  const row=survey[lake?.sourceId];
  if(!row)return null;
  const [code,area,volume,max,radius,exponent]=row;
  return {code,max,mean:volume/area,radius,exponent};
}

export function modeledDepth(profile,offshore) {
  // The invented shelf should disappear under open water. Only the fish
  // simulation limits its usable water column to the upper two metres.
  if (!profile) return Math.min(4,.2*offshore);
  return profile.max * (1 - Math.max(0,1-offshore/profile.radius) ** profile.exponent);
}

// The shoreline atlas resolves the first 30 m from a bank or island.
// Pack a depth curve beside the existing horizon for each lake. R keeps
// the original azimuth samples, G goes from bank to open water. Reading
// texel centres avoids wrapping the deep end of a row back onto the bank.
export const bedRange=4;
export function lakeRows(lakes, directions, horizons) {
  const rows=new Uint8Array(horizons.length*2);
  for(const [row,lake] of lakes.entries()){
    const profile=lakeProfile(lake);
    for(let i=0;i<directions;i++){
      const k=row*directions+i;
      const depth=modeledDepth(profile,30*i/(directions-1));
      rows[k*2]=horizons[k];
      rows[k*2+1]=Math.round(255*Math.min(1,depth/bedRange));
    }
  }
  return rows;
}

// The one nearby school supplies moving shadows and recent feeding rings.
// Positions and bed detail all use metres in the lake's world coordinates.
const maxFish=5;
export function lakeShadows(){
  const shapes=Array.from({length:maxFish},()=>new Vector4());
  const count={value:0},level={value:0},rise=new Vector4(0,0,0,0);
  return {
    uniforms:{uShoal:{value:shapes},uShoalCount:count,uShoalLevel:level,uTroutRing:{value:rise}},
    clear(){count.value=0;rise.w=0;},
    update(bank,fish,ring,time){
      count.value=0;
      level.value=bank.level;
      if(ring && time-ring.at<2.45)rise.set(ring.x,ring.z,time-ring.at,ring.power);
      else rise.w=0;
      for(const f of fish){
        if(f.state==='held'||count.value===shapes.length)continue;
        const {x,z}=bank.point(-f.pos.z,f.pos.x);
        const yaw=f.yaw-bank.heading;
        shapes[count.value++].set(x,z,Math.sin(yaw)*f.length,Math.cos(yaw)*f.length);
      }
    },
  };
}

export const lakeBedGLSL=`
  uniform vec4 uShoal[${maxFish}];
  uniform vec4 uTroutRing;
  uniform float uShoalLevel;
  uniform int uShoalCount;

  // A feeding trout dimples the film and leaves two widening wave fronts.
  // Shade the dark trough and broken reflected edge on the lake itself,
  // so grasses, rocks, the hull and islands naturally interrupt the rings.
  vec3 feedingRing(vec3 col,vec2 slope,float footprint,float light){
    if(uTroutRing.w==0. || abs(uShoalLevel-vWorld.y)>.05)return col;
    vec2 q=vWorld.xz-uTroutRing.xy;
    if(dot(q,q)>3.25)return col;
    float t=uTroutRing.z,k=uTroutRing.w;
    float r=length(q+.085*slope);
    float width=.013+min(.041,footprint*.48);
    float size=.63+.39*k;
    float front=r-.042-size*sqrt(t);
    float back=r-.021-size*sqrt(max(0.,t-.24));
    float wake=min(abs(front),mix(1.,abs(back),smoothstep(.24,.37,t)));
    float trough=1.-smoothstep(width,2.8*width,wake);
    float shine=1.-smoothstep(0.,width,wake);
    float fade=(1.-smoothstep(.54,2.45,t))*(1.-smoothstep(.055,.16,footprint));
    float crest=clamp(.68+dot(slope,vec2(1.14,1.35)),.25,1.);
    col*=1.-.48*trough*fade;
    col+=vec3(.79,.98,.91)*light*shine*fade*crest;
    return col;
  }

  float bedHash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
  // A jittered mosaic of stones. Use stable coordinates on both sides of
  // the waterline, including around islands and when the camera pivots.
  vec3 cobbles(vec2 b,float footprint){
    vec2 q=b*5.4+vec2(sin(b.y*3.2),cos(b.x*2.7))*.21;
    vec2 base=floor(q),uv=fract(q);
    float best=2.,seed=0.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 k=vec2(float(i),float(j));
      float v=bedHash(base+k);
      vec2 v2=k+.16+.68*vec2(v,bedHash(base+k+47.))-uv;
      float dist=dot(v2,v2);
      if(dist<best){best=dist;seed=v;}
    }
    float stone=1.-smoothstep(.012,.33,best);
    float grain=mix(bedHash(floor(b*142.)),.5,smoothstep(.001,.014,footprint));
    vec3 bed=mix(vec3(.04,.045,.025),vec3(.31,.26,.137),seed*.74+.26*grain);
    return bed*(.51+.66*stone);
  }
  vec3 throughLake(vec3 col,vec3 view,vec3 normal,float depth,float d,float footprint,
                   float fresnel,float directSun,float skyLight,float sediment){
    // Stop tracing the bed beyond the first few metres of water. Keep
    // reflections intact at grazing angles and after the stones fade out.
    float detail=(1.-smoothstep(.028,.124,footprint))*(1.-smoothstep(13.,38.,d));
    float clear=detail*smoothstep(.025,.34,depth)*(1.-smoothstep(1.85,3.65,depth));
    if(clear<=.001)return col;
    vec2 p=vWorld.xz;
    float t=uTime;
    float dx=sin(dot(p,vec2(4.,2.))+1.6*t)+.45*sin(20.*p.y+2.3*t);
    float dz=cos(dot(p,vec2(1.4,7.))+.86*t)+.38*cos(12.*p.x-1.2*t);
    // Broad undulation and the same fine waves that catch the sun,
    // carry ring disturbances, and react to sleet on the surface.
    vec3 N=normalize(vec3(.022*dx,1.,.022*dz)+vec3(normal.x,0.,normal.z)*.36);
    vec3 beam=refract(-view,N,.751);
    float path=depth/max(.55,-beam.y);
    vec2 b=p+beam.xz*path;
    vec3 bed;
    if(uDetail>.5){
      bed=cobbles(b,footprint);
    }else{
      // Keep the moving lens and depth falloff on Performance. One
      // gravel sample replaces the nine-cell stone search.
      float gravel=n2(b*5.4);
      bed=mix(vec3(.041,.044,.028),vec3(.27,.22,.132),smoothstep(.18,.82,gravel));
    }
    bed*=mix(vec3(.75,.89,.82),vec3(1.03,.89,.68),sediment);
    float caustic=pow(max(0.,1.-abs(dx+dz)*.82),6.)*exp(-.7*path);
    bed+=caustic*vec3(.31,.39,.27)*directSun;
    if(uShoalCount>0 && abs(vWorld.y-uShoalLevel)<.05){
      for(int i=0;i<${maxFish};i++){
        if(i>=uShoalCount)break;
        vec4 fish=uShoal[i];
        vec2 offset=b-fish.xy+uSun.xz*.21*depth;
        vec2 axis=fish.zw;
        float l=max(dot(axis,axis),.001);
        vec2 q=vec2(dot(axis,offset),dot(vec2(-axis.y,axis.x),offset)*2.8)/l;
        bed*=.35+.65*smoothstep(.05,.68,dot(q,q));
      }
    }
    vec3 trans=exp(-vec3(1.5,.74,.61)*path);
    vec3 water=mix(vec3(.009,.084,.079),bed,trans);
    water*=max(.03,.74*skyLight+.56*directSun);
    return mix(col,water,clear*(.69-.57*fresnel)*(.52+.48*exp(-.4*path)));
  }
`;
