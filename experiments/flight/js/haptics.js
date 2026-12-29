// Short controller pulses for the camera and journal. Everything they say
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
};

export function makeHaptics({ index, enabled, getGamepads = () => navigator.getGamepads?.() ?? [], later = setTimeout } = {}) {
  let count = 0;
  function pulse([, duration, strongMagnitude, weakMagnitude]) {
    try {
      const motor = Array.from(getGamepads()).find(pad => pad?.index === index())?.vibrationActuator;
      if (!motor?.playEffect) return;
      Promise.resolve(motor.playEffect('dual-rumble', { startDelay: 0, duration, strongMagnitude, weakMagnitude })).catch(() => {});
    } catch { /* A pad can unplug between frames. */ }
  }
  return {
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
