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
function antenna(c,x,y,a,segments,length,time,side,view,depth){
  let p=[x,y];
  const back=side>0;
  for(let i=0;i<segments;i++){
    const f=i/segments;
    const angle=a-.023*Math.sin(i)+.31*f+.17*Math.sin(time-f*3);
    const reach=length*(i<3?2.2:1)/(segments+3.6);
    // Project each segment individually. Scaling the whole whisker at
    // the head erased the far one as it crossed the line of sight.
    const fan=.47+.29*f+.074*Math.sin(time*.77-2.8*f)+.19*(1-view);
    const span=view-side*depth*fan;
    const next=[p[0]+Math.cos(angle)*reach*span,p[1]+Math.sin(angle)*reach];
    const w=(i<3?.085-.012*i:.045-.026*f)*(back?1-.22*view:1);
    pen(c,[p,next],w,back?'#392b20':'#1f1b13');
    pen(c,[[p[0],p[1]-.44*w],[next[0],next[1]-.44*w]],w*.28,'#c6b473');
    oval(c,...next,w*.45,w*.57,a,'#7d633c');
    if(!back&&i%2===1)pen(c,[next,move(next,a+.69,(.12-.056*f)*view)],.009,'#766842');
    p=next;
  }
}

// The three pairs pass a wave forwards beneath the abdomen. Both sides of
// a pair open together on the power stroke and fold for the return.
// The slow underlying modulation keeps a resting animal ventilating.
export const paddlePhase=t=>t*15.2+.89*Math.sin(1.08*t)+.42*Math.sin(2.56*t);
export function paddleStroke(t,index,swim=0){
  const beat=paddlePhase(t)+index*.89;
  const drive=.5+.5*Math.sin(beat);
  const angle=1.89+.08*swim+(.41+.26*swim)*Math.cos(beat);
  return {angle,drive};
}

function legs(c,plan,t,swim,far,view,depth){
  const {joints:j,axes:a}=plan;
  const phase=(far?Math.PI:0)+t*9;
  const sideDepth=(far?-depth:depth);
  const project=([x,y],d)=>[x*view+d*sideDepth,y];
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
  // The body yaws over fixed grips. Neighbours take turns lifting and
  // replanting, with all grips settled when viewed exactly head-on.
  const progress=4*Math.acos(view)/Math.PI,step=Math.floor(progress);
  const spread=step*Math.PI/4,leading=far?1:0;
  // Seven pairs of limbs. The first two are folded grasping appendages.
  // The forward and rear walking legs reach the same leaf surface at rest.
  for(let i=1;i<=7;i++){
    const p=move(move(j[i],a[i],lengths[i]*.5),a[i]+Math.PI/2,depths[i]*.71);
    const pulse=Math.sin(phase+2.5*i),side=i<=4?-1:1;
    if(i<3){
      const reach=(.16+.087*pulse)*(1-swim);
      const elbow=[p[0]+.14,p[1]+.49];
      const grip=[p[0]-.28-reach,p[1]+.74+reach-i*.09];
      const palm=project(grip,.19+i*.079);
      const claw=project(move(grip,3.86+.18*pulse,.31),.09+i*.076);
      limb([project(p,.19),project(elbow,.33),project([p[0]-.08,elbow[1]+.18],.36),palm,claw],
        i===1?.132:.175);
      oval(c,...palm,i===1?.176:.237,i===1?.084:.142,.48,shadow);
      oval(c,palm[0]-.024,palm[1]-.058,.14,.032,.52,light);
      pen(c,[claw,move(claw,1.73+reach,.14),move(claw,1.39+reach,.21)],.025,light);
    }else{
      const d=side*((i===3?.88:i===4?.27:.55+.49*(i-5))+(far?.22:0));
      const angle=Math.sin(phase+.47*i);
      const end=[p[0]+d+swim*(.54*angle+.5-d*.24),2.32-swim*(.52-.25*angle)];
      const knee=[p[0]-.18*side+swim*angle*.13,p[1]+.53];
      const hock=[.54*knee[0]+.46*end[0]+.26*side,end[1]-.48+swim*.15];
      const toe=[end[0]+side*.05,end[1]-.12];
      // Both sets of legs use the same stroke and ground positions at
      // every yaw. Width, rather than a second faded body, separates them.
      const width=.94+.26*Math.sin(1.73*i)+.15*swim*angle;
      const heel=project(toe,width*.91),foot=project(end,width*.94);
      const root=project(p,.24),ankle=project(hock,1.13*width);
      if(depth>.00001){
        const pivot=a=>end[0]*Math.cos(a)+(far?-1:1)*width*.94*Math.sin(a);
        const raw=(progress-step)*2-((i+leading)%2);
        const u=Math.max(0,Math.min(1,raw)),s=u*u*(3-2*u);
        const rise=.28*Math.sin(Math.PI*s);
        const delta=(1-s)*pivot(spread)+s*pivot(spread+Math.PI/4)-foot[0];
        foot[0]+=delta;heel[0]+=delta;ankle[0]+=delta*.58;
        foot[1]-=rise;heel[1]-=rise;ankle[1]-=.78*rise;
      }
      limb([root,project(knee,width),ankle,heel,foot],i>4?.156:.114);
      pen(c,[heel,foot,[foot[0]-.07*side,foot[1]+.035]],.022,shadow);
      if(i>4){
        oval(c,...root,.28,.50,-.28,shadow);
        oval(c,root[0]-.136,root[1],.045,.35,-.26,light);
      }
    }
  }
  if(view<.15)return;
  c.save();c.scale(view,1);
  // Three paired, two-branched fans. Fine hairs spread with the paddles.
  for(let i=8;i<11;i++){
    const p=move(j[i],a[i]+Math.PI/2,depths[i]*.79);
    const {angle,drive}=paddleStroke(t,i-8,swim);
    const dir=angle+(far?.077:-.035);
    const knee=move(p,dir,.39);
    limb([p,knee],.118);
    for(let k=0;k<2;k++){
      const axis=dir+.24*(1-drive)+(k-.5)*(.10+.31*drive);
      const tip=move(knee,axis,.52);
      pen(c,[knee,tip],.048,shadow);
      if(far)continue;
      pen(c,[knee,tip],.015,light);
      for(let n=2;n<=9;n++){
        const q=move(knee,axis,n*.055);
        const reach=(.18+.113*drive)*(.83+.17*Math.sin(n*.38));
        const bristle=axis+(k?1:-1)*(.18+.55*drive);
        pen(c,[q,move(q,bristle,reach*.45),move(q,bristle+.095,reach)],.012,'#aa8c5c');
        const ring=move(q,axis+1.57,.029);
        pen(c,[q,ring],.013,'#ad9569');
      }
    }
  }
  c.restore();
}

// Project each plate around its centre. When the animal turns, a narrower
// transverse section becomes visible. The projected back and leg roots
// keep their positions through the turn. Width is an illustrative estimate.
function plate(c,position,angle,length,depth,view){
  const breadth=(1-view)*depth*.71;
  const cs=Math.cos(angle),sn=Math.sin(angle);
  c.translate(position[0]*view-breadth*.5,position[1]+sn*length*.5*(1-view));
  c.transform(cs*view+breadth/length,sn*view,-sn*view,cs*view+(1-view),0,0);
}

export function drawAmphipod(c,time,swim=0,ink=false,turn=-1){
  c.save();
  c.lineCap=c.lineJoin='round';
  const plan=bodyPlan(time*8,swim),{joints:j,axes:a}=plan;
  const side=-turn;
  const view=Math.min(1,Math.abs(side)),depth=Math.sqrt(1-view*view);
  c.scale(side<0?-1:1,1);
  const rng=randomSequence(5435);
  // Short, separate bouts of probing between strokes. The lower pair
  // sweeps farther. Keep the bases seated against the head.
  const sample=.5+.5*Math.sin(.88*time+1.09*Math.sin(time*1.71));
  const hair=time*1.63+.45*Math.sin(time*2.35);
  const reach=(1-swim)*sample*sample;
  const mouth=.055+.13*reach;
  const head=(angle,fn)=>{
    c.save();plate(c,j[0],angle,lengths[0],1.39,view);fn();c.restore();
  };
  const feelers=far=>{
    const sign=far?1:-1,m=sign*view;
    // Keep the left and right beat phases when the visible side swaps.
    const hand=side<0?-sign:sign;
    c.save();c.translate((.46+sign*.33)*(1-view),.13*(1-view));
    // As the head turns towards us the upper pair opens laterally.
    // The lower, longer pair clears the mouth instead of crossing it.
    antenna(c,(.085+.005*m)*view,.25,3.49+.235*view-.095*m+.095*reach,15,2.23-.05*m,
      hair+.35*(1+hand),sign,view,depth);
    antenna(c,(.16+.03*m)*view,.67,2.99+.17*view+.02*m-.20*reach,22,3.62-.14*m,
      hair+.48+.3*hand,sign,view,depth);
    c.restore();
  };
  if(view>=.45)head(a[0],()=>feelers(true));
  legs(c,plan,time,swim,true,view,depth);
  c.save();c.scale(view,1);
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
  c.restore();
  legs(c,plan,time,swim,false,view,depth);
  for(let i=13;i>=1;i--){
    const d=depths[i],l=lengths[i];
    c.save();plate(c,j[i],a[i],l,d,view);
    const edge=i<5?.98:i<8?.93:1.13;
    // Ease the outside edges into the rounded transverse carapace.
    const mix=(x,u)=>x*view+u*(1-view);
    c.beginPath();c.moveTo(mix(-.085,.5*l),.025);
    c.quadraticCurveTo(mix(l*.32,1.04*l),mix(-.076,.012),l+.049,mix(.01,d*.39));
    c.bezierCurveTo(l+.081,mix(d*.21,d*.55),l+.025,d*.62,mix(l*edge+.046,.93*l),d*.76);
    if(i>=8 && i<11)c.lineTo(mix(l*edge+.103,.75*l),d*.96);
    c.quadraticCurveTo(l*.51,d*1.16,mix(-.059,.05*l),mix(d*.90,d*.76));
    c.bezierCurveTo(-.131,d*.61,-.064,d*.07,mix(-.085,.5*l),.025);
    c.closePath();shell(c,d,ink);
    c.clip();
    // Thin growth lines and broken highlights along the overlapping plates.
    pen(c,[[l*.94,.067],[l*.93,d*.29],[l*.99,d*.69],[l*.945,d*.97]],.021,'#bd986466');
    pen(c,[[.02,mix(.033,d*.14)],[l*.36,.014],[l*.80,mix(.03,d*.08)]],.034,'#dbddbb8f');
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
      const p=[.24+.082*i,.92],q=move(p,2.07-.09*i+mouth*Math.sin(hair*5+i),.39);
      pen(c,[p,q,move(q,3.23,.16)],.082,'#493623');
    }
    c.beginPath();
    const u=1-view;
    c.moveTo(.94-.46*u,0);c.bezierCurveTo(.33,-.092*view,.035,.047,.02,.193+.12*u);
    c.lineTo(.044*view,.39);c.lineTo(-.015,.51);c.lineTo(.006,.694);
    c.bezierCurveTo(.26-.18*u,.78+.2*u,.17+.07*u,1.11,.57-.09*u,1.15);
    c.lineTo(.94-.34*u,1.11);
    c.bezierCurveTo(.88+.19*u,.89,.88+.18*u,.24,.94-.46*u,0);
    shell(c,1.16,ink);
    for(let k=0;k<68;k++)oval(c,.15+.65*rng(),.22+.51*rng(),.014,.011,0,'#b7915e4a');
    if(view<.45)feelers(true);
    feelers(false);
    function eye(x,y,r){
      c.save();c.translate(x,y);c.scale(r,r);
      oval(c,0,0,.159,.157,0,'#8f7145');
      oval(c,0,0,.14,.142,0,'#050a0c');
      for(let k=0;k<9;k++)oval(c,.09*Math.cos(k*.69),.09*Math.sin(k*.69),.018,.015,0,'#43504e');
      oval(c,-.038,-.055,.044,.029,-.53,'#f3f3cc');
      c.restore();
    }
    eye(.34*view+.23*(1-view),.366,1-.19*u);
    if(view<.56)eye(.71+.16*view,.366,Math.min(1-.19*u,(.56-view)*2.7));
  });
  c.restore();
}
