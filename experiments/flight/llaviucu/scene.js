import * as T from '../vendor/three.module.js';
import {loadFieldProps, seatRock, colonyContacts, colonyMatrices} from '../js/field-props.js';
import {makeSky} from '../js/world.js';
import {loadPolylepis} from '../js/polylepis.js';
import {addForest,tread,pathDistance,forestSurface,seamGrowth} from './forest.js';
import {mineralGrain} from '../js/mineral-grain.js';
import {sediment} from '../js/rock-habitat.js';
import {makeLandscape, crestX, smooth, terrainPatch} from './landscape.js';

// Focus through the virtual field lens. Only distant fragments soften.
// A nearer feather, frond or branch must never bleed into the background.
function fieldLens(renderer,camera){
  const depth=new T.DepthTexture(1,1);
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:depth,colorSpace:T.SRGBColorSpace});
  const uniforms={
    view:{value:target.texture},depthMap:{value:depth},
    radius:{value:new T.Vector2()},farEdge:{value:1},
  };
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){ p=uv;gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:`varying vec2 p;
      uniform sampler2D view,depthMap;
      uniform vec2 radius;
      uniform float farEdge;
      void main(){
        float depth=texture2D(depthMap,p).x;
        float blur=smoothstep(farEdge,1.,depth);
        vec3 color=texture2D(view,p).rgb;
        float weight=1.;
        if(blur>.01){
          float turn=6.283*fract(dot(gl_FragCoord.xy,vec2(.72,.31)));
          for(int i=0;i<18;i++){
            vec2 q=p+radius*blur*sqrt((float(i)+.5)/18.)*vec2(cos(turn),sin(turn));
            float w=smoothstep(farEdge,1.,texture2D(depthMap,q).x);
            color+=texture2D(view,q).rgb*w;
            weight+=w;
            turn+=2.39996323;
          }
        }
        gl_FragColor=vec4(color/weight,1.);
        #include <colorspace_fragment>
      }`,
  }));
  plane.frustumCulled=false;
  const size=new T.Vector2();
  return (scene,focus,amount)=>{
    if(amount<.02){renderer.render(scene,camera);return;}
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    uniforms.radius.value.set(.011*size.y/size.x,.011).multiplyScalar(amount);
    uniforms.farEdge.value=1-camera.near/(focus*1.29);
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(plane,camera);
  };
}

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
  const [data,props,aerial,meadowPhoto,bedPhoto,timber]=await Promise.all([
    fetch('./terrain.json').then(r=>{if(!r.ok) throw Error('Terrain unavailable');return r.json();}),
    loadFieldProps(false),...['valley','erratic','streambed'].map(name=>new T.TextureLoader().loadAsync('./'+name+'.webp')),loadPolylepis()]);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  aerial.colorSpace=T.SRGBColorSpace;aerial.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(53,1,.045,3900);
  const draw=fieldLens(renderer,camera);
  const sky=makeSky();
  sky.mesh.scale.setScalar(.06);
  scene.add(sky.mesh);
  scene.background=new T.Color(0xc9d9dd);scene.fog=new T.FogExp2(0xc9d9dd,.00084);
  scene.add(new T.HemisphereLight(0xfff5df,0x969c7b,1.48));
  const sun=new T.DirectionalLight(0xffefd3,1.55);sun.position.set(-160,210,30);scene.add(sun);
  const terrainData=makeLandscape(data);
  const {height,dem,channel,barRows,barPoint}=terrainData;
  let seed=13612;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const groundMaterial=new T.MeshLambertMaterial({map:aerial});
  // Sample small, unoccupied patches of the supplied grass and bed photographs
  // at metre scale. Mirror the patches and blend two bearings to break repetition.
  function closeTexture(material,photo,window,scale,amount) {
    photo.colorSpace=T.SRGBColorSpace;photo.anisotropy=aerial.anisotropy;
    material.onBeforeCompile=shader=>{
      const ground=material===groundMaterial;
      if(ground)shader.uniforms.litterShade={value:shade};
      shader.uniforms.detailPhoto={value:photo};
      shader.uniforms.detailWindow={value:new T.Vector4(...window)};
      shader.uniforms.detailScale={value:scale};
      shader.uniforms.detailMix={value:amount};
      shader.vertexShader='attribute float bankEdge; varying float edge; varying vec2 surfaceMetres;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n surfaceMetres=position.xz;edge=bankEdge;');
      shader.fragmentShader=`varying vec2 surfaceMetres; uniform sampler2D detailPhoto;
        varying float edge;
        uniform vec4 detailWindow; uniform float detailScale,detailMix;
        ${ground?forestSurface:''}
        vec3 sampleDetail(vec2 p){return texture2D(detailPhoto,detailWindow.xy+abs(fract(p*.5)*2.-1.)*detailWindow.zw).rgb;}
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 q=surfaceMetres*detailScale;
          vec3 detail=mix(sampleDetail(q),sampleDetail(mat2(.84,.54,-.54,.84)*q*.83+12.),.32);
          float detailFade=1.-smoothstep(25.,115.,length(cameraPosition.xz-surfaceMetres));
          diffuseColor.rgb=mix(diffuseColor.rgb,(detail*.79+diffuseColor.rgb*.21),detailFade*detailMix);
          ${ground?`
            diffuseColor.rgb=tintFloor(diffuseColor.rgb,surfaceMetres,length(cameraPosition.xz-surfaceMetres));
            float wet=1.-smoothstep(.08,1.12,edge+.47*(fleck(surfaceMetres*3.3)-.5));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.047,.039,.027)+.15*detail,wet);
          `:`
            // Feather the irregular landward end into the first short tufts.
            float soil=smoothstep(.71,1.08,edge+dot(detail,vec3(.21)));
            diffuseColor.rgb*=1.-.36*soil;
            diffuseColor.a*=1.-soil;
          `}
        `);
    };
  }
  closeTexture(groundMaterial,meadowPhoto,[.10,.06,.19,.18],1.25,.83);
  const patches=[
    terrainPatch(height,[-1800,-1800,1800,1800],[25,25]),
    terrainPatch(height,[-375,-100,225,225],[2.5,1.25],[25,25]),
    terrainPatch(height,[-192.5,35,-125,100],[.5,.25],[2.5,1.25]),
  ];
  patches.forEach(({cols,rows,point},i)=>{
    const mesh=meshGrid(scene,cols,rows,point,groundMaterial,patches[i+1]?.inside);
    const positions=mesh.geometry.attributes.position;
    const edge=new Float32Array(positions.count).fill(10);
    for(let k=0;k<edge.length;k++){
      const x=positions.getX(k),z=positions.getZ(k);
      if(x>-351&&x<205&&z>-10&&z<120)edge[k]=channel(x,z).edge;
    }
    mesh.geometry.setAttribute('bankEdge',new T.BufferAttribute(edge,1));
    mesh.receiveShadow=i>0;
  });
  // Resolve the actual ribbon separately from the wet bed. Each row uses its
  // source centreline elevation; the underlying walking mesh uses the same cut.
  const edgeMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  edgeMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 streamMetres;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n streamMetres=position;');
    shader.fragmentShader='varying vec3 streamMetres;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=streamMetres.xz;
      p+=vec2(sin(p.y*3.1+p.x*.8),cos(p.x*1.7-p.y*.7))*.15;
      float ripple=sin(p.x*7.+sin(p.y*3.7)*1.2+p.y*19.);
      float wave=sin(p.y*6.-p.x*3.+sin(p.x*1.4));
      float broken=sin(p.x*24.+p.y*31.+3.*wave)*sin(p.x*16.+p.y*49.+2.*ripple);
      float fade=1.-smoothstep(.08,.50,length(fwidth(p)));
      float glitter=pow(max(0.,.46*wave*ripple+.68*broken),5.);
      float fresnel=pow(1.-abs(normalize(cameraPosition-streamMetres).y),4.);
      vec3 sky=vec3(.25,.31,.34)*(.44+.23*wave+.2*broken);
      diffuseColor.rgb=mix(diffuseColor.rgb,sky,.23*fresnel*fade);
      diffuseColor.rgb+=fade*(.009*wave+.008*broken+.14*glitter)*vec3(.86,1.,1.13);
    `);
  };
  const water=[0x494434,0x5f6350,0x3e514b,0x364a46,0x3c534e,0x565946,0x4d4939].map(t=>new T.Color(t));
  const course=new T.CatmullRomCurve3(data.bend.map(([x,z])=>new T.Vector3(x,0,z)));
  meshGrid(scene,6,(data.bend.length-1)*10,(u,v)=>{
    const {x,z}=course.getPoint(v),tangent=course.getTangent(v);
    const w=(u*2-1)*(2.55+.32*Math.sin(x*.07+z*.10)+.12*Math.sin(1.1*x+.72*z));
    return [x+tangent.z*w,dem(x,z)-.33+.018,z-tangent.x*w,water[Math.round(u*6)]];
  },edgeMaterial);
  const gravelMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,alphaTest:.17,alphaToCoverage:true});
  closeTexture(gravelMaterial,bedPhoto,[.018,.16,.27,.18],3.15,.57);
  const damp=new T.Color(0x615e50),dry=new T.Color(0xb8ac98);
  const barMesh=meshGrid(scene,16,72,(u,v)=>{
    const row=v*(barRows.length-1),i=Math.min(Math.floor(row),barRows.length-2);
    const [x,z]=barPoint(i,row-i,u), grit=.92+.13*random();
    return [x,height(x,z)+.034,z,damp.clone().lerp(dry,smooth(u*1.6)).multiplyScalar(grit)];
  },gravelMaterial);
  const barEdge=Float32Array.from({length:barMesh.geometry.attributes.position.count},(_,i)=>(i%17)/16);
  barMesh.geometry.setAttribute('bankEdge',new T.BufferAttribute(barEdge,1));
  const {tank,lookout,scan,shade}=addForest(scene,terrainData,timber);
  // Keep the existing erratic field stable when changing the forest.
  for(let i=0;i<55*4;i++)random();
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
        float mat=smoothstep(.49,.86,mossJoint.x+.24*grit(p*15.))*smoothstep(.03,.15,mossJoint.y);
        vec3 mossColor=mix(vec3(.035,.054,.008),vec3(.124,.149,.027),.52+grit(p*57.));
        diffuseColor.rgb=mix(diffuseColor.rgb,mossColor,.69*mat)*(1.-.19*mossJoint.y);
      `);
  };
  for(const [form,entries] of items) {
    const mesh=new T.InstancedMesh(props[form],form==='moraine'?heroMaterial:rockMat,entries.length);
    entries.forEach(({matrix,light},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(light,light,light));});
    if(form==='moraine') {mesh.receiveShadow=true;mesh.castShadow=true;}
    scene.add(mesh);
  }
  const contacts=colonyContacts(props.moraine,false);
  const roots=colonyMatrices(props.moraine,host,false,contacts);
  if(!roots.length) throw Error('No moss contact on field boulder');
  const mossMat=new T.Mesh(seamGrowth(props.moraine,contacts[0].point),
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  mossMat.matrixAutoUpdate=false;mossMat.matrix.copy(host);
  mossMat.receiveShadow=true;scene.add(mossMat);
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
    if(e<6.3 || Math.hypot(x+158.2,z-63.4)<1.2 || (e<8 && x>-180 && x<-142 && z<60) || pathDistance(x,z)<.79) continue;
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
  const bar=vec(-155.7,52.7,1.27);
  const path=[...tread.map(([x,z])=>vec(x,z)),bar,
    vec(-159.8,59.8,1.18),macro];
  const lengths=[0];
  path.slice(1).forEach((p,i)=>lengths.push(lengths[i]+Math.hypot(p.x-path[i].x,p.z-path[i].z)));
  const stops=[0,lengths[1],lengths[2],lengths[3],lengths.at(-3),lengths.at(-1)];
  const [,jay,bromeliad,moraine,gravel,moss]=stops;
  const entry=vec(-84.6,203.4,1.33);
  let forestLight=false;
  function shadowForForest(inForest){
    if(forestLight===inForest)return;
    forestLight=inForest;
    const origin=inForest?vec(-83,198,2):root,span=inForest?24:2;
    sun.position.copy(origin).addScaledVector(new T.Vector3(-4,6,3),inForest?6:1);
    sun.target.position.copy(origin);
    Object.assign(sun.shadow.camera,{left:-span,right:span,bottom:-span,top:span,far:inForest?100:14});
    sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=inForest?.023:.0005;
    renderer.shadowMap.needsUpdate=true;
  }
  const crestTarget=vec(crestX(0),0,1),barTarget=vec(-163.8,46.9,.10);
  function render(distance,yaw=0,pitch=0,seconds=0) {
    let i=0;while(i+2<path.length && distance>lengths[i+1]) i++;
    const t=Math.max(0,Math.min(1,(distance-lengths[i])/(lengths[i+1]-lengths[i])));
    camera.position.lerpVectors(path[i],path[i+1],t);
    // Preserve a ground-relative eye height through every interpolated position.
    camera.position.y+=height(camera.position.x,camera.position.z)-
      ((1-t)*height(path[i].x,path[i].z)+t*height(path[i+1].x,path[i+1].z));
    const macroWeight=smooth((distance-gravel)/(moss-gravel));
    const look=crestTarget.clone().lerp(barTarget,smooth((distance-moraine-25)/(gravel-moraine-25)));
    const focusJay=1-smooth(Math.abs(distance-jay)/(distance<jay?4.7:2.2));
    if(distance<moraine){
      const enter=smooth((distance-jay)/(bromeliad-jay));
      const leave=smooth((distance-bromeliad)/(moraine-bromeliad));
      const ahead=entry.clone().addScaledVector(camera.position.clone().sub(path[0]),1);
      ahead.lerp(tank,enter);
      const direction=look.clone().sub(camera.position).normalize();
      const toBird=lookout.clone().sub(camera.position).normalize();
      const aim=distance<=jay?focusJay:1-smooth((distance-jay-1.08)/1.94);
      look.copy(ahead.sub(camera.position).normalize().lerp(direction,leave).lerp(toBird,aim)).add(camera.position);
    }
    look.lerp(root,macroWeight);
    camera.lookAt(look);camera.rotateOnWorldAxis(new T.Vector3(0,1,0),yaw);camera.rotateX(pitch);
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const narrow=1-smooth((w/h-.46)/.54);
    const nearTank=1-smooth(Math.abs(distance-bromeliad)/3.1);
    const wide=53+(9+28*narrow)*(1-smooth(distance/bromeliad))-9*macroWeight+nearTank*(23*narrow-6);
    // On short landscape screens the controls occupy the left column.
    // Keep the view centred in the remaining area as the phone rotates.
    const column=w>=566 && h<=620 && w/h>=1.2?Math.min(324,Math.max(254,.36*w))+16:0;
    const lens=2*Math.atan(.128/Math.min(1,(w-column)/h))*180/Math.PI;
    camera.fov=wide+(lens-wide)*focusJay*focusJay;
    scan(seconds,camera.position.distanceTo(lookout),camera.fov,h);
    shadowForForest(distance<moraine+32);
    if(camera.aspect!==w/h || canvas.width!==Math.floor(w*renderer.getPixelRatio()) || canvas.height!==Math.floor(h*renderer.getPixelRatio())) renderer.setSize(w,h,false);
    sky.mesh.position.copy(camera.position);
    const close=Math.max(focusJay,nearTank);
    camera.setViewOffset(w,h,column?-column/2:-w*close*(1-narrow)*.064,h*(.11*narrow+.034*close),w,h);
    draw(scene,camera.position.distanceTo(focusJay>nearTank?lookout:tank),Math.max(focusJay,.67*nearTank));
  }
  return {stops,render};
}
