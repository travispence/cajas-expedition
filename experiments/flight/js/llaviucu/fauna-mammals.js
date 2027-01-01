import {groundPlane,legs,strideController} from './mammal-gait.js';
import {growCoat,mouths} from './mammal-coat.js';
import {Group} from '../../vendor/three.module.js';
import {face} from './mammal-face.js';
import {rig} from './fauna-shapes.js';
import {brush,mantle,mix,smooth,stream} from './mammal-surface.js';

// Centimetres. Each body station is [x, dorsal y, ventral y, half width,
// optional dorsal rake, optional ventral fullness]. Stations at the face
// share neutral world coordinates with the rest of the back.
const plans={
  culpeo:{
    back:0x514b45,side:0x988675,low:0xead5b9,legs:0xad6437,cheek:0xb67b44,snout:0x271b1a,
    body:[
      [-32,34.5,32,2],[-30.8,38,28,5.5],[-28,42,25.5,8],[-24,44.3,24,9.2],[-19,44.8,23.6,9.5],
      [-14,44.7,24.4,9],[-8,44.3,24.9,8.7],[-1,44.2,23.3,9.2],[7,44.1,21,10],
      [13,44.6,19.9,10.4,0,.07],[18,45.7,20,10.6,0,.1],[22.5,46.9,21.8,10,-.6,.09],
      [26,48.2,26,9.3,-1.4],[29,49.9,32,8.8,-1.7],[32,51,35.5,8.3,-1.3,.08],
      [35.3,51.45,35.7,8.95,-.65,.14],[38.2,51.68,36.3,8.91,0,.23],[41,51.18,37.22,7.79,0,.28],
      [43,50.39,37.48,6.34,0,.26],[45,48.82,37.75,5.21,0,.18],[46.2,47.58,37.88,4.39,0,.19],
      [49.5,45.75,38.38,3.93,0,.15],[52,44.6,38.9,3.27,0,.1],[53.2,44.3,39.5,2.47],
      [54,43.4,40.6,1.68]],
    shoulder:[20,33],hips:[-21,33],thigh:6.8,foot:2.9,head:[18,11],ear:9.52,extent:90,
    eye:[5.32,1.06,1.45],nose:[16,-1.25,2.1],dip:-1.29,
  },
  'mountain-coati':{
    back:0x534739,side:0x79644b,low:0x967d5b,legs:0x302723,cheek:0x584942,snout:0x4a3230,
    body:[
      [-18,16,13,2],[-17,19,10,4.4],[-15,22,9,6.5],[-12,23.6,8.8,7.35],
      [-8,23.4,8.8,7.45],[-4,22.6,8.3,7.3],[0,21.6,7.6,7.15],[4,21.53,7.2,7.26],
      [7,21.22,7.1,7.12],[10,20.94,7.6,6.96],[13,20.86,8.75,6.16],[15,20.64,9.7,5.62],
      [17,19.3,10.45,4.9],[19,18.4,10.8,4.25],[20.5,17.3,10.85,3.57],
      [22,15.75,10.95,2.97],[24,14.46,11,2.3],[26,13.9,11,1.9],[27.7,13.8,11.35,1.46],[28.1,13.66,11.75,.9]],
    shoulder:[9,14],hips:[-11,15],thigh:3.8,foot:1.45,head:[7,1],ear:2.618,extent:50,
    eye:[3.42,.74,1.01],nose:[11.85,-1.95,1],dip:-.538,
  },
  'mountain-paca':{
    back:0x493934,side:0x685047,low:0x967e6a,legs:0x402a22,cheek:0xac9682,snout:0x875f50,
    body:[
      [-23.6,15.5,12.8,2],[-23,19.7,10.4,4.4],[-21,23.6,8,7.4],[-18,26,6.5,9.4],
      [-14.5,27.8,6.5,10.6],[-10,28.6,6.8,10.8],[-6,28.3,6.8,10.5],[-2,27.45,6.7,10.2],
      [3,25.5,6.95,9.65],[7,24.3,7,9],[10,23.7,7.1,8.4],[13,23.65,7.5,7.95],
      [16,23.7,7.9,7.8,0,.08],[19,23.6,8.2,7.83,0,.14],[22,22.8,8.85,8.2,0,.21],
      [24,21.6,9.1,7.69,0,.21],[26,20.2,9.7,6.83,0,.16],[28,19.3,10.2,5.69],[29.2,18.4,10.7,4.6],[30,16.7,11.85,3.08],[30.55,16.23,12.51,2.32],[30.86,15.45,13,1.49]],
    shoulder:[12,15],hips:[-13,15],thigh:5.2,foot:2.3,head:[6,1],ear:2.61,extent:50,
    eye:[4.55,2,1.39],nose:[12.04,-.44,1.72],dip:-.595,jaw:[21.8,12.62,.41,.092],
  },
  brocket:{
    back:0x76412c,side:0x984822,low:0x703921,legs:0x352523,cheek:0x482b23,snout:0x221c1b,
    body:[
      [-32,36.5,33,2.8],[-31,41,30,6],[-28.4,45,25.4,9.4],[-24,47.7,23.5,10.6],
      [-19.5,48.6,22.8,10.6],[-14,48,22.9,10.4],[-7,46.8,22.4,10.2],[0,45.65,21.6,10.65],
      [5,45.2,21,10.8],[10,45.6,20.6,10.5],[14,46.5,20.6,10],[17,48,22.3,9.25,-.6],
      [20,49.9,26.5,8.1,-1.75],[23,52.8,33.5,7,-2.5],[26,55.3,39.4,6.1,-3.4],
      [28.5,57.2,43,5.55,-2.4],[31,59,45.4,5.45,-1.3],[33,59.8,45.42,5.65,0,.11],
      [35.2,59.5,45.3,5.7,0,.17],[37,58.55,45.2,5.2,0,.15],[39,56.95,45.35,4.6],
      [41,54.8,45.6,4],[44,52.9,45.85,3.45],[46.3,51.9,46.4,3.2],[47.5,51.45,47,2.92],[48.2,50.44,47.93,2.06]],
    shoulder:[16,36],hips:[-21,36],thigh:6.9,foot:2.1,head:[17,17],ear:9,extent:90,
    eye:[4.45,.12,1.58],nose:[14.7,-3.4,2.2],dip:-1.17,jaw:[36.5,47.77,.54,.24],
  },
};

function pigment(id,p,x,h){
  const face=smooth(x,p.shoulder[0],p.shoulder[0]+p.head[0]);
  let color=mix(p.side,p.back,smooth(h,.08,.84));
  color=mix(color,p.low,smooth(h,-.32,-.82));
  if(id==='culpeo'){
    color=mix(color,p.cheek,face*smooth(h,-.6,-.32));
    color=mix(color,p.low,smooth(x,33,43)*smooth(h,.14,-.24));
    color=mix(color,0x5b4c42,smooth(x,23,32)*smooth(x,42,34)*smooth(h,-.57,.4)*.72);
    // Pale cheek edged with rusty guard hair. The dark line behind
    // the eye runs toward the base of the ear, above the cheek.
    const mask=smooth(x,31,37)*smooth(x,46,42);
    color=mix(color,0x653827,mask*smooth(h,-.13,.19)*smooth(h,.51,.29)*.7);
    color=mix(color,0xc28648,mask*smooth(h,.31,.68)*.48);
    color=mix(color,0x736152,smooth(x,43,51)*smooth(h,.1,.8)*.94);
  }else if(id==='mountain-paca'){
    color=mix(color,p.cheek,face*smooth(h,.18,-.57));
    color=mix(color,0x816552,face*smooth(h,.21,.93)*.72);
    color=mix(color,0xbb9a77,face*smooth(h,.86,.26)*smooth(h,-.12,.19)*.28);
  }else{
    color=mix(color,p.cheek,face);
    if(id==='brocket'){
      color=mix(color,0x4e4541,face*smooth(h,-.25,.94)*.76);
      color=mix(color,0xc6a985,smooth(x,40,47)*smooth(h,-.52,-.96)*.67);
    }else{
      // Golden tips break up the crown. The dark eye stripe narrows
      // along the muzzle, leaving a warm brown cheek below.
      color=mix(color,0x907151,face*smooth(h,.32,1)*.87);
      color=mix(color,0x8f8172,face*smooth(h,.26,-.06)*smooth(h,-.84,-.41)*.52);
      color=mix(color,0x241f1d,smooth(x,17,21)*smooth(x,25,22)*smooth(h,.45,.33)*smooth(h,-.21,.18));
    }
  }
  const eyeX=p.shoulder[0]+p.head[0]+p.eye[0];
  const orbital=(dx,dy,w,height)=>Math.exp(-(((x-eyeX-dx)/w)**2+((h-dy)/height)**2));
  color=mix(color,0x241713,.94*orbital(.59,.22,p.eye[2]*1.65,.28));
  color=mix(color,id==='culpeo'?0xe9be89:0x8e6d57,.62*orbital(-1,.54,p.eye[2]*1.52,.15));
  return color;
}

export function makeMammal(id,seed=1){
  const plan=plans[id];
  if(!plan)throw new RangeError('Unknown valley animal '+id);
  // Disperse adjacent workshop seeds before sampling the first trait.
  // Their first LCG values otherwise differ by just four ten-thousandths.
  const random=stream(Math.imul(seed,0x9e3779b1)^0x9792b1ac);
  const fullness=.9+.2*random(),warmth=.19*random();
  const length=.92+.16*random(),tone=random(),fox=id==='culpeo',coati=id==='mountain-coati';
  const back=fox?mix(0x342f2d,0x746d65,tone):
    coati?mix(0x463b32,0x6c6353,tone):plan.back;
  const cheek=fox?mix(0x9e6538,0xcd9959,tone):plan.cheek;
  const flank=coati?mix(0x69553e,0x927f5e,tone):plan.side;
  const p={...plan,lip:plan.jaw&&mouths[id],back,cheek,ear:plan.ear*length,side:mix(flank,back,warmth),
    body:plan.body.map(([x,top,bottom,r,...rest])=>{
      const trunk=smooth(x,plan.shoulder[0]+plan.head[0],plan.shoulder[0]);
      const scale=trunk*(fullness-1);
      return [x,top+scale*r*.21,bottom-scale*r,r*(1+scale),...rest];
    })};
  const {part,finish,group}=rig(id,.01);
  const body=new Group();
  group.add(body);
  const head=face(part,body,id,p,seed);
  const {neck,skull}=head;
  const {mesh,bend}=mantle(body,skull.material,p,(x,h)=>pigment(id,p,x,h));
  const coat=growCoat(mesh,p,id,seed);
  const tail=id==='mountain-paca'?null:brush(body,skull.material,id,p,seed);
  const tailCoat=tail&&growCoat(tail.mesh,p,id,seed,'brush');
  const {mesh:limbs,solve,upper}=legs(body,skull.material,id,p);
  const legCoat=growCoat(limbs,p,id,seed,'legs',upper);
  const dig=coati?{side:1,lift:0,spread:0,reach:0,up:0,across:0}:null;
  const forage=p.jaw&&{
    fruit:id==='mountain-paca',t:0,active:false,open:0,chew:0,grind:0,
    // The grip lies at the bite, below the nasal leather.
    grip(out){
      return skull.localToWorld(forage.fruit?
        out.set(13.42,-3.38-.21*forage.open,.12*forage.grind):
        out.set(14.61,-5.43-.19*forage.open,.22*forage.grind));
    },
  };
  const model=finish((t,activity,phase=0,effort,world,drive)=>{
    coat.update(t);legCoat.update(t);tailCoat?.update(t);
    const paca=id==='mountain-paca';
    const running=activity==='Retreating',moving=activity==='Walking'||running;
    const weight=drive?.weight??+moving,step=weight*Math.sin(phase);
    const listening=activity==='Listening'||moving||!activity;
    const probe=coati||fox;
    const rate=probe?5.76:3.04;
    // Check the clearing before probing. The fox samples the air
    // with its head high, then follows the scent to the ground.
    const cue=drive?.cue;
    const sample=cue?.air??0;
    const air=drive&&!running&&fox?Math.max(.91*sample,smooth(t,-.39,.48)*smooth(t,1.88,1.02)):0;
    const settle=drive&&coati?smooth(t,1.25,1.86):1-.96*air;
    // The mountain paca carries the nose just above the substrate in
    // a walk. A running animal lifts the head to look ahead.
    const eating=effort??(listening?0:1);
    const walk=paca?(drive?.tracking??(running?0:weight))*(1-eating):0;
    // Between bites, bring the head part way up to chew. The paca
    // works a shorter, faster arc than the browsing brocket. Keep the
    // nose low while walking or taking the next bite.
    const bite=p.jaw&&drive&&!moving?smooth(Math.cos((t-(paca?.92:1.03))*(paca?3.56:2.76)),-.56,.68):0;
    const chew=bite*eating;
    const jaw=(paca?21.2:12.1)*t+.24*Math.sin(4.7*t);
    let lower=settle*(eating-(paca?.78:.52)*chew+.93*walk)*(.92+.053*Math.sin(t*rate)+.026*Math.sin(t*2.1));
    let sniff=0,check=0;
    if(fox&&drive&&!moving){
      // Interrupt the low sweep once, before the last close sniff. The
      // point of the nose traces a loop as the near ear checks behind.
      const u=t%12;
      check=eating*smooth(u,1.94,2.38)*smooth(u,3.02,2.48);
      const depart=smooth(u,3.47,3.93)*smooth(u,4.76,4.35);
      lower*=1-.27*check-.46*depart;
      const pulse=.5+.5*Math.sin(24.6*t+.77*Math.sin(6*t));
      sniff=eating*(1-.63*check)*pulse*pulse;
    }
    let load=0;
    if(dig){
      // Stop over the scent, lift the nose to clear the extended paw,
      // and probe the short furrow after the claws pull back. Alternate
      // forefeet between the two halves of a visit.
      const active=drive&&!moving?smooth(eating,.6,.98):0;
      const u=t%12;
      dig.side=t%24<12?1:-1;
      load=active*smooth(u,1.89,2.18)*smooth(u,2.96,2.51);
      dig.drag=active*dig.side*smooth(u,2.33,2.55)*smooth(u,2.9,2.73);
      dig.lift=active*smooth(u,2.05,2.24)*smooth(u,2.51,2.33);
      dig.reach=active*(6.7*smooth(u,2.14,2.45)*smooth(u,2.78,2.52)
        -.83*smooth(u,2.6,2.78)*smooth(u,2.99,2.78));
      dig.spread=active*1.27*smooth(u,2.1,2.35)*smooth(u,2.81,2.54);
      lower-=.245*load;
      // Pause between short sniffs and let the very end of the bridge
      // move independently. The shoulders lean into the second probe.
      const test=active*smooth(u,2.68,2.91)*smooth(u,3.84,3.68);
      lower-=.135*test*smooth(u,3,3.24)*smooth(u,3.54,3.21);
      dig.up=.43*Math.sin(14*t+.63*Math.sin(8*t))*lower+.29*test;
      dig.across=lower*.62*Math.sin(t*10.34+.76*Math.sin(3*t));
    }
    const breath=Math.sin((id==='brocket'?2.42:3.26)*t+.22*Math.sin(t*.7));
    // As the forelegs take the load, dip the shoulder. Then lift
    // the trunk and round the loin as all four feet gather beneath it.
    const bound=running?weight*p.foot:0;
    const gather=bound*Math.cos(phase+.56);
    const lift=bound*(.31+.55*Math.cos(phase+.56))*(id==='brocket'?1.87:1);
    const bob=.18*breath+(running?lift:Math.abs(step)*p.foot*.21)-lower*p.foot*.17;
    const sway=step*p.foot*(running?.13:.21)-(dig?.side??0)*.72*load;
    const lean=(coati?.78:paca?.84:0)*lower+
      (running?-.53*bound*Math.sin(phase+.34):step*p.foot*.081);
    neck.position.y=p.shoulder[1]-lean;
    body.position.set(0,bob,sway);
    neck.rotation.z=p.dip*lower+.18*(1-settle)+.016*breath-weight*(running?.14:.05)+step*.031;
    skull.rotation.z=-.115*lower+.022*Math.sin(t*4.1)-step*.023+.057*air*Math.sin(t*16);
    const scan=(.21*Math.sin(t*1.64)+.086*Math.sin(.92*t+.1))*(1-weight*.68);
    skull.rotation.y=(scan+(drive?.gaze??0))*(1-lower)+lower*(probe?.135:.06)*Math.sin(4.2*t);
    if(fox){
      skull.rotation.z+=.025*sniff+.094*check;
      skull.rotation.y+=.27*check*(t%24<12?-1:1);
      // Unload the nose before turning across the wind. The jaw and
      // nasal pad remain attached to the head through the change.
      if(sample)skull.rotation.y+=sample*(.43*cue.across-.63*skull.rotation.y);
    }
    const action=.76*chew+.24*eating;
    const open=action*(.5-.5*Math.cos(jaw)),grind=action*Math.sin(jaw);
    if(forage){
      skull.rotation.z+=.009*grind;
      coat.gape(open);
      forage.t=t;
      forage.active=!!drive&&eating>.56&&!moving;
      forage.open=open;
      forage.grind=grind;
      forage.chew=chew;
    }
    bend(neck.rotation.z,skull.rotation,breath,lean,.56*gather,open,grind,dig);
    head.update(t,1-lower,dig,sniff,check,cue);
    solve(phase,weight,running,bob,groundPlane(group,world,p.thigh*.73),drive,sway,lean,dig);
    tail?.pose(t,weight,lower,phase,running);
  });
  const nose=growCoat(skull,p,id,seed,'nose',head.leather);
  const ears=head.ears.map(({mesh})=>growCoat(mesh,p,id,seed,'pinna'));
  const release=model.dispose;
  model.dispose=()=>{
    for(const ear of ears)ear.dispose();
    nose.dispose();head.dispose();coat.dispose();legCoat.dispose();tailCoat?.dispose();release();
  };
  if(forage)model.forage=forage;
  if(dig){
    model.paw=out=>limbs.localToWorld(out.fromBufferAttribute(limbs.geometry.attributes.position,dig.claw));
    model.rake=()=>dig.drag;
  }
  model.muzzle=out=>skull.localToWorld(out.set(p.nose[0],p.nose[1]+(dig?.up??0),dig?.across??0));
  // The low paca also leans its cheek and shoulder into the shoots.
  // The taller brocket can browse them from above.
  if(id==='mountain-paca')model.flank=(cheek,rump)=>{
    skull.localToWorld(cheek.set(3,0,0));
    body.localToWorld(rump.set(-12,15,0));
  };
  model.portrait=out=>skull.localToWorld(out.set(p.eye[0],p.eye[1],0));
  model.advance=strideController(id,p);
  model.animate(0);
  return model;
}
