// The host controller owns paths and alarm responses. Adapt the bundled
// procedural-animals quadruped chain and duty-factor model to a sampled
// path and a CPU-deformed coat. The same positions reach Canvas and WebGL.
// Segment dimensions, phase offsets and running styles are simulations.
import {clamp,lerp,wrap01} from '../../vendor/procedural-animals/src/core/motion/common.js';
import {mix,refreshNormals,surface,tau} from './mammal-surface.js';

const gait={
  // Walk stride in cm, support fraction, fore/hind lift, elbow/hip offset,
  // run [stride, duty, hind separation, first fore contact, fore separation],
  // metacarpal/metatarsal heights, paired stance width, toe count
  culpeo:{run:[89,.29,.14,.34,.17],step:42,duty:.68,lift:[4.25,3.4],elbow:[-4.6,5.25],ankle:[8.3,11.7],track:[5.25,5.8],toes:[4,4]},
  'mountain-coati':{run:[39,.33,.11,.38,.14],step:17,duty:.7,lift:[2.75,2.2],elbow:[-2.8,3],ankle:[4,4.7],track:[3.8,4],toes:[5,5]},
  'mountain-paca':{run:[40,.32,.02,.38,.09],step:17.38,duty:.68,lift:[4.5,3.7],elbow:[-3,3.3],ankle:[4.4,4.8],track:[4.67,5.68],toes:[4,5]},
  brocket:{run:[99,.28,.11,.32,.14],step:40,duty:.69,lift:[5.8,5.3],elbow:[-4,5],ankle:[14.7,15.2],track:[5.4,6.1],toes:[2,2]},
};

// Heel, palm and digits are one moving region of the limb, so the pad
// stays horizontal during stance instead of following the tibia.
function digits(m,id,p,count){
  const deer=id==='brocket',coati=id==='mountain-coati';
  let middle;
  const f=p.foot,leg=p.legs,claw=deer?0x241b1a:0x3e3227;
  function bulb(x,y,z,length,height,width,ink,angle=0){
    const first=m.pos.length/3;
    const c=Math.cos(angle),s=Math.sin(angle);
    for(const [u,r] of [[-.9,.41],[-.28,1],[.62,.8],[.96,.37]]){
      m.ring(5,(h,d)=>m.point(
        f*(x+u*length*c-h*height*r*s),f*(y+h*height*r*c+u*length*s),
        f*(z+d*width*r),mix(ink,0x1e1714,.34-.34*h)),u===-.9);
    }
    m.cap(first,5,false);m.cap(first+15,5,true);
  }
  if(!deer)bulb(.19,.54,0,1.18,.62,.83,leg,-.19);
  for(let j=0;j<count;j++){
    const z=j-(count-1)/2;
    if(deer){
      bulb(.36,.57,z*1.015,1.46,.66,.59,claw,-.22);
      bulb(-.62,1.39,z*.92,.42,.22,.23,claw,.82);
    }else{
      const outer=Math.abs(z)>1.5;
      const reach=(coati?1.38:1.18)-Math.abs(z)*.22,h=.37+(outer?.075:0);
      const spread=z*(count===5?.39:.45);
      bulb(reach,h,spread,coati?.85:.7,.42,.265,leg,-.14);
      const tip=reach+(coati?.71:.55);
      const i=m.pos.length/3;
      for(const [dx,dy,side] of [[0,.12,-.117],[0,.12,.117],[0,-.09,0],[coati?.52:.26,-.19,0]]){
        m.point((tip+dx)*f,(h+dy)*f,(spread+side)*f,claw);
      }
      m.indices.push(i,i+1,i+3,i+1,i+2,i+3,i+2,i,i+3);
      if(z===0)middle=i+3;
    }
  }
  return middle;
}

// Ring coordinates along scapula–elbow–wrist–pad, or hip–knee–hock–pad.
// The first section sits inside the body. Width persists around the knee,
// tapers down the shin, swells over the carpus, then hugs the cannon.
function makeLeg(m,id,p,side,front,upper){
  const species=gait[id],j=front?0:1;
  const [x,y]=front?p.shoulder:p.hips;
  const paca=id==='mountain-paca';
  const f=p.foot,deer=id==='brocket',fox=id==='culpeo';
  const ankle=species.ankle[j],z=side*species.track[j];
  const offset=species.elbow[j],r=p.thigh*(front?(paca?.79:.85):paca?1.29:1.16);
  const knee=lerp(ankle,y,front?.39:.43);
  const hx=front?-.55*f:-1.63*f;
  const length1=Math.hypot(offset,y-knee),length2=Math.hypot(hx-offset,knee-ankle);
  const base=fox?mix(p.side,p.legs,front?.38:.16):
    deer&&front?mix(p.side,p.low,.6):paca&&front?mix(p.side,p.low,.24):p.side;
  const shin=f*(deer?.78:fox?.78:paca?.76:.93);
  const kneeTone=deer?mix(base,p.legs,.76):p.legs;
  const rows=[
    [-.28,.41*r,.24*r,p.side],[-.07,.87*r,.51*r,p.side],[.22,1.04*r,.69*r,base],
    [.54,.93*r,.64*r,base],[.86,.67*r,.53*r,mix(base,p.legs,.47)],
    [1,.53*r,.44*r,kneeTone],[1.26,.39*r,.32*r,p.legs],
    [1.63,1.13*shin,.96*shin,p.legs],[1.84,1.05*shin,.91*shin,p.legs],
    [1.98,(deer?1.31:1.04)*shin,(deer?1.1:.94)*shin,p.legs],
    [2.11,(deer?1.18:1.01)*shin,.95*shin,p.legs],[2.28,.93*shin,.85*shin,p.legs],
    [2.58,.82*shin,.78*shin,p.legs],[2.73,.86*shin,.78*shin,p.legs],
    [2.84,(deer?1.07:.92)*shin,.93*shin,p.legs],
    [3,shin,.9*shin,p.legs],
    [3.05,.64*shin,.61*shin,p.legs],
  ];
  const segments=8;
  const first=m.pos.length/3;
  const start=m.indices.length;
  for(const [u,a,b,ink] of rows){
    m.ring(segments,(h,d)=>m.point(a*h,0,b*d,mix(ink,0x231811,.12-.12*side*d)),u<-.2);
  }
  upper.push(...m.indices.slice(start,start+segments*6*8));
  m.cap(first,segments,false);m.cap(m.pos.length/3-segments,segments,true);
  const footStart=m.pos.length/3;
  const claw=digits(m,id,p,species.toes[j]);
  const end=m.pos.length/3;
  let sole=Infinity;
  for(let i=footStart;i<end;i++)sole=Math.min(sole,m.pos[i*3+1]);
  for(let i=footStart;i<end;i++)m.pos[i*3+1]-=sole;
  const ankleX=front?-.12*f:(deer?1.21:.69)*f;
  const chainX=[x,0,0,0],chainY=[y,0,0,0];
  const rake=[0,0,0];
  // Let the brocket's neck and shoulder cover the top of the scapula.
  // Leave the hoof track and the width of the folded elbow alone.
  const hipZ=side*p.thigh*(paca?(front?.83:1.12):front?(deer?.68:.9):.8);
  const centre=x+(side*.42+(front?.48:-.91))*f;
  let lastX,lastZ,lastYaw,lastCycle,progress;

  return (pos,phase,moving,running,bob,ground,drive,sway,lean,dig)=>{
    // In a retreat, stagger the paired contacts. Most weight moves
    // from the hindquarters to the forefeet, followed by suspension.
    // On the paca the hind feet plant almost together in a half-bound.
    const run=species.run;
    const stride=running?run[0]:species.step;
    const duty=running?run[1]:species.duty;
    const separation=running?(front?run[4]:run[2]):.5;
    const offset=front?(running?run[3]:.25):0;
    const cycle=wrap01(phase/tau-offset-(side===1?separation:0));
    const swing=clamp((cycle-duty)/(1-duty),0,1);
    const lift=moving*Math.sin(Math.PI*swing)**2;
    const air=clamp((swing-.09)/.82,0,1);
    const reach=air*air*(3-2*air);
    const travel=drive?(drive.forward??stride)+drive.yaw*z:stride;
    const sideStep=drive?clamp(drive.side-drive.yaw*x,-z*side*2.7,z*side*2.7):0;
    let fx,fz,yaw=0;
    if(drive?.carry&&lastCycle!==undefined){
      // Move the support point opposite the measured translation and
      // turn. Keep the sole facing the same patch of ground. Ease out of
      // that contact only while the limb swings over to its next plant.
      const {c,s,dx,dz,turn}=drive;
      const crossing=cycle<lastCycle;
      const target=moving*(.5*duty-cycle+(crossing?0:1));
      const t=crossing?1:clamp((reach-progress)/Math.max(.001,1-progress),0,1);
      fx=lerp(c*lastX-s*lastZ-dx,centre+target*travel,t);
      fz=lerp(s*lastX+c*lastZ-dz,z+target*sideStep,t);
      yaw=lerp(lastYaw+turn,-target*drive.yaw,t);
      // A very short first step after rising, or a sudden reversal,
      // can exceed anatomical reach. Allow the paw to scuff then.
      const limit=stride*.41;
      fx=clamp(fx,centre-limit,centre+limit);
      fz=side*clamp(side*fz,z*side*.21,z*side*1.95);
      yaw=clamp(yaw,-.47,.47);
    }else{
      const stance=moving*(.5*duty-cycle+reach);
      fx=centre+stance*travel;
      fz=z+stance*sideStep;
    }
    lastX=fx;lastZ=fz;lastYaw=yaw;progress=reach;
    lastCycle=drive?cycle:undefined;
    // The coati reaches from its settled plant and returns there. A
    // rake is local to the wrist and must not advance the next stride.
    const rakePaw=front&&dig?.side===side;
    if(rakePaw){
      fx+=dig.reach;
      fz+=side*dig.spread;
      yaw+=side*.16*dig.lift;
      dig.claw=claw;
    }
    const advance=fx-x-(front?.48:-.91)*f;
    const fy=ground(fx,fz)-bob+(species.lift[j]+(front?.52:.36)*f)*lift*(running?1.65:1)
      +(rakePaw?dig.lift*5.55:0);
    const footY=fy+f*.91;
    const wx=fx-ankleX-.12*advance+(front?-1:.5)*lift*f*1.18;
    const wy=fy+ankle;
    // Analytic bend in the sagittal plane. Fore elbows and hind knees
    // fold in opposite directions, with a mobile shoulder at long reach.
    const ax=x+advance*(front?.17:.12);
    const ay=front?y-lean:y;
    const dx=wx-ax,dy=wy-ay;
    const distance=Math.max(.1,Math.hypot(dx,dy));
    const along=(length1**2-length2**2+distance**2)/(2*distance);
    const bend=(front?-1:1)*Math.sqrt(Math.max(.07,length1**2-along**2));
    chainX[0]=ax;chainX[1]=ax+(dx*along-dy*bend)/distance;chainX[2]=wx;chainX[3]=fx;
    chainY[0]=ay;chainY[1]=ay+(dy*along+dx*bend)/distance;chainY[2]=wy;chainY[3]=footY;
    // Optional workshop readout of actual solved points in limb space.
    // The world supplies no collector and has no extra vertex data.
    if(drive?.joint)for(let k=0;k<4;k++){
      drive.joint(side,front,k,chainX[k],chainY[k],lerp(hipZ,fz-sway,clamp(k*.61,0,1)));
    }
    // Keep some thickness through a folded shin. Horizontal rings
    // alone compress into a blade when a limb reaches steeply back.
    for(let n=0;n<3;n++){
      const dx=chainX[n+1]-chainX[n],dy=chainY[n]-chainY[n+1];
      rake[n]=.69*dx/Math.max(.1,Math.hypot(dx,dy));
    }
    let i=first;
    for(const row of rows){
      const u=row[0],section=clamp(Math.floor(u),0,2),t=u-section;
      let cx=lerp(chainX[section],chainX[section+1],t);
      let cy=lerp(chainY[section],chainY[section+1],t);
      const joint=u<1.5?1:2,d=u-joint,w=.32;
      let tilt=rake[section];
      if(Math.abs(d)<w){
        // Round the elbow and hock over a short quadratic arc, matching
        // each straight segment in both position and tangent.
        const t=(w-Math.abs(d))**2/(4*w);
        cx+=t*(chainX[joint+1]+chainX[joint-1]-2*chainX[joint]);
        cy+=t*(chainY[joint+1]+chainY[joint-1]-2*chainY[joint]);
        tilt=lerp(rake[joint-1],rake[joint],.5+.5*d/w);
      }
      tilt*=clamp((u-.22)*1.5,0,1)*clamp((2.92-u)*2,0,1);
      const cz=lerp(hipZ,fz-sway,clamp(u*.61,0,1));
      for(let k=0;k<segments;k++,i++)pos.setXYZ(i,cx+m.pos[i*3],cy+tilt*m.pos[i*3],cz+m.pos[i*3+2]);
    }
    const turn=-lift*(front?.55:.31)-(rakePaw?.37*dig.lift:0),c=Math.cos(turn),s=Math.sin(turn);
    const cy=Math.cos(yaw),sy=Math.sin(yaw);
    for(let j=footStart;j<end;j++){
      const u=m.pos[3*j],v=m.pos[3*j+1],w=m.pos[3*j+2],q=u*c-v*s;
      pos.setXYZ(j,fx+q*cy-w*sy,fy+u*s+v*c,fz-sway+w*cy+q*sy);
    }
  };
}

export function legs(parent,material,id,p){
  const m=surface(parent,material,'Limbs');
  const solves=[],upper=[];
  for(const side of [-1,1])for(const front of [true,false])solves.push(makeLeg(m,id,p,side,front,upper));
  const mesh=m.bake(),geometry=mesh.geometry;
  geometry.boundingSphere.radius=p.extent;
  const pos=geometry.attributes.position;
  function solve(phase,moving,running,bob,ground,drive,sway=0,lean=0,dig){
    for(const solve of solves)solve(pos,phase,moving,running,bob,ground,drive,sway,lean,dig);
    pos.needsUpdate=true;
    refreshNormals(geometry);
  }
  solve(0,0,false,0,()=>0);
  return {mesh,solve,upper};
}

// Turn the host's path into a stride in the animal's moving frame. A pivot
// still needs four steps even though the centre of mass has hardly moved.
// This does not mutate the encounter's route, duration or alarm radius.
export function strideController(id,p){
  // A tighter turning circle needs shorter steps to keep the two
  // tracks apart, especially on the narrow-chested culpeo.
  const arc=Math.max(3.76,gait[id].step*.54/gait[id].track[0]);
  const drive={weight:0,forward:0,side:0,yaw:0,gaze:0,time:0};
  return function advance(a,x,z,yaw,dt,running,focus){
    const {position,rotation}=a.model.group;
    const dx=(x-position.x)*100,dz=(z-position.z)*100;
    const turn=Math.atan2(Math.sin(yaw-rotation.y),Math.cos(yaw-rotation.y));
    const c=Math.cos(yaw),s=Math.sin(yaw),step=running?gait[id].run[0]:gait[id].step;
    const pivot=turn*Math.abs(p.hips[0]);
    const distance=a.placed?Math.hypot(dx,dz,arc*pivot):0;
    const speed=distance/Math.max(dt,.001);
    const stride=Math.min(step,speed/.94);
    const factor=distance>0?stride/distance:0;
    drive.weight=clamp(speed/(step*.32),0,1);
    drive.carry=a.placed&&distance<step*.28&&drive.running===running;
    drive.running=running;
    drive.c=Math.cos(turn);drive.s=Math.sin(turn);drive.turn=turn;
    drive.dx=c*dx-s*dz;drive.dz=s*dx+c*dz;
    drive.forward=factor*drive.dx;
    drive.side=factor*drive.dz;
    drive.yaw=factor*turn;
    const away=Math.atan2(z-focus.z,focus.x-x)-yaw;
    const near=clamp(2.8-Math.hypot(focus.x-x,focus.z-z)/a.alert,0,1);
    const watch=running?0:near*clamp(Math.sin(away)*.87,-.51,.51);
    drive.gaze=lerp(a.placed?drive.gaze:0,watch,1-Math.exp(-3*dt));
    const tracking=running||Math.abs(pivot)>.12*distance?0:drive.weight;
    drive.tracking=lerp(a.placed?drive.tracking:0,tracking,1-Math.exp(-5.2*dt));
    drive.time=(a.placed?drive.time:0)+dt;
    a.phase+=tau*Math.min(5.5*dt,distance>0?distance/stride:0);
    return drive;
  };
}

// Terrain in cm relative to the pitched root. Project each pad separately.
// Limit extension over abrupt mesh edges rather than dislocating a joint.
export function groundPlane(group,world,reach){
  if(!world)return ()=>0;
  const {x,y,z}=group.position,{y:yaw,z:slope}=group.rotation;
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(slope),b=Math.sin(slope);
  return (fx,fz)=>{
    const height=world.sampleHeight(x+.01*(fx*a*c+fz*s),z+.01*(-fx*a*s+fz*c));
    return clamp(((height-y)*100-fx*b)/Math.max(.4,a),-reach,reach);
  };
}
