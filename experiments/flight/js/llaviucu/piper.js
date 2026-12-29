// Tililín. Vegetative proportions from the Ecuadorian treatment of
// P. andreanum (Piper no. 9, pp. 580–581). The growth form, placement
// of spikes and exact attachment of a frog are scene interpretations.
import {growthStream,section,stemCurve} from './botany-organs.js';
import {vec,ray,turn} from '../illincocha/plant-mesh.js';
import {bankAngle,basal,length as leafLength,reach,fold} from './piper-seat.js';

// Route the surface grid along each secondary vein. Both leaf and vein
// obey the same height function under the robber frog, without proud tubes
// crossing the digits.
function piperLeaf(m,base,tip,d,perch,form){
  const bands=12;
  const lengths=d>2?[0,.013,.024,.052,.12,.23,.34,.45,.56,.67,.78,.89,.95,1]:
    d>=2?[0,.017,.043,.27,.53,.79,1]:[0,.023,.069,.59,1];
  const steps=d>2?[0,.03,.07,.25,.54,.78,.93,.97]:d>=2?[0,.045,.44,.955]:[0,.065,.935];
  const axis=vec(tip.z-base.z,0,base.x-tip.x).normalize();
  const stride=lengths.length*2-1;
  for(let row=0;row<=bands*steps.length;row++){
    const phase=steps[row%steps.length];
    const f=(Math.floor(row/steps.length)+phase)/bands;
    for(let i=1-lengths.length;i<lengths.length;i++){
      const u=lengths[Math.abs(i)]*Math.sign(i),x=Math.abs(u);
      const fan=(.14+.027*Math.sin(form+f*18+u*.6))*x*(.81+.19*x);
      const station=.013*Math.sin(21*f+form*3)+.028*u;
      const t=f+Math.sin(f*Math.PI)*(fan+station);
      // The midrib stays in its crease between the feet. Above the
      // last vein the acuminate tip curls slightly to either side.
      const peak=Math.max(0,(t-.864)/.136)**2;
      const root=Math.max(0,1-t/.24)**2;
      const across=reach(t)*u*(1+.104*u*root+.017*u*Math.sin(23*t+form));
      const q=base.clone().lerp(tip,t).addScaledVector(axis,.001*across+.0042*peak*Math.sin(form));
      q.y=perch.y+.001*fold(leafLength*t-basal,across);
      q.y+=peak*(.003*Math.cos(form*.76)-.0028);
      if(d>2)q.y+=.00051*Math.max(0,(x-.9)*10)**2*Math.sin(t*39+3*u+form)*Math.sin(t*Math.PI);
      const mid=x===0,vein=phase===0&&x<.98;
      // At close range let the material resolve fine veins. A narrow
      // stripe confined to a single centre vertex breaks into white
      // stitches when a blade is viewed almost along its edge.
      const color=d>2?0x537138:mid?0x96af5a:vein?0x709243:0x537138;
      const glow=d<3&&mid?1.06:d<3&&vein?1.08-.34*x:.79+.19*t+.19*x+.068*Math.sin(43*f+u*11);
      // Carry distance to the midrib and station along the real vein
      // fan on the close leaf only. Keep the perch, pads and slope.
      // Negative bands label the occupied blade. Offset its noise
      // without accumulating errors in the actual distance along a vein.
      const k=d>2?m.vertex(q,color,glow,-6.5+.5*u,f-2*form):m.vertex(q,color,glow,-2);
      if(row&&i>1-lengths.length)m.quad(k-stride-1,k-1,k,k-stride);
    }
  }
}

// A bend, sheath and paired node. The very short petiole and spike
// arise opposite one another. Older branches carry fewer open leaves.
function capsule(m,node,az,d){
  const stem=ray(node,az,.0058,.0023);
  const axis=vec(.63*Math.cos(az),.714,.63*Math.sin(az)).normalize();
  const length=.054;
  m.twig(node,stem,.00125,0x788337,d>2?6:3);
  section(m,stem,axis,[[0,.0013,0x594f25],[.002,.00254,0x695724],
    [.012,.00305,0x7f712f],[length*.83,.00291,0xa39841],
    [length-.001,.00243,0xb2b359],[length,.00056,0xb5b838]],d>2?12:5,-1);
  if(d<3)return;
  // Helical fields of slightly protruding peltate bracts.
  const side=vec(-Math.sin(az),0,Math.cos(az));
  for(let i=0;i<187;i++){
    const f=(i+.5)/187,a=i*turn*.38197;
    const radial=side.clone().applyAxisAngle(axis,a);
    const b=axis.clone().cross(radial);
    const root=stem.clone().addScaledVector(axis,.003+f*(length-.006))
      .addScaledVector(radial,.00289-.00028*f**7-.00039*(1-f)**6);
    const peak=root.clone().addScaledVector(radial,.00043);
    const plus=(p,u,t,c,k)=>m.vertex(p.clone().addScaledVector(b,.00116*u).addScaledVector(axis,.0014*t),c,k);
    const ink=Math.cos(i*14)<0?0xb6a157:0xafad48;
    const j=plus(root,0,-1,ink,.56);
    plus(root,-1,0,ink,.71);plus(peak,0,.73,ink,1.19);plus(root,1,.01,ink,.81);
    m.quad(j,j+1,j+2,j+3);
  }
}

function neighbour(m,node,az,rise,size,d,rank){
  const n=vec(Math.cos(az),0,Math.sin(az));
  const side=vec(n.z,0,-n.x);
  const base=node.clone().addScaledVector(n,.0064);
  base.y+=.0029;
  const tip=base.clone().addScaledVector(n,size);
  tip.y+=size*rise;
  const span=size*(.173+.018*Math.sin(rank));
  const ink=rank%8===3?0x628039:rank%5===0?0x4f712c:0x375d29;
  if(d<=1){m.blade(node,tip,span,ink,size*.09);return;}
  m.twig(node,base,.00131,0x81974c,d>2?5:3);
  const bend=size*.065*Math.sin(rank*3.079);
  const twist=.44*Math.sin(az*3.3+rank);
  const columns=d>2?6:4;
  const steps=d>2?24:8;
  for(let i=0;i<=steps;i++){
    const f=i/steps;
    for(let j=0;j<=columns;j++){
      const u=2*j/columns-1,edge=Math.abs(u),t=f+.095*Math.sin(Math.PI*f)*edge;
      const half=span*.04*reach(t)*(1+.068*u+.038*Math.sin(t*18+u*3+rank));
      const arch=4*t*(1-t);
      const point=base.clone().lerp(tip,t)
        .addScaledVector(side,arch*bend+u*half).addScaledVector(n,half*u*(.32-t)*.25);
      point.y+=size*(.10+.076*Math.sin(rank))*arch+half*(u*twist*(t-.37)+.17*edge+
        .045*edge*Math.cos(28*t+u*4+az));
      const k=m.vertex(point,ink,.67+.23*t+.11*Math.cos(t*13+az)+.15*edge,
        d>2? -6.5+.5*u:-2,d>2?f+2*(1+rank%19):0);
      if(i&&j)m.quad(k-columns-2,k-1,k,k-columns-1);
    }
  }
}

// A short clasp, a folded growing tip and a soft coat on the petiole.
// Attach each fibre to the actual curved path. Do not carry the coat
// over the bearing surface of the leaf.
function clasp(m,joint,dir,path,form){
  const across=vec(-Math.sin(bankAngle),0,Math.cos(bankAngle));
  const outward=across.clone().multiplyScalar(.61).addScaledVector(dir,.51);
  outward.y+=.49;outward.normalize();
  section(m,joint,dir,[[-.0035,.00136,0x515433],[-.0021,.00182,0x6c773a],
    [-.0009,.00212,0x8a934a],[-.00037,.0022,0x998c49],[.00023,.00215,0x798432],
    [.0011,.00191,0x6d7735],[.0021,.00142,0x7b8a45],[.003,.00088,0x839441]],10,-1);
  const bud=joint.clone().addScaledVector(outward,.00082);
  // The next rolled blade tapers into a soft tip.
  const size=.007+.002*Math.sin(form);
  section(m,bud,outward,[[-.0006,.00098,0x63572b],[.0013,.00147,0x958439,1,.78],
    [size*.4,.00139,0xbbaa5c,1,.66],[size*.67,.00101,0x99a351,1,.51],
    [size*.91,.00047,0xa2aa5d,1,.49],[size,.000069,0xc6bb74]],8,-2);
  let state=form;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<254;i++){
    const f=.16+.84*roll(),j=Math.floor(f*(path.length-1));
    const at=path[j].clone().lerp(path[j+1],f*(path.length-1)-j);
    const tangent=path[j+1].clone().sub(path[j]).normalize();
    const side=across.clone().applyAxisAngle(tangent,turn*roll());
    const w=side.clone().cross(tangent);
    const radius=.00094+.0003*Math.abs(2*f-1)-.00013*Math.abs(Math.sin(6*f*Math.PI));
    const root=at.clone().addScaledVector(side,radius);
    const high=root.clone().addScaledVector(side,.00019+roll()*.00032)
      .addScaledVector(tangent,.00021+roll()*.00015);
    const ink=i%4?0x939c62:0xc2b986;
    const k=m.vertex(root.clone().addScaledVector(w,.000027),ink,.49);
    m.vertex(root.addScaledVector(w,-.000027),ink,.51);
    m.vertex(high.clone().addScaledVector(w,-.000004),ink,1.11);
    m.vertex(high.addScaledVector(w,.000004),ink,.97);
    m.quad(k,k+1,k+2,k+3);
  }
}

export function piper(m,s,random,d){
  const rand=growthStream(random);
  const p=s.perches[0];
  const left=ray(p,bankAngle,-.001*basal,.001*fold(-basal,0));
  const right=ray(p,bankAngle,.001*(leafLength-basal),.001*fold(leafLength-basal,0));
  const joint=ray(left,bankAngle,-.0066,-.0013);
  const lean=rand()-.5,bow=rand()-.5,stretch=.82+.36*rand();
  const main=[vec(0,-.06,0),vec(-.034+.17*lean,.38,.046+.15*bow),
    vec(.076+.19*lean,.65,.14+.14*bow),vec(.014+.32*lean,.96,.073+.24*bow)];
  // A long lower axis bends towards the bank. Each successive node
  // shortens the internode and changes the angle towards the light.
  const load=[main[1],vec(.059+lean*.11,.457,.095+bow*.06),
    vec(.146,.486,.163+bow*.09),vec(.19,.561,.202),vec(.214,.633,.271),
    vec(.283,.682,.272),vec(.336,.711,.254),vec(.373,.758,.263),joint];
  const form=1+Math.floor(64*(lean+.5));
  if(!d){
    m.branch(main,[.013,.009,.007,.002],0x527237,3);
    m.branch([main[1],load[4],left],[.005,.0029,.00089],0x749442,3);
  }else{
    stemCurve(m,main,[.012,.009,.0061,.0021],0x65733f,d>1?7:4,d>1?6:2);
    stemCurve(m,load,[.00525,.00412,.00364,.00343,.00312,.00254,.00216,.00183,.00136],
      0x7f8147,d>2?8:d===2?6:3,d>2?4:d===2?2:1);
    const stalk=stemCurve(m,[joint,ray(left,bankAngle,-.0033,-.00023),left],
      [.00145,.00107,.00133],0x8c9b4f,d>2?9:3,d>2?3:1);
    if(d>2)clasp(m,joint,joint.clone().sub(load.at(-2)).normalize(),stalk,form);
  }
  if(d)piperLeaf(m,left,right,d,p,form);
  else m.blade(left,right,.025,0x557c39,.003);
  const arms=[load];
  for(const [i,start] of [main[1],main[2],main[2],main[3]].entries()){
    const points=[start],a=i*1.64+1.88+.89*lean+.57*(rand()-.5);
    const length=(.28+.13*rand())*stretch;
    // A crown shoot may descend, but leave a light gap between it
    // and the supporting shoot on the same side of the plant.
    const angle=i===3?-.046+.12*rand():.079+.19*rand();
    for(let j=1;j<=6;j++){
      const t=j/6;
      points.push(ray(start,a+.27*Math.sin(t*4+i)+.068*rand(),length*t,
        t*angle+.062*Math.sin(t*4.1+i*.06)));
    }
    arms.push(points);
    if(!d)m.branch([start,points[3],points[6]],[.005,.0034,.0018],0x57743b,3);
    else stemCurve(m,points,[.0048,.00416,.00347,.00318,.00265,.00218,.0014],
      i===0?0x685332:0x5e7633,d>2?6:3,d>2?2:1);
  }
  let rank=0;
  for(let j=0;j<arms.length;j++){
    const points=arms[j];
    for(let i=1;i<points.length-(j?0:1);i++){
      const before=points[i-1],node=points[i];
      const heading=Math.atan2(node.z-before.z,node.x-before.x);
      // Fan the last adjacent leaf outwards. Turning it over the
      // terminal leaf cuts a second sheet straight through the frog.
      const az=heading+(!j&&i===7?.19:i%2?1.11:-1.21)+.41*(rand()-.5);
      const size=(.107+.022*rand())*(1-.31*(i/(j?6:7))**4);
      const rise=(rand()-.67)*.59+.29*(i/6)**5;
      rank++;
      if(!d&&i%3)continue;
      neighbour(m,node,az,rise,size,d,rank);
      if(d>2){
        const dir=node.clone().sub(before).normalize();
        const r=.0016+.003*(1-i/8);
        section(m,node,dir,[[-r,r*.72,0x58682b],[-.44*r,r,0x89823f],
          [-r*.05,r*1.16,0x939048],[.32*r,r*1.17,0xaf9858],[r,r*.74,0x718644]],7,-1);
      }
      if(d>1&&i===4&&(j===1||j===3))capsule(m,points[i],az+Math.PI,d);
    }
  }
}
