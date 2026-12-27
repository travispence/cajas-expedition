import * as T from '../../vendor/three.module.js';
import { stageHeight } from './channel.js';
import { shadowVertex, shadowFragment } from './surface.js';

const columns=17, rows=10, budget=16, step=5;
const per=columns*rows, faces=(columns-1)*(rows-1)*6;
const tile=x=>Math.floor(x/48);
const key=(x,z)=>x+65536*z;

// A drop needs a continuous, descending patch of the actual wet sheet.
// A channel break, weir in the opposite direction, junction or ford cannot
// be spanned by an airborne ribbon, even when two stations nearly touch.
export function spillSites(streams) {
  const {position:p,flowing,transit,current,river,junction}=streams.mesh.geometry.attributes;
  const sites=[];
  const count=streams.sections*step;
  const wet=i=>flowing.getX(i)>.5 && junction.getX(i)<.24 && river.getW(i)>.035;
  const span=(a,b)=>Math.hypot(p.getX(b)-p.getX(a),p.getZ(b)-p.getZ(a));
  const stepGrade=i=>{
    const j=i+step;
    if(j>=count || !wet(i) || !wet(j) || transit.getX(j)<=transit.getX(i))return 0;
    const length=span(i,j), distance=current.getY(j)-current.getY(i);
    if(length<.04 || length>2.84 || distance<.001 || Math.abs(distance-length)>.18)return 0;
    return (p.getY(i)-p.getY(j))/length;
  };
  for(let i=1;i+step<count;i+=step) {
    if(stepGrade(i)<.39)continue;
    let j=i+step;
    while(j-i<7*step && stepGrade(j)>.32 && span(i,j+step)<2.7)j+=step;
    const height=p.getY(i)-p.getY(j),length=span(i,j);
    const bend=river.getX(i)*river.getX(j)+river.getY(i)*river.getY(j);
    const before=i===1 ? 0 : stepGrade(i-step), after=stepGrade(j);
    const slope=height/length;
    // A continuous rock slide carries broken current. Only throw
    // water clear where the grade actually breaks at a lip or a pool.
    const ledge=slope>Math.max(.38,.24+Math.min(before,after)*1.55);
    if(ledge && height>.26 && length>.18 && bend>.86)sites.push({lip:i,foot:j});
    i=j-step;
  }
  return sites;
}

const vertexShader=`
  ${shadowVertex}
  attribute vec4 sheet;
  attribute vec3 reach;
  uniform vec4 uStages[5];
  uniform float uFlowTime[5];
  varying vec4 v;
  varying float fade;
  void main(){
    int type=int(reach.x);
    float phase=sheet.y-uFlowTime[type];
    float high=uStages[type].x;
    float q=sheet.z;
    vec3 p=position;
    p.y+=${stageHeight}*high*reach.z;
    float ribs=sin(phase*33.+3.4*sheet.x)+.51*sin(phase*48.-13.*sheet.x);
    p.y+=q*(1.-q)*(.022+.019*high)*ribs;
    waterShadowAt(p);
    fade=(1.-smoothstep(27.,44.,distance(p,cameraPosition)))*reach.y;
    v=vec4(sheet.x,phase,q,sheet.w);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`;
const fragmentShader=`
  ${shadowFragment}
  uniform sampler2D grainMap;
  uniform vec3 uSky;
  varying vec4 v;
  varying float fade;
  void main(){
    vec2 q=v.xy;
    vec3 veil=texture2D(grainMap,q*vec2(3.1,2.4)/256.).rgb;
    q.x+=.053*(veil.b-.5)*(.23+v.z);
    vec3 stripe=texture2D(grainMap,q*vec2(17.,5.7)/256.).rgb;
    vec3 spray=texture2D(grainMap,q*vec2(52.,24.)/256.).rgb;
    float rim=abs(v.w)+.14*(veil.g-.5);
    float foot=smoothstep(.58,.98,v.z);
    float light=.41*veil.g+.38*stripe.r+.21*spray.b;
    float strand=smoothstep(.29,.71,light+.08*foot);
    float white=smoothstep(.25,.94,light+.13*stripe.b+.085*foot);
    vec3 c=mix(vec3(.15,.35,.39),vec3(.94,.985,.99),white);
    c*=sqrt(uSky)*(1.1+.17*(spray.g-.5));
    c*=mix(vec3(1.),vec3(.57,.67,.74),waterShadow());
    float alpha=(1.-smoothstep(.41,.86,rim))*(.08+.78*strand)*fade;
    float fall=v.z+.165*(stripe.b-.5)+.12*(veil.b-.5);
    alpha*=smoothstep(.0,.18,fall)*(1.-smoothstep(.64,1.,fall));
    alpha*=smoothstep(.0,.085,v.z)*(1.-smoothstep(.88,1.,v.z));
    gl_FragColor=vec4(c,alpha);
  }`;

// A bent ledge can sit higher than the free arc between its two ends.
// Use the actual diagonal of each wet quad, including the nearby channel
// cut. Subtracting the local origin keeps centimetre precision at altitude.
function spillSupport(coord,lip,foot) {
  const planes=[];
  function face(i,j,k) {
    const x=coord(i,0),z=coord(i,2),y=coord(i,1);
    const u=coord(j,0)-x,v=coord(j,2)-z,s=coord(k,0)-x,t=coord(k,2)-z;
    const det=u*t-v*s;
    if(Math.abs(det)<1e-7)return;
    planes.push({x,z,y,a:t/det,b:-s/det,c:-v/det,d:u/det,y1:coord(j,1)-y,y2:coord(k,1)-y});
  }
  for(let i=lip;i<foot;i+=step)for(let j=i-1;j<=i;j++) {
    face(j,j+step,j+1);
    face(j+1,j+step,j+step+1);
  }
  return (x,z)=>{
    let top=-Infinity;
    for(const f of planes) {
      const dx=x-f.x,dz=z-f.z;
      const u=f.a*dx+f.b*dz,v=f.c*dx+f.d*dz;
      if(u>=-1e-5 && v>=-1e-5 && u+v<=1.00001)top=Math.max(top,f.y+u*f.y1+v*f.y2);
    }
    return top;
  };
}

// One small, reusable batch for the player's valley. The points follow
// a parabola between each lip and its receiving pool, with a different
// launch angle for each strand. The water remains closed underneath.
export function spillSheets(group,streams,uniforms) {
  const a=streams.mesh.geometry.attributes, p=a.position;
  const bins=new Map();
  for(const site of spillSites(streams)){
    const k=key(tile(p.getX(site.lip)),tile(p.getZ(site.lip)));
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(site);
  }
  const geometry=new T.BufferGeometry();
  const dynamic=(name,size)=>{
    const attr=new T.BufferAttribute(new Float32Array(per*budget*size),size).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,attr);
    return attr;
  };
  const position=dynamic('position',3),sheet=dynamic('sheet',4),reach=dynamic('reach',3);
  const ids=[];
  for(let b=0;b<budget;b++)for(let y=0;y<rows-1;y++)for(let x=0;x<columns-1;x++){
    const i=b*per+y*columns+x;
    ids.push(i,i+columns,i+1,i+1,i+columns,i+columns+1);
  }
  geometry.setIndex(ids);
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    name:'Aerated spill', transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    lights:true,uniforms,vertexShader,fragmentShader,
  }));
  mesh.name='Water over rock steps';
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.receiveShadow=true;
  group.add(mesh);
  const coord=(i,k)=>p.array[3*i+k]-(k===1 && a.studyCut?a.studyCut.getX(i):0);
  const sample=(i,r,k)=>{
    const edge=i+Math.sign(r);
    return coord(i,k)+(coord(edge,k)-coord(i,k))*Math.abs(r)/Math.max(1,Math.abs(a.wetSide.getX(edge)));
  };
  function patch(n,{lip:i,foot:j}) {
    const support=spillSupport(coord,i,j);
    const head=a.stageLift?.getX(i)??1,tail=a.stageLift?.getX(j)??1;
    const height=coord(i,1)-coord(j,1);
    const width=8*Math.min(a.river.getW(i),a.river.getW(j));
    const flight=Math.sqrt(Math.max(.01,2*height/9.81));
    const strength=Math.min(1,Math.max(0,(height-.17)*2.4));
    for(let col=0;col<columns;col++) {
      const r=1.73*(col/(columns-1)-.5);
      const seed=i*.54+col*1.93;
      const angle=.77+.19*Math.sin(seed)+.08*Math.sin(seed*2.3);
      const start=sample(i,r,1),drop=start-sample(j,r,1);
      for(let row=0;row<rows;row++) {
        const id=n*per+row*columns+col, t=row/(rows-1);
        const cross=r*(1.-.43*t*(1.-t))+.09*t*(1.-t)*Math.sin(seed*.69);
        const x=sample(i,cross,0)*(1-t)+sample(j,cross,0)*t;
        const z=sample(i,cross,2)*(1-t)+sample(j,cross,2)*t;
        const arc=start-drop*t+Math.min(1.45,drop)*angle*t*(1-t)+.008;
        const y=Math.max(arc,support(x,z)+.018+.16*t*(1-t));
        position.setXYZ(id,x,y,z);
        sheet.setXYZW(id,width*r+13.27*(i%37),t*flight,t,cross);
        reach.setXYZ(id,a.response.getX(i),strength*(1-Math.min(.54,(y-arc)*2)),
          (head+(tail-head)*t)*(1-Math.abs(cross)));
      }
    }
  }
  const last=new T.Vector3(Infinity,0,0);
  const selected=[];
  let enabled=false;
  return eye=>{
    if(uniforms.uDetail?.value===0){mesh.visible=enabled=false;return;}
    if(enabled && last.distanceToSquared(eye)<4)return;
    enabled=true;
    const {x,y,z}=last.copy(eye),nearby=[];
    for(let u=tile(x)-1;u<=tile(x)+1;u++)for(let v=tile(z)-1;v<=tile(z)+1;v++){
      for(const site of bins.get(key(u,v))??[]){
        const i=site.lip,dist=(x-p.getX(i))**2+(z-p.getZ(i))**2+(y-p.getY(i))**2;
        if(dist<46*46)nearby.push({site,dist});
      }
    }
    nearby.sort((a,b)=>a.dist-b.dist);
    const n=Math.min(nearby.length,budget);
    mesh.visible=n>0;
    geometry.setDrawRange(0,n*faces);
    if(!n)return;
    // Keep stable slots as the eye moves between adjacent waterfalls.
    const visible=nearby.slice(0,n).map(entry=>entry.site);
    selected.length=n;
    let first=n,lastChanged=-1;
    for(let i=0;i<n;i++){
      if(visible.includes(selected[i]))continue;
      const site=visible.find(item=>!selected.includes(item));
      patch(i,site);
      selected[i]=site;
      first=Math.min(first,i);
      lastChanged=i;
    }
    if(lastChanged<0)return;
    for(const attr of [position,sheet,reach]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(first*per*attr.itemSize,(lastChanged+1-first)*per*attr.itemSize);
      attr.needsUpdate=true;
    }
  };
}
