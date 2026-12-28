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

// The survey and software renderer use nearest-cell shelter. WebGL
// interpolates the same channel in the vertex stage. Output is in world axes.
export function windAt(x,z,time,gain,canopy){
  const u=x*FLOW.x+z*FLOW.z,v=z*FLOW.x-x*FLOW.z;
  const swell=Math.sin(.089*u+.031*v-time*.63);
  const wave=Math.sin(.305*u-.087*v-time*2.13+1.37*swell);
  const f=Math.max(0,Math.min(1,(.62*swell+.56*wave+.87)/1.92));
  const gust=Math.min(1.45,gain*f*f*(3-2*f));
  const flutter=Math.sin(.96*u+.53*v-time*3.7);
  const a=.12+.54*gust+.125*flutter,b=.095*flutter,s=1-windShelter(canopy);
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
  float swell=sin(.089*q.x+.031*q.y-t*.63);
  float wave=sin(.305*q.x-.087*q.y-t*2.13+1.37*swell);
  return min(1.45,uWindGain*smoothstep(-.87,1.05,.62*swell+.56*wave));
}
#ifdef USE_INSTANCING
vec2 bendInWind(vec2 p,float t,float gust){
  vec2 q=windFrame(p);
  float flutter=sin(.96*q.x+.53*q.y-t*3.7);
  vec2 drift=downwind*(.12+.54*gust+.125*flutter)+acrossWind*(.095*flutter);
  #ifdef CAJAS_SHELTER
    // The same canopy fraction the fitted terrain uses, interpolated
    // across cell boundaries. Distant weather still crosses the treetops.
    float canopy=texture2D(uPlantHabitat,(p-vec2(uPlantGrid.z,0.))*uPlantGrid.xy+.5).g;
    drift*=1.-${shelterStrength}*canopy;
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
vec3 rainRipple(vec2 p,float clock,float rain,float hail,float footprint){
  vec2 cell=p*2.45,id=floor(cell);
  float seed=hash21(id);
  float t=clock*(1.38+seed)+seed*37.;
  vec2 centre=vec2(hash21(id+floor(t)),hash21(id.yx+floor(t)+17.));
  vec2 delta=fract(cell)-.5-.32*(centre-.5);
  float age=fract(t);
  float radius=length(delta);
  float r=radius-age*.43;
  float strength=rain*(1.-smoothstep(.012,.088,footprint))*(1.-age);
  float ring=sin(55.*r)*exp(-860.*r*r)*strength;
  float splash=(1.-smoothstep(.015,.095,radius))*(1.-smoothstep(.03,.21,age))*strength;
  return vec3(delta/max(.05,radius)*ring*(.15+.16*hail),splash+max(0.,ring)*.31);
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

// Apply the same displacement to a living tree and its shadow. Tips move
// furthest, trunks stay rooted and distant woodland has no per-vertex noise.
export const crownWindGLSL=windGLSL+`
uniform float uCrownTime,uCrownMotion;
#ifdef USE_INSTANCING
void swayCrown(inout vec3 pos,vec2 root){
  if(uCrownMotion>0. && length(root-cameraPosition.xz)<128.){
    float height=clamp(pos.y,0.,1.2);
    float gust=windGust(root,uCrownTime);
    pos.xz+=.025*height*height*bendInWind(root,uCrownTime,gust)
      *(1.-smoothstep(45.,128.,length(root-cameraPosition.xz)));
  }
}
#endif
`;
