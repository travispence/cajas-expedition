import * as T from '../vendor/three.module.js';

// First-person trail glove. Sections run towards the fingertips in mm,
// with angle zero over the back of the hand. The inner thumb panel, the
// four finger gussets and the shell compress independently of the wrist.
const tau=2*Math.PI;
const round=x=>Math.sign(x)*Math.pow(Math.abs(x),.82);
const bump=x=>Math.exp(-x*x);

function grain(){
  const n=128,pixels=new Uint8Array(n*n*4);
  let seed=1271;
  for(let i=0;i<n*n;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const c=156+(seed>>>26)+((seed>>>8)&31);
    pixels.set([c,c,c,255],4*i);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

export function makeVisitorGlove(){
  const group=new T.Group(),geometry=new T.BufferGeometry();
  const positions=[],colours=[],uv=[],index=[],joins=[];
  const tint=new T.Color();
  function point(x,y,z,u,v,colour,light=1){
    positions.push(x*.001,y*.001,z*.001);
    uv.push(u,v);
    tint.set(colour).multiplyScalar(light).toArray(colours,colours.length);
    return positions.length/3-1;
  }

  // Shared normals across the rounded panels. Tilt the cross-section
  // through each joint so a curled finger keeps its thickness.
  function panels(rows,n,loops,paint,part){
    let length=0;
    const rings=[];
    for(const [k,[x,y,z,w,h]] of rows.entries()){
      const prev=rows[Math.max(0,k-1)],next=rows[Math.min(rows.length-1,k+1)];
      const tilt=Math.atan2(next[1]-prev[1],prev[2]-next[2]);
      length+=Math.hypot(x-prev[0],y-prev[1],z-prev[2]);
      const ring=[];
      for(let j=0;j<=n;j++){
        const i=j>n/2?j-n:j,a=tau*i/n;
        let side=round(Math.sin(a)),top=round(Math.cos(a));
        if(part==='palm'){
          // Widen the dorsal panel from the wrist to the four knuckles.
          const t=T.MathUtils.smoothstep(k,12,rows.length-1);
          const slot=T.MathUtils.clamp(Math.asin(Math.sin(a))/(tau*16/n),-1,1);
          side+=(.954*slot-side)*t;
          top+=(Math.sign(Math.cos(a))*(1-.36*slot*slot)-top)*t;
          if(Math.abs(i)===18){side=Math.sign(i);top=0;}
          if(Math.abs(Math.abs(i)-18)===1)top*=1-.53*t;
        }
        const [colour,light,rise=0,shift=0]=paint(k,i,side,top,a,length);
        const dy=(h+rise)*top,dz=shift;
        const id=point(x+(w+rise)*side,y+dy*Math.cos(tilt)+dz*Math.sin(tilt),
          z+dy*Math.sin(tilt)-dz*Math.cos(tilt),loops*j/n,length/21,colour,light);
        ring.push(id);
        if(j&&k){
          const b=id-n-1;
          index.push(b-1,b,id-1,id-1,b,id);
        }
      }
      rings.push(ring);
      joins.push([ring[0],ring[n]]);
    }
    for(const start of [rings[0][0],rings.at(-1)[0]]){
      if(start===rings[0][0]?part==='finger':part==='palm')continue;
      for(let j=1;j<n-1;j++){
        if(start===rings[0][0])index.push(start,start+j+1,start+j);
        else index.push(start,start+j,start+j+1);
      }
    }
    return rings;
  }

  const shell=0x2c6561,storm=0x194541,edging=0x90aaa0;
  const hide=0xc1844b,suede=0x835032,piping=0x603923,thread=0xe6bb7b;
  panels([
    [95,-225,320,99,102],[72,-141,224,87,91],[56,-101,173,75,79],
    [47,-77,149,73,77],[42,-66,138,76,77],[39,-60,132,70,67],
    [36,-54,125,69,71],[33,-47,116,71,72],[30,-41,108,66,64],
    [28,-36,102,62,60],[26,-32,96,64,62],[25,-30,93,65,63],
    [23,-27,88,64,62],[22,-25,85,63,61],[20,-22,80,61,59],
    [18,-18,73,59,55],[17,-16,69,58,54],[16,-14,65,54,50],
    [15,-12,62,47,43],
  ],32,17,(k,i,x,y,a,l)=>{
    const seam=k===11||k===12;
    const folded=k<10?1:.26;
    const fold=folded*(3.6*Math.sin(6*a+.007*l)+2.3*Math.cos(11*a+.018*l)+1.8*Math.sin(3*a-.054*l));
    const colour=seam?edging:k>=14||k===9||k===10||k===13?storm:shell;
    return [colour,(k===5||k===9||k>=17?.55:1)*(.99+fold*.044),fold,folded*4.7*Math.sin(3*a+.041*l)];
  });

  const palm=panels([
    [16,-13,68,50,47],[15,-11,61,54,45],[14,-9,57,54,43],
    [12,-7,54,52,40],[11,-6,51,51,39],[10,-5,47,49,36],
    [9,-4,41,45,31],[8,-4,38,44,30],[7,-3,35,43,28],
    [6,-3,32,45,29],[5,-3,28,44,27],[4,-3,24,43,25],
    [3,-3,15,46,25],[2,-2,6,48,24],[0,-1,-7,50,23],
    [-1,0,-17,51,22],[-1,1,-26,51,20],[-2,1,-33,50,19],
    [-2,1,-41,49,18],
  ],72,14,(k,i,x,y,a)=>{
    const u=50*x;
    const ridge=(bump((u+33)/9)+bump((u+10)/9)+bump((u-13)/9)+bump((u-35)/8));
    const knuckle=4.7*(ridge-.55)*bump((k-17)/4)*Math.max(0,y);
    const pinch=2.35*Math.sin(13*a+.41*k)*bump((k-8)/3);
    const flute=.83*bump((k-14)/3.1)*Math.sin(14*a-.34*k);
    const roll=(.56*Math.sin(4*a+1.7*k)+.47*Math.cos(7*a-.94*k))*bump((k-13)/4);
    const panel=k<=6,edge=k===3;
    const shade=k===8||k===11||k===1?.58:k===5||k===7?.76:1;
    const base=panel?(edge?0xf8b65b:k>3?0x824630:piping):y<.17?suede:hide;
    return [base,shade*(.99+.101*knuckle+.115*pinch+.18*flute+.146*roll),knuckle+pinch+roll+flute,
      k<=6?-3.7*x:-(k-14)*.9*x*x];
  },'palm');
  const back=palm.at(-1);

  const roots=[];
  function digit(rows,kind){
    const thumb=kind==='thumb',detail=kind==='index';
    const sectors=thumb?16:24;
    const panel=panels(rows,sectors,4,(row,i,x,y,a)=>{
      const k=thumb?row:row+3;
      const seam=Math.abs(i)===(thumb?3:5);
      const recess=thumb?(k===0?.34:k===1?.48:k===2?.69:1)
        :1-.43*bump((k-3)/2.8)*Math.pow(Math.abs(x),2);
      const joint=detail?bump((k-8)/2)+bump((k-14)/1.5):bump((k-4)/1.9);
      const crease=joint*(.86*Math.sin(2*a+2.82*k)+.53*Math.cos(4*a-1.45*k));
      const colour=seam?piping:y<.1?suede:hide;
      return [colour,recess*(.96+.072*y+.25*crease+.164*bump((row-rows.length+3)/2)),crease];
    },thumb?null:'finger');
    if(!thumb)roots.push(panel[0]);
    return panel;
  }

  const first=digit([
    [-34,4,-52,13.2,14],
    [-35,5,-56,13,13],[-36,6,-61,12.9,12.7],[-37,8,-69,12.6,12.3],
    [-38,10,-76,12.7,12.3],[-38,11,-80,12.7,12.6],[-38,12,-84,12.6,12.5],
    [-38.5,13,-89,12.1,12],[-39,14,-96,11.6,11.5],[-39,15,-102,11.5,11.3],
    [-39.5,15.8,-107,11.5,11.1],[-40,16,-111,11.6,11.3],[-40,16.4,-115,11.6,11.2],
    [-40.2,16.5,-120,11.2,11],[-40.5,16.5,-125,10.9,10.6],
    [-40.5,16.2,-130,9.2,9.4],[-40.5,15.7,-133,6.1,6.7],[-40.5,15,-135,2.4,3],
  ],'index');
  // The other fingers bend progressively, with the little finger set
  // lower at the heel of the palm. The thumb turns in towards the pads.
  for(let i=0;i<3;i++){
    const x=-9+i*23,r=12.6-i*.84,d=i===2?12:i*4;
    const rows=[
      [0,-54,r+1,14],
      [-5,-63,r,13.5],[-10,-70,r,13],[-16,-76,r,13],[-23,-78,r,12.9],
      [-32,-78,r-.4,12],[-40,-74,r-1,11],[-46,-66,r-1,11],
      [-48,-58,r-1.3,10.6],[-47,-51,r-2,9],[-45,-46,r-4,6],[-43,-44,3,3],
    ].map(([y,z,w,h],k)=>[x-2.4*bump((k-3)/3)-i*.1*(k+3),y-i*1.83,
      z+d*Math.min(.99,(k+3)*.17),w-i*.17,h-i*.49]);
    digit(rows);
  }
  const thumb=digit([
    [-18,-9,39,22,22],[-31,-8,24,22,23],[-39,-8,14,21,22],[-45,-9,4,19,19],
    [-52,-10.5,-4,17.9,17.1],[-59,-12.5,-13,16.2,15.8],[-63,-14.5,-23,15.6,15.1],
    [-64,-15.5,-28,15.8,15],[-64,-16.5,-34,15.1,14.4],[-63,-18,-41,14.7,14.2],
    [-60,-19,-48,14,13.3],[-58,-20,-53,11.7,11],[-56,-21,-56,8,7],[-55,-22,-58,3,3],
  ],'thumb');

  // The cuff ends in a single loop. Split it into four at the finger
  // webs and sew each interior side to its neighbour, keeping the palm
  // and the pointing finger one continuous surface across the knuckle.
  function join(a,b){
    for(let d=0;d<3;d++){
      const value=(positions[3*a+d]+positions[3*b+d])*.5;
      positions[3*a+d]=positions[3*b+d]=value;
    }
    joins.push([a,b]);
  }
  for(let r=0;r<3;r++)for(let i=4;i<=8;i++)join(roots[r][i],roots[r+1][24-i]);
  const border=[];
  for(const ring of roots)border.push(...ring.slice(20,24),...ring.slice(0,4));
  border.push(...roots[3].slice(4,8));
  for(let j=3;j>=0;j--)border.push(...roots[j].slice(8,16));
  border.push(...roots[0].slice(16,20));
  for(let j=0;j<72;j++){
    const a=back[(j+56)%72],b=back[(j+57)%72],c=border[j],d=border[(j+1)%72];
    index.push(a,b,c,c,b,d);
  }

  // A thread follows the edge of the gusset, including the bend in the
  // index. Keep each stitch short enough to follow a change of radius.
  function at(ring,i){return new T.Vector3().fromArray(positions,3*ring[i<0?i+ring.length-1:i]).multiplyScalar(1000);}
  function stitches(rings,i){
    for(let k=2;k<rings.length-1;k++){
      const p=at(rings[k],i),q=at(rings[k+1],i);
      const side=at(rings[k],i+1).sub(at(rings[k],i-1)).normalize();
      const normal=new T.Vector3().crossVectors(side,q.clone().sub(p)).normalize();
      const count=Math.max(1,Math.round(p.distanceTo(q)/4.6));
      for(let s=0;s<count;s++){
        const start=positions.length/3;
        for(const u of [.13,.86])for(const v of [-.38,.38]){
          const b=p.clone().lerp(q,(s+u)/count).addScaledVector(side,v).addScaledVector(normal,.18);
          point(b.x,b.y,b.z,.5,.5,thread);
        }
        index.push(start,start+1,start+2,start+2,start+1,start+3);
      }
    }
  }
  stitches(palm,-8);
  stitches(palm,8);
  stitches(thumb,-2);
  stitches(first,-4);
  stitches(first,4);

  // Locate the six tarsal tips on actual vertices of the leather. Work
  // back from the contact points into the butterfly's original mm rig.
  const turn=new T.Quaternion().setFromEuler(new T.Euler(.15,.275,-.032,'YXZ'));
  const body=turn.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2));
  const feet=[at(first[5],-1),at(first[8],-2),at(first[12],-3),
    at(first[5],3),at(first[8],2),at(first[12],1)];
  const centre=feet.reduce((sum,v)=>sum.add(v),new T.Vector3()).multiplyScalar(1/6);
  const origin=centre.clone().sub(new T.Vector3(8,-13,0).applyQuaternion(body));
  const inverse=body.invert();
  const pads=feet.map(p=>p.clone().sub(origin).applyQuaternion(inverse).toArray());

  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const color=new T.Float32BufferAttribute(colours,3);
  geometry.setAttribute('color',color);
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal'),left=new T.Vector3(),right=new T.Vector3();
  for(const [a,b] of joins){
    left.fromBufferAttribute(normals,a).add(right.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,left.x,left.y,left.z);
    normals.setXYZ(b,left.x,left.y,left.z);
  }
  const fabric=new T.MeshStandardMaterial({roughness:.87,map:grain(),vertexColors:true,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,fabric);
  group.add(mesh);
  group.name='Trail glove';
  const shadow=[];
  for(const ring of first)for(const [i,j] of ring.entries()){
    const p=at(ring,i);
    const amount=.41*Math.exp(-((p.x-centre.x)**2/101+(p.z-centre.z)**2/396))*
      T.MathUtils.smoothstep(p.y,11,20);
    if(amount>.001)shadow.push([j,amount]);
  }
  let last=0;
  function contact(weight){
    if(weight===last)return;
    last=weight;
    for(const [i,amount] of shadow){
      const light=1-weight*amount;
      color.setXYZ(i,colours[3*i]*light,colours[3*i+1]*light,colours[3*i+2]*light);
    }
    color.needsUpdate=true;
  }
  return {group,turn,pads,tip:origin.multiplyScalar(.001),contact};
}
