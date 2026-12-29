import * as T from '../../vendor/three.module.js';

export function featherMaterial(){
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.82});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 featherSpace;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nfeatherSpace=position;');
    shader.fragmentShader=`varying vec3 featherSpace;
      float barb(vec2 a){
        vec2 i=floor(a),u=fract(a);
        u=u*u*(3.-2.*u);
        vec4 p=fract(sin(dot(i,vec2(69.,27.))+vec4(0.,69.,27.,96.))*19381.153);
        return mix(mix(p.x,p.y,u.x),mix(p.z,p.w,u.x),u.y);
      }\n`+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=1000.*featherSpace;
        float shaft=p.y+.26*p.z+1.28*sin(p.z*.14+p.y*.17+.11*p.x);
        float fibre=barb(vec2(shaft*1.54+p.x*.33,p.z*.19-p.x*.087));
        float grain=barb(vec2(p.x*1.47+p.y*.76,p.z*.22-p.y*.26));
        float variation=barb(vec2(shaft*.29+.23*p.x,p.z*.11-p.x*.12));
        float wash=1.-smoothstep(.88,2.6,length(fwidth(p)));
        diffuseColor.rgb*=1.+wash*((fibre-.5)*.47+(grain-.5)*.29+(variation-.5)*.33);
        totalEmissiveRadiance+=.16*diffuseColor.rgb;
      `);
  };
  return material;
}

// Curved, overlapping vanes with a narrow highlight along the shaft.
export function feather(m,base,tip,width,across,normal,hex,gain,steps){
  let previous;
  for(let i=0;i<=steps;i++){
    const t=i===steps?1:1-(1-i/steps)**1.6;
    const mid=base.clone().lerp(tip,t).addScaledVector(normal,.0023*Math.sin(Math.PI*t));
    const w=width*(.54+.57*Math.sin(Math.PI*t**1.4)**.27)*(.88+.25*t);
    const light=gain*(.68+.42*t);
    const k=m.point(mid.clone().addScaledVector(across,-w),hex,light*.74);
    m.point(mid.clone().addScaledVector(normal,w*.31),hex,light*1.19);
    m.point(mid.clone().addScaledVector(across,w),hex,light*.91);
    if(i){m.quad(previous,k,k+1,previous+1);m.quad(previous+1,k+1,k+2,previous+2);}
    previous=k;
  }
}
