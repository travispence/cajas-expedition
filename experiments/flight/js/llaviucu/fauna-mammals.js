import {rig,sides} from './fauna-shapes.js';

// Centimetres. Stations run from rump to breast as [x, centre height,
// vertical radius, horizontal radius]. The neck pivots with the skull.
const plans={
  brocket:{
    back:0x754638,side:0xa56242,low:0xe59a68,legs:0x432b24,cheek:0x59382d,snout:0x302221,
    body:[[-33,36,4,4],[-28,36,11,9],[-21,36,13,11],[-11,35,12,11],[2,34,12,10],[15,34,13,10],[21,35,10,8],[24,37,5,5]],
    shoulder:[16,36],hips:[-21,36],thigh:6.9,foot:2.1,head:[17,17],ear:10,
    skull:[[-6,0,3,3],[-3,0,7,5],[3,-1,6,5],[8,-2,4,3.3],[13,-4,3,3],[15,-4,2,2]],
    eye:[4,.1,4.55,1.42],nose:[14.7,-3.4,2.2],dip:-.94,
  },
  'mountain-paca':{
    back:0x51362c,side:0x78523e,low:0xc8a884,legs:0x643f30,cheek:0xb48b65,snout:0x9c624a,
    body:[[-23,16,3,4],[-20,16,9,8],[-14,17,11,10],[-7,17,11,10.6],[4,16,10,10],[13,16,9,8],[18,16,6,6]],
    shoulder:[12,15],hips:[-13,15],thigh:5.2,foot:2.3,head:[6,1],ear:2.8,
    skull:[[-6,0,5,4],[-3,0,7,7],[2,0,7,7.3],[7,-1,6,5.2],[11,-2,4,4],[12,-2,2.8,3]],
    eye:[5,2,5.6,1.29],nose:[11.5,-1,1.9],dip:-.54,
  },
  culpeo:{
    back:0x443a33,side:0x978572,low:0xf5d5ae,legs:0xa0653c,cheek:0xb0784b,snout:0x271b1a,
    body:[[-32,33,5,5],[-26,34,11,8],[-18,34,12,9.3],[-4,35,10.7,9],[11,34,12,10],[20,33,13,10],[27,34,10,7],[29,36,4,4]],
    shoulder:[20,34],hips:[-21,33],thigh:6.8,foot:2.9,head:[13,10],ear:10,
    skull:[[-7,-1,4,3],[-4,0,8,7],[1,-.5,8,8],[6,-1,5.7,5],[10,-2,4,3.8],[16,-2.5,2.4,2.6]],
    eye:[5,.85,5.35,1.33],nose:[16,-1.25,1.9],dip:-1.07,
  },
  'mountain-coati':{
    back:0x564637,side:0x786044,low:0xb0986b,legs:0x302420,cheek:0x392820,snout:0x292023,
    body:[[-18,15,3,3],[-15,15,7,5],[-11,16,7,6.8],[-3,15,6.5,6.5],[5,14,7,6],[10,14,7,5.7],[14,14,4,4]],
    shoulder:[9,14],hips:[-11,15],thigh:3.8,foot:1.45,head:[7,1],ear:2.3,
    skull:[[-4,.5,3.4,3],[-1,0,5,4.6],[3,0,4,4],[6,-.8,2.3,2.4],[10,-2,1.8,1.7],[12,-1.7,1,1]],
    eye:[3,.7,3.62,.86],nose:[11.85,-1.35,1.35],dip:-.68,
  },
};

function tailOf(part,body,id,p){
  const [x,y]=p.body[0];
  const tail=part(body,x+3,y+.5);
  if(id==='culpeo'){
    tail.loft([[-43,-21,1.3,1],[-38,-20,4.1,3],[-30,-18,5.8,5],[-21,-12,6.7,5.4],
      [-10,-5,6.3,5],[-5,-1,5,4],[4,0,4,4]],(k,f)=>k<2?0x2d211e:f<-.28?0xd88341:f>.33?p.back:p.side);
  }else if(id==='mountain-coati'){
    const rows=[];
    for(let i=0;i<=20;i++){
      const u=i/20;
      rows.push([-26*(1-u),5*Math.sin(3.8*u),i===0?1:2.45,i===0?1:2.15]);
    }
    rows.push([3.5,0,1,1]);
    tail.loft(rows,k=>k%4<2?0x221e1b:0xab8960,7);
  }else{
    tail.oval(-3,-3,0,5,2.7,2.9,(k,f)=>f<0?0xffddbe:p.side,1.04);
  }
  return tail.mesh;
}

function addLeg(part,body,id,p,side,front){
  const [x,y]=front?p.shoulder:p.hips;
  const deer=id==='brocket',fox=id==='culpeo';
  const leg=part(body,x,y-2,side*p.thigh*.84);
  const height=y-2;
  const r=p.thigh*(front?.68:.95);
  const a=[0,0,0],b=[(front?-.5:.38)*r,-.40*height,0],
    c=[(front?.08:-.55)*r,-.73*height,0],d=[-r*.1,-height+p.foot,0];
  leg.oval(0,-r*.86,0,r*.88,r*1.48,r,front?p.side:p.back,front?-.28:.28);
  leg.rod(a,b,r*.9,r*.63,p.side,7);
  leg.rod(b,c,r*.64,r*.31,p.legs,7);
  leg.oval(...c,r*.33,r*.37,r*.33,p.legs,0,6,4);
  leg.rod(c,d,r*.31,p.foot*.68,p.legs);
  const f=p.foot;
  if(deer){
    for(const t of sides)leg.oval(d[0]+.35*f,-height+.61*f,t*f*.4,1.23*f,.64*f,.45*f,0x211b1b,-.32,6,4);
  }else{
    leg.oval(d[0]+.41*f,-height+.65*f,0,1.24*f,.73*f,.88*f,fox?0x9b5837:p.legs,0,7,4);
    for(const t of [-1,0,1]){
      leg.oval(d[0]+1.15*f,-height+.44*f,t*f*.6,.83*f,.48*f,.4*f,fox?0x874b2b:p.legs,0,5,3);
    }
  }
  return {mesh:leg.mesh,offset:(front?Math.PI:0)+(side===1?Math.PI:0),height};
}

function face(part,body,id,p){
  const deer=id==='brocket',fox=id==='culpeo',paca=id==='mountain-paca';
  const [x,y]=p.shoulder;
  const neck=part(body,x,y);
  const [u,v]=p.head;
  neck.loft([[-3,0,8,7],[.4*u,v*.42,8,6],[.8*u,v*.8,6,5],[u,v,4,4]],
    (k,f)=>f<-.4?p.low:deer&&k>1?p.cheek:p.side);
  const skull=part(neck.mesh,u,v),ears=[];
  skull.loft(p.skull,(k,f)=>f<-.56?(fox?0xffe8c7:p.low):p.cheek,12);
  const [a,b,c,r]=p.eye;
  const [nx,ny,nr]=p.nose;
  skull.oval(nx,ny,0,nr*.79,nr*.62,nr,p.snout);
  for(const s of sides){
    skull.oval(a-.21,b+.3,s*(c-.24),r*1.87,r*1.4,.93*r,fox?0xd69759:paca?0x63402d:0x32231d,.09);
    skull.eye(a,b,c*s,r,fox?0xb36d22:0x643821,s);
    skull.oval(nx+nr*.57,ny+nr*.14,.49*nr*s,nr*.22,nr*.2,nr*.23,0x130e10,0,5,4);
    skull.rod([nx*.58,ny-nr*.92,s*nr*1.49],[nx,ny-nr*.92,s*nr*.76],.24,.09,0x291814,4);
    const ear=part(skull.mesh,-2,paca?4:deer||fox?5:3,s*c*.74);
    const e=p.ear;
    if(fox||deer){
      ear.loft([[-e,0,.12,.08],[-e*.72,0,e*.21,e*.17],[-e*.32,0,e*.31,e*.2],[.3,0,e*.27,e*.12]],
        (k,f,d)=>k===0?p.legs:d*s>.4?deer?0xd79c74:0x573326:p.cheek,8);
    }else ear.oval(-.62*e,0,0,e,e*.84,.42*e,(k,f,d)=>d*s>.52?0xb37c5a:p.cheek,0,9);
    if(paca||!deer){
      for(let i=0;i<4;i++){
        const start=[nx-nr*(1.3-.22*i),ny-nr*(.3+.09*i),s*(nr*1.45-.2*i)];
        skull.rod(start,[start[0]-(1+i)*.77,start[1]+1.5-i,s*(nr*3.4+.32*i)],.055,.012,0xe2caaf,4);
      }
    }
    ears.push({mesh:ear.mesh,s});
  }
  return {neck:neck.mesh,skull:skull.mesh,ears};
}

export function makeMammal(id){
  const p=plans[id];
  if(!p)throw new RangeError('Unknown valley animal '+id);
  const {part,finish}=rig(id,.01);
  const body=part();
  body.loft(p.body,(k,f,d,i)=>f<-.51?p.low:f>.52?((i+k)%3===1?p.side:p.back):p.side,14);
  if(id==='mountain-paca'){
    // Pigment follows the actual perimeter of each station.
    for(const s of sides)for(let band=0;band<4;band++){
      for(let j=0;j<10;j++){
        const u=.63+j*.46+(band%2)*.2,k=Math.floor(u),v=u-k;
        const [x,y,h,w]=p.body[k].map((a,i)=>a*(1-v)+v*p.body[k+1][i]);
        const f=.74-band*.30+.045*Math.sin(j*2+band);
        body.oval(x,y+h*f,s*(w*Math.sqrt(1-f*f)-.19),1.12-.3*Math.sin(j*2.5),.82,.89,0xffdfb8,.14,6,4);
      }
    }
  }
  const tail=id==='mountain-paca'?null:tailOf(part,body.mesh,id,p);
  const {neck,skull,ears}=face(part,body.mesh,id,p);
  const legs=sides.flatMap(s=>[true,false].map(front=>addLeg(part,body.mesh,id,p,s,front)));
  return finish((t,activity,phase=0,effort)=>{
    const moving=activity==='Walking'||activity==='Retreating';
    const step=moving?Math.sin(phase):0;
    const listening=activity==='Listening'||moving||!activity;
    const lower=(effort??(listening?0:1))*(.89+.08*Math.sin(t*3.9));
    body.mesh.position.y=.27*Math.sin(3*t)+Math.abs(step)*.6;
    neck.rotation.z=p.dip*lower+.024*Math.sin(t*3);
    skull.rotation.z=-.13*lower+.033*Math.sin(t*4.1);
    skull.rotation.y=(listening?.32:.08)*Math.sin(t*1.72);
    for(const {mesh,s} of ears){
      mesh.rotation.z=-1.22+.13*Math.sin(2*t+s);
      mesh.rotation.x=s*(.38+.24*Math.max(0,Math.sin(t*4+s*2))**8);
    }
    for(const {mesh,offset,height} of legs){
      const q=phase+offset;
      mesh.rotation.z=moving?.4*Math.sin(q):0;
      mesh.scale.y=(1+body.mesh.position.y/height-(moving?.14*Math.max(0,Math.cos(q)):0))/Math.cos(mesh.rotation.z);
    }
    if(tail){
      tail.rotation.z=(id==='mountain-coati'?-1.04:0)+.09*Math.sin(t*2.3);
      tail.rotation.y=.22*Math.sin(t*2.7);
    }
  });
}
