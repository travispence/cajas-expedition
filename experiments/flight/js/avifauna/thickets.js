// Native shrub silhouettes for a small bird's lookout. Local metres, Y up.
// Botanical references and the limits of the placement rule are in
// docs/gameplay/birds/thickets.md. Each plant costs one draw call.
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3
} from '../../vendor/three.module.js';

import {shrubSource} from './shrub-lens.js';
import {lookout} from './shrub-lookouts.js';

const forms = {
  ranas: {
    name:'Rañas · Viburnum triphyllum', height:2.08, reach:.65, length:.108, width:.28,
    leaves:3, bark:0x64483a, shade:0x254237, light:0x718542, tip:0xabc167,
  },
  miconia: {
    name:'Miconia salicifolia', height:1.64, reach:.35, length:.073, width:.18,
    leaves:2, bark:0x74452b, shade:0x364937, light:0x899354, tip:0xb1b571,
  },
  casha: {
    name:'Casha jalo · Hesperomeles obtusifolia', height:1.22, reach:.54, length:.062, width:.22,
    leaves:1, bark:0x544438, shade:0x414629, light:0x889043, tip:0xc69a46,
  },
};
const material = new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.9});
const meshes = new Map();
const point = (x,y,z) => new Vector3(x,y,z);
const up = point(0,1,0);
const polar = (angle,rise,radius) => point(Math.cos(angle)*radius,rise,Math.sin(angle)*radius);

function grow(form,variant) {
  const {height,reach,leaves}=form;
  let state = 971+variant*1487+leaves*211;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const position=[],color=[],index=[];
  // Record the permanent framework while drawing the far mesh. The near
  // pass may bow a stem, but every node along it must follow the same arc.
  const stems=[],sprays=[];
  function pole(...args){stems.push(args);stem(...args);}
  const shade = new Color(form.shade), light = new Color(form.light), tip = new Color(form.tip);
  const bark = new Color(form.bark);
  function vertex(p,c) {
    const i=position.length/3;
    position.push(p.x,p.y,p.z);
    color.push(c.r,c.g,c.b);
    return i;
  }

  // Tapered stem segments share their end positions. The first facet always
  // runs along the top of a horizontal branch, right under the bird's toes.
  function stem(a,b,r,s,n=4) {
    const axis=b.clone().sub(a).normalize();
    const side=axis.clone().cross(Math.abs(axis.y)>.99 ? point(0,0,1) : up).normalize();
    const top=side.clone().cross(axis);
    const start=position.length/3;
    for(let i=0;i<n;i++) {
      const angle=i*2*Math.PI/n;
      const dir=top.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
      const wood=bark.clone().multiplyScalar(.76+random()*.38+.18*dir.y);
      vertex(a.clone().addScaledVector(dir,r).addScaledVector(axis,-r*.32),wood);
      vertex(b.clone().addScaledVector(dir,s).addScaledVector(axis,s*.32),wood.multiplyScalar(1.16));
      const j=start+2*i,k=start+2*((i+1)%n);
      index.push(j,k,j+1,k,k+1,j+1);
    }
  }

  // V-fold along the midrib. The tip of each blade arches away from the
  // node. Young leaves collect around the growing end of a shoot.
  function leaf(p,angle,t) {
    const length=form.length*(.68+.41*random())*(1-.34*t*t);
    const rise=t*.96-.46+random()*.39;
    const dir=polar(angle,rise,1).normalize().multiplyScalar(length);
    const cross=polar(angle+Math.PI/2,(random()*.68-.34)*length*form.width,length*form.width);
    const mid=p.clone().addScaledVector(dir,.52);
    const end=p.clone().add(dir);
    end.y-=length*.17;
    const green=shade.clone().lerp(light,.05+random()*.35+.4*t).lerp(tip,t**5*.73);
    const a=vertex(p,green.clone().multiplyScalar(.56));
    vertex(mid.clone().sub(cross),green);
    vertex(mid.clone().addScaledVector(up,length*.097),green.clone().multiplyScalar(1.32));
    vertex(mid.clone().add(cross),green.clone().multiplyScalar(.72));
    vertex(end,green.clone().lerp(tip,.24));
    index.push(a,a+1,a+2, a,a+2,a+3, a+1,a+4,a+2, a+2,a+4,a+3);
  }

  // Small facets catch a highlight on the drupes or each group of flowers.
  function bud(p,size,hex) {
    const c=new Color(hex);
    const a=vertex(p.clone().addScaledVector(up,size),c.clone().multiplyScalar(1.46));
    vertex(p.clone().addScaledVector(up,-size),c.clone().multiplyScalar(.42));
    for(let i=0;i<4;i++) {
      vertex(p.clone().add(polar(i*Math.PI/2,0,size)),c);
      const j=a+2+i,k=a+2+(i+1)%4;
      index.push(a,k,j,a+1,j,k);
    }
  }

  function shoot(a,b,angle,fertile) {
    sprays.push({a,b,angle,fertile});
    stem(a,b,.005,.0018);
    const nodes=leaves===3 ? 4 : leaves===2 ? 7 : 13;
    for(let i=0;i<nodes;i++) {
      const t=(i+1)/nodes;
      const p=a.clone().lerp(b,t);
      const yaw=angle+i*(leaves===1?2.4:Math.PI/leaves)+random()*.28;
      for(let j=0;j<leaves;j++) leaf(p,yaw+j*2*Math.PI/leaves,t);
    }
    if (leaves===1) {
      // Casha jalo's terminal spine. Red pomes sit on the side of the shoot.
      stem(b,b.clone().addScaledVector(b.clone().sub(a).normalize(),.032),.003,.00025,3);
      if(fertile) for(let i=0;i<3;i++) {
        const p=b.clone().lerp(a,.13+i*.07).add(polar(angle+i*2,0,.008));
        bud(p,.008,i===2?0x581d30:0xb53624);
      }
    } else if(fertile && leaves===2) {
      for(let i=0;i<3;i++) bud(b.clone().add(polar(angle+i*2,.004,.006)),.005,i?0x423458:0x517b75);
    } else if(fertile) {
      // Cream, flat-topped flower clusters above the last whorl.
      for(let i=0;i<5;i++) {
        const p=b.clone().add(polar(angle+i*1.257,.042+random()*.008,.026));
        stem(b,p,.0017,.001,3);
        bud(p,.014,0xe3dcaa);
        bud(p.add(polar(angle+i*1.257,.007,.012)),.009,0xfff2cf);
      }
    }
  }

  const root=point(0,-.085,0);
  const bend=point(-.04,height*.31,.015);
  const crotch=point(-.088,height*.61,-.04);
  const elbow=point(-.092+random()*.092,height-.154,.027);
  const kink=point(.037,height-.039,.022);
  const joint=point(.107,height,0);
  const end=point(.254,height,0);
  const node=point(.312,height-.032,-.041);
  pole(root,bend,.032,.023,7);
  pole(bend,crotch,.024,.018,6);
  pole(crotch,elbow,.018,.012,6);
  pole(elbow,kink,.012,.009,6);
  pole(kink,joint,.009,.0075,6);
  pole(joint,end,.0075,.006,8);
  pole(end,node,.006,.004,6);
  const perch=joint.clone().lerp(end,.5).addScaledVector(up,.00675);

  // Fine sprays along both ends of the lookout frame a bare 15 cm of wood.
  shoot(elbow,elbow.clone().add(point(-.084,.11,-.066)),2.3,leaves===1);
  shoot(kink,kink.clone().add(point(-.022,.011,.095)),.52,false);
  shoot(node,node.clone().add(point(.109,-.019,.044)),.12,true);
  shoot(node,node.clone().add(point(.039,-.083,-.092)),2.7,false);
  shoot(end,end.clone().add(point(.084,-.058,.062)),1.1,false);

  // A spray and two lateral forks on each rising cane. The narrow columnar
  // shrub grows in parallel, the thorn scrub forks much lower and wider.
  for(let i=0;i<11;i++) {
    const yaw=i*2.39996+random()*.44;
    const tier=i/11;
    const start=leaves===3 ? bend.clone().lerp(crotch,tier*.96) :
      root.clone().lerp(bend,.12+tier*.88);
    const width=reach*(.65+.35*random())*(1-.48*tier);
    const crown=height*(.52+.365*tier+.034*random());
    const knee=start.clone().add(polar(yaw+.24,width*.16+(crown-start.y)*.31,width*.56));
    const fork=polar(yaw,crown-.13,width*.86);
    pole(start,knee,.012,.008,5);
    pole(knee,fork,.008,.0045);
    shoot(fork,polar(yaw,crown,width),yaw,i%3===0);
    for(const side of [-1,1]) {
      const base=knee.clone().lerp(fork,.34+.36*random());
      const turn=yaw+side*(.63+random()*.58);
      shoot(base,base.clone().add(polar(turn,.09+random()*.084,.098+random()*.052)),turn,false);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new Float32BufferAttribute(color,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return {geometry,perch,stems,sprays};
}

const plantIds={ranas:'viburnum-triphyllum',miconia:'miconia-salicifolia',casha:'hesperomeles-obtusifolia'};
function thicketKind({elevation=3600,forest=false,scrub=false}={}) {
  return elevation<3400 ? 'ranas' :
    elevation<3650 || (forest && !scrub) ? 'miconia' : 'casha';
}
export const thicketPlantId=habitat=>plantIds[thicketKind(habitat)];

export function thicketDetail(kind,variant,level,base){
  const form=forms[kind];
  return lookout(base??grow(form,variant),form,kind,variant,level);
}

export function createThicket(seed=1,habitat,detail=0) {
  const kind=thicketKind(habitat);
  const form=forms[kind];
  const variant=(seed>>>0)%3;
  const key=kind+variant;
  if (!meshes.has(key)) meshes.set(key,grow(form,variant));
  const base=meshes.get(key);
  const {geometry,perch}=base;
  const mesh=new Mesh(geometry,material);
  shrubSource(mesh,key,level=>thicketDetail(kind,variant,level,base),detail);
  mesh.name=form.name;
  mesh.userData.plantId=plantIds[kind];
  mesh.rotation.y=seed*2.39996%(Math.PI*2);
  mesh.scale.setScalar(.93+(seed*.61803399%1+1)%1*.19);
  return {mesh,perch:perch.clone()};
}

// At a forager's eye level the broad terrain colour does very little to
// explain the scale of a 12 cm bird. Small grass clumps, litter and stones
// form a broken edge around a bare patch. None is an identifiable species.
function floorPatch(cover,variant) {
  let state=743+variant*901;
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const positions=[],colors=[],indices=[];
  function vertex(p,c,light=1) {
    colors.push(c.r*light,c.g*light,c.b*light);
    return positions.push(p.x,p.y,p.z)/3-1;
  }
  const wood=cover==='forest', wet=cover==='shore';
  const base=new Color(wood?0x45472a:wet?0x455338:0x675231);
  const tip=new Color(wood?0x828c3d:wet?0x93a460:0xc5a05b);
  function tuft(x,z,height) {
    const root=point(x,-.024,z);
    for(let j=0;j<18;j++) {
      const a=2.39996*j+rnd()*.26,h=height*(.47+rnd()*.61),lean=.12+rnd()*.85;
      const side=polar(a+Math.PI/2,0,.0018+rnd()*.0017);
      const p=root.clone().add(polar(a,0,rnd()*.026));
      const mid=p.clone().add(polar(a,.024+h*.68,h*lean*.3));
      const end=p.clone().add(polar(a+.08,.024+h*(1.17-lean*.57),h*lean));
      const pigment=base.clone().lerp(tip,rnd());
      const i=vertex(p.clone().sub(side),base,.34);
      vertex(p.clone().add(side),base,.48);
      vertex(mid.clone().sub(side),pigment,.74);
      vertex(mid.clone().add(side),pigment,1.13);
      vertex(end,pigment.lerp(tip,.52),1.36);
      indices.push(i,i+2,i+1,i+1,i+2,i+3,i+2,i+4,i+3);
    }
  }
  // Use uneven spacing so the gap reads as a pause between plants.
  for(let i=0;i<(wood?3:wet?4:8);i++) {
    const a=i*2.39996+rnd()*.3;
    const radius=.23+rnd()*.24;
    tuft(Math.cos(a)*radius,Math.sin(a)*radius,(wood?.065:wet?.124:.18)*(.35+rnd()*.7));
  }
  for(let j=0;j<(wood?62:26);j++) {
    const a=j*2.39996, dist=.07+rnd()*.28;
    const p=polar(a,.001+rnd()*.003,dist);
    const yaw=rnd()*Math.PI*2;
    if (wet || j%6===0) {
      const r=.009+rnd()*.021;
      const col=new Color(wet?0x6c655c:0x594832).lerp(new Color(0xaea48b),rnd()*.58);
      const top=vertex(p.clone().addScaledVector(up,r*.53),col,1.25);
      for(let i=0;i<6;i++){
        const k=yaw+i*Math.PI/3;
        const q=p.clone().add(point(Math.cos(k)*r,.0001,Math.sin(k)*r*.76));
        const start=vertex(q,col,.44+rnd()*.42);
        vertex(q.addScaledVector(up,-.025),col,.28);
        const next=top+1+2*((i+1)%6);
        indices.push(start,top,next,start,next,start+1,start+1,next,next+1);
      }
    } else {
      const size=(wood?.035:.021)*(.52+rnd()*.88);
      const blade=polar(yaw,.004,size),side=polar(yaw+Math.PI/2,.003,size*(wood?.39:.085));
      const col=base.clone().lerp(new Color(wood?0xae6938:0xcdab69),rnd());
      const i=vertex(p.clone().sub(blade),col,.36);
      vertex(p.clone().sub(side),col,.92);
      vertex(p.clone().addScaledVector(up,.005),col,1.15);
      vertex(p.clone().add(side),col,.7);
      vertex(p.clone().add(blade),col);
      indices.push(i,i+1,i+2,i,i+2,i+3,i+1,i+4,i+2,i+2,i+4,i+3);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  return {geometry};
}

export function createForagingCover(seed,zone) {
  const cover=['forest','polylepis','scrub'].includes(zone)?'forest':zone==='shore'?'shore':'grass';
  const variant=(seed>>>0)%4,key=cover+variant;
  if (!meshes.has(key)) meshes.set(key,floorPatch(cover,variant));
  const mesh=new Mesh(meshes.get(key).geometry,material);
  mesh.name=cover==='forest'?'Leaf litter':cover==='shore'?'Bank shingle':'Short tussocks';
  return mesh;
}

export function disposeThickets() {
  for (const {geometry} of meshes.values()) geometry.dispose();
  meshes.clear();
  material.dispose();
}
