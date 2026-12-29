// A shared feeding patch in metres. Fallen fruit and low shoots are
// generic habitat details, not extra species records. Match the two
// sides of the feeding arc without moving an animal to meet its food.
import {Vector3} from '../../vendor/three.module.js';
import {rig,sides} from './fauna-shapes.js';
import {mix,refreshNormals,smooth,stream,tau} from './mammal-surface.js';

// The midrib runs from a petiole to the curved, drooping point.
// Both margins curl toward it. Short sections meet at the middle fold.
function blade(m,root,angle,length,width,lift,arch,pigment,random,fresh=false,close=fresh){
  const c=Math.cos(angle),s=Math.sin(angle);
  const roll=random()-.5,bend=width*(random()-.5);
  const rib=mix(pigment,fresh?0xeee5a2:0xc49e5d,.36);
  const phase=random()*tau;
  function at(t,w,vein=0){
    const wave=1+.051*Math.sin(t*31+phase)+.09*Math.sin(t*9-phase)*w;
    const edge=(.017+.983*Math.sin(Math.PI*t)**.82)*wave*width*w*(1.27-.54*t);
    const along=length*t,across=edge+bend*t*t;
    const twist=roll+.21*Math.sin(t*7+phase);
    const curl=edge*(twist+w*(fresh?.21:.4))*(.72+t)+vein;
    return [root[0]+c*along-s*across,root[1]+lift*t+arch*t*(1-t)*4+curl,
      root[2]+s*along+c*across];
  }
  const n=close?6:4;
  // A coarse field of discolouration belongs to the leaf, independent
  // of the extra veins and segments on the curled leaves under the paw.
  const grain=close&&!fresh?Array.from({length:28},random):null;
  m.sheet(close?10:6,n,(t,v,i,j)=>{
    const w=2*v-1;
    const centre=j===n/2;
    const shade=centre?0:grain?grain[4*Math.round(t*6)+Math.round(3*v)]:random();
    const ink=centre?rib:mix(pigment,0x382b17,.03+(.16+.31*w*w)*shade);
    const offset=close&&Math.abs(j-n/2)===1?w*.09:w;
    const spot=Math.cos(17*t+phase)*Math.sin(6*w-1.36*phase);
    const body=fresh?ink:mix(ink,0x392116,.38*smooth(spot,.09,.77));
    return [...at(t,offset,centre?.00022:0),mix(body,0x382b17,.44*(1-t))];
  });
  if(!close)return;
  for(const side of sides)for(let k=0;k<4;k++){
    const start=.12+.158*k+(side>0?.04:0);
    m.sheet(3,1,(t,v)=>{
      const u=start+.15*t+.043*t*t+v*(.012-.01*t);
      return [...at(u,side*(.05+.81*t),.00027),mix(rib,pigment,t*.74)];
    });
  }
  return at(.82,0);
}

// A depressed calyx and bruised flank keep the fruit distinct from
// the nearby dry leaves. The stalk follows the lean of the fallen fruit.
function fallen(m,u,h,v,r,angle,random,ripe=false){
  const tint=ripe?mix(0xde812c,0xf3b44e,random()):mix(0x6b352c,0xd6944c,random());
  const c=Math.cos(angle),s=Math.sin(angle);
  const rows=[[-.08,.18],[.042,.55],[.31,.84],[.63,.996],[.95,1],[1.28,.89],
    [1.5,.686],[1.61,.45],[1.57,.26],[1.42,.11]];
  const tilt=.17+.32*random(),origin=ripe?.78:0;
  function at(height,width,t){
    return [u+r*(Math.cos(t)*width+c*(height-origin)*tilt),h+r*height,v+r*(Math.sin(t)*width+s*(height-origin)*tilt)];
  }
  m.shell(rows.length,18,(i,t)=>{
    const [height,width]=rows[i],a=Math.cos(t+angle),lobe=Math.sin(t*5+angle);
    const dent=smooth(i,5,8)*lobe;
    const gain=.981+.037*random()+.03*lobe;
    const shade=i===9?.86:.33*Math.max(0,-a)+.59*(1-height/1.6)+.17*random();
    const ink=mix(tint,0x351e1e,shade);
    return [...at(height+.037*dent,width*gain,-t),mix(ink,0xf5c994,.047*random())];
  });
  // A dry star curls outward over the stalk end. Five unequal lobes.
  for(let i=0;i<5;i++){
    const phi=angle+i*tau/5,extent=.42+.25*random();
    m.sheet(4,2,(t,w)=>[
      ...at(1.43+.36*t+.136*Math.sin(t*3.14),.036+extent*t,phi+(w-.5)*.79*(1-t*t)),
      mix(0x392719,0x80612d,w===.5?.85*t:.36*t),
    ]);
  }
  const knee=at(1.84,.1,angle);
  m.rod(at(1.38,0,0),knee,r*.062,r*.05,0x503822,6);
  m.rod(knee,at(2.07,.32,angle+.48),r*.05,r*.031,0x685637,5);
}

// A shallow scallop forms on the rind beneath the incisors. Colour
// and displacement share the same vertices so the flesh travels with
// the fruit on release, even when the fruit turns on the ground.
function notch({mesh,r,angle}){
  const {position:p,color}=mesh.geometry.attributes;
  const nx=Math.cos(angle),nz=Math.sin(angle);
  const edge=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const d=(x*nx+z*nz+.27*y)/r;
    if(d<.63)continue;
    const cut=smooth(d+.032*Math.cos(2.7*i),.63,.94);
    const ink=mix(0xd98323,0xffed9c,.31+.66*cut);
    edge.push({i,x,y,z,cut,ink,a:color.getX(i),b:color.getY(i),c:color.getZ(i)});
  }
  let extent=0;
  return amount=>{
    if(amount<=extent)return;
    extent=amount;
    for(const {i,x,y,z,cut,ink,a,b,c} of edge){
      const w=cut*amount,len=w*r*.32;
      p.setXYZ(i,x-len*nx,y-.29*len,z-len*nz);
      color.setXYZ(i,a+w*(ink.r-a),b+w*(ink.g-b),c+w*(ink.b-c));
    }
    refreshNormals(mesh.geometry);
    color.needsUpdate=p.needsUpdate=true;
  };
}

// A fruit is picked up only from within the incisors' reach. On a
// second dip, or if the animal leaves abruptly, the fruit falls from
// its last pose. Keep its landing point and tilt for the next approach.
function foodMotion(items,origin,floor){
  const lip=new Vector3(),error=new Vector3();
  for(const item of items)item.bite=notch(item);
  let previous=0,held=null,cooldown=0,caught=0,rise=0,raised=0;
  return forage=>{
    const t=forage?.t??0,dt=Math.min(.1,Math.max(0,t-previous));
    const feeding=forage?.fruit&&forage.active;
    if(feeding)forage.grip(lip).sub(origin);
    if(held&&(!feeding||t<previous||(raised&&forage.chew<.77))){
      held.mesh.name='Fallen fruit';
      held.dropped=true;
      held=null;
      cooldown=t+.69;
    }
    const restart=t<previous||!forage;
    if(restart)cooldown=0;
    previous=t;
    for(const item of items){
      const {mesh,r}=item,center=mesh.position;
      if(item.dropped){
        const base=floor(center.x,center.z)+r*.86;
        center.y=restart?base:Math.max(base,center.y+item.velocity*dt-4.9*dt*dt);
        item.velocity-=9.8*dt;
        mesh.rotation.x+=dt*1.34;
        if(center.y<=base){
          item.dropped=false;
          item.velocity=0;
        }
      }else if(feeding&&!held&&t>cooldown&&forage.chew<.12&&lip.distanceToSquared(center)<.016**2){
        held=item;
        caught=t;
        raised=0;
        rise=0;
        error.subVectors(center,lip);
        mesh.name='Held fruit';
      }
    }
    if(held){
      const {mesh,r}=held,center=mesh.position;
      center.copy(lip).addScaledVector(error,1-smooth(t-caught,0,.094));
      const floorY=floor(center.x,center.z);
      center.y=Math.max(center.y,floorY+r*.86);
      rise=Math.max(rise,center.y-floorY);
      // First gnaw on the inside edge. Turn that side of the
      // fruit outward between bites and keep the pose on release.
      if(!raised&&forage.chew>.86&&rise>.055)raised=t;
      if(raised){
        const roll=smooth(t-raised,0,.53);
        if(roll>held.roll){
          mesh.rotation.y+=held.side*1.65*(roll-held.roll);
          held.roll=roll;
        }
      }
      mesh.rotation.x+=dt*forage.chew*(.28+2.7*forage.grind);
      mesh.rotation.z+=dt*forage.chew*(.38+1.74*forage.grind);
      held.bite(smooth(rise,.028,.076));
    }
  };
}

// The mouth closes over the moving end of one leaf. Pull with the
// petiole until it slips free, then rebound around the rooted rest pose.
// Only a short length of leaf is flexible. A passing head cannot draw
// the stem across the patch or make a leaf appear from a distance.
function browseMotion(shoots,origin){
  let grasp=null,spring=null,last=0,released=-1;
  const lip=new Vector3(),offset=new Vector3(),delta=new Vector3(),slip=new Vector3();
  return forage=>{
    const t=forage?.t??0;
    if(!forage||forage.fruit||t<last){
      grasp=spring=null;
      released=-1;
    }
    last=t;
    const active=forage&&!forage.fruit&&forage.active;
    if(active){
      forage.grip(lip).sub(origin);
      if(!grasp&&t-released>.5){
        let dist=.021**2;
        for(const s of shoots){
          const d=lip.distanceToSquared(s.end);
          if(d<dist){dist=d;grasp=s;}
        }
        if(grasp){
          grasp.start=t;
          offset.subVectors(grasp.end,lip);
        }
      }
      if(grasp){
        delta.subVectors(lip,grasp.end).addScaledVector(offset,1-smooth(t-grasp.start,0,.113));
        if(delta.lengthSq()<=.037**2){
          grasp.pull.copy(delta);
          return grasp;
        }
      }
    }
    if(grasp){
      spring=grasp;
      slip.copy(spring.pull);
      released=t;
      grasp=null;
    }
    const f=t-released;
    if(spring&&f<.31){
      spring.pull.copy(slip).multiplyScalar(Math.cos(f*29)*Math.exp(-13*f));
      return spring;
    }
    spring=null;
    return null;
  };
}

export function feedingPatch(world,station,fruit){
  const {part,finish}=rig('Llaviucu · Leaf litter');
  const dry=part(),tips=part(),items=[],shoots=[];
  const [x,z]=station.look,y=world.sampleHeight(x,z);
  const az=Math.atan2(station.z-z,station.x-x);
  const c=Math.cos(az),s=Math.sin(az);
  const random=stream(Math.imul(Math.round(x),70717)^Math.round(z));
  const floor=(u,v)=>world.sampleHeight(x+u,z+v)-y;
  // Positions relative to the encounter's viewing axis.
  const point=(across,depth)=>{
    const u=depth*c+across*s,v=depth*s-across*c;
    return [u,floor(u,v),v];
  };
  for(let i=0;i<38;i++){
    const a=i*2.39996,r=.036+.008*i;
    const u=Math.cos(a)*r,v=Math.sin(a)*r;
    const h=floor(u,v);
    const ink=mix(0x382e1c,0x9e7031,random());
    const b=a+tau*random(),l=.036+.099*random();
    const fall=floor(u+l*Math.cos(b),v+l*Math.sin(b))-h;
    blade(dry,[u,h-.002,v],b,l,l*(.162+.119*random()),fall+.002,.003+.007*random(),ink,random);
    if(fruit&&i>12&&i%5===0)fallen(dry,u,h,v,.009+.009*random(),b,random);
  }
  for(const side of sides){
    if(fruit){
      const berry=part(),r=.014;
      const [a,b,d]=point(side*.032,.067);
      fallen(berry,0,-r*.86,0,r,az+side*1.4,random,true);
      berry.mesh.position.set(a,b+r*.86,d);
      berry.mesh.name='Fallen fruit';
      items.push({mesh:berry.mesh,r,side,roll:0,angle:az+side*1.63,dropped:false,velocity:0});
      // The shoots grow on the outer lip of the feeding gap. Only
      // the tender terminal leaf dips back over the brocket’s reach.
      // Putting the whole shoot there pierced the lower paca cheek.
      const [u,h,v]=point(side*.156,.162);
      const [tx,ty,tz]=point(side*.077,.157);
      const start=[u,h-.004,v],top=[tx,ty+.116,tz];
      tips.rod(start,top,.0019,.00092,0x665237,6);
      for(let i=0;i<7;i++){
        const root=start.map((x,k)=>x+(top[k]-x)*(1-.115*i));
        const ink=mix(0x557342,0xaeb86b,1-i/7);
        const angle=az+side*(i===0?2.86:.93*Math.sin(i*2.37)+.19);
        const base=[root[0]+.007*Math.cos(angle),root[1]+.004,root[2]+.007*Math.sin(angle)];
        tips.rod(root,base,.00095,.00069,ink,4);
        const tip=blade(tips,base,angle,i===0?.056:.033+.022*random(),.008+.003*random(),
          i===0?-.003:.006+.005*random(),i===0?.007:.009,ink,random,true);
        if(i===0)shoots.push({
          end:new Vector3(...tip),pull:new Vector3(),start:0,
        });
      }
      // An outer fork presents a second tip to the upland side of
      // the muzzle. On steep grades the shoulders move the mouth
      // several centimetres laterally while the roots stay put.
      const elbow=start.map((v,k)=>.28*v+.72*top[k]);
      const base=point(side*.109,.125);
      base[1]+=.117;
      tips.rod(elbow,base,.00124,.00081,0x637339,5);
      const tip=blade(tips,base,az+Math.PI+side*.58,.057,.011,.016,.007,0xa6b55b,random,true);
      shoots.push({end:new Vector3(...tip),pull:new Vector3(),start:0});
    }
    // A brittle leaf can lift under a nose, with one end still on the ground.
    const root=point(side*.107,fruit?.082:.042);
    const angle=az-side*1.22;
    const fall=floor(root[0]+.086*Math.cos(angle),root[2]+.086*Math.sin(angle))-root[1];
    blade(tips,root,angle,.086,.024,.005+fall,.016,0x875728,random,false,true);
  }
  if(!fruit){
    // Two curled leaves arch over the forepaw's path, folded ends
    // down. The claws can press and draw back a free margin.
    for(const side of sides){
      const root=point(side*.045,side>0?.131:.112);
      const angle=az+side*(side>0?2.19:1.9);
      const l=side>0?.093:.102;
      const rise=floor(root[0]+l*Math.cos(angle),root[2]+l*Math.sin(angle))-root[1];
      blade(tips,root,angle,l,.022,rise+.004,side>0?.029:.037,side>0?0x8a582b:0xc78a43,random,false,true);
    }
  }
  const patch=finish();
  patch.group.position.set(x,y,z);
  const handle=fruit&&foodMotion(items,patch.group.position,floor);
  const browse=fruit&&browseMotion(shoots,patch.group.position);
  const geometry=tips.mesh.geometry,p=geometry.attributes.position;
  const rest=p.array.slice(),nose=new Vector3(),cheek=new Vector3(),rump=new Vector3();
  // An affine estimate over this hand-sized patch anchors petioles
  // without another terrain query for every vertex and frame.
  const slopeX=10*floor(.1,0),slopeZ=10*floor(0,.1);
  const flexibility=new Float32Array(p.count);
  for(const shoot of shoots)shoot.weight=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const clearance=p.getY(i)-slopeX*p.getX(i)-slopeZ*p.getZ(i);
    flexibility[i]=smooth(clearance,0,.016);
    for(const {end,weight} of shoots){
      const arc=Math.hypot(p.getX(i)-end.x,p.getY(i)-end.y,p.getZ(i)-end.z);
      weight[i]=smooth(arc,.095,.006)*smooth(clearance,.026,.085);
    }
  }
  const claw=new Vector3();
  let displaced=false;
  patch.brush=model=>{
    if(handle)handle(model.forage);
    model.muzzle(nose).sub(patch.group.position);
    const stem=browse&&browse(model.forage);
    const close=nose.y<.22&&nose.x*nose.x+nose.z*nose.z<.11;
    const drag=model.rake?.()??0;
    const paw=drag&&model.paw(claw).sub(patch.group.position);
    const raking=paw&&claw.y<.092&&claw.x*claw.x+claw.z*claw.z<.035;
    const pressure=fruit&&model.flank;
    if(!close&&!pressure&&!stem&&!displaced&&!raking)return;
    if(pressure){
      pressure(cheek,rump);
      cheek.sub(patch.group.position);
      rump.sub(patch.group.position).sub(cheek);
    }
    const inv=1/Math.max(.0001,rump.x*rump.x+rump.z*rump.z);
    displaced=false;
    for(let j=0;j<rest.length;j+=3){
      const x=rest[j],y=rest[j+1],z=rest[j+2];
      const u=x-nose.x,v=y-nose.y,w=z-nose.z;
      const k=stem?stem.weight[j/3]:0;
      const push=close?(1-k)*flexibility[j/3]*smooth(u*u+v*v+w*w,.0049,.00018):0;
      const spring=.45*push;
      // A low shoulder bends the shoots forward. Rotate the free
      // length above the ground, accounting for slope under the leaf.
      let reach=0,drop=0,slide=0;
      if(pressure){
        const dx=x-cheek.x,dz=z-cheek.z;
        const t=Math.min(1,Math.max(0,(dx*rump.x+dz*rump.z)*inv));
        const d=(dx-rump.x*t)**2+(dz-rump.z*t)**2;
        const bend=1.42*smooth(d,.0272,.0064)*flexibility[j/3];
        const height=y-slopeX*x-slopeZ*z;
        reach=height*Math.sin(bend);
        drop=height*(1-Math.cos(bend))-reach*(slopeX*c+slopeZ*s);
      }
      if(raking){
        const a=x-claw.x,b=y-claw.y,d=z-claw.z;
        const press=flexibility[j/3]*smooth(a*a+.54*b*b+d*d,.00156,.00012);
        // Each pass scrapes in the opposite direction. Return the
        // folded edge to rest as the paw leaves this clump of litter.
        slide=.017*press*drag;
        drop=.017*press*Math.abs(drag)+slide*(slopeX*s-slopeZ*c);
        reach=-.005*press*Math.abs(drag);
      }
      displaced||=push>0||reach!==0;
      if(k>0){
        const d=stem.pull;
        p.setXYZ(j/3,x+spring*u+k*d.x,y-.011*push+k*d.y,z+spring*w+k*d.z);
        displaced=true;
      }else p.setXYZ(j/3,x+spring*u+reach*c-slide*s,y-.011*push-drop,z+spring*w+reach*s+slide*c);
    }
    p.needsUpdate=true;
    refreshNormals(geometry);
  };
  return patch;
}
