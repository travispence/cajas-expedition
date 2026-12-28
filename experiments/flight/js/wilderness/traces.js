import * as T from '../../vendor/three.module.js';
import {range,headingTo,direction,trackLine,dry,ahead} from './land.js';
import {hoofprints,specimen} from './models.js';

// Fictional caches close to real walk starts, not actual objects or field directions.
export const caches=[
  {id:'ripple',x:2870.8,z:-2446.35,name:'Folded lake chart',hint:'Look inland, beyond the first boulder.',note:'The ink follows a broken shoreline. Two hoof marks point to the deer meadow.'},
  {id:'antler',x:3047,z:-2536,name:'Antler sketch',hint:'Follow the hoofprints toward the middle of the meadow.',note:'Three velvet antlers and a sprig of paper bark. Look in the Polylepis grove next.'},
  {id:'paper',x:3360,z:-2709,name:'Bark print',hint:'Check the edge of the grove behind the chopping spot.',note:'Copper curls around a drawing of a boat. Return to the low shore and paddle out.'},
  {id:'horizon',x:2873.2,z:-2390,name:'Floating field tin',hint:'Paddle south from the low shore. Look for a floating tin.',note:'Inside, a night sky reflected in water. Try the headlamp after dark.'},
];

export function createTraces({world,pilot,fauna,root,notice,record,has,sound}){
  const stamp=hoofprints(),maxGroups=28,max=maxGroups*6;
  const prints=new T.InstancedMesh(stamp.geometry,stamp.material,max);
  prints.frustumCulled=false;
  prints.name='Wild trail · hoofprints';
  // Near prints need a legible rim even when a tuft sits directly over
  // them. Draw paired toe outlines inside the tracking view only.
  const rim=new T.Shape();
  rim.moveTo(0,-.108);
  rim.bezierCurveTo(-.044,-.048,-.044,.078,0,.085);
  rim.bezierCurveTo(.044,.078,.044,-.048,0,-.108);
  const toe=new T.ShapeGeometry(rim,7);
  toe.rotateX(Math.PI/2);
  const ink=new T.InstancedMesh(toe,new T.MeshBasicMaterial({
    color:0xffdc88,transparent:true,opacity:.79,depthWrite:false,depthTest:false,
    side:T.DoubleSide,toneMapped:false,
  }),max);
  ink.frustumCulled=false;
  ink.renderOrder=9;
  ink.count=0;
  const marker=new T.Object3D();
  prints.count=0;
  root.add(prints,ink);
  const chest=specimen('cache');
  root.add(chest);
  let target=null,groups=[],last=null,selected=null,clock=0,examined=0,spotted=null;
  let dirty=true,oldX=Infinity,oldZ=Infinity,looking=0;
  function nearest(point,water){
    return caches.filter(c=>Boolean(c.id==='horizon')===water && !has(c.id)).sort((a,b)=>range(a,point)-range(b,point))[0];
  }
  function lay(){
    let count=0,marked=0;
    oldX=pilot.x;oldZ=pilot.z;
    for(const g of groups){
      for(const j of [-1,0,1]){
        const foot=ahead(ahead(g,.55*j),j===0?.084:-.084,g.heading+Math.PI/2);
        for(const side of [-.14,.14]){
          const p=ahead(foot,side,g.heading);
          const y=world.sampleHeight(p.x,p.z);
          const q=ahead(p,.1,g.heading),r=ahead(p,.1,g.heading+Math.PI/2);
          marker.position.set(p.x,y+.028,p.z);
          marker.rotation.set(Math.atan2(world.sampleHeight(q.x,q.z)-y,.1),-g.heading,
            Math.atan2(world.sampleHeight(r.x,r.z)-y,.1),'YXZ');
          marker.scale.setScalar(g.read?1:1.34);
          marker.updateMatrix();
          prints.setMatrixAt(count++,marker.matrix);
          const distance=range(p,pilot);
          if(distance<7 && distance>.56 && !g.read && marked+2<=max){
            const middle=ahead(pilot,distance/2,headingTo(pilot,p));
            if(world.sampleHeight(middle.x,middle.z)>(pilot.y+y)/2)continue;
            const rotation=marker.rotation.clone();
            const center=marker.position.clone();
            for(const sign of [-1,1]){
              marker.rotation.copy(rotation);
              marker.position.copy(center);
              marker.translateX(sign*.046);
              marker.rotateY(-.16*sign);
              marker.updateMatrix();
              ink.setMatrixAt(marked++,marker.matrix);
            }
          }
        }
      }
    }
    prints.count=count;prints.instanceMatrix.needsUpdate=true;
    ink.count=marked;ink.instanceMatrix.needsUpdate=true;
    dirty=false;
  }
  function arrive(){
    // A trip can put the hiker on another side of the very same herd.
    // Begin this approach from the new bank of grass.
    groups=[];
    target=last=spotted=null;
    examined=looking=0;
    clock=.32;
    dirty=true;
    prints.count=ink.count=0;
  }
  function findDeer(){
    const herd=fauna?.enabled?fauna.watch.targets(pilot).filter(a=>a.speciesId==='deer'):[];
    if(target && herd.includes(target) && range(pilot,target)<125)return;
    spotted=null;
    target=herd.filter(a=>range(a,pilot)<100).sort((a,b)=>range(a,pilot)-range(b,pilot))[0];
    if(!target){
      if(groups.length){groups=[];dirty=true;}
      return;
    }
    const h=headingTo(pilot,target);
    const start=range(pilot,target)>34?ahead(target,34,h+Math.PI):ahead(pilot,1.35,h);
    groups=trackLine(world,start,target);
    last={x:target.x,z:target.z};
    dirty=true;examined=0;
  }
  function update(dt,rain,tracking,search,boat){
    const point=boat||pilot;
    clock+=dt;
    if(tracking && clock>=.32){
      findDeer();
      if(target && last && range(target,last)>1.65 && dry(world,target)){
        groups.push({...last,heading:headingTo(last,target),age:0});
        if(groups.length>maxGroups)groups.shift();
        last={x:target.x,z:target.z};
        dirty=true;
      }
      clock=0;
    }
    if(tracking){
      if(looking>0 && target){
        looking=0;
        track();
      }else if(looking>0 && (looking-=dt)<=0)notice('No deer nearby. Try the deer meadow with Wildlife on.');
      for(const g of groups)g.age+=dt*(1+rain*4);
      while(groups[0]?.age>150){groups.shift();dirty=true;}
      if(dirty || Math.hypot(oldX-pilot.x,oldZ-pilot.z)>.85)lay();
    }else looking=0;
    prints.visible=ink.visible=tracking;
    selected=nearest(point,!!boat);
    chest.visible=!!selected && (search || !!boat) && range(point,selected)<(boat?24:9);
    if(chest.visible){
      const {x,z}=selected;
      const y=boat?world.sampleWaterLevel(x,z):world.sampleHeight(x,z);
      chest.visible=Number.isFinite(y);
      if(chest.visible)chest.position.set(x,y+.16,z);
      chest.rotation.y=.28;
    }
  }
  // Leave space to observe an alert animal. A quick approach can set
  // off the whole herd well before a walker reaches the last hoofprints.
  function photoDistance(){
    return examined && target && target.state!=='flee' && range(pilot,target)<28;
  }
  function track(){
    findDeer();
    if(!target){
      // After a trip, the local animals can load a few frames after the grass.
      looking=2;
      return notice('Looking for fresh tracks…');
    }
    looking=0;
    const close=groups.filter(g=>!g.read && range(g,pilot)<3.4).sort((a,b)=>range(a,pilot)-range(b,pilot))[0];
    if(close){
      close.read=true;examined++;dirty=true;
      pilot.heading=close.heading;pilot.pitch=-.48;
      const line=close.age<30?'Fresh split hoof':'Fading split hoof';
      notice(line+' · '+(examined===1?'The toes point forward. Follow the prints.':'The herd went this way.'));
      sound.chime(examined,false);
    }else {
      const goal=nextPrint()??target;
      pilot.heading=headingTo(pilot,goal);pilot.pitch=goal===target?-.04:-.37;
      notice(goal===target?'Stay still. Watch the meadow.':'Next tracks · '+direction(pilot,goal));
    }
    if(photoDistance()){
      spotted=target;
      pilot.heading=headingTo(pilot,target);
      pilot.pitch=Math.atan2(target.y+.92-pilot.y,Math.max(.1,range(pilot,target)));
      record('deer');
      notice('Stay still · P frames the deer. Press C to take a photo.',5500);
    }
  }
  function cameraOptions(){
    if(!spotted || spotted!==target || target.state==='flee')return;
    const distance=range(pilot,target);
    const pitch=Math.atan2(target.y+.92-pilot.y,distance);
    // A deliberate turn away from the sighting keeps the normal lens.
    if(distance>34 || Math.cos(pilot.heading-headingTo(pilot,target))<.995 ||
       Math.abs(pilot.pitch-pitch)>.085)return;
    return {zoom:distance<15?6:12,aimAt:{x:target.x,y:target.y+.92,z:target.z}};
  }
  function nextPrint(){
    const limit=target?range(pilot,target)+2.45:Infinity;
    let nearest,delta=Infinity;
    for(const g of groups){
      if(g.read || (target && range(g,target)>limit))continue;
      const d=range(g,pilot);
      if(d<delta){nearest=g;delta=d;}
    }
    return nearest;
  }
  function clue(){
    if(!target)return 'Looking for nearby deer';
    if(photoDistance())return 'Look up at the deer';
    const q=nextPrint()??target;
    return (q===target?'Deer':'Hoofprints')+' · '+direction(pilot,q);
  }
  function search(point=pilot){
    const next=nearest(point,point!==pilot);
    if(!next)return notice(point===pilot?'All land caches found. Try the lake.':'You found the floating tin.');
    if(range(point,next)<(point===pilot?2.55:4.5)){
      record(next.id);sound.chime(4,true);
      notice(next.name+' · '+next.note,6500);
      return;
    }
    if(point===pilot){
      const distance=range(pilot,next);
      if(distance>45){
        const site={ripple:'Chart hunt',antler:'Deer meadow',paper:'Polylepis grove'}[next.id];
        return notice('Try Trips → '+site+' and equip Cache hunt.',4300);
      }
      pilot.heading=headingTo(pilot,next);
      pilot.pitch=-Math.atan2(1.6,Math.min(8,distance));
    }
    notice(next.hint,4300);
  }
  return {update,track,clue,search,arrive,cameraOptions,
    get focus(){return nextPrint();},
    get box(){return chest.visible?selected:null;},
    get foundTin(){return has('horizon');},
    cacheClue(point=pilot){
      const cache=nearest(point,point!==pilot);
      if(cache)return range(point,cache)<(point===pilot?2.55:4.5)?'Open cache':'Search · '+direction(point,cache);
      return point===pilot?'Land caches found':'Floating tin found';
    },
    get target(){return target;},
    stats:()=>({prints:prints.count,highlights:ink.count,examined,deer:target?{x:target.x,z:target.z}:null,cache:chest.visible?selected?.id:null}),
  };
}
