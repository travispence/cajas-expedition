import * as THREE from "../../vendor/three.module.js";

// Surface choreography in body lengths. The scheduler owns action duration,
// heading, safe underwater travel and the shared ripples.
const ease = (a, b, value) => {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)));
  return t*t*(3-2*t);
};

export function waterDepth(b, pose) {
  const {kind, sp, actT, dur} = b;
  const t = Math.min(actT/dur,1);
  const grebe = kind === 'grebe', coot = kind === 'andean-coot';
  const h = sp.body[1], stance = sp.stance ?? 0;
  if (b.act === 'dive') {
    // Roll over the breast before the kick takes the back underwater.
    // The grebe slips through, the stiff-tail and coot rise on the stroke.
    const push = ease(0,.29,t)*(1-ease(.29,.62,t));
    const tip = ease(.014,grebe?.63:.72,t);
    pose.bodyPitch = stance - (grebe?1.14:coot?1.13:1.24)*tip;
    pose.headPitch = -.76*ease(.015,.39,t)+.18*tip;
    pose.tailPitch = -((sp.tailPitch ?? 0) + .084)*ease(.013,.57,t);
    return h*push*(grebe?.12:coot?.54:.36)-sp.length*.718*ease(grebe?.31:.37,1,t);
  }
  if (b.act === 'surface') {
    // Nose-up, then a smaller counter-movement as the mantle sheds water.
    // Join the hidden route at exactly its final depth.
    const rise = ease(0,.31,t)*(1-ease(.35,.85,t));
    const settle = Math.sin(Math.PI*ease(.53,1,t));
    pose.bodyPitch = stance + (grebe?.41:.33)*rise - .069*settle;
    pose.headPitch = -.06*rise + .134*settle;
    pose.tailPitch = -(sp.tailPitch ?? 0)*rise;
    return -.5*(1-t)**3 + .179*h*settle;
  }
  // Reaching ducks keep the bill low and probe in a small arc. A pintail
  // can reach considerably further at the same angle of upending.
  const deep = ease(.007,.17,t)*ease(0,.175,1-t);
  const pintail = kind === 'yellow-billed-pintail';
  pose.bodyPitch = stance - (pintail?1.54:1.36)*deep;
  pose.headPitch = -.73*deep;
  pose.tailPitch = (pintail?0:.15)*(1-deep) - (sp.tailPitch??0)*deep;
  return -h*(pintail?1.13:.96)*deep;
}

// Aim the existing rigid bill through an arc of scapulars. The grebe's
// neck is just as long as its bill-plus-head, while a stiff-tail's is
// short. A constant pitch would leave one suspended over the mantle.
export function waterComfort(b, tp, reduced) {
  const {sp, actT:t}=b;
  const h=sp.head, k=sp.beak;
  const up=h.up-.11*h.r-(k.flat?.55*k.r:sp.guide===18?.0094:0);
  const forward=h.forward+.91*h.r+k.length;
  const length=Math.hypot(up,forward);
  const rest=b.act==='rest';
  const side=rest?1:(b.aux.side??=Math.random()<.5?-1:1);
  const stroke=rest||reduced?0:Math.sin(7.3*t+.71*Math.sin(3.4*t));
  const [w,height]=sp.body;
  const reach=(rest?.357:.684+.072*stroke)*w;
  tp.headYaw=side*(Math.PI-Math.asin(Math.min(.89,reach/length)));
  const level=rest?.714:.585+.196*stroke;
  tp.headPitch=.55*tp.bodyPitch-Math.atan2(up,forward)+Math.asin((level-.686)*height/length);
  tp.bodyLift=height*(.033*Math.sin(1.84*t)-.034);
  if(!rest)tp.fold=.891-.039*stroke;
}

// Apply the timed parts after generic damping so quick entries stay
// readable at 30 Hz. Store no independent clock.
export function aquaticPose(b, p, reduced, distance) {
  const {act, actT, tp} = b;
  const moving = (act==='swim'||act==='retreat')&&b.target;
  const dive = act==='dive'||act==='surface';
  const upend = act==='dabble';
  const neck=moving&&b.kind==='andean-coot'&&!reduced;
  // Coots advance the head first, then the body catches up. Measured
  // distance keeps that motion and the alternating feet in step.
  const phase=b.legPhase*4.4;
  p.bob = neck?.118*(Math.sin(phase)+.24*Math.sin(2*phase)):0;
  p.paddle = distance<21 && act!=='settle';
  p.pairedStroke = dive || b.kind==='grebe';
  p.paddlePhase = reduced?.06:moving?b.legPhase*4.4:act==='dive'?actT*16-3.36:actT*(dive?17:upend?14:2.3)-1.28;
  p.paddleForce = (dive||moving?1:upend?.64:.17)*(reduced?.37:1);
  p.thrust = act==='dive'?ease(.01,.18,actT)*ease(.35,.23,actT):0;
  p.heldUnder = upend?ease(.15,.6,actT)*ease(.05,.59,b.dur-actT):0;
  if (act === 'dive' || act === 'surface' || act === 'dabble') {
    p.bodyPitch = tp.bodyPitch;
    p.headPitch = tp.headPitch;
    p.tailPitch = tp.tailPitch;
    if (act === 'surface') p.headYaw = 0;
    else p.headYaw = (b.aux.entryYaw??=p.headYaw)*(1-ease(0,.13,actT));
    if (act === 'dabble' && !reduced) {
      const probe = ease(.61,.83,actT)*ease(.58,.84,b.dur-actT);
      p.headYaw = .26*Math.sin(6.4*actT)*probe;
      p.headPitch += .17*Math.sin(10*actT)*probe;
      p.bodyPitch += .048*Math.sin(7*actT)*probe;
    }
  }
}

// One shared right foot per plumage. The left mirrors it. A morph folds
// the three forward digits together and bends them behind the ankle on
// the recovery stroke. All samples are in units of lower-leg length.
export function swimmingFoot(id, sp) {
  const grebe=id==='grebe', coot=id==='andean-coot';
  const L=grebe?.051:sp.legHeight;
  const xyz=[],fold=[],colors=[],index=[];
  const keratin=new THREE.Color(sp.legColor),palm=keratin.clone().multiplyScalar(1.48);
  const nail=new THREE.Color(0x252126),clad=sp.bodyColor(.48,-.94,.21);
  const add=(x,y,z,pigment,light,t=0)=>{
    xyz.push(x*L,y*L,z*L);
    // Flexion is measured about the base of the toe. Keep the knuckle
    // and all the upper limb fixed as the shoe narrows edge on.
    fold.push(-x*.71*t*L,(-y-.83)*.66*t*L,(-y-.83)*.87*t*L);
    colors.push(pigment.r*light,pigment.g*light,pigment.b*light);
  };
  function strip(j,i,n){
    if(j===0)return;
    const a=xyz.length/3-i-1,t=a+i,b=a+(i+1)%n;
    index.push(t-n,t,b,b,b-n,t-n);
  }
  // The short feathered thigh disappears into the plumage. Keep a
  // palpable knob at the hock and relief along the front of the shank.
  const rings=[
    [.09,0,.21,clad],[-.17,.06,.19,clad],[-.33,.16,.086,keratin],
    [-.38,.17,.081,palm],[-.44,.15,.057,keratin],[-.76,.025,.049,keratin],
    [-.826,0,.071,palm],[-.87,-.01,.054,keratin],
  ];
  for(const [j,[y,z,r,c]] of rings.entries()){
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      add(r*Math.cos(a),y,z+r*Math.sin(a),c,.84-.21*Math.sin(a));
      strip(j,i,6);
    }
  }
  // Distinct lobes, broader on the inner side in the grebe. A coot has
  // scalloped margins. Ducks and the gull carry a web instead.
  const lobed=coot||grebe;
  const reach=grebe?.964:coot?.917:.895;
  const stations=coot?[0,.13,.24,.37,.47,.58,.69,.79,.87,.93,1]:
    grebe?[0,.14,.46,.77,.89,.94,1]:[0,.24,.61,.85,.94,1];
  const digit=(i,u)=>u*reach*(i===0?1:i<0?.76:.864);
  const theta=i=>i*(lobed?.484:.63);
  for(const i of [-1,0,1]){
    const a=theta(i);
    for(const [j,t] of stations.entries()){
      const v=digit(i,t),tip= t===1;
      const r=tip?.004:.041-.023*t;
      const lobe=lobed?Math.min(1,6*t,15*Math.max(0,.94-t))*
        (coot?((j%2)?.081:.026):.126):0;
      for(let k=0;k<6;k++){
        const angle=k*Math.PI/3;
        const x=Math.cos(angle)*(r+lobe*(grebe&&k!==3?.56:1));
        const z=r*Math.sin(angle)-.127*Math.sin(Math.PI*t)+.06*t;
        const c=t>.93?nail:k===0||k===3?keratin:palm;
        add(v*Math.sin(a)+x*Math.cos(a),-.83-v*Math.cos(a)+x*Math.sin(a),z,
          c,.88+.23*Math.cos(angle),ease(0,.24,t));
        strip(j,k,6);
      }
    }
  }
  if(!lobed)for(const side of [-1,1]){
    const start=xyz.length/3;
    for(let j=0;j<6;j++){
      const s=j/5;
      const a=s*theta(side);
      const edge=.86-.121*Math.sin(Math.PI*s);
      for(let i=0;i<=4;i++){
        const t=edge*i/4;
        const v=THREE.MathUtils.lerp(digit(0,t),digit(side,t),s);
        add(v*Math.sin(a),-.83-v*Math.cos(a),
          -.127*Math.sin(Math.PI*t)+.06*t+.056*Math.sin(Math.PI*s)*t,
          keratin,.72+.28*t,ease(0,.24,t));
        const k=start+5*j+i;
        if(i&&j)index.push(k-6,k-5,k,k-6,k,k-1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new THREE.Float32BufferAttribute(fold,3)];
  g.computeVertexNormals();
  return g;
}

export function paddle(leg, sp, id, body, p) {
  const {side,hip,toes}=leg, [w,h,l]=sp.body;
  const grebe=id==='grebe', coot=id==='andean-coot';
  const a=p.paddlePhase+(side===1&&!p.pairedStroke ? Math.PI:0);
  const sweep=Math.sin(a)*p.paddleForce;
  const pull=Math.cos(a)*p.paddleForce;
  const held=p.heldUnder;
  hip.position.set(side*w*(grebe?.545:.45),-h*(grebe?.345:.441),l*(grebe?.536:coot?.34:.256))
    .applyQuaternion(body.quaternion).add(body.position);
  hip.scale.set(side,1,1);
  const lean=grebe?-.502-.34*sweep:-.204-.615*sweep;
  // The grebe's aft feet strike across the body. A dabbling duck cycles
  // its feet close to the waterline to keep the rump high.
  const lateral=grebe?.57-.478*sweep:.169+.065*pull;
  hip.rotation.set(lean+held*.51+p.thrust*(grebe?.875:.68),side*(grebe?.265-.37*sweep:.08),
    side*lateral,'ZXY');
  if(p.rowPitch!=null){
    // Let both feet sweep back while the breast is rising.
    hip.rotation.set(p.rowPitch-p.bodyPitch,side*.08,side*.25,'ZXY');
  }else if(p.ski){
    // Suspend the ankle under the tilted breast, not in a swimming
    // downstroke. Present both open webs to the surface at the flare.
    hip.rotation.set(-.2+.46*p.ski,side*.09,side*(.16+.29*p.ski),'ZXY');
  }
  hip.quaternion.premultiply(body.quaternion);
  toes.morphTargetInfluences[0]=1-ease(-.52,.28,pull);
}

// For a wader on a bank pitch the toes along the bank and
// let the uphill ankle flex a little more. Cache the two samples until
// the bird takes a step. These rays are only used close to the observer.
export function shorePose(b,p,ground,reduced,distance) {
  p.crossGrade=p.grade=p.reachDown=p.reachOut=0;
  if(b.mode!=='ground')return;
  // A still night-heron hunches its bill into its chest. Unfold the
  // neck as it sights along the surface, keeping the toes on the bank.
  if(b.kind==='night-heron'){
    const tucked=b.act==='strike'?1-ease(.06,1.51,b.actT):
      b.act==='peck'?1-ease(0,.156,b.actT):
      b.act==='look'||b.act==='watch'?ease(0,.53,b.actT):0;
    p.reachOut=-.024*tucked;
    p.reachDown=.029*tucked;
  }
  const sin=Math.sin(b.heading),cos=Math.cos(b.heading);
  if(distance<24){
    const site=b.footing??={};
    if(b.x!==site.x||b.z!==site.z){
      site.x=b.x;site.z=b.z;
      const d=b.sp.legHeight*.39;
      site.dx=(ground(b.x+d,b.z)-b.y)/d;
      site.dz=(ground(b.x,b.z+d)-b.y)/d;
    }
    p.grade=THREE.MathUtils.clamp(site.dz*cos-site.dx*sin,-.4,.4);
    p.crossGrade=THREE.MathUtils.clamp(site.dx*cos+site.dz*sin,-.4,.4);
  }
  if(b.act==='peck'||(b.act==='strike'&&b.aux.jab!=null))shoreProbe(b,p,ground,reduced);
}

// Resolve the two rotating links in the sagittal plane. The torso moves
// the neck pivot and the head carries a rigid bill. Use its actual tip
// (including the snipe's droop), never a nominal radius or a screen point.
function shoreProbe(b, p, ground, reduced) {
  const {sp,actT:t}=b;
  const strike=b.act==='strike';
  const {period,reach,crouch,depth}=sp.groundProbe;
  const snipe=sp.guide===21;
  const phase=(t%period)/period;
  const beat=ease(.083,.41,phase)*ease(.912,snipe?.714:.534,phase);
  const searching=sp.paramoForm==='antpitta';
  const phaseIn=b.aux.leaf?t/period:phase;
  const hit=strike?b.aux.jab:searching?ease(.18,.41,phaseIn)*ease(.79,.50,phaseIn):beat;
  if(b.aux.leaf){
    b.aux.press=ease(.89,1,hit);
    b.aux.recoil=ease(.54,.629,phaseIn)*ease(.87,.629,phaseIn);
  }
  const [,,l]=sp.body;
  const h=sp.body[1];
  // For an ordinary search sample a fresh spot on the ground ahead.
  // The reed heron has a fixed wet target just beyond the bank instead.
  const bank=strike&&b.home.bank;
  const d=bank?Math.hypot(bank.wx-b.x,bank.wz-b.z):
    reach*(1+(reduced||b.aux.leaf?0:.045*Math.sin(3.13*t)));
  const y=bank?bank.level-b.y-.013:
    ground(b.x+d*Math.sin(b.heading),b.z-d*Math.cos(b.heading))-b.y-
      depth*(snipe&&!reduced?.86+.14*Math.cos(41*t):1);
  const hip=b.model.restBodyY-.38*sp.legHeight*crouch;
  const down=hip-y;
  const heron=sp.guide===5;
  const longLegs=b.kind==='lapwing';
  const stretch=l*(longLegs?.224:heron?.129:.173);
  const drop=h*(longLegs?.365:heron?.265:.209);
  const ax=.78*l+stretch, ay=.62*h-drop;
  const a=Math.hypot(ax,ay), c=sp.billTip;
  const r=Math.min(a+c.length-.0001,Math.max(Math.abs(a-c.length)+.0001,Math.hypot(d,down)));
  const angle=-Math.atan2(down,d);
  const torso=angle+Math.acos((a*a+r*r-c.length*c.length)/(2*a*r))-Math.atan2(ay,ax);
  const head=angle-Math.acos((c.length*c.length+r*r-a*a)/(2*c.length*r))-c.angle;
  const into=ease(0,.141,t);
  const ready=strike?b.tp.bodyPitch:searching?.28:sp.stance*.16-.186;
  const sight=strike?b.tp.headPitch:-.447;
  const lean=strike?b.tp.crouch:.237;
  const from=b.aux.fromProbe??={
    pitch:p.bodyPitch,head:p.headPitch,yaw:p.headYaw,roll:p.bodyRoll,
    crouch:p.crouch,lift:p.bodyLift,tail:p.tailPitch
  };
  const blend=THREE.MathUtils.lerp;
  p.reachOut+=stretch*hit*into;
  p.reachDown+=drop*hit*into;
  p.bodyPitch=blend(from.pitch,ready+(torso-ready)*hit,into);
  p.headPitch=blend(from.head,sight+(head-.45*torso-sight)*hit,into);
  p.crouch=blend(from.crouch,lean+(crouch-lean)*hit,into);
  p.headYaw=blend(from.yaw,(strike?b.tp.headYaw:0)*(1-hit),into);
  p.bodyLift=from.lift*(1-into);
  p.bodyRoll=from.roll*(1-into);
  p.tailPitch=blend(from.tail,-(longLegs?.392:.223)*hit,into);
}
