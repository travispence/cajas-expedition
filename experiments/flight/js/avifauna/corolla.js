// The contact frame stays attached to the original plant even as the
// observer changes detail. Distances in metres, rotations in radians.
const ramp=(v,a,b)=>{
  const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
  return t*t*(3-2*t);
};

// The rest height, neck pivot and bill root in createBird. Turning the
// breast also turns the head unless the bird counter-rotates its neck.
export function billOffset(sp,pitch,tilt,out={}){
  const [,h,l]=sp.body,{head,beak}=sp;
  const length=head.forward+head.r*.95+beak.length;
  const rise=head.up-head.r*.12-beak.drop;
  out.reach=l*.78*Math.cos(pitch)-h*.62*Math.sin(pitch)+length*Math.cos(tilt)-rise*Math.sin(tilt);
  out.height=sp.legHeight+h*.82+h*.62*Math.cos(pitch)+l*.78*Math.sin(pitch)
    +rise*Math.cos(tilt)+length*Math.sin(tilt);
  return out;
}

// Approach from a little way outside the petals. The fuchsia target
// predates the open tube and is 11 mm out along the petals. The stigma
// bends down, so aim slightly above the style. Do not bury the bird's
// face in long flowers if its bill is short. The tongue can still extend.
export function corollaVisit(shrub,axis,beak,skew){
  const key=shrub.mesh.userData.nectarPlant;
  const scale=shrub.size;
  const fuchsia=key==='fuchsia';
  const inset=fuchsia?.011*scale:0;
  const room=beak.length-(fuchsia?.0203:key==='oreocallis'?.0071:.005)*scale;
  const depth=Math.min(room,scale*({fuchsia:.0096,brachyotum:.0045,oreocallis:.0027,ribes:.0023})[key]);
  const lift=fuchsia?.00118*scale:0;
  const horizontal=Math.hypot(axis.x,axis.z);
  // Match the secant through the immersed part of the curved bill.
  const curve=Math.atan2(beak.drop*(2-Math.max(0,depth)/beak.length),beak.length);
  return {depth,inset,lift,horizontal,y:axis.y,curve,skew,
    tilt:Math.atan2(-axis.y,horizontal)+curve,offset:{}};
}

export function probeCorolla(b,tp,reduced){
  const tgt=b.target,c=tgt.corolla,t=b.actT;
  c.arrival??=b.heading;
  const turn=tgt.facing-c.arrival,join=ramp(t,0,.32);
  b.heading=c.arrival+Math.atan2(Math.sin(turn),Math.cos(turn))*join;
  // Line up, advance, hold for a short run of licks, back off. Long
  // visits can make a second, shallower approach before leaving.
  const bout=s=>ramp(s,.29,.52)*(1-ramp(s,.74,1.02));
  // A borderline two-sip visit still has to finish withdrawing. Shorten
  // only the second movement, keeping the first contact time unchanged.
  const second=b.dur>=1.85?.94*bout((t-1.02)*1.02/Math.min(1.02,b.dur-1.06)):0;
  const stroke=bout(t)+second;
  const free=reduced?0:1-stroke;
  const gap=.017*(1-stroke)-stroke*(c.inset+c.depth);
  const float=c.lift+free*.00163*Math.sin(t*8.4+c.skew);
  const pitch=.85+(reduced?0:.031*Math.sin(t*9+c.skew)+.017*Math.sin(t*15));
  const tilt=c.tilt+.025*Math.cos(t*5.1)*free;
  tp.bodyPitch=pitch;
  tp.headPitch=tilt-.45*pitch;
  const {reach,height}=billOffset(b.sp,pitch,tilt,c.offset);
  const away=reach+gap*c.horizontal-float*c.y;
  b.x=tgt.x+(tgt.flower.x-Math.sin(tgt.facing)*away-tgt.x)*join;
  b.z=tgt.z+(tgt.flower.z+Math.cos(tgt.facing)*away-tgt.z)*join;
  b.y=tgt.y+(tgt.flower.y-height+gap*c.y+float*c.horizontal-tgt.y)*join;
  const lick=reduced?.929:.53+.47*Math.cos((t-.52)*2*Math.PI*14.7+c.skew);
  tp.tongueDrop=c.curve;
  tp.tongue=ramp(stroke,.63,.93)*lick*(.0048+Math.max(0,-c.depth));
  // Account for licks between animation samples at lower frame rates.
  return stroke>.98 && (tp.tongue+c.depth>0 || t>=.55);
}

// Suppress the last few degrees of inertial lag as the bill enters the
// opening. Leave the arrival smooth even when a turn starts facing away.
export function alignProbe(p,tp,time){
  const a=ramp(time,.10,.30);
  p.bodyPitch+=(tp.bodyPitch-p.bodyPitch)*a;
  p.headPitch+=(tp.headPitch-p.headPitch)*a;
  p.headYaw*=1-a;p.bodyRoll*=1-a;p.bodyLift*=1-a;p.crouch*=1-a;
  p.tongue=tp.tongue??0;
  p.tongueDrop=tp.tongueDrop;
}

// The first visit in a guided *plant* study favours an exposed lateral
// flower on that shrub. A direct end-on view hides the bill behind the
// bird. Later visits and free-roaming birds use the normal sector lottery.
export function studyFlower(shrub,options,eye){
  let best,score=Infinity;
  for(const p of options){
    const axis=shrub.axes[shrub.flowers.indexOf(p)];
    const v=p.clone().sub(eye),distance=v.length();
    const alignment=-v.dot(axis)/distance;
    const cost=distance*(1+.64*Math.abs(alignment-.18)+Math.max(0,-alignment));
    if(cost<score){score=cost;best=p}
  }
  return best;
}
