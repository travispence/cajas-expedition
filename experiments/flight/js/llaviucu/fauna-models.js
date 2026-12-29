// Small animals are sculpted in millimetres. Wings, face, throat and
// limbs have independent hinges. No images or per-frame geometry uploads.
import {makeMammal} from './fauna-mammals.js';
import {rig,sides} from './fauna-shapes.js';

function bee(){
  const {part,finish}=rig('red-bumblebee',.001);
  const thorax=part();
  const ink=0x241718,red=0xd25321;
  thorax.oval(2,0,0,4.8,4,4,(k,f)=>f>.65?0xf5802b:f<-.5?0x81301b:red,0,12,7);
  thorax.loft([[-11,-2,.4,.4],[-9,-1,2,2],[-7,-.4,3,3],[-6,-.3,3.45,3.54],
    [-4,-.2,3.6,3.68],[-3,-.2,3.5,3.59],[-2,0,3.3,3.4],[0,0,2,2]],
    (k,f)=>k>=3&&k<=5?ink:f>.38?0xec6326:0xa33018,12);
  const face=part(thorax.mesh,5.7,-.9,0);
  face.oval(1,0,0,2.74,3.05,3.4,(k,f)=>f>.2?0xae4123:ink,0,11);
  face.rod([2,-2,0],[3.1,-4.9,0],.44,.14,0x48261c);
  const wings=[];
  for(const s of sides){
    face.eye(1.6,.01,2.59*s,1.57,0x322739,s);
    face.rod([2.9,1,s],[4.1,3.5,1.4*s],.22,.16,ink);
    face.rod([4.1,3.5,s*1.4],[6.8,3.1,s*3.2],.15,.25,ink);
    for(let i=0;i<3;i++){
      const k=1-i;
      const hip=[2+2*k,-1,s*2.1],knee=[2+3.9*k,-1.66,s*4.7],
        heel=[1+5.3*k,-4.9,s*5.5],toe=[.4+6*k,-5.6,s*4.4];
      thorax.rod(hip,knee,.52,.64,ink);thorax.rod(knee,heel,.55,i===2?.86:.28,ink);
      thorax.rod(heel,toe,.47,.14,ink);
      if(i===2)thorax.oval(-3.8,-3.3,s*5.55,1.6,1.1,1.14,0xffb438,1.1);
    }
    const wing=part(thorax.mesh,2,2.45,s*2.03);
    wing.triangle([0,0,0],[-5,.14,s*.5],[-2.6,.2,s*4.6],0x58413e);
    wing.rod([0,0,0],[-4,.23,2.5*s],.38,.19,ink);
    wing.oval(-6,.17,s*2.1,6.3,.24,1.9,0x564447,.05,8,8);
    wing.oval(-4.4,.14,s*3.62,5.2,.17,1.31,0x675258,.01,8,7);
    for(const tip of [[-12,.17,2.3],[-8.1,.34,4.2],[-6,.38,2.5],[-6.5,.35,1.1]])
      wing.rod([0,.39,1.46*s],[tip[0],tip[1],tip[2]*s],.118,.063,0x352536,4);
    wings.push([wing.mesh,s]);
  }
  return finish((t,activity)=>{
    const resting=activity==='Visiting flowers';
    face.mesh.rotation.z=resting?-.17+.19*Math.sin(8*t):0;
    for(const [wing,s] of wings){
      wing.rotation.x=s*(resting?.012*Math.sin(t*7):.65*Math.sin(t*78));
      wing.rotation.y=s*(resting?-.16:.82);
    }
  });
}

function bat(){
  const {part,finish}=rig('tailless-bat',.001);
  const body=part(),wings=[];
  const fur=0x715445,skin=0x322327;
  body.loft([[-31,0,3,3],[-22,0,9,8],[-5,0,12,10],[11,0,12,12],[19,0,7,8]],
    (k,f)=>f<0?0x9b7965:fur,12);
  const face=part(body.mesh,14,0,0);
  face.loft([[0,0,8,9],[5,1,10,9],[10,0,8,7],[17,-1,4,4],[22,-1,3.6,3]],(k,f)=>k<3?fur:skin);
  face.oval(19,-4,0,5,1.43,3.1,0x9a685a);
  face.triangle([21,1,-3.5],[21,1,3.5],[18,8,0],0x422c2d);
  for(const s of sides){
    face.eye(10,1,6.6*s,1.9,0x3f2421,s);
    face.oval(2,8,7.3*s,7.7,4,3,(k,f,d)=>d*s>.54?0xab7162:skin,-1.38);
    body.rod([-20,1,6*s],[-34,-2,12*s],2.3,1.25,skin);
    body.rod([-34,-2,12*s],[-38,-5,11*s],1.4,.78,skin);
    const wing=part(body.mesh,6,0,s*9);
    // Membrane stretched from the arm to four fingers and the hind foot.
    const wrist=[24,5,65*s],elbow=[-8,3,29*s],base=[0,0,0],ankle=[-40,-2,3*s];
    const fingers=[[11,-3,144*s],[-10,-5,118*s],[-29,-1,87*s],[-37,-3,48*s],ankle];
    wing.rod(base,elbow,3.7,2.65,fur);wing.rod(elbow,wrist,2.66,1.62,skin);
    wing.rod(wrist,[33,7,63*s],1.2,.26,skin);
    wing.triangle(base,wrist,elbow,0x674443);wing.triangle(base,elbow,ankle,0x573734);
    wing.triangle(elbow,wrist,ankle,0x4d3030);
    for(let i=0;i<fingers.length;i++){
      const tip=fingers[i],next=fingers[i+1];
      wing.rod(wrist,tip,i===0?1.4:1,.49,0x24191d,5);
      if(!next)continue;
      const scallop=[(tip[0]+next[0])/2+6,(tip[1]+next[1])/2+3,(tip[2]+next[2])/2];
      wing.triangle(wrist,tip,scallop,0x573938);
      wing.triangle(wrist,scallop,next,0x462e31);
    }
    wings.push([wing.mesh,s]);
  }
  return finish((t,activity)=>{
    const hovering=activity==='Hovering';
    face.mesh.rotation.z=hovering?-.56+.2*Math.sin(t*9):-.08;
    const beat=46*t+2*Math.sin(2.8*t);
    for(const [wing,s] of wings){
      wing.rotation.x=s*(-.19-.72*Math.sin(beat));
      wing.rotation.y=s*(-.09+.16*Math.cos(beat));
    }
  });
}

function frog(){
  const {part,finish}=rig('zurucucho-frog',.001);
  const body=part(),dark=0x69311b,band=0x7d3e21,skin=0xcb8c43;
  body.loft([[-26,8,3,6],[-20,10,8,10],[-11,11,10,13],[-3,12,11,14],[6,13,10,13],[14,15,6,12]],
    (k,f,d)=>f<-.21?0xffdb92:k===2||k===4&&f>.42?band:skin,14);
  const head=part(body.mesh,9,14,0);
  head.loft([[-5,1,8,11],[2,1,10,14],[9,1,8,13],[15,1,5,10],[19,.4,2,5]],
    (k,f)=>f<-.1?0xffdb92:f<.29?dark:skin,14);
  const throat=part(head.mesh,4,-5,0);
  throat.oval(2,-.5,0,8,4.75,8,0xf8dd9c,0,9);
  for(const s of sides){
    head.oval(6,6,10*s,6,6,5,0x9b5524);
    head.eye(7,6,12.5*s,4.3,0xffb12c,s);
    head.oval(7.2,6,16.1*s,3.54,1.47,.73,0x170e0e);
    head.oval(15,4,6.9*s,.9,.81,.71,0x382018,0,6,4);
    head.rod([.1,9,5*s],[9,8,0],1.05,.83,dark);
    // Flexed thigh and shin, then the long toes and their discs.
    body.oval(-12,10,14*s,15,6.5,6,skin,.33,9);
    body.oval(-11,6,18*s,15,4.6,4.4,0xba692e,.46,8);
    for(let i=0;i<3;i++)body.oval(-19+6*i,4.3+i*3,21*s,2,3.6,1.8,band,.46,7,4);
    body.rod([-24,2,19*s],[-8,2,22*s],2.3,1.44,skin);
    body.rod([8,11,10*s],[4,5,18*s],4.4,3.3,skin);
    body.rod([4,5,18*s],[16,2,21*s],3.8,1.8,0xdf9149);
    for(const front of [true,false]){
      const x=front?16:-8,z=front?21:22;
      for(let i=0;i<(front?4:5);i++){
        const a=i*.51-.6;
        const point=[x+(i===2?11:9)*Math.cos(a),1.1,s*(z+8*Math.sin(a))];
        body.rod([x,2,s*z],point,1.1,.54,0xe8ae5d,5);
        body.oval(...point,1.39,.92,1.23,0xf1c58d,0,5,4);
      }
    }
  }
  return finish((t,activity)=>{
    const alert=activity==='Watching';
    throat.mesh.scale.y=1+.22*Math.sin(t*8);
    head.mesh.rotation.z=(alert?.14:0)+.03*Math.sin(t*4);
    head.mesh.rotation.y=(alert?.23:.055)*Math.sin(t*1.5);
  });
}

function spider(){
  const {part,finish}=rig('priscula',.001);
  const body=part(),legs=[];
  const ink=0x362228,ochre=0xb7783b,pale=0xecbe77;
  body.oval(-1.14,0,0,1.98,2,1.67,(k,f,d,i)=>((k+i)%3===1?0x292532:(2*i+k)%5?0x797076:0xd7ccbb),.37,12,9);
  body.oval(1.52,0,0,1.35,.8,1.15,(k,f,d)=>Math.abs(d)<.32?ink:pale);
  for(const s of sides){
    body.oval(2.41,.32,.52*s,.44,.36,.36,0x2a1d1d);
    body.rod([2.38,-.42,s*.72],[3.43,-1.4,s*.9],.27,.2,ochre);
    for(let i=0;i<4;i++){
      const leg=part(body.mesh,2-i*.46,0,.71*s);
      const reach=[1,.77,.59,.79][i],angle=[.64,1.31,1.96,2.55][i];
      const tip=(r,h)=>[r*Math.cos(angle)*reach,h*reach,r*Math.sin(angle)*s*reach];
      const knee=tip(5.7,4.4),ankle=tip(12.1,.9),toe=tip(23,-3.9);
      // Rings follow joints rather than the axis of the camera.
      const bands=[[0,ink],[.1,ochre],[.43,pale],[.5,ink],[.56,pale],[.8,ochre],[.85,ink],[.93,ink],[1,pale]];
      leg.rod([0,0,0],knee,.34,.28,ochre,5,bands);
      leg.rod(knee,ankle,.3,.225,ochre,5,bands);
      leg.rod(ankle,toe,.22,.115,ink,5,[[0,ink],[.23,ochre],[.87,pale],[1,ink]]);
      leg.rod(toe,tip(24.5,-4.1),.13,.079,ink,4);
      legs.push([leg.mesh,i,s]);
    }
  }
  return finish((t,activity)=>{
    const pluck=activity==='Testing silk';
    body.mesh.rotation.z=.085*Math.sin(t*2.5);
    for(const [leg,i,s] of legs)leg.rotation.x=s*(i===0&&pluck?.19:.026)*Math.sin(t*6+i+2*s);
  });
}

export function makeValleyAnimal(id) {
  switch(id){
    case 'red-bumblebee':return bee();
    case 'tailless-bat':return bat();
    case 'zurucucho-frog':return frog();
    case 'priscula':return spider();
    default:return makeMammal(id);
  }
}
