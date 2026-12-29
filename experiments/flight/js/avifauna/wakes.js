// Local contact with a horizontal water surface. One transparent draw for
// the flock. Positions in the shader are in units of each bird's length,
// with +Z aft. A detached pulse retains its original point on the lake.
import * as T from '../../vendor/three.module.js';

const MAX_BIRDS=12, MAX_PULSES=22;
const vertexShader=`
  attribute vec4 site,axis,hull,neck,stroke,tint,form,gorge;
  varying vec2 vP,vWave;
  varying vec3 vEye;
  varying vec4 vHull,vNeck,vStroke,vTint,vForm,vGorge;
  void main(){
    vGorge=gorge; vForm=form; vHull=hull; vNeck=neck; vStroke=stroke; vTint=tint;
    vec2 right=axis.xy, aft=vec2(-right.y,right.x);
    vec2 p=position.xy*axis.zw;
    vP=p;
    vec2 offset=site.w*(p.x*right+p.y*aft);
    vec3 at=site.xyz+vec3(offset.x,0.,offset.y);
    vec3 eye=cameraPosition-modelMatrix[3].xyz-at;
    vEye=vec3(dot(eye.xz,right),eye.y,dot(eye.xz,aft));
    vWave=at.xz+mod(modelMatrix[3].xz,16.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
  }`;

const fragmentShader=`
  uniform sampler2D uWaves;
  uniform vec3 uSky,uSun;
  uniform float uSunStrength,uTime;
  varying vec2 vP,vWave;
  varying vec3 vEye;
  varying vec4 vHull,vNeck,vStroke,vTint,vForm,vGorge;
  float line(float x,float w){
    float u=clamp(1.-abs(x)/w,0.,1.);
    return u*u*(3.-2.*u);
  }
  float oval(vec2 p,vec2 r){
    return (length(p/max(r,vec2(.001)))-1.)*min(r.x,r.y);
  }
  // A reflection ray through two softly bounded volumes. A steep
  // or rough facet sees only the sky. Nearby slopes catch the breast.
  float mirror(vec3 delta,vec3 ray,vec3 radii){
    vec3 v=ray/radii,d=delta/radii;
    float reach=max(0.,-dot(v,d)/dot(v,v));
    float radial=length(d+v*reach);
    return (1.-smoothstep(.62,1.18,radial))*(1.-smoothstep(.09,.91,reach));
  }
  void main(){
    vec2 p=vP;
    vec3 eye=normalize(vEye);
    float pixel=max(.001,length(fwidth(p)));
    // Ignore the quiet middle of an older front before reading the lake.
    if(vStroke.w<0. && abs(length(p)-vStroke.y+.074)>.213+pixel)discard;
    vec2 wind=texture2D(uWaves,vWave*.8125-vec2(.17,.014)*uTime).xy-.5;
    vec2 chop=texture2D(uWaves,vWave*3.5+.12*wind-vec2(.24,.075)*uTime).zw-.5;
    vec2 fine=texture2D(uWaves,vWave*vec2(6.,10.)+.11*chop-vec2(.36,.21)*uTime).xy-.5;
    float flutter=clamp(.47+2.08*chop.x+1.58*wind.y+1.33*fine.x,0.,1.);
    float shadow=0., gleam=0., mirrored=0.;
    if(vStroke.w<0.){
      // The distance to the moving front is independent of camera angle.
      // Shorter following ripples fade into the existing capillary waves.
      float age=vStroke.x,r=vStroke.y;
      float d=length(p+(.051+.046*age)*wind+.037*chop+.008*fine);
      float f=d-r;
      float w=.008+.014*age+pixel*.79;
      float wave=line(f,w)+.56*line(f+.082+.032*age,w*1.28);
      float dip=line(f+.031,w*1.44)+.48*line(f+.134,w*1.6);
      float crest=abs(dot(p,eye.xz))/max(.005,d);
      float fade=vStroke.z*smoothstep(.03,.19,d)*(.03+.91*flutter)*(.38+.68*crest);
      // The grebe's lobed toes push sideways together. Other swimmers
      // alternate. Keep only the part of the wave leaving each foot.
      if(vStroke.w< -1.5){
        vec2 direction=normalize(vec2(vNeck.x,.74));
        float fan=dot(direction,p)/max(.002,d);
        fade*=smoothstep(.06,.87,fan)*1.64;
      }
      gleam=.91*wave*fade;
      shadow=.87*dip*fade;
    }else{
      vec2 q=p-vec2(0.,vHull.z);
      vec2 n=p-vNeck.xy;
      float d=oval(q,vHull.xy)+.25*(1.-vHull.w);
      float headRadius=sqrt(max(0.,vNeck.z*vNeck.z-vNeck.w*vNeck.w));
      float throat=length(n)-headRadius+max(0.,abs(vNeck.w)-vNeck.z)*2.;
      // The raised head breaks the surface before the back. Its neck
      // keeps a narrow contact while both centres miss the water plane.
      float collar=oval(p-vGorge.xy,vGorge.zw)+.18*(1.-vTint.a);
      float edge=min(d,min(collar,throat))+.038*wind.y+.028*chop.x+.019*fine.y;
      float contact=max(vTint.a,max(vHull.w,smoothstep(.0,.039,headRadius)));
      // A dark sliver under the plumage, interrupted on the outer lip.
      shadow=contact*((.31+.23*flutter)*line(edge,.022+pixel)+.18*line(edge+.012,.072));
      gleam=contact*line(edge-.021,.008+.73*pixel)*(.018+.53*flutter*flutter);
      vec2 slope=.43*wind+.36*chop+.29*fine;
      vec3 ray=reflect(-eye,normalize(vec3(slope.x,1.,slope.y)));
      vec3 delta=vec3(q.x,-vForm.w,q.y);
      vec3 cap=vec3(n.x,-vNeck.w,n.y);
      float body=mirror(delta,ray,vForm.xyz);
      float head=mirror(cap,ray,vec3(vNeck.z));
      float reflected=max(body*vHull.w,head*smoothstep(-vNeck.z,.01,vNeck.w));
      mirrored=reflected*smoothstep(.015,.13,ray.y)*(.48+.24*flutter);
      // Divergent waves start against the shoulders. A kick gives a
      // little more energy to the water on the working side.
      float aft=p.y+.22;
      float offset=abs(p.x)-vHull.x*.84-.346*aft+.077*wind.y+.042*chop.x;
      float strip=smoothstep(.03,.32,aft)*(1.-smoothstep(.68,1.67,aft));
      float speed=vStroke.x*vHull.w;
      float pulse=.73+.32*cos(24.*aft-vStroke.y+step(p.x,0.)*vStroke.z);
      float power=strip*speed*pulse*(.18+.89*flutter);
      shadow+=power*(.77*line(offset,.059)+.36*line(offset+.134,.083));
      gleam+=power*(.75*line(offset-.044,.039+pixel)+.34*line(offset+.091,.059));
    }
    float alpha=max(shadow,mirrored)+gleam;
    if(alpha<.003)discard;
    vec3 slate=uSky*vec3(.026,.047,.061);
    vec3 dark=mix(slate,vTint.rgb+.12*slate,mirrored/max(.001,shadow+mirrored));
    vec3 light=uSky*(.76+.32*uSunStrength*max(uSun.y,0.));
    vec3 col=mix(dark,light,gleam/max(.001,alpha));
    gl_FragColor=vec4(col,clamp(alpha,0.,.77));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function contactSheet(lake){
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  for(const name of ['site','axis','hull','neck','stroke','tint','form','gorge']){
    const a=new T.InstancedBufferAttribute(new Float32Array((MAX_BIRDS+MAX_PULSES)*4),4);
    geo.setAttribute(name,a.setUsage(T.DynamicDrawUsage));
  }
  const {uSky,uSun,uSunStrength,uTime,uWaves}=lake;
  const material=new T.ShaderMaterial({
    uniforms:{uSky,uSun,uSunStrength,uTime,uWaves},vertexShader,fragmentShader,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    // Match the lake's slope bias and clear the depth rounding that can
    // cut rectangular holes into shallow reflections at long focal lengths.
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-6,
  });
  const sheet=new T.Mesh(geo,material);
  sheet.name='Bird water contact';
  sheet.raycast=()=>{};
  sheet.frustumCulled=false;sheet.renderOrder=2;sheet.visible=false;
  return sheet;
}

const smooth=T.MathUtils.smoothstep;
const V=T.Vector3;

export function birdWakes(world,group,software){
  const lake=world.waterGroup?.children.find(m=>m.material?.uniforms?.uMilfoilRow)?.material.uniforms;
  if(software||!lake?.uWaves)return;
  const sheet=contactSheet(lake),geo=sheet.geometry,a=geo.attributes;
  const pulses=[],skull=new V(),tip=new V(),shoulder=new V();
  let state=new WeakMap();
  group.add(sheet);
  function disturb(x,y,z,L,heading=0,power=1,foot=0){
    if(!Number.isFinite(x+y+z+L)||L<=0)return;
    let e=pulses.find(p=>p.age>=p.life);
    if(!e){
      if(pulses.length<MAX_PULSES)pulses.push(e={});
      else {
        // Keep a dive or landing readable in a crowd of paddling feet.
        if(foot)return;
        for(const p of pulses)if(p.foot&&(!e||p.age>e.age))e=p;
        if(!e)return;
      }
    }
    e.x=x;e.y=y;e.z=z;e.L=L;e.heading=heading;e.power=power;
    e.foot=foot;
    e.age=0;e.life=foot ? .672 : .51+power*1.01;
  }
  function sample(b,dt,reduced){
    let s=state.get(b);
    const sp=b.sp,{head:h,body:[w,v,l],beak,length:L}=sp;
    if(!s){
      const body=b.model.group.getObjectByName('Body');
      const ink=sp.bodyColor(.91,-.24,0).clone().multiplyScalar(.37);
      state.set(b,s={body,head:body.getObjectByName('Head'),ink,speed:0,x:b.x,z:b.z});
    }
    const {body,head}=s;
    const c=Math.cos(b.heading),d=Math.sin(b.heading);
    const rise=b.y-b.wy+body.position.y;
    // Intersect a pitched ellipsoid with the surface. The centre moves
    // aft as the bird tips over, towards the rump and finally the tail.
    const pitch=body.rotation.x,cp=Math.cos(pitch),sn=Math.sin(pitch);
    const depth=Math.hypot(v*cp,l*sn);
    const fraction=rise/depth;
    const radius=Math.sqrt(Math.max(0,1-fraction*fraction));
    const centre=(l*l-v*v)*cp*sn*rise/(depth*depth);
    const scale=w*1.06*radius;
    const span=v*l/depth*radius;
    skull.set(0,h.up,-h.forward).applyQuaternion(head.quaternion).add(head.position).applyQuaternion(body.quaternion);
    tip.set(0,h.up-.12*h.r,-h.forward-.95*h.r-beak.length)
      .applyQuaternion(head.quaternion).add(head.position).applyQuaternion(body.quaternion);
    const level=skull.y+rise,bill=tip.y+rise;
    shoulder.set(0,.07*v,-.68*l).applyQuaternion(body.quaternion);
    const root=shoulder.y+rise;
    const u=Math.max(0,Math.min(1,(root-level)?root/(root-level):0));
    const gap=Math.abs(root+(level-root)*u);
    const neck=h.neck??h.r*.85;
    const collar=1-smooth(gap,.13*neck,.98*neck);
    const up=neck+(.76*w-neck)*(1-smooth(u,0,.74));
    shoulder.lerp(skull,u);
    if(!reduced && dt>0){
      if(s.tip>0 && bill<=0 && (b.act==='dive'||b.act==='dabble')){
        disturb(b.x+tip.x*c-tip.z*d,b.wy,b.z+tip.x*d+tip.z*c,L,b.heading,.69);
      }
      if(b.act==='surface'&&level+h.r>=0&&!b.aux.headOut){
        b.aux.headOut=true;
        disturb(b.x+skull.x*c-skull.z*d,b.wy,b.z+skull.x*d+skull.z*c,L,b.heading,.64);
      }
      if(b.act==='dive'&&fraction<-.88&&!b.aux.underwater){
        b.aux.underwater=true;
        disturb(b.x-centre*d,b.wy,b.z+centre*c,L,b.heading,.88);
      }
      if(s.act===b.act && (b.act==='swim'||b.act==='retreat'||b.act==='dabble')){
        const {paddlePhase:phase,pairedStroke:paired}=b.pose;
        const slice=paired?2*Math.PI:Math.PI;
        const cycle=Math.floor(phase/slice);
        const dabble=b.act==='dabble';
        if(cycle!==Math.floor(s.phase/slice) && (dabble?b.pose.heldUnder>.5:s.speed>.25)){
          const reach=dabble?.08*L:l*.94;
          const width=paired?w*1.13:w*.91;
          for(let side=-1;side<=1;side+=2){
            if(!paired&&side===(cycle%2===0?1:-1))continue;
            disturb(b.x+c*width*side-reach*d,b.wy,b.z+d*width*side+reach*c,
              L,b.heading,dabble?.46:.39,side);
          }
        }
      }
    }
    s.phase=b.pose.paddlePhase;
    s.act=b.act;
    if(dt>0){
      // Submerged travel must not leave a surface bow wave on return.
      const step=Math.hypot(b.x-s.x,b.z-s.z);
      const pace=Math.min(1,step/dt/.39);
      s.speed=b.act==='surface'||step>L*.48?0:T.MathUtils.damp(s.speed,pace,4.8,dt);
    }
    s.x=b.x;s.z=b.z;s.tip=bill;
    const k=geo.instanceCount++;
    const strength=1-smooth(Math.abs(fraction),.92,1.17);
    a.site.setXYZW(k,b.x-sheet.position.x,b.wy+.00076-sheet.position.y,b.z-sheet.position.z,L);
    a.axis.setXYZW(k,c,d,1.06,1.55);
    a.form.setXYZW(k,w/L,v/L,l/L,rise/L);
    a.hull.setXYZW(k,scale/L,span/L,centre/L,strength);
    a.neck.setXYZW(k,skull.x/L,skull.z/L,h.r/L,level/L);
    a.stroke.setXYZW(k,s.speed*(reduced?.31:1),b.pose.paddlePhase??0,b.pose.pairedStroke?0:Math.PI,0);
    a.gorge.setXYZW(k,shoulder.x/L,shoulder.z/L,up/L,up*(1.08+.14*u)/L);
    a.tint.setXYZW(k,s.ink.r,s.ink.g,s.ink.b,collar);
  }
  function near(b,eye){
    return b?.visible&&b.mode==='water'&&(b.x-eye.x)**2+(b.z-eye.z)**2<=45*45;
  }
  function update(birds,eye,dt,reduced,subject){
    sheet.position.set(Math.floor(eye.x/16)*16,Math.floor(eye.y),Math.floor(eye.z/16)*16);
    geo.instanceCount=0;
    if(near(subject,eye))sample(subject,dt,reduced);
    for(const b of birds){
      if(b===subject||!near(b,eye))continue;
      sample(b,dt,reduced);
      if(geo.instanceCount>=MAX_BIRDS)break;
    }
    for(const e of pulses){
      if(reduced)e.age=e.life;
      if(e.age>=e.life)continue;
      e.age+=dt;
      if((e.x-eye.x)**2+(e.z-eye.z)**2>45*45)continue;
      const {x,y,z,power,L,age,life,heading}=e;
      const k=geo.instanceCount++;
      const f=age/life,r=.063+(e.foot ? .415 : .92)*Math.sqrt(f);
      a.site.setXYZW(k,x-sheet.position.x,y+.00076-sheet.position.y,z-sheet.position.z,L);
      a.axis.setXYZW(k,Math.cos(heading),Math.sin(heading),r+.2,r+.2);
      a.neck.setXYZW(k,e.foot,0,0,0);
      a.stroke.setXYZW(k,f,r,power*(1-smooth(f,.04,1)),e.foot?-2:-1);
      a.tint.setXYZW(k,0,0,0,1);
    }
    sheet.visible=geo.instanceCount>0;
    if(sheet.visible){
      for(const key in a)if(key!=='position')a[key].needsUpdate=true;
    }
  }
  return {
    update,disturb,
    clear(){pulses.length=0;state=new WeakMap();geo.instanceCount=0;sheet.visible=false;},
    prewarm(){geo.instanceCount=0;sheet.visible=true;},
    dispose(){sheet.removeFromParent();geo.dispose();sheet.material.dispose();},
  };
}
