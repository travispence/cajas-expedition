// Signed span points sideways from a dorsal hinge. The forewing and
// hindwing have separate outlines and a shared stroke (coupled in flight).
import {BufferGeometry,DoubleSide,Float32BufferAttribute,MeshPhongMaterial} from '../../vendor/three.module.js';

// Bake a normal delta alongside each deflection. The moving film can
// catch the light as it twists without a normal pass on every frame.
export function wingFlex(mesh,shapes){
  const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal;
  const pose=new BufferGeometry().setIndex(g.index);
  g.morphTargetsRelative=true;
  g.morphAttributes.position=shapes.map(row=>new Float32BufferAttribute(row,3));
  g.morphAttributes.normal=shapes.map(row=>{
    const points=p.array.map((x,i)=>x+row[i]);
    pose.setAttribute('position',new Float32BufferAttribute(points,3));
    pose.computeVertexNormals();
    return new Float32BufferAttribute(pose.attributes.normal.array.map((x,i)=>x-n.array[i]),3);
  });
  mesh.updateMorphTargets();g.computeBoundingSphere();
}

export function beeWings(part,thorax,sides){
  const material=new MeshPhongMaterial({vertexColors:true,side:DoubleSide,
    specular:0x86807a,shininess:21,transparent:true,depthWrite:false,opacity:.43,forceSinglePass:true});
  thorax.material.addEventListener('dispose',()=>material.dispose());
  return sides.map(s=>{
    const ribs=part(thorax,2,2.43,s*2.15);
    const film=part(ribs.mesh);
    film.mesh.material=material;
    for(const fore of [false,true]){
      // Sections are [span back, forward edge, aft edge], in mm.
      const edge=fore?
        [[0,0,.5],[1,.51,1.7],[3,1.7,3.65],[6,2.9,5.1],[9,3.42,6.17],
          [11.8,3.54,6.54],[13,3.95,6.24],[13.7,4.74,5.65],[13.84,5.14,5.28]]:
        [[.3,-.22,.26],[1.6,-.64,1.24],[3.4,-.8,2.19],[6,-.63,3.12],
          [8,-.16,3.66],[9.3,.58,3.66],[10.1,1.68,3.37],[10.37,2.65,2.92]];
      const at=(u,v)=>{
        const j=Math.min(Math.floor(u),edge.length-2),a=edge[j],b=edge[j+1];
        const [x,inner,outer]=a.map((x,i)=>x+(u-j)*(b[i]-x));
        const camber=.072*(outer-inner)*Math.sin(v*Math.PI);
        const y=.77*Math.sin(.21*x)+.096*x+camber;
        return [-x,y+(fore?.13:0),s*(inner+v*(outer-inner))];
      };
      film.sheet(edge.length-1,3,(u,v,j,k)=>{
        const tint=k===3?0x735041:j>5?0x675652:k===0?0x5f4341:0x493033;
        return [...at(j,v),tint];
      });
      function vein(points,r=.057){
        for(let i=1;i<points.length;i++)ribs.rod(at(...points[i-1]),at(...points[i]),r,r*.9,0x372126,3);
      }
      vein(edge.map((a,i)=>[i,1]),fore?.11:.075);
      vein(edge.map((a,i)=>[i,0]),.045);
      vein([[0,.45],[1,.54],[2,.65],[3,.67],[4,.64],[5,.48],[6,.56],[7,.8]]);
      vein([[2,.65],[2.42,.2],[4,.25],[4.6,.54]]);
      if(fore){
        vein([[3.4,.68],[3.56,.91],[4.25,.89],[5.72,.83],[6.7,.94]],.064);
        vein([[4.25,.89],[4,.64],[3.7,.25],[3.92,0]]);
        vein([[5.13,.86],[4.88,.49],[5.41,.13]]);
        vein([[3,.67],[3,.26]]);
        vein([[3.76,.935],[4.2,.95]],.135);
      }else vein([[3,.67],[3.88,1]]);
    }
    return [ribs.mesh,film.mesh,s];
  });
}

// Both vanes and their veins bend together. Increasing compliance
// towards the tip lets the trailing edge lag as the stroke reverses.
export function beeStroke(wings){
  for(const [ribs,film] of wings)for(const mesh of [ribs,film]){
    const g=mesh.geometry,p=g.attributes.position,curve=[];
    for(let i=0;i<p.count;i++){
      const x=-p.getX(i),z=Math.abs(p.getZ(i));
      const f=Math.max(0,x/13.84),chord=Math.min(6,.48*x+1)-z;
      curve.push(0,f*(.57*chord+1.14*f),0);
    }
    wingFlex(mesh,[curve]);
  }
  return (t,resting)=>{
    // Slow the beat for a sampled display. A shorter flick occasionally
    // opens the resting wings between floret visits.
    const phase=t*66+1.45*Math.sin(t*4.72);
    const flick=(.5+.5*Math.sin(5.73*t+.47*Math.cos(3.19*t)))**12;
    const moving=1-resting;
    for(const [ribs,film,s] of wings){
      ribs.rotation.x=s*(resting*(-.16-.096*flick)+moving*.65*Math.sin(phase));
      ribs.rotation.y=s*(.02+.14*resting*flick+moving*(.80+.13*Math.cos(phase)));
      const twist=moving*Math.cos(phase-.24)+resting*.11*flick;
      ribs.morphTargetInfluences[0]=film.morphTargetInfluences[0]=twist;
    }
  };
}
