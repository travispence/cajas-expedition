import * as T from '../../../vendor/three.module.js';
import {FLOW} from '../../weather-field.js';
import {drawFish} from '../fish.js';
import {bodySections} from './cradle.js';

// Wrap the field guide's own trout illustration around a tapered body.
// The section centres follow the lateral line. Fins have separate roots,
// including the small adipose fin, and the caudal fin has a shallow fork.
function fishBody(bottom=false) {
  const pos=[],uv=[],index=[],fins=[];
  const add=(x,y,t,fin=0) => {
    pos.push(x,y,.39-t);
    uv.push((12+1000*t)/1024,.5+y*1000/416);
    fins.push(fin);
    return fins.length-1;
  };
  const sections=bodySections(bottom);
  const n=24;
  for (const [t,w,h] of sections) {
    for(let j=0;j<n;j++) {
      const a=j*2*Math.PI/n;
      const i=add(Math.cos(a)*w,Math.sin(a)*h,t);
      if(t>0){
        const k=j===n-1?i-n+1:i+1;
        index.push(i-n,i,k, i-n,k,k-n);
      }
    }
  }
  function fin(points,side=0) {
    const base=fins.length;
    points.forEach(([t,y,x=0],i)=>{
      const edge=side && i>0 && i<points.length-1;
      add(x*side,y,t,edge?side:0);
      if(i>=2)index.push(base,base+i-1,base+i);
    });
  }
  if(bottom){
    // Low, broad head, paired barbels, fanned pectorals and rounded tail.
    fin([[.308,.06],[.335,.15],[.388,.131],[.45,.063]]);
    fin([[.64,-.03],[.69,-.092],[.742,-.08],[.72,-.03]]);
    fin([[.785,.02],[.96,.082],[.995,.03],[.981,-.062],[.785,-.02]]);
    for(const side of [1,-1]){
      fin([[.16,-.021,.073],[.23,-.065,.202],[.325,-.071,.184],[.35,-.038,.06]],side);
      fin([[.4,-.042,.047],[.456,-.112,.111],[.53,-.08,.091],[.47,-.04,.05]],side);
      fin([[.036,-.01,.059],[.012,-.024,.124],[-.026,-.068,.162],[.012,-.034,.123],[.042,-.02,.059]],side);
    }
  }else{
    fin([[.353,.08],[.403,.173],[.453,.172],[.544,.122],[.553,.063]]);
    fin([[.694,.03],[.722,.08],[.745,.072],[.76,.034]]);
    fin([[.623,-.038],[.666,-.105],[.741,-.118],[.70,-.035]]);
    fin([[.78,.025],[.982,.096],[.953,0],[.989,-.097],[.78,-.026]]);
    for(const side of [1,-1]){
      fin([[.195,-.02,.04],[.26,-.085,.135],[.355,-.087,.118],[.30,-.05,.044]],side);
      fin([[.39,-.068,.018],[.436,-.145,.068],[.516,-.094,.063],[.485,-.068,.018]],side);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('fin',new T.Float32BufferAttribute(fins,1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function paint(kind) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=416;
  const c=canvas.getContext('2d');
  drawFish(c,kind,512,208,1000,0);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

// Travelling wave, centre-of-mass correction, bend derivative and paired
// fin motion adapted from River Morning src/fish/FishMaterial.ts, MIT.
// Copyright (c) 2026 Prasenjit, see vendor/river-morning/LICENSE.txt.
const vertexShader=`
  uniform vec4 motion;
  uniform vec3 supports;
  uniform float water,clock,held;
  attribute float fin;
  varying vec2 skin,film;
  varying vec3 vN,point,gripPoint;
  varying float depth;
  float envelope(float s){return s*(s*1.3-.45)+.15;}
  void main(){
    float s=clamp(.39-position.z,0.,1.);
    float k=6.2831853/.95, a=s*k-motion.x, ds=s-.39;
    float side=motion.y*(envelope(s)*sin(a)-envelope(.39)*sin(.39*k-motion.x))+motion.z*ds*ds;
    float slope=motion.y*((2.6*s-.45)*sin(a)+envelope(s)*k*cos(a))+motion.z*ds*2.;
    if(held>.5){
      // Let the head and tail flutter, keeping the flank seated on the
      // pads. Use the shorter span of a single hand on a preñadilla.
      float gap=min(abs(s-supports.x),abs(s-supports.y))/supports.z;
      float free=smoothstep(min(.052,.31/supports.z),min(.099,.45/supports.z),gap);
      // The free tail lies just in front of the forearm, even on a
      // returning stroke. Keep its tangent continuous at the root.
      float curl=clamp((s-.745)/.255,0.,1.);
      side=side*free+.036*curl*curl*(3.-2.*curl);
      slope=slope*free+.847*curl*(1.-curl);
    }
    vec3 p=position+vec3(side,.016*abs(fin)*sin(motion.w+fin*.6),0.);
    // The paired fins fold against the belly in the cradle. A swimming
    // pectoral spreads farther than the fingers supporting it.
    float tuck=held*abs(fin)*smoothstep(.12,.18,s);
    p.x*=1.-.83*tuck;
    p.y+=.018*tuck;
    // A folding dorsal clears the heel of the hand on small trout.
    if(held>.5 && position.y>.10 && s>.38 && s<.57 && supports.x==supports.y){
      p.z-=.068;
      p.y-=.072;
    }
    // The small adipose fin folds flat under the tail hand.
    if(held>.5 && supports.y>.6 && position.y>.05 && s>.69 && s<.77){
      p.y=.028;
      p.z-=.011;
    }
    p.y-=held*ds*ds*.123;
    vN=normalize(normalMatrix*vec3(normal.xy, normal.z+normal.x*slope));
    // Same body roll and pitch as the held mesh, before the rigid
    // rotation of the whole catch. Distances to the fingers stay local.
    gripPoint=vec3(-p.z,.99281*p.y-.11971*p.x+.022*p.z,.99281*p.x+.11971*p.y);
    skin=uv;
    point=(modelMatrix*vec4(p,1.)).xyz;
    depth=max(0.,water-point.y);
    vec3 apparent=point;
    vec3 centre=modelMatrix[3].xyz;
    float below=max(0.,water-centre.y);
    if(below>0.){
      // A low eye sees the back of the fish through a much steeper
      // underwater ray. Refract the central ray and tilt the body into
      // that view: flattening all vertices onto the film hides its fins.
      vec3 eye=normalize(cameraPosition-centre);
      vec3 wet=-refract(-eye,vec3(0.,1.,0.),.751);
      vec2 toward=eye.xz/max(.001,length(eye.xz));
      float ca=dot(eye,wet);
      float sa=length(eye.xz)*wet.y-length(wet.xz)*eye.y;
      vec3 offset=point-centre;
      float along=dot(offset.xz,toward);
      float tilt=.62*smoothstep(.005,.17,below);
      apparent.xz+=wet.xz*below/wet.y+toward*((ca-1.)*along+sa*offset.y)*tilt;
      apparent.y=water+offset.y+((ca-1.)*offset.y-sa*along)*tilt;
      float wave=sin(14.*point.x+3.*clock)+sin(20.*point.z-4.1*clock);
      apparent.xz+=vec2(.008,.015)*wave*min(depth*4.,1.);
      // Stop at the ray's intersection with the opaque lake, preserving
      // depth testing against the kayak, rocks and emergent vegetation.
      float lift=max(0.,water+.028-apparent.y);
      apparent=mix(apparent,cameraPosition,lift/max(.15,cameraPosition.y-apparent.y));
    }
    film=apparent.xz;
    gl_Position=projectionMatrix*viewMatrix*vec4(apparent,1.);
  }`;
const fragmentShader=`
  uniform sampler2D coat,uWaves;
  uniform float uTime;
  uniform float clock,light,held,visibility,glint;
  uniform vec4 pads[6];
  uniform float grip;
  uniform vec3 supports;
  varying vec2 skin,film;
  varying vec3 vN,point,gripPoint;
  varying float depth;
  void main(){
    vec4 pic=texture2D(coat,skin);
    vec3 N=normalize(vN);
    if(!gl_FrontFacing)N=-N;
    vec3 L=normalize(vec3(-.5,.74,.38));
    vec3 albedo=mix(vec3(.095,.112,.055),pic.rgb,smoothstep(.08,.65,pic.a));
    float gloss=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),32.);
    vec3 color=albedo*(.60+.64*max(0.,dot(N,L)))+vec3(.16,.15,.10)*gloss;
    float band=sin(12.*point.x+clock)+cos(8.*point.z-clock*.6);
    float lens=pow(1.-min(1.,abs(band)*.94),5.);
    vec3 attenuation=exp(-depth*vec3(2.12,.99,.82));
    color=mix(vec3(.005,.024,.023),color*(.78+lens*.60),attenuation);
    // A darker back against reflected sky, a narrow catch of silver
    // along the flank. Preserve the painted coat out of the water.
    float immersed=smoothstep(0.,.14,depth);
    color*=1.-.46*immersed*smoothstep(.53,.78,skin.y);
    color+=immersed*vec3(.13,.16,.14)*pow(1.-abs(N.z),4.)*attenuation;
    color*=mix(.52,1.,light);
    if(held>.5){
      // The lake's moving caustics stop at the waterline. A broad sky
      // reflection and thin glints now run over the wet side of the fish.
      float glaze=pow(max(0.,1.-abs(N.y-.24)*1.57),3.);
      float rim=pow(1.-abs(N.z),3.);
      color=albedo*(.81+.51*max(0.,dot(N,L)));
      color+=vec3(.08,.115,.135)*glaze+vec3(.24,.24,.21)*gloss;
      color+=vec3(.13,.16,.14)*rim*smoothstep(.42,.76,skin.y);
      // Shade the actual grip, including the side of the fish facing
      // the camera. The palm carries the belly between the fingers.
      float station=(skin.x*1024.-12.)*.001;
      float dx=min(abs(station-supports.x),abs(station-supports.y))/supports.z;
      float palm=(1.-smoothstep(.023,.06,dx))*(1.-smoothstep(.255,.45,skin.y));
      float occlusion=grip*.47*palm;
      for(int i=0;i<6;i++){
        vec4 pad=pads[i];
        float margin=(distance(gripPoint,pad.xyz)-pad.w*.75)/supports.z;
        float falloff=1.-smoothstep(.0005,.024,margin);
        occlusion=max(occlusion,grip*.87*falloff*falloff);
      }
      color*=1.-vec3(.77,.93,.99)*occlusion;
      color*=mix(.68,1.,light);
    }
    color+=vec3(.26,.32,.30)*glint*light*(.24+.76*gloss)*(1.-smoothstep(.03,.28,depth));
    // Let moving reflections wash over the back. Share the lake's wave
    // map and clock so a crest travels straight across the silhouette.
    const vec2 wind=vec2(${FLOW.x},${FLOW.z});
    vec2 q=vec2(dot(film,wind),dot(film,vec2(-wind.y,wind.x)));
    float chop=texture2D(uWaves,(q-vec2(uTime*.76,0.))*.319).x-.5;
    float through=.80-.29*smoothstep(.23,1.65,depth)+.42*chop;
    float alpha=mix(1.,clamp(through,.32,.95)*mix(.37,1.,light),immersed);
    gl_FragColor=vec4(color,visibility*alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Keep the same skin textures and body geometry when the camera changes
// from the walker or kayak to the end of the rod and back.
function troutMeshes(group,school,reduced,surface) {
  const shape=fishBody(),coats={rainbow:paint('rainbow'),brown:paint('brown')};
  let bottom;
  function body(f){
    if(!f.sp.bottom)return shape;
    coats.catfish??=paint('catfish');
    return bottom??=fishBody(true);
  }
  const clock={value:0};
  // Reuse at most five swimmers across the whole outing. A small lake
  // must not leave fish from the last, larger lake visible in the water.
  const fish=[];
  const noGrip=Array.from({length:6},()=>new T.Vector4(3,3,3,0));
  function makeSwimmer(f){
    const geometry=body(f);
    const uniforms={...surface,motion:{value:new T.Vector4()},clock,light:{value:1},visibility:{value:1},glint:{value:0},
      held:{value:0},grip:{value:0},supports:{value:new T.Vector3()},pads:{value:noGrip},water:{value:school.habitat.level},coat:{value:coats[f.sp.id]}};
    const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
      side:T.DoubleSide,transparent:true,depthWrite:true,forceSinglePass:true});
    const mesh=new T.Mesh(geometry,material);
    mesh.name=f.sp.name;
    // The surface intersection can be several body lengths from the fish.
    mesh.frustumCulled=false;
    mesh.renderOrder=23;
    group.add(mesh);
    return mesh;
  }
  return {
    update(school,light,s,hand) {
      clock.value=reduced?0:school.time;
      while(fish.length<school.fish.length)fish.push(makeSwimmer(school.fish[fish.length]));
      fish.forEach((m,i)=>{
        const f=school.fish[i], u=m.material.uniforms;
        m.visible=!!f;
        if(!f)return;
        if(m.name!==f.sp.name){
          m.geometry=body(f);
          m.name=f.sp.name;
          u.coat.value=coats[f.sp.id];
        }
        const held=f.state==='held'||(i===s?.fishId && s.lift>0);
        const amp=reduced?.2:1;
        const roll=held || reduced?0:Math.sin(Math.PI*Math.min(1,(school.time-f.roseAt)/.85));
        u.water.value=school.habitat.level;
        u.light.value=light;
        u.visibility.value=s?1:Math.min(1,(school.time-f.appearedAt)*1.6);
        u.glint.value=roll;
        u.motion.value.set(f.phase,amp*(held?Math.min(.039,f.amp):f.amp),held?0:amp*f.bend,f.finPhase);
        u.held.value=held?1:0;
        if(held){
          u.supports.value.copy(hand.userData.supports);
          u.pads.value=hand.userData.pads;
          u.grip.value=1-hand.userData.open;
        }
        m.position.copy(held?hand.position:f.pos);
        if(held){
          m.rotation.set(-.022,-Math.PI/2,-.12,'YXZ');
          m.quaternion.premultiply(hand.quaternion);
        }else m.rotation.set(-f.pitch,f.yaw,f.roll+.54*roll,'YXZ');
        // A slight enlargement keeps the flanks readable against glints.
        m.scale.setScalar(f.length*(held?1:1.57));
        m.renderOrder=held?30:23;
      });
    },
    dispose(){
      for(const t of Object.values(coats))t.dispose();
      for(const m of fish)m.material.dispose();
      shape.dispose();bottom?.dispose();
    }
  };
}

// In the Canvas preview the depth buffer is still available after the
// landscape has been painted. Test the surface intersection against it so
// a nearby boulder, boat or reed can hide a swimming trout.
function drawSwimmers(target,camera,school,ring,light) {
  const {width,height,depth,context:c}=target;
  const {bank,level}=school.habitat, point=new T.Vector3();
  function screen(x,y,z){
    point.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);
    const d=-point.z;
    if(d<.25)return null;
    point.applyMatrix4(camera.projectionMatrix);
    const u=width*(.5+.5*point.x),v=height*(.5-.5*point.y);
    if(u<0 || v<0 || u>=width || v>=height)return null;
    if(depth[Math.floor(v)*width+Math.floor(u)]*(d-.27)>1)return null;
    return {x:u,y:v,d};
  }
  c.save();
  for(const f of school.fish){
    const q=bank.point(-f.pos.z,f.pos.x), y=level+Math.max(.025,f.pos.y);
    const b=f.yaw-bank.heading;
    const p=screen(q.x,y,q.z);
    if(!p)continue;
    const nose=screen(q.x+Math.sin(b)*f.length,y,q.z+Math.cos(b)*f.length);
    if(!nose)continue;
    const size=height*camera.projectionMatrix.elements[5]*.69*f.length/p.d;
    const length=Math.max(size*.36,1.36*Math.hypot(nose.x-p.x,nose.y-p.y));
    c.save();
    c.translate(p.x,p.y);
    c.rotate(Math.atan2(nose.y-p.y,nose.x-p.x));
    c.scale(length,size);
    c.globalAlpha=light*Math.min(.91,.8+f.pos.y*.24,school.time-f.appearedAt);
    c.fillStyle=f.sp.sulks?'#392e18':'#102d2d';
    const tail=Math.sin(f.phase)*Math.min(.14,.03+f.amp*.72);
    c.beginPath();c.moveTo(.41,0);
    if(f.sp.bottom)c.bezierCurveTo(.45,-.15,.08,-.113,-.40,tail-.019);
    else c.quadraticCurveTo(.24,-.16,-.40,tail-.019);
    c.lineTo(-.57,tail-.089);c.lineTo(-.54,tail);c.lineTo(-.57,tail+.089);
    c.lineTo(-.40,tail+.019);c.quadraticCurveTo(.24,.16,.41,0);c.fill();
    c.strokeStyle=f.state==='rise'?'#ffecc6':f.sp.sulks?'#9d8351':'#8ca698';
    c.lineWidth=.037;
    c.beginPath();c.moveTo(.31,-.03);c.quadraticCurveTo(.10,-.085,-.28,tail*.75);c.stroke();
    c.restore();
  }
  if(ring){
    for(const delay of [0,.24]){
      const age=school.time-ring.at-delay;
      if(age<=0 || age>2.45)continue;
      const radius=.04+Math.sqrt(age)*(.63+.39*ring.power);
      c.beginPath();
      let start=true;
      for(let i=0;i<=48;i++){
        const a=i*Math.PI/24,p=screen(ring.x+Math.sin(a)*radius,level+.025,ring.z+Math.cos(a)*radius);
        if(!p){start=true;continue;}
        if(start)c.moveTo(p.x,p.y);
        else c.lineTo(p.x,p.y);
        start=false;
      }
      c.globalAlpha=Math.max(0,.82-.37*age)*light;
      c.lineWidth=2.2;c.strokeStyle='#0d343d88';c.stroke();
      c.lineWidth=.95;c.strokeStyle='#edf8dc';c.stroke();
    }
  }
  c.restore();
}

export function troutDisplay(scene,water,software,reduced) {
  const group=new T.Group();
  group.name='Lake trout';
  group.visible=false;
  let swimmers,shoal,light;
  function draw(target,camera) {
    drawSwimmers(target,camera,shoal.school,shoal.ring,light);
  }
  function hide(){
    group.visible=false;
    if(water){water.paint=null;water.clear();}
  }
  function show(life,period,state,hand) {
    const {school,ring}=life, {bank}=school.habitat;
    light=period==='night'?.13:period==='day'?1:.82;
    if(software){
      shoal=life;
      // The active rod view already draws the school with the tackle.
      if(water)water.paint=state?null:draw;
      return;
    }
    if(!swimmers){
      swimmers=troutMeshes(group,school,reduced,water.surface);
      scene.add(group);
    }
    group.visible=true;
    group.position.copy(bank.point(0,0));
    group.rotation.y=-bank.heading;
    swimmers.update(school,light,state,hand);
    water?.update(bank,school.fish,ring,school.time);
  }
  function dispose(){
    hide();
    group.removeFromParent();
    swimmers?.dispose();
  }
  if(water)water.dispose=dispose;
  return {show,hide};
}
