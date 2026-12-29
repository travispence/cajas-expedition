// Inspection-only pairs for the original botanical walk. Neither replaces
// the native forest, the Illincocha host trees or the Llaviucu surrogates.
export const opticalTreeIds=Object.freeze(['gynoxys-corymbs','polylepis-3d']);

export function opticalTreeURL(id,variant=0){
  if(!opticalTreeIds.includes(id)||(variant!==0&&variant!==1))return null;
  return new URL('../data/flora/optical/'+id+'-'+variant+'.glb',import.meta.url).href;
}

// The opt-in GLBs include rectangular patches of vertices in row order.
// xy are the patch coordinates. z selects a folded leaf (-1), the
// neutral material (0), wood with a moisture bias (0..1), a flake (2)
// or the folded edge of a fissure (3). See plant_lsystem3d_trees.mjs.
export function attachOpticalGrain(g,url){
  const {woodRuns}=g.userData;
  if(!woodRuns||!String(url).includes('polylepis-3d-'))return g;
  const positions=g.attributes.position;
  const attr=new Float32Array(3*positions.count),normals=g.attributes.normal;
  for(const [first,columns,rows,u,v,du,dv,kind] of woodRuns){
    if(first<0||columns<2||rows<2||first+columns*rows>positions.count)throw Error('Invalid tree grain strip');
    // The first and last vertex coincide on a closed sleeve. Restore a
    // single shading normal across the texture seam, never across a lip.
    if(normals&&kind>0&&kind<1.5)for(let j=0;j<rows;j++){
      const a=first+j*columns,b=a+columns-1;
      const x=normals.getX(a)+normals.getX(b),y=normals.getY(a)+normals.getY(b),z=normals.getZ(a)+normals.getZ(b);
      const d=Math.hypot(x,y,z)||1;
      normals.setXYZ(a,x/d,y/d,z/d);
      normals.setXYZ(b,x/d,y/d,z/d);
    }
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const k=(first+j*columns+i)*3;
      attr[k]=u+du*i/(columns-1);
      attr[k+1]=v+dv*j/(rows-1);
      attr[k+2]=kind;
    }
  }
  g.setAttribute('paperAxis',new positions.constructor(attr,3));
  return g;
}

// The shared material can serve an ordinary flower on the following
// frame. A missing wood attribute must then have neutral influence.
export function opticalBark(material,maps){
  if(!maps?.bark||!maps?.moss)return material;
  const before=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.defaultAttributeValues={...material.defaultAttributeValues,paperAxis:[0,0,0]};
  material.customProgramCacheKey=()=>key+'-juvenile-paper-v1';
  material.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer);
    shader.uniforms.uYoungBark={value:maps.bark};
    shader.uniforms.uYoungMoss={value:maps.moss};
    shader.vertexShader='attribute vec3 paperAxis; varying vec3 vPaperAxis;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vPaperAxis=paperAxis;');
    shader.fragmentShader='uniform sampler2D uYoungBark,uYoungMoss; varying vec3 vPaperAxis;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      if(vPaperAxis.z<-.5){
        vec2 leaf=vPaperAxis.xy;
        float x=abs(2.*leaf.x-1.),y=leaf.y;
        float tooth=abs(fract(y*13.+.13*leaf.x)-.5);
        float roundEdge=.901+.064*cos(25.13*(y-.12))+.02*y-.043*tooth;
        float width=max(fwidth(x),.025);
        if(x>roundEdge)discard;
        float mid=1.-smoothstep(.018,.029+width,x);
        float rib=abs(fract(5.6*y-.84*x+.05*sin(x*5.)+.1*leaf.x)-.5);
        float vein=1.-smoothstep(.0,.026+width,rib);
        vec3 felt=mix(diffuseColor.rgb,vec3(.35,.37,.24),gl_FrontFacing?.0:.49);
        float edge=smoothstep(roundEdge-.097,roundEdge,x);
        diffuseColor.rgb=mix(felt,vec3(.31,.31,.132),.39*mid+.12*vein+.17*edge);
      }else if(vPaperAxis.z>.01){
        vec2 uvP=vPaperAxis.xy;
        vec3 raw=texture2D(uYoungBark,uvP).rgb;
        vec2 fineUV=uvP*vec2(3.3,2.8)+vec2(.034*sin(uvP.y*12.),.251);
        vec3 chip=texture2D(uYoungBark,fineUV).rgb;
        float edge=chip.g-texture2D(uYoungBark,fineUV+vec2(.005,.0002)).g;
        vec3 grain=mix(raw,chip,.41)*clamp(1.+edge*2.6,.44,1.53);
        vec3 pigment=diffuseColor.rgb;
        if(vPaperAxis.z>1.5){
          diffuseColor.rgb=pigment*clamp(.38+4.6*grain.g,.28,1.97);
        }else{
          vec3 moss=texture2D(uYoungMoss,uvP*vec2(1.62,5.8)).rgb;
          float coat=smoothstep(.48,.97,vPaperAxis.z+(moss.g-.14)*1.36);
          vec3 warm=grain*vec3(1.35,.97,.81)*clamp(.49+pigment*2.8,.43,1.66);
          diffuseColor.rgb=mix(mix(pigment,warm,.83),moss*vec3(1.07,1.04,.85),coat);
        }
      }`);
  };
  material.needsUpdate=true;
  return material;
}
