import * as THREE from '../vendor/three.module.js';

// A bounded sample of leaf vertices. Refresh with the local tree batch, not
// every frame. Keep the shower draining from the same branches as it clears.
export function canopyRain(trees,clock,wetness){
  const capacity=240,point=new THREE.Vector3();
  const positions=new THREE.BufferAttribute(new Float32Array(capacity*3),3);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',positions);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock,wetness},
    vertexShader:`
      uniform float clock,wetness;
      varying float alpha;
      void main(){
        float seed=fract(dot(position,vec3(.273,.561,.167)));
        float t=fract(clock*(.35+.42*seed)+seed*37.);
        float drop=max(0.,t-.36);
        vec3 p=position+vec3(.49*drop,-10.*drop*drop,-.294*drop);
        float d=distance(cameraPosition,p);
        alpha=smoothstep(.14,.72,wetness-seed*.34)*smoothstep(.02,.27,t)*(1.-smoothstep(.74,.96,t))
          *(1.-smoothstep(4.,12.,d))*smoothstep(.28,.7,d);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp(5.8/d,1.,4.);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        vec2 d=gl_PointCoord-.5;
        gl_FragColor=vec4(.77,.9,1.,alpha*.7*(1.-smoothstep(.19,.5,length(d*vec2(1.28,1.)))));
      }`,
  });
  const drops=new THREE.Points(geometry,material);
  drops.frustumCulled=false;
  drops.name='Dripping Polylepis leaves';
  function fill(candidates,eye,cuts){
    let count=0;
    for(const tree of candidates){
      if(Math.hypot(tree.x-eye.x,tree.z-eye.z)>14 || cuts.cutAt(tree)?.felled)continue;
      const vertices=trees.forms[tree.habit][1].attributes.position;
      for(let i=0;i<12 && count<capacity;i++){
        point.fromBufferAttribute(vertices,Math.floor(vertices.count*(i+.5)/12)).applyMatrix4(tree.matrix);
        positions.setXYZ(count++,point.x,point.y,point.z);
      }
      if(count===capacity)break;
    }
    geometry.setDrawRange(0,count);
    positions.needsUpdate=true;
  }
  return {drops,fill};
}
