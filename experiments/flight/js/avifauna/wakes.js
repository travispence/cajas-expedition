// Local contact with a horizontal water surface. One transparent draw for
// the flock. Positions in the shader are in units of each bird's length,
// with +Z aft. A detached pulse retains its original point on the lake.
import * as T from '../../vendor/three.module.js';
import {leeAt} from './weather.js';

const MAX_BIRDS=12, MAX_PULSES=22, MAX_DROPS=48;
const vertexShader=`
  attribute vec4 site,axis,hull,neck,stroke,tint,form,gorge,bill,attitude,pigment,train;
  varying vec2 vP,vWave,vReach;
  varying vec3 vEye;
  varying vec4 vHull,vNeck,vStroke,vTint,vForm,vGorge,vBill,vAttitude,vPigment,vTrain;
  void main(){
    vGorge=gorge; vForm=form; vHull=hull; vNeck=neck; vStroke=stroke; vTint=tint;
    vBill=bill; vAttitude=attitude; vPigment=pigment; vTrain=train;
    vReach=axis.zw;
    if(stroke.w< -2.5){
      // Short streaks aligned with each droplet's projected velocity.
      vec4 pt=modelViewMatrix*vec4(site.xyz,1.);
      vec2 motion=(viewMatrix*vec4(axis.xyz,0.)).xy;
      vec2 along=length(motion)>.001?normalize(motion):vec2(0.,1.);
      pt.xy+=site.w*(vec2(-along.y,along.x)*position.x+
        along*position.y*(1.+.38*length(motion)));
      vP=position.xy;
      gl_Position=projectionMatrix*pt;
      return;
    }
    vec2 right=axis.xy, aft=vec2(-right.y,right.x);
    vec2 p=position.xy*axis.zw;
    if(stroke.w>=0.){
      // Seen from a low bank the reflection runs several body lengths
      // towards the observer. Extend only that edge of the existing quad.
      vec3 toEye=cameraPosition-modelMatrix[3].xyz-site.xyz;
      float range=length(toEye.xz);
      vec2 nearSide=range>.001?vec2(dot(toEye.xz,right),dot(toEye.xz,aft))/range:vec2(0.,1.);
      float stretch=min(15.,.72*range/max(.08,toEye.y));
      vec2 across=vec2(nearSide.y,-nearSide.x);
      if(stroke.w>.5){
        // Intersect the eye-to-virtual-bird line with the lake. The
        // reflection comes towards the observer as the bird climbs.
        float run=range*form.w/max(.08,toEye.y+site.w*form.w);
        float reach=min(12.,3.3+.32*run);
        p=nearSide*run+across*position.x*(2.25+.092*run)+nearSide*position.y*reach;
        vStroke.xyz=vec3(nearSide*run,reach);
      }else{
        p=across*(1.84*position.x)+nearSide*(1.84*position.y+.5*(position.y+1.)*stretch);
      }
    }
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
  varying vec2 vP,vWave,vReach;
  varying vec3 vEye;
  varying vec4 vHull,vNeck,vStroke,vTint,vForm,vGorge,vBill,vAttitude,vPigment,vTrain;
  float line(float x,float w){
    float u=clamp(1.-abs(x)/w,0.,1.);
    return u*u*(3.-2.*u);
  }
  float oval(vec2 p,vec2 r){
    // A vanishing hull has no waterline. Scaling by zero would make
    // every pixel in its support rectangle look like a contact.
    if(min(r.x,r.y)<.001)return length(p)+1.;
    return (length(p/r)-1.)*min(r.x,r.y);
  }
  // Cast a reflected ray through the posed bird in its own units.
  // Small tilts in the surface break up the silhouette into short bands.
  float mirror(vec3 delta,vec3 ray,vec3 radii){
    vec3 v=ray/radii,d=delta/radii;
    float reach=max(0.,-dot(v,d)/dot(v,v));
    float radial=length(d+v*reach);
    return 1.-smoothstep(.71,1.14,radial);
  }
  float linkMirror(vec3 point,vec3 dir,vec3 from,vec3 to,float root,float end){
    vec3 axis=to-from, d=point-from;
    vec3 t=axis-dir*dot(axis,dir);
    float u=clamp(dot(d,t)/max(.000001,dot(t,t)),0.,1.);
    float radius=mix(root,end,u);
    d-=axis*u;
    float miss=length(d-dir*min(0.,dot(d,dir)));
    return 1.-smoothstep(.62*radius,1.2*radius,miss);
  }
  void main(){
    if(vStroke.w< -2.5){
      float d=dot(vP,vP);
      if(d>1.)discard;
      vec3 light=uSky*(.79+.39*uSunStrength*max(0.,uSun.y));
      gl_FragColor=vec4(light,vStroke.x*(1.-smoothstep(.19,1.,d)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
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
    vec3 ink=vTint.rgb;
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
      bool flying=vStroke.w>.5;
      if(!flying){
        vec2 q=p-vec2(0.,vHull.z);
        vec2 n=p-vNeck.xy;
        float d=oval(q,vHull.xy)+.25*(1.-vHull.w);
        float headRadius=sqrt(max(0.,vNeck.z*vNeck.z-vNeck.w*vNeck.w));
        float throat=length(n)-headRadius+max(0.,abs(vNeck.w)-vNeck.z)*2.;
        // The raised head breaks the surface before the back. Its neck
        // keeps a narrow contact while both centres miss the water plane.
        float collar=vStroke.w>0.?10.:oval(p-vGorge.xy,vGorge.zw)+.18*(1.-vTint.a);
        float edge=min(d,min(collar,throat))+.038*wind.y+.028*chop.x+.019*fine.y;
        float contact=max(vTint.a,max(vHull.w,smoothstep(.0,.039,headRadius)));
        contact*=1.-smoothstep(.64,1.17,length(p));
        // A dark sliver under the plumage, interrupted on the outer lip.
        shadow=contact*((.31+.23*flutter)*line(edge,.022+pixel)+.18*line(edge+.012,.072));
        gleam=contact*line(edge-.021,.008+.73*pixel)*(.018+.53*flutter*flutter);
      }
      // A broader lobe near the feathers, then broken colour on
      // shallower sightlines. Shelter damps the fine ripples first.
      float lee=vAttitude.z;
      vec2 slope=(.132*wind+(.106*chop+.074*fine)*(1.-.68*lee))*(1.-.36*lee);
      // Average the shortest facets under the longer reflected path.
      if(flying)slope*=mix(1.,.29,smoothstep(.04,2.6,vForm.w));
      vec3 ray=reflect(-eye,normalize(vec3(slope.x,1.,slope.y)));
      float reach=length(p);
      float edgeFade=1.-smoothstep(10.,15.,reach);
      if(flying){
        vec2 shift=p-vStroke.xy;
        float run=length(vStroke.xy);
        vec2 along=vStroke.xy/max(.001,run);
        vec2 extent=vec2(2.25+.092*run,vStroke.z);
        float r=length(vec2(dot(shift,vec2(along.y,-along.x)),dot(shift,along))/extent);
        edgeFade=1.-smoothstep(.68,1.,r);
      }
      if(ray.y>0. && eye.y>0. && edgeFade>0.){
        vec3 point=vec3(p.x,0.,p.y);
        vec3 back=vec3(0.,vForm.w,0.);
        vec3 delta=point-back;
        vec3 cap=vec3(vNeck.x,vNeck.w,vNeck.y);
        float c=vAttitude.x,s=vAttitude.y;
        mat2 basis=mat2(c,-s,s,c);
        vec3 r=ray;
        r.yz=basis*r.yz;
        delta.yz=basis*delta.yz;
        float body=mirror(delta,r,vForm.xyz);
        vec3 root=back+vec3(0.,.07*vForm.y,-.68*vForm.z);
        root.yz=back.yz+(root.yz-back.yz)*basis;
        float head=mirror(point-cap,ray,vec3(vNeck.z));
        float neck=linkMirror(point,ray,root,cap,.66*vForm.x,vAttitude.w);
        float bill=linkMirror(point,ray,cap,vBill.xyz,vBill.w,.6*vBill.w);
        // In an upend the tail is the last piece still above water.
        vec3 rump=back+vec3(0.,.18*vForm.y,.82*vForm.z);
        rump.yz=back.yz+(rump.yz-back.yz)*basis;
        float tail=linkMirror(point,ray,rump,vTrain.xyz,.52*vForm.x,vTrain.w);
        float reflected=max(max(body,tail),max(max(neck,bill),head));
        if(vStroke.w>0.){
          // Keep the bow wave and waterline until the body lifts clear.
          vec3 left=flying?vHull.xyz:vec3(vReach,vGorge.w);
          float openWing=flying?1.:2.*vStroke.w;
          vec3 joint=back+vec3(0.,vForm.y*.5,-vForm.z*.3);
          vec3 roots=vec3(.72*vForm.x,0.,0.);
          float wings=max(linkMirror(point,ray,joint-roots,left,.122,.037),
            linkMirror(point,ray,joint+roots,vGorge.xyz,.122,.037));
          reflected=max(reflected,openWing*wings);
        }
        float broken=(.47+.41*flutter)*mix(1.,.52,smoothstep(1.,10.,reach));
        mirrored=reflected*edgeFade*smoothstep(.0,.034,ray.y)*broken*vPigment.w;
        float mantle=mix(.6,1.,max(neck,head))*(1.-.68*tail);
        ink=mix(ink*mantle*(.73+.32*flutter),vPigment.rgb,bill*(1.-head));
      }
      if(!flying){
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
    }
    float alpha=max(shadow,mirrored)+gleam;
    if(alpha<.003)discard;
    vec3 slate=uSky*vec3(.026,.047,.061);
    vec3 dark=mix(slate,ink+.12*slate,mirrored/max(.001,shadow+mirrored));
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
  for(const name of ['site','axis','hull','neck','stroke','tint','form','gorge','bill','attitude','pigment','train']){
    const a=new T.InstancedBufferAttribute(new Float32Array((MAX_BIRDS+MAX_PULSES+MAX_DROPS)*4),4);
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

// Both inputs are linear. Keep reflected plumage under the same sky as
// the bird, including when direct sunlight is lost behind the front.
export function reflectionLight(sky,sun=1){
  if(!sky)return 1;
  const daylight=.24*sky.r+.66*sky.g+.1*sky.b;
  return Math.min(1.06,.91*daylight+.36*Math.max(0,sun));
}

export function birdWakes(world,group,software){
  const lake=world.waterGroup?.children.find(m=>m.material?.uniforms?.uMilfoilRow)?.material.uniforms;
  if(software||!lake?.uWaves)return;
  const sheet=contactSheet(lake),geo=sheet.geometry,a=geo.attributes;
  const pulses=[],skull=new V(),tip=new V(),shoulder=new V(),train=new V();
  let state=new WeakMap();
  const drops=[];
  let cursor=0;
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
  function spray(b,launch,power){
    const right=Math.cos(b.heading),forward=Math.sin(b.heading);
    const extent=b.sp.length;
    // On a voluntary launch the tips row through the surface as the
    // feet kick. Share the existing fans between the primaries and webs.
    // A sliding bird throws the spray to the sides. No behaviour RNG.
    const rowing=launch && b.aux?.crossing;
    for(let i=0;i<(launch?20:24);i++){
      const d=drops[cursor]??={};
      cursor=(cursor+1)%MAX_DROPS;
      const side=i%2?1:-1;
      const a=i*2.39996+b.x*.47+b.z*.13;
      const outer=rowing && i>=12;
      const width=side*(outer?b.sp.halfSpan*(.84+.105*Math.sin(a)):extent*(.13+.037*Math.sin(a)));
      const ahead=extent*((outer?-.045:launch?-.14:.02)+.09*Math.cos(a));
      const cross=side*(launch?.65:1.45)*(.83+.52*Math.sin(a));
      const along=launch?-1.56+.67*Math.cos(a):.38+.86*Math.cos(a);
      d.x=b.x+right*width+forward*ahead;
      d.z=b.z+forward*width-right*ahead;
      d.y=b.wy; d.age=0;
      d.vx=power*(right*cross+forward*along);
      d.vz=power*(forward*cross-right*along);
      d.vy=power*(1.57+.68*Math.cos(a*1.7))*(outer?.63:1);
      d.r=extent*(.0103+.0065*Math.sin(a*2.23));
      d.life=2*d.vy/9.81;
    }
  }
  // Locate the longest primary once per wing. The elbow and shoulder
  // shorten as they fold. A constant span would project past the bird.
  function primary(body,name){
    const arm=body.getObjectByName(name),mesh=arm.getObjectByName('Outer wing');
    const points=mesh.geometry.attributes.position;
    let index=0;
    for(let i=1;i<points.count;i++)if(Math.abs(points.getX(i))>Math.abs(points.getX(index)))index=i;
    return {mesh,index,elbow:mesh.parent,arm};
  }
  function reach(out,{mesh,index,elbow,arm},body,rise,L){
    mesh.getVertexPosition(index,out);
    out.multiply(mesh.scale).applyQuaternion(mesh.quaternion).add(mesh.position)
      .multiply(elbow.scale).applyQuaternion(elbow.quaternion).add(elbow.position)
      .multiply(arm.scale).applyQuaternion(arm.quaternion).add(arm.position)
      .applyQuaternion(body.quaternion);
    out.y+=rise;
    return out.multiplyScalar(1/L);
  }
  function sample(b,dt,reduced,eye,light){
    let s=state.get(b);
    const sp=b.sp,{head:h,body:[w,v,l],beak,length:L}=sp;
    if(!s){
      const body=b.model.group.getObjectByName('Body');
      const ink=sp.bodyColor(.91,-.24,0).clone().multiplyScalar(.37);
      const pigment=new T.Color(beak.color??'#464238').multiplyScalar(.32);
      state.set(b,s={body,head:body.getObjectByName('Head'),tail:body.getObjectByName('Tail'),ink,pigment,speed:0,x:b.x,z:b.z});
    }
    const {body,head,tail}=s;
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
    const flying=b.mode==='air';
    if(!flying&&!reduced && dt>0){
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
    a.tint.setXYZW(k,s.ink.r*light,s.ink.g*light,s.ink.b*light,collar);
    a.bill.setXYZW(k,tip.x/L,bill/L,tip.z/L,(beak.r??h.r*.32)/L);
    train.set(0,0,sp.tail.length).applyQuaternion(tail.quaternion).add(tail.position).applyQuaternion(body.quaternion);
    a.train.setXYZW(k,train.x/L,(rise+train.y)/L,train.z/L,.46*sp.tail.tip/L);
    const lee=b.home?.illincocha?leeAt(b.x,b.z):0;
    a.attitude.setXYZW(k,cp,sn,lee,neck/L);
    const distance2=(b.x-eye.x)**2+(b.z-eye.z)**2;
    const range=drawRange(b);
    a.pigment.setXYZW(k,s.pigment.r*light,s.pigment.g*light,s.pigment.b*light,
      1-smooth(distance2,(range-7)**2,range*range));
    if(flying)a.stroke.setXYZW(k,0,0,0,1);
    const rowing=!collar && (b.aux?.crossing||b.aux?.slide);
    const opening=flying?1:rowing?1-smooth(b.pose.fold,.39,.79):0;
    if(opening>0){
      s.left??=primary(body,'Left wing');
      s.right??=primary(body,'Right wing');
      const l=reach(shoulder,s.left,body,rise,L);
      const r=reach(train,s.right,body,rise,L);
      // The wing tips reuse the collar slot while the head is high.
      // In air the remaining coordinates fit in the absent hull. On the
      // surface keep the hull and use the spare pulse extents instead.
      // No extra vertex attributes on devices with a 16-slot limit.
      a.gorge.setXYZW(k,r.x,r.y,r.z,l.z);
      if(flying)a.hull.setXYZW(k,l.x,l.y,l.z,0);
      else{
        a.axis.setXYZW(k,c,d,l.x,l.y);
        a.stroke.setW(k,.5*opening);
      }
    }
  }
  function drawRange(b){
    return b.home?.illincocha&&b.kind==='yellow-billed-pintail'?55:45;
  }
  function near(b,eye){
    if(!b?.visible)return false;
    if(b.mode!=='water'&&!b.path?.crossing){
      // A fleeing duck can fly over a peninsula. Reflect its approach
      // only within the last, water-checked metre of the path.
      const run=b.path?.run;
      if(!run||Math.hypot(b.x-run.tx,b.z-run.tz)>1)return false;
    }
    const r=drawRange(b);
    return (b.x-eye.x)**2+(b.z-eye.z)**2<=r*r;
  }
  function update(birds,eye,dt,reduced,subject){
    sheet.position.set(Math.floor(eye.x/16)*16,Math.floor(eye.y),Math.floor(eye.z/16)*16);
    geo.instanceCount=0;
    const light=reflectionLight(lake.uSky?.value,lake.uSunStrength?.value);
    if(near(subject,eye))sample(subject,dt,reduced,eye,light);
    for(const b of birds){
      if(b===subject||!near(b,eye))continue;
      sample(b,dt,reduced,eye,light);
      if(geo.instanceCount>=MAX_BIRDS)break;
    }
    for(const e of pulses){
      if(reduced)e.age=e.life;
      if(e.age>=e.life)continue;
      e.age+=dt;
      if((e.x-eye.x)**2+(e.z-eye.z)**2>55*55)continue;
      const {x,y,z,power,L,age,life,heading}=e;
      const k=geo.instanceCount++;
      const f=age/life,r=.063+(e.foot ? .415 : .92)*Math.sqrt(f);
      a.site.setXYZW(k,x-sheet.position.x,y+.00076-sheet.position.y,z-sheet.position.z,L);
      a.axis.setXYZW(k,Math.cos(heading),Math.sin(heading),r+.2,r+.2);
      a.neck.setXYZW(k,e.foot,0,0,0);
      a.stroke.setXYZW(k,f,r,power*(1-smooth(f,.04,1)),e.foot?-2:-1);
      a.tint.setXYZW(k,0,0,0,1);
    }
    for(const d of drops){
      if(d.age>=d.life)continue;
      if(reduced)d.age=d.life;
      const t=d.age+=dt;
      if(t>=d.life||(d.x-eye.x)**2+(d.z-eye.z)**2>55*55)continue;
      const k=geo.instanceCount++;
      const y=d.y+t*(d.vy-4.905*t);
      a.site.setXYZW(k,d.x+t*d.vx-sheet.position.x,y-sheet.position.y,d.z+t*d.vz-sheet.position.z,d.r);
      a.axis.setXYZW(k,d.vx,d.vy-9.81*t,d.vz,0);
      a.stroke.setXYZW(k,.76*(1-smooth(t/d.life,.57,1)),0,0,-3);
    }
    sheet.visible=geo.instanceCount>0;
    if(sheet.visible){
      for(const key in a)if(key!=='position')a[key].needsUpdate=true;
    }
  }
  return {
    update,disturb,spray,
    clear(){pulses.length=0;drops.length=0;cursor=0;state=new WeakMap();geo.instanceCount=0;sheet.visible=false;},
    prewarm(){geo.instanceCount=0;sheet.visible=true;},
    dispose(){sheet.removeFromParent();geo.dispose();sheet.material.dispose();},
  };
}
