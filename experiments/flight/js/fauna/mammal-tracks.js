// Local motion hooks for the Cajas hill animals. The shared MIT
// procedural-animals engine still steers, chooses the gait, plants each
// paw and solves the limbs. The feeding controller owns its special poses.
import {MathUtils,Vector3} from '../../vendor/three.module.js';
import {bearRake} from './mammal-rake.js';

function carrySlope(e,dt){
  // Three critically damped springs run in world Y. On descents the
  // ground dropped away by more than the length of a rabbit foreleg
  // during their combined settling time. Carry their origins with the
  // ground and let the springs smooth the *relative* stride and posture.
  const x=e.pos.x,z=e.pos.z;
  if(e.speed>.01&&!e.air.active){
    const dh=e.terrainH(x+dt*e.velocity.x,z+dt*e.velocity.z)-e.pos.y;
    const limit=dt*e.speed*.69;
    const lift=MathUtils.clamp(dh,-limit,limit);
    e.height.x+=lift;
    e.hipY.x+=lift;
    e.shY.x+=lift;
  }
}

// Instead of using a toe joint as the sole, sample the extremities of the
// actual pads, claw tips and jawline. Precompute bone-local offsets here.
// A weighted linear blend suffices for the support estimate. The study
// probe compares the result to the full dual-quaternion skin independently.
function supports(animal,rabbit,hoofScale){
  const r=animal.render,sk=r.skeleton;
  const {position:p,skinIndex:bi,skinWeight:bw}=r.geometry.attributes;
  const regions=[[],[],[],[],[],[]];
  const tip=sk.joints.nose;
  const ankle=hoofScale?sk.joints.mcpL[1]:rabbit?.025:.085;
  const chin=tip[1]+(hoofScale?.06*hoofScale:rabbit?.019:.046);
  const lip=tip[2]-(hoofScale?.12*hoofScale:rabbit?.022:.12);
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i);
    if(y<ankle)regions[(z>0?0:2)+(p.getX(i)>0?0:1)].push(i);
    else if(!hoofScale&&!rabbit&&z<-.332&&y>.37&&Math.abs(p.getX(i))<.224)regions[5].push(i);
    else if(z>lip&&y<chin)regions[4].push(i);
  }
  return regions.map((indices,j)=>{
    const hull=new Set();
    const steps=j===4?[-3.4,-1.4,-.8,-.35,-.14,0,.23,.56,1.2,3.4]:[-.55,-.2,0,.25,.8,3.5];
    for(const x of j<2&&!rabbit?[-.25,-.07,0,.07,.25]:[-.25,0,.25])for(const slope of steps){
      let pick,best=Infinity;
      for(const i of indices){
        const y=p.getY(i),z=p.getZ(i);
        const d=(j===4?slope*y-z:y-slope*z)-x*p.getX(i);
        if(d<best){best=d;pick=i;}
      }
      if(pick!==undefined)hull.add(pick);
    }
    const points=[];
    for(const i of hull){
      const weights=[];
      for(let k=4*i;k<4*i+4;k++){
        const w=bw.array[k],b=bi.array[k];
        if(!w)continue;
        weights.push({w,b,local:new Vector3().fromBufferAttribute(p,i).applyMatrix4(sk.inverses[b])});
      }
      points.push(weights);
    }
    return points;
  });
}

const sample=new Vector3(),joint=new Vector3(),claw=new Vector3();
function clearance(e,points,lowest){
  let best=Infinity;
  for(const weights of points){
    sample.set(0,0,0);
    for(const {w,b,local} of weights){
      joint.copy(local).applyMatrix4(e.sk.bones[b].matrixWorld);
      sample.addScaledVector(joint,w);
    }
    const gap=sample.y-e.terrainH(sample.x,sample.z);
    if(gap<best){best=gap;lowest?.copy(sample);}
  }
  return best;
}

function settlePaws(e,pads,rabbit,litter,hoofScale){
  if(e.air.active||e.lod>=2)return;
  const digging=!hoofScale&&!rabbit&&e.actionsLayer.oneshots.find(a=>a.name==='dig'&&a.w>0);
  for(let i=0;i<4;i++){
    const l=e.legs[i],p=e.P.legs[i],foot=l.def;
    const free=Math.max(p.side,p.fold,p.sit,p.tuck,p.reach);
    // Digging keeps both paws in reach mode. Its target is the wrist,
    // about 11 cm behind the claws. Carry the lift across to the actual
    // contact patch so that each rake catches the slope under its toes.
    const rake=digging&&foot.front?p.reach:0;
    const weight=rake+(1-free)*(l.state==='stance'?1:1-ramp(Math.min(l.w,1-l.w),0,.18));
    const kneel=hoofScale?p.fold:0;
    if(weight<.01&&kneel<.01)continue;
    const best=clearance(e,pads[i],rake>0?claw:null);
    if(!Number.isFinite(best))continue;
    let lift=l.state==='stance'?0:Math.max(0,l.ft.c.y-e.terrainH(l.ft.c.x,l.ft.c.z));
    if(rake>0){
      const target=p.target;
      lift=Math.max(0,target.y-e.terrainH(target.x,target.z)-.025*e.cfg.s);
    }
    const limit=hoofScale?.043*hoofScale:rabbit?.009:.032;
    const step=MathUtils.clamp(lift-best,-limit,limit)*weight;
    // Folded toes can leave the soil, but should never cut through it.
    const dy=kneel>0?Math.max(step,Math.min(-best,limit)):step;
    if(litter&&rake>.92&&Math.abs(dy+best)<.005){
      // On the backward stroke after the pad lands, before the paw
      // slows down. No disturbance while reaching or resting.
      const tick=((digging.t-.5)*1.4+i*.5)%1;
      if(tick>.31&&tick<.48){
        claw.y+=dy;
        litter.contact(e,i,claw);
      }
    }
    const n=foot.n;
    if(hoofScale)e.bone[(foot.front?'fhoof':'hhoof')+(i%2?'R':'L')].matrixWorld.elements[13]+=dy;
    e.bone[foot.front?n.fpaw:n.hpaw].matrixWorld.elements[13]+=dy;
    e.bone[foot.front?n.metacarpus:n.metatarsus].matrixWorld.elements[13]+=dy;
    e.bone[foot.front?n.radius:n.tibia].matrixWorld.elements[13]+=dy*.38;
  }
}

const squash=new Vector3();
const neckCompress=[['spine3',.003,.06],['chest',.015,.21],['neck1',.027,.26],['neck2',.016,.12]];
function tuckNeck(e,w){
  // Gather the soft nape while the snout is down. The inherited neck
  // bends through a right angle, leaving the old crest above the ears.
  for(const [name,drop,s] of neckCompress){
    const m=e.bone[name].matrixWorld;
    m.scale(squash.set(1,1-s*w*.52,1-s*w));
    m.elements[13]-=drop*w;
  }
}
function touchGrass(e,points,rabbit,phase,hoofScale,horse){
  const bite=e.actionsLayer.oneshots.find(a=>a.name==='eat'&&a.w>.48);
  if(!bite)return;
  if(rabbit)tuckNeck(e,ramp(bite.w,.48,1));
  const floor=clearance(e,points);
  if(!Number.isFinite(floor))return;
  const c=(bite.t*(horse?.71:.87)+phase)%1;
  const pluck=ramp(c,.31,.49)*(1-ramp(c,.56,.87));
  const want=hoofScale?hoofScale*(.009+.033*pluck):rabbit?.0045+.016*pluck:.009+.019*pluck;
  const limit=hoofScale?.076*hoofScale:rabbit?.024:.041;
  const dy=ramp(hoofScale?e.P.headW:bite.w,.48,.98)*MathUtils.clamp(want-floor,-limit,limit);
  // Lift the jaw, lids, snout and ears together, distributing the small
  // retraction over both neck segments. Attachments are published next.
  const b=e.bone;
  b.neck1.matrixWorld.elements[13]+=dy*.22;
  b.neck2.matrixWorld.elements[13]+=dy*.66;
  b.head.matrixWorld.elements[13]+=dy;
  b.jaw.matrixWorld.elements[13]+=dy;
  b.earL.matrixWorld.elements[13]+=dy;
  b.earR.matrixWorld.elements[13]+=dy;
  if(rabbit)b.snout.matrixWorld.elements[13]+=dy;
  e.headPose.position.y+=dy;
}

const {smoothstep:ramp}=MathUtils;
const TAU=Math.PI*2;
function swipe(u){
  return Math.max(ramp(u,.88,1.15)*(1-ramp(u,1.21,1.51)),
    ramp(u,1.54,1.78)*(1-ramp(u,1.84,2.15)));
}

const dorsal=new Vector3();
function washFace(p,e,act,w){
  // Gather forepaws low, pause, then two quick sweeps over the cheeks.
  // The head comes down to the paws on each stroke. Keep the rump and
  // hind feet quiet through the small sideways reach.
  const t=act.t,u=t%2.87;
  const wash=swipe(u);
  const bend=ramp(u,.75,1.13)*(1-ramp(u,2,2.47));
  const up=ramp(t,.25,.72)*w;
  // The cheek travels with the shoulder. Rotate the reach through
  // the extra pitch of the torso relative to its flat-ground wash.
  dorsal.set(0,1,0).applyQuaternion(e.fr.qB);
  const pitch=MathUtils.clamp(-dorsal.dot(e.fr.F)-.253,-.32,.32);
  const incline=pitch<0?pitch*.67:pitch;
  p.headPitch+=up*(.17+.74*bend+.34*wash-p.headPitch);
  p.headYaw+=up*.12*Math.sin(t*3.6);
  p.headOmega+=up*1.7;
  // The eyelid follows a 150 ms spring. Start closing it while the
  // palms are still below the nose. Keep a small slit between wipes.
  const shut=ramp(u,.70,.83)*(1-ramp(u,1.95,2.17));
  const peek=ramp(u,1.31,1.43)*(1-ramp(u,1.45,1.59));
  p.eyelid=Math.max(p.eyelid,up*shut*(1.-.41*peek));
  p.earFlat+=up*(.39*bend-.096);
  p.headRaise+=up*(1.-bend)*.043;
  p.roll+=up*.04*Math.sin(t*5.6);
  for(let i=0;i<2;i++){
    const sign=i===0?1:-1,pl=p.legs[i];
    const paw=swipe(u+sign*.031);
    const target=pl.target;
    target.addScaledVector(e.fr.Lf,up*(sign*(.017*paw-.004*(1-bend))+.004*Math.sin(t*3.6)));
    target.addScaledVector(e.fr.F,up*(-.005*paw+.019*(1-bend)+.009-.085*incline*bend));
    target.y+=up*(.04*paw+.017*(1-bend)+.052*incline*bend);
  }
}

// On lifting the forepaws the ordinary rear-facing elbow pole passes
// through the shoulder-wrist axis. Guide this individual's elbows out
// and down while presenting the paws. The library still projects onto
// the actual bend plane and preserves both segment lengths.
function forearm(motion,rabbit){
  const bend=motion.bendDir,guide=new Vector3();
  const placement=motion.footTarget;
  motion.footTarget=function(leg){
    const ft=placement.call(this,leg);
    if(!leg.def.front||ft.free<=0)return ft;
    if(!rabbit){
      // With the chest pitched down the default reach folded the
      // metacarpus back on itself. Keep the wrist behind the claws.
      if(this.actionsLayer.oneshots.some(a=>a.name==='dig'&&a.w>0)){
        const k=ramp(ft.free,.06,.94);
        ft.k-=1.27*k;
        // Roll the palm onto the local slope through contact.
        // Keep the claws pitched down during the free return.
        const press=k*(1-ramp(ft.c.y-this.terrainH(ft.c.x,ft.c.z),.028,.113));
        this.terrainN(ft.c.x,ft.c.z,guide);
        ft.n.lerp(guide,press).normalize();
        ft.fwd.addScaledVector(ft.n,-ft.fwd.dot(ft.n)).normalize();
        ft.beta+=press*(.079-ft.beta);
      }
    }else if(this.actionsLayer.oneshots.some(a=>a.name==='groom'&&a.w>0)){
      const w=ramp(ft.free,.12,.84);
      ft.k+=3.44*w;
      ft.beta-=2.42*w;
    }
    return ft;
  };
  if(!rabbit)return;
  motion.bendDir=function(leg,k,pole,axis){
    if(leg.def.front){
      const pl=this.P.legs[leg.def.idx];
      const w=ramp(pl.reach,.18,.78);
      if(w>0&&this.actionsLayer.oneshots.some(a=>a.name==='groom'&&a.w>0)){
        guide.set(0,-.95,0).addScaledVector(this.fr.Lf,leg.def.s*.45)
          .addScaledVector(this.fr.F,-.78);
        pole.lerp(guide,w);
      }
    }
    return bend.call(this,leg,k,pole,axis);
  };
}

function rabbitVisit(p,e,layer,phase){
  const run=ramp(e.speed,.4,1.8)*p.gaitW;
  // Gather as the paired hind feet recover, open through launch.
  // The library damps both vertically opposed leg pairs through the
  // torso springs. Put the small ballistic arcs back after damping.
  const cycle=e.phase;
  const gather=Math.cos(TAU*(cycle-.85));
  const flight=Math.cos(2*TAU*(cycle-.23));
  // Opening the hocks at push-off lengthens the pair of rear tracks.
  // Fold the leg early enough to recover over its next fixed plant.
  for(const leg of e.legs){
    const w=leg.w;
    leg.def.foot.swingBack=run*(leg.def.front?-.025*ramp(w,.34,.7):.081*(1-ramp(w,.25,.68)));
  }
  p.dropH+=run*.355;
  p.dropF+=.22*run;
  p.lift+=run*(-.004+.008*flight);
  p.flex+=run*(.17*gather-.055);
  p.neckReach+=run*.009/e.cfg.unit;
  p.earFlat-=run*(1.54+.11*gather);
  p.headRaise-=run*.017/e.cfg.unit;
  p.headPitch+=.11*run;
  if(layer.idle.w>0){
    const rest=layer.idle.w*(1-run);
    p.dropF+=.34*rest;
    p.headRaise-=.014/e.cfg.unit*rest;
    p.headPitch+=.07*rest;
    p.earFlat-=.14*rest;
    p.dropH+=.07*rest;
    p.fwd-=.015*rest;
  }
  for(const act of layer.oneshots){
    const w=ramp(act.w,0,1),t=act.t;
    if(act.name==='groom')washFace(p,e,act,w);
    if(act.name==='eat'){
      // A grounded nibble, a short pluck and a second bite slightly to
      // one side. The ears listen from above the skull even with the nose
      // deep in a tuft. Aim at a small patch just beyond the front paws.
      const c=(t*.87+phase)%1;
      const pluck=ramp(c,.31,.49)*(1-ramp(c,.56,.87));
      const chew=Math.sin(TAU*(3.26*t+phase));
      const side=Math.sin(t*2.1+phase*TAU);
      p.headPitch+=w*(-1.02-.11*pluck);
      p.headYaw+=w*side*.10;
      p.earFlat+=w*(-.32+.14*side);
      p.jaw=p.jaw*(1-w)+w*(.065+.059*chew);
      p.lift-=.013*w;
      p.dropF+=w*.68;
      p.fwd-=.049*w;
      const f=e.fr.F;
      const lead=.148+.014*pluck;
      p.headPos.x=e.pos.x+f.x*lead;
      p.headPos.z=e.pos.z+f.z*lead;
      p.headPos.y=e.terrainH(p.headPos.x,p.headPos.z)+.052+.021*pluck;
    }
  }
}

function bearVisit(p,e,layer,phase){
  for(const act of layer.oneshots){
    const t=act.t,w=ramp(act.w,0,1);
    if(act.name==='sniff'){
      // Test the litter first. Then scent the air over the same patch.
      const down=ramp(t,0,.56)*(1-ramp(t,1.13,1.98));
      const sniff=Math.cos(18*t+phase)*.028;
      p.headRaise-=w*down*(.438+sniff)/e.cfg.unit;
      p.headPitch+=w*down*(1.24+sniff);
      p.headYaw-=w*down*.19;
      p.earSwivel+=w*(.2*down-.14*Math.sin(t*2.3));
      p.dropF+=w*down*.36;
      p.fwd+=w*down*.036;
    }
    if(act.name==='dig'){
      // Shift onto the planted forelimb before the opposite claws rake
      // back. Follow that paw with the nose, leaving the hips quiet.
      const k=w*ramp(t,.5,1);
      const rake=Math.sin(TAU*((t-.5)*1.4+.09));
      for(let i=0;i<2;i++){
        const l=p.legs[i],sign=i===0?1:-1;
        const reach=l.reach;
        if(!reach)continue;
        const from=e.terrainH(l.target.x,l.target.z);
        l.target.addScaledVector(e.fr.Lf,sign*k*(.079+.021*rake*sign));
        l.target.y+=e.terrainH(l.target.x,l.target.z)-from;
      }
      // On a descent, settle the hindquarters before reaching downhill.
      // Otherwise the near wrist touches while both heels hang in the air.
      const x=e.pos.x,z=e.pos.z,F=e.fr.F;
      const drop=e.terrainH(x,z)-e.terrainH(x+.5*F.x,z+.5*F.z);
      p.dropH+=w*(.062+.114*ramp(drop,.016,.172));
      p.roll+=.032*k*rake;
      p.side-=.016*k*rake;
      p.headYaw+=.08*k*rake;
      p.headPitch+=.12*k;
      p.headRaise+=.026*k/e.cfg.unit;
    }
    if(act.name==='eat'){
      p.fwd-=w*.055;
      p.dropH+=w*.13;
      p.headPitch-=w*.22;
    }
  }
}

function bearHaunch(e,points){
  // The folded hindleg drives the rear belly up as though a bear
  // could rest on its sternum alone. Bring that mass down into the
  // fanned-out thighs, keeping the paws and the ribcage fixed.
  const lie=e.actionsLayer.postures.find(a=>a.name==='lie');
  if(!lie)return;
  const hold=ramp(lie.w,.45,1)*ramp(lie.t,.48,1.17);
  if(!hold)return;
  const h=clearance(e,points);
  const weight=hold*MathUtils.clamp(h-.018,0,.106);
  const b=e.bone;
  b.spine1.matrixWorld.elements[13]-=.13*weight;
  b.pelvis.matrixWorld.elements[13]-=.59*weight;
  b.femurL.matrixWorld.elements[13]-=.41*weight;
  b.femurR.matrixWorld.elements[13]-=.41*weight;
  b.tail0.matrixWorld.elements[13]-=weight;
  b.tail1.matrixWorld.elements[13]-=weight;
}
function settleRest(p,e,layer,rabbit,phase){
  const lie=layer.postures.find(a=>a.name==='lie');
  if(!lie)return;
  // Neither species is asleep. Hold the eyes almost closed for a few
  // breaths, lift the nose briefly and let the ears keep listening.
  const t=lie.t;
  const settle=ramp(lie.w,0,1)*ramp(t,.59,1.86);
  const cycle=(t*.19+.27*phase)%1;
  const pause=1-ramp(cycle,.42,.58)*(1-ramp(cycle,.7,.93));
  p.breathRate-=settle*.12;
  p.headPitch+=settle*(rabbit?.41:.46)*pause;
  if(!rabbit)p.dropF+=settle*.29;
  else p.fwd-=.014*settle;
  p.headRaise-=settle*(rabbit?.047:.217)*pause/e.cfg.unit;
  p.earFlat-=settle*(rabbit?.56:.14)*pause;
  p.earSwivel+=settle*.25*Math.sin(t*1.85);
  p.headYaw+=settle*(rabbit?.11:.26)*Math.sin(t*1.43+phase);
  p.eyelid=Math.max(p.eyelid,settle*(rabbit?.49:.75)*pause);
}

function hoofTracks(animal,seed){
  const horse=animal.id==='horse',fawn=animal.params.age==='juvenile';
  const e=animal.motion,upstream=e.hooks;
  const scale=animal.params.size*(horse?1.65:1);
  const pads=supports(animal,false,scale),phase=(seed*.381966)%1;
  e.cfg.gaits[0].heel=0;
  // Relax the underside clearance used by the lie solver. A fawn’s
  // proportionately long legs leave a larger gap under the sternum.
  const allowance=scale*(horse?.018:fawn?.116:animal.params.sex==='male'?.034:.045);
  for(const section of [e.cfg.chest,e.cfg.pelvis,e.cfg.mid,e.cfg.rump])section.hh-=allowance;
  // A deer on its breast tucks the fetlock. The original upright
  // pastern left the hock suspended while the toe stayed on the soil.
  const target=e.footTarget,lock=e.cfg.carpusLock;
  let folding=false;
  e.footTarget=function(leg){
    const ft=target.call(this,leg);
    const fold=this.P.legs[leg.def.idx].fold;
    if(folding&&leg.def.front){
      // During the get-up the gait weight can reach one before the
      // shoulder has risen. A straight, locked cannon flips the elbow
      // into the ribcage. Unlock it until the real shoulder clears.
      const shoulder=this.fr.shC;
      const height=(shoulder.y-this.terrainH(shoulder.x,shoulder.z))/this.cfg.yS;
      this.cfg.carpusLock=lock*(.001+.999*ramp(height,.752,.935));
      const crouch=1-ramp(height,.46,.915);
      ft.k+=Math.max(0,1.14*crouch-ft.k)*ramp(crouch,0,.34)*(1-ramp(fold,.52,.81));
    }
    if(leg.def.front&&fold>0){
      ft.k+=.29*ramp(fold,.34,.99);
      // Give the cannon room to come past the chest as it uncoils.
      const swing=4*fold*(1-fold)*scale;
      const h=this.terrainH(ft.c.x,ft.c.z);
      ft.c.addScaledVector(this.fr.F,swing*(horse?.045:.137));
      ft.c.addScaledVector(this.fr.Lf,swing*leg.def.s*.026);
      ft.c.y+=this.terrainH(ft.c.x,ft.c.z)-h;
    }else if(fold>0){
      const q=ramp(fold,.12,.98);
      ft.beta-=(horse?.942:1.01)*q;
      ft.dir.lerp(ft.fwd,q).normalize();
    }
    return ft;
  };
  const hooks={
    ...upstream,
    update(p,dt,layer){
      upstream.update(p,dt,layer);
      carrySlope(e,dt);
      const bite=layer.oneshots.find(a=>a.name==='eat');
      if(bite){
        const w=ramp(bite.w,0,1);
        const chew=Math.sin(TAU*(bite.t*(horse?1.14:fawn?1.59:1.32)+phase));
        p.jaw+=w*((horse?.048:fawn?.033:.041)*(.91+.89*chew)-p.jaw);
      }
      const bed=layer.postures.find(a=>a.name==='lie');
      folding=!!bed;
      if(!bed)e.cfg.carpusLock=lock;
      if(bed){
        for(let i=0;i<4;i++){
          const leg=p.legs[i];
          const advance=i<2?horse:!horse;
          const offset=(i%2===0?1:-1)*(phase>.5?1:-1)*.096;
          leg.fold=advance?ramp(leg.fold,.238+offset,.980):ramp(leg.fold,.024,.826+offset);
        }
        if(!horse){
          // Keep the head out and level through the kneel. As the
          // hindquarters settle the neck lifts and the near ear turns.
          const t=bed.t,down=ramp(bed.w,.05,.92),settle=ramp(p.dropH,.34,.95);
          const glance=down*settle*(p.look||e.state.lookTarget?0:1);
          const c=(t*.173+.12*phase)%1;
          const pause=ramp(c,.34,.53)*(1-ramp(c,.73,.88));
          p.headPitch-=down*(.24-.104*settle-.11*pause);
          p.neckReach+=down*(.048-.034*settle)/e.cfg.unit;
          p.headRaise+=glance*(.026-.046*pause)/e.cfg.unit;
          p.headYaw+=glance*(phase>.5?1:-1)*(.19+.21*pause);
          p.earSwivel+=down*.21*Math.sin(2.87*t+phase*TAU);
          p.jaw+=glance*.024*pause*(1+Math.sin(7.3*t));
          p.eyelid=Math.max(p.eyelid,.24*glance*pause);
        }
      }
    },
    pose(engine,dt){
      upstream.pose?.(engine,dt);
      if(engine.hooks!==hooks)return;
      settlePaws(engine,pads,false,null,scale);
      touchGrass(engine,pads[4],false,phase,scale,horse);
    },
  };
  e.hooks=hooks;
  e.actionsLayer.hooks=hooks;
}

export function trackAnimal(animal,seed,canGraze){
  if(animal.id==='deer'||animal.id==='horse')return hoofTracks(animal,seed);
  const rabbit=animal.id==='rabbit'&&animal.params.variant==='wild';
  if(!rabbit&&animal.id!=='spectacled-bear')return;
  const motion=animal.motion,upstream=motion.hooks;
  const pads=supports(animal,rabbit);
  const litter=bearRake(animal,canGraze,seed);
  // The stationary table inherited 30° of toe-off from the walk.
  // When an action held a gait phase the heel stayed ~7 cm high.
  // The engine clones each table row per animal, so leave all moving
  // gaits and the reusable species definition intact.
  if(!rabbit)motion.cfg.gaits[0].heel=0;
  forearm(motion,rabbit);
  const phase=(seed*.381966)%1;
  // Long holds in the workshop request loop=true. These two upright
  // poses subtract two infinite end times while fading out, yielding
  // NaN in the skeleton. Keep a finite far endpoint on this instance.
  const defs=motion.actionsLayer.oneshotDefs;
  const upright=rabbit?'periscope':'standup';
  const pose=defs[upright];
  defs[upright]={...pose,start(act,layer){
    pose.start(act,layer);
    if(act.dur===Infinity)act.dur=Number.MAX_SAFE_INTEGER;
  }};
  const hooks={
    ...upstream,
    update(p,dt,layer){
      upstream.update(p,dt,layer);
      const e=layer.engine;
      carrySlope(e,dt);
      if(rabbit)rabbitVisit(p,e,layer,phase);
      else bearVisit(p,e,layer,phase);
      settleRest(p,e,layer,rabbit,phase);
    },
    pose(e,dt){
      upstream.pose?.(e,dt);
      if(e.hooks!==hooks)return;
      settlePaws(e,pads,rabbit,litter);
      touchGrass(e,pads[4],rabbit,phase);
      if(!rabbit)bearHaunch(e,pads[5]);
      if(rabbit){
        // Round the loin into the haunch and break up the square side
        // profile when the hind limbs extend. Do not move the leg roots.
        e.bone.spine1.matrixWorld.scale(squash.set(1.024,1,.87));
        e.bone.spine1.matrixWorld.elements[13]-=.009;
        e.bone.pelvis.matrixWorld.elements[13]-=.006;
        e.bone.tail0.matrixWorld.elements[13]+=.005;
        const root=e.bone.tail0.matrixWorld.elements;
        for(const name of ['tail1','tail2']){
          const m=e.bone[name].matrixWorld.elements;
          for(let i=12;i<15;i++)m[i]=.46*m[i]+.54*root[i];
        }
      }
    },
  };
  motion.hooks=hooks;
  motion.actionsLayer.hooks=hooks;
  return litter;
}
