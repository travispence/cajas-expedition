import * as T from '../../vendor/three.module.js';
import { freezeStatic } from '../alpine-light.js';
import { plantWind } from '../landscape-weather.js';
import { hollowAt } from './wetlands.js';

// Low, moss-covered peat mounds around the wettest depressions. This is
// generic turf. Botanical records and the detailed Plantago rosettes remain
// the responsibility of the existing flora collection.
function tuft() {
  const vertex=[],rgb=[],faces=[],sides=13,sites=[];
  function crown(cx,cz,sx,sz,h,turn) {
    const center=vertex.length/3;
    vertex.push(cx,h,cz);rgb.push(.94,1,.74);
    for(let j=0;j<4;j++){
      const r=[.45,.78,.95,1][j],rise=[.92,.68,.33,-.52][j];
      const base=vertex.length/3;
      for(let k=0;k<sides;k++){
        const a=k*2*Math.PI/sides+turn;
        const lobes=.13*Math.sin(3*a+cx*11)+.072*Math.cos(5*a-turn)+.043*Math.sin(7*a);
        const b=r*(1+lobes);
        vertex.push(cx+sx*b*Math.cos(a),h*(rise+.28*lobes),cz+sz*b*Math.sin(a));
        const v=(1.04+.71*lobes)*[.94,.77,.49,.14][j];
        rgb.push(v,v*(1.03-.22*r*r),v*.72);
        const n=base+k,m=base+(k+1)%sides;
        if(j<2 && (cx===0 || (k+3*j)%2))sites.push({index:n,a,span:sx});
        if(j)faces.push(n-sides,m,n,n-sides,m-sides,m);
        else faces.push(center,m,n);
      }
    }
  }
  crown(0,0,1,.71,1,.35);
  crown(.67,.32,.52,.43,.73,.82);
  crown(-.55,-.45,.43,.36,.58,2.41);
  // Pairs of narrow shoots emerge from actual points on all three
  // lobes. The compact mat stays planted. Only the free ends give.
  const flex=Array(vertex.length/3).fill(0);
  for(const {index,a,span} of sites){
    const x=vertex[3*index],y=vertex[3*index+1],z=vertex[3*index+2];
    const seed=.5+.5*Math.sin(4.37*index);
    for(let i=0;i<2;i++){
      const tilt=a+seed*1.8+i*2.17,dx=Math.cos(tilt),dz=Math.sin(tilt);
      const w=.017*span,h=span*(.086+.137*seed)*(i?.69:1);
      const j=vertex.length/3;
      vertex.push(x-w*dz,y-.048,z+w*dx, x+w*dz,y-.048,z-w*dx, x+.47*h*dx,y+h,z+.47*h*dz);
      rgb.push(.49,.54,.19,.61,.74,.21,1.19+.46*seed,1.38,.51);
      faces.push(j,j+1,j+2);
      flex.push(0,0,Math.round(h*830));
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('shoot',new T.Uint8BufferAttribute(flex,1,true));
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertex,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

const spacing=1.04, margin=5, maxRadius=21;
const capacity=Math.ceil(Math.PI*((maxRadius+margin)/spacing+Math.SQRT2)**2);
export function mireTurf({wetlands,mats,plots,light,parent,quality,noise,hash,ground,suitable,turf,tread,views,wind}) {
  const grid=plots('Peat hummocks',spacing,80,(x,z,i,rank)=>{
    const mat=mats?.at(x,z)??0;
    if((wetlands.field[i]<57 && mat<.34) || !suitable(x,z,i))return;
    const amount=Math.max(mat,wetlands.at(x,z));
    if(amount<.34)return;
    const hollow=hollowAt(x,z,noise),wet=amount*(.63+.73*hollow);
    if(wet>.991 || wet<.31)return;
    const clump=noise(x*.142,z*.21),lush=noise(x*.57+37,z*.64);
    const mass=.54*clump+.32*lush+.14*(1-hollow);
    if(rank>Math.max(0,mass-.21)*1.86*amount)return;
    const y=ground(x,z),dx=(ground(x+.42,z)-y)/.42,dz=(ground(x,z+.42)-y)/.42;
    if(dx*dx+dz*dz>.17**2)return;
    const seed=hash(Math.round(x*23)+829,Math.round(z*17));
    const radius=(.143+.52*mass*mass+.24*seed)*(.86+.23*lush);
    // Persistent small depressions around regular feeding scrapes. Only
    // the turf relief changes. Every shoot, root, cut and wetness value
    // remains at its original site as the camera moves away.
    const relief=tread?tread(x,z,radius):1;
    return {dx,dz,radius,h:radius*(.12+.27*lush+.08*rank)*relief,angle:seed*6.28,
      shade:.61+.51*seed+.14*mass,russet:clump>.71 || lush<.27,
      order:hash(Math.floor(x*13)+462,Math.floor(z*7)+179)};
  });
  const end={value:maxRadius};
  const material=new T.MeshLambertMaterial({vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uBogEnd=end;
    shader.uniforms.uMoss={value:turf};
    shader.uniforms.uBogFilm=wind?.wetness??{value:0};
    shader.uniforms.uGustTime=wind??{value:0};
    shader.uniforms.uWindGain=wind?.gain??{value:0};
    shader.uniforms.uShootMotion=wind?.motion??{value:0};
    shader.vertexShader=plantWind(shader,wind)+`
      uniform float uBogEnd,uGustTime,uShootMotion;
      attribute float shoot;
      varying vec2 vBogRoot;
    `+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float sink=smoothstep(.6*uBogEnd,uBogEnd,distance(root,cameraPosition));
      float wobble=sin(2.32*root.x+5.29*position.z+root.z*.94);
      transformed.xz*=1.+.123*wobble;
      transformed.y+=.098*wobble+.069*sin(root.z*1.41+position.x*11.4)-sink*1.51;
      vBogRoot=(instanceMatrix*vec4(transformed,1.)).xz;
      if(shoot>0. && uShootMotion>.5){
        float push=windGust(root.xz,uGustTime-.09);
        transformed.xz+=.042*shoot*bendInWind(root.xz,uGustTime,push);
        transformed.y-=shoot*.032*push;
      }
    `);
    shader.fragmentShader='uniform sampler2D uMoss; uniform float uBogFilm; varying vec2 vBogRoot;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      vec4 fleck=texture2D(uMoss,vBogRoot*.49);
      vec4 fuzz=texture2D(uMoss,mat2(1.32,.86,-.86,1.32)*vBogRoot+.037*fleck.r);
      vec4 tips=texture2D(uMoss,vBogRoot*4.6+.027*fuzz.y);
      float heads=smoothstep(.22,.59,.3*fleck.a+.41*fuzz.a+.29*tips.a);
      float dye=smoothstep(.116,.271,.61*fleck.g+.39*fuzz.r);
      diffuseColor.rgb*=mix(vec3(.49,.71,.52),vec3(1.36,1.17,.75),dye);
      diffuseColor.rgb*=.63+.72*heads+.65*tips.g;
      diffuseColor.rgb*=1.-(.34-.21*heads)*uBogFilm;
      diffuseColor.rgb+=vec3(.26,.19,.077)*smoothstep(.43,.76,tips.a)*vColor.g;
      diffuseColor.rgb+=vec3(.15,.23,.24)*uBogFilm*smoothstep(.62,.84,fuzz.a)*heads;
    `);
  };
  const mesh=freezeStatic(new T.InstancedMesh(tuft(),light(material,{ground:true}),capacity));
  mesh.name='Peat hummocks';
  mesh.userData.vegetationLayer='shore';
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  mesh.count=0;
  mesh.visible=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // The wet margin is a full disk for contacts, shade and regrowth.
  // A narrow portrait used to submit all of it, even behind the lens.
  // Only the displayed buffer is culled. Do not reapply the seeded
  // shore density here or clip by the sink radius on a sloping bank.
  const display=views?.add(mesh,{travel:.67,optical:true})??mesh;
  display.userData.vegetationLayer='shore';
  if(views){
    // Three overlapping lobes with wobble extend less than 1.82
    // radii horizontally. A fully settled tuft can dip 2.4 heights
    // plus a ground slope of .17. Keep extra room for both.
    display.geometry.boundingSphere=new T.Sphere(new T.Vector3(),2.73);
  }
  parent.add(display);
  const focus=new T.Vector3(Infinity,0,0),basis=new T.Matrix4(),color=new T.Color();
  let last=-1;
  function update(eye,height) {
    const share=quality.share.shore;
    const radius=quality.simple?10:Math.min(maxRadius,18*quality.lod);
    const active=share>0 && height<radius+2;
    if(!active){
      const changed=mesh.visible;
      mesh.visible=false;
      focus.x=Infinity;
      return changed;
    }
    if(last===share && end.value===radius && (eye.x-focus.x)**2+(eye.z-focus.z)**2<16)return false;
    last=share;
    end.value=radius;
    focus.copy(eye);
    const hadRoots=mesh.visible;
    mesh.count=0;
    grid.visit(eye.x,eye.z,radius+margin,p=>{
      if(p.order>=share)return;
      const {x,y,z,angle,radius:r,dx,dz,h}=p;
      const c=Math.cos(angle)*r,s=Math.sin(angle)*r;
      basis.set(c,0,s,x,dx*c-dz*s,h,dx*s+dz*c,y-.014,-s,0,c,z,0,0,0,1);
      mesh.setMatrixAt(mesh.count,basis);
      color.setHex(p.russet?0x898036:0x738534).multiplyScalar(p.shade);
      mesh.setColorAt(mesh.count++,color);
    });
    mesh.visible=mesh.count>0;
    if(mesh.visible)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,mesh.count*attr.itemSize);
      attr.needsUpdate=true;
    }
    // A dry-to-dry crossing has no peat contact to restore or remove.
    // Do not invalidate the entire forest floor every four metres.
    return hadRoots || mesh.visible;
  }
  function roots(mark) {
    if(!mesh.visible)return;
    const data=mesh.instanceMatrix.array;
    for(let i=0;i<mesh.count*16;i+=16){
      const d2=(data[i+12]-focus.x)**2+(data[i+14]-focus.z)**2;
      const shade=Math.max(0,Math.min(.88,2.42*(1-d2/end.value**2)));
      if(shade>0)mark(data[i+12],data[i+14],Math.hypot(data[i],data[i+2])*1.59,shade);
    }
  }
  return {grid,mesh,display,update,roots};
}
