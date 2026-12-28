import * as T from '../../vendor/three.module.js';
import {direction,range,tentSite} from './land.js';
import {shelter,campSeat,dispose} from './models.js';

export function createCamp({world,pilot,root,camera,notice,record,sound,time,hands,software}){
  let tent=null,pad=null,seated=false,lamp=false,clock=0,approach=null;
  const group=new T.Group();
  const beam=new T.SpotLight(0xffedbd,78,30,.46,.74,1.4);
  const lantern=new T.PointLight(0xffb45d,3.5,4.3,1.6);
  const wing=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({color:0xf5ddad}),12);
  const part=new T.Object3D(),axis=new T.Vector3();
  wing.frustumCulled=false;
  beam.visible=lantern.visible=wing.visible=false;
  group.add(beam,beam.target,lantern,wing);
  root.add(group);
  function near(){return pad && range(pad,pilot)<7;}
  function pitch(){
    if(tent){
      if(!near())return notice('Tent · '+direction(pilot,pad));
      dispose(tent);tent=pad=approach=null;
      lantern.visible=seated=false;
      notice('Camp packed. The ground is clear.');
      return;
    }
    pad=tentSite(world,pilot);
    if(!pad)return notice('Leave a few metres of flat, dry ground in front of you.');
    tent=shelter();
    tent.position.set(pad.x,pad.y+.055,pad.z);
    tent.rotation.y=-pad.heading;
    // Seat the floor on the slope while the feet of the skirt overlap the turf.
    const sample=(x,z)=>{
      const p=new T.Vector3(x,0,z).applyQuaternion(tent.quaternion).add(tent.position);
      return world.sampleHeight(p.x,p.z);
    };
    tent.rotation.order='YXZ';
    tent.rotation.x=Math.atan2(sample(0,-1)-sample(0,1),2);
    tent.rotation.z=Math.atan2(sample(1,0)-sample(-1,0),2);
    group.add(tent);
    tent.localToWorld(lantern.position.set(0,.86,1.5));
    pilot.heading=pad.heading;
    pilot.pitch=-.23;
    approach={x:pilot.x,z:pilot.z,heading:pad.heading};
    record('tent');sound.chime(2,false);
    notice('Camp pitched · U to rest or build a bench.');
  }
  function rest(hour){
    if(!near())return notice('Return to your tent to sleep.');
    if(!time(hour))return;
    lamp=hour===22 && !software;
    if(lamp)record('lamp');
    record('rest');
    notice(hour===22?(lamp?'Night · Watch for moths in your beam.':'Night at camp.'):
      hour<9?'Dawn · Look for feeding trout.':'Dusk · Watch the last light.');
  }
  function build(){
    if(seated || !near())return;
    if(!hands.useWood())return notice('Bring wood from the grove to the tent.');
    tent.add(campSeat());seated=true;
    record('seat');sound.chime(3,true);notice('Bench built beside the door.');
  }
  function toggle(){
    lamp=!lamp;
    if(lamp)record('lamp');
    notice(lamp?'Headlamp on · Aim with your view.':'Headlamp off',1800);
  }
  function frame(dt,show,reduced,day=1){
    clock+=dt;
    lantern.visible=!!pad && day<.68 && range(pad,pilot)<42;
    beam.visible=lamp && show;
    wing.visible=beam.visible && day<.32;
    if(!beam.visible)return;
    beam.position.copy(camera.position);
    camera.getWorldDirection(axis);
    beam.target.position.copy(beam.position).addScaledVector(axis,8);
    if(!wing.visible)return;
    const t=reduced?0:clock;
    for(let i=0;i<6;i++)for(const s of [-1,1]){
      const depth=2.1+i*.74;
      const flap=.84*Math.sin(t*24+i*6.7);
      part.position.set(Math.cos(i*2.3+t*.89)*depth*.265+s*.022,
        .16*depth*Math.sin(i*5+t*1.32)+Math.sin(t*3+i)*.11,-depth+.23*Math.sin(i+t))
        .applyQuaternion(camera.quaternion).add(camera.position);
      part.rotation.set(.12,.3,flap*s);
      part.quaternion.premultiply(camera.quaternion);
      part.scale.set(.026,.013,.005);
      part.updateMatrix();wing.setMatrixAt(i*2+Number(s>0),part.matrix);
    }
    wing.instanceMatrix.needsUpdate=true;
  }
  return {pitch,rest,near,build,toggle,frame,
    extinguish(){lamp=false;},
    get approach(){return approach;},
    get pad(){return pad;},get lamp(){return lamp;},get seated(){return seated;},
    label:()=>!pad?'Pitch tent':near()?'Pack up tent':'Camp · '+direction(pilot,pad),
  };
}
