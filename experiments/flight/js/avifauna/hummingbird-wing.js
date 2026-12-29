import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,Uint8BufferAttribute,MathUtils} from '../../vendor/three.module.js';

// The wing pitches into the air in both directions of the stroke. Keep
// six short ulnar secondaries, then six inner, three distal and one long
// leading primary. See the four groups in PMC11166462, fig. 1. These
// attachment fractions and the elastic amplitudes are fitted sketches.
const roots=[.008,.03,.061,.096,.131,.163,.189, .236,.282,.34, .4];
const ends=[0,.072,.157,.26,.378,.508,.64, .764,.873,.962,1];
const {lerp,smoothstep,clamp}=MathUtils;

export function hoverFeathers(sp,side,outline,hand){
  const {inner,camber}=sp.wing,span=sp.halfSpan;
  const from=hand?inner:0,to=hand?1:inner;
  const points=[],colors=[],indices=[],joints=[],weights=[];
  const shafts=[],bend=[],reverse=[],vanes=[];

  function vertex(u,v,lift,light,edge=0,along=0,layer=0,seed=0){
    u=clamp(u,0,1);
    const a=lerp(from,to,u);
    const [front,rear]=outline(a);
    const lead=front+span*.036*smoothstep(a,.51,1);
    const trail=lead+(rear-front)*(1-.35*smoothstep(a,.65,.98))*(1-.58*smoothstep(a,.96,1));
    const x=side*span*(a-from);
    const y=camber*(Math.sin(Math.PI*v)*(.95-.61*a)+lift);
    const z=lerp(lead,trail,v);
    points.push(x,y,z);
    vanes.push(Math.round(255*edge),Math.round(255*along),layer,seed);
    const c=sp.wingColor(a,v).clone().multiplyScalar(light);
    colors.push(c.r,c.g,c.b);
    if(hand){
      // Both poses pivot about the forward quarter-chord. Leave the
      // wrist itself unchanged so all five chord stations remain paired.
      const angle=(.28+.17*v)*smoothstep(u,.042,1);
      const chord=z-lerp(lead,trail,.18);
      const sag=span*.042*u*u;
      const shear=Math.sin(angle),shorten=Math.cos(angle)-1;
      bend.push(0,sag+chord*shear+y*shorten,chord*shorten-y*shear);
      reverse.push(0,-sag-chord*shear+y*shorten,chord*shorten+y*shear);
    }else{
      const flex=smoothstep(u,.39,1);
      joints.push(0,1,0,0);weights.push(1-flex,flex,0,0);
    }
  }

  function patch(n,m,fn){
    const first=points.length/3;
    const triangle=(a,b,c)=>{
      const x=i=>points[i*3],z=i=>points[i*3+2];
      const up=(z(b)-z(a))*(x(c)-x(a))-(x(b)-x(a))*(z(c)-z(a));
      if(up<0)indices.push(a,c,b);else indices.push(a,b,c);
    };
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      fn(i/n,j/m);
      if(!i||!j)continue;
      const k=first+i*(m+1)+j;
      triangle(k-m-2,k-1,k);
      triangle(k-m-2,k,k-m-1);
    }
  }

  // The broad band beneath the coverts stops short of the trailing
  // edge, leaving it to the interlocked primaries. Keep an uninterrupted
  // bend line across the two meshes.
  patch(7,4,(u,v)=>{
    const reach=hand?.336+.026*Math.sin(u*11):.309+.027*smoothstep(u,.5,1);
    vertex(u,v*reach,-.016*Math.sin(v*Math.PI),1.07-.12*v);
  });
  const count=hand?10:6;
  for(let k=0;k<count;k++){
    const heading=hand?k/9:0;
    const angle=Math.sin((k+1)*4.3);
    const start=hand?roots[k]:k/count;
    const next=hand?roots[k+1]:(k+1)/count;
    const end=hand?ends[k]:k/count;
    const last=hand?ends[k+1]:(k+1)/count;
    const n=hand?7:4;
    shafts.push(points.length/3);
    patch(n,4,(t,q)=>{
      const edge=q-.5;
      // Each vane overlaps its neighbour. The shaft is slightly off
      // centre. Adjacent curved edges converge at distinct tip stations.
      t=1-(1-t)**1.63;
      const tip=t**8;
      const across=.50+edge*(1.42-(hand?.46:.36)*tip)+(hand?.04:.22)*Math.sin(t*Math.PI);
      const root=lerp(start,next,across);
      const apex=lerp(end,last,across);
      const leading=hand&&k===9;
      const forward=leading?.055:.19-.05*heading;
      const u=lerp(root,leading?.991+.0088*Math.sin(q*Math.PI):apex,t);
      const sweep=hand?.87+.54*heading:.94;
      const reach=1-(hand?.009:.021)*angle-(hand?.116:.058)*edge*edge*tip-.012*tip;
      const v=leading?
        lerp(.09+.12*(1-q),.075+.88*(1-q),t**1.3)+tip*.09:
        lerp(forward,reach,t**sweep);
      const ridge=(1-Math.abs(edge)*2);
      const level=(.016*angle+(hand?.076:.041)*ridge+.072*edge+.033)*(1-.45*u);
      const shade=.86+.069*angle+(hand?.214:.10)*ridge+.07*edge+(q===.5?.12:0);
      vertex(u,v,level,shade,q,t,hand?1:2,k);
    });
  }
  // A row of shorter, rounded coverts grows from the leading edge.
  for(let k=0;k<(hand?7:6);k++){
    patch(3,2,(t,q)=>{
      const edge=q-.5;
      const a=(k+.5+edge*(1.44-.93*t**3))/(hand?7:6);
      const u=hand?.605*a+.113*t:a-.053*t;
      const v=.034+t*(.334+.038*Math.cos(5*k)-.213*edge*edge);
      vertex(u,v,.155+.026*Math.cos(k+3*t)-.082*edge*edge,1.21-.31*t+.072*Math.sin(k*3)-.19*edge*edge,q,t,3,k);
    });
  }

  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  if(hand){
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[new Float32BufferAttribute(bend,3),new Float32BufferAttribute(reverse,3)];
  }else{
    g.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
  }
  g.setAttribute('vane',new Uint8BufferAttribute(vanes,4));
  g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();
  g.userData.shafts=shafts;
  return g;
}

// A feather carries its own coordinate frame, independent of body pitch,
// skinning and the two elastic poses. Fade the barb detail below a pixel.
// Write depth even on the translucent pass for the field lens, otherwise
// grass behind a wing is used to decide how much to defocus it.
export function hoverMaterial(base){
  const mat=base.clone();
  Object.assign(mat,{transparent:true,opacity:.86,depthWrite:true,forceSinglePass:true,roughness:.75});
  mat.customProgramCacheKey=()=>'cajas-hover-vane-1';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 vane; varying vec4 vVane;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\nvVane=vane;');
    shader.fragmentShader='varying vec4 vVane;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      float q=vVane.x/255.;
      float t=vVane.y/255.;
      float cover=step(2.5,vVane.z);
      float feather=step(.5,vVane.z);
      float rib=q-.48+.074*sin(t*3.1416+.57*vVane.w);
      float edge=abs(rib);
      float fuzz=max(.003,fwidth(rib)*.45);
      float shaft=(1.-smoothstep(.003,.018+fuzz,edge))*min(1.,.027/fuzz);
      float lengthVane=(1.-smoothstep(1.5,2.5,vVane.z))*29.+15.;
      float phase=6.283*(t*lengthVane-edge*(4.+t*2.6)+.64*sin(5.*t)+vVane.w*.37);
      float barb=sin(phase)*(1.-smoothstep(.52,3.14,fwidth(phase)));
      float overlap=smoothstep(.26,.45,q)-smoothstep(.46,.58,q);
      float light=.97+.09*overlap+.084*barb+.33*shaft-.22*smoothstep(.34,.52,edge);
      light*=1.-.34*cover*smoothstep(.75,1.,t);
      diffuseColor.rgb*=mix(1.,light,feather);
      diffuseColor.a*=.96+feather*(.052-.167*smoothstep(.26,.47,edge));
      `).replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*(.17+.155*shaft)*(.61+.39*feather);
      #include <opaque_fragment>
      `);
  };
  return mat;
}
