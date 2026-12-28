// Lateral macro view, in millimetres. Shell plates have their own axes,
// so a swimming stroke can flex the abdomen without distorting the head
// or the feeding appendages. See Alonso & Jaume 2017 for diagnostic marks.
import {randomSequence} from './site.js';

const tau=Math.PI*2;
const lengths=[.87,.55,.55,.58,.61,.62,.61,.58,.61,.58,.54,.39,.29,.21];
export const bodyLength=lengths.reduce((n,d)=>n+d,0);
const angles=[-.54,-.48,-.37,-.24,-.105,.052,.19,.355,.57,.83,1.10,1.45,1.96,2.41];
const depths=[1.03,1.43,1.59,1.73,1.78,1.73,1.58,1.44,1.19,1.06,.98,.71,.51,.35];
const move=(p,a,d)=>[p[0]+Math.cos(a)*d,p[1]+Math.sin(a)*d];

// Measure arclength along the back. The tail tucks on the recovery
// stroke while the walking legs fold clear of the substrate.
export function bodyPlan(beat,swim){
  const joints=[],axes=[];
  const pulse=(.5+.5*Math.cos(beat))*swim;
  joints[4]=[0,-.48];
  for(let i=0;i<lengths.length;i++)axes[i]=angles[i]+(i-4)*(.034*pulse-.043*swim)-
    Math.max(0,i-7)*.09*(swim-pulse);
  for(let i=3;i>=0;i--)joints[i]=move(joints[i+1],axes[i],-lengths[i]);
  for(let i=4;i<lengths.length;i++)joints[i+1]=move(joints[i],axes[i],lengths[i]);
  return {joints,axes};
}

function pen(c,path,w,color){
  c.beginPath();c.moveTo(...path[0]);
  for(let i=1;i<path.length;i++)c.lineTo(...path[i]);
  c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
function oval(c,x,y,r,h,a,color){
  c.beginPath();c.ellipse(x,y,r,h,a,0,tau);c.fillStyle=color;c.fill();
}
function shell(c,depth,ink){
  const shade=c.createLinearGradient(0,-.03,0,depth);
  for(const [val,color] of [[0,ink?'#929182':'#9eaa93'],[.068,'#464e46'],[.22,'#191e1f'],
    [.53,'#0b1011'],[.82,'#181411'],[1,ink?'#76583f':'#554131']])shade.addColorStop(val,color);
  c.fillStyle=shade;c.fill();c.lineWidth=.015;c.strokeStyle='#0e1110';c.stroke();
}
function antenna(c,x,y,a,segments,length,time,back){
  let p=[x,y];
  for(let i=0;i<segments;i++){
    const f=i/segments;
    const next=move(p,a-.023*Math.sin(i)+.31*f+.17*Math.sin(time-f*3),
      length*(i<3?2.2:1)/(segments+3.6));
    const w=(i<3?.085-.012*i:.045-.026*f)*(back?.78:1);
    pen(c,[p,next],w,back?'#392b20':'#1f1b13');
    pen(c,[[p[0],p[1]-.44*w],[next[0],next[1]-.44*w]],w*.28,'#c6b473');
    oval(c,...next,w*.45,w*.57,a,'#7d633c');
    if(!back&&i%2===1)pen(c,[next,move(next,a+.69,.12-.056*f)],.009,'#766842');
    p=next;
  }
}

function legs(c,plan,t,swim,far){
  const {joints:j,axes:a}=plan;
  const phase=(far?Math.PI:0)+t*9;
  const shadow=far?'#27231c':'#2b221a',light=far?'#70523a':'#af8c5b';
  function limb(points,w){
    for(let k=1;k<points.length;k++){
      const width=w*(1.1-k/points.length*.75);
      const p=points[k-1],q=points[k];
      pen(c,[p,q],width,shadow);
      pen(c,[[p[0]-.22*width,p[1]],[q[0]-.27*width,q[1]]],width*.34,light);
      oval(c,...q,width*.43,width*.55,0,shadow);
      if(!far && k>1)for(let u=1;u<=3;u++){
        const b=[p[0]+u*(q[0]-p[0])/4,p[1]+u*(q[1]-p[1])/4];
        pen(c,[b,[b[0]+(q[0]-p[0])*.32-.049,b[1]+.087]],.009,'#99865b');
      }
    }
  }
  // Seven pairs of limbs. The first two are folded grasping appendages.
  // The forward and rear walking legs reach the same leaf surface at rest.
  for(let i=1;i<=7;i++){
    const p=move(move(j[i],a[i],lengths[i]*.5),a[i]+Math.PI/2,depths[i]*.71);
    const pulse=Math.sin(phase+2.5*i),side=i<=4?-1:1;
    if(i<3){
      const reach=(.16+.087*pulse)*(1-swim);
      const elbow=[p[0]+.14,p[1]+.49];
      const palm=[p[0]-.28-reach,p[1]+.74+reach-i*.09];
      const claw=move(palm,3.86+.18*pulse,.31);
      limb([p,elbow,[p[0]-.08,elbow[1]+.18],palm,claw],i===1?.132:.175);
      oval(c,...palm,i===1?.176:.237,i===1?.084:.142,.48,shadow);
      oval(c,palm[0]-.024,palm[1]-.058,.14,.032,.52,light);
      pen(c,[claw,move(claw,1.73+reach,.14),move(claw,1.39+reach,.21)],.025,light);
    }else{
      const d=side*((i===3?.88:i===4?.27:.55+.49*(i-5))+(far?.22:0));
      const angle=Math.sin(phase+.47*i);
      const end=[p[0]+d+swim*(.54*angle+.5-d*.24),2.32-swim*(.74-.19*angle)];
      const knee=[p[0]-.18*side+swim*angle*.13,p[1]+.53];
      const hock=[.54*knee[0]+.46*end[0]+.26*side,end[1]-.48+swim*.15];
      const toe=[end[0]+side*.05,end[1]-.12];
      limb([p,knee,hock,toe,end],i>4?.156:.114);
      pen(c,[toe,end,[end[0]-.07*side,end[1]+.035]],.022,shadow);
      if(i>4){
        oval(c,...p,.28,.50,-.28,shadow);
        oval(c,p[0]-.136,p[1],.045,.35,-.26,light);
      }
    }
  }
  // Pleopods beat in a travelling wave under the abdomen.
  for(let i=8;i<11;i++){
    const p=move(j[i],a[i]+Math.PI/2,depths[i]*.8);
    const dir=1.9+.32*swim+.61*Math.sin(phase*1.3+i*.72)*(.29+.71*swim);
    const knee=move(p,dir,.44);
    limb([p,knee],.14);
    for(let k=0;k<2;k++){
      const angle=dir-.04+.31*k;
      pen(c,[knee,move(knee,angle,.53)],.048,shadow);
      for(let n=0;n<8;n++){
        const q=move(knee,angle,n*.065);
        pen(c,[q,move(q,angle-.47,.19)],.012,light);
      }
    }
  }
}

// While turning on the plant, the paired limbs separate in projection.
// Keep the same dorsal joints and walking surface as the lateral view.
// The body is laterally compressed. Width is an illustrative estimate.
function turnOnLeaf(c,plan,time,side,depth){
  const {joints:j,axes:a}=plan;
  const project=([x,y],z)=>[x*side+z*depth,y];
  const anchor=(i,f)=>move(move(j[i],a[i],lengths[i]*.5),a[i]+Math.PI/2,depths[i]*f);
  for(const sign of [-1,1]){
    for(let i=7;i>0;i--){
      const p=anchor(i,.7),dir=i<5?-1:1;
      const grasp=i<3,pulse=Math.sin(8*time+i*.7)*.08;
      const knee=[p[0]-.17*dir,p[1]+.45];
      const toe=grasp?[p[0]-.5,p[1]+.7+pulse]:[p[0]+dir*(i<5?.55:.5+.49*(i-5)),2.32];
      const ankle=[(knee[0]+toe[0])*.5+.23*dir,toe[1]-(grasp?.06:.35)];
      const h=grasp?.46:1.02+.19*Math.sin(i*1.72)+.042*pulse;
      const ends=[project(p,sign*.25),project(knee,sign*h),project(ankle,sign*h*1.27),project(toe,sign*h*.9)];
      pen(c,ends,.083,'#281f14');
      pen(c,ends,.021,'#aa875e');
      if(grasp)oval(c,...ends[3],.088,.151,.34*sign,'#392616');
    }
  }
  // The far tail passes behind the thorax as the head turns towards us.
  for(let i=j.length-2;i>=0;i--){
    const d=depths[i],p=project(anchor(i,.48),0);
    const w=Math.hypot(lengths[i]*.77*side,d*.34*depth);
    c.save();c.translate(...p);c.rotate(Math.atan2(Math.sin(a[i])*side,Math.cos(a[i])));
    c.beginPath();c.ellipse(0,0,w,d*.52,0,0,tau);
    c.translate(0,-d*.5);shell(c,d,false);c.restore();
  }
  const face=anchor(0,.48);
  for(const sign of [-1,1]){
    const eye=project([face[0]-.23,face[1]-.098],.285*sign);
    if(side*sign>-.27){
      oval(c,...eye,.142,.139,0,'#80562f');
      oval(c,...eye,.124,.125,0,'#0a0a08');
      oval(c,eye[0]-.019,eye[1]-.037,.031,.034,0,'#f4eac4');
    }
    for(const upper of [true,false]){
      const n=upper?15:22,length=upper?2.22:3.62;
      let last=project([face[0]-.29,face[1]+(upper?-.25:.18)],.11*sign);
      for(let k=1;k<=n;k++){
        const f=k/n,reach=f*length;
        const sway=.12*Math.sin(1.75*time-2*f+sign*.5);
        const height=(upper?-.25:.18)+reach*((upper?-.06:.54)+sway-.23*f);
        const tip=project([face[0]-.24-reach,face[1]+height],sign*(.11+reach*((upper?.35:.47)+sway)));
        pen(c,[last,tip],k<4?.068:.041-.024*f,'#302514');
        oval(c,...tip,.012,.014,0,'#b8985b');
        last=tip;
      }
    }
  }
}

export function drawAmphipod(c,time,swim=0,ink=false,turn=-1){
  c.save();
  c.lineCap=c.lineJoin='round';
  const plan=bodyPlan(time*8,swim),{joints:j,axes:a}=plan;
  const side=-turn;
  if(Math.abs(side)<.85){
    const blend=Math.min(1,(.85-Math.abs(side))/.35);
    c.save();c.globalAlpha*=blend;
    turnOnLeaf(c,plan,time,side,Math.sqrt(1-side*side));
    c.restore();
    if(blend===1){c.restore();return;}
    c.globalAlpha*=1-blend*blend;
  }
  c.scale(side,1);
  const rng=randomSequence(5435);
  const hair=time*1.75;
  const head=(angle,fn)=>{
    c.save();c.translate(...j[0]);c.rotate(angle);fn();c.restore();
  };
  head(a[0],()=>{
    antenna(c,.09,.24,3.63,15,2.18,hair+.7,true);
    antenna(c,.19,.63,3.18,22,3.48,hair+.78,true);
  });
  legs(c,plan,time,swim,true);
  for(let i=11;i<14;i++){
    const p=move(j[i],a[i]+Math.PI/2,depths[i]*.42);
    const angle=a[12]+.21*(i-11),base=move(p,angle,1.02-.24*(i-11));
    pen(c,[p,base],.12,'#231d16');
    for(let k=0;k<(i===13?1:2);k++){
      const tip=move(base,angle+.24*k,.51-.16*(i-11));
      pen(c,[base,tip],.047,'#4e3921');
      pen(c,[tip,move(tip,angle,.11)],.018,'#907754');
    }
  }
  legs(c,plan,time,swim,false);
  for(let i=13;i>=1;i--){
    c.save();c.translate(...j[i]);c.rotate(a[i]);
    const d=depths[i],l=lengths[i];
    const edge=i<5?.98:i<8?.93:1.13;
    c.beginPath();c.moveTo(-.085,.052);
    c.quadraticCurveTo(l*.32,-.076,l+.049,.01);
    c.bezierCurveTo(l+.081,d*.21,l+.025,d*.53,l*edge+.046,d*.76);
    if(i>=8 && i<11)c.lineTo(l*edge+.103,d*.96);
    c.quadraticCurveTo(l*.51,d*1.16,-.059,d*.90);
    c.bezierCurveTo(-.131,d*.61,-.064,d*.25,-.085,.052);
    c.closePath();shell(c,d,ink);
    c.clip();
    // Thin growth lines and broken highlights along the overlapping plates.
    pen(c,[[l*.94,.067],[l*.93,d*.29],[l*.99,d*.69],[l*.945,d*.97]],.021,'#bd986466');
    pen(c,[[.02,.033],[l*.36,.014],[l*.80,.03]],.034,'#dbddbb8f');
    if(i<=7){
      c.beginPath();c.moveTo(-.08,d*.63);
      c.quadraticCurveTo(l*.38,d*.51,l*1.03,d*.61);
      c.lineTo(l*1.2,d*1.2);c.lineTo(-.1,d*1.2);c.closePath();
      c.fillStyle='#5b504536';c.fill();c.lineWidth=.022;c.strokeStyle='#91785165';c.stroke();
    }
    for(let k=0;k<(ink?156:44);k++){
      const x=l*rng(),y=d*rng(),r=.005+rng()*.019;
      oval(c,x,y,r,r*.65,rng()*tau,k%3?'#bda7784a':'#0d101496');
    }
    c.restore();
  }
  head(a[0],()=>{
    for(let i=0;i<6;i++){
      const p=[.24+.082*i,.92],q=move(p,2.07-.09*i+.15*Math.sin(hair*5+i),.39);
      pen(c,[p,q,move(q,3.23,.16)],.082,'#493623');
    }
    c.beginPath();
    c.moveTo(.94,0);c.bezierCurveTo(.33,-.092,.035,.047,.02,.193);
    c.lineTo(.044,.39);c.lineTo(-.015,.51);c.lineTo(.006,.694);
    c.bezierCurveTo(.26,.78,.17,1.11,.57,1.15);
    c.lineTo(.94,1.11);c.quadraticCurveTo(.84,.45,.94,0);
    shell(c,1.16,ink);
    for(let k=0;k<68;k++)oval(c,.15+.65*rng(),.22+.51*rng(),.014,.011,0,'#b7915e4a');
    antenna(c,.08,.26,3.82,15,2.28,hair,false);
    antenna(c,.13,.69,3.14,22,3.76,hair+.18,false);
    oval(c,.34,.366,.159,.157,0,'#8f7145');
    oval(c,.34,.366,.14,.142,0,'#050a0c');
    for(let k=0;k<9;k++)oval(c,.34+.09*Math.cos(k*.69),.366+.09*Math.sin(k*.69),.018,.015,0,'#43504e');
    oval(c,.302,.311,.044,.029,-.53,'#f3f3cc');
  });
  c.restore();
}
