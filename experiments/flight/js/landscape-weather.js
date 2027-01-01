import { observationGLSL } from './satellite-light.js';
import { FLOW, FRONT_SPEED, PERIOD, TRANSITIONS } from './weather-field.js';

const deltas=TRANSITIONS.map(({start,end,delta})=>
  'vec4('+delta.map(x=>x.toFixed(4)).join(',')+')*smoothstep('+start.toFixed(1)+','+end.toFixed(1)+',t)'
);

// The same keys as sampleWeather, sampled at the point being shaded. The
// fourth component of uCell is -2 for the original sky, -1 for a passing
// front, or the selected cover for a pinned sky. XZ is the fixed origin.
export const frontGLSL=`
uniform vec4 uCell;
const vec2 flow=vec2(${FLOW.x},${FLOW.z});
float phaseAt(vec2 p){
  return mod(uCell.z-dot(p-uCell.xy,flow)/${FRONT_SPEED.toFixed(1)},${PERIOD.toFixed(1)});
}
vec4 weatherBand(vec2 p){
  float t=phaseAt(p);
  return clamp(${deltas.join('+')},0.,1.);
}
// The clearing can leave a film even with the sun too high for a bow.
// Terrain and the low-resolution light map must use the same location.
float surfaceFilm(vec2 p,float selected){
  if(uCell.w!=-1.)return selected;
  return clamp(dot(weatherBand(p).yzw,vec3(1.23,.83,.66)),0.,1.);
}
float front(vec2 p){return uCell.w>=0. ? uCell.w : weatherBand(p).x;}
vec3 airCoord(vec3 p,float clock){
  p.xz-=flow*(clock*11.66+(p.y-1500.)*.21);
  return p*vec3(.000184,.000248,.000184)+vec3(.43,.7,.12);
}
`;

// All coordinates are metres east and south in the expedition's local frame.
// A broad front crosses the páramo, with quicker ripples inside each gust.
// Keep the base of a rotated instance fixed and bend its tip downwind.
// The terrain's woodland channel is a suitability weight, not a measured
// canopy percentage. Map it to the same reduction everywhere.
const shelterStrength=.61;
export const windShelter=woodland=>shelterStrength*woodland;

// The grid runs north (+row), while FLOW is in world metres (+z south).
// Sample the skyline backwards along the wind. A lip one cell upwind
// protects more than the same rise two hundred metres away. At an exposed
// shoulder a downslope approach lets the whole tussock lean a little further.
// R is relief only, G the existing woodland weight. This replaces the
// habitat lookup in plant shaders, without a second sample per vertex.
export function windMap({nx,ny,cell},heights,habitat){
  const data=new Uint8Array(nx*ny*2);
  const dx=FLOW.x,dz=-FLOW.z;
  const rays=[1,2.4,5.6].map(d=>{
    const x=Math.round(dx*d),y=Math.round(dz*d);
    return {x,y,offset:x+y*nx,inv:1/(cell*Math.hypot(x,y))};
  });
  for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
    let slope=-Infinity;
    for(const r of rays){
      if(x>=r.x&&y>=r.y)slope=Math.max(slope,(heights[i-r.offset]-heights[i])*r.inv);
    }
    if(!Number.isFinite(slope))slope=0;
    const lee=Math.min(1,Math.max(0,(slope-.035)*1.95));
    const rim=Math.min(1,Math.max(0,-slope*3.4));
    data[2*i]=Math.round((1-.61*lee*(3-2*lee)*lee+.16*rim)*204);
    data[2*i+1]=habitat[4*i+1];
  }
  return data;
}

// Match the linear texture lookup for the few perches, footsteps and
// ears evaluated on the CPU. The habitat survey keeps its original
// nearest-cell classifications.
export function airSample(data,nx,ny,x,y,channel){
  x=Math.max(0,Math.min(nx-1,x));y=Math.max(0,Math.min(ny-1,y));
  const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
  const a=2*(iy*nx+ix)+channel,b=a+(ix+1<nx?2:0);
  const d=iy+1<ny?2*nx:0;
  return ((1-u)*data[a]+u*data[b])*(1-v)+((1-u)*data[a+d]+u*data[b+d])*v;
}

// Local air carries on when a named walk holds the light at a given hour.
// Keep the scripted storm, archive, runoff and sun on their own clocks.
export function fieldTime(elapsed,sky,surveyClock,reduced){
  if(reduced)return 0;
  return surveyClock??(sky?.replay?sky.clock:elapsed);
}

// A broad, curved push carrying smaller sweeps. A point seven metres
// downwind meets the same patch one second later. The transverse eddy
// keeps the moving boundary from becoming a series of straight stripes.
export const sweepSpeed=7;
export function gustAt(x,z,time,gain=1){
  const u=x*FLOW.x+z*FLOW.z-time*sweepSpeed,v=z*FLOW.x-x*FLOW.z;
  const eddy=Math.sin(.037*u+.084*v);
  const swell=Math.sin(.067*u+.021*v+.85*eddy);
  const wave=Math.sin(.231*u-.078*v+1.37*swell+.62*eddy);
  const f=Math.max(0,Math.min(1,(.74*swell+.46*wave+.69)/1.63));
  return Math.min(1.45,gain*f*f*(3-2*f));
}
export function windAt(x,z,time,gain=1,canopy=0,relief=1){
  const u=x*FLOW.x+z*FLOW.z,v=z*FLOW.x-x*FLOW.z;
  const gust=gustAt(x,z,time,gain);
  const flutter=Math.sin(.96*u+.53*v-time*3.7);
  const a=.08+.68*gust+(.055+.08*gust)*flutter,b=(.049+.059*gust)*flutter;
  const s=(1-windShelter(canopy))*relief;
  return {x:(FLOW.x*a-FLOW.z*b)*s,z:(FLOW.z*a+FLOW.x*b)*s};
}
export function plantWind(shader,wind) {
  if(!wind?.shelter)return windGLSL;
  Object.assign(shader.uniforms,wind.shelter);
  return '#define CAJAS_SHELTER\n'+windGLSL;
}
export const windGLSL = `
uniform float uWindGain;
#ifdef CAJAS_SHELTER
uniform sampler2D uPlantHabitat;
uniform vec3 uPlantGrid;
#endif
const vec2 downwind=vec2(${FLOW.x},${FLOW.z});
const vec2 acrossWind=vec2(-downwind.y,downwind.x);
vec2 windFrame(vec2 p){return vec2(dot(p,downwind),dot(p,acrossWind));}
float windGust(vec2 p,float t){
  vec2 q=windFrame(p);
  q.x-=t*${sweepSpeed.toFixed(1)};
  float eddy=sin(.037*q.x+.084*q.y);
  float swell=sin(.067*q.x+.021*q.y+.85*eddy);
  float wave=sin(.231*q.x-.078*q.y+1.37*swell+.62*eddy);
  return min(1.45,uWindGain*smoothstep(-.69,.94,.74*swell+.46*wave));
}
#ifdef USE_INSTANCING
vec2 bendInWind(vec2 p,float t,float gust){
  vec2 q=windFrame(p);
  float flutter=sin(.96*q.x+.53*q.y-t*3.7);
  vec2 drift=downwind*(.08+.68*gust+(.055+.08*gust)*flutter)+acrossWind*((.049+.059*gust)*flutter);
  #ifdef CAJAS_SHELTER
    // The same canopy fraction the fitted terrain uses, interpolated
    // across cell boundaries. Distant weather still crosses the treetops.
    vec2 air=texture2D(uPlantHabitat,(p-vec2(uPlantGrid.z,0.))*uPlantGrid.xy+.5).rg;
    drift*=1.25*air.x*(1.-${shelterStrength}*air.y);
  #endif
  vec2 x=instanceMatrix[0].xz,z=instanceMatrix[2].xz;
  return vec2(dot(drift,x),dot(drift,z))/max(vec2(.001),vec2(length(x),length(z)));
}
#endif
`;

// A short impact and a travelling capillary wave, shared by open water
// and the water held in worn trail ruts. XY tilts the normal, Z is spray.
// Move the centre between hits and fade to rough water below pixel resolution.
export const rainRippleGLSL=`
// Share the same impact and clock between the ring at the waterline
// and the short column projected above it. Units are metres and seconds.
const float rainRate=2.45;
vec4 rainCell(vec2 p,float clock){
  mat2 axes=mat2(.8,.6,-.6,.8);
  vec2 cell=axes*p*rainRate,id=floor(cell);
  float seed=hash21(id);
  float speed=1.38+seed;
  float t=clock*speed+seed*37.;
  vec2 centre=vec2(hash21(id+floor(t)),hash21(id.yx+floor(t)+17.));
  return vec4((fract(cell)-.5-.36*(centre-.5))*axes,fract(t),speed);
}
vec3 rainRipple(vec2 p,float clock,float rain,float hail,vec2 dx,vec2 dy) {
  // Resolve the radial wave in screen space. At a grazing angle a pixel
  // spans many centimetres along the view, but the ends of a narrow
  // ellipse can still be several pixels apart.
  vec4 hit=rainCell(p,clock);
  vec2 delta=hit.xy;
  float age=hit.z,radius=length(delta);
  float span=max(length(dx),length(dy));
  vec2 radial=delta/max(.012,radius);
  float width=rainRate*length(vec2(dot(radial,dx),dot(radial,dy)));
  float field=rain*(1.-smoothstep(.062,.178,span));
  float strength=field*(1.-age)*(1.-smoothstep(.27,.34,radius));
  float r=radius-age*.43;
  float slope=1.-smoothstep(.024,.118,width);
  float ring=sin(55.*r)*exp(-860.*r*r)*strength*slope;
  // A short bright crown, followed by a smaller jet as the crater
  // closes. Conserve the area of a highlight thinner than one pixel.
  float edge=.021+.49*width;
  float lip=exp(-r*r/(edge*edge))*.021/edge;
  float wave=lip*strength*(.116+.14*slope);
  float flash=(1.-smoothstep(.016,.105,age))+.54*(1.-smoothstep(.001,.046,abs(age-.14)));
  float spot=.053+.31*width;
  float splash=flash*exp(-radius*radius/(spot*spot))*.053/spot*field;
  return vec3(radial*ring*(.15+.16*hail),splash+wave+max(0.,ring)*.26);
}

vec3 rainRipple(vec2 p,float clock,float rain,float hail,float footprint) {
  return rainRipple(p,clock,rain,hail,vec2(footprint,0.),vec2(0.,footprint));
}
`;

// The fitted path is worn most deeply 43% of the way out from its centre.
// Hold rain in those hollows. Use the same reflected sky as the lake, but
// damp the reflection under tree cover and retain a muddy bed at steep angles.
export const wetTreadGLSL=`
uniform vec3 uWeatherHorizon;
uniform float uRain,uHail;
uniform mat4 uCloudView;
vec3 wetTread(vec3 soil,vec3 point,float tread,float wet,float grade,float grain,float footprint,float shade){
  float rut=1.-smoothstep(.05,.43,abs(tread-1.57));
  float basin=.51*grain+.32*n2(point.xz*2.51)+.17*n2(point.xz*11.3)+.094*rut;
  float level=basin+.31*wet-.939;
  float pool=smoothstep(-.026,.026,level)*smoothstep(.89,1.42,tread)
    *smoothstep(.937,.994,grade)*smoothstep(.26,.79,wet)*(1.-smoothstep(.027,.082,footprint));
  if(pool<.001)return soil;
  vec3 hit=uRain>.01 && uDetail>.5 ? rainRipple(point.xz,uWeatherTime,uRain,uHail,footprint) : vec3(0.);
  vec3 N=normalize(vec3(hit.x,1.,hit.y));
  vec3 V=normalize(cameraPosition-point);
  vec3 ray=reflect(-V,N);
  float grazing=pow(1.-clamp(dot(N,V),0.,1.),4.);
  vec3 sky=uWeatherHorizon;
  vec4 h=uCloudView*vec4(point+ray*1200.,1.);
  if(h.w>0. && uCloudPixel.x>0.){
    vec2 ndc=h.xy/h.w;
    float edge=1.-smoothstep(.72,1.,max(abs(ndc.x),abs(ndc.y)));
    vec4 light=texture2D(uCloudLight,ndc*.5+.5);
    sky=mix(sky,sky*(1.-light.a)+light.rgb,edge);
  }
  float glint=pow(max(0.,dot(ray,uWeatherSun)),110.)*uWeatherLight;
  vec3 reflection=(sky*(.61+.27*grain)+vec3(.76,.62,.47)*glint)*(1.-.79*shade);
  vec3 water=mix(soil*.62,reflection,.09+.55*grazing)+sky*hit.z*.45;
  return mix(soil,water,pool);
}
`;

// Project the sun, the viewer and the reflection ray onto one moving deck.
// Soften the perspective toward the horizon and above the cloud base.
// The first three octaves also feed the 40 m lighting grid. The sky retains
// small billows, while the shadow on the land has a soft penumbra.
export const cloudGLSL = `
${frontGLSL}
${observationGLSL}
uniform float uCloudAmount;
uniform highp sampler3D uWeatherNoise;
vec2 cloudPoint(vec3 origin,vec3 ray,float t){
  float altitude=max(285.,2530.-origin.y);
  // A curved horizon keeps the derivative continuous for grazing rays.
  float rise=max(0.,ray.y);
  vec2 offset=ray.xz*altitude*inversesqrt(rise*rise+.0036);
  return (origin.xz+offset-vec2(10.,-6.)*t)*.00105+vec2(4.6,13.8);
}
const mat2 cloudTurn=mat2(1.64,1.22,-1.22,1.64);
float cloudBody(vec2 p){
  float f=.55*n2(p);
  p=cloudTurn*p+11.; f+=.29*n2(p);
  p=cloudTurn*p-17.; return f+.16*n2(p);
}
float cloudEdge(){return 1.062-uCloudAmount;}
float cloudShade(vec3 root,vec3 sun,float t){
  if(sun.y<.035)return 0.;
  if(uScan.x>=0.){
    vec4 here=scanAt(root.xz);
    float height=mix(scanBase(here)+260.,1020.,uDeck.y);
    vec3 p=root+sun*max(0.,height-root.y)/max(.08,sun.y);
    vec4 obs=scanAt(p.xz);
    vec2 n=texture(uWeatherNoise,driftCoord(p,t)).rg;
    float density=n.r+.234*(n.g-.5)+.391*obs.r*(.48+.52*obs.b)+uDeck.y*.232;
    float low=1.-uDeck.y*smoothstep(1020.,1180.,root.y);
    return low*.83*smoothstep(.035,.14,sun.y)*smoothstep(.676,.881,density);
  }
  if(uCell.w>=-1.){
    float height=mix(1790.,1460.,front(root.xz));
    vec3 p=root+sun*max(0.,height-root.y)/max(.12,sun.y);
    vec2 field=texture(uWeatherNoise,airCoord(p,t)).rg;
    float body=field.x+.18*(field.y-.5)+.245*front(p.xz);
    return .84*smoothstep(.015,.18,sun.y)*smoothstep(.495,.69,body);
  }
  float body=cloudBody(cloudPoint(root,sun,t));
  return .70*smoothstep(.035,.27,sun.y)*smoothstep(cloudEdge()-.071,cloudEdge()+.109,body);
}
`;

// Treetops trail the grass. A smaller twisting movement of the last
// sprays survives between gusts. Carry the point a bird actually uses
// through the identical bend without moving its stored destination.
export function crownAt(x,z,height,time,gain,canopy,relief,range){
  const h=Math.min(1.2,Math.max(0,height));
  const t=time-.24-.13*h;
  const w=windAt(x,z,t,gain,canopy,relief);
  const s=Math.max(0,Math.min(1,(range-45)/83));
  const amplitude=.038*h*h*(1-s*s*(3-2*s));
  const roll=.36*h*Math.sin(.41*x+.24*z+2.47*h-5.1*t);
  return {x:amplitude*(w.x-roll*w.z),z:amplitude*(w.z+roll*w.x)};
}

// Apply the same displacement to a living tree and its shadow. Tips move
// furthest, trunks stay rooted and distant woodland has no per-vertex noise.
export const crownWindGLSL=windGLSL+`
uniform float uCrownTime,uCrownMotion;
uniform vec2 uCrownEye;
#ifdef USE_INSTANCING
void swayCrown(inout vec3 pos,vec2 root){
  if(uCrownMotion>0. && length(root-uCrownEye)<128.){
    float height=clamp(pos.y,0.,1.2);
    float t=uCrownTime-.24-.13*height;
    vec2 w=bendInWind(root,t,windGust(root,t));
    float roll=.36*height*sin(dot(root,vec2(.41,.24))+2.47*height-5.1*t);
    pos.xz+=.038*height*height*(w+vec2(-w.y,w.x)*roll)
      *(1.-smoothstep(45.,128.,length(root-uCrownEye)));
  }
}
#endif
`;
