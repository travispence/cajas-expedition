// Shared by the sky, the cloud march and the 40 m terrain lighting pass.
// Packed scan fields are top-down in the local east/south frame. Advection
// moves both scans toward the requested time before blending them.
export const observationGLSL = `
uniform sampler2D uScans;
uniform vec4 uScan; // first layer (-1 = off), fraction, dx, dz in metres
uniform vec4 uDeck; // assumed cloud base in local y, inversion, ridge, storm
vec4 scanAt(vec2 p){
  vec2 uv=(p-vec2(2880.,-2260.))*.00001+.5;
  vec2 move=uScan.zw*.00001;
  vec2 a=clamp(uv-move*uScan.y,vec2(.0025),vec2(.9975));
  vec2 b=clamp(uv+move*(1.-uScan.y),vec2(.0025),vec2(.9975));
  vec4 first=texture(uScans,vec2(a.x,(a.y+uScan.x)/3.));
  vec4 next=texture(uScans,vec2(b.x,(b.y+uScan.x+1.)/3.));
  return mix(first,next,uScan.y);
}
float scanBase(vec4 field){
  return uDeck.x+190.*(.55-field.b)+130.*(.5-field.r);
}
float scanTop(vec4 field){
  return max(scanBase(field)+270.,field.g*20000.-3000.);
}
vec3 driftCoord(vec3 p,float clock){
  vec2 travel=vec2(-5.5,1.4);
  p.xz-=travel*(clock*1.35+(p.y-1300.)*.023);
  return p*vec3(.00021,.00031,.00021)+vec3(.24,.31,.137);
}
// Optical air mass through a curved atmosphere, with separate molecular
// and aerosol scale heights. A single-scattering approximation for RGB.
vec3 mountainSky(vec3 ray,vec3 sun,vec3 horizon,vec3 zenith,float altitude){
  float y=max(0.,ray.y), mu=dot(ray,sun), h=max(0.,altitude-900.);
  float density=exp(-h/7994.);
  float air=1./(sqrt(y*y+.0036)+.012);
  float haze=exp(-h/1710.);
  vec3 tr=exp(-air*(density*vec3(.061,.119,.248)+vec3(.039*haze)));
  float dusk=1.-smoothstep(.025,.32,sun.y);
  float day=smoothstep(-.19,.09,sun.y);
  float phase=.75*(1.+mu*mu);
  float g=.78;
  float mie=(1.-g*g)/pow(max(.045,1.+g*g-2.*g*mu),1.5);
  vec3 sky=mix(horizon,zenith*(.55+.45*density),1.-exp(-(5.3+3.2*(1.-haze))*y));
  vec3 scatter=(1.-tr)*phase*mix(vec3(.29,.38,.49),vec3(.92,.29,.106),dusk);
  vec3 aureole=mix(vec3(1.,.86,.69),vec3(1.,.45,.13),dusk)*mie*.014*haze;
  vec3 twilight=vec3(.68,.167,.039)*exp(-y*8.)*dusk*pow(max(0.,mu),2.);
  return sky*(.89+.11*tr)+day*(scatter*.39+aureole+twilight);
}
`;

// Separate fragment program keeps the extra lookups out of regular storms.
export const satelliteVolumeGLSL = `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform sampler2D uMassif;
uniform vec3 uMapScale;
uniform float uDatum;
uniform mat4 uRay;
uniform vec3 uEye,uSun,uHorizon;
uniform float uTime,uDay,uGold,uMist,uSteps,uCeiling;
in vec2 vScreen;
layout(location=0) out vec4 radiance;
layout(location=1) out vec4 valley;
${observationGLSL}

float groundAt(vec2 p){
  vec2 st=(p-vec2(uMapScale.z,0.))*uMapScale.xy+.5;
  return dot(texture(uMassif,st).rg,vec2(256.,1.))*(255./8.)-uDatum;
}
vec2 profile(vec4 obs,float terrain,float billow){
  float bottom=scanBase(obs);
  float lift=smoothstep(870.,1340.,terrain);
  bottom-=uDeck.z*(25.+103.*lift);
  float top=scanTop(obs);
  // Tall anvils can obscure a much lower layer. Outside the storm study,
  // leave a gap under these high clouds rather than filling the entire column.
  float high=smoothstep(2780.,5010.,top)*(1.-uDeck.w);
  bottom=mix(bottom,top-mix(610.,1830.,obs.b),high);
  float rise=clamp((billow-.53)*2.15,-.6,.54);
  top+=rise*min(820.,(top-bottom)*.62);
  float cap=1040.+clamp((top-1000.)*.18,-85.,142.)+125.*rise;
  return mix(vec2(bottom,top),vec2(650.,cap),uDeck.y);
}
float mass(vec4 obs,vec2 band,float y,vec2 n){
  float thick=max(band.y-band.x,140.);
  float fade=min(165.,thick*.33);
  float shell=smoothstep(band.x-60.,band.x+fade,y)*
    (1.-smoothstep(band.y-min(425.,thick*.48),band.y+24.,y));
  float coverage=obs.r*(.48+.52*obs.b);
  float sculpt=n.r+.234*(n.g-.5)+.391*coverage-.785;
  // Mist pooling in low places is a hypothesis in the inversion study.
  sculpt+=uDeck.y*(.232+.11*(n.g-.5));
  return smoothstep(-.055,.165,sculpt-(1.-shell)*.36)*shell;
}
float blocker(vec3 p,vec4 obs,float ground){
  vec2 n=texture(uNoise,driftCoord(p,uTime)).rg;
  return mass(obs,profile(obs,ground,n.r),p.y,n);
}
void main(){
  radiance=valley=vec4(0.);
  vec3 ray=normalize((uRay*vec4(vScreen,1.,1.)).xyz);
  float invY=1./(abs(ray.y)<.00001?.00001:ray.y);
  vec2 slab=(vec2(320.,uCeiling)-uEye.y)*invY;
  float start=max(5.,min(slab.x,slab.y));
  float end=min(mix(13800.,20400.,smoothstep(0.,.45,ray.y)),max(slab.x,slab.y));
  if(end<=start)return;
  // Neighbouring rays cover different quarters of a step. Use a small
  // irrational rotation per tile to avoid repeating the sample pattern.
  vec2 cell=floor(gl_FragCoord.xy);
  vec2 sub=mod(cell,2.);
  float quadrant=mod(2.*sub.x+3.*sub.y,4.);
  vec3 tile=fract(floor(cell.xyx*.5)*vec3(.1031,.1047,.0973));
  tile+=dot(tile,tile.yzx+33.33);
  float rotation=fract((tile.x+tile.y)*tile.z);
  float jitter=(quadrant+rotation)*.25;
  float lengthD=end-start;
  float count=ceil(clamp(lengthD/67.,uSteps*.55,uSteps));
  float bias=smoothstep(1500.,8200.,lengthD)*mix(.835,.39,smoothstep(1460.,2650.,uEye.y));
  float viewSun=max(0.,dot(ray,uSun));
  float phase=.36+.37*pow(viewSun,5.)+1.27*pow(viewSun,21.)+2.3*pow(viewSun,86.);
  float daylight=smoothstep(-.095,.14,uSun.y);
  vec3 sunlight=mix(vec3(1.,.95,.84),vec3(1.,.395,.123),uGold)*daylight;
  vec3 diffuse=mix(vec3(.018,.03,.061),mix(vec3(.41,.534,.697),vec3(.405,.26,.295),uGold),uDay);
  float trans=1.,visible=1.;
  vec3 light=vec3(0.);
  for(int i=0;i<64;i++){
    if(float(i)>=count || trans<.012)break;
    float f=(float(i)+jitter)/count;
    float d=start+lengthD*mix(f,f*f,bias);
    float ds=lengthD/count*mix(1.,2.*f,bias);
    vec3 p=uEye+ray*d;
    float ground=p.y<1780. ? groundAt(p.xz) : 1050.;
    if(visible>.001 && p.y<1610.){
      visible=min(visible,smoothstep(-14.,12.+ds*.045,p.y-ground));
    }
    vec4 obs=scanAt(p.xz);
    vec3 uvw=driftCoord(p,uTime);
    vec2 n=texture(uNoise,uvw).rg;
    vec2 band=profile(obs,ground,n.x);
    float vertical=clamp((p.y-band.x)/max(140.,band.y-band.x),0.,1.);
    float cloud=0.;
    if(p.y>=band.x-60. && p.y<=band.y+24.){
      vec2 fine=texture(uNoise,uvw*3.83+vec3(.07,uTime*.0013,.18)).rg;
      float resolve=1.-smoothstep(60.,350.,ds);
      vec2 detail=n+vec2(.42,.48)*(.24+.76*resolve)*(fine-.5);
      if(ds<130.){
        float erosion=texture(uNoise,uvw*9.1+vec3(.226,.113,.5)).g;
        detail.x+=.12*(erosion-.5)*(1.-smoothstep(50.,130.,ds));
      }
      cloud=mass(obs,band,p.y,detail);
    }
    float slopeFog=0.;
    if(p.y<1550.){
      float layer=1.-smoothstep(20.,188.,abs(p.y-ground-60.-(n.g-.5)*124.));
      slopeFog=layer*smoothstep(.44,.74,n.r+.26*obs.r+.23*(n.g-.5))*uMist;
    }
    float rain=uDeck.w*smoothstep(.25,.72,obs.b+.35*obs.a+.67*(n.g-.5))*
      (1.-smoothstep(band.x-80.,band.x+220.,p.y));
    // Reduce extinction for poorly resolved wisps. Otherwise one
    // far sample on the compact budget behaves like a fully opaque wall.
    float density=cloud*mix(.0023,.0066,obs.b)+.00103*slopeFog+.00031*rain;
    float tau=density/(1.+density*ds*.35);
    if(tau<.000003)continue;
    float alpha=(1.-exp(-tau*ds))*smoothstep(8.,55.,d);
    float cover=obs.r*obs.b;
    float beam=0.;
    if(daylight>.001){
      float nearby=blocker(p+uSun*115.,obs,ground);
      vec3 farPoint=p+uSun*435.;
      float further=blocker(farPoint,scanAt(farPoint.xz),ground);
      float occlusion=nearby*1.24+further*1.65+cover*(1.-vertical)*1.32+cloud*.38;
      beam=exp(-occlusion)+.13*exp(-.32*occlusion);
    }
    float shadow=mix(.29,1.08,vertical)*(1.-.47*cover*(1.-vertical));
    float inStorm=uDeck.w*(1.-smoothstep(.2,.87,vertical));
    float underDeck=(.52*obs.r+.33*uDeck.z)*(1.-smoothstep(.01,.55,vertical));
    float scatter=mix(.16,1.,smoothstep(.04,.47,cloud));
    float rim=beam*(1.-cloud)*.14;
    vec3 ambient=diffuse*mix(.16,.91,shadow)*(1.-.52*inStorm);
    vec3 direct=sunlight*(beam*(.45+.89*phase)*(.62+.46*vertical)+rim);
    vec3 local=ambient+direct*scatter*(1.-.88*inStorm)*(1.-.74*underDeck);
    local+=diffuse*(.17*slopeFog+.08*rain);
    local+=vec3(.028,.04,.06)*rain*uDay;
    float haze=1.-exp(-d*.000047*exp(-max(0.,p.y-930.)/2840.));
    vec3 colour=mix(local,uHorizon,haze);
    vec4 sampleLight=vec4(colour,1.)*(alpha*trans);
    light+=sampleLight.rgb;
    valley+=sampleLight*visible;
    trans*=1.-alpha;
  }
  radiance=vec4(light,1.-trans);
}
`;

// The bilinear taps at ±1.2 give [1,4,6,4,1]/16 on each axis. This cancels
// the two-pixel jitter pattern in both radiance and extinction.
// Do not run the filter on the landscape or on non-satellite weather.
export const resolveScansGLSL = `
uniform sampler2D litSky,litGround;
in vec2 vScreen;
layout(location=0) out vec4 light;
layout(location=1) out vec4 foreground;
vec4 resolveScan(sampler2D source,vec2 uv,vec2 stepUV){
  vec4 sum=vec4(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    float weight=(x==0?6.:5.)*(y==0?6.:5.);
    sum+=texture(source,uv+stepUV*vec2(x,y))*weight;
  }
  return sum/256.;
}
void main(){
  vec2 uv=.5+.5*vScreen, stepUV=1.2/vec2(textureSize(litSky,0));
  light=resolveScan(litSky,uv,stepUV);
  foreground=resolveScan(litGround,uv,stepUV);
}
`;
