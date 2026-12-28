import * as THREE from '../vendor/three.module.js';

const palettes = [
  ['#0b142a', '#a87164', '#5689ac'], // zenith, from night through twilight to day
  ['#344559', '#eda779', '#c6dade'], // horizon
  ['#101e31', '#443e50', '#164b4e'], // lakes
  ['#829bbb', '#b4a3ad', '#96b8cd'], // diffuse sky light
  ['#202b3c', '#ae927e', '#ffffff'], // painted leaves carry their own shading
];
const colors = palettes.map(row => row.map(hex => new THREE.Color(hex)));
const moonlitLeaves = new THREE.Color('#688095');
function mixPalette(row, frame) {
  return row[0]
    .clone()
    .lerp(row[2], frame.day)
    .lerp(row[1], frame.twilight * 0.76);
}

export function lightForSky(frame) {
  return {
    zenith: mixPalette(colors[0], frame),
    horizon: mixPalette(colors[1], frame),
    water: mixPalette(colors[2], frame),
    ambient: mixPalette(colors[3], frame),
    plants: mixPalette(colors[4], frame).lerp(moonlitLeaves, frame.moonlight * 0.65),
  };
}

// Mercury through Neptune, omitting the observer's planet.
export const planetColors = ['#ffe5c5','#fff6df','#ff9970','#ffe4be','#ffe0a1','#9edfdc','#80aaff'];
const planetTints = planetColors.map(hex=>new THREE.Color(hex));
const noMeteor = new THREE.Vector4(0,0,0,0);
const noTail = new THREE.Vector3();

export function nightUniforms() {
  return {
    uDated: { value: 0 },
    uStars: { value: null },
    uHasStars: { value: 0 },
    uToStars: { value: new THREE.Matrix3() },
    uDark: { value: 0 },
    uMoon: { value: new THREE.Vector3() },
    uMoonRadius: { value: 0.0045 },
    uMoonlight: { value: 0 },
    uGuides: { value: 0 },
    uTwilight: { value: 0 },
    uTrace: { value: -1 },
    uPlanets: { value: planetColors.map(()=>new THREE.Vector4(0,0,0,0)) },
    uPlanetTint: { value: planetTints },
    uMeteorHead: { value: noMeteor },
    uMeteorTail: { value: noTail },
  };
}

export const nightShader = `
  uniform float uDated, uHasStars, uDark, uMoonRadius, uMoonlight, uGuides, uTwilight, uTrace;
  uniform mat3 uToStars;
  uniform vec3 uMoon;
  uniform sampler2D uStars;
  uniform vec3 uPlanetTint[7], uMeteorTail;
  uniform vec4 uPlanets[7], uMeteorHead;
  vec3 movingLights(vec3 ray) {
    float pixel=max(.0008,length(fwidth(ray))*.65);
    if(ray.y<=0.)return vec3(0.);
    vec3 light=vec3(0.);
    for(int i=0;i<7;i++){
      vec4 body=uPlanets[i];
      if(body.w>0. && dot(ray,body.xyz)>.998){
        float r=distance(ray,body.xyz)/max(pixel,.0012+.0016*body.w);
        float core=1.-smoothstep(.35,1.25,r);
        light+=uPlanetTint[i]*body.w*(core*2.8+.35*exp(-r*.73));
      }
    }
    if(uMeteorHead.w>0.){
      vec3 path=uMeteorHead.xyz-uMeteorTail;
      float f=clamp(dot(ray-uMeteorTail,path)/max(dot(path,path),1.e-9),0.,1.);
      vec3 spot=normalize(uMeteorTail+f*path);
      float r=distance(ray,spot)/max(pixel,.0012);
      float streak=(1.-smoothstep(.12,1.2,r))+.26*exp(-.65*r);
      float flash=1.-smoothstep(.0,.0035,distance(ray,uMeteorHead.xyz));
      light+=vec3(.73,.88,1.)*uMeteorHead.w*(streak*f+2.*flash);
    }
    return light;
  }
  vec3 datedSky(vec3 ray) {
    vec3 lights=movingLights(ray);
    float up=max(0.,ray.y);
    float transmission=smoothstep(-.006,.22,ray.y);
    vec3 sky=mix(uHorizon,uTop,pow(up,.43));
    float towardsSun=max(0.,dot(ray,uSun));
    sky+=vec3(.46,.16,.045)*uTwilight*pow(towardsSun,6.)*exp(-3.*up);
    float sunlight=smoothstep(-.12,.02,uSun.y);
    sky+=sunlight*(vec3(.8,.61,.35)*pow(towardsSun,160.)*.36
         +vec3(1.,.87,.63)*smoothstep(.999974,.999993,towardsSun)*3.);
    vec3 eq=normalize(uToStars*ray);
    vec2 uv=vec2(fract(atan(eq.y,eq.x)/6.28318531),.5+asin(clamp(eq.z,-1.,1.))/3.14159265);
    vec4 atlas=texture2D(uStars,uv);
    float visibility=uDark*transmission*uHasStars;
    float facingMoon=max(0.,dot(ray,uMoon));
    sky+=atlas.rgb*1.45*visibility*(1.-uMoonlight*(.38+.42*pow(facingMoon,6.)));
    float line=(1.-atlas.a)*2.18*uGuides;
    if(uTrace>=0.)line*=.68+.32*pow(.5+.5*cos(6.28318531*(uv.x*9.-uTrace)),3.);
    sky+=vec3(.64,.39,.13)*line*visibility+lights;
    if(ray.y>-.006 && uMoon.y>-.012) {
      sky+=vec3(.10,.15,.24)*uMoonlight*(.11*pow(facingMoon,20.)+.5*pow(facingMoon,450.));
      if(facingMoon>.9999) {
        vec3 tangent=(ray-uMoon*facingMoon)/uMoonRadius;
        float r=dot(tangent,tangent), feather=max(.035,fwidth(r));
        if(r<1.+feather){
          vec3 normal=normalize(tangent-uMoon*sqrt(max(0.,1.-r)));
          float lit=max(0.,dot(normal,uSun));
          sky=mix(sky,vec3(.02,.026,.043)+vec3(1.9,1.79,1.55)*sqrt(lit),1.-smoothstep(1.-feather,1.+feather,r));
        }
      }
    }
    return sky;
  }
`;

export function bindNight(uniforms, frame, atlas, guides) {
  uniforms.uDated.value = 1;
  uniforms.uPlanets.value.forEach((v,i)=>{
    const body = frame.planets?.[i];
    if (body) v.set(body.dir.x,body.dir.y,body.dir.z,body.light);
    else v.set(0,0,0,0);
  });
  // These two vectors are mutated every render, even when the clock is paused.
  uniforms.uMeteorHead.value = frame.streak?.head ?? noMeteor;
  uniforms.uMeteorTail.value = frame.streak?.tail ?? noTail;
  uniforms.uStars.value = atlas?.texture ?? null;
  uniforms.uHasStars.value = atlas?.texture ? 1 : 0;
  uniforms.uToStars.value.copy(frame.starsFromWorld);
  uniforms.uDark.value = frame.dark;
  uniforms.uMoon.value.copy(frame.moon);
  uniforms.uMoonRadius.value = frame.moonRadius;
  uniforms.uMoonlight.value = frame.moonlight;
  uniforms.uTrace.value = frame.trace ?? -1;
  uniforms.uTwilight.value = frame.twilight;
  uniforms.uGuides.value = Number(guides);
}

const rgb = color =>
  color
    .clone()
    .convertLinearToSRGB()
    .toArray()
    .map(x => 255 * x);
const byte = x => Math.max(0, Math.min(255, Math.round(x)));

// Paint only pixels beyond the terrain depth buffer in the Canvas preview.
// Both renderers sample the same equatorial panorama, moon and local horizon.
export function paintSoftwareSky(renderer, camera, night) {
  const { frame, atlas, guides, light } = night;
  const { width, height, pixels, depth } = renderer,
    p = camera.projectionMatrix.elements;
  const m = camera.matrixWorld.elements;
  const rotation = new THREE.Matrix3().setFromMatrix4(camera.matrixWorld);
  const eq = frame.starsFromWorld.clone().multiply(rotation).elements;
  const horizon = rgb(light.horizon),
    top = rgb(light.zenith),
    map = atlas?.pixels;
  const { moon, sun } = frame,
    moonDisc = Math.cos(frame.moonRadius);
  for (let y = 0; y < height; y++) {
    const v = (1 - (2 * (y + 0.5)) / height) / p[5];
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      if (depth[pixel]) continue;
      const u = ((2 * (x + 0.5)) / width - 1) / p[0],
        inv = 1 / Math.hypot(u, v, 1);
      const wx = (m[0] * u + m[4] * v - m[8]) * inv,
        wy = (m[1] * u + m[5] * v - m[9]) * inv,
        wz = (m[2] * u + m[6] * v - m[10]) * inv;
      const h = Math.pow(Math.max(0, wy), 0.43);
      let r = horizon[0] + (top[0] - horizon[0]) * h,
        g = horizon[1] + (top[1] - horizon[1]) * h,
        b = horizon[2] + (top[2] - horizon[2]) * h;
      const facing = wx * moon.x + wy * moon.y + wz * moon.z,
        solar = wx * sun.x + wy * sun.y + wz * sun.z;
      if (map && frame.dark > 0.001 && wy > 0) {
        const ex = eq[0] * u + eq[3] * v - eq[6],
          ey = eq[1] * u + eq[4] * v - eq[7],
          ez = (eq[2] * u + eq[5] * v - eq[8]) * inv;
        const tx = Math.floor(((Math.atan2(ey, ex) / (2 * Math.PI) + 1) % 1) * atlas.width);
        const ty = Math.min(
          atlas.height - 1,
          Math.floor((Math.acos(Math.max(-1, Math.min(1, ez))) / Math.PI) * atlas.height),
        );
        const i = (ty * atlas.width + tx) * 4;
        const vis = frame.dark * Math.min(1, wy / 0.17) * (1 - 0.45 * frame.moonlight);
        let line = guides ? (255 - map[i + 3]) * 1.25 : 0;
        if (line && frame.trace >= 0)
          line *= 0.68 + 0.32 * (0.5 + 0.5 * Math.cos(2 * Math.PI * ((9 * tx) / atlas.width - frame.trace))) ** 3;
        r += (map[i] * 0.9 + line) * vis;
        g += (map[i + 1] * 0.88 + 0.68 * line) * vis;
        b += (map[i + 2] * 0.77 + 0.29 * line) * vis;
      }
      if (wy >= 0 && solar > 0.999986) {
        r = 255;
        g = 239;
        b = 196;
      }
      if (wy >= 0 && facing > moonDisc) {
        const mx = (wx - moon.x * facing) / frame.moonRadius,
          my = (wy - moon.y * facing) / frame.moonRadius,
          mz = (wz - moon.z * facing) / frame.moonRadius;
        const z = Math.sqrt(Math.max(0, 1 - mx * mx - my * my - mz * mz));
        const lit = Math.sqrt(Math.max(0, mx * sun.x + my * sun.y + mz * sun.z - z * moon.dot(sun)));
        r = 16 + 230 * lit;
        g = 20 + 221 * lit;
        b = 32 + 202 * lit;
      }
      pixels[pixel] = (255 << 24) | (byte(b) << 16) | (byte(g) << 8) | byte(r);
    }
  }
  if (frame.planets) paintMovingLights(renderer,camera,frame);
}

// Rasterize only the small patches around the projected sources. Preserve
// the terrain depth mask and avoid seven extra tests per background pixel.
function paintMovingLights({width,height,pixels,depth},camera,frame) {
  const eye = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
  function screen({x,y,z}) {
    const front = -(eye[2]*x+eye[6]*y+eye[10]*z);
    if (front <= .01) return null;
    return [(1-p[8]+p[0]*(eye[0]*x+eye[4]*y+eye[8]*z)/front)*width/2,
            (1+p[9]-p[5]*(eye[1]*x+eye[5]*y+eye[9]*z)/front)*height/2];
  }
  function glow([cx,cy],size,tint,strength) {
    const extent=size*4;
    for(let y=Math.max(0,Math.floor(cy-extent));y<Math.min(height,cy+extent);y++){
      for(let x=Math.max(0,Math.floor(cx-extent));x<Math.min(width,cx+extent);x++){
        const i=y*width+x;
        if(depth[i])continue;
        const r=Math.hypot(cx-x-.5,cy-y-.5)/size;
        const a=strength*(Math.max(0,1.45-r)+.35*Math.exp(-r));
        const c=pixels[i];
        pixels[i]=(255<<24)|(byte(((c>>16)&255)+tint.b*a)<<16)|
          (byte(((c>>8)&255)+tint.g*a)<<8)|byte((c&255)+tint.r*a);
      }
    }
  }
  frame.planets.forEach(({dir,light},i)=>{
    if (!light) return;
    const xy=screen(dir);
    if (xy) glow(xy,1+light*.65,planetTints[i],235*Math.sqrt(light));
  });
  const {head,tail}=frame.streak;
  if (!head.w) return;
  const a=screen(tail), b=screen(head);
  if (!a || !b) return;
  const n=Math.min(1024,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])));
  const tint={r:.73,g:.88,b:1};
  for(let j=1;j<=n;j++){
    const t=j/n;
    glow([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],.74,tint,125*t*head.w);
  }
  glow(b,1.3,tint,220*head.w);
}
