import {bat} from './micro-bat.js';
import {spider} from './micro-spider.js';
// Small animals are sculpted in millimetres. Wings, face, throat and
// limbs have independent hinges. No external images or per-frame geometry uploads.
import {Float32BufferAttribute,MathUtils,Quaternion,Vector3} from '../../vendor/three.module.js';
import {compositeTip} from './flora-bloom.js';
import {beeWings,beeStroke} from './micro-wings.js';
import {frog} from './micro-frog.js';
import {makeMammal} from './fauna-mammals.js';
import {rig,sides} from './fauna-shapes.js';

// Fine, swept tufts are rooted on the same elliptical stations as the
// underlying loft. Variation affects length, direction and value only.
function coat(target,rows,count,seed,colours,length){
  let n=seed>>>0;
  const roll=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<count;i++){
    const u=(i+roll())/count*(rows.length-1),j=Math.floor(u),t=u-j;
    const [x,y,h,w]=rows[j].map((a,k)=>a+t*(rows[j+1][k]-a));
    const a=i*2.399963+.26*roll(),c=Math.cos(a),s=Math.sin(a);
    const size=length*(.43+.72*roll())*(x<-5?1.24:1);
    const skew=(roll()-.5)*.5*size;
    const width=size*(.09+.17*roll());
    const p=[x,y+c*(h-.14),s*(w-.14)],q=[x-width,y+c*(h-.12)-s*width,s*(w-.12)+c*width];
    const end=[x-size*(.37+.61*roll()),y+c*(h+size*.59)-s*skew,s*(w+size*.59)+c*skew];
    const palette=colours(x,c);
    target.triangle(p,q,end,palette[Math.floor(roll()*palette.length)]);
  }
}

// The tibia sweeps backwards with its pollen load. The smaller joints
// fold independently, releasing the six differently inclined flower rims.
function carry(foot,s,pads){
  const g=foot.geometry,p=g.attributes.position,fold=new Float32Array(p.count*3);
  for(let leg=0;leg<3;leg++){
    const start=pads[leg],end=pads[leg+1]??p.count;
    const back=[1.33,.94,.56][leg];
    for(let i=start;i<end;i++){
      const w=MathUtils.smoothstep(-p.getY(i),.18,1.82);
      fold[3*i]=-back*w;fold[3*i+1]=.35*w;
    }
    const last=[[[-5.24,-3.21],[-6.61,-3.69],[-7.51,-3.57],[-8.07,-3.49]],
      [[-1.09,-2.89],[-2.14,-3.71],[-3.1,-3.82],[-3.57,-3.75]],
      [[3.23,-2.52],[2.68,-3.04],[1.85,-3.31],[1.41,-3.28]]][leg];
    for(let ring=0;ring<4;ring++){
      const first=start+24+6*ring,mean=new Vector3(),v=new Vector3();
      for(let i=first;i<first+6;i++)mean.add(v.fromBufferAttribute(p,i));
      mean.divideScalar(6);
      const [x,y]=last[ring];
      for(let i=first;i<first+6;i++){
        fold[3*i]=x-mean.x;
        fold[3*i+1]=y-mean.y;
        fold[3*i+2]=s*(2.88-.25*ring)-mean.z;
      }
    }
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new Float32BufferAttribute(fold,3)];
  foot.updateMorphTargets();g.computeBoundingSphere();
}

function bee(seed){
  const {part,group,finish}=rig('red-bumblebee',.001);
  const thorax=part();
  const ink=0x20171b;
  const russet=[0xb74318,0x9f3919,0xce5521,0xe5672c,0xbb471e],shade=[0x743520,0x632314,0x431d1b],black=[0x151016,0x312126,0x272023,0x38231e];
  const chest=[[-1.6,-.3,1.8,1.9],[-.7,0,3,3.4],[1,.24,3.76,3.75],[2.5,.38,3.72,3.66],
    [4,.34,3.33,3.24],[5,.09,2.84,2.94],[5.72,-.19,1.92,2]];
  const tail=[[-10.6,-2.35,.54,.52],[-9.65,-1.58,1.68,2.01],[-8.45,-.75,2.54,2.92],
    [-7,-.51,3.12,3.57],[-6.63,-.46,3.16,3.71],[-5.12,-.25,3.44,3.98],
    [-4,-.24,3.57,4.01],[-3.69,-.22,3.52,3.96],[-2.02,-.19,3.27,3.48],[-.46,-.33,2.14,2.34]];
  // Worker pattern in Padrón et al. 2025, figs 39–44. Black terga II–III.
  const tint=(x,c)=>x<-3.88&&x>-6.81||c<-.58?black:c<.05?shade:russet;
  for(const rows of [chest,tail]){
    thorax.loft(rows,(j,c)=>tint(rows[j][0],c)[0],14);
    coat(thorax,rows,rows===chest?980:1210,seed+(rows===chest?7:173),tint,1.04);
  }
  const face=part(thorax.mesh,5.7,-.9,0);
  const skull=[[-1.55,0,1.46,2],[-.47,.17,2.38,2.62],[.78,.13,2.79,3.04],[2,-.24,2.42,2.88],
    [2.88,-.5,1.99,2.52],[3.51,-.76,1.24,1.93],[3.74,-1,.83,1.12]];
  face.loft(skull,(j,c)=>c>.42&&j<4?0x8d381d:ink,12);
  coat(face,skull.slice(0,5),440,seed+931,(x,c)=>c<.2?black:russet,.76);
  const tongue=part(face.mesh,2.9,-2.06,0);
  tongue.sweep([[0,0,0,.54,.49,0x82442c],[.53,-1.33,0,.33,.31,0x733721],
    [.53,-2.27,0,.24,.18,0x50311f],[0,-3.68,0,.19,.15,0xe28e40]],6,[0,0,1]);
  const wings=beeWings(part,thorax.mesh,sides),feelers=[],feet=[];
  for(const s of sides){
    face.oval(1.28,.04,s*2.77,1.51,1.99,.86,(j,c)=>c>.67?0x53423c:c>.23?0x302733:0x150f17,-.32,9,7);
    face.oval(1.95,.88,s*3.37,.39,.19,.08,0xb7c1b7,-.35,5,4);
    face.oval(3.31,-1.75,.83*s,.55,.99,.55,0x271d22,.4*s,6,4);
    const antenna=part(face.mesh,2.94,.65,s*.85);
    antenna.sweep([[0,0,0,.24,.24,ink],[1.41,1.64,.8*s,.18,.17,ink],
      [1.7,1.76,.95*s,.21,.19,0x4e372a],[2.82,1.47,2.39*s,.14,.13,ink],
      [4.2,.56,3.27*s,.14,.14,ink],[4.7,-.02,3.5*s,.13,.12,0x49302b]],5);
    feelers.push([antenna.mesh,s]);
    const foot=part(thorax.mesh,1,-1.34,s*2.4),pads=[];
    for(let i=-1;i<=1;i++){
      const rear=i===-1,x=i*2.5,z=2.48*s;
      pads.push(foot.vertexCount);
      foot.sweep([
        [x,0,0,.48,.51,ink],[x+i*.92,-.43,z*.73,.77,.59,0x312325],
        [x+i*1.25,-.34,z,.52,.49,ink],[x+i*1.32,-1.93,z*1.12,rear?1.04:.44,.43,0x42292b],
        [x+i*1.41,-3.36+i*.38,z*1.17,rear?.59:.31,.27,ink],[x+i*1.96,-4.33+.88*i,z*1.13,.31,.22,ink],
        [x+i*2.77,-4.94+1.24*i,z*.9,.21,.19,ink],[x+i*3.05,-5.04+1.28*i,z*.69,.14,.14,ink],
      ],6,[1,0,0]);
      // Brush at the sides of the tibiae, longer on the pollen basket.
      for(let j=0;j<11;j++){
        const t=(j+.33)/11,h=-.42-3.14*t;
        const q=x+i*1.27+.13*Math.cos(2.4*j),r=(2.53+.31*t)*s;
        const length=rear?.74:.48;
        foot.triangle([q,h,r],[q+.11,h-.16,r],[q+.28*i,h-length,r+(.37+length*.32)*s],0x372329);
      }
      if(rear){
        foot.oval(-3.73,-2.63,3.29*s,1.26,.82,.76,(j,c)=>c>.23?0xffcd42:0xe38e16,1,8);
        for(let j=0;j<6;j++)foot.oval(-4.15+j*.14,-3.27+j*.29,(3.76+.16*Math.sin(j*.74))*s,
          .23,.24,.24,j%2?0xeaa722:0xffd652,0,4,3);
      }
    }
    feet.push([foot.mesh,s,pads]);
  }
  const up=new Vector3(0,1,0),down=new Vector3(0,-1,0);
  const shaft=new Vector3(),inverse=new Quaternion(),root=new Vector3(),normal=new Vector3();
  let florets;
  const model=finish((t,activity,phase,effort)=>{
    const loop=t%9,smooth=MathUtils.smoothstep;
    const parked=effort??Number(activity==='Visiting flowers');
    // Extend the legs ahead of landing, but keep the wings beating until
    // they carry load. The tongue retracts first when the bee takes off.
    const planted=florets?1-smooth(loop,5.90,6.18)+smooth(loop,8.46,8.76):parked;
    const resting=florets?1-smooth(loop,5.66,5.94)+smooth(loop,8.89,9):parked;
    const sweep=6.8*t+.31*Math.sin(4*t);
    let lift=(.5+.5*Math.sin(sweep))**3;
    if(florets){
      const reach=1-smooth(loop,5.52,5.82)+smooth(loop,8.88,9);
      const cycle=loop*8/9,step=Math.floor(cycle),v=cycle-step;
      const transfer=smooth(v,.53,.92);
      lift=Math.sin(Math.PI*transfer);
      const a=florets[step%2],b=florets[1-step%2];
      // Raise the tip above the corollas before crossing to its neighbour.
      shaft.lerpVectors(a,b,transfer).addScaledVector(normal,-.71+3.44*lift);
      shaft.sub(face.mesh.position);
      face.mesh.rotation.y=MathUtils.clamp(-Math.atan2(shaft.z,shaft.x),-.49,.49)*reach;
      face.mesh.rotation.z=(-.23+.31*lift+.037*Math.sin(sweep))*reach;
      shaft.applyQuaternion(inverse.copy(face.mesh.quaternion).invert()).sub(tongue.mesh.position);
      shaft.lerp(root.set(.79,-.5,0),1-reach);
      tongue.mesh.scale.y=shaft.length()/3.68;
      tongue.mesh.quaternion.setFromUnitVectors(down,shaft.normalize());
    }else{
      tongue.mesh.scale.y=.23+resting*(.48-.57*lift);
      tongue.mesh.rotation.z=.75*(1-resting);
      face.mesh.rotation.z=resting*(-.24+.39*lift);
      face.mesh.rotation.y=resting*.29*Math.sin(.5*sweep-.66);
    }
    for(const [antenna,s] of feelers){
      antenna.rotation.z=.21*Math.sin(4.1*t+s);
      antenna.rotation.y=s*.13*Math.sin(6.6*t+s);
    }
    for(const [foot,s] of feet){
      foot.rotation.x=s*(1-planted)*.38;
      foot.morphTargetInfluences[0]=1-planted;
    }
    stroke(t,resting);
  });
  const stroke=beeStroke(wings);
  for(const leg of feet)carry(...leg);
  // The meadow has one fixed landing pose and one host. Fit each leg
  // once, before its first draw. Keep the basket and all tibial hairs intact.
  model.onFlower=plant=>{
    if(florets||plant.id!=='baccharis')return;
    const pose=inverse.copy(group.quaternion).invert();
    normal.copy(up).applyQuaternion(pose);
    const tips=Array.from({length:25},(_,j)=>compositeTip(j).multiplyScalar(plant.size??1)
      .applyAxisAngle(up,plant.turn).add(plant.flowers[0]).sub(group.position)
      .applyQuaternion(pose).divideScalar(group.scale.x));
    const nearest=v=>{
      tips.sort((a,b)=>v.distanceToSquared(a)-v.distanceToSquared(b));
      return tips.shift();
    };
    florets=[nearest(new Vector3(9.3,-5.2,0)),nearest(new Vector3(10,-5,3.1))];
    for(const [foot,s,pads] of feet){
      const g=foot.geometry,p=g.attributes.position;
      for(const start of pads){
        const midpoint=new Vector3(),v=new Vector3();
        for(let i=0;i<6;i++)midpoint.add(v.fromBufferAttribute(p,start+42+i));
        midpoint.divideScalar(6).add(foot.position);
        // Grasp the rim from its near side. Do not plant a foot in a throat.
        const to=nearest(midpoint);
        const shift=to.clone().sub(midpoint);
        const rim=v.copy(shift).projectOnPlane(normal).setLength(-.99);
        shift.add(rim);
        for(let ring=4;ring<=7;ring++)for(let i=0;i<6;i++){
          const j=start+ring*6+i;
          v.fromBufferAttribute(p,j).addScaledVector(shift,[.05,.36,.84,1][ring-4]);
          p.setXYZ(j,v.x,v.y,v.z);
        }
      }
      p.needsUpdate=true;
      g.computeVertexNormals();
      carry(foot,s,pads);
    }
  };
  return model;
}

export function makeValleyAnimal(id,seed=1) {
  switch(id){
    case 'red-bumblebee':return bee(seed);
    case 'tailless-bat':return bat(seed,coat);
    case 'zurucucho-frog':return frog(seed);
    case 'priscula':return spider(seed);
    default:return makeMammal(id,seed);
  }
}
