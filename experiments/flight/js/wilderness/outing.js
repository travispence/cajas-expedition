import * as T from '../../vendor/three.module.js';
import {ahead,climbPose,dry,headingTo,ledge,range} from './land.js';
import {createTroutWater} from '../fishing/pool/session.js';
import {createCamp} from './camp.js';
import {createHands,details,names} from './hands.js';
import {createTraces,caches} from './traces.js';
import {paddling} from './paddling.js';
import {createPack} from './pack.js';
import {allowedTool,discoveries,sites,finds,gear,tripFor} from './guide.js';

const $=id=>document.getElementById(id);
const strip=$('wild-strip'),use=$('wild-use'),alt=$('wild-alt'),open=$('wild-open');
const label=(el,value)=>{if(el.textContent!==value)el.textContent=value;};

export function createWilderness(options){
  const {world,scene,camera,pilot,canUse,clear,focus,place,location,sky,sound,cut,dig,
    fishing,reduced,encountersOn,software,toast,time,restore}=options;
  const root=new T.Group();
  root.name='Wilderness · temporary objects';
  scene.add(root);
  const log=discoveries([...Object.keys(finds),...caches.map(c=>c.id)],()=>localStorage);
  const settings={mode:'sandbox',tool:null};
  let boat,climb=null,readIn=0,returnPose=null;
  function notice(message,duration=3700){
    if(boat?.boat)boat.message(message,duration/1000);
    else toast(message,duration,'tool');
  }
  const shared={...options,root,notice,record:log.record,has:log.has};
  const hands=createHands(shared);
  const camp=createCamp({...shared,hands});
  const traces=createTraces(shared);
  function fish(platform){
    if(settings.mode==='naturalist')return notice('Switch to Sandbox to fish.');
    if(!encountersOn())return notice('Enable Free Explore encounters in Wildlife settings.');
    if(!fishing.open(false,{...platform,createWater:createTroutWater})){
      notice('Face open water on a low bank. Try Trips → Trout rises.');
      return false;
    }
    return true;
  }
  boat=paddling({...shared,fish,traces,canFish:()=>settings.mode==='sandbox' && encountersOn()});
  const pack=createPack({camp,hands,canUse,place:()=>location(pilot),choose,visit,stow,settings,log,clear,focus,software});
  function choose(id,announce=true){
    if(!allowedTool(id,settings.mode,software))return;
    settings.tool=id;hands.stow();
    if(id==='hand' && !hands.held && announce)hands.search();
    if(announce)notice(gear[id][0]+' · '+gear[id][1]);
    readIn=0;
  }
  function stow(){
    settings.tool=null;strip.hidden=true;hands.stow();
    camp.extinguish();
    traces.arrive();
    if(returnPose){place(returnPose);returnPose=null;}
    restore();
  }
  function visit(id){
    const trip=tripFor(id,settings.mode,software,camp.pad);
    const {pose:[x,z,heading,pitch],tool,hint}=trip??sites.shore;
    if(!options.practice && !returnPose)returnPose={mode:'walk',x:pilot.x,y:pilot.y,z:pilot.z,heading:pilot.heading,pitch:pilot.pitch};
    clear();
    traces.arrive();
    if(id==='camp' && camp.approach){
      const p=camp.approach;
      if(!dry(world,p))return notice('The way back to camp is blocked.');
      place({mode:'walk',...p,pitch:-.23,y:world.sampleHeight(p.x,p.z)+1.85});
      choose('camp',false);
      notice('Back at camp · Shift + Enter to rest.');
      return;
    }
    let destination={x,z,heading,y:world.sampleHeight(x,z)};
    if(id==='grove' && tool==='cut' && !world.plantCuts.treeAhead(destination)){
      // Field trees vary with the selected scenery and previously felled
      // trunks. Find another real, reachable trunk in the same grove.
      const trees=world.perchesNear(x,z,28).filter(q=>q.kind==='tree')
        .sort((a,b)=>range(a,destination)-range(b,destination));
      outer:for(const tree of trees)for(let j=0;j<8;j++){
        const p=ahead(tree,-1.57,heading+j*Math.PI/4);
        if(!dry(world,p))continue;
        p.heading=headingTo(p,tree);
        p.y=world.sampleHeight(p.x,p.z);
        if(!world.rockSmash.inReach(p) && world.plantCuts.treeAhead(p)){destination=p;break outer;}
      }
    }
    place({mode:'walk',...destination,pitch,y:destination.y+1.85});
    if(tool==='lamp')time(22);
    else if(tool==='camp')time(17.5);
    else if(tool==='rod')time(6.4);
    else if(sky()?.day<.3)time(10);
    choose(tool,false);
    if(tool==='hand' && !hands.held)hands.search();
    notice(!trip && software?'That trip needs WebGL. Try the low shore instead.':hint,5100);
  }
  function scoop(site){
    if(!settings.tool || settings.mode==='naturalist')return;
    // Q can start a dig with any tool selected. Show the next layer and
    // outlet controls as soon as the first shovel stroke lands.
    if(settings.tool!=='dig')choose('dig',false);
    if(site.layer===3){
      log.record('pool');
      notice('A seep is filling the hole. Enter opens an outlet.');
    }else if(site.layer===2)notice('Clay · Dig once more to reach the seep.');
    else notice('Topsoil · Dig here again for clay.');
    readIn=0;
  }
  function harvest(hit){
    if(!settings.tool || settings.mode==='naturalist' || !hit ||
       (hit.kind==='rock'&&!hit.smashed)||(hit.kind==='tree'&&!hit.felled))return;
    if(!hands.harvest(hit))return;
    if(hit.kind==='rock' || hit.kind==='tree'){
      const kind=hit.kind==='rock'?'crystal':'wood';
      if(hands.held)return notice(names[kind]+' ready · Put down your item in Gear, then choose Hand.',5100);
      choose('hand',false);
      notice(names[kind]+' · Pick it up when it settles.');
    }else notice('Grass fly added to your fishing kit.',2200);
  }
  function beginClimb(){
    if(climb)return;
    const to=ledge(world,pilot);
    if(!to)return notice('Face a low rock within two metres with a flat top.');
    clear();
    const {x,y,z}=pilot;
    climb={from:{x,y,z},to,t:0};
    if(reduced)stepClimb(1);
  }
  function stepClimb(dt){
    if(!climb)return;
    climb.t=Math.min(1,climb.t+dt/.83);
    Object.assign(pilot,climbPose(climb.from,climb.to,climb.t));
    if(climb.t>=1){
      const rise=climb.to.rise;
      pilot.y=world.sampleHeight(pilot.x,pilot.z)+1.85;
      pilot.pitch=-.13;
      climb=null;
      log.record('summit');
      sound.chime(2,true);
      notice('Up '+rise.toFixed(2)+' m · Look around from the top.');
      options.arrive();
    }
  }
  function cancelClimb(){
    if(climb){Object.assign(pilot,climb.from);climb=null;}
  }
  const pose=()=>({x:pilot.x,y:pilot.y-1.85,z:pilot.z,heading:pilot.heading});
  function action(secondary=false){
    if(!settings.tool || climb || !canUse())return;
    const p=pose(),hole=world.digging.nearby(p);
    const key=settings.tool;
    if((key==='dig' || key==='cut') && !options.swingReady())return;
    focus();
    if(secondary){
      if(key==='hand' && hands.held){
        hands.inspect();
        if(hands.inspecting)notice(details[hands.held]+' · [ ] rotate',5500);
      }else if(key==='dig' && hole && world.digging.backfill(p))notice('Hole filled.');
      else if(key==='camp' && camp.near())pack.open();
      else if(key==='kayak')fish();
      return;
    }
    switch(key){
      case 'hand': if(hands.inspecting)hands.turn(Math.PI/3);else hands.action();break;
      case 'track': traces.track();break;
      case 'search': traces.search();break;
      case 'climb': beginClimb();break;
      case 'lamp': camp.toggle();break;
      case 'camp': camp.pitch();break;
      case 'kayak': boat.start();break;
      case 'rod': fish();break;
      case 'cut': cut();break;
      case 'dig':
        if(hole?.layer===3){
          if(world.digging.drain(p)){
            log.record('flow');
            notice(hole.drain?'Outlet open · Watch the water level drop.':'Outlet closed · The seep fills again.');
          }else notice('No downhill outlet here. Try a gentle slope.');
        }else dig();
        break;
    }
    readIn=0;
  }
  // Both lake tools use the same Fish shortcut as the ordinary bank
  // and the boat. Keep the tool's usual Enter and D-pad actions too.
  function fishShortcut(){
    if(strip.hidden || settings.mode!=='sandbox' || !['kayak','rod'].includes(settings.tool))return false;
    action(settings.tool==='kayak');
    return true;
  }
  function controls(pad){
    let primary,secondary;
    switch(settings.tool){
      case 'hand':
        primary=hands.inspecting?'Turn specimen':hands.held?'Throw '+names[hands.held].toLowerCase():
          hands.reachable()?'Pick up '+names[hands.reachable().kind].toLowerCase():'Look for a pebble';
        if(hands.held)secondary=hands.inspecting?'Finish inspecting':'Inspect';
        break;
      case 'track': primary=traces.clue();break;
      case 'search':primary=traces.cacheClue();break;
      case 'climb': primary='Scramble up';break;
      case 'lamp':primary=camp.lamp?'Switch lamp off':'Switch lamp on';break;
      case 'camp':
        primary=camp.label();
        if(camp.near())secondary='Rest';
        break;
      case 'kayak':primary='Launch kayak';if(settings.mode==='sandbox')secondary='Fish';break;
      case 'rod':primary='Fish here';break;
      case 'cut':primary=world.rockSmash.inReach(pose())?'Smash rock':world.plantCuts.treeAhead(pose())?'Chop tree':'Cut plants';break;
      case 'dig':{
        const hole=world.digging.nearby(pose());
        primary=hole?.layer===3?(hole.drain?'Close outlet':'Open outlet')+' · '+Math.round(hole.water*100)+'%':
          hole?.layer===2?'Dig to seep':hole?'Dig into clay':'Dig here';
        if(hole)secondary='Fill in';
        break;
      }
    }
    label(use.firstElementChild,primary);
    const lakeTool=settings.tool==='kayak' || settings.tool==='rod';
    if(lakeTool){
      pad=!!fishing.pad;
      const source=fishing.touch?'touch':'keys';
      if(strip.dataset.lake!==source)strip.dataset.lake=source;
    }else delete strip.dataset.lake;
    const fishKey=fishing.pad?fishing.pad.descend:'E';
    const stick=fishing.pad?.resetCamera;
    const useKey=lakeTool && pad ? (stick==='R stick'?'Click R stick':stick) : pad?'R3':'Enter';
    label(use.lastElementChild,settings.tool==='rod'?fishKey:useKey);
    label(alt.lastElementChild,settings.tool==='kayak'?fishKey:pad?'D-pad ↓':'⇧ Enter');
    label(open.lastElementChild,pad?'D-pad ↑':'U');
    alt.hidden=!secondary;
    if(secondary)label(alt.firstElementChild,secondary);
  }
  // Borrow the existing sightline corridor used by Wildlife Watch. Keep
  // the vegetation roots and grazing history intact in Naturalist mode.
  function sightline(){
    if(!settings.tool || !root.visible || pilot.mode!=='walk' || boat.boat)return;
    let q,body=1.4;
    if(settings.tool==='track'){q=traces.focus;body=2.4;}
    else if(settings.tool==='search')q=traces.box;
    else if(settings.tool==='hand' && !hands.held)q=hands.reachable();
    else if(settings.tool==='dig')q=world.digging.nearby(pose());
    else if(camp.near()){q=camp.pad;body=4.6;}
    else if(settings.tool==='lamp' && camp.lamp){q=ahead(pilot,4.6);body=2.3;}
    if(!q || range(q,pilot)>8)return;
    return {x:q.x,y:world.sampleHeight(q.x,q.z)+.1,z:q.z,heading:pilot.heading,profile:{body}};
  }
  function frame(dt,{exploring,covered,hudVisible,first,showHands,pad,turning}){
    const walk=exploring && pilot.mode==='walk';
    const active=!!settings.tool && walk;
    const visible=active && !covered && !pilot.jump && !climb && hudVisible;
    strip.hidden=!visible;
    root.visible=!!settings.tool && (exploring||!!boat.boat);
    if(!root.visible)return;
    const current=sky();
    camp.frame(dt,walk && showHands && !boat.boat,reduced,current?.day);
    hands.frame(dt,{show:walk && showHands && !boat.boat && !climb && settings.tool==='hand',first,
      reduced,wind:current?.wind,rotating:turning});
    traces.update(dt,current?.rainHere??0,walk && !covered && settings.tool==='track',
      walk && !covered && settings.tool==='search',boat.boat);
    if(visible){
      const busy=(settings.tool==='dig' || settings.tool==='cut') && !options.swingReady();
      if(use.disabled!==busy)use.disabled=alt.disabled=busy;
    }
    if(visible && (readIn-=dt)<=0){
      controls(pad);readIn=.12;
    }
  }
  open.onclick=()=>pack.open();
  use.onclick=()=>action();
  alt.onclick=()=>action(true);
  return {visit,open:pack.open,stow,frame,action,fishShortcut,harvest,scoop,stepClimb,cancelClimb,boat,sightline,
    cameraOptions:()=>settings.tool==='track' && !strip.hidden?traces.cameraOptions():undefined,
    get active(){return !!settings.tool;},
    get naturalist(){return !!settings.tool && settings.mode==='naturalist';},
    get climbing(){return !!climb;},
    get travel(){return !!returnPose;},
    get interactive(){return !strip.hidden;},
    get inspecting(){return hands.inspecting;},
    get rod(){return settings.tool==='rod';},
    get grass(){return hands.grass;},
    diagnostics:()=>({...settings,held:hands.held,inspect:hands.inspecting,grass:hands.grass,
      items:hands.stats(),camp:camp.pad?{...camp.pad}:null,bench:camp.seated,lamp:camp.lamp,trace:traces.stats(),
      boat:boat.boat?{...boat.boat,launch:{...boat.boat.launch}}:null,climbing:!!climb,finds:log.list(),
      hole:(h=>h?{layer:h.layer,water:h.water,drain:!!h.drain}:null)(world.digging.nearby(pose())),
    }),
  };
}
