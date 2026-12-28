import * as T from '../../vendor/three.module.js';

// Small field props share one vertex-colour draw per moving part.
// Everything here is made in local metres. Forward is -Z, up is +Y.
function sculpt(){
  const positions=[],inks=[],ink=new T.Color();
  function tri(a,b,c,color,light=1){
    positions.push(...a,...b,...c);
    ink.set(color).multiplyScalar(light);
    for(let i=0;i<3;i++)inks.push(ink.r,ink.g,ink.b);
  }
  function quad(a,b,c,d,color,light=1){
    tri(a,b,c,color,light);
    tri(a,c,d,color,light);
  }
  function part(shape,center,scale,rotation,color){
    const transform=new T.Matrix4().compose(new T.Vector3(...center),new T.Quaternion()
      .setFromEuler(new T.Euler(...rotation)),new T.Vector3(...scale));
    shape.applyMatrix4(transform);
    emit(shape,color);
  }
  function emit(shape,color){
    const attr=shape.attributes.position,v=new T.Vector3();
    const p=i=>v.fromBufferAttribute(attr,shape.index?shape.index.getX(i):i).toArray();
    const n=shape.index?.count??attr.count;
    for(let i=0;i<n;i+=3)tri(p(i),p(i+1),p(i+2),color,.93+.07*Math.cos(Math.floor(i/6)*5));
    shape.dispose();
  }
  function rod(a,b,r,color,r2=r,segments=7){
    const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
    const shape=new T.CylinderGeometry(r2,r,dir.length(),segments);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    const mid=start.lerp(end,.5);
    shape.translate(mid.x,mid.y,mid.z);
    emit(shape,color);
  }
  const box=(at,size,ink,rotation=[0,0,0])=>part(new T.BoxGeometry(),at,size,rotation,ink);
  const bead=(at,size,ink,rotation=[0,0,0])=>part(new T.IcosahedronGeometry(1,1),at,size,rotation,ink);
  function finish(name,unlit=false){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(inks,3));
    geometry.computeVertexNormals();
    const Material=unlit?T.MeshBasicMaterial:T.MeshLambertMaterial;
    const mesh=new T.Mesh(geometry,new Material({vertexColors:true,side:T.DoubleSide}));
    mesh.name=name;
    return mesh;
  }
  return {quad,tri,rod,box,bead,finish};
}

export function shelter(){
  const {quad,tri,rod,box,bead,finish}=sculpt();
  const pole=0x273333,rope=0xe6b975,skirt=0x244641;
  // Two crossed hoops support a taut fly. The open vestibule faces the walker.
  const profile=(t,end)=>[1.07*Math.cos(t),1.36*Math.sin(t),end*(1.15+.16*Math.cos(2*t))];
  for(let j=0;j<18;j++){
    const a=j*Math.PI/18,b=(j+1)*Math.PI/18;
    const p=profile(a,1),q=profile(b,1),r=profile(b,-1),s=profile(a,-1);
    const ink=j===0||j===17?skirt:j<4||j>13?0xbd5627:0xe18b33;
    quad(p,q,r,s,ink,.9+.1*Math.sin(j*3));
    tri(p,q,[0,.03,1],j<5||j>12?0xc6592d:0x152a2e);
    tri(s,r,[0,.03,-1],0x9f5029);
    rod(p,q,.018,pole);rod(r,s,.018,pole);
    if(j>3 && j<14)rod([p[0],p[1]+.012,p[2]],[q[0],q[1]+.012,q[2]],.009,rope);
  }
  for(const s of [-1,1]){
    quad([s*1.05,.1,-1.27],[s*1.05,.1,1.27],[s*1.08,-.42,1.27],[s*1.08,-.42,-1.27],skirt);
    rod([.68*s,.99,1.18],[.43*s,.04,1.31],.014,rope);
    tri([.68*s,.99,1.18],[.43*s,.04,1.31],[1.04*s,.04,1.32],0xf09a39);
    for(const d of [-1,1]){
      rod([s*.91,.71,d*1.22],[s*1.42,-.06,d*1.51],.008,rope);
      rod([s*1.42,-.3,d*1.51],[s*1.42,.035,d*1.51],.026,pole);
    }
    rod([s*.74,1.06,-1.15],[s*.74,1.06,1.15],.016,skirt);
  }
  box([0,-.19,0],[2.13,.4,2.61],skirt);
  box([0,.042,1.18],[1,.045,.36],0x3a545a);
  bead([-.14,.094,1.15],[.28,.078,.145],0x5c8287);
  // Boot pair and lantern.
  for(const x of [.49,.63]){
    bead([x,.09,1.39],[.072,.085,.155],0x522e20);
    bead([x,.035,1.39],[.08,.032,.154],0x252d2b);
    rod([x,.08,1.33],[x,.196,1.33],.068,0x77402a);
  }
  rod([0,.83,1.113],[0,1.26,1.04],.009,pole);
  rod([0,.81,1.13],[0,.94,1.13],.072,0xffda83);
  rod([0,.94,1.13],[0,1,1.13],.092,pole,.044);
  const tent=finish('Camp · flysheet and vestibule');
  const bulb=new T.Mesh(new T.SphereGeometry(.063,10,8),new T.MeshBasicMaterial({color:0xffe5a5,toneMapped:false}));
  bulb.position.set(0,.874,1.168);
  tent.add(bulb);
  return tent;
}

export function campSeat(){
  const {rod,box,finish}=sculpt();
  for(const s of [-1,1]){
    rod([.88,-.2,1.7+s*.093],[.88,.3,1.7+s*.093],.06,0x643820);
    rod([1.53,-.2,1.7+s*.093],[1.53,.3,1.7+s*.093],.06,0x643820);
    box([1.21,.31,1.7+s*.093],[.92,.087,.173],0xac7040);
  }
  rod([1.46,.35,1.7],[1.46,.48,1.7],.068,0x246975);
  rod([1.46,.479,1.7],[1.46,.486,1.7],.069,0xf2dfb9);
  rod([1.46,.486,1.7],[1.46,.489,1.7],.058,0x30160e);
  return finish('Split wood bench and enamel cup');
}

export function kayak(){
  const {quad,rod,bead,finish}=sculpt();
  const section=t=>{
    const w=.405*Math.pow(Math.max(.00004,Math.cos(t*Math.PI/2)),.62);
    const z=t*1.74,h=.17+.13*t**4;
    return [[-w*.65,-.1,z],[-w,.052,z],[-w*.89,h,z],[0,h+.034,z],[w*.89,h,z],[w,.052,z],[w*.65,-.1,z]];
  };
  for(let i=0;i<26;i++){
    const a=section(i/13-1),b=section((i+1)/13-1);
    for(let j=0;j<6;j++)quad(a[j],b[j],b[j+1],a[j+1],
      j===0||j===5?0x153337:j===2||j===3?0xf9a434:0xb94722);
    for(const k of [2,4])rod(a[k],b[k],.012,0x293638);
    if(i===0||i===25)quad(a[0],a[6],a[4],a[2],0xbb5622);
  }
  bead([0,.209,-.06],[.36,.074,.61],0x293536);
  bead([0,.231,-.06],[.32,.061,.55],0x101b20);
  // Deck rigging, roll bag and hatch sit on the bow in first person.
  rod([0,.2,-1.22],[0,.265,-1.22],.147,0x293536,.13,16);
  rod([0,.264,-1.22],[0,.273,-1.22],.092,0x57605b,.09,16);
  bead([0,.258,-.78],[.225,.11,.21],0x216977);
  for(const s of [-1,1]){
    rod([s*.17,.204,-.57],[s*-.17,.37,-.81],.013,0x202e2e);
    rod([s*-.17,.37,-.81],[s*.17,.223,-1.02],.013,0x202e2e);
    rod([s*.23,.197,-.81],[s*.17,.37,-.81],.013,0x202e2e);
  }
  const hull=finish('Lake kayak');
  const paddle=sculpt();
  const arms=[];
  const sleeve=sculpt();
  sleeve.rod([0,0,0],[0,0,1],.061,0x28625e,.101,12);
  for(const [z,end,color,r] of [[0,.042,0x693a2b,.063],[.042,.062,0xffb54e,.065],
    [.062,.103,0x1b4140,.066],[.103,.126,0x87a99a,.069],[.126,.149,0x1b4140,.071]]){
    sleeve.rod([0,0,z],[0,0,end],r,color,r+.002,12);
  }
  const arm=sleeve.finish('Paddling jacket');
  paddle.rod([-1,0,0],[1,0,0],.022,0x69462b);
  for(const s of [-1,1]){
    paddle.rod([s*.385,0,0],[s*.66,0,0],.027,0x182524);
    paddle.bead([s*1.12,0,0],[.31,.097,.025],0xf7bb4d);
    paddle.rod([s*.87,0,0],[s*1.31,0,0],.020,0xa55027,.013);
    // Grip follows the shaft. Sleeves pivot at the wrists so the bottom
    // of the stroke cannot carry both elbows through the deck.
    const x=s*.516;
    paddle.bead([x,.018,.042],[.074,.053,.061],0xb16d32);
    for(let i=0;i<4;i++){
      const u=x+s*(i-1.5)*.031;
      paddle.bead([u,.038,-.005],[.018,.021,.044],i%2?0xc48042:0xc07734);
      paddle.bead([u,.012,-.039],[.017,.036,.018],0x764330);
    }
    paddle.bead([x-s*.056,-.012,.019],[.026,.031,.054],0x885131,[.56,-.38*s,0]);
    const mesh=arm.clone();
    arms.push({mesh,wrist:new T.Vector3(x,.012,.082),elbow:new T.Vector3(s*.41,.36,-.045)});
    hull.add(mesh);
  }
  const blade=paddle.finish('Double paddle');
  hull.add(blade);
  const forward=new T.Vector3(0,0,1),span=new T.Vector3();
  function grip(){
    for(const {mesh,wrist,elbow} of arms){
      mesh.position.copy(wrist).applyQuaternion(blade.quaternion).add(blade.position);
      span.subVectors(elbow,mesh.position);
      mesh.scale.z=span.length();
      mesh.quaternion.setFromUnitVectors(forward,span.normalize());
    }
  }
  return {hull,blade,grip};
}

export function specimen(kind){
  const {bead,rod,tri,box,finish}=sculpt();
  if(kind==='wood'){
    rod([-.18,0,0],[.18,0,0],.059,0x65391e,.047,11);
    for(const s of [-1,1]){
      rod([s*.179,0,0],[s*.183,0,0],s<0?.051:.042,0xefbe76);
      rod([s*.182,0,0],[s*.185,0,0],.022,0xbf8149);
    }
    for(let j=0;j<10;j++){
      const y=Math.cos(j*2.4),z=Math.sin(j*2.4);
      rod([-.162,.056*y,.056*z],[.13,.048*y,.048*z],.007,j%2?0x995930:0x42241b,.002);
    }
    rod([.05,.031,0],[.12,.115,-.013],.028,0x6c3d28,.019);
    rod([.12,.115,-.013],[.122,.118,-.013],.015,0xeabb7b);
  }else if(kind==='grass'){
    for(let i=0;i<38;i++){
      const y=Math.sin(i*2.4),z=Math.cos(i*2.4),l=.153+.044*Math.cos(i*4);
      rod([-l,.046*y,.052*z],[0,.021*y,.021*z],.006,i%2?0x727329:0xc8ac55);
      rod([0,.021*y,.021*z],[l,.061*y,.044*z],.006,i%3?0xc7a058:0xabac60,.001);
    }
    rod([-.024,0,0],[.024,0,0],.032,0x743927);
  }else if(kind==='crystal'){
    bead([0,-.038,0],[.121,.054,.099],0x343943);
    for(let j=0;j<12;j++){
      const a=j*2.4,d=.015+.057*j/12,x=d*Math.sin(a),z=d*Math.cos(a);
      const h=.141-d*.9+.02*Math.cos(j);
      const point=angle=>[x+.019*Math.cos(angle),h*.62,z+.019*Math.sin(angle)];
      for(let i=0;i<6;i++){
        const b=point(i*Math.PI/3),c=point((i+1)*Math.PI/3);
        tri(b,c,[x*1.45,h,z*1.45],i%2?0xcda8ee:0xf0dae6);
        const g=[b[0]*.72,-.017,b[2]*.72],f=[c[0]*.72,-.017,c[2]*.72];
        tri(g,b,c,i%2?0x8662b3:0xae88ed);tri(g,c,f,i%2?0x8662b3:0xae88ed);
      }
    }
  }else if(kind==='cache'){
    box([0,0,0],[.38,.26,.29],0x315853);
    box([0,.131,0],[.404,.044,.314],0xc6782b);
    for(const x of [-.123,.123])box([x,.01,0],[.04,.273,.296],0x242e27);
    box([0,.049,.153],[.071,.072,.02],0xebb556);
    box([0,.165,0],[.14,.015,.041],0xfff2cb);
    box([0,.165,0],[.041,.015,.14],0xfff2cb);
  }else{
    bead([0,0,0],[.121,.075,.096],0x52626a,[.18,.15,.3]);
    for(let i=0;i<20;i++){
      const p=t=>[.033*Math.sin(t)*.91-.006,.078*Math.sin(t),.093*Math.cos(t)];
      rod(p(i*.314),p((i+1)*.314),.005,0xe6c98e);
    }
  }
  return finish(kind);
}

export function hoofprints(){
  const {bead,finish}=sculpt();
  for(const s of [-1,1]){
    bead([s*.032,0,0],[.029,.007,.082],0xe2ba73,[0,-.19*s,0]);
    bead([s*.032,.004,.002],[.023,.006,.072],0x371f14,[0,-.19*s,0]);
    bead([s*.033,0,.101],[.014,.005,.018],0x462e16);
  }
  return finish('Cloven tracks',true);
}
export function dispose(root){
  root.removeFromParent();
  root.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();});
}
