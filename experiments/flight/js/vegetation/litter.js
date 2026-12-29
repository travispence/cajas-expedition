import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshStandardMaterial} from '../../vendor/three.module.js';

// Ground at the scale of a rosette. Reuse the turf and gravel tile that
// every world already owns. Four powers of two span litter to fine pores.
// Work in metres from the eye plus the nearest periodic origin so adjacent
// pixels in a 7 cm flower study do not share a kilometre-scale coordinate.
export const herbLayerGLSL=`
  float woodlandDetail=smoothstep(.22,.86,cover.g);
  if(groundDistance<24. && (uMacroFlower.w>0.||(uDetail>.5&&(uWildlife.w>0.||woodlandDetail>0.)))){
    vec2 turfLocal=(-vViewPosition*mat3(viewMatrix)).xz+mod(cameraPosition.xz,8.);
    float pixel=max(length(dFdx(turfLocal)),length(dFdy(turfLocal)));
    float amount=(1.-smoothstep(.002,.011,pixel))*(1.-smoothstep(14.,24.,groundDistance));
    amount*=1.-smoothstep(.24,.82,exposure);
    if(uMacroFlower.w<=0. && uWildlife.w<=0.)amount*=.85*woodlandDetail;
    if(amount>.001) {
      vec2 matUv=vec2(turfLocal.x+.625*turfLocal.y,turfLocal.y-.625*turfLocal.x);
      vec4 mat=texture2D(uTurf,matUv);
      vec4 veins=texture2D(uTurf,turfLocal*vec2(4.,-4.)+.31);
      vec4 ravel=texture2D(uStone,matUv*8.);
      vec2 du=vec2(.0026,0.);
      vec2 ridgeNormal=vec2(texture2D(uTurf,matUv+du).g,texture2D(uTurf,matUv+du.yx).g)-mat.gg;
      float dryCover=smoothstep(.14,.33,mat.g+.16*(veins.g-.14));
      float fibre=smoothstep(.078,.236,veins.g+.37*(ravel.r-.16));
      vec3 litter=mix(vec3(.044,.026,.014),vec3(.22,.16,.077),dryCover);
      float leaf=smoothstep(.175,.38,mat.g+.116*mat.a+.1*veins.a);
      vec3 sponge=mix(vec3(.054,.083,.022),vec3(.18,.227,.057),fibre);
      vec3 humus=mix(litter,sponge,leaf);
      humus*=.39+.62*fibre+2.42*max(.0,ravel.g-.085);
      humus=mix(humus,vec3(.4,.283,.126),.47*smoothstep(.238,.351,veins.g));
      ground=mix(ground,humus,.64*amount);
      grad.xz+=amount*clamp(ridgeNormal*3.,vec2(-.45),vec2(.45));
      if(uMacroFlower.w>0.){
        float r2=length(p-uMacroFlower.xz);
        ground*=1.-.40*(1.-smoothstep(.006,.15*uMacroFlower.w,r2))*amount;
      }
    }
  }
`;

// The forest floor still sees diffuse sky through gaps. Recover a little
// bounced light at dawn where terrain shadow, shelter, canopy and contact
// had all multiplied together. Leave exposed rock and sunlit paths alone.
export const woodFloorLightGLSL=`
      if(shade>.001 && cover.g>.14 && groundDistance<39.){
        float skyGap=smoothstep(.14,.81,cover.g)*(1.-smoothstep(.21,.72,exposure))
          *(1.-smoothstep(17.,39.,groundDistance))*smoothstep(-.06,.17,uWeatherSun.y);
        skyGap*=shade*smoothstep(.03,.62,uWeatherLight)*(1.-.4*canopyShade);
        vec3 fill=sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(.293,.221,.193);
        outgoingLight+=skyGap*max(fill-outgoingLight,vec3(0.));
      }
`;

// The mat is a decorative community. It carries no species IDs or rewards.
// All dimensions below are metres, with the brush rooted on the actual
// slope. The centre moves only when the selected organism itself changes.
const tau=Math.PI*2;
function localStream(x,z){
  let state=(Math.imul(Math.round(x*1000),747796405)^Math.imul(Math.round(z*1000),1597334677))>>>0;
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
}
export function rosetteFloor(x,y,z,sample,radius=.24){
  const positions=[],colours=[],indices=[],rgb=new Color();
  const roll=localStream(x,z);
  function add(a,b,c,ink,q){
    rgb.set(ink);
    positions.push(a,b,c);
    colours.push(q*rgb.r,q*rgb.g,q*rgb.b);
    return positions.length/3-1;
  }
  const mat=[0x5d7336,0x989544,0x6a712a,0x777638,0x829946,0x898747,0x544c26];
  let sprays=0,straws=0;
  const at=(u,v)=>sample(x+u,z+v)-y;
  const range=radius;
  // An irregular low centre, a narrow keel and a hint of translucency on
  // a bent tip. A dense patch hides the darkened feet of neighbouring stems.
  function scale(a,b,c,angle,size,colour,q){
    const dx=Math.cos(angle)*size,dz=Math.sin(angle)*size,side=.15+.12*roll();
    const foot=add(a,b-.0005,c,colour,.13);
    const upright=.37+.68*roll();
    const h=size*upright;
    add(a+dx*.41+dz*side,b+h*.7,c+dz*.41-dx*side,colour,.64*q);
    add(a+dx*.35,b+h*.91,c+dz*.35,colour,q*1.17);
    add(a+dx*.52-dz*side,b+h*.82,c+dz*.52+dx*side,colour,.95*q);
    add(a+dx,b+h,c+dz,colour,q*(1.04+.61*roll()));
    indices.push(foot,foot+1,foot+2,foot,foot+2,foot+3,foot+1,foot+4,foot+2,foot+2,foot+4,foot+3);
  }
  for(let i=0;i<135;i++){
    const a=tau*roll(),r=range*Math.sqrt(roll());
    const cu=r*Math.cos(a),cv=r*Math.sin(a);
    const shade=.55+.58*roll();
    const tone=mat[Math.floor(roll()*mat.length)];
    const mass=(.006+.014*roll())*(.5+.5*(1-r/range));
    const count=3+Math.floor(9*roll());
    for(let k=0;k<count;k++){
      const angle=k*2.4,spread=Math.sqrt(k/count)*mass;
      const u=cu+Math.cos(angle)*spread,v=cv+Math.sin(angle)*spread;
      const root=at(u,v);
      if(!Number.isFinite(root)||Math.abs(root)>range)continue;
      const h=(.0028+.0043*roll())*(1-.55*spread/mass)*(.68+.32*r/range);
      const phase=tau*roll();
      const leaves=4+Math.floor(4*roll());
      for(let j=0;j<leaves;j++){
        const turn=phase+j*2.4+.65*roll();
        scale(u,root+.0002,v,turn,h*(.61+.46*roll()),tone,shade);
      }
      sprays++;
    }
  }
  // Fine dead straw follows the local ground at several points. Its lifted
  // arch crosses another shoot without floating as a whole on a steep bank.
  for(let i=0;i<130;i++){
    const a=roll()*tau,r=Math.sqrt(roll())*range,u=r*Math.cos(a),v=r*Math.sin(a);
    const direction=a+(-1+roll()*2)*1.43;
    const dx=Math.cos(direction),dz=Math.sin(direction),bend=(roll()-.5)*.61;
    const length=.012+roll()**1.8*.066,half=.00018+.00064*roll(),lift=.001+roll()*.004;
    const colour=roll()>.65?0x71532d:roll()<.56?0xa38448:0xb4945a;
    let last;
    for(let j=0;j<=6;j++){
      const t=j/6,drift=bend*length*t*(1-t);
      const px=u+dx*length*t+dz*drift,pz=v+dz*length*t-dx*drift;
      const h=at(px,pz)+lift*4*t*(1-t)-.00035;
      if(!Number.isFinite(h)||Math.abs(h)>range)break;
      const w=half*(1-.56*t);
      const id=add(px-dz*w,h,pz+dx*w,colour,.54+.43*t);
      add(px+dz*w,h+w*.39,pz-dx*w,colour,.35+.40*t);
      if(j)indices.push(last,id,last+1,id,id+1,last+1);
      last=id;
    }
    if(last)straws++;
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('color',new Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData={sprays,straws,radius};
  return g;
}

export function herbLayer(parent,ground){
  let mesh,key;
  const material=new MeshStandardMaterial({side:DoubleSide,roughness:.98,vertexColors:true});
  function update(site,camera,enabled){
    if(mesh)mesh.visible=false;
    if(!site||!enabled)return;
    const {x,y,z}=site;
    const height=site.height??site.form?.side*site.scale;
    if(!(height<.39)||Math.hypot(camera.position.x-x,camera.position.y-y,camera.position.z-z)>6)return;
    const id=x+','+y+','+z;
    if(id!==key){
      const g=rosetteFloor(x,y,z,ground,Math.min(.47,.215+.65*height));
      if(mesh){mesh.geometry.dispose();mesh.geometry=g;}
      else{
        mesh=new Mesh(g,material);
        mesh.name='Moss and fallen grass';
        mesh.receiveShadow=true;
        parent.add(mesh);
      }
      mesh.position.set(x,y,z);
      key=id;
    }
    mesh.visible=true;
  }
  function dispose(){
    mesh?.removeFromParent();
    mesh?.geometry.dispose();
    material.dispose();
    mesh=key=null;
  }
  return {update,dispose};
}

