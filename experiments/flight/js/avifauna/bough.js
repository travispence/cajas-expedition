// Crown extension in local metres. Point -Z out of the tree, then turn the
// bird a quarter turn either way. See docs/gameplay/birds/bough.md.
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial, Vector3,
} from '../../vendor/three.module.js';

const shapes = new Map();
const materials = new Map();
const vec = (x,y,z) => new Vector3(x,y,z);
const up = vec(0,1,0);
const radial = a => vec(Math.cos(a),0,Math.sin(a));
const offset = (p,v,s) => p.clone().addScaledVector(v,s);

function grow(high, size, variant, climber) {
  let state = 13949 + variant*97 + size*11;
  const rng = () => ((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const wood = new Color(high ? 0x985138 : 0x6c4938);
  const weathered = new Color(high ? 0xbc8253 : 0x939271);
  const dark = new Color(high ? 0x465334 : 0x24493a);
  const light = new Color(high ? 0x9d9d55 : 0x849e48);
  const positions=[], colors=[], indices=[], uv=[];
  function vertex(p,c,brightness=1,u=-1,v=0) {
    positions.push(p.x,p.y,p.z);
    colors.push(c.r*brightness,c.g*brightness,c.b*brightness);
    uv.push(u,v);
    return positions.length/3 - 1;
  }

  // Continuous rings around a jointed axis. Take the bisector at each
  // bend to keep the bark closed even when the stem doubles back.
  function branch(nodes, sides) {
    const step=2*Math.PI/sides;
    const stripes=Array.from({length:sides},()=>.68+rng()*.63);
    let distance=0;
    for (let i=0;i<nodes.length;i++) {
      const [p,r]=nodes[i];
      if(i) distance+=p.distanceTo(nodes[i-1][0]);
      const axis=(nodes[i+1]?.[0] ?? p).clone().sub(nodes[i-1]?.[0] ?? p).normalize();
      const across=axis.clone().cross(up).normalize(), top=across.clone().cross(axis);
      const start=positions.length/3;
      for (let j=0;j<sides;j++) {
        const angle=(j+.5)*step;
        const dir=offset(top.clone().multiplyScalar(Math.cos(angle)),across,Math.sin(angle));
        const fleck=rng();
        const bark=sides===8 && dir.y>-.35 ? wood.clone().lerp(weathered,fleck**4*.74) : wood;
        // Run the grain along the branch, with a continuous mirrored
        // coordinate around each ring. The top facet takes both feet.
        vertex(offset(p,dir,r),bark,stripes[j]*(.93+.31*dir.y+.13*fleck),
          .5+.42*Math.sin(angle+.44),distance*2.3+variant*.18);
        if (i) {
          const a=start+j,b=start+(j+1)%sides;
          indices.push(a-sides,b-sides,a, b-sides,b,a);
        }
      }
    }
  }

  function blade(p,yaw,lift,length) {
    const direction=radial(yaw).addScaledVector(up,lift).normalize();
    const width=radial(yaw+Math.PI/2).addScaledVector(up,rng()-.5);
    const mid=offset(p,direction,length*.49);
    const green=dark.clone().lerp(light,.08+rng()*.75);
    const a=vertex(p,green,.54);
    vertex(offset(mid,up,length*.11),green,1.32);
    vertex(offset(offset(p,direction,length),up,-length*.06),green,1.14);
    for (const sign of [-1,1]) {
      const edge=vertex(offset(mid,width,sign*length*.23),green,1+sign*.18);
      if (sign===1) indices.push(a,edge,a+1, a+1,edge,a+2);
      else indices.push(a,a+1,edge, a+1,a+2,edge);
    }
  }

  function berry(p) {
    const radius=.007+rng()*.004;
    const color=new Color(rng()<.52 ? 0x963541 : 0x633048);
    const a=vertex(offset(p,up,radius),color,1.55);
    vertex(offset(p,up,-radius),color,.46);
    for (let i=0;i<6;i++) {
      const j=vertex(offset(p,radial(i*Math.PI/3),radius),color);
      const k=a+2+(i+1)%6;
      indices.push(a,k,j, a+1,j,k);
    }
  }

  function spray(p,side,fruit=false) {
    const yaw=side>0 ? 0 : Math.PI;
    for (let i=-1;i<=1;i++) {
      const turn=yaw+i*.87+rng()*.42-.21;
      const end=offset(p,radial(turn),(.087+.047*rng())*(high?.73:1));
      end.y+=.07*rng()-.046;
      branch([[p,.0036],[end,.0012]],4);
      for (let j=1;j<=4;j++) {
        const base=p.clone().lerp(end,j*.25);
        const len=(high?.036:.083)*(.68+rng()*.5);
        for (const dir of [-1,1]) blade(base,turn+dir*(1.37-j*.21),rng()-.32,len);
      }
      if (fruit && !high) {
        const stalk=end.clone().add(vec(.005,-.036,.004));
        branch([[end,.0019],[stalk,.001]],3);
        for (let j=0;j<3;j++) berry(offset(stalk,radial(j*2.094),.009));
      }
    }
  }

  function finish(perch) {
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return {geometry,perch};
  }

  if (climber) {
    const {length:L,barkReach}=climber, r=L*.27, x=-.71, y=.55;
    // A broken upright limb grows from the same crown tip. Keep one
    // broad facet facing +Z, where the claws, tail and bill reach the bark.
    branch([[vec(0,0,0),r*1.42],[vec(-.43,.14,.05),r*1.27],
      [vec(x+.02,y-.09,0),r*1.1],[vec(x,y+.036,0),r*.97]],8);
    const sides=16, stride=sides+1, topY=y+2.03*L, rings=positions.length/3;
    const stripe=Array.from({length:sides},()=>.5+rng()*.76);
    for(let i=0;i<=15;i++) {
      const level=y+(i-1)*L*.145;
      const start=positions.length/3;
      for(let j=0;j<sides;j++) {
        const a=(j+.5)*2*Math.PI/sides;
        const flat=j===0||j===sides-1;
        const radius=flat?r/Math.cos(Math.PI/sides):r*(.91+.15*rng());
        const p=vec(x+radius*Math.sin(a),level+(i===15?.19:.026)*L*rng(),radius*Math.cos(a));
        // The fourth toe can reach sideways well beyond the tarsus.
        if(flat)p.x=x+(j===0?1:-1)*L*.115;
        const pigment=wood.clone().lerp(weathered,rng()**4*.8);
        const v=vertex(p,pigment,stripe[j]*(.86+rng()*.31),4*j/sides,p.y*2.54);
        if(i) indices.push(v-stride,v+1-stride,v,v+1-stride,v+1,v);
      }
      // Repeat the first vertex at the far texture seam so bark grain
      // keeps its width all the way round the broad trunk.
      const k=3*start;
      positions.push(positions[k],positions[k+1],positions[k+2]);
      colors.push(colors[k],colors[k+1],colors[k+2]);
      uv.push(4,uv[2*start+1]);
    }
    const centre=vertex(vec(x,topY,0),weathered,1.1,1,topY*1.25);
    for(let j=0;j<sides;j++) indices.push(centre,centre-stride+j,centre-stride+j+1);
    const side=vec(x-.12,y+.18,-.17),tip=vec(x-.19,y+.28,-.36);
    branch([[vec(x,y+.06,0),r*.47],[side,.014],[tip,.005]],6);
    spray(tip,1);
    // Thin plates of bark lift along one edge. Interpolate the same
    // ring, pigment and grain as the trunk. Leave the foothold clear.
    const at=k=>new Vector3().fromArray(positions,k*3);
    for(let i=0;i<31;i++){
      const face=[12,13,14,0,1][i%5];
      const k=rings+stride*(1+Math.floor(12*rng()))+face;
      const a=at(k),b=at(k+1),along=b.clone().sub(a);
      const across=along.clone().cross(up).normalize();
      const t=.18+.64*rng(),lift=(.033+.069*rng())*along.length();
      const width=.066+.224*rng();
      const chip=(s,h,scale,light)=>{
        const u=t+s*width;
        const p=a.clone().addScaledVector(along,u).addScaledVector(up,h*L).addScaledVector(across,scale*lift);
        return vertex(p,wood,light,4*(face+u)/sides,p.y*2.54);
      };
      const start=chip(-.21,-.048,-1,.64);
      chip(.39,.02,.86,1.31);
      chip(.14,.08+rng()*.057,.47,.78);
      chip(-.34,.034,1.06,.74);
      chip(-.24,.042,.04,.21);
      chip(.14,.083,-.83,.36);
      indices.push(start,start+1,start+3,start+1,start+2,start+3,
        start,start+3,start+4,start+3,start+2,start+5,start+3,start+5,start+4);
    }
    return finish(vec(x,y+.66*L,r+barkReach));
  }

  const mirror=variant%2 ? -1 : 1;
  const reach=(high?.81:1.06)+.10*rng();
  const rise=(high?.65:.82)+.12*rng();
  const radius=[.010,.015,.021][size];
  const seat=vec(0,rise,-reach);
  const point=(x,y,z)=>vec(mirror*x,y*rise,-z*reach);
  const knee=point(.13,.29,.30);
  const fork=point(.25+.1*rng(),.58,.56);
  const elbow=point(.20,.83,.69);
  const neck=point(.111,.953,.78);
  const tip=point(-.125,.958,1.15);
  const end=point(-.208,.897,1.195);
  // Two identical rings run level through the contact area. The rising
  // branch and the far tip both turn away below the tail.
  branch([
    [vec(0,-.08,.05),radius*2.6],[knee,radius*2.12],[fork,radius*1.8],
    [elbow,radius*1.52],[neck,radius*1.27],[point(.045,.99,.85),radius*1.2],
    [point(0,1,.91),radius*1.1],[point(0,1,.95),radius],[point(0,1,1.05),radius],
    [point(0,1,1.09),radius*.87],[point(-.046,.989,1.13),radius*.69],[tip,radius*.56],[end,.004],
  ],8);
  const perch=offset(seat,up,radius*Math.cos(Math.PI/8));
  spray(tip,-mirror);
  spray(end,-mirror,true);
  for (const [start,finish,side] of [
    [fork,point(.52,.76,.55),mirror],
    [elbow,point(.32,.91,.82),mirror],
    [knee,point(-.23,.55,.6),-mirror],
    [neck,point(.16,.84,.93),mirror],
  ]) {
    const bend=start.clone().lerp(finish,.56);
    bend.y-=.038;
    branch([[start,radius*.68],[bend,.007],[finish,.003]],5);
    spray(finish,side,start===neck);
  }
  return finish(perch);
}

// Reuse the forest's existing textures. Negative U marks leaves, fruit
// and the exposed scars, which keep their own vertex pigments.
function branchMaterial(maps) {
  const material=new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
  if (!maps) return material;
  material.map=maps.bark;
  material.onBeforeCompile=shader=>{
    shader.uniforms.branchMoss={value:maps.moss};
    shader.fragmentShader='uniform sampler2D branchMoss;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <color_fragment>',`#include <color_fragment>
        if (vMapUv.x >= 0.) {
          vec3 timber=texture2D(map,vMapUv).rgb;
          vec3 moss=texture2D(branchMoss,vMapUv*vec2(1.6,5.)).rgb;
          float cover=smoothstep(.17,.31,moss.g+.08*timber.g);
          vec3 wood=diffuseColor.rgb*(.36+3.8*timber.g)+.19*timber;
          diffuseColor.rgb=mix(wood,moss,.84*cover);
        }
      `);
  };
  return material;
}

export function createBough(seed=1,{length=.3,woodland='montane tree',barkReach,barkMaps}={}) {
  const high=woodland==='Polylepis';
  const size=length<.21 ? 0 : length<.34 ? 1 : 2;
  const variant=(seed>>>0)%4;
  const key=barkReach ? 'stub:'+high+':'+length+':'+barkReach : (high?12:0)+4*size+variant;
  if (!shapes.has(key)) shapes.set(key,grow(high,size,barkReach?0:variant,barkReach?{length,barkReach}:null));
  const {geometry,perch}=shapes.get(key);
  if (!materials.has(barkMaps)) materials.set(barkMaps,branchMaterial(barkMaps));
  const mesh=new Mesh(geometry,materials.get(barkMaps));
  mesh.name=barkReach ? 'Woodpecker snag' : high ? 'Polylepis bough' : 'Fruiting bough';
  return {mesh,perch:perch.clone()};
}

export function disposeBoughAssets() {
  for (const {geometry} of shapes.values()) geometry.dispose();
  shapes.clear();
  for (const material of materials.values()) material.dispose();
  materials.clear();
}
