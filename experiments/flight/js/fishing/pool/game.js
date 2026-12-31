import {Vector3} from '../../../vendor/three.module.js';
import {rng} from '../../../vendor/river-morning/habitat.js';
import {FishSim} from '../../../vendor/river-morning/school.js';
import {buildProceduralRod} from '../../../vendor/river-morning/rod.js';
import {Tackle,step} from '../../../vendor/river-morning/tackle.js';
import {clamp} from '../../motion.js';
import {tackle} from '../round.js';
import {LakePool} from './habitat.js';
import {leadRise,leadTrout} from './shoal.js';
import {troutLevels as levels,sizeGrade,feedingAt,fishingWeather} from '../../wilderness/angler.js';

const up = new Vector3(0,1,0);
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const bearing = (x,z) => Math.atan2(x,-z);
const approach = rate => 1-Math.exp(-step*rate);
// The trout that takes the lure determines the challenge, even if
// another fish was originally selected.
const troutLevel = f => sizeGrade(Math.round(f.length*100));
const strikeTime = f => [2.45,1.95,1.55][troutLevel(f)];
const nymphLimit = 1.45;

// Nothing in this module depends on refresh rate, viewport size or a UI
// clock. Fish live throughout the visit, including between consecutive casts.
export class Angling {
  constructor({world,bank,angler,seed=Math.floor(Math.random()*4294967296),reduced=false,school}) {
    this.world = world;
    this.pool = school?.habitat ?? new LakePool(bank,world,angler,seed);
    this.school = school ?? new FishSim(this.pool,{seed,fightDrain:3.15});
    this.feeding=this.school.feeding??=rng(seed ^ 0x3aa5);
    this.school.scouting=false;
    this.school.quiet=reduced;
    this.school.playerSpeed=0;
    this.school.setPlayer({x:0,y:this.pool.height,z:0});
    this.gear = new Tackle();
    this.rod = buildProceduralRod();
    this.reduced = reduced;
    this.events = [];
    this.direction = new Vector3();
    this.state = {
      phase:'aim',time:0,casts:0,cast:null,catches:[],angler,paused:false,held:false,
      kind:null,length:0,precise:false,tension:0,ease:false,reason:null,
      activity:feedingAt(angler,this.pool.lake,this.school.time),checks:0,nibble:0,nymph:null,
      level:null,targetId:-1,rise:-1,steer:0,fishId:-1,follower:-1,warning:'',feedback:'',messageTime:0,
      reelRate:0,pressure:0,recovery:0,gain:0,drive:0,pull:0,wound:0,paid:0,beats:0,
      distance:0,run:null,stamina:1,weight:0,window:0,counter:0,turns:0,lift:0,holdTime:0,releaseLift:1,
    };
    this.remainder=0;
    this.turn=0;
    this.lastTick=0;
    this.dragAt=0;
    this.steering=0;
    this.nudge=0;
    this.twitchAge=Infinity;
    const lead=this.state.activity!=='quiet' && leadRise(this.school);
    if(lead)this.focus(lead);
    else this.openWater();
    this.school.onBite = e => {
      const s=this.state;
      s.fishId=e.fishId;
      const fish=this.school.fish[e.fishId];
      s.level=fish.sp.bottom?'Native':levels[troutLevel(fish)];
      s.window=e.window;
      this.enter('bite');
      this.splash(this.gear.float,.34);
    };
    this.school.onLoose = (_,why) => {
      if(why!=='spat')return this.lost('slack');
      // A missed take doesn't break the line. Leave the same lure out.
      const s=this.state;
      this.enter('wait');
      s.fishId=s.follower=s.targetId=s.rise=-1;
      s.level=null;
      s.window=0;
      s.precise=this.sight=false;
      this.checkAt=this.interval();
      this.say('Missed it. The line is still out.',2.4);
      this.splash(this.gear.float,.28);
    };
    this.pose();
    this.checkReach();
  }

  weather(sky) {
    const {angler,paused}=this.state;
    if(paused)return;
    Object.assign(angler,fishingWeather(angler.place,this.pool.bank.heading,sky));
    this.pool.wind=angler.wind;
  }

  openWater() {
    this.aimAt(0,-18);
  }

  aimAt(x,z) {
    if (!['aim','load'].includes(this.state.phase) || this.state.paused) return;
    if(-z>this.pool.far-.55 || Math.abs(x)>this.pool.width-.36)this.pool.extend(this.world);
    this.aim=this.pool.target(x,z);
    this.state.rise=this.state.targetId=-1;
    this.state.level=null;
  }

  focus(lead) {
    const f=this.school.fish[lead.id],s=this.state;
    this.aim={x:lead.x,z:lead.z};
    s.targetId=f.id;
    s.level=levels[troutLevel(f)];
    s.rise=this.school.time-f.roseAt<=6?f.id:-1;
  }

  targetTrout(f) {
    const s=this.state;
    if(s.paused || s.phase!=='aim')return false;
    const lead=leadTrout(this.school,f,.93,s.angler.lure===1);
    if(!lead)return false;
    this.focus(lead);
    s.feedback='';
    return true;
  }

  // Follow a selected fish until the player nudges the marker. Keep the
  // marker steady on a holding fish even when its head swings in the flow.
  trackTarget() {
    const s=this.state,f=this.school.fish[s.targetId];
    if(!f)return;
    const spinner=s.angler.lure===1;
    const lead=leadTrout(this.school,f,.93,spinner);
    if(!lead)return;
    if(gap(this.aim,lead)>.09)this.focus(lead);
  }

  steer(x) {
    if (!this.state.paused) this.steering=clamp(x,-1,1);
  }

  reelPower(amount) {
    if(this.state.phase==='fight' && this.state.held && !this.state.paused)
      this.power=clamp(amount,.15,1);
  }

  enter(phase) {
    const s=this.state;
    s.phase=phase;
    s.nibble=0;
    s.nymph=null;
    if(phase==='aim')s.cast=null;
    s.time=0;
    s.held=false;
    s.warning='';
    s.feedback='';
    s.messageTime=0;
  }

  say(feedback,time=1.8) {
    this.state.feedback=feedback;
    this.state.messageTime=time;
  }

  pause(on) {
    const s=this.state;
    s.paused=on;
    s.held=false;
    s.drive=this.gear.drive=0;
    this.steering=0;
    if (s.phase==='load') this.enter('aim');
  }

  // A target beyond the rod limit must not promise a guaranteed hit.
  // Keep the chosen aim so changing to a heavier lure can reach it.
  checkReach(){
    const s=this.state,a=s.angler;
    s.limit=null;
    if(Math.hypot(this.aim.x,this.aim.z)<20 && Math.hypot(a.crosswind,a.tailwind)<9)return;
    const shot=this.gear.preview(this.aim,a,0,.55,tackle[a.lure],false);
    if(gap(shot,this.aim)>.35){
      s.limit={x:shot.x,z:shot.z,range:Math.hypot(shot.x,shot.z)};
    }
  }

  adjustCast(x,z,seconds) {
    const s=this.state;
    if(s.phase!=='load' || s.paused || this.placed)return;
    this.loft=clamp(this.loft-z*seconds*.58,.19,.83);
    if(x){
      const a=clamp(bearing(this.aim.x,this.aim.z)+x*seconds*.69,-.65,.65);
      const d=Math.hypot(this.aim.x,this.aim.z);
      this.aimAt(Math.sin(a)*d,-Math.cos(a)*d);
    }
  }

  // Quick flicks and direct water taps aim for the mark. The loaded
  // rod passes through a soft presentation and holds at full power.
  windUp() {
    const s=this.state,{x,z}=this.aim;
    const distance=Math.hypot(x,z);
    const from=.56+.023*clamp(distance-3,0,20);
    const to=from+(s.level==='Trophy'?.37:s.level==='Easy'?.58:.5);
    const sweep=Math.max(1.76,to+.46);
    const t=Math.min(sweep,s.time);
    const quick=this.placed || s.time<=.25;
    const early=quick?0:clamp((from-t)/.39,0,1)*clamp((s.time-.25)/.14,0,1);
    const power=quick?0:clamp((t-to)/(sweep-to),0,1);
    const scale=1-early*.48;
    const target=early?this.pool.target(x*scale,z*scale):this.aim;
    const shot=this.shot=this.gear.preview(target,s.angler,power,this.loft,tackle[s.angler.lure]);
    const range=Math.hypot(shot.x,shot.z);
    if(-shot.z>this.pool.far-.55 || Math.abs(shot.x)>this.pool.width-.36)this.pool.extend(this.world);
    const blocked=!this.pool.openLine(shot.x,shot.z) || shot.path.some(v=>{
      const p=this.pool.bank.point(-v.z,v.x);
      return this.world.sampleHeight(p.x,p.z)-this.pool.level>v.y+.055;
    });
    const limited=!power && !early && gap(shot,target)>.35;
    s.cast={x:shot.x,z:shot.z,range,loft:shot.loft,speed:shot.speed,flight:shot.duration,placed:this.placed,blocked,draw:clamp(s.time/.46,0,1),
      quality:limited?'limited':quick?'quick':early?'short':power?'power':'soft',power,
      from:from/sweep,to:to/sweep,progress:t/sweep};
  }

  press(tap=false,placed=false) {
    const s=this.state;
    if (s.paused) return;
    switch (s.phase) {
      case 'aim':
        this.placed=placed;
        this.loft=.55;
        this.enter('load');
        this.windUp();
        if (tap) this.release();
        break;
      case 'wait':
        // A tap works the lure once. Sustained winding before a take
        // would drag a fly away from the trout that was following it.
        s.held=!tap;
        this.nudge=.16;
        this.twitchAge=0;
        break;
      case 'bite':
        if (!this.school.hook(s.fishId)) return;
        this.school.setLure(null);
        this.enter('fight');
        this.gear.hook();
        this.power=1;
        this.snag=0;
        this.idle=0;
        this.leverage=0;
        this.easeUntil=0;
        this.finalRun=false;
        this.drain=[3.65,3.15,2.57][troutLevel(this.school.fish[s.fishId])];
        s.turns=0;
        s.held=true;
        this.events.push({kind:'hook'});
        break;
      case 'fight':
        if(!s.held)this.power=1;
        s.held=tap?!s.held:true;
        break;
      case 'landed': {
        const f=this.school.fish[s.fishId];
        this.school.release(f.id);
        s.holdTime=s.time;
        s.releaseLift=s.lift;
        this.enter('release');
        if(!s.lift || this.reduced) {
          s.lift=0;
          this.splash(f.pos,.45);
        }
        break;
      }
      case 'miss': this.reset(); break;
    }
  }

  release(cancel=false) {
    const s=this.state;
    s.held=false;
    if (s.paused || s.phase!=='load') return;
    if (cancel) return this.enter('aim');
    this.pose();
    this.windUp();
    this.gear.cast(this.shot);
    this.enter('cast');
    this.events.push({kind:'cast'});
    s.casts++;
    s.reason=null;
  }

  secondary() {
    const s=this.state,a=s.angler;
    if (s.paused) return;
    if (s.phase==='aim') {
      const kit=a.grass?[0,1,3,2]:[0,1,3];
      a.lure=kit[(kit.indexOf(a.lure)+1)%kit.length];
      this.trackTarget();
      this.say(tackle[a.lure].tip,3.2);
    }
    else if (s.phase==='load') this.release(true);
    else if (s.phase==='wait') {
      this.school.setLure(null);
      this.enter('retrieve');
    }
  }

  splash(p,strength) {
    this.events.push({kind:'splash',x:p.x,z:p.z,strength});
  }

  reset() {
    const s=this.state;
    const sightCast=s.targetId!==-1;
    this.school.setLure(null);
    this.enter('aim');
    s.fishId=s.follower=-1;
    s.rise=s.targetId=-1;
    s.level=null;
    s.kind=s.reason=null;
    s.length=s.weight=s.window=0;
    s.precise=false;
    s.checks=0;
    s.pressure=s.reelRate=s.recovery=s.gain=0;
    s.drive=s.pull=s.wound=s.paid=0;
    s.beats=0;
    s.tension=0;
    s.ease=false;
    s.steer=this.steering=0;
    s.run=null;
    s.counter=0;
    s.stamina=1;
    s.distance=0;
    this.gear.tension=0;
    this.gear.strain=0;
    this.gear.dragging=false;
    this.nudge=0;
    this.twitchAge=Infinity;
    if(sightCast)this.openWater();
  }

  lost(reason) {
    const s=this.state;
    s.reason=reason;
    if (s.phase==='fight') this.school.unhook(s.fishId);
    this.enter('miss');
    s.ease=false;
    this.school.setLure(null);
    if(reason!=='bank')this.splash(this.gear.float,.45);
  }

  land(f) {
    const s=this.state;
    if (!this.school.land(f.id)) return;
    this.enter('landed');
    s.holdTime=0;
    s.lift=this.reduced?1:0;
    s.kind=f.sp.id;
    s.length=Math.round(100*f.length);
    s.weight=f.weight;
    s.angler.count++;
    s.catches.push({cast:s.casts,kind:s.kind,length:s.length,id:f.id,range:s.cast.range});
    if (s.catches.length>30) s.catches.shift();
    this.splash(f.pos,.42);
  }

  down() {
    const s=this.state,p=this.gear.float;
    this.enter('wait');
    const soft=s.cast.quality==='soft';
    this.splash(p,soft?.14:s.cast.quality==='quick'?.29:.39);
    let closest=Infinity,spooked=false;
    const radius=tackle[s.angler.lure].splash*(soft?.53:1);
    for (const f of this.school.fish) {
      if(f.sp.bottom)continue;
      const d=gap(p,f.pos);
      closest=Math.min(d,closest);
      if (d<radius*f.sp.caution) {
        this.school.spook(f,p.x,p.z,15);
        this.splash(f.pos,.25);
        spooked=true;
      }
    }
    if(spooked)this.say('Too close! It bolted. Try ahead of its path.',1.35);
    s.precise=!spooked && closest<1.5;
    // A fish can see a careful cast straight away during a rise.
    // A blind cast has to wait for the next feeding pass.
    const target=this.school.fish[s.targetId];
    this.sight=s.precise && s.angler.lure!==3 && (s.activity==='feeding' || target?.state==='rise' ||
      this.school.time-target?.roseAt<=6);
    this.passesWithoutInterest=0;
    this.checkAt=this.sight?0:this.interval();
    this.lastWake=0;
    this.speed=0;
    this.twitchAge=Infinity;
    this.nudge=0;
    this.sink=0;
  }

  interval(){
    const s=this.state,r=this.feeding();
    const seconds=s.activity==='feeding'?2.8+3*r:s.activity==='slow'?9+7*r:4+4.5*r;
    return seconds*(s.precise?.64:1);
  }

  // Probability of an inspection on this pass. This is intentionally
  // separate from which fish is nearby and whether it accepts the lure.
  chance(depth,moving=false) {
    const s=this.state,a=s.angler;
    if(s.activity==='quiet')return 0;
    const active=s.activity==='feeding',shallow=depth<1.65;
    const wind=Math.hypot(a.crosswind,a.tailwind);
    const base=active?.67:s.activity==='slow'?.28:.51;
    const fit=[
      (a.rising?.16:0)+(wind>9?-.16:.04)+(shallow?.04:-.04),
      (moving?.22:0)+(wind>7 || a.rain?.12:0)+(shallow?-.08:.05),
      shallow?.21:depth>4?-.14:.03,
      (a.rising?-.05:.1)+(depth>.9?.09:0),
    ][a.lure];
    return clamp(base+fit+(s.precise?.12:0)+(s.cast?.quality==='soft'?.1:0),.14,.96);
  }

  feedingPass(p) {
    const s=this.state;
    s.checks++;
    this.checkAt=s.time+this.interval();
    if(this.sight && s.checks===1)return true;
    const depth=this.pool.depthAt(p.x,p.z,this.pool.depths);
    const moving=this.twitchAge<3 || this.speed>.16;
    // A long undisturbed drift in feeding water has a better chance
    // of crossing a patrol. Slow and quiet spells keep their own odds.
    const drift=s.activity==='slow'?0:Math.min(.24,this.passesWithoutInterest*.09);
    const interested=this.feeding()<Math.min(.97,this.chance(depth,moving)+drift);
    this.passesWithoutInterest=interested?0:this.passesWithoutInterest+1;
    return interested;
  }

  // Working a spinner is an optional way to attract a fish sooner.
  // The current can still carry an unattended lure into a feeding lane.
  suggestPull(){
    return this.state.angler.lure===1 && this.twitchAge>3.4 && !this.state.angler.rain;
  }

  // A moving spinner draws fish from farther away. A fly can drift into a
  // feeding lie. A soft drop close to a brown can earn a natural take.
  present() {
    const s=this.state,a=s.angler,p=this.gear.float,school=this.school;
    this.twitchAge+=step;
    const spinner=a.lure===1;
    const active=s.phase==='wait';
    const pulling=active && (s.held || this.nudge>0);
    this.nudge=Math.max(0,this.nudge-step);
    this.speed+=(Number(pulling)*(spinner?1.16:.94)-this.speed)*approach(pulling?19:10);
    if (active) {
      const v=this.speed;
      const x=p.x+step*(a.wind*(spinner?.045:.119)+v*(s.steer*.86-p.x*.16));
      const z=p.z+step*(v-.012);
      if (!this.pool.depthAt(x,z) || z>=-this.pool.near-.35) {
        if (pulling || v>.1) {
          school.setLure(null);
          this.enter('retrieve');
          return;
        }
      } else {p.x=x;p.z=z;}
      this.gear.turns+=v*step/.16;
      if (v>.18 && s.time-this.lastWake>.32) {
        this.lastWake=s.time;
        this.events.push({kind:'wake',x:p.x,z:p.z,strength:.16});
      }
      this.sink=spinner ? clamp(this.sink+step*(.32-.53*v),.1,.54) :
        a.lure===3?clamp(this.sink+step*(.38-.32*v),.08,nymphLimit):.058;
    }
    const y=-Math.min(this.sink,this.pool.depthAt(p.x,p.z)-.15);
    // The float can drift off a shelf. Show the same bottom clearance
    // that a feeding preñadilla responds to, even after the initial drop.
    const depth=active && a.lure===3?this.pool.depthAt(p.x,p.z,this.pool.depths):null;
    if(depth!==null)s.nymph=y<=-depth+.25?'bottom':this.sink<nymphLimit?'sinking':'suspended';
    s.nibble=Math.max(0,s.nibble-step/.34);
    p.y=active?.012+.009*Math.sin(s.time*7)-.035*Math.sin(s.nibble*Math.PI):-.115;
    if(active && s.activity==='quiet'){
      if(school.lure)school.setLure(null);
      this.sight=false;
      s.nibble=0;
      s.follower=-1;
      return;
    }
    const follow=school.fish.find(f=>['inspect','take','bite'].includes(f.state));
    const accept=f => {
      if (this.speed>.75 && !spinner) return false;
      return spinner || a.lure===2 || !f.sp.sulks || this.speed<.4;
    };
    school.setLure({x:p.x,y,z:p.z,kind:spinner?'lure':'fly',speed:this.speed,accept,strikeTime});
    if (!active) return;
    if (follow) {
      if(gap(p,follow.pos)>3)return;
      if(s.follower!==follow.id)this.nibbled=false;
      s.follower=follow.id;
      // One small tap as this fish reaches the lure. The hook only sets
      // if the fish commits and pulls the float under.
      if(!this.nibbled && follow.state==='inspect' && follow.lookT>0){
        this.nibbled=true;
        s.nibble=1;
        this.events.push({kind:'nibble',x:p.x,z:p.z,strength:.1});
      }
      if (follow.state==='take') {
        s.feedback='';
        s.held=false;
      }
    } else {
      if (s.follower!==-1) {
        this.say('It turned away. Let the line settle.');
        s.follower=-1;
        this.checkAt=s.time+this.interval();
      }
      if(s.time<this.checkAt)return;
      // A rising trout cannot turn to inspect the fly until its nose
      // dips again. Don't send another fish after a well-placed cast
      // during that sip. Free casts still attract the whole school.
      const selected=school.fish[s.targetId];
      if(s.time<1.2 && selected?.state==='rise' && gap(p,selected.pos)<1.55)return;
      if(!this.feedingPass(p))return;
      let best=null,score=0,cruiser=null,total=0,bottom=null;
      const lure=tackle[a.lure];
      for (const f of school.fish) {
        if (!f.calm || f.lureCooldown>0 || f.spookedUntil>school.time) continue;
        const dx=p.x-f.pos.x,dz=p.z-f.pos.z,d=Math.hypot(dx,dz);
        if(f.sp.bottom){
          if(s.nymph==='bottom' && d<4.6 && depth<=1.65 &&
             this.feeding()<(a.light==='day'?.10:.26))bottom=f;
          continue;
        }
        const front=(Math.sin(f.yaw)*dx+Math.cos(f.yaw)*dz)/Math.max(.01,d);
        const range=(spinner?2.2:a.grass && a.lure===2?2.9:2.35)
          + (this.twitchAge<2 ? 1 : 0) + (a.rising?.42:0) + (spinner && a.rain?.42:0);
        const feeding=school.time-f.roseAt<8 && d<1.5;
        const offered=f.id===s.targetId && d<1.55;
        const affinity=lure[f.sp.id]*(.6+f.hunger);
        const interest=(range-d)*affinity + .23*front + (feeding?1.2:0) + (offered?4:0);
        if (d<range && interest>score) {score=interest;best=f;}
        // Reservoir sampling lets every cruising fish pass the lure,
        // weighted by distance, hunger and species. A close sight cast
        // still has priority over any fish patrolling farther out.
        if(f.home.holds)continue;
        const weight=affinity/(4+d);
        total+=weight;
        if(this.feeding()*total<weight)cruiser=f;
      }
      if(bottom)school.inspect(bottom,gap(p,bottom.pos)/1.55);
      else if(best)school.inspect(best);
      else if(cruiser)school.inspect(cruiser,gap(p,cruiser.pos)/1.55);
    }
  }

  fight() {
    const s=this.state, gear=this.gear, f=this.school.fish[s.fishId];
    // A fish on a long line still has room to run. It tires fastest
    // under close pressure, when the full pull reaches the rod.
    this.school.fightDrain=this.drain/(1+.082*Math.max(0,gear.rope.rest-7));
    const st=this.school.fightState(f.id);
    if (!st) return this.lost('slack');
    if(s.run!==st.phase) {
      this.leverage=0;
      s.counter=st.phase==='run'||st.phase==='sulk' ?
        -Math.sign(Math.abs(st.pull.x)>.19?st.pull.x:f.pos.x) : 0;
    }
    s.run=st.phase;
    s.beats=st.thrashes;
    if(f.fight.cover)s.counter=-1;
    s.stamina=st.stamina;
    if (gear.fight(this.school,st,s.held?this.power:0,s.steer)) return this.lost('snap');
    s.wound=gear.wound;
    s.paid=gear.paid;
    s.drive=gear.drive;
    s.pull=clamp(st.pullForce/18,0,1);
    const cover=this.pool.cover;
    const inReeds=cover && gap(f.pos,cover)<cover.r+.14;
    this.snag=Math.max(0,this.snag+step*(inReeds?(s.steer<-.25?-1:1):-2));
    if (this.snag>1.35) return this.lost('reeds');
    s.tension=gear.tension;
    if(!s.ease && gear.tension>.92){
      this.easeUntil=s.time+.68;
      this.events.push({kind:'drag'});
      this.dragAt=this.school.time+.26;
    }
    // Avoid asking for a fresh squeeze between two kicks of the same
    // roll. A little slack or a real change of direction ends the wait.
    const stillPulling=s.ease && !s.held && !st.airborne && st.phase!=='rest' &&
      gear.windLoad>.92 && gear.tension>.12;
    s.ease=s.time<this.easeUntil || gear.tension>(s.ease?.77:.92) || gear.strain>.42 || stillPulling;
    s.warning=this.snag>.12 || f.fight.cover && gap(f.pos,cover)<1.4?'reeds':
      s.ease?'strain':gear.tension<.12?'loose':'';
    const pressure=s.counter*s.steer;
    // Bigger fish require sustained side pressure. A wavering rod loses
    // the angle progressively, leaving time to correct a thumb movement.
    const turnTime=.29+.15*clamp((f.length-.36)/.2,0,1);
    if(s.counter && (gear.tension>.24 || f.fight.cover)) {
      this.leverage=Math.max(0,this.leverage+step*(pressure>.28?pressure:pressure<-.1?-1.8:-.56));
      if(this.leverage>=turnTime && this.school.turn(f.id,s.counter)) {
        this.say('You turned it!',1.32);
        gear.recovery=1.55;
        this.turnStart=gear.rope.rest;
        this.events.push({kind:'turn'});
        this.splash(f.pos,.33);
        s.turns++;
        s.counter=0;
      }
    }else this.leverage=Math.max(0,this.leverage-step*.58);
    s.reelRate=gear.reelRate;
    s.recovery=gear.recovery;
    // Credit the line actually won back after a turn, including any
    // that the fish managed to take back on the drag.
    s.gain=s.recovery>0?Math.max(0,this.turnStart-gear.rope.rest):0;
    s.pressure=s.counter?clamp(this.leverage/turnTime,0,1):0;
    this.idle=s.held||s.ease?0:this.idle+step;
    if (!s.held && this.idle>4.5 && gear.tension<.2) return this.lost('slack');
    const dist=Math.hypot(f.pos.x,f.pos.z);
    const edgeBlocked=!this.pool.depthAt(f.pos.x*.95,f.pos.z*.95);
    const close=dist<this.pool.near+1.15 || (edgeBlocked && gear.rope.rest<dist-1);
    if (!s.held || st.airborne || !close)return;
    // Short line alone can't land a fresh trophy. Give a strong fish
    // room to dash away from the net and a second chance to turn it.
    const trophy=troutLevel(f)===2;
    const short=gear.rope.rest<1.45;
    if(!this.finalRun && short && st.stamina>.4 && (trophy || f.weight>.83)) {
      this.finalRun=true;
      s.run=null;
      this.school.nextRun(f,true);
      gear.surge=trophy?2.65:1.65;
      this.events.push({kind:'drag'});
      this.dragAt=this.school.time+.3;
      this.splash(f.pos,.48);
      this.say('One more run!',1.1);
    } else if (st.stamina<.36 || (short && !trophy && !gear.surge))this.land(f);
  }

  // Pose the real segmented rod. The reel sits at the camera's lower right.
  // The line starts at the final moving guide, even on a loaded rod.
  pose() {
    const s=this.state,g=this.gear,root=this.rod.root;
    const ready=s.phase==='aim' || s.phase==='load',flying=s.phase==='cast';
    const focus=ready || flying?this.aim:g.float;
    const pull=s.phase==='fight';
    if (!pull) g.bend*=.94;
    // Load the wrist and let the flexible tip follow through. Keeping
    // the release bearing as the float leaves the guide avoids a snap
    // toward the reel during the first few centimetres of flight.
    const flight=flying?s.time:0;
    const t=s.phase==='load'?clamp(s.time/.46,0,1):flying?s.cast.draw:0;
    const draw=t*t*(3-2*t)*Math.exp(-flight*13);
    const drive=flying?Math.sin(Math.min(1,flight/.25)*Math.PI):0;
    const rebound=flying?Math.sin(flight*26)*Math.exp(-flight*7):0;
    const motion=this.reduced?0:1;
    const fighting=pull && this.school.fightState(s.fishId);
    const twitch=fighting?motion*fighting.pull.x*s.pull:0;
    const crank=pull?motion*s.drive*Math.sin(this.rod.crankAngle):0;
    const yaw=bearing(focus.x,focus.z)*.50+.19+s.steer*(pull?.53:.37)+motion*(.084*draw-.055*drive)+twitch*.068;
    const bob=motion*Math.sin(this.school.time*1.72)*.01;
    const angle=.085+bob+motion*(.277*draw-.174*drive-.05*rebound)
      + (pull?.08+.14*g.bend+.07*s.pressure-.024*s.pull:0);
    const x=.26+s.steer*.095+motion*(.034*draw-.036*drive);
    root.position.set(x+.009*twitch,this.pool.height-.278+motion*(.054*draw-.028*drive)+.004*crank,
      -.50+motion*(.079*draw-.085*drive)-.004*crank);
    this.direction.set(Math.sin(yaw)*Math.cos(angle),Math.sin(angle),-Math.cos(yaw)*Math.cos(angle));
    root.quaternion.setFromUnitVectors(up,this.direction);
    const toward=this.direction.set(focus.x-x,-root.position.y,focus.z+.50);
    if (root.parent) toward.transformDirection(root.parent.matrixWorld);
    this.rod.setBend(g.bend+motion*(.095*draw+.17*drive-.16*rebound),toward);
    // A geared retrieve takes up 1.12 m per hand revolution. During
    // payout the spool runs against the drag with the crank disengaged.
    this.rod.crank(motion*Math.max(0,g.turns-this.turn)/7);
    this.turn=g.turns;
    this.rod.getTip(g.tip);
    if (root.parent) root.parent.worldToLocal(g.tip);
    if (ready) {
      g.float.copy(g.tip);
      g.float.y-=.21;
      g.rope.reset(g.tip.x,g.tip.y,g.tip.z,g.float.x,g.float.y,g.float.z);
    }
  }

  advance(seconds) {
    const s=this.state, g=this.gear, school=this.school;
    if (s.paused) return;
    const activity=feedingAt(s.angler,this.pool.lake,school.time);
    school.feedingQuiet=activity==='quiet';
    if(s.activity==='quiet' && activity!=='quiet' && s.phase==='wait'){
      s.activity=activity;
      this.checkAt=s.time+this.interval();
    }
    s.activity=activity;
    if (s.phase==='landed') {
      s.time+=seconds;
      s.lift=Math.min(1,s.lift+seconds/.54);
      school.update(seconds);
      school.outbox.length=0;
      return;
    }
    if(s.phase==='aim' || s.phase==='load')this.trackTarget();
    this.remainder+=Math.min(.15,seconds);
    g.rope.sampleWater(this.pool);
    while (this.remainder>=step-1e-10) {
      this.remainder-=step;
      s.time+=step;
      if(s.phase==='load' && !this.placed && s.time>=.25 && s.time-step<.25)this.events.push({kind:'draw'});
      if(s.phase==='release' && s.lift>0) {
        s.lift=Math.max(0,s.lift-step/.54);
        if(!s.lift)this.splash(school.fish[s.fishId].pos,.45);
      }
      if (s.messageTime>0 && (s.messageTime-=step)<=0) s.feedback='';
      s.steer+=(this.steering-s.steer)*approach(7);
      this.pose();
      if(s.phase==='cast'){
        const wet=g.flight();
        const p=this.pool.bank.point(-g.float.z,g.float.x);
        const ground=this.world.sampleHeight(p.x,p.z)-this.pool.level;
        if(ground>g.float.y+.055 || wet && s.cast.blocked)this.lost('bank');
        else if(wet)this.down();
      }
      if (s.phase==='wait'||s.phase==='bite') this.present();
      school.update(step);
      if (s.phase==='fight') this.fight();
      if (['cast','wait','bite','fight'].includes(s.phase)) {
        s.distance=Math.hypot(g.float.x,g.float.z);
        if (s.phase!=='fight') g.rope.rest=g.tip.distanceTo(g.float)*1.04;
        g.line();
        if (Math.abs(g.turns-this.lastTick)>.91) {
          if(!g.dragging)this.events.push({kind:'click',force:.52+.46*clamp(g.tension,0,1)});
          this.lastTick=g.turns;
        }
        if (s.phase==='fight' && g.dragging && school.time>this.dragAt) {
          this.events.push({kind:'drag'});
          this.dragAt=school.time+.35;
        }
      }
      if (s.phase==='retrieve' && s.time>.32 || s.phase==='miss' && s.time>1.85 ||
          s.phase==='release' && s.time>1.42) this.reset();
      if (s.phase==='landed') break;
    }
    if(s.phase==='load')this.windUp();
    else if(s.phase==='aim')this.checkReach();
    for (const e of school.outbox) if (e.kind!=='trail') this.events.push(e);
    school.outbox.length=0;
  }
}
