// All coordinates are metres east and south in the expedition's local frame.
// A broad front crosses the páramo, with quicker ripples inside each gust.
// Keep the base of a rotated instance fixed and bend its tip downwind.
export const windGLSL = `
const vec2 downwind=vec2(.857493,-.514496);
const vec2 acrossWind=vec2(.514496,.857493);
vec2 windFrame(vec2 p){return vec2(dot(p,downwind),dot(p,acrossWind));}
float windGust(vec2 p,float t){
  vec2 q=windFrame(p);
  float swell=sin(.089*q.x+.031*q.y-t*.63);
  float wave=sin(.305*q.x-.087*q.y-t*2.13+1.37*swell);
  return smoothstep(-.87,1.05,.62*swell+.56*wave);
}
#ifdef USE_INSTANCING
vec2 bendInWind(vec2 p,float t,float gust){
  vec2 q=windFrame(p);
  float flutter=sin(.96*q.x+.53*q.y-t*3.7);
  vec2 drift=downwind*(.12+.54*gust+.125*flutter)+acrossWind*(.095*flutter);
  vec2 x=instanceMatrix[0].xz,z=instanceMatrix[2].xz;
  return vec2(dot(drift,x),dot(drift,z))/max(vec2(.001),vec2(length(x),length(z)));
}
#endif
`;

// Project the sun, the viewer and the reflection ray onto one moving deck.
// Soften the perspective toward the horizon and above the cloud base.
// The first three octaves also feed the 40 m lighting grid. The sky retains
// small billows, while the shadow on the land has a soft penumbra.
export const cloudGLSL = `
uniform float uCloudAmount;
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
  float body=cloudBody(cloudPoint(root,sun,t));
  return .70*smoothstep(.035,.27,sun.y)*smoothstep(cloudEdge()-.071,cloudEdge()+.109,body);
}
`;
