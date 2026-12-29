// Close growth on the installed Taller Stage 34 scaffold. Model coordinates
// stay in units of tree height. The glTF is the authority for every attachment.
import {BufferGeometry,CanvasTexture,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,Vector3} from '../vendor/three.module.js';

import {compoundLeaves,terminalShoots} from './polylepis-shoots.js';

const point=(...xyz)=>new Vector3(...xyz);
const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const saturate=x=>Math.max(0,Math.min(1,x));
const smooth=x=>saturate(x)**2*(3-2*saturate(x));
function stream(seed){
  let s=seed>>>0;
  return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
}

// Each uninterrupted run of adjacent rings is one axis. The exporter repeats
// the first of five samples at the texture seam and starts a new run at forks.
export function readAxes(wood){
  const {position:p,uv,_cover:cover,_light:light}=wood.attributes;
  const indices=wood.index?.array;
  if(!p||p.count%6||!uv||!cover||!light||!indices||indices.length%30)return [];
  function ring(i){
    const pos=[],center=point(),wet=[],shade=[];
    for(let j=0;j<5;j++){
      pos.push(point().fromBufferAttribute(p,i+j));center.addScaledVector(pos[j],.2);
      wet.push(cover.getX(i+j));shade.push(light.getX(i+j));
    }
    const radius=pos.reduce((v,a)=>v+a.distanceTo(center),0)*.2;
    return {center,radius,pos,wet,shade,v:uv.getY(i)};
  }
  const axes=[];
  let stem,expected=-1;
  for(let j=0;j<indices.length;j+=30){
    const i=indices[j];
    if(i%6||i+11>=p.count||indices[j+2]!==i+6)return [];
    if(i!==expected){stem=[ring(i)];axes.push(stem);}
    stem.push(ring(i+6));expected=i+6;
  }
  return axes;
}

// Subdivide the exposed surface without altering basal rings or the original
// silhouette used by the bird, fungus and tree-cutting systems.
function sample(r,u,relief=0){
  const arc=(u-Math.floor(u))*5,i=Math.floor(arc),j=(i+1)%5,f=arc-i;
  const p=r.pos[i].clone().lerp(r.pos[j],f);
  const normal=p.clone().sub(r.center).normalize();
  const swell=r.radius*(.167*4*f*(1-f)+.027*Math.sin(tau*8*u+r.v*6)+.016);
  const wet=mix(r.wet[i],r.wet[j],f);
  const mat=Math.min(r.radius*.30,.011)*wet*(.92+.33*Math.sin(12*tau*u+r.v*5));
  p.addScaledVector(normal,swell+mat+relief);
  return {p,normal,wet,light:mix(r.shade[i],r.shade[j],f)};
}

// One indexed draw per form and growth seed. The small tissue number
// selects the material response of a face. There are no detached sprites.
function builder(){
  const position=[],color=[],uv=[],tissue=[],cover=[],indices=[];
  const tint=new Color();
  function add(p,shade,pigment,kind=0,u=.5,v=.5,wet=0){
    const at=tissue.length;
    position.push(p.x,p.y,p.z);tint.set(pigment);
    color.push(tint.r*shade,tint.g*shade,tint.b*shade);
    uv.push(u,v);tissue.push(kind);cover.push(wet);
    return at;
  }
  function quad(a,b,c,d){indices.push(a,b,c,b,d,c);}
  function finish(){
    const g=new BufferGeometry();
    for(const [name,size,values] of [['position',3,position],['color',3,color],['uv',2,uv],['tissue',1,tissue],['_cover',1,cover]]){
      g.setAttribute(name,new Float32BufferAttribute(values,size));
    }
    g.setIndex(indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
  return {add,quad,indices,finish};
}

// Lift the shoulder between rings toward a continuous tangent, while
// retaining the measured section at every joint. Limit the correction
// near narrow forks so a curved sleeve cannot expose a separate stem.
const panels=new WeakMap();
// Reconstruct the very triangle under a paper scale or a moss stem. The
// centre of an analytic arc can stand proud of its tessellated surface.
function substrate(rows,s,u,depth){
  let lo=0,hi=rows.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>>1;
    if(rows[mid].s<s)lo=mid;else hi=mid;
  }
  const a=rows[lo],b=rows[hi],count=a.samples.length-1;
  const v=(u-Math.floor(u))*count,k=Math.min(count-1,Math.floor(v));
  const right=v-k,down=saturate((s-a.s)/(b.s-a.s));
  const first=right+down<=1;
  const shared=first?a.samples[k]:b.samples[k+1];
  const r=a.samples[k+1],t=b.samples[k];
  const y=first?right:1-down,z=first?down:1-right,x=1-y-z;
  const vec=key=>shared[key].clone().multiplyScalar(x).addScaledVector(r[key],y).addScaledVector(t[key],z);
  const normal=vec('normal').normalize();
  const blend=key=>shared[key]*x+r[key]*y+t[key]*z;
  return {p:vec('p').addScaledVector(normal,depth),normal,light:blend('light'),wet:blend('wet'),v:blend('v')};
}
function skin(axis,s,u,depth=0){
  const rows=panels.get(axis);
  if(rows&&s<=rows.at(-1).s)return substrate(rows,s,u,depth);
  const t=Math.max(0,Math.min(axis.length-1,s)),i=Math.min(Math.floor(t),axis.length-2);
  const a=sample(axis[i],u),b=sample(axis[i+1],u),f=t-i;
  const normal=a.normal.lerp(b.normal,f).normalize();
  const p=a.p.clone().lerp(b.p,f);
  const radius=mix(axis[i].radius,axis[i+1].radius,f);
  let wet=mix(a.wet,b.wet,f);
  const light=mix(a.light,b.light,f);
  if(f>0&&f<1){
    const prev=sample(axis[Math.max(0,i-1)],u);
    const next=sample(axis[Math.min(axis.length-1,i+2)],u);
    const q=f*(1-f)*.4;
    const bend=b.p.clone().sub(prev.p).multiplyScalar(q*(1-f))
      .addScaledVector(a.p.clone().sub(next.p),q*f)
      .addScaledVector(b.p.clone().sub(a.p),q*(4*f-2));
    bend.clampLength(0,.21*radius);
    // The unmodified wood must remain inside this skin at a sharp joint.
    const inward=bend.dot(normal);
    if(inward<0)bend.addScaledVector(normal,-.83*inward);
    p.add(bend);
    wet+=q*((1-f)*(b.wet-prev.wet)+f*(a.wet-next.wet)+(4*f-2)*(b.wet-a.wet));
  }
  const v=mix(axis[i].v,axis[i+1].v,f);
  const ridge=.56*Math.sin(9*tau*u-v*3.3)+.29*Math.sin(tau*16*u+v*8.)+
    .15*Math.sin(24*tau*u-v*19.);
  const swelling=.28+.14*Math.sin(29*u+v*4.)+.4*ridge;
  wet=saturate(wet*(1+.58*ridge));
  const coat=Math.min(.0054,radius*.17)*wet*swelling;
  const grain=Math.min(.0017,radius*.05)*(ridge+.36);
  p.addScaledVector(normal,depth+grain+coat);
  return {p,normal,wet,light,v};
}

function cambium(mesh,axes){
  const {add,quad}=mesh;
  for(const axis of axes){
    const widest=axis.reduce((v,r)=>Math.max(v,r.radius),0);
    if(widest<.009)continue;
    const count=widest>.024?30:15;
    const sections=[];
    let last;
    for(const [i,ring] of axis.entries()){
      const steps=i&&ring.radius>.012?Math.max(1,Math.min(5,Math.ceil(ring.center.distanceTo(axis[i-1].center)/.021))):1;
      for(let j=1;j<=steps;j++){
        const row=[],samples=[],s=i-1+j/steps;
        for(let n=0;n<=count;n++){
          const u=n/count;
          const sample=skin(axis,s,u);samples.push(sample);
          const {p,wet,light,v}=sample;
          row.push(add(p,light,0xffffff,0,u,v,wet));
          if(last&&n)quad(last[n-1],last[n],row[n-1],row[n]);
        }
        sections.push({s,samples});
        last=row;
      }
      if(ring.radius<.006&&i>1)break;
    }
    panels.set(axis,sections);
  }
}

// Anchor the foot of each lifting scale below the cambium. Its curling
// end can turn back on itself and expose a small sliver of darker grain.
function peel(mesh,axes,seed){
  const {add,quad}=mesh;
  const colours=[0x623c2b,0x8c5130,0xb36b39,0xc18c5a,0x995730,0x674938,0x593b31];
  for(const [b,axis] of axes.entries()){
    const roll=stream(seed+80653+b*218803);
    for(let i=1;i<axis.length;i++){
      const r=axis[i],length=r.center.distanceTo(axis[i-1].center);
      if(r.radius<.010||length<.006||axis[i-1].radius<.007)continue;
      const amount=Math.floor(length*1530*r.radius+roll());
      for(let j=0;j<amount;j++){
        const u0=roll(),s=i-roll(),sign=roll()<.72?-1:1;
        const base=skin(axis,s,u0,0);
        if(base.wet>.56||base.p.y<.012)continue;
        const wide=(.0024+.012*roll())/(tau*r.radius);
        const long=Math.min(1.75,(.012+.032*roll())/length);
        const slope=wide*(roll()-.5)*1.72;
        const hue=colours[Math.floor(roll()*colours.length)];
        const gap=.0018+roll()*.005;
        const turn=roll()-.5;
        let last;
        const startU=roll(),startV=roll();
        for(let n=0;n<=4;n++){
          const t=n/4,flare=[.26,.63,.56,.47,.33][n];
          const at=s+sign*long*(t-.27*t**6);
          const row=[];
          for(let k=-1;k<=1;k++){
            const u=u0+wide*k*flare*(.7+roll()*.6)+slope*t;
            const y=at+(n===4?.22:.04)*long*(roll()-.5);
            const depth=-.0011*(1-t)+gap*t*t*(.72+k*turn)+.00083*(1-k*k)*t;
            const {p,light}=skin(axis,y,u,depth);
            row.push(add(p,light*(.39+1.05*t),hue,1,startU+k*.037,startV+.105*t));
            if(k>-1&&last)quad(last[k],last[k+1],row[k],row[k+1]);
          }
          last=row;
        }
      }
    }
  }
}

// Repeated exfoliation along one strip exposes a warm inner layer. Neighbouring
// chips share a run of grain, but their lifted lower edges break independently.
function seams(mesh,axes,seed){
  const {add,quad}=mesh;
  for(const [b,axis] of axes.entries()){
    const roll=stream(3437+Math.imul(seed,23)+b*96821);
    const phase=roll(),trackCount=4;
    for(let band=0;band<trackCount;band++){
      const track=phase+band/trackCount;
      for(let i=1;i<axis.length;i++){
        const a=axis[i-1],r=axis[i],length=r.center.distanceTo(a.center);
        if(a.radius<.015||r.radius<.015||length<.006)continue;
        const u=track+.026*Math.sin(r.v*3.2+band)+.027*(roll()-.5);
        const scale=Math.min(.058,(r.radius+a.radius)*.5);
        const at=i-.66+roll()*.37;
        const loc=skin(axis,at,u,0);
        if(loc.wet>.68||loc.p.y<.008||roll()<.18)continue;
        const down=skin(axis,at,u+.03,0).p.y>loc.p.y?-1:1;
        const breadth=Math.min(.102,(.004+.018*roll())/(tau*scale));
        const span=Math.min(1.77,(.026+.024*roll())/length);
        const skew=.68*(roll()-.5),open=.0018+.0034*roll();
        const tone=roll()>.33?0xb27c4d:0x85563c;
        const s=roll(),v=roll();
        let last;
        for(let j=0;j<=5;j++){
          const along=j/5;
          const extent=.42+.58*Math.sin(Math.PI*along)+.32*(roll()-.5);
          const row=[];
          const torn=.0021*roll();
          for(let k=0;k<5;k++){
            const lift=[-.0022,.00065,.0012,open+torn,.00048][k]*extent;
            const cross=[-.64,-.25,.27,.53,.61][k];
            const ar=u+down*breadth*(extent*cross+skew*(along-.5)+.14*(roll()-.5));
            const ss=at+span*(along-.5+(roll()-.5)*.063);
            const {p,light}=skin(axis,ss,ar,lift);
            const shade=[.22,.65,1.08,1.46,.24][k];
            row.push(add(p,light*shade,k===4?0x48281e:tone,1,s+.198*cross,v+along*.102));
            if(k&&j)quad(last[k-1],last[k],row[k-1],row[k]);
          }
          last=row;
        }
      }
    }
  }
}

// Low mats hug the damp upper surface along the raised cambium.
function mossGrowth(mesh,axes,seed){
  const {add,quad}=mesh;
  // A few colonies carry stalks and leaning spore cases. Keep this on
  // its own stream so their presence cannot move the rest of the mats.
  function capsule(foot,direction,side,height,roll){
    const colour=roll()<.7?0xbd8943:0x958644;
    const drift=(roll()-.5)*height*.45;
    const tangent=point().crossVectors(side,direction).normalize();
    const scale=.62+.5*roll();
    let last;
    for(const [t,w,l] of [[0,.00014,.37],[.55,.00011,.91],[.81,.00009,.81],[.84,.00043,1.33],[.93,.00054,.96],[.978,.00028,.83],[1,.000042,1.49]]){
      const p=foot.clone().addScaledVector(direction,t*height)
        .addScaledVector(tangent,Math.max(0,t-.81)*.83*height)
        .addScaledVector(side,drift*(t-.44*t*t));
      const tone=t<.83?0x966431:colour;
      const id=add(p.clone().addScaledVector(side,-w*scale),l,tone,3);
      add(p.clone().addScaledVector(side,w*scale),l*.82,tone,3);
      if(last!=null)quad(last,last+1,id,id+1);
      last=id;
    }
  }
  for(const [b,axis] of axes.entries()){
    const fertile=stream(seed+6855+b*4142);
    const roll=stream(seed+194883+b*68117);
    for(let i=1;i<axis.length;i++){
      const a=axis[i-1],r=axis[i],length=r.center.distanceTo(a.center);
      if(a.radius<.008||r.radius<.008||length<.008)continue;
      for(let k=0;k<5;k++){
        if(Math.max(a.wet[k],r.wet[k])<.36)continue;
        const s=i-.19-roll()*.65,u=(k+.58*(roll()-.5))/5;
        const loc=skin(axis,s,u,0);
        if(loc.wet<.28||loc.normal.y<-.21)continue;
        const count=9+Math.floor(6*roll()),fruiting=fertile()<.28;
        for(let j=0;j<count;j++){
          const fringe=j>count*.62;
          const ss=s+(roll()-.5)*(fringe?1.57:.79);
          const uu=u+(fringe?.26:.14)*(roll()-.5);
          const foot=skin(axis,ss,uu,fringe?-.00076:-.00127);
          const turn=roll()*tau;
          const side=point(Math.sin(turn),0,Math.cos(turn));
          const height=(.0028+.0061*roll())*(.43+foot.wet)*(fringe?.67:1);
          const wide=(.0023+.0063*roll())*(fringe?.52:1);
          const tip=foot.p.clone().addScaledVector(foot.normal,height)
            .addScaledVector(side,.004*(roll()-.5));
          tip.y+=fringe?.0004:.0017;
          side.cross(foot.normal).normalize();
          const tint=roll()>.68?0x728347:roll()>.4?0x52642d:0x908641;
          const col=Math.floor(roll()*4),row=roll()<.5?0:1;
          const x=(col+.009)/4,y=(row+.009)/2,w=.982/4,h=.982/2;
          const idx=add(foot.p.clone().addScaledVector(side,wide),.46,tint,2,x,y);
          add(foot.p.clone().addScaledVector(side,-wide),.65,tint,2,x+w,y);
          add(tip.clone().addScaledVector(side,wide*.88),1.41,tint,2,x,y+h);
          add(tip.clone().addScaledVector(side,-wide*.90),1.18,tint,2,x+w,y+h);
          quad(idx,idx+1,idx+2,idx+3);
          if(fruiting&&j<5&&foot.wet>.33&&foot.normal.y>-.05){
            const shaft=foot.normal.clone().add(point(0,.84,0)).normalize();
            capsule(foot.p,shaft,side,height+.0034+fertile()*.006,fertile);
          }
        }
      }
    }
  }
}

// Short, branched grey-green trails beneath wet shoulders. The first few
// millimetres follow the outer surface before the strands turn downwards.
function hang(mesh,axes,seed){
  const {add,quad}=mesh;
  const roll=stream(0x4f6ff7+seed);
  let colonies=0;
  function fibre(root,len,side,lean,fork){
    const base=point().copy(root),width=len*(fork?.022:.014);
    const phase=roll()*tau;
    const shade=roll()>.42?0x94a777:0x7c8054;
    let last;
    const n=fork?4:7;
    for(let j=0;j<=n;j++){
      const t=j/n;
      const p=base.clone().addScaledVector(lean,t*(1-.52*t))
        .addScaledVector(side,len*(.028*Math.sin(13*t+phase)+.05*t*(roll()-.5)));
      p.y-=t*len;
      const w=(1.05-.95*t)*width;
      const id=add(p.clone().addScaledVector(side,-w),.56+t*.64,shade,3);
      add(p.clone().addScaledVector(side,w),.66+t*.47,shade,3);
      if(j)quad(last,last+1,id,id+1);
      if(!fork&&j>0&&j<5&&roll()<.54){
        fibre(p,len*(.19+.3*roll()),side,lean.clone().multiplyScalar(.3).addScaledVector(side,(roll()-.5)*.47*len),true);
      }
      last=id;
    }
  }
  for(const axis of axes)for(let i=1;i<axis.length-1;i++){
    const ring=axis[i];
    if(ring.center.y<.097||ring.radius<.008||roll()>.61||colonies>=14)continue;
    const forward=axis[i+1].center.clone().sub(axis[i-1].center).normalize();
    if(Math.abs(forward.y)>.82||Math.max(...ring.wet)<.31)continue;
    const origin=roll();
    let u=origin,best=0;
    for(let j=0;j<15;j++){
      const a=origin+j/15,loc=sample(ring,a);
      const score=1.3-Math.abs(loc.normal.y+.23)-.78*Math.abs(loc.wet-.32);
      if(score>best){best=score;u=a;}
    }
    if(best<.73)continue;
    const side=point(-forward.z,0,forward.x).normalize();
    const height=Math.min(.065,.033*roll()+ring.radius*.83);
    const n=5+Math.floor(7*roll());
    for(let j=0;j<n;j++){
      const p=skin(axis,i+(roll()-.5)*.54,u+(roll()-.5)*.052,-.001);
      const tangent=forward.clone().multiplyScalar((roll()-.5)*.019);
      tangent.addScaledVector(p.normal,.006+.012*roll());
      const wide=side.clone().lerp(forward,roll()).normalize();
      fibre(p.p,height*(.28+roll()*.77),wide,tangent,false);
    }
    colonies++;
  }
}

export function makePaperwood(parts,seed=28){
  const axes=readAxes(parts[0]);
  const mesh=builder();
  cambium(mesh,axes);
  peel(mesh,axes,seed);
  seams(mesh,axes,seed);
  mossGrowth(mesh,axes,seed);
  hang(mesh,axes,seed);
  const buds=axes.length?terminalShoots(mesh,axes,parts[1],stream(seed+32443)):[];
  const leaves=compoundLeaves(mesh,buds,stream(seed+72943));
  const geometry=mesh.finish();
  geometry.userData={seed,axes:axes.length,shoots:buds.length,...leaves};
  return geometry;
}

// Eight tiny fans of leafy moss on one sheet. Each fan has its own growth
// inclination. Draw real paired strokes so cutout edges end at small leaves.
function mossSheet(){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d'),roll=stream(4628);
  ctx.lineCap='round';
  function stroke(x,y,a,b,w,tone){
    ctx.lineWidth=w;ctx.strokeStyle='rgb('+tone+','+tone+','+tone+')';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
  }
  for(let n=0;n<8;n++){
    ctx.save();ctx.translate(n%4*128,Math.floor(n/4)*128);
    const tilt=(roll()-.5)*24;
    for(let i=0;i<29;i++){
      const stem=(roll()-.5)*89,x=64+stem*.76;
      const h=(44+75*roll())*(1-Math.abs(stem)*.008);
      const lean=stem*.36+tilt+(roll()-.5)*12;
      const hue=73+roll()*165;
      let a=x,b=124;
      for(let j=1;j<=8;j++){
        const u=j/8,px=x+lean*u*u+Math.sin(6*u+i)*2,py=124-h*u;
        const bow=1-(u-.36)**2;
        stroke(a,b,px,py,2.3,hue*(.72+.24*u));
        for(const side of [-1,1])stroke(px,py,px+side*(3+5*roll())*bow,py-(4+7*roll())*bow,2+1.6*roll(),Math.min(255,hue*(.82+u*.42)));
        a=px;b=py;
      }
      if(i%12===0)stroke(a,b,a+1,b-3,3.2,237);
    }
    ctx.restore();
  }
  const map=new CanvasTexture(canvas);
  map.name='Polylepis · moss fans';map.anisotropy=2;
  return map;
}

export function paperwoodMaterial({bark,moss,sun,strength}){
  const m=new MeshBasicMaterial({vertexColors:true,side:DoubleSide,map:bark,alphaTest:.32});
  const felt=mossSheet();
  m.userData.felt=felt;
  m.name='Polylepis · paper, moss and felt';
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{paperSun:sun,paperDay:strength,coatMap:{value:moss},paperFelt:{value:felt}});
    const vary='varying float sheet, damp, beam, above, vPaperGrowth; varying vec3 barkPoint;\n';
    shader.vertexShader=vary+'attribute float tissue, _cover; uniform vec3 paperSun;\n#ifdef USE_INSTANCING\nattribute float paperGrowth;\n#endif\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      barkPoint=position;
      vec3 grainNormal=normal;
      vPaperGrowth=1.;
      #ifdef USE_INSTANCING
        vPaperGrowth=paperGrowth;
        grainNormal=mat3(instanceMatrix)*grainNormal;
      #endif
      grainNormal=mat3(modelMatrix)*grainNormal;
      grainNormal/=max(.000001,length(grainNormal));
      sheet=tissue;
      damp=_cover;
      beam=dot(grainNormal,paperSun);
      above=grainNormal.y;
    `);
    shader.fragmentShader=vary+'uniform float paperDay; uniform sampler2D coatMap,paperFelt;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      if(vPaperGrowth<.999 && vPaperGrowth < fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;
      float sunlit=max(0.,beam);
      vec2 gUV=vMapUv;
      if(sheet<.5){
        vec2 broad=vec2(gUV.x*3.+.06*sin(gUV.y*8.),gUV.y*.73);
        vec3 wood=texture2D(map,broad).rgb;
        vec2 line=gUV*vec2(9.,2.47)+vec2(.034*sin(gUV.y*15.),.07);
        vec3 fine=texture2D(map,line).rgb;
        float lip=fine.g-texture2D(map,line-vec2(.003,.0005)).g;
        float strata=sin(6.283185*(gUV.x*5.+.17*sin(gUV.y*7.)+.54*fine.g));
        float ridge=smoothstep(.33,.90,strata+.62*(fine.r-.24));
        wood=mix(wood,fine,.36)*mix(vec3(.76,.73,.77),vec3(1.57,1.16,.74),ridge);
        wood*=clamp(1.+lip*2.4,.55,1.55);
        vec3 moss=texture2D(coatMap,gUV*vec2(3.,9.)).rgb;
        vec3 fleck=texture2D(coatMap,gUV*vec2(14.,56.)).rgb;
        moss=mix(moss,fleck,.51)*vec3(.79,.83,.74)*clamp(.57+fleck.g*2.95,.56,1.62);
        // A soft collar of low growth sits below the sparse outer tips.
        float patina=smoothstep(.12,.84,damp+1.49*(moss.g-.15)+1.2*(fleck.g-.135));
        // Exposed fibres silver between the creases. Let crustose patches
        // break up the warm wood with small scalloped margins.
        // Growth is isotropic unlike the wood grain. Sample it in the
        // tree frame so lichen does not stretch at the tip of a long fork.
        vec3 slope=abs(cross(dFdx(barkPoint),dFdy(barkPoint)));
        slope/=max(1.e-18,max(slope.x,max(slope.y,slope.z)));
        slope=slope*slope;
        slope/=max(1.e-5,slope.x+slope.y+slope.z);
        vec3 frost=texture2D(coatMap,barkPoint.xy*3.86).rgb*slope.z+
          texture2D(coatMap,barkPoint.zy*3.86).rgb*slope.x+
          texture2D(coatMap,barkPoint.xz*3.86).rgb*slope.y;
        float grainLum=dot(wood,vec3(.25,.64,.11));
        float old=smoothstep(.076,.28,frost.g+.28*(fine.g-.14));
        wood=mix(wood,vec3(.95,.98,1.)*(grainLum+.014),old*.69);
        wood*=mix(.66,1.21,smoothstep(.038,.33,fine.g+.42*grainLum));
        float crust=frost.g*.74+fleck.g*.22+.093*fine.g;
        float rim=smoothstep(.227,.244,crust)-smoothstep(.244,.26,crust);
        vec3 lichen=vec3(.32,.342,.28)*(.18+2.92*fleck.g+.23*rim+.43*grainLum);
        wood=mix(wood,lichen,.70*smoothstep(.213,.268,crust));
        moss*=mix(vec3(.39,.43,.36),vec3(1.25,1.05,.82),smoothstep(.057,.254,frost.g));
        diffuseColor.rgb*=mix(wood,moss,patina);
      }else if(sheet<1.5){
        vec3 fibre=texture2D(map,gUV).rgb;
        float strand=texture2D(map,gUV*vec2(3.41,2.6)+.38).g;
        vec3 papery=diffuseColor.rgb*(.43+3.36*fibre.g)*clamp(.55+strand*2.9,.58,1.61);
        if(!gl_FrontFacing)papery*=vec3(1.2,1.16,1.09);
        diffuseColor.rgb=papery;
      }else if(sheet<2.5){
        vec4 velvet=texture2D(paperFelt,gUV);
        diffuseColor.a*=velvet.a;
        diffuseColor.rgb*=.38+.99*velvet.g;
      }else if(sheet>3.5){
        float vein=1.-smoothstep(.012,.052,abs(gUV.x-.5));
        if(!gl_FrontFacing){
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.46,.31),.65);
          sunlit=max(0.,-beam);
        }
        diffuseColor.rgb+=vec3(.046,.056,.013)*vein;
      }
      diffuseColor.rgb*=(.83+.17*above)*mix(.95,.72+.63*sunlit,paperDay);
    `);
  };
  return m;
}

export function paperwoodStudy(forms,barkMaps){
  const material=paperwoodMaterial(barkMaps);
  function observation(i,seed=28){
    const geometry=makePaperwood(forms[i],seed);
    const tree=new Mesh(geometry,material);
    tree.name='Polylepis · near growth';
    tree.userData=geometry.userData;
    return tree;
  }
  return {observation,observationMaterial:material};
}

