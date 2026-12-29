// Local metres. The compact and the observation passes visit the same stem
// stations. All variation below this scale uses a separate random sequence.
import {BufferGeometry, Color, Float32BufferAttribute, Vector3} from '../../vendor/three.module.js';
import {leafCoordinates} from '../plant-cuticle.js';

export const tau=2*Math.PI;
export const up=new Vector3(0,1,0);
export const radial=(a,h=0,r=1)=>new Vector3(Math.cos(a)*r,h,Math.sin(a)*r);
export const mix=(p,q,t)=>p.clone().lerp(q,t);
export const offset=(p,u,d)=>p.clone().addScaledVector(u,d);
export const along=(a,b)=>b.clone().sub(a).normalize();
export const curve=(a,b,c,t)=>a.clone().multiplyScalar((1-t)**2).addScaledVector(b,2*t*(1-t)).addScaledVector(c,t*t);
export function randomStream(seed){
  let s=seed|0;
  return ()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
}

const palette=new Map();
export function dye(code){
  if(code?.isColor)return code;
  if(!palette.has(code))palette.set(code,new Color(code));
  return palette.get(code);
}
export const blend=(a,b,t)=>dye(a).clone().lerp(dye(b),t);
export const shade=(a,amount)=>dye(a).clone().multiplyScalar(amount);

// Rings start on the upper side of a twig. A bird can therefore keep
// standing on exactly the same point when the finer model arrives.
export function frame(axis){
  const side=axis.clone().cross(Math.abs(axis.y)>.995?radial(0):up).normalize();
  const normal=side.clone().cross(axis);
  return angle=>normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
}

export function sprig(detail,seed){
  const positions=[], colours=[], indices=[], surfaces=[], organs={};
  const random=randomStream(seed),high=detail===2;
  function vertex(p,c,value=1){
    const rgb=dye(c);
    colours.push(rgb.r*value,rgb.g*value,rgb.b*value);
    return positions.push(p.x,p.y,p.z)/3-1;
  }
  function join(start,n,closed=false){
    for(let i=0;i<n-1+(closed?1:0);i++){
      const j=start+i,k=start+(i+1)%n;
      indices.push(j,k,j+n,k,k+n,j+n);
    }
  }
  function sheet(steps,width,type,section,pointed=false){
    const a=positions.length/3;
    // A lanceolate blade can end in a single point. Keep the original
    // cross-sections between the tips, including the vein coordinates.
    if(pointed){
      const rows=Array(steps+1).fill(width);
      rows[0]=rows[steps]=1;
      surfaces.push([a,0,rows,type,null,true]);
    }else if(type)surfaces.push([a,width,steps+1,type]);
    let prior;
    for(let i=0;i<=steps;i++){
      const emit=section(i/steps,i),row=positions.length/3;
      if(pointed&&(i===0||i===steps))emit(0);
      else for(let j=0;j<width;j++)emit(2*j/(width-1)-1,j);
      if(pointed&&i===1)for(let j=0;j<width-1;j++)indices.push(a,row+j+1,row+j);
      else if(pointed&&i===steps)for(let j=0;j<width-1;j++)indices.push(prior+j,prior+j+1,row);
      else if(i)join(prior,width);
      prior=row;
    }
  }
  // Each station supplies its own centre, radius and hue. A common
  // reference normal avoids a sudden twist around near-vertical stems.
  function sweep(rings,n,type=0,angle=0,flute=0,lobes=4,pole=null){
    const first=positions.length/3;
    if(type){
      // Long limbs and tiny terminal buds have the same UV budget. Give
      // the older cane a physical grain pitch, independent of ring count.
      let path;
      if(type===7){
        path=[0];
        for(let i=1;i<rings.length;i++)path.push(path[i-1]+rings[i][0].distanceTo(rings[i-1][0]));
      }
      surfaces.push([first,0,new Array(rings.length).fill(n),type,path]);
    }
    const axis=along(rings[0][0],rings[rings.length-1][0]);
    const basis=pole??frame(axis)(angle);
    let previous=axis;
    for(let k=0;k<rings.length;k++){
      const [p,r,c]=rings[k];
      const direction=rings.length===2?axis:along(rings[Math.max(0,k-1)][0],rings[Math.min(k+1,rings.length-1)][0]);
      // Crown and throat share a centre where the surface folds in.
      // Keep the tangent when two stations differ only in radius.
      if(direction.lengthSq()<.01)direction.copy(previous);
      // A flower wall returns on itself at the rim. Reversing the
      // order of the next ring there weaves a disc across the mouth.
      // Keep the axis of the section continuous through that turn.
      if(direction.dot(previous)<0)direction.negate();
      previous=direction;
      const tangent=direction.clone().cross(basis);
      if(tangent.lengthSq()<1e-8)tangent.crossVectors(direction,radial(0));
      tangent.normalize();
      const normal=tangent.clone().cross(direction);
      for(let i=0;i<n;i++){
        const a=i*tau/n;
        const radius=r*(1+flute*Math.cos(lobes*a));
        const q=offset(p,normal,radius*Math.cos(a)).addScaledVector(tangent,radius*Math.sin(a));
        vertex(q,c,.94+.06*Math.sin(3*a+.71*k)+.17*flute*Math.cos(a*lobes));
      }
      if(k)join(first+(k-1)*n,n,true);
    }
  }
  function tube(p,q,r,s,c,d=c,n=4){
    sweep([[p,r,c],[q,s,d]],n);
  }
  function bead(p,axis,r,h,c,d=c,n=high?8:5){
    sweep([[offset(p,axis,-h),r*.06,shade(c,.66)],[offset(p,axis,-h*.54),r*.82,c],
      [p,r,blend(c,d,.53)],[offset(p,axis,h*.66),r*.78,d],[offset(p,axis,h),r*.07,d]],n);
  }
  function hair(p,tip,width,c,d){
    const k=vertex(p.clone().sub(width),c,.65);
    vertex(p.clone().add(width),c);
    vertex(tip,d,1.2);
    indices.push(k,k+1,k+2);
  }
  // Sample the actual fluted or folded surface. For a small bract, a
  // cylindrical approximation can put the entire hair outside the cup.
  function bristles(seed,amount,axis,out,h,colour,tip,emit){
    const start=indices.length;
    emit();
    if(!high)return;
    const rnd=randomStream(seed),area=[];
    const point=i=>new Vector3().fromArray(positions,3*indices[i]);
    let size=0;
    for(let i=start;i<indices.length;i+=3){
      const p=point(i),u=point(i+1).sub(p),v=point(i+2).sub(p);
      const normal=u.clone().cross(v);
      const weight=normal.length();
      if(weight<1e-16)continue;
      // Outward for a closed sweep follows the generator's winding.
      if(out&&normal.dot(out)<0)normal.negate();
      area.push({p,u,v,normal:normal.normalize(),end:size+=weight});
    }
    if(!size)return;
    for(let i=0;i<amount;i++){
      const pick=(i+rnd())*size/amount;
      const {p,u,v,normal}=area.find(face=>face.end>=pick);
      const a=Math.sqrt(rnd()),b=rnd();
      const root=offset(p,u,a*(1-b)).addScaledVector(v,a*b);
      const tangent=normal.clone().cross(axis).normalize();
      const top=offset(root,normal,h*(.36+.62*rnd())).addScaledVector(axis,h*(.62*rnd()-.07))
        .addScaledVector(tangent,h*(rnd()-.5)*.58);
      hair(root,top,tangent.multiplyScalar(h*(.033+.035*rnd())),colour,tip);
    }
  }
  function fold(root,left,mid,right,end,pigment,k){
    const a=vertex(root,pigment,.47*k);
    vertex(left,pigment,.76*k);
    if(!high){
      vertex(right,pigment,.88*k);
      vertex(end,pigment,1.27*k);
      indices.push(a,a+2,a+1, a+1,a+2,a+3);
      return;
    }
    vertex(mid,pigment,1.35*k);
    vertex(right,pigment,.86*k);
    vertex(end,pigment,1.21*k);
    indices.push(a,a+2,a+1, a,a+3,a+2, a+1,a+2,a+4, a+2,a+3,a+4);
  }

  function mark(label,p){(organs[label]??=[]).push(p.clone());}
  function finish(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('color',new Float32BufferAttribute(colours,3));
    g.setIndex(indices);
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    g.userData.organs=organs;
    return leafCoordinates(g,surfaces);
  }
  return {high,random,vertex,sheet,sweep,tube,bead,hair,bristles,fold,mark,finish};
}

// A pale midrib, flexure along the vein and a rolled or scalloped edge.
// The whole shoot is visible in the walking mesh. The lens adds rows to
// that same blade without shifting the node, direction or terminal bud.
const blades={
  fuchsia:{width:.265,petiole:.14,size:.628,base:.66,tip:.82,roll:.19},
  ribes:{width:.326,petiole:.21,size:.89,base:1.15,tip:.52,roll:.33},
  brachyotum:{width:.176,petiole:.07,size:.82,base:.52,tip:.94,roll:.64},
  oreocallis:{width:.226,petiole:.14,size:.97,base:.98,tip:.49,roll:.22},
  miconia:{width:.098,petiole:.08,size:.71,base:.62,tip:.77,roll:.74},
  casha:{width:.285,petiole:.1,size:.52,base:.84,tip:.54,roll:.45},
  ranas:{width:.242,petiole:.16,size:1,base:.74,tip:.87,roll:.27},
};
export function blade(m,key,p,az,length,rise,pigment,exposed=false,random=m.random){
  const {petiole,size,base,tip,roll,width}=blades[key];
  const {vertex,high}=m;
  const angle=az+.46*(random()-.5),bend=(random()-.5)*.34,twist=(random()-.5)*1.16;
  const span=length*size*(.95+.1*random());
  const r=span*width*(.86+.23*random());
  const yaw=radial(angle),left=radial(angle+Math.PI/2),axis=radial(angle,rise+.52*(random()-.5)).normalize();
  const foot=offset(p,axis,span*petiole);
  const baseTone=blend(pigment,random()<.2?0x8b622e:0x34532a,.08+.25*random());
  const light=.54+.47*random()+(exposed?.09:0);
  const gold=blend(baseTone,0xb5a549,.09+random()*.24);
  const pendant=key==='fuchsia'||key==='ribes';
  const flare=pendant?.043+.069*random():random()*.1+.11;
  const droop=pendant?.061+.153*random():.13+.24*random();
  const section=key==='ribes'||key==='casha',fine=high&&exposed;
  if(!high&&!exposed){
    // Very small folded leaves need two triangles from a few metres.
    // Retain the same outer tip and lateral curve as on the lens mesh.
    const end=offset(p,axis,span).addScaledVector(up,-span*droop).addScaledVector(left,r*bend);
    const mid=offset(p,axis,span*.55).addScaledVector(up,span*(flare-droop*.25));
    const edge=left.clone().applyAxisAngle(axis,twist*.26);
    const fold=offset(mid,up,-roll*r*.67);
    m.fold(p,offset(fold,edge,-r),mid,offset(fold,edge,r),end,baseTone,light);
    return;
  }
  const rows=high?(exposed?(section?16:9):key==='casha'?4:section?7:key==='miconia'?4:5):3,columns=fine||high&&key==='ranas'&&p.y>1.88?5:3;
  const currant=key==='ribes';
  const stalk=Math.min(.00145,.024*span);
  if(high||exposed)m.tube(p,foot,stalk,.7*stalk,0x885038,baseTone,3);
  // Growth of the lamina can turn through a right angle over a few
  // centimetres. Keep the curl perpendicular to each successive station.
  const ripple=angle*5+twist*17;
  const dimple=Math.sin(ripple*4.3);
  const wear=light<.76&&dimple>.41;
  const widthSteps=columns;
  const fringe=fine&&key==='brachyotum'?[]:null;
  const stations=pendant&&high?(fine?currant?16:13:currant?9:10):rows;
  m.sheet(stations,widthSteps,key==='brachyotum'?8:key==='miconia'?6:1,t=>{
    const h=4*t*(1-t);
    const centre=offset(high||exposed?foot:p,axis,span*t*(high||exposed?1-petiole:1))
      .addScaledVector(left,r*bend*t*t).addScaledVector(up,span*(h*flare-droop*t*t));
    const tangent=pendant||key==='brachyotum'?axis.clone().multiplyScalar(1-petiole)
      .addScaledVector(up,4*(1-2*t)*flare-2*droop*t)
      .addScaledVector(left,2*width*bend*t).normalize():axis;
    const turn=twist*(t-.26)+(pendant?.145*Math.sin(ripple+6*t):0);
    const side=left.clone().addScaledVector(tangent,-left.dot(tangent)).normalize().applyAxisAngle(tangent,turn);
    const n=(pendant||key==='brachyotum'?side:left).clone().cross(tangent).normalize();
    // Smooth changes in breadth, with a small residual tip to keep the
    // vertex normals well defined on the upturned rim.
    let shape=(2*t)**base*(2-2*t)**tip;
    if(currant){
      // Shallow rounded lobes, widest near the end of the blade.
      const scallop=.5+.5*Math.cos(21.6*t-3.55+.29*Math.sin(ripple));
      shape*=1.0-(fine?.167:.11)*scallop**2+.033*Math.sin(9*t+ripple);
    }
    if(key==='casha')shape*=1+.14*Math.cos(t*16*Math.PI);
    const breadth=(shape+.014)*r;
    const tone=blend(baseTone,gold,t*t);
    return u=>{
      const rim=Math.abs(u);
      const q=offset(centre,side,u*breadth*(1+u*bend*.42));
      q.addScaledVector(n,-breadth*roll*(.3*rim+.7*rim**2.9));
      q.addScaledVector(yaw,breadth*rim*(currant?.17:.045));
      if(pendant||key==='brachyotum'){
        // Tension between the midrib and the margin. Stagger the two
        // edges, and dry out an occasional older rim on one side.
        const rippleAt=Math.sin(t*(fine?15:10.6)+u*2.1+ripple);
        q.addScaledVector(n,breadth*rim*(.078*rippleAt-.049*dimple-.035*rim));
        q.addScaledVector(side,u*breadth*(.038*rippleAt+.021*Math.cos(15*t+ripple)));
        q.addScaledVector(tangent,.028*u*breadth*Math.cos(11*t+ripple));
        const lesion=wear&&u>.67?Math.max(0,rippleAt*.69+.27):0;
        if(lesion)q.addScaledVector(side,-lesion*breadth*.07);
        if(fringe&&rim>.998&&t>.1&&t<.97){
          // Save the edge *after* rolling and damage. Emitting hair
          // earlier would break the sheet's contiguous vertex rows.
          const wave=Math.sin(27*ripple+14*t+9*u);
          const h=(.00030+.00017*wave)*Math.min(1,span*113);
          const end=offset(q,n,h*.63).addScaledVector(side,u*h).addScaledVector(tangent,h*(.63+.3*dimple));
          if(wave>.074)fringe.push([q,end,tangent.clone().multiplyScalar(.000056+.000012*wave)]);
        }
        const colour=lesion?blend(tone,0x98502f,lesion):tone;
        vertex(q,colour,light*(.64+.37*Math.sqrt(t))*(1.18-.21*rim+.053*u+.081*rippleAt*rim));
      }else vertex(q,tone,light*(.74+.26*Math.sqrt(t))*(1.21-.31*rim+.068*u));
    };
  },high&&key==='brachyotum');
  if(fringe)for(const [p,tip,width] of fringe)m.hair(p,tip,width,0xad9b66,0xeed8b5);
}


// The back of the crown can be right behind a flower in the camera.
// Use the same endpoints and centre fold as its compact silhouette.
// Sweep a curved edge between them without drawing another random number.
export function backBlade(m,key,root,left,middle,right,tip,ink,light){
  if(!m.high)return m.fold(root,left,middle,right,tip,ink,light);
  const axis=along(root,tip);
  const edge=along(left,right);
  const normal=edge.clone().cross(axis).normalize();
  const half=left.distanceTo(right)*.5;
  const arch=middle.clone().sub(mix(root,tip,.5));
  const phase=71*root.z+53*root.y+125*root.x;
  const turn=.43*Math.sin(phase),currant=key==='ribes';
  const parallel=key==='brachyotum'||key==='miconia';
  const n=parallel?4:currant?5:6;
  m.sheet(n,3,key==='brachyotum'?8:parallel?6:1,t=>{
    const h=4*t*(1-t);
    const centre=mix(root,tip,t).addScaledVector(arch,h)
      .addScaledVector(edge,.18*turn*half*h);
    const width=.019+Math.sin(t*Math.PI)**(currant?.66:.79)
      *(currant?.67+.76*t:key==='oreocallis'?.78+.52*t:.97+.058*Math.cos(7*t+phase));
    const side=edge.clone().applyAxisAngle(axis,(t-.49)*turn);
    return u=>{
      const b=half*width;
      const q=offset(centre,side,u*b*(1+.056*u*Math.sin(9*t+phase)));
      const fold=.2-.091*Math.cos(6*t+phase+u);
      q.addScaledVector(normal,-fold*u*u*b).addScaledVector(axis,b*(.075*u+.06*u*u));
      m.vertex(q,ink,light*(.57+.48*Math.sqrt(t)+.17*(1-u*u)+.06*u));
    };
  },key==='brachyotum');
}

// Piecewise station interpolation matters. A straight branch bowed into a
// curve without moving the axils leaves every petiole hanging in midair.
export function cane(m,a,b,r,s,wood,flush,n=5,amplitude=.09,chain=null){
  const dir=along(a,b);
  const len=a.distanceTo(b),facing=frame(dir);
  const seed=49*a.x+178*b.z+14*a.y;
  const surge=facing(seed);
  const cross=facing(seed+1.58);
  const count=len>.24?8:len>.10?6:4;
  const rings=[];
  for(let i=0;i<=count;i++){
    const t=i/count,d=4*t*(1-t)*len*amplitude;
    const p=mix(a,b,t).addScaledVector(surge,d*(.76+.19*Math.cos(4*t+seed)))
      .addScaledVector(cross,d*(.42*Math.sin(t*5.85+seed)));
    const swell=i===0?1.23:i===1?1.03:i===count?1.08:1+.061*Math.sin(9*i+seed);
    rings.push([p,(r+(s-r)*t)*swell,
      shade(blend(wood,flush,t*t),.9+.1*t+.09*Math.cos(seed+7*i))]);
  }
  if(chain){
    // A continuous axis uses each ring at a fork once, retaining
    // any local bulge without laying two open cylinders over a knot.
    if(chain.length)chain.push(...rings.slice(1));
    else chain.push(...rings);
  }else m.sweep(rings,n+(m.high?2:0),7,seed,.081,3);
  return t=>{
    const j=Math.min(count-1,Math.floor(t*count));
    return mix(rings[j][0],rings[j+1][0],t*count-j);
  };
}

// Pale guard hairs grow from the surface and lean toward the apex.
// Their short, irregular spacing prevents a regular brush silhouette.
export function velvet(m,p,q,r0,r1,n,h,colour,tip,seed=0){
  if(!m.high)return;
  const dir=along(p,q),basis=frame(dir),rnd=randomStream(4901+seed*45373);
  for(let i=0;i<n;i++){
    const t=rnd(),a=tau*rnd(),u=basis(a),v=basis(a+tau/4);
    const start=mix(p,q,t).addScaledVector(u,(r0*(1-t)+r1*t)*.93);
    const end=offset(start,u,h*(.41+.73*rnd())).addScaledVector(dir,h*(rnd()-.17))
      .addScaledVector(v,(rnd()-.5)*h);
    m.hair(start,end,v.multiplyScalar(h*.082),colour,tip);
  }
}
