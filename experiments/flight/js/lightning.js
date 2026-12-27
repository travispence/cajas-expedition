import * as THREE from '../vendor/three.module.js';

// Subdivide a fixed path once per strike, preserving the junctions as the light
// fades. The same paths can be projected into the lightweight Canvas sky.
export function boltSegments(strike){
  let seed=2459+strike.id*953;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  const segments=[];
  function split(a,b,steps,size,branch){
    if(!steps){
      segments.push({a,b,size:branch?.43:1});
      return;
    }
    const m=a.clone().lerp(b,.5);
    m.x+=(random()-.5)*size;
    m.z+=(random()-.5)*size;
    m.y+=(random()-.5)*size*.42;
    split(a,m,steps-1,size*.55,branch);
    if(!branch && (steps>=5 || (steps===4 && random()<.45))){
      const tip=m.clone();
      const length=(.7+random()*.7)*Math.min(size*1.53,m.y-strike.y);
      tip.x+=length*(random()-.5);
      tip.z+=length*(random()>.5?1:-1);
      tip.y-=length*(.4+.55*random());
      split(m,tip,4,length*.6,true);
    }
    split(m,b,steps-1,size*.55,branch);
  }
  const ground=new THREE.Vector3(strike.x,strike.y-8,strike.z);
  const cloud=new THREE.Vector3(strike.x-80,strike.top,strike.z+110);
  split(cloud,ground,6,(strike.top-strike.y)*.42,false);
  return segments;
}

// Screen-facing ribbons with a thin white core inside a diffuse blue halo.
// Draw in world space so a nearer ridge can hide the foot of the bolt.
export function createLightning(){
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{intensity:{value:0}},
    vertexShader:`
      attribute vec3 other;
      attribute vec3 ribbon;
      varying vec3 vLine;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 q=(modelViewMatrix*vec4(other,1.)).xyz;
        vec2 dir=normalize(p.xy*q.z-q.xy*p.z);
        float r=clamp(-p.z*.009,4.,45.)*ribbon.y;
        p.xy+=vec2(dir.y,-dir.x)*r*ribbon.x-dir*r*.084;
        vLine=vec3(ribbon.z,ribbon.y,1.-smoothstep(5200.,10800.,-p.z));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float intensity;
      varying vec3 vLine;
      void main(){
        float d=abs(vLine.x);
        vec3 glow=vec3(.37,.57,1.)*.34*exp(-4.5*d);
        vec3 core=vec3(.87,.94,1.)*(1.-smoothstep(.012,.14,d));
        gl_FragColor=vec4(glow+core,intensity*vLine.y*vLine.z);
      }`,
  });
  const geometry=new THREE.BufferGeometry();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Lightning over the ridge';
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.renderOrder=3;
  let last=null;
  function update(strike,aloft=0){
    mesh.visible=Boolean(strike) && aloft<1;
    if(!mesh.visible)return;
    material.uniforms.intensity.value=Math.min(1,1.82*strike.flash)*(1-aloft);
    if(last && last.id===strike.id && last.x===strike.x && last.z===strike.z)return;
    last=strike;
    const points=[],other=[],ribbon=[];
    for(const {a,b,size} of boltSegments(strike)){
      for(const [p,q,side] of [[a,b,-1],[a,b,1],[b,a,-1],[b,a,-1],[b,a,1],[a,b,-1]]){
        points.push(p.x,p.y,p.z);
        other.push(q.x,q.y,q.z);
        ribbon.push(side,size,p===a?side:-side);
      }
    }
    geometry.dispose();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.setAttribute('other',new THREE.Float32BufferAttribute(other,3));
    geometry.setAttribute('ribbon',new THREE.Float32BufferAttribute(ribbon,3));
  }
  return {mesh,update};
}
