// Metres. Design the whole support network before tessellating any bark,
// foliage or fruit. Daughters and epiphyte arms sample their actual parents.
import {ray,turn,vec} from '../illincocha/plant-mesh.js';

const golden=2.399963229728653;
// First substantial fork (tree height), lateral travel (crown radius),
// amplitude of axis deflections, upper spread, bole radius in metres.
// Inferred forms, not measurements of the individual trees in the plot.
const habit={
  myrcianthes:[.29,.34,.10,.41,.141],
  ocotea:     [.43,.21,.037,.62,.257],
  weinmannia: [.37,.24,.038,.34,.16],
  miconia:    [.33,.32,.046,.51,.122],
  cornus:     [.37,.25,.034,.59,.14],
  hedyosmum:  [.34,.27,.062,.35,.146],
  vallea:     [.32,.31,.079,.34,.106],
  prumnopitys:[.42,.068,.017,.51,.242],
};
export function onStem(path,y){
  let i=1;
  while(i<path.length-1&&path[i].y<y)i++;
  const p=path[i-1],q=path[i];
  return p.clone().lerp(q,Math.max(0,Math.min(1,(y-p.y)/(q.y-p.y))));
}

export const taper=[[1.54,1.17,1,.91,.72,.52,.31,.09],[.77,.62,.44,.26,.05]];
export function scaffold({id,height:h,radius:w},random,leadersOnly=false){
  const [low,reach,kink,spread,width]=habit[id];
  const pine=id==='prumnopitys',parasol=id==='ocotea',opposite=id==='cornus';
  const narrow=id==='vallea'?.79:1;
  // The first LCG roll is strongly correlated with adjacent seed values.
  for(let j=0;j<=id.length;j++)random();
  const a=turn*random()+id.charCodeAt(0)*golden,side=random()<.5?-1:1;
  const age=random(),r=width*(.79+.36*age),lean=reach*(.68+.54*random());
  const height=h*(.827+.059*random()+(pine?.029:0));
  const exposure=.19+.72*random(),opening=a+Math.PI*(.65+.72*random());
  const forkY=h*(low-.062+.13*random());
  const p=(angle,radius,y)=>ray(vec(0,y,0),angle,w*radius,0);
  const ankle=p(a+side*1.8,kink*.17,.21);
  const fork=p(a+side*1.1,kink*(.46+.86*random()),forkY);
  const root=vec(0,-.29,0);
  const first=p(a-side*1.6,kink*.44,forkY*.48);
  const main=[root,ankle,first,fork];
  const axes=[main];
  if(!pine)axes.push([fork]);
  for(const [i,axis] of axes.entries()){
    const b=a+(i?side*(1.96+random()*1.94):0);
    const end=i?height*(.78+.158*random()):height;
    for(let j=1;j<=4;j++){
      const t=j*.25,elbow=j===1?.53:.34;
      const bend=Math.sin(t*4.7)*side*(i?-1:1);
      const q=p(b+bend*elbow,lean*(t+.22*Math.sin(t*Math.PI)),forkY+(end-forkY)*t);
      q.addScaledVector(fork.clone().setY(0),1-t);
      axis.push(ray(q,b+1.57,random()*w*kink*(j%2?1:-1),0));
    }
  }
  // Leave light around the low saddle. The two arrayán leaders turn
  // away from each other around the orchid and tank bromeliad supports.
  const garden=id==='myrcianthes';
  if(garden){
    main[4].z-=.32;
    main[5].z-=.18;
    axes[1][1].z+=.36;
    axes[1][2].z+=.22;
  }
  if(leadersOnly)return {axes,r};
  const arms=[];
  const count=pine?10:7;
  const tall=parasol||id==='weinmannia';
  const trunkTurns=axes.map(axis=>Math.atan2(axis.at(-1).z,axis.at(-1).x));
  for(let i=0;i<count;i++){
    const f=i/(count-1);
    const b=a+(opposite?Math.floor(i/2)*1.58+(i%2)*Math.PI:i*golden)+(.5-random())*(opposite?.24:.87);
    const sideLight=Math.cos(opening-b)*exposure;
    const dominant=pine||Math.cos(b-trunkTurns[0])>Math.cos(b-trunkTurns[1]);
    const axis=axes[dominant?0:1],top=axis.at(-1);
    const base=pine?.45:garden?.56:Math.max(.51,low+.096);
    const slope=opposite?Math.floor(i/2)*.325:f;
    const level=h*(base+((parasol?.806:.834)-base)*slope+.086*(random()-.5)+.024*sideLight);
    const y=Math.min(top.y-.16,Math.max(forkY+.059+i*.048,level-h*(.123+.08*random())));
    // The lowest limbs used to crowd the main division into a whorl.
    // Stagger their collars along the live wood. A low limit on the
    // sarar keeps the climbing arms clear of its highest perch.
    const drop=tall&&i===0?(parasol?.46:.23)*(.87+.38*Math.sin(2.47*b)):0;
    const lift=tall&&i===1?.18+.14*Math.cos(3.1*b):0;
    const heightAtStem=Math.min(top.y-.16,Math.max(id==='weinmannia'?h*.37:0,y-drop+lift));
    const start=onStem(heightAtStem<forkY?main:axis,heightAtStem);
    const foot=narrow*(.65*(1-f*f)+spread*f*f)*(.82+.28*random()+.16*sideLight);
    const end=p(b,foot,level);
    if(pine){
      end.x*=1-.15*f;end.z*=1-.15*f;
    }
    const elbow=start.clone().lerp(end,.42);
    const twist=ray(elbow,b+side*1.57,w*(.028+.084*random()),h*(random()-.42)*.052);
    const shoulder=ray(start.clone().lerp(end,.74),b-side*1.57,w*.051,-h*.025);
    let neck;
    if(tall){
      // Older horizontal arms dip before their tips recover. The sarar
      // keeps a steeper line on its short, sheltered side.
      const sag=(.36+.24*age+.25*sideLight)*(.49+.38*Math.sin(2.1*b));
      twist.lerp(elbow,.34);
      twist.y-=sag*(parasol?.43:.23);
      shoulder.y+=.13+.071*Math.sin(3.9*b)-.18*sag;
      shoulder.lerp(twist.clone().lerp(end,.53),.41);
      neck=start.clone().lerp(twist,.41);
      neck.y-=start.distanceTo(twist)*(.064+.053*Math.sin(3.74*b));
    }
    const fan=w*narrow*(pine?.39-.07*f:.324+.11*random())*(1+.12*sideLight);
    const thick=h*(pine?.061:.061+.025*random());
    const growth=[];
    for(let j=0;j<4;j++){
      // A shorter shoulder and two unequal lateral spurs extend the
      // crown partway along each supporting limb, not only at its tip.
      const t=b+[.22,-1.09,1.32,-1.72][j]+(random()-.5)*.58;
      const base=j===0?end:j===1?shoulder:twist.clone().lerp(shoulder,j===2?.78:.34);
      const tip=ray(base,t,fan*(.36+random()*.46),thick*(random()*1.64-.39));
      if(garden)tip.y=Math.max(tip.y,3.46-Math.min(tip.x,0)*.37);
      const span=fan*(.74+.39*random()),rise=thick*(.87+.34*random());
      // A low fruiting tree carries the canopy close to the feeding zone.
      // Keep the near, sun-facing laterals up above the open branch.
      const open=id==='miconia'&&tip.x>.48&&tip.y<4;
      if(open){
        tip.y=Math.max(tip.y,2.99+rise*.84+.22*Math.max(tip.z,0));
      }
      const elbow=ray(base.clone().lerp(tip,.53),t+side*1.57,.15*span,-.17*rise);
      if(open)elbow.y=Math.max(elbow.y,tip.y-rise*.48);
      growth.push({base,tip,elbow,t,span,rise,open});
    }
    arms.push({neck,nodes:[start,twist,shoulder,end],end,b,f,growth});
  }
  // The terminal fork is supported by the live axis. Let the offset
  // leader climb in shelter or carry back across an exposed shoulder.
  for(const axis of axes){
    const q=axis.at(-1),b=Math.atan2(q.z,q.x);
    const width=w*narrow*(pine?.39:.34);
    const twigs=[];
    for(let j=0;j<3;j++){
      const t=b+j*golden,span=width*(.64+.22*random());
      const limb=j===0?q:q.clone().lerp(axis.at(-2),.29+.22*j);
      const tip=ray(limb,t,span*(j===0?.31:.83),h*(.019+.026*random()));
      twigs.push({base:limb,tip,t,span,rise:h*(j===0?.074:.082)});
    }
    axis.twig=twigs;
  }
  return {a,age,r,root,axes,arms};
}
