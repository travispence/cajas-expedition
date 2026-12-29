// One continuous bark seam along the parent. Transport the basis around
// each bend, rotating the *flutes* without turning the whole cross-section.
// U crosses one turn. V measures distance, not the number of rings.
import {vec,ray,turn} from '../illincocha/plant-mesh.js';
import {onStem,taper} from './arbor-growth.js';

const east=vec(1,0,0),sky=vec(0,1,0);
// Reserve separate bands of V for the three mature bark studies. The
// address stays continuous up each sleeve, including around every bend.
// The texture coordinates within each band still work with older maps.
export const bands={myrcianthes:64,ocotea:128,weinmannia:192};
export function bark(m,path,radii,color,n,phase,flute=.055,grainTilt=0,id='',grainScale=1,profile){
  const rings=[];
  const wraps=n%2===0&&radii[0]>.283?2:1;
  let right,run=0,vCoord=(bands[id]??0)+phase%1;
  for(let i=0;i<path.length;i++){
    const v=path[i],r=radii[i];
    if(i){
      const delta=v.distanceTo(path[i-1]);
      run+=delta;
      vCoord+=delta*grainScale*Math.max(.33,Math.min(5.6,.082/(r+radii[i-1])));
    }
    const next=(path[i+1]??v).clone().sub(v).normalize();
    const axis=next.add(v.clone().sub(path[i-1]??v).normalize()).normalize();
    right??=axis.clone().cross(Math.abs(axis.y)>.83?east:sky);
    const across=axis.clone().cross(right).normalize();
    right=across.clone().cross(axis);
    const row=[];
    for(let j=0;j<=n;j++){
      const u=j/n,t=turn*u,detail=t*3+phase+.42*run;
      const f=Math.cos(detail)+.72*Math.sin(2*t+phase)+.57*Math.cos(5*t+phase*.32+run*.17);
      const gain=1+f*flute*(i===0?1.61:i===1?1.28:.87);
      const q=v.clone().addScaledVector(right,r*gain*Math.cos(t)).addScaledVector(across,r*gain*Math.sin(t));
      if(profile)profile(q,v,t,i,run,r);
      const shade=.96+.14*Math.sin(t+phase)+.087*f;
      const drift=grainTilt*Math.sin(t*.5)*Math.sin(run*5);
      const k=m.vertex(q,color,shade,.5+u*wraps-(wraps===2&&j>n/2?1:0)+drift,vCoord);
      const stride=n+wraps;
      if(i&&j)m.quad(k-stride-1,k-stride,k,k-1);
      if(wraps===2&&j===n/2)m.vertex(q,color,shade,.5,vCoord);
      row.push(q);
    }
    rings.push(row);
  }
  return rings;
}

// Keep the fine rifts of the jigua channel but grow them farther along
// the axis of the younger, red-brown shoots of the fruiting tree.
export function miconiaBark(m,path,radii,n,phase,flute=.055){
  return bark(m,path,radii,0x794d36,n,phase,flute,0,'ocotea',.49);
}

// Expand a sharp turn into a swept crook. Keep the marked centre knot
// in the list, so surface-bound moss and daughter shoots follow the curve.
// A mount may move no farther than its collar encloses.
export function crook(path,widths,knot,steps,distance,pin=false){
  const i=path.indexOf(knot);
  const a=path[i-1],b=path[i+1];
  const reach=Math.min(.36*a.distanceTo(knot),.36*b.distanceTo(knot),distance);
  const left=reach/knot.distanceTo(a),right=reach/knot.distanceTo(b);
  const lo=knot.clone().lerp(a,left),hi=knot.clone().lerp(b,right);
  const control=knot.clone();
  if(pin){
    const slip=knot.clone().sub(lo.clone().lerp(hi,.5));
    if(slip.length()>.008)control.add(slip.setLength(slip.length()-.008));
  }
  const start=widths[i]*(1-left)+widths[i-1]*left;
  const end=widths[i]*(1-right)+widths[i+1]*right;
  const points=[],radii=[];
  for(let j=0;j<=steps;j++){
    const t=j/steps;
    points.push(lo.clone().lerp(control,t).lerp(control.clone().lerp(hi,t),t));
    radii.push(start*(1-t)+end*t+.062*widths[i]*Math.sin(t*Math.PI));
  }
  knot.copy(points[steps/2]);
  points[steps/2]=knot;
  path.splice(i,1,...points);
  widths.splice(i,1,...radii);
}

function roots(m,axis,r,color,a,d,id){
  const pine=id==='prumnopitys';
  const start=axis[0];
  for(let j=0;j<(d===1?4:6);j++){
    const t=j*2.4+a,bend=Math.sin(a*4.1+j*8.78);
    const rise=(pine?4.64:3.29)*(.93+.39*bend);
    const length=r*(4.35+1.2*Math.cos(j*3.7+a));
    const seat=onStem(axis,r*rise);
    if(bands[id]&&d>=2){
      // A low spreading shoulder around a cylindrical base. Unequal
      // flanges and short laterals disappear into the soil at different
      // depths, including on the brighter side of the tree.
      const size=.83+.18*bend+.12*Math.sin(j*1.33+a);
      const spread=length*(.68+.13*Math.sin(j+a*2.67));
      const lip=ray(start,t,r*(1.37+.18*bend),.29+r*.64*size);
      const ankle=ray(lip,t+.41*bend,spread*.38,-r*(.46+.17*bend));
      const toe=ray(ankle,t-.24*bend,spread*.59,-.14-r*.52);
      const path=[seat,lip,ankle,toe];
      const radii=[.81,.67,.29,.064].map(k=>r*k*size);
      if(d===3){
        crook(path,radii,lip,2,r*.87);
        crook(path,radii,ankle,2,r*.69);
      }
      bark(m,path,radii,color,d===3?9:5,t,.091,0,id);
      if(d===3){
        const heel=lip.clone().lerp(ankle,.48);
        const pad=ray(heel,t+(j%2?.87:-.98),r*1.12,-r*.31);
        bark(m,[heel,pad,ray(pad,t+.25,r*1.3,-.24)],[r*.28,r*.146,.009],color,6,t+.4,.064,0,id);
      }
      continue;
    }
    const knee=ray(start,t,r*(1.29+.23*bend),.29+r*.89);
    const foot=ray(knee,t+.43*bend,length*.44,-r*(.99+.15*bend));
    const toe=ray(foot,t-.29*bend,length*.52,-.26);
    if(d===1)bark(m,[seat,knee,toe],[r*.68,r*.56,r*.21],color,3,t,.055,0,id);
    else {
      bark(m,[seat,knee,foot,toe],[r*.72,r*.59,r*.37,r*.15],color,d===2?5:9,t,.124,0,id);
      if(d===3){
        const side=ray(foot,t+(j%2?.88:-1.06),r*1.37,-r*.19);
        bark(m,[foot,side,ray(side,t+.31,r*1.16,-.32)],[r*.27,r*.19,.012],color,6,t+.4,.055,0,id);
      }
    }
  }
}

export function bole(m,{a,r,axes,age},id,color,d){
  const [main,second]=axes;
  const scales=taper[0].map(x=>r*x);
  const rows=id==='miconia'&&d===3?miconiaBark(m,main,scales,20,a,.094):
    bark(m,main,scales,color,[0,5,12,20][d],a,.094,0,id);
  if(second){
    const path=second.slice(),widths=taper[1].slice();
    // The exposed secondary stem bends away from the bromeliad spike.
    // Ease its turn inside the existing bark envelope, keeping the two
    // straight runs that support the upper branches in place.
    if(id==='myrcianthes'&&d>=2){
      const [foot,knee,shoulder]=path;
      const left=knee.clone().lerp(foot,.18),right=knee.clone().lerp(shoulder,.18);
      const fractions=d===3?[0,.25,.5,.75,1]:[0,.5,1];
      const arc=fractions.map(t=>left.clone().lerp(knee,t).lerp(knee.clone().lerp(right,t),t));
      path.splice(1,1,...arc);
      widths.splice(1,1,...fractions.map(t=>.647-.0594*t));
    }
    bark(m,path,widths.map(x=>r*x),color,[0,4,8,14][d],a+.74,.083,.073,id);
  }
  roots(m,main,r,color,a,d,id);
  if(d>=2){
    if(!bands[id])skin(m,rows,main,a,d);
    if(age>.23)scar(m,main,r,a,age,color,d,id);
  }
}

// Sample the two actual triangles of a bark panel. Pigment, scars and curls
// meet the changing radius even on a tilted trunk or a fluted root collar.
export function surface(rows,path,column,level,out){
  const n=rows[0].length-1,i=Math.floor(level),j=((Math.floor(column)%n)+n)%n;
  const x=column-Math.floor(column),y=level-i;
  const a=rows[i][j],b=rows[i][j+1],c=rows[i+1][j+1],d=rows[i+1][j];
  const q=a.clone().multiplyScalar(1-Math.max(x,y)).addScaledVector(c,Math.min(x,y))
    .addScaledVector(x>y?b:d,Math.abs(y-x));
  return q.add(q.clone().sub(path[i].clone().lerp(path[i+1],y)).setLength(out));
}

function skin(m,rows,path,a,d){
  const n=rows[0].length-1;
  const palette=[0x4b392d,0x715237,0x564634,0x332a23];
  const count=d===3?114:18;
  for(let i=0;i<count;i++){
    const t=i*2.4+a;
    const col=Math.floor(n*((t/turn)%1));
    const center=1.02+((i*.41421+a)%1)*2.74;
    const size=.035+.086*(1+Math.sin(t*5.6));
    const span=.33*(.49+size*2.84)*n/20;
    const step=Math.floor(center);
    const height=Math.min(.36,.84*size/path[step].distanceTo(path[step+1]));
    const color=palette[i%4],steps=d===3?4:3;
    for(let k=0;k<=steps;k++){
      const y=k/steps,level=center+height*(2*y-1);
      const edge=Math.sin(.074+2.96*y)**.51;
      for(let j=-1;j<=1;j++){
        const bend=.62+.32*Math.sin(t+j+k*1.79);
        const u=col+span*j*edge*(bend+.12*Math.cos(2.3*k));
        const lift=.0012+.00027*(i%7)+.001*edge;
        const p=surface(rows,path,u,level,lift);
        const v=m.vertex(p,color,.77+y*.27+.29*(bend-.74));
        if(k&&j>=0)m.quad(v-4,v-3,v,v-1);
      }
    }
  }
}

// The callus rolls over the base of a lost branch. Larger old specimens
// may still carry a weathered snag above the bark collar.
function scar(m,axis,r,a,age,color,d,id){
  const base=onStem(axis,.62+.61*age),t=a+2.52;
  const neck=ray(base,t,r*1.23,.061);
  const end=ray(neck,t-.14,r*(age>.72?1.43:.39),age>.72?.12:.026);
  if(d===3&&bands[id]){
    brokenLimb(m,base,neck,end,r,t,age,color,id);
    return;
  }
  const n=d===3?13:6;
  const [,,rim]=bark(m,[base,neck,end],[r*.61,r*.43,r*.27],color,n,t,.17,0,id);
  const center=end.clone().lerp(neck,.24);
  const hub=m.vertex(center,0x38281d);
  for(let j=0;j<n;j++){
    const x=rim[j],y=rim[j+1],shade=.61+.44*Math.cos(t+j);
    const k=m.vertex(x,0x936a42,shade);
    m.vertex(y,0x936a42,shade*.91);
    m.vertex(y.clone().lerp(center,.29),0x704326,.77);
    m.vertex(x.clone().lerp(center,.29),0x68472d,.64);
    m.quad(k,k+1,k+2,k+3);
    m.face(k+3,k+2,hub);
    if(d===3&&age>.72&&j%3!==1){
      const split=x.clone().lerp(neck,-.08-.18*Math.abs(Math.sin(j*2.53)));
      m.face(k,k+1,m.vertex(split,0xa6845a));
    }
  }
}

// Weathering first opens a crack through the pale sapwood. The older
// scar has a projecting torn lip and a recessed dark heart. Use the exact
// outer ring so the uneven bark edge cannot reveal a hole in the cap.
export function brokenLimb(m,base,neck,end,r,t,age,color,id,n=17){
  const old=age>.72;
  const shoulder=base.clone().lerp(neck,.74);
  shoulder.y-=.055*r;
  const collar=neck.clone().lerp(end,.34);
  collar.y+=.038*r;
  const path=[base,shoulder,neck,collar,end];
  const radii=[.64,.57,.44,.4,old?.26:.32].map(w=>r*w);
  const rim=bark(m,path,radii,color,n,t,.115,0,id).at(-1);
  const axis=end.clone().sub(neck).normalize();
  const cross=axis.clone().cross(sky).normalize(),up=cross.clone().cross(axis);
  const tones=[color,0x604733,0x9d7858,0x73503a,0x372720,0x614435,0x443429,0x2e211e];
  const radius=[1,.971,.872,.762,.72,.626,.48,.15];
  const lift=old?[0,.032,.054,.027,.009,.013,-.041,-.12]:[0,.024,.029,.008,-.017,-.011,-.023,-.065];
  function tissue(q,color,shade){
    const delta=q.clone().sub(end).divideScalar(r);
    return m.vertex(q,color,shade,.97+delta.dot(cross)*.7,256.54+delta.dot(up)*.5);
  }
  const hub=tissue(end.clone().addScaledVector(axis,-r*(old?.17:.072)),0x201714,.33);
  let row;
  for(let k=0;k<radius.length;k++){
    const next=[];
    for(let j=0;j<n;j++){
      const a=turn*j/n;
      const split=Math.cos(a*3+t)>.92||Math.cos(a*4-1.28*t)>.991;
      const grit=.63*Math.sin(a*6-1.56*t)+.38*Math.cos(9*a+t);
      const pluck=old?.123:.039;
      const relief=lift[k]+(k?grit*pluck*(k===2?1.37:.73)+(split?-.048:0):0);
      const gap=k>1?.033*Math.sin(a*7+1.9*k+t):0;
      const q=end.clone().lerp(rim[j],radius[k]+gap).addScaledVector(axis,r*relief);
      if(k>1)q.addScaledVector(up,r*.027*Math.cos(t+k+2*a));
      const shade=(.92+.33*grit+.3*Math.cos(a+t))*(split&&k>1?.17:1);
      next.push(tissue(q,tones[k],shade));
    }
    if(k)for(let j=0;j<n;j++){
      const l=(j+1)%n;
      m.quad(row[j],row[l],next[l],next[j]);
      if(k===radius.length-1)m.face(next[j],next[l],hub);
    }
    row=next;
  }
}

// Follow the upper side of the elbow, even where the parent rises steeply.
// A few colonies can fray into loose threads below the arm.
export function drape(m,path,rows,elbow,phase,d,span=1,tuft=false,patches=9){
  const edge=rows[elbow],n=edge.length-1;
  let highest=0;
  for(let j=1;j<n;j++)if(edge[j].y>edge[highest].y)highest=j;
  for(let j=0;j<3;j++){
    const a=phase+j*2.4;
    const t=.16+.31*j+.14*Math.cos(a);
    const green=[0x646939,0x82894b,0x667248][j];
    for(let i=0;i<(d===3?patches:3);i++){
      const u=highest+n*.14*Math.cos(a+1.8*i);
      const h=elbow+span*(t+.07*Math.cos(a+i*2.31));
      const seat=surface(rows,path,u,h,-.004);
      const r=.014+.009*Math.sin(i*2.1+a);
      if(tuft){
        const crown=seat.clone();
        crown.y+=r*.55;
        const peak=m.vertex(crown,green,.89);
        for(let k=0;k<6;k++){
          const phi=a+turn*k/6;
          const flake=ray(seat,phi,r*(.84+.37*Math.sin(phi*2+i)),.0015);
          const next=peak+1+(k+1)%6*2;
          const leaf=m.vertex(flake,0x52613a,.78);
          m.vertex(flake.clone().lerp(crown,.56),green,1.13+.17*Math.cos(phi));
          m.face(leaf,next,leaf+1);
          m.face(leaf+1,next,next+1);
          m.face(leaf+1,next+1,peak);
        }
        for(let k=0;k<5;k++){
          const phi=a+i*1.7+k*2.4;
          const tip=ray(crown,phi,.008+.004*Math.sin(a+i),.006+.004*Math.sin(k+a));
          m.blade(crown,tip,.0029,0x92a45a,.002);
        }
      }else m.bud(seat,r*1.46,r,green,4);
      if(d===3&&!tuft)for(let k=0;k<3;k++){
        const p=ray(seat,2.4*k,r*.53,r*.59);
        m.blade(p,ray(p,a+2.4*k,.009,.008+.006*Math.sin(a+i)),.0035,0x869848,.002);
      }
    }
    if(Math.sin(a*3.21)<-.43)continue;
    const side=Math.sign(Math.cos(a))||1;
    for(let k=0;k<(d===3?5:1);k++){
      const phi=a+k*2.4;
      let p=surface(rows,path,highest+n*side*(.36+.055*Math.sin(phi)),elbow+span*(t+.032*Math.sin(phi)),-.004);
      const length=.09+.063*Math.cos(phi*3.6)+.081*Math.sin(1.8*a)**2;
      const steps=d===3?8:3;
      let previous;
      for(let s=0;s<=steps;s++){
        const f=s/steps,w=.0036*(1.1-.96*f);
        if(s)p=ray(p,phi+f*3.1,.013*Math.sin(2.33*s+phi),-length/steps);
        const b=phi+.31*s;
        const hue=k%2?0x95966b:0x7e834e;
        const v=m.vertex(ray(p,b,w,0),hue,.6+f*.57);
        m.vertex(ray(p,b,-w,0),hue,1.17);
        if(s)m.quad(previous,previous+1,v+1,v);
        previous=v;
        if(d===3&&s>1&&s<6)m.blade(p,ray(p,b,.012,-.01-.023*Math.abs(Math.sin(s+b))),w*.69,0x878c5a,-.006);
      }
    }
  }
}

// Small uneven islands on the shaded surface of a branch. Use the actual
// ring triangles for the rim rather than projecting along a world axis.
export function patina(m,path,rows,seat,phase,scale=1){
  const n=rows[0].length-1;
  for(let j=0;j<3;j++){
    const anchor=seat+[-1.48,.62,1.37][j];
    const t=phase+2.4*j;
    const side=n*(.28+.13*Math.sin(t));
    for(let i=0;i<7;i++){
      const phi=t+i*2.4;
      const level=anchor+.21*Math.sin(phi*1.7),u=side+.56*Math.cos(phi);
      const r=scale*(.0036+.0027*Math.sin(phi*.42));
      const k=Math.floor(level);
      const along=r/path[k].distanceTo(path[k+1]);
      const width=r/rows[k][0].distanceTo(rows[k][1]);
      const center=m.vertex(surface(rows,path,u,level,.00071*scale),i%2?0x637144:0x778365);
      for(let v=0;v<6;v++){
        const a=phi+turn*v/6;
        const q=surface(rows,path,u+width*Math.sin(a),level+along*Math.cos(a),.00044*scale);
        const b=m.vertex(q,0xbaba8b,.61+.22*Math.sin(phi+v));
        m.face(center,b,center+1+(v+1)%6);
      }
    }
  }
}
