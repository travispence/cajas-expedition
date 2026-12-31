// Short controller pulses for the camera, journal and fishing. Everything they say
// is also on screen, so a pad without motors misses nothing.
const patterns = {
  lock: [[0, 35, .12, .4]],
  mark: [[0, 45, .25, .35]],
  shutter: [[0, 55, .55, .75], [95, 45, .3, .2]],
  star: [[0, 40, .1, .5]],
  find: [[0, 110, .6, .6], [170, 190, .85, .9]],
  best: [[0, 60, .3, .6], [110, 110, .5, .8]],
  miss: [[0, 90, .35, 0]],
  tick: [[0, 16, 0, .22]],
  bite: [[0, 85, .34, .75]],
};

export function makeHaptics({ index, enabled, getGamepads = () => navigator.getGamepads?.() ?? [], later = setTimeout } = {}) {
  let count = 0, reel = null;
  function pulse([, duration, strongMagnitude, weakMagnitude]) {
    try {
      const pad = Array.from(getGamepads()).find(pad => pad?.index === index());
      const motor = pad?.vibrationActuator ?? pad?.hapticActuators?.[0];
      if (!motor) return;
      const response=motor.playEffect
        ? motor.playEffect('dual-rumble', {startDelay:0,duration,strongMagnitude,weakMagnitude})
        : motor.pulse?.(Math.max(strongMagnitude,weakMagnitude),duration);
      Promise.resolve(response).catch(() => {});
      return motor;
    } catch { /* A pad can unplug between frames. */ }
  }

  function stopLine(){
    if(!reel)return;
    const {motor}=reel;
    reel=null;
    if(!motor)return;
    try {
      const stop=motor.reset?motor.reset():motor.pulse?.(0,0);
      Promise.resolve(stop).catch(()=>{});
    } catch { /* Unplugging a controller may invalidate its actuator. */ }
  }

  // There is only one effect slot on most pads. Sample the simulation
  // clock and the two directions of spool travel, never enqueue a train
  // of setTimeout callbacks. Hard loads can interrupt the light ratchet.
  function line(s){
    if(!s || s.phase!=='fight' || s.paused || !enabled())return stopLine();
    const id=index();
    if(!Number.isInteger(id))return stopLine();
    const {time,wound,paid,turns,pull}=s;
    const load=Math.min(1,s.tension||0);
    const fresh=!reel || reel.id!==id || time<reel.time;
    if(fresh){
      stopLine();
      reel={id,time,wound,paid,turns,ease:false,until:0,warning:0,beats:0};
    }
    const turn=turns>reel.turns;
    const peak=s.ease && (!reel.ease || s.held && load>.95 && time>=reel.warning);
    const beat=s.beats>reel.beats;
    reel.beats=s.beats??0;
    reel.time=time;
    reel.ease=!!s.ease;
    reel.turns=turns;
    let effect,quiet=.14;
    if(peak){
      effect=[0,154,.56+.31*pull,.19];
      reel.warning=time+.46;
      quiet=.22;
    }else if(turn){
      effect=[0,92,.26+.18*pull,.68];
      quiet=.21;
    }else if(fresh && time<.23){
      effect=[0,78,.28+.22*pull,.56];
      quiet=.17;
    }else if(time<reel.until)return;
    else if(beat){
      effect=[0,65,.19+.36*pull,.38+.14*load];
    }else if(s.reelRate<0 && paid-reel.paid>=.12){
      effect=[0,76,.19+.31*pull,.12];
      quiet=.19;
    }else if(s.held && !s.ease && s.reelRate>0 && wound-reel.wound>=.30){
      // The short, high motor follows the crank. The slower motor
      // carries the weight transmitted back through a loaded rod.
      effect=[0,Math.round(21+17*load),.025+.16*load*pull,.14+.13*load+.042*Math.min(4,s.reelRate)];
    }else return;
    reel.wound=wound;
    reel.paid=paid;
    reel.until=time+quiet;
    reel.motor=pulse(effect);
    if(reel.motor)count++;
  }
  return {
    line,
    play(name) {
      const steps = patterns[name];
      if (!steps || !enabled() || !Number.isInteger(index())) return false;
      count++;
      for (const step of steps) {
        if (step[0]) later(() => { if (enabled()) pulse(step); }, step[0]);
        else pulse(step);
      }
      return true;
    },
    get count() { return count; },
  };
}
