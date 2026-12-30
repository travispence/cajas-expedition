import {Vector3} from '../../../vendor/three.module.js';
import {FishSim} from '../../../vendor/river-morning/school.js';
import {buildProceduralRod} from '../../../vendor/river-morning/rod.js';
import {Tackle,step} from '../../../vendor/river-morning/tackle.js';
import {clamp} from '../../motion.js';
import {LakePool} from './habitat.js';
import {leadRise} from './shoal.js';

const up = new Vector3(0,1,0);
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const bearing = (x,z) => Math.atan2(x,-z);
const approach = rate => 1-Math.exp(-step*rate);

// Nothing in this module depends on refresh rate, viewport size or a UI
// clock. Fish live throughout the visit, including between consecutive casts.
export class Angling {
  constructor({world,bank,angler,seed=Math.floor(Math.random()*4294967296),reduced=false,school}) {
    this.pool = school?.habitat ?? new LakePool(bank,world,angler,seed);
    this.school = school ?? new FishSim(this.pool,{seed,fightDrain:3.15});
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
      phase:'aim',time:0,casts:0,catches:[],angler,paused:false,held:false,
      kind:null,length:0,precise:false,tension:0,ease:false,reason:null,
      steer:0,fishId:-1,follower:-1,warning:'',feedback:'',messageTime:0,
      distance:0,run:null,stamina:1,weight:0,window:0,counter:0,turns:0,lift:0,
    };
    this.remainder=0;
    this.turn=0;
    this.lastTick=0;
    this.dragAt=0;
    this.steering=0;
    this.nudge=0;
    this.twitchAge=Infinity;
    const lead=leadRise(this.school);
    this.aimAt(lead?.x??-.76,lead?.z??(-bank.mid+2.14));
    this.state.rise=lead?.id??-1;
    this.school.onBite = e => {
      const s=this.state;
      s.fishId=e.fishId;
      s.window=e.window;
      this.enter('bite');
      this.splash(this.gear.float,.34);
    };
    this.school.onLoose = (_,why) => this.lost(why==='spat'?'late':'slack');
    this.pose();
  }

  aimAt(x,z) {
    if (!['aim','load'].includes(this.state.phase) || this.state.paused) return;
    this.aim=this.pool.target(x,z);
    this.state.rise=-1;
  }

  steer(x) {
    if (!this.state.paused) this.steering=clamp(x,-1,1);
  }

  enter(phase) {
    const s=this.state;
    s.phase=phase;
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
    this.steering=0;
    if (s.phase==='load') this.enter('aim');
  }

  press(tap=false) {
    const s=this.state;
    if (s.paused) return;
    switch (s.phase) {
      case 'aim':
        this.enter('load');
        if (tap) this.release();
        break;
      case 'wait':
        s.held=tap?!s.held:true;
        if (s.held) {
          this.nudge=.16;
          this.twitchAge=0;
        }
        break;
      case 'bite':
        if (!this.school.hook(s.fishId)) return;
        this.school.setLure(null);
        this.enter('fight');
        this.gear.hook();
        this.snag=0;
        this.idle=0;
        this.leverage=0;
        this.easeUntil=0;
        this.finalRun=false;
        s.turns=0;
        s.held=true;
        this.events.push({kind:'hook'});
        break;
      case 'fight':
        s.held=tap?!s.held:true;
        break;
      case 'landed': {
        const f=this.school.fish[s.fishId];
        this.school.release(f.id);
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
    this.gear.cast(this.aim);
    this.enter('cast');
    this.events.push({kind:'cast'});
    s.casts++;
    s.reason=null;
  }

  secondary() {
    const s=this.state,a=s.angler;
    if (s.paused) return;
    if (s.phase==='aim') a.lure=(a.lure+1)%(a.grass?3:2);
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
    this.school.setLure(null);
    this.enter('aim');
    s.fishId=s.follower=-1;
    s.rise=-1;
    s.kind=s.reason=null;
    s.length=s.weight=s.window=0;
    s.precise=false;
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
  }

  lost(reason) {
    const s=this.state;
    s.reason=reason;
    if (s.phase==='fight') this.school.unhook(s.fishId);
    this.enter('miss');
    s.ease=false;
    this.school.setLure(null);
    this.splash(this.gear.float,.45);
  }

  land(f) {
    const s=this.state;
    if (!this.school.land(f.id)) return;
    this.enter('landed');
    s.lift=this.reduced?1:0;
    s.kind=f.sp.id;
    s.length=Math.round(100*f.length);
    s.weight=f.weight;
    s.angler.count++;
    s.catches.push({cast:s.casts,kind:s.kind,length:s.length,id:f.id});
    if (s.catches.length>30) s.catches.shift();
    this.splash(f.pos,.42);
  }

  down() {
    const s=this.state,p=this.gear.float;
    this.enter('wait');
    this.splash(p,.29);
    let closest=Infinity,spooked=false;
    const radius=[.32,.58,.22][s.angler.lure];
    for (const f of this.school.fish) {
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
    this.lastWake=0;
    this.speed=0;
    this.twitchAge=Infinity;
    this.nudge=0;
    this.sink=0;
  }

  // A moving spinner draws fish from farther away. A fly can drift into a
  // feeding lie. A brown follows a dry fly but needs a twitch and a pause.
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
      this.sink=spinner ? clamp(this.sink+step*(.32-.53*v),.1,.54) : .058;
    }
    const y=-Math.min(this.sink,this.pool.depthAt(p.x,p.z)-.15);
    p.y=active?.012+.009*Math.sin(s.time*7):-.115;
    const follow=school.fish.find(f=>['inspect','take','bite'].includes(f.state));
    const accept=f => {
      if (this.speed>.75 && !spinner) return false;
      if (a.lure===2) return true;
      if (spinner) return this.twitchAge<3.4 || a.rain;
      // A brown already taking insects will also take a well-placed dry fly.
      return !f.sp.sulks || (this.speed<.4 && (this.twitchAge<3.4 || school.time-f.roseAt<10));
    };
    school.setLure({x:p.x,y,z:p.z,kind:spinner?'lure':'fly',speed:this.speed,accept});
    if (!active) return;
    if (follow) {
      s.follower=follow.id;
      if (follow.state==='take') {
        s.feedback='';
        s.held=false;
      }
    } else {
      if (s.follower!==-1) {
        this.say(spinner?'It turned away. Give the spinner a short pull.':'It turned away. Twitch the fly, then pause.');
        s.follower=-1;
      }
      let best=null,score=0;
      for (const f of school.fish) {
        if (!f.calm || f.lureCooldown>0 || f.spookedUntil>school.time) continue;
        const dx=p.x-f.pos.x,dz=p.z-f.pos.z,d=Math.hypot(dx,dz);
        const front=(Math.sin(f.yaw)*dx+Math.cos(f.yaw)*dz)/Math.max(.01,d);
        const range=(spinner?2.2:a.grass && a.lure===2?2.9:2.35)
          + (this.twitchAge<2 ? 1 : 0) + (a.rising?.42:0) + (spinner && a.rain?.42:0);
        const feeding=school.time-f.roseAt<8 && d<1.5;
        const interest=(range-d)*(.85+f.sp.boldness*.4)*f.hunger + .23*front + (feeding?1.2:0);
        if (d<range && interest>score) {score=interest;best=f;}
      }
      if (best) school.inspect(best);
    }
  }

  fight() {
    const s=this.state, gear=this.gear, f=this.school.fish[s.fishId];
    const st=this.school.fightState(f.id);
    if (!st) return this.lost('slack');
    if(s.run!==st.phase) {
      this.leverage=0;
      s.counter=st.phase==='run'||st.phase==='sulk' ?
        -Math.sign(Math.abs(st.pull.x)>.19?st.pull.x:f.pos.x) : 0;
    }
    s.run=st.phase;
    if(f.fight.cover)s.counter=-1;
    s.stamina=st.stamina;
    if (gear.fight(this.school,st,s.held,s.steer)) return this.lost('snap');
    const cover=this.pool.cover;
    const inReeds=cover && gap(f.pos,cover)<cover.r+.14;
    this.snag=Math.max(0,this.snag+step*(inReeds?(s.steer<-.25?-1:1):-2));
    if (this.snag>1.35) return this.lost('reeds');
    s.tension=gear.tension;
    if(!s.ease && gear.tension>.95){
      this.easeUntil=s.time+.48;
      this.events.push({kind:'drag'});
      this.dragAt=this.school.time+.26;
    }
    s.ease=s.time<this.easeUntil || gear.tension>(s.ease?.64:.95) || gear.strain>.55;
    s.warning=this.snag>.12 || f.fight.cover && gap(f.pos,cover)<1.4?'reeds':
      s.ease?'strain':gear.tension<.12?'loose':'';
    const pressure=s.counter*s.steer;
    if(s.counter && (gear.tension>.24 || f.fight.cover)) {
      this.leverage=Math.max(0,this.leverage+step*(pressure>.3?pressure:-2));
      if(this.leverage>.32 && this.school.turn(f.id,s.counter)) {
        this.say('Turned the fish! Reel now.',1.32);
        this.splash(f.pos,.33);
        s.turns++;
        this.easeUntil=0;
        s.counter=0;
      }
    }
    this.idle=s.held||s.ease?0:this.idle+step;
    if (!s.held && this.idle>4.5 && gear.tension<.2) return this.lost('slack');
    const dist=Math.hypot(f.pos.x,f.pos.z);
    const edgeBlocked=!this.pool.depthAt(f.pos.x*.95,f.pos.z*.95);
    const close=dist<this.pool.near+1.15 || (edgeBlocked && gear.rope.rest<dist-1);
    if (s.held && !st.airborne && close && (st.stamina<.36 || gear.rope.rest<1.45)) {
      // A strong fish brought in fast can still strip line at the net.
      // A slower fight can tire it out before it gets this close.
      if(!this.finalRun && st.stamina>.42 && f.weight>.72) {
        this.finalRun=true;
        s.run=null;
        this.school.nextRun(f,true);
        gear.rope.rest+=1.65;
        this.events.push({kind:'drag'});
        this.splash(f.pos,.48);
        s.feedback='';
      } else this.land(f);
    }
  }

  // Pose the real segmented rod. The reel sits at the camera's lower right.
  // The line starts at the final moving guide, even on a loaded rod.
  pose() {
    const s=this.state,g=this.gear,root=this.rod.root;
    const focus=['aim','load'].includes(s.phase)?this.aim:g.float;
    const pull=s.phase==='fight';
    if (!pull) g.bend*=.94;
    const yaw=bearing(focus.x,focus.z)*.5+.19+s.steer*(pull?.61:.37);
    const cock=s.phase==='load'?clamp(s.time*3,0,1):0;
    const whip=s.phase==='cast'?Math.sin(Math.min(1,s.time*3.6)*Math.PI):0;
    const bob=this.reduced?0:Math.sin(this.school.time*1.72)*.01;
    const angle=.085+bob+(this.reduced?0:cock*.14-whip*.18)
      + (pull?.09+.16*g.bend:0);
    const x=.26+s.steer*.095;
    root.position.set(x,this.pool.height-.278,-.50);
    this.direction.set(Math.sin(yaw)*Math.cos(angle),Math.sin(angle),-Math.cos(yaw)*Math.cos(angle));
    root.quaternion.setFromUnitVectors(up,this.direction);
    const toward=this.direction.set(focus.x-x,-root.position.y,focus.z+.50);
    if (root.parent) toward.transformDirection(root.parent.matrixWorld);
    this.rod.setBend(g.bend+(this.reduced?0:.16*whip),toward);
    this.rod.crank(g.turns-this.turn);
    this.turn=g.turns;
    this.rod.getTip(g.tip);
    if (root.parent) root.parent.worldToLocal(g.tip);
    if (s.phase==='aim'||s.phase==='load') {
      g.float.copy(g.tip);
      g.float.y-=.21;
      g.rope.reset(g.tip.x,g.tip.y,g.tip.z,g.float.x,g.float.y,g.float.z);
    }
  }

  advance(seconds) {
    const s=this.state, g=this.gear, school=this.school;
    if (s.paused) return;
    if (s.phase==='landed') {
      s.time+=seconds;
      s.lift=Math.min(1,s.lift+seconds/.38);
      school.update(seconds);
      school.outbox.length=0;
      return;
    }
    this.remainder+=Math.min(.15,seconds);
    g.rope.sampleWater(this.pool);
    while (this.remainder>=step-1e-10) {
      this.remainder-=step;
      s.time+=step;
      if(s.phase==='release' && s.lift>0) {
        s.lift=Math.max(0,s.lift-step/.31);
        if(!s.lift)this.splash(school.fish[s.fishId].pos,.45);
      }
      if (s.messageTime>0 && (s.messageTime-=step)<=0) s.feedback='';
      s.steer+=(this.steering-s.steer)*approach(7);
      this.pose();
      if (s.phase==='cast' && g.flight()) this.down();
      if (s.phase==='wait'||s.phase==='bite') this.present();
      school.update(step);
      if (s.phase==='fight') this.fight();
      if (['cast','wait','bite','fight'].includes(s.phase)) {
        s.distance=Math.hypot(g.float.x,g.float.z);
        if (s.phase!=='fight') g.rope.rest=g.tip.distanceTo(g.float)*1.04;
        g.line();
        if (Math.abs(g.turns-this.lastTick)>.91) {
          this.events.push({kind:'click'});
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
    for (const e of school.outbox) if (e.kind!=='trail') this.events.push(e);
    school.outbox.length=0;
  }
}
