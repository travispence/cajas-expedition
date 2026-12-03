import * as T from '../vendor/three.module.js';
import {loadFieldProps, seatRock, colonyMatrices} from '../js/field-props.js';
import {loadPolylepis} from '../js/polylepis.js';
import {mineralGrain} from '../js/mineral-grain.js';
import {sediment} from '../js/rock-habitat.js';
import {makeLandscape, crestX, smooth} from './landscape.js';

function meshGrid(scene, cols,rows,point,material,skip) {
  const pos=[],uv=[],color=[],idx=[];
  for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
    const [x,y,z,c]=point(i/cols,j/rows);
    pos.push(x,y,z); uv.push(.5+x/3600,.5-z/3600); if(c) color.push(c.r,c.g,c.b);
    if(i===cols || j===rows || skip?.(x,z)) continue;
    const k=j*(cols+1)+i;
    idx.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(color.length) geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);
  scene.add(mesh);return mesh;
}

export async function buildScene(canvas) {
  const [data,props,aerial,meadowPhoto,bedPhoto,trees]=await Promise.all([
    fetch('./terrain.json').then(r=>{if(!r.ok) throw Error('Terrain unavailable');return r.json();}),
    loadFieldProps(false),...['valley','erratic','streambed'].map(name=>new T.TextureLoader().loadAsync('./'+name+'.webp')),loadPolylepis()]);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  aerial.colorSpace=T.SRGBColorSpace;aerial.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(53,1,.012,3900);
  scene.background=new T.Color(0xc9d9dd);scene.fog=new T.FogExp2(0xc9d9dd,.00055);
  scene.add(new T.HemisphereLight(0xfff5df,0x969c7b,1.48));
  const sun=new T.DirectionalLight(0xffefd3,1.55);sun.position.set(-160,210,30);scene.add(sun);
  const {height,dem,channel,barRows,barPoint}=makeLandscape(data);
  let seed=13612;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const groundMaterial=new T.MeshLambertMaterial({map:aerial});
  // Sample small, unoccupied patches of the supplied grass and bed photographs
  // at metre scale. Mirror the patches and blend two bearings to break repetition.
  function closeTexture(material,photo,window,scale,amount) {
    photo.colorSpace=T.SRGBColorSpace;photo.anisotropy=aerial.anisotropy;
    material.onBeforeCompile=shader=>{
      shader.uniforms.detailPhoto={value:photo};
      shader.uniforms.detailWindow={value:new T.Vector4(...window)};
      shader.uniforms.detailScale={value:scale};
      shader.uniforms.detailMix={value:amount};
      shader.vertexShader='varying vec2 surfaceMetres;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n surfaceMetres=position.xz;');
      shader.fragmentShader=`varying vec2 surfaceMetres; uniform sampler2D detailPhoto;
        uniform vec4 detailWindow; uniform float detailScale,detailMix;
        vec3 sampleDetail(vec2 p){return texture2D(detailPhoto,detailWindow.xy+abs(fract(p*.5)*2.-1.)*detailWindow.zw).rgb;}
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 q=surfaceMetres*detailScale;
          vec3 detail=mix(sampleDetail(q),sampleDetail(mat2(.84,.54,-.54,.84)*q*.83+12.),.32);
          float detailFade=1.-smoothstep(25.,115.,length(cameraPosition.xz-surfaceMetres));
          diffuseColor.rgb=mix(diffuseColor.rgb,(detail*.79+diffuseColor.rgb*.21),detailFade*detailMix);
        `);
    };
  }
  closeTexture(groundMaterial,meadowPhoto,[.10,.06,.19,.18],1.25,.83);
  function terrain(x,z){return [x,height(x,z),z];}
  const inside=(x,z)=>x>=-375 && x<225 && z>=0 && z<125;
  meshGrid(scene,144,144,(u,v)=>terrain(-1800+3600*u,-1800+3600*v),groundMaterial,inside);
  meshGrid(scene,300,125,(u,v)=>terrain(-375+600*u,125*v),groundMaterial,
    (x,z)=>x>=-191 && x<-125 && z>=35 && z<100);
  meshGrid(scene,165,130,(u,v)=>terrain(-191+66*u,35+65*v),groundMaterial);
  // Resolve the actual ribbon separately from the wet bed. Each row uses its
  // source centreline elevation; the underlying walking mesh uses the same cut.
  const edgeMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  edgeMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 streamMetres;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n streamMetres=position.xz;');
    shader.fragmentShader='varying vec2 streamMetres;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float ripple=sin(streamMetres.x*7.+sin(streamMetres.y*3.7)*1.2+streamMetres.y*19.);
      float wave=sin(streamMetres.y*6.-streamMetres.x*3.+sin(streamMetres.x*1.4));
      float fade=1.-smoothstep(.08,.50,length(fwidth(streamMetres)));
      diffuseColor.rgb+=fade*(.011*wave+.055*pow(max(0.,ripple*wave),5.))*vec3(.86,1.,1.13);
    `);
  };
  const water=[0x75837a,0x364d49,0x344946,0x75837a].map(t=>new T.Color(t));
  meshGrid(scene,3,data.bend.length-1,(u,v)=>{
    const i=Math.round(v*(data.bend.length-1)),[x,z]=data.bend[i];
    const [ax,az]=data.bend[Math.max(i-1,0)], [bx,bz]=data.bend[Math.min(i+1,data.bend.length-1)];
    const len=Math.hypot(bx-ax,bz-az),w=(u*2-1)*(2.55+.32*Math.sin(x*.07+z*.10));
    return [x+(bz-az)/len*w,dem(x,z)-.33+.018,z-(bx-ax)/len*w,water[Math.round(u*3)]];
  },edgeMaterial);
  const gravelMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  closeTexture(gravelMaterial,bedPhoto,[.018,.16,.27,.18],3.15,.57);
  const damp=new T.Color(0x615e50),dry=new T.Color(0xb8ac98);
  meshGrid(scene,16,72,(u,v)=>{
    const row=v*(barRows.length-1),i=Math.min(Math.floor(row),barRows.length-2);
    const [x,z]=barPoint(i,row-i,u), grit=.92+.13*random();
    return [x,height(x,z)+.034,z,damp.clone().lerp(dry,smooth(u*1.6)).multiplyScalar(grit)];
  },gravelMaterial);
  // Trees gather at the foot of the wooded slope visible in the references.
  // Keep the open meadow between the viewpoint and the erratics.
  const treeMatrices=[];
  for(let i=0;i<55;i++){
    const x=-590+random()*560,z=-105-random()*95, size=3+random()*5.8;
    const transform=new T.Object3D();
    transform.position.set(x,height(x,z)-.18,z);transform.rotation.y=random()*6.28;
    transform.scale.setScalar(size);transform.updateMatrix();treeMatrices.push(transform.matrix);
  }
  trees.forms[0].forEach((geometry,part)=>{
    const mesh=new T.InstancedMesh(geometry,part?trees.crown:trees.wood,treeMatrices.length);
    treeMatrices.forEach((matrix,i)=>{
      mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(part?0x8a9c77:0xafa48b));
    });
    scene.add(mesh);
  });
  const rockMat=mineralGrain(new T.MeshLambertMaterial({vertexColors:true}));
  const items=new Map();
  function stone(form,x,z,scale,angle,burial=0,light=1,stretch=1) {
    const geom=props[form], bounds=geom.boundingBox;
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),angle);
    const matrix=new T.Matrix4().compose(new T.Vector3(x,height(x,z),z),q,
      new T.Vector3(scale*stretch,scale,scale));
    seatRock(geom,matrix,height);
    matrix.elements[13]-=burial*scale*bounds.max.y;
    if(form==='cobble-far') matrix.elements[13]+=.034;
    if(!items.has(form)) items.set(form,[]);
    items.get(form).push({matrix,light});
    return matrix;
  }
  for(let k=0;k<174;k++) {
    const z=(random()-.5)*167, x=crestX(z)+(random()+random()-1)*27;
    if (channel(x,z).edge<8) continue;
    stone('moraine-far',x,z,.40+1.2*random()**2,random()*6,.20+.22*random(),.78+.25*random(),.85+.36*random());
  }
  for(let k=0;k<58;k++) {
    const x=-245+random()*185,z=-25+random()*139;
    if(channel(x,z).edge<12 || Math.hypot(x+160,z-64)<20) continue;
    stone('moraine-far',x,z,.25+.59*random(),random()*6,.18+.21*random(),.76+.28*random());
  }
  for(let k=0;k<1600;k++) {
    const i=Math.floor(random()*(barRows.length-1)), cross=random(),[x,z]=barPoint(i,random(),cross);
    const {diameter,burial,light}=sediment(cross,random());
    stone('cobble-far',x,z,diameter/(props['cobble-far'].boundingBox.max.x-props['cobble-far'].boundingBox.min.x),
      random()*6,burial,light,.72+.68*random());
  }
  const host=stone('moraine',-158.2,63.4,.93,1.68,.13);
  // Broken mineral faces and the moss seam have different grain and contrast.
  // Use luminance from the supplied boulder as detail while preserving its painted mask.
  const heroMaterial=mineralGrain(new T.MeshLambertMaterial({vertexColors:true}));
  const applyGrain=heroMaterial.onBeforeCompile;
  heroMaterial.onBeforeCompile=function(shader,renderer){
    applyGrain.call(this,shader,renderer);shader.uniforms.boulderPhoto={value:meadowPhoto};
    shader.vertexShader='attribute vec2 _moss_joint; varying vec2 mossJoint;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n mossJoint=_moss_joint;');
    shader.fragmentShader=`varying vec2 mossJoint; uniform sampler2D boulderPhoto;
      float chipAt(vec2 uv) {
        vec2 tile=abs(fract(uv*.5)*2.-1.);
        return dot(texture2D(boulderPhoto,vec2(.705,.262)+tile*vec2(.213,.223)).rgb,vec3(.24,.66,.1));
      }
      `+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=vMineralPoint*1.75;
        vec3 axis=pow(abs(normalize(cross(dFdx(p),dFdy(p)))),vec3(4.));
        axis/=max(.001,dot(axis,vec3(1.)));
        float chip=dot(axis,vec3(chipAt(p.yz),chipAt(p.zx+.43),chipAt(p.xy+.71)));
        diffuseColor.rgb*=mix(clamp(.49+chip*2.65,.49,1.70),.85+chip*.85,mossJoint.x);
        diffuseColor.rgb*=1.-.16*mossJoint.y;
      `);
  };
  for(const [form,entries] of items) {
    const mesh=new T.InstancedMesh(props[form],form==='moraine'?heroMaterial:rockMat,entries.length);
    entries.forEach(({matrix,light},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(light,light,light));});
    if(form==='moraine') {mesh.receiveShadow=true;mesh.castShadow=true;}
    scene.add(mesh);
  }
  const roots=colonyMatrices(props.moraine,host,false);
  if(!roots.length) throw Error('No moss contact on field boulder');
  for(const matrix of roots) {
    const mesh=new T.Mesh(props['tan-puffballs'],rockMat);
    mesh.matrixAutoUpdate=false;mesh.matrix.copy(matrix);mesh.castShadow=true;scene.add(mesh);
  }
  // Short grasses colonise the higher bank. Leave the wet apron and the
  // meadow's open view of the channel clear, as in the field photographs.
  const blades=[],colors=[];
  for(let k=0;k<26000;k++) {
    const x=-248+random()*173,z=21+random()*111;
    const e=channel(x,z).edge;
    if(e<6.3 || Math.hypot(x+158.2,z-63.4)<1.2 || (e<8 && x>-180 && x<-142 && z<60)) continue;
    const y=height(x,z), hue=random(), h=(.055+.18*random())*(e<9?1.8:1);
    const c=new T.Color().lerpColors(new T.Color(0x577438),new T.Color(0xb7ad6d),hue);
    for(let b=0;b<4;b++) {
      const a=random()*6.28, dx=Math.cos(a),dz=Math.sin(a),w=.012+.011*random();
      blades.push(x-w*dx,y,z-w*dz,x+w*dx,y,z+w*dz,x-dz*h*.62,y+h,z+dx*h*.62);
      colors.push(c.r*.61,c.g*.61,c.b*.61,c.r*.63,c.g*.63,c.b*.63,c.r,c.g,c.b);
    }
  }
  const grass=new T.BufferGeometry();
  grass.setAttribute('position',new T.Float32BufferAttribute(blades,3));grass.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  scene.add(new T.Mesh(grass,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));

  const root=new T.Vector3().setFromMatrixPosition(roots[0]);
  // A small shadow frustum resolves contact under centimetre-scale fruiting bodies.
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  sun.castShadow=true;sun.position.copy(root).add(new T.Vector3(-4,6,3));
  sun.target.position.copy(root);scene.add(sun.target);
  Object.assign(sun.shadow.camera,{left:-2,right:2,bottom:-2,top:2,near:.4,far:14});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00025;sun.shadow.normalBias=.0005;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const normal=new T.Vector3(0,1,0).transformDirection(roots[0]);
  const outward=new T.Vector3(root.x-host.elements[12],0,root.z-host.elements[14]).normalize();
  const macro=root.clone().addScaledVector(outward,.82).addScaledVector(normal,.18);
  macro.y+=.28;
  const vec=(x,z,eye=1.62)=>new T.Vector3(x,height(x,z)+eye,z);
  const start=vec(-85,188),bar=vec(-155.7,52.7,1.27);
  const path=[start,vec(-107,161),vec(-134,129),vec(-155,109),vec(-161,76),bar,
    vec(-159.8,59.8,1.18),macro];
  const lengths=[0];
  path.slice(1).forEach((p,i)=>lengths.push(lengths[i]+Math.hypot(p.x-path[i].x,p.z-path[i].z)));
  const stops=[0,lengths[5],lengths.at(-1)];
  const crestTarget=vec(crestX(0),0,1),barTarget=vec(-163.8,46.9,.10);
  function render(distance) {
    let i=0;while(i+2<path.length && distance>lengths[i+1]) i++;
    const t=Math.max(0,Math.min(1,(distance-lengths[i])/(lengths[i+1]-lengths[i])));
    camera.position.lerpVectors(path[i],path[i+1],t);
    // Preserve a ground-relative eye height through every interpolated position.
    camera.position.y+=height(camera.position.x,camera.position.z)-
      ((1-t)*height(path[i].x,path[i].z)+t*height(path[i+1].x,path[i+1].z));
    const look=crestTarget.clone().lerp(barTarget,smooth((distance-25)/(stops[1]-25)));
    look.lerp(root,smooth((distance-stops[1])/(stops[2]-stops[1])));
    camera.lookAt(look);camera.fov=53-9*smooth((distance-stops[1])/(stops[2]-stops[1]));
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(camera.aspect!==w/h || canvas.width!==Math.floor(w*renderer.getPixelRatio()) || canvas.height!==Math.floor(h*renderer.getPixelRatio())) renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);
  }
  return {stops,render};
}
