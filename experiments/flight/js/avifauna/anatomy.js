// Cajas field rig, in metres. Keep the beak and eyes on their rigid pivot.
// As in the Turquoise Jay, only the mantle blends the body and head joints.
import * as T from '../../vendor/three.module.js';

const lerp=T.MathUtils.lerp;
const mix=T.MathUtils.smoothstep;
const V=(...p)=>new T.Vector3(...p);

// The park is about 30 km across. A joint sent to the GPU in world space is
// rounded to a millimetre near Llaviucu, enough to bury an eyebrow in a
// 14 mm head. Keep every joint in the frame of the mesh it bends, and let
// the ordinary model-view matrix carry the distance to the camera.
class NearSkeleton extends T.Skeleton {
  constructor(bones,inverses,skin){super(bones,inverses);this.skin=skin;}
  near(i){
    return joint.multiplyMatrices(this.skin.frame,this.bones[i].matrixWorld).multiply(this.boneInverses[i]);
  }
  update(){
    for(let i=0;i<this.bones.length;i++)this.near(i).toArray(this.boneMatrices,i*16);
    if(this.boneTexture)this.boneTexture.needsUpdate=true;
  }
}
const joint=new T.Matrix4(),rested=new T.Vector3(),moved=new T.Vector3();
export class NearSkin extends T.SkinnedMesh {
  constructor(geometry,material,bones,inverses){
    super(geometry,material);
    this.frame=new T.Matrix4();
    this.bindMode=T.DetachedBindMode;
    this.bind(new NearSkeleton(bones,inverses,this),new T.Matrix4());
  }
  updateMatrixWorld(force){
    super.updateMatrixWorld(force);
    this.frame.copy(this.matrixWorld).invert();
  }
  // Ray casts and exports. Blend after leaving world space here too. Weights
  // that miss one by 3e-8 would otherwise move a feather by .4 mm.
  applyBoneTransform(index,target){
    const {skinIndex,skinWeight}=this.geometry.attributes;
    rested.copy(target);target.set(0,0,0);
    for(let k=0;k<4;k++){
      const weight=skinWeight.getComponent(index,k);
      if(weight)target.addScaledVector(moved.copy(rested).applyMatrix4(this.skeleton.near(skinIndex.getComponent(index,k))),weight);
    }
    return target;
  }
}

function skullRows(sp){
  return [
    [-.40,-.965,1.055,.887],[-.23,-1.075,1.083,.929],[-.064,-1.105,1.1,.938],
    [.13,-1.08,1.09,.93],[.22,-1.04,1.07,.914],
    ...(sp.featheredFace||sp.browRows?[[.302,-1.009,1.05,.884],[.37,-.98,1.025,.85],
      [.437,-.948,.997,.823],[.501,-.914,.96,.794]]:[[.37,-.98,1.025,.85]]),
    [.56,-.873,.928,.766],[.72,-.714,.811,.634],[.852,-.526,.625,.48],
    [.947,-.298,.413,.3],[.98,-.148,.241,.16],[.995,.045,.045,0],
  ];
}

// Sample the same meridians as the head mesh in normalized skull
// coordinates. The outer eyelid has to tuck into the cheek on both
// sides of its curve, including the corner nearest the bill.
function onCheek(rows,y,z){
  const hi=Math.max(1,rows.findIndex(row=>row[0]>y)),lo=hi-1;
  const t=(y-rows[lo][0])/(rows[hi][0]-rows[lo][0]);
  const between=field=>lerp(rows[lo][field],rows[hi][field],t);
  const first=between(1),last=between(2),wide=between(3);
  const cosine=T.MathUtils.clamp(1-2*(z-first)/(last-first),-1,1);
  const a=Math.PI/12,j=Math.floor(Math.acos(cosine)/a);
  const f=(cosine-Math.cos(a*j))/(Math.cos(a*(j+1))-Math.cos(a*j));
  return wide*lerp(Math.sin(a*j),Math.sin(a*(j+1)),f);
}

// A patch of coloured feathers on the side of the face. An ellipse in
// height and depth is laid over the real cheek, so an eyebrow follows the
// skull instead of standing off it. Portraits break up its outer edge.
export function facePatch({sp,at,portrait},side,[y0,z0,high,deep,tilt=0],color){
  const {r,up,forward}=sp.head,rows=skullRows(sp);
  const n=portrait?30:10,rings=portrait?4:2;
  const points=[],colors=[],index=[],ink=new T.Color(color);
  const cos=Math.cos(tilt),sin=Math.sin(tilt);
  for(let j=0;j<=rings;j++)for(let i=0;i<(j?n:1);i++){
    const a=2*Math.PI*i/n,t=j/rings;
    const fray=portrait&&j===rings?1+.05*Math.sin(5*a)+.035*Math.sin(9*a+1):1;
    const h=high*t*fray*Math.sin(a),d=deep*t*fray*Math.cos(a);
    const y=y0+h*cos-d*sin,z=z0+h*sin+d*cos;
    points.push(side*(onCheek(rows,y,z)+.019+.014*(1-t*t)),y,z);
    colors.push(ink.clone().multiplyScalar(portrait?1-.13*t+.08*(i%2):1));
    if(!j)continue;
    const row=k=>k?1+(k-1)*n:0,next=(i+1)%n;
    const face=(p,q,s)=>side>0?index.push(p,q,s):index.push(p,s,q);
    if(j===1)face(0,1+next,1+i);
    else {
      face(row(j-1)+i,row(j-1)+next,row(j)+i);
      face(row(j-1)+next,row(j)+next,row(j)+i);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(index);geometry.computeVertexNormals();
  return {geometry,matrix:at(0,up,-forward,r),paint:(_x,_y,_z,i)=>colors[i]};
}

// Songbirds, trogons and doves share a simple cone from a distance. Close
// up it becomes two mandibles with an arched culmen, a dark cutting edge
// and nostrils. Short, deep bills arch the most. The root continues into
// the face, and the point stays exactly where the cone ended.
export function hornBill({r,length,color,tip}){
  const arch=T.MathUtils.clamp(2.35-.25*length/r,1.22,1.95);
  const stout=mix(arch,1.3,1.9);
  const horn=new T.Color(color),point=new T.Color(tip??color);
  const seam=horn.clone().multiplyScalar(.2);
  // Across, height and light around one half, from culmen to gonys.
  const half=[[0,1,1.13],[.27,.95,1.09],[.54,.81,1.02],[.78,.59,.97],[.93,.34,.94],[.985,.13,.9],
    [.975,.04,.6],[.93,0,0],[.95,-.05,.62],[.92,-.22,.95],[.77,-.54,.93],[.5,-.82,.9],[.25,-.96,.88],[0,-1,.87]];
  const ring=[...half,...half.slice(1,-1).reverse().map(([x,y,l])=>[-x,y,l])];
  const rows=[-.34*r/length,0,.05,.12,.2,.3,.42,.55,.68,.8,.89,.955,1];
  const points=[],colors=[],index=[],n=ring.length;
  const place=(t,x,y)=>{
    const u=Math.max(0,t),root=t<0?.86:1;
    const upper=r*(1-.9985*u**arch)*(.98-.1*stout*u),lower=r*(1-.9985*u**(.72*arch))*.8;
    const width=r*(1-.9985*u**(.8*arch))*(.93-.1*u);
    // A seed eater's gape turns down as it enters the cheek. Bring the
    // edge back to the axis at the point, which touches flowers and seeds.
    const line=-r*(.05+.2*stout*(1-u)**2)*(1-u);
    const h=y>=0?upper*y+line*(1-y):lower*y+line*(1+y);
    return [x*width*root,h*root,-t*length];
  };
  for(const [j,t] of rows.entries())for(const [i,[x,y,light]] of ring.entries()){
    points.push(...place(t,x,y));
    const ink=light?horn.clone().lerp(point,tip==null?0:mix(t,.62,.86)):seam.clone();
    colors.push(light?ink.multiplyScalar(light*(1-.09*(1-Math.max(0,t))**4)):ink);
    if(!j)continue;
    const k=j*n+i,l=j*n+(i+1)%n;
    index.push(k-n,k,l,k-n,l,l-n);
  }
  for(const side of [-1,1]){
    const first=colors.length;
    for(let i=0;i<9;i++){
      const a=(i-1)*Math.PI/4,edge=i?1:0;
      const t=.17+edge*.052*Math.cos(a),y=.5+edge*.105*Math.sin(a);
      // Follow the ring's own shoulder at this height, a hair outside it.
      const x=y>.59?.78-.24*(y-.59)/.22:.93-.15*(y-.34)/.25;
      points.push(...place(t,side*(x+.02),y+.012));
      colors.push(seam.clone().multiplyScalar(i?1.5:.6));
      if(i)side>0?index.push(first,first+1+i%8,first+i):index.push(first,first+i,first+1+i%8);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(index);g.computeVertexNormals();
  g.userData.ink=colors;
  return g;
}

// Each section spans chest to spine. Its plane turns progressively from
// cross-body at the rump to near-horizontal beneath the eye. Neck length,
// alignment and width come from the species, including the tall grebe.
function mantleSections(sp) {
  const [w,h,l]=sp.body,{r,up,forward}=sp.head;
  const tilt=-.55*sp.stance;
  const headBind=new T.Matrix4().makeRotationX(tilt).setPosition(0,.62*h,-.78*l);
  const body=(y,z)=>V(0,y*h,z*l);
  const skull=(y,z)=>V(0,up+y*r,-forward+z*r).applyMatrix4(headBind);
  const face=skull(-.4,-.965),nape=skull(-.4,1.055);
  const neck=Math.min(.84*w,sp.head.neck ?? .85*r);
  const hummer=sp.blurWings, swim=sp.swimmer;
  const shoulder=body(.97,-.19), crop=body(-.59,-.89);
  const sections=[
    [body(.13,1.16),body(.13,1.16),0,0],
    [body(-.03,1.1),body(.34,1.12),.32*w,0],
    [body(-.26,.91),body(.58,.93),.59*w,0],
    [body(-.56,.66),body(.78,.64),.78*w,0],
    [body(-.83,.36),body(.91,.36),.91*w,0],
    [body(-.974,.05),body(.947,.10),.978*w,0],
    [body(-1.032,-.22),body(.97,-.05),w,0],
    [body(-1.006,-.48),body(.974,-.135),.986*w,0],
    [body(-.87,-.70),shoulder,.936*w,0],
    [crop,shoulder.clone().lerp(nape,.18),.87*w,.015],
  ];
  if(sp.grebe){
    // The down of the stern wraps the rump. Folded primaries are hidden.
    sections[0]=[body(.20,1.065),body(.20,1.065),0,0];
    sections[1]=[body(-.15,1.033),body(.51,1.032),.426*w,0];
    sections[2]=[body(-.42,.89),body(.71,.937),.701*w,0];
    sections[3]=[body(-.59,.66),body(.824,.64),.843*w,0];
  }
  for(let k=1;k<=4;k++){
    const t=k/5;
    const breast=crop.clone().lerp(face,t);
    breast.z-=l*Math.sin(Math.PI*t)*(swim ? .084:hummer ? .045:.063);
    const back=shoulder.clone().lerp(nape,.18+.82*t);
    if(swim)back.z+=.21*Math.sin(Math.PI*t)*(nape.z-shoulder.z);
    back.y-=h*Math.sin(Math.PI*t)*(swim ? .135:.035);
    const radius=lerp(.87*w,neck,mix(t,0,swim ? .61:.72));
    sections.push([breast,back,lerp(radius,r*.887,mix(t,.68,1)),mix(t,-.06,1)]);
  }
  for(const [y,front,back,radius] of skullRows(sp)){
    const level=sp.guide===93?y-.116*mix(y,.37,.99):y;
    sections.push([skull(level,front),skull(level,back),radius*r,1]);
  }
  return {sections,headBind};
}

export function mantle(sp) {
  const {sections,headBind}=mantleSections(sp);
  const inv=headBind.clone().invert();
  const [w,h,l]=sp.body,{up,forward,r}=sp.head;
  const spinetail=sp.paramoForm==='spinetail';
  const pattern=sp.pattern==='scales'?4:sp.pattern==='heavyBars'?3:sp.pattern==='bars'?2:sp.pattern==='streaks'||spinetail?1:0;
  const count=24,stride=count+1,uv=[],tract=[],points=[],colors=[],weights=[],joints=[],indices=[];
  const local=V(),p=V(),spotted=new T.Color(sp.spots??0);
  const paleShaft=sp.guide===74?new T.Color(.63,.38,.19):null;
  const fullness=[],shade=[],mapping=[],plain=[];
  const pack=q=>Math.max(0,Math.min(255,Math.round(q*98+128)));
  let throat=0,spine=0;
  const bib=sp.guide>=88&&sp.guide<=90;
  const density=(sp.duckSpots?1.749:sp.blurWings?1.41:bib?.57:sp.mantleStreaks?.55:sp.pattern?1.04:2.12)/h;
  for(let j=0;j<sections.length;j++){
    const [front,back,width,bend]=sections[j];
    if(j) {
      throat+=front.distanceTo(sections[j-1][0])*density;
      spine+=back.distanceTo(sections[j-1][1])*density;
    }
    for(let i=0;i<=count;i++){
      const angle=2*Math.PI*i/count-Math.PI;
      const across=Math.sin(angle),a=.5-.5*Math.cos(angle);
      p.lerpVectors(front,back,a);
      p.x=across*width;
      local.copy(p).applyMatrix4(inv);
      const ink=sp.bodyColor(p.x/w,p.y/h,p.z/l).clone();
      const head=sp.headColor(local.x/r,(local.y-up)/r,(local.z+forward)/r);
      ink.lerp(head,mix(j,10,14));
      plain.push(ink.r,ink.g,ink.b);
      // Ordinary rows converge to a single point on top of the skull.
      // Switch to a second coordinate system over the crown, in rest
      // head space. Feather tips point back towards the nape. Pack it
      // into three spare bytes beside the pattern number.
      const cap=j<14?0:mix((local.y-up)/r,.34,.825);
      mapping.push(sp.blurWings?8:pattern,pack(local.x/r),pack((local.z+forward)/r),Math.round(255*cap));
      // Follow the shorter back and longer throat separately. This keeps
      // the texture in place as the bird turns its head to scan.
      const v=lerp(throat,spine,a);
      uv.push(i/count*(sp.duckSpots?10:sp.blurWings?6:sp.pattern?5:11)+.016*v,-v);
      const end=sp.markEnd ?? .28;
      const breast=(1-mix(a,.2,.43))*(sp.pattern?
        (1-mix(p.z/l,end-.18,end+.06))*(1-mix(j,9,12)):mix(j,1,5)*(1-mix(j,14,16)));
      // Grass Wren streaks sit above the scapulars. The two woodpeckers
      // carry their pattern around the flanks and up onto the throat.
      const crownStreaks=spinetail&&sp.pattern&&j>=14;
      const flecks=bib?(1-mix(a,.25,.46))*(1-mix(p.z/l,end-.16,end+.05))*(1-mix(j,14,16)):0;
      const spots=sp.duckSpots?mix(j,1,4)*(sp.female?.473:j<14?.849:sp.guide===3?.411:.652):bib?flecks*(sp.guide===90?.64:.96):crownStreaks?mix(j,18,23)*.87+.095 : sp.mantleStreaks?
        mix(a,.49,.756)*mix(j,1,4)*(1-mix(j,10,15)) :
        pattern>2?(1-mix(a,.34,.56))*(1-mix(p.z/l,end-.14,end+.06))*(1-mix(j,11,14)):
        sp.spots?breast:0;
      // Software notebook portraits shade vertices directly. Keep the
      // spotted breast legible there without allocating a WebGL atlas.
      if(sp.transient&&spots>0){
        const bar=pattern>=2?j%2===0:sp.mantleStreaks?i%2===0:i%2===j%2;
        const pale=crownStreaks&&paleShaft;
        ink.lerp(pale||spotted,(bar ? .76:.09)*spots*(pale?.72:1));
      }
      const flash=sp.blurWings?1-mix(ink.r+ink.g+ink.b,.71,1.54):0;
      // Scarlet scales join the dark markings at the top of #64's bib.
      const red=pattern===4?mix(j,5,9)*mix(a,.03,.25):0;
      // Dark narrow crown streaks in the tit-spinetail, pale ones in
      // the canastero. A few shorter fibres feather the ear coverts.
      if(crownStreaks&&paleShaft)tract.push(paleShaft.r,paleShaft.g,paleShaft.b,.72*spots);
      else if(spinetail&&j>=14&&!crownStreaks)
        tract.push(ink.r*.27,ink.g*.26,ink.b*.24,.28*mix(a,.03,.28)*(1-mix(j,20,25)));
      else tract.push(spotted.r+red*.47,spotted.g,spotted.b,spots>0?spots:-flash);
      points.push(p.x,p.y,p.z);
      colors.push(ink.r,ink.g,ink.b);
      // One shared, reversible morph. Keep bill, skull and tail pivots
      // fixed. Vary down depth, warmth and fleck strength across the flock.
      const patch=.50+.48*Math.sin(a*9+j*.56);
      fullness.push(p.x*.049*(1-bend),p.y*.096*(1-bend)*(1-a),0);
      shade.push(ink.r*(.26*patch+.098),ink.g*(.10*patch+.058),ink.b*(-.21*patch+.037));
      // Swimming birds turn almost 180 degrees to comb the scapulars.
      // A cervical joint keeps the breast from collapsing at half blend.
      const middle=sp.swimmer?Math.min(bend,1-bend)*1.89:0;
      weights.push(1-bend-middle*.5,bend-middle*.5,middle,0);
      joints.push(0,1,middle?2:0,0);
      if(!j||i===count)continue;
      const a0=(j-1)*stride+i,b0=a0+1;
      if(j>1)indices.push(a0,a0+stride,b0);
      if(j<sections.length-1)indices.push(b0,a0+stride,b0+stride);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('tract',new T.Float32BufferAttribute(tract,4));
  g.setAttribute('pattern',new T.Uint8BufferAttribute(mapping,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new T.Float32BufferAttribute(fullness,3)];
  g.morphAttributes.color=[new T.Float32BufferAttribute(shade,3)];
  g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();
  // Weld the two normals at the UV seam over the back.
  const normals=g.attributes.normal;
  for(let i=0;i<normals.count;i+=stride){
    p.fromBufferAttribute(normals,i).add(local.fromBufferAttribute(normals,i+count)).normalize();
    normals.setXYZ(i,p.x,p.y,p.z);
    normals.setXYZ(i+count,p.x,p.y,p.z);
  }
  // Each duplicate at the pole otherwise catches the light separately.
  const crown=normals.count-stride;
  const normal=V();
  for(let i=crown;i<normals.count;i++)normal.add(p.fromBufferAttribute(normals,i));
  normal.normalize();
  for(let i=crown;i<normals.count;i++)normals.setXYZ(i,normal.x,normal.y,normal.z);
  g.userData.toFace=inv;
  // The pigment alone, before any mark is painted over it.
  g.userData.pigment=new T.Float32BufferAttribute(plain,3);
  return g;
}

// A portrait of the same skin. Colour is sampled at the corners of each
// quad, so a brow or cap crossing the coarse rows breaks into steps. Divide
// the neck and head finely and average the pigment around every new corner.
// The surface, joints and texture are interpolated and stay exactly in place,
// so patches, eyelids and the bill keep their seats.
export function fineMantle(sp,coarse) {
  const count=24,stride=count+1,first=8,across=3,columns=count*across;
  const from=coarse.attributes,shade=coarse.morphAttributes.color[0],inv=coarse.userData.toFace;
  const [w,h,l]=sp.body,{up,forward,r}=sp.head,last=from.position.count/stride-1;
  const p=V(),q=V(),ink=new T.Color(),sum=new T.Color(),base=new T.Color();
  // Fractional rows, closer together where the head is tall.
  const rows=[];
  for(let j=first;j<last;j++){
    let span=0;
    for(const i of [6,12,18])span=Math.max(span,p.fromBufferAttribute(from.position,j*stride+i)
      .distanceTo(q.fromBufferAttribute(from.position,(j+1)*stride+i)));
    const n=T.MathUtils.clamp(Math.ceil(span/(.074*r)),1,4);
    for(let k=0;k<n;k++)rows.push(j+k/n);
  }
  rows.push(last);
  const blend=(a,k,j,i)=>{
    const j0=Math.min(last-1,Math.floor(j)),i0=Math.min(count-1,Math.floor(i)),v=j-j0,u=i-i0;
    const {array,itemSize}=a,n=(j0*stride+i0)*itemSize+k,m=n+stride*itemSize;
    return (array[n]*(1-u)+array[n+itemSize]*u)*(1-v)+(array[m]*(1-u)+array[m+itemSize]*u)*v;
  };
  const pigment=(j,i)=>{
    p.set(blend(from.position,0,j,i),blend(from.position,1,j,i),blend(from.position,2,j,i));
    q.copy(p).applyMatrix4(inv);
    let x=q.x/r,y=(q.y-up)/r,z=(q.z+forward)/r;
    // Loose barbs cross a colour boundary by about a millimetre.
    const ruffle=.013*Math.sin(47*z+19*x)+.008*Math.sin(83*z-31*y);
    z+=.011*Math.sin(39*y+23*x);y+=ruffle;p.y+=ruffle*r;
    return ink.copy(sp.bodyColor(p.x/w,p.y/h,p.z/l)).lerp(sp.headColor(x,y,z),mix(j,10,14));
  };
  // What the coarse corners show. Only the difference is added, which
  // preserves any throat marks painted on afterwards. Read the stored value.
  // A corner on a colour boundary can fall on its other side if recomputed.
  const corner=coarse.userData.pigment;
  const names=Object.keys(from),out=Object.fromEntries(names.map(k=>[k,[]])),full=[],warm=[],indices=[];
  for(let n=0;n<first*stride;n++){
    for(const k of names)for(let c=0;c<from[k].itemSize;c++)out[k].push(from[k].getComponent(n,c));
    for(let c=0;c<3;c++){full.push(coarse.morphAttributes.position[0].getComponent(n,c));warm.push(shade.getComponent(n,c));}
  }
  // One look at every corner, then a dense average wherever a neighbour has
  // another colour. Most of a head is plain and needs no second look.
  const wide=columns+1,seen=new Float32Array(rows.length*wide*3);
  for(const [m,j] of rows.entries())for(let i=0;i<wide;i++)pigment(j,i/across).toArray(seen,3*(m*wide+i));
  const edge=(m,i)=>{
    const n=3*(m*wide+i);
    for(const [dm,di] of [[-1,0],[1,0],[0,-1],[0,1],[1,1],[-1,-1],[1,-1],[-1,1]]){
      const y=m+dm,k=3*(y*wide+(i+di+columns)%columns);
      if(y>=0&&y<rows.length&&Math.max(Math.abs(seen[n]-seen[k]),Math.abs(seen[n+1]-seen[k+1]),Math.abs(seen[n+2]-seen[k+2]))>.055)return true;
    }
  };
  for(const [m,j] of rows.entries()){
    const tall=Math.max(j-(rows[m-1]??j),(rows[m+1]??j)-j);
    for(let i=0;i<=columns;i++){
      const u=i/across;
      if(edge(m,i)){
        sum.setRGB(0,0,0);
        for(let s=0;s<25;s++){
          const dj=(s%5-2+.2*(s/5|0)-.4)*.31,di=((s/5|0)-2-.2*(s%5)+.4)*.31;
          sum.add(pigment(T.MathUtils.clamp(j+dj*tall,first,last),((u+di/across)%count+count)%count));
        }
        sum.multiplyScalar(1/25);
      }else sum.fromArray(seen,3*(m*wide+i));
      base.setRGB(...[0,1,2].map(c=>blend(corner,c,j,u)));
      const a=.5-.5*Math.cos(2*Math.PI*u/count-Math.PI),patch=.50+.48*Math.sin(a*9+j*.56);
      for(const k of names){
        const attribute=from[k],start=out[k].length;
        for(let c=0;c<attribute.itemSize;c++)out[k].push(blend(attribute,c,j,u));
        if(k==='normal')p.fromArray(out[k],start).normalize().toArray(out[k],start);
        if(k==='color')for(const [c,channel] of ['r','g','b'].entries())
          out[k][start+c]=Math.max(0,out[k][start+c]+sum[channel]-base[channel]);
        // Iridescence follows the darkness of the pigment beneath it.
        if(k==='tract'&&sp.blurWings&&out[k][start+3]<=0)out[k][start+3]=mix(sum.r+sum.g+sum.b,.71,1.54)-1;
      }
      for(let c=0;c<3;c++)full.push(blend(coarse.morphAttributes.position[0],c,j,u));
      warm.push(sum.r*(.26*patch+.098),sum.g*(.10*patch+.058),sum.b*(-.21*patch+.037));
    }
  }
  const row=m=>first*stride+m*(columns+1);
  for(let j=1;j<first;j++)for(let i=0;i<count;i++){
    const a=(j-1)*stride+i,b=a+stride;
    if(j>1)indices.push(a,b,a+1);
    indices.push(a+1,b,b+1);
  }
  // Fan each last coarse edge out to its three new corners. No vertex lies
  // on the open side of another triangle, so the join cannot leak light.
  for(let i=0;i<count;i++){
    const a=(first-1)*stride+i,b=row(0)+i*across;
    for(let k=0;k<across;k++)indices.push(a,b+k,b+k+1);
    indices.push(a,b+across,a+1);
  }
  for(let m=1;m<rows.length;m++)for(let i=0;i<columns;i++){
    const a=row(m-1)+i,b=row(m)+i;
    indices.push(a,b,a+1);
    if(m<rows.length-1)indices.push(a+1,b,b+1);
  }
  const g=new T.BufferGeometry();
  for(const k of names)g.setAttribute(k,k==='skinIndex'?new T.Uint16BufferAttribute(out[k].map(Math.round),from[k].itemSize)
    :new T.Float32BufferAttribute(out[k],from[k].itemSize));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new T.Float32BufferAttribute(full,3)];
  g.morphAttributes.color=[new T.Float32BufferAttribute(warm,3)];
  g.setIndex(indices);
  g.boundingSphere=coarse.boundingSphere.clone();
  g.userData.toFace=inv;
  return g;
}

export function bindMantle(group,body,head,geometry,material,neck) {
  const bones=[body,head],inverses=[new T.Matrix4(),geometry.userData.toFace];
  if(neck){
    neck.name='Neck';

    bones.push(neck);
    inverses.push(geometry.userData.toFace);
  }
  const mesh=new NearSkin(geometry,material,bones,inverses);
  mesh.name='Body';
  // Include the full scan arc, even if this bird was first drawn head-on.
  mesh.boundingSphere=geometry.boundingSphere.clone();
  mesh.boundingSphere.radius*=1.52;
  body.add(mesh);
  if(neck)body.add(neck);
  group.addEventListener('removed',()=>mesh.skeleton.dispose());
  return mesh;
}

// An almond of orbital skin under a forward-canted cornea. Concentric
// changes in pigment and relief are modelled together so that the iris
// remains visible from the front, without a pupil floating above the eye.
export function orbital({headParts,sp,at,portrait=false},side) {
  const {r,up,forward}=sp.head, ring=sp.orbitalRing;
  const hummer=sp.blurWings;
  const rows=skullRows(sp);
  const points=[],colors=[],indices=[],sides=portrait?24:hummer?18:12;
  const blink=hummer||sp.barkReach?[]:null;
  const iris=hummer?0x35211a:sp.eye, lid=ring??(hummer?0x413834:0x443932), pupil=hummer?0x080709:0x181822;
  const hunter=sp.raptorForm==='hunter';
  const small=sp.featheredFace;
  const size=small ? 1.028 : hunter?1.2:sp.blurWings?1.12:sp.woodlandForm==='toucan' ? .94:1;
  const vertex=(v,u,d,color,light=1,row=-1)=>{
    let seat=0;
    const x0=.802-.161*v+.426*u,z0=-.48+.077*v+.905*u;
    for(let i=0;i<3;i++){
      const x=x0+.891*seat,z=z0-.419*seat;
      const surface=onCheek(rows,hunter?.153+.983*v+.18*seat:.22+.983*v+.18*seat,hunter?.972*z-.235*x:z);
      seat+=.798*(surface-(hunter?.972*x+.235*z+.044:x));
    }
    const skin=T.MathUtils.clamp(seat,-.124,.077);
    d+=skin;
    if(blink){
      // The upper eyelid covers more of the eye. On contact its edge
      // bows down, closing against the lower lid. Lose the corneal glint
      // as it passes under. Record offsets in rigid head coordinates.
      const arc=1-Math.min(1,(u/.186)**2);
      const dv=row>=6?-.026*arc-.19*v:-.068*arc-(row===5?.915:.977)*v;
      const closed=row===-1?-.008:row===5?.045:.048;
      const inset=sp.barkReach&&row<5?.026:0;
      const dd=row>=6?-.004:skin+closed-.026*(1-arc)-d-inset;
      blink.push(side*r*(-.161*dv+.891*dd),r*(.983*dv+.18*dd),r*(.077*dv-.419*dd));
    }
    const x=x0+.891*d;
    const z=z0-.419*d;
    if(hunter)points.push(side*(.972*x+.235*z+.044),.153+.983*v+.18*d,.972*z-.235*x);
    else points.push(side*x,.22+.983*v+.18*d,z);
    const pigment=new T.Color(color).multiplyScalar(light);
    if(row>=5){
      const fringe=sp.headColor(side*x,.22+.983*v+.18*d,z);
      const rim=row===5?.088:row===6?(ring?.057:.49):row===7?(ring?.32:.73):.965;
      pigment.lerp(fringe,rim*(.928+.072*Math.cos(81*u+49*v)));
      pigment.multiplyScalar((ring?.97:.85)+.13*Math.sin(87*v+23*u));
    }
    colors.push(pigment);
  };
  const triangle=(a,b,c)=>indices.push(a,side>0?b:c,side>0?c:b);
  const rings=[
    [0,.073,pupil],[hummer?.104:.083,.058,pupil],[hummer?.115:.093,.055,iris],[.129,.039,iris],
    [.146,.025,0x201f24],[.157,.032,small?0x372e29:lid],[ring?(small?.174:.18):.167,.024,lid],
    [ring?(small?.195:.203):.185,.015,lid],[ring?(small?.213:.234):.208,-.012,lid],
  ];
  for(const [j,[radius,depth,color]] of rings.entries()){
    for(let i=0;i<sides;i++){
      const theta=i*2*Math.PI/sides,y=Math.cos(theta),z=Math.sin(theta);
      const edge=j>=5;
      // In breeding plumage the Andean Gull has interrupted white
      // crescents above and below the dark eye.
      const patch=ring==='#f2eee0'&&edge&&Math.abs(y)<.47;
      // A lighter lower iris under a dark upper lid. Tuck both corners
      // of the lid into the cheek rather than leaving a heavy raised ring.
      const inset=edge?.012*z*z+.003*Math.abs(y):0;
      const light=hummer&&!edge?1-.82*y:j===0?1:j===1?1.08+.16*y:
        j<=3?(.93-.52*y)*(1+.14*Math.sin(7*theta+.57*j)):1-.29*y;
      const lift=(hummer?.027:.078)*z*(1-.68*Math.abs(y));
      vertex(radius*size*(y*(edge ? .873:hummer?.933:.951)+lift),radius*size*z*(edge?1.13:1),depth-inset,patch?0x2d2323:color,
        edge?(small?1+.36*y+.14*Math.sin(5*theta):1+.32*y+.16*z):light,j);
      if(!j)continue;
      const a=j*sides+i,b=j*sides+(i+1)%sides;
      triangle(a-sides,a,b);
      if(j>1)triangle(a-sides,b,b-sides);
    }
  }
  const start=colors.length;
  const gleam=small?1.04:.9;
  vertex(.05,-.037,.073,0xffffff,1.78);
  for(let i=0;i<7;i++){
    const y=Math.cos(i*2*Math.PI/7),z=Math.sin(i*2*Math.PI/7);
    vertex(.05+.023*gleam*y,-.037+.019*gleam*z,.073-.006*y+.004*z,0xfbf2df,1.16);
    triangle(start,start+i+1,start+(i+1)%7+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  headParts.push({geometry,blink,matrix:at(0,up,-forward,r),paint:(_x,_y,_z,i)=>colors[i]});
}

// Tarsus and four continuous, tapered toes. The pads share the original
// ground plane. Only the distal phalanges curl below it on a round bough.
export function foot(sp,at) {
  const points=[],colors=[],indices=[],curl=[];
  const {legHeight:H,legWidth:W,legColor,woodlandForm:kind}=sp;
  const opposable=kind==='toucan'||kind==='parrot'||kind==='trogon'||!!sp.barkReach;
  const vest=kind==='toucan'?new T.Color(0x994a2d):sp.thigh?new T.Color(sp.thigh):sp.bodyColor(.39,-.82,.06);
  const bone=new T.Color(legColor);
  const nail=bone.clone().lerp(new T.Color(0x181821),.84);
  const tube=(rings,n,talon=false,angle=0)=>{
    const start=points.length/3;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    for(const [j,[y,z,rx,ry,pigment,bow=0]] of rings.entries()){
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n,x=rx*Math.cos(a),b=ry*Math.sin(a);
        const depth=talon?z:z+b;
        points.push(x*cos+depth*sin,y+(talon?b:0),depth*cos-x*sin);
        curl.push(-z*sin*bow*.32,-H*bow*.206,-z*cos*bow*.32);
        colors.push(pigment.clone().multiplyScalar(.92+.13*Math.sin(a)));
        if(!j)continue;
        const k=start+j*n+i,l=start+j*n+(i+1)%n;
        if(talon)indices.push(k-n,l,k,k-n,l-n,l);
        else indices.push(k-n,k,l,k-n,l,l-n);
      }
    }
  };
  const w=W*(kind==='toucan' ? .79:sp.blurWings ? .62:.74);
  const footY=-H+1.18*w;
  const scale=bone.clone().multiplyScalar(1.38);
  tube([[.06*H,.146*H,.78*w,.84*w,bone],
    [-.255*H,.21*H,1.14*w,1.04*w,scale],
    [-.319*H,.21*H,1.09*w,1.08*w,bone],
    [-.377*H,.18*H,.83*w,.81*w,scale],
    [-.809*H,.048*H,.71*w,.68*w,bone],
    [footY,0,.97*w,.92*w,scale],[-H+.37*w,0,.5*w,.48*w,bone]],6);
  const scrub=sp.featheredFace;
  const thigh=Math.min(sp.body[0]*(scrub?.235:.268),.41*H);
  const down=(sp.raptorForm ? .48:kind==='toucan' ? .46:sp.blurWings ? .52:scrub ? .273 : .31)*H;
  if(sp.groundProbe){
    // The feathered trouser ends in a short cuff, in front of the
    // exposed hock. Vary the last ring to avoid a hard straight hem.
    const base=points.length;
    tube([[.35*H,-.046*H,thigh*.79,thigh*1.28,vest],
      [.089*H,.051*H,thigh*1.02,thigh*1.56,vest],
      [-down*.55,.129*H,thigh*.89,thigh*1.22,vest.clone().multiplyScalar(.95)],
      [-down,.187*H,1.74*w,1.87*w,vest.clone().multiplyScalar(.76)],
      [-down-.67*w,.205*H,1.23*w,1.22*w,vest.clone().multiplyScalar(.46)]],10);
    for(let i=0;i<10;i++){
      points[base+(40+i)*3+1]-=(i%2?.16:1.38)*w;
      colors[base/3+30+i].multiplyScalar(i%2?1.08:.9);
    }
  }else if(scrub){
    tube([[.46*H,-.09*H,thigh*1.05,thigh*1.65,vest.clone().multiplyScalar(.84)],
      [.13*H,.01*H,thigh*1.12,thigh*1.68,vest],
      [-.1*H,.14*H,thigh*.73,thigh*1.22,vest.clone().multiplyScalar(.57)],
      [-down,.2*H,w*1.26,w*1.61,vest.clone().multiplyScalar(.56)],
      [-down-.5*w,.2*H,w*.89,w*.87,vest.clone().multiplyScalar(.27)]],9);
  }else tube([[.29*H,-.06*H,thigh*.82,thigh*1.35,vest],
    [.042*H,.05*H,thigh,thigh*1.32,vest.clone().multiplyScalar(1.05)],
    [-down*.57,.125*H,thigh*.79,thigh*.88,vest],
    [-down,.185*H,w*1.62,w*1.7,vest.clone().multiplyScalar(.69)],
    [-down-.4*w,.185*H,.53*w,.68*w,vest.clone().multiplyScalar(.57)]],7);
  const firstToe=colors.length;
  const toes=opposable?[[-.39,1],[.39,.89],[Math.PI-.41,.87],[Math.PI+.4,1]]
    :[[-.52,.78],[0,1],[.52,.79],[Math.PI,sp.groundProbe&&sp.gait!=='hop'&&sp.guide!==5?.31:.72]];
  for(const [a,length] of toes){
    const z=-H*length*(sp.raptorForm ? .72:opposable ? .58:sp.blurWings ? .65:.52);
    tube([[footY,0,.69*w,.68*w,bone],
      [footY-.17*w,z*.32,.6*w,.66*w,scale,.08],
      [-H+.72*w,z*.57,.49*w,.49*w,bone,.26],
      [-H+.88*w,z*.72,.55*w,.57*w,scale,.47],
      [-H+.82*w,z*.79,.43*w,.43*w,nail,.62],
      [-H+.61*w,z*.93,.24*w,.27*w,nail,.89],
      [-H+.025*w,z,.025*w,.025*w,nail,1]],4,true,a);
  }
  // Ducks and gulls carry a web between their three front toes. Coot
  // lobes are supplied with their shield in the water family builder.
  if(sp.webbed){
    for(const side of [-1,1]){
      for(let i=0;i<=4;i++){
        const t=i/4,d=.4*H*(1-.22*t-.14*Math.sin(Math.PI*t));
        for(const reach of [.0,.54,1]){
          points.push(side*reach*d*Math.sin(.52*t),footY-.47*w*reach,-reach*d*Math.cos(.52*t));
          colors.push(bone.clone().multiplyScalar(.61+.17*reach));
          const k=colors.length-1;
          if(i&&reach)indices.push(k-4,k-1,k,k-4,k,k-3);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return {geometry,matrix:at(0,0,0),paint:(_x,_y,_z,i)=>colors[i],curl,firstToe};
}

export function bindClaws(leg,part,sp) {
  // Leg ornaments (pufflegs) appended to the foot do not deform.
  const offset=new Float32Array(leg.attributes.position.array.length);
  offset.set(part.curl);
  leg.morphAttributes.position=[new T.BufferAttribute(offset,3)];
  leg.morphTargetsRelative=true;
  if((sp.gait==='hop'&&!sp.groundProbe)||sp.gait==='perch'||!sp.stride)return;
  // Undo the shin's rotation at the ankle with two relative offsets.
  // Stock ground birds can share these across their whole population.
  const depth=new Float32Array(offset.length), height=new Float32Array(offset.length);
  const vertex=leg.attributes.position;
  // Lobes must sweep back with the coot's toes. Preserve the thickness
  // of that whole foot when the ankle unfolds parallel to the tarsus.
  const end=sp.trailingFeet?vertex.count:part.geometry.attributes.position.count;
  const ankle=sp.legHeight-1.18*.74*sp.legWidth;
  const cross=sp.groundProbe&&new Float32Array(offset.length);
  for(let i=part.firstToe;i<end;i++){
    height[i*3+1]=depth[i*3+2]=vertex.getZ(i);
    if(cross)cross[i*3+1]=vertex.getX(i);
    if(sp.trailingFeet){
      depth[i*3+1]=vertex.getY(i)+ankle;
      height[i*3+2]=-depth[i*3+1];
    }
  }
  leg.morphAttributes.position.push(new T.BufferAttribute(height,3),new T.BufferAttribute(depth,3));
  if(cross)leg.morphAttributes.position.push(new T.BufferAttribute(cross,3));
}


// walkToward advances a half-cycle per stride. In stance move the ankle
// that distance backwards in body coordinates so the pads stay planted.
// The other foot swings forward on a lifted arc. Hops have a separate pose.
export function plantFoot(leg,sp,p,phase) {
  const weights=leg.toes.morphTargetInfluences;
  if(weights.length<3)return;
  weights[1]=weights[2]=0;
  if(sp.groundProbe)weights[3]=0;
  if(p.legSwing<=.001 || p.perch || p.cling || p.legTuck>=.02 || p.fold<.9)return;
  const H=sp.legHeight, moving=Math.min(1,p.legSwing/.55);
  const x=Math.asin(Math.sin(phase))/Math.PI, lift=Math.max(0,Math.cos(phase));
  const f=lift>0?mix(x,-.5,.5)-.5:x;
  const travel=sp.stride*f*moving;
  const hill=sp.groundProbe?((p.grade??0)*(leg.hip.position.z-travel)+(p.crossGrade??0)*leg.hip.position.x):0;
  const height=leg.hip.position.y-.204*H*lift*lift*moving-hill;
  const theta=Math.atan2(travel,height);
  leg.hip.rotation.x=theta;
  leg.hip.scale.y=Math.hypot(travel,height)/H;
  const pad=theta+Math.atan(p.grade??0);
  weights[1]=Math.sin(pad)/leg.hip.scale.y;
  weights[2]=Math.cos(pad)-1;
  if(sp.groundProbe)weights[3]=(p.crossGrade??0)/leg.hip.scale.y;
}

// The heron shows only the toes beyond its tail. A coot trails more of
// its lower legs. Rotate the existing ankles through the braking pose,
// then hand the same joints back to the foot plant on touchdown.
export function trailFoot(leg,sp,body,tuck,turn,seat) {
  const {hip,side,toes}=leg;
  const t=T.MathUtils.smoothstep(tuck,0,.94);
  const [w,h,d]=sp.body;
  seat.set(side*w*.268,-h*.332,sp.trailingFeet*d).applyQuaternion(body.quaternion).add(body.position);
  hip.position.lerp(seat,t);
  hip.scale.y+=t*(1-hip.scale.y);
  hip.rotation.set(lerp(hip.rotation.x,-1.535,t),0,0);
  hip.quaternion.premultiply(turn.identity().slerp(body.quaternion,t));
  const angle=1.433*t;
  toes.morphTargetInfluences[1]=Math.sin(angle);
  toes.morphTargetInfluences[2]=Math.cos(angle)-1;
}

// The Miconia feeding spur points along the bird's axis, through the
// centre of the foot pair. The grey-blue toes must oppose one another
// across its crown. Dimensions below are local millimetres from the seat.
// Both stance and reach share identical digits and ankle positions.
export function fruitFoot(side) {
  function build(reach) {
    const positions=[],colours=[],indices=[],claws=[];
    const brown=new T.Color(0x874329),skin=new T.Color(0x708799),nail=new T.Color(0x24232c);
    function segment(knots,n,paint) {
      let right;
      const rows=knots.map(([x,y,z])=>V(x,y,z));
      for(let j=0;j<knots.length;j++){
        const p=rows[j], [, , ,r,h=r]=knots[j];
        const along=(rows[j+1]??p).clone().sub(rows[j-1]??p).normalize();
        right??=Math.abs(along.y)<.76?V(0,1,0):V(1,0,0);
        const around=along.clone().cross(right).normalize();
        right=around.clone().cross(along).normalize();
        const start=positions.length/3;
        for(let i=0;i<n;i++){
          const a=2*Math.PI*i/n;
          const point=p.clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(around,h*Math.sin(a));
          point.multiplyScalar(.001).toArray(positions,positions.length);
          if(!reach)paint(j,a).toArray(colours,colours.length);
          if(!j)continue;
          const k=start+i,l=start+(i+1)%n;
          indices.push(k-n,l-n,k,k,l-n,l);
        }
      }
    }
    // One foot carries the forward load and the other braces farther up
    // the bough. The hock travels with the breast as it reaches forward.
    const x=side*8,z=-side*12;
    const y=side===1?-1.92:-3.56;
    const shin=side*(16.5+.8*reach),heel=16-(10-side*1.65)*reach+z*.42;
    const shank=[[x,y,z,2.8],[x,y+2.2,z+.61,3.92]];
    for(let i=1;i<9;i++){
      const t=i*.1;
      const r=2.92+.57*Math.cos(2*Math.PI*t)+.2*(i%2);
      shank.push([lerp(x,shin,t),lerp(y+2.2,37,t),lerp(z+.61,heel,t),r,r*1.09]);
    }
    shank.push([shin,37,heel,4.24],[shin,41,heel-.95,4.75],[shin,47,heel-3,3]);
    segment(shank,7,(j,a)=>skin.clone().multiplyScalar(.65+.17*Math.cos(a)+.38*(j%2)));
    const firstPlume=positions.length/3,thigh=side*19;
    segment([[thigh,86,-6-9*reach,10,15],[thigh,67,-3-7*reach,16,20],
      [thigh,53,heel*.53-4,13.5,16.3],[shin,42,heel*.9,10,12],
      [shin,36,heel,6.9,7.8],[shin,34,heel,3.8,4.5]],10,
      (j,a)=>brown.clone().multiplyScalar(1.08-.111*j+.16*Math.sin(5*a)));
    // Overlapping chestnut tips break the outline where the feathers
    // run over the back of the hock. Each vane leans toward the tail.
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5+.16*side;
      const start=positions.length/3;
      const drop=1.6*Math.sin(i*2.64+side);
      function point(offset,h,rx,rz,along,light){
        positions.push(.001*(shin+rx*Math.cos(a+offset)),h*.001,
          .001*(heel+rz*Math.sin(a+offset)+along));
        if(!reach)brown.clone().multiplyScalar(light+.09*Math.cos(3*a)).toArray(colours,colours.length);
      }
      point(-.42,55,13,15.4,-10,.88);
      point(.42,55,13,15.4,-10,.84);
      point(-.42,39+drop,9.1,11.1,-1,.88);
      point(.42,39+drop,9.1,11.1,-1,.9);
      point(0,46+drop,12.1,14.7,-4,1.21);
      point(-.22,33.4+drop,6.2,7.8,1,.79);
      point(.17,34+drop,6.2,7.8,1,.78);
      for(const j of [0,1,4,0,4,2,4,1,3,2,4,5,4,6,5,4,3,6])indices.push(start+j);
    }
    const toeStart=positions.length/3;
    // Zygodactyl grip. The longer outer toes pass around the flank of
    // the wood. The shorter pair engages the ridge between ankles.
    const routes=side>0 ?
      [[15,-33,-14.31,-.58],[-6,-38,-5,1.62],[16.5,8,-15.38,.93],[3,11,-3.65,2.78]] :
      [[-18.32,-8,-14.33,.53],[-4,-12,-3.28,3.07],[-19.31,33,-16.61,-1.65],[6,36,-13.96,.69]];
    for(const [i,[u,v,w,bow]] of routes.entries()){
      const outer=i%2===0;
      const arc=outer?side*1.9:-side*1.8;
      const stations=[0,.21,.36,.50,.61,.7,.79,.89,.962,1];
      const widths=[2.48,2.13,1.87,2.18,1.83,2.04,1.51,1.08,.58,.08];
      const rings=stations.map((t,k)=>{
        const a=Math.sin(t*Math.PI);
        const s=t+.07*t*t-.114*mix(t,.87,1);
        const bridge=side===1&&outer?(i===0?2.6:4.9)*(t-.46)*a:0;
        return [lerp(x,u,t)+arc*a+bridge,lerp(y,w,t*t)+bow*a+bridge,
          lerp(z,v,s),widths[k]*(outer?1:.9)];
      });
      claws.push(positions.length/3+(rings.length-1)*5);
      segment(rings,5,(j,a)=>(j<6?skin:nail).clone().multiplyScalar(.8+.21*Math.cos(a)+.21*(j%2)));
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    if(!reach){
      // The same neutral relief used by the folded wing reads as small
      // scutes when compressed along the shaft. Leave the nails smooth.
      const uv=new T.BufferAttribute(new Float32Array(2*g.attributes.position.count),2);
      for(let i=0;i<toeStart;i++){
        const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
        if(i<firstPlume)uv.setXY(i,84*z+36*x,-141*y+33*z);
        else uv.setXY(i,38*z+16*y+17*x,-30*y+8*z);
      }
      g.setAttribute('uv',uv);
      g.userData.claws=claws;
      g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    }
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const rest=build(0),lean=build(1);
  for(const name of ['position','normal'])rest.morphAttributes[name]=[lean.attributes[name]];
  rest.computeBoundingSphere();
  return rest;
}
