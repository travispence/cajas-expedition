// Limit the actual framebuffer area as well as DPR on Retina and large displays.
export const autoLevels = [
  { detail: 'low', pixels: 420000, ratio: .80 },
  { detail: 'low', pixels: 820000, ratio: 1 },
  { detail: 'medium', pixels: 1400000, ratio: 1.25 },
  { detail: 'high', pixels: 2100000, ratio: 1.6 },
];

// Resolve overrides after each automatic change. A fixed layer never
// changes the pixel budget or resets the automatic controller's history.
export function sceneryQuality(detail,preferences={}) {
  const level=value=>value==='high' || value==='low' ? value : detail;
  return {
    vegetation:preferences.vegetationDetail==='balanced'?'medium':
      ['ultra','photo'].includes(preferences.vegetationDetail)?'high':level(preferences.vegetationDetail),
    water:level(preferences.waterDetail),
    shadows:level(preferences.shadowDetail)!=='low',
  };
}

// Keep Auto steady on 30 fps capped screens (Low Power Mode, TVs, battery saver).
// Only sustained sub-26 fps drops step down, while acute stalls drop immediately.
export function createAutoQuality({ androidTv = false } = {}) {
  const initial = androidTv ? 1 : 2;
  const maxLevel = androidTv ? 2 : autoLevels.length - 1;
  let mode = 'auto', level = initial;
  let recoverySeconds = 0, slowSeconds = 0, fastSeconds = 0;
  let simpleOverlays = androidTv;

  function select(value) {
    mode = value;
    level = initial;
    recoverySeconds = slowSeconds = fastSeconds = 0;
    simpleOverlays = androidTv || value === 'low';
    return state();
  }

  function state() {
    const entry = mode === 'low' ? autoLevels[1] : autoLevels[level];
    return {
      mode,
      level,
      detail: mode === 'auto' ? autoLevels[level].detail : mode,
      pixels: entry.pixels,
      ratio: entry.ratio,
      simpleOverlays,
    };
  }

  function sample(fps, seconds) {
    if (!Number.isFinite(fps) || !Number.isFinite(seconds) || seconds <= 0) {
      return { ...state(), levelChanged: false, detailChanged: false, overlaysChanged: false };
    }
    const prevLevel = level, prevDetail = state().detail, prevOverlays = simpleOverlays;
    slowSeconds = fps < 26 ? slowSeconds + seconds : 0;
    if (slowSeconds >= 2.3 || fps < 18) simpleOverlays = true;
    if (mode === 'auto') {
      recoverySeconds = Math.max(0, recoverySeconds - seconds);
      let next = level;
      if ((slowSeconds >= 2.3 || fps < 16) && level > 0) {
        next = fps < 16 ? 0 : level - 1;
        slowSeconds = 0;
        recoverySeconds = 35;
      }
      fastSeconds = fps >= 54 ? fastSeconds + seconds : 0;
      if (fastSeconds >= 12) {
        if (!androidTv) simpleOverlays = false;
        if (!recoverySeconds && level < maxLevel) next++;
      }
      if (next !== level) {
        level = next;
        fastSeconds = 0;
      }
    } else if (!androidTv && mode !== 'low') {
      fastSeconds = fps >= 54 ? fastSeconds + seconds : 0;
      if (fastSeconds >= 12) simpleOverlays = false;
    }
    const nextState = state();
    return {
      ...nextState,
      // Halfway through the sustained rise, the field camera can start
      // preparing the high-detail pass without changing the current image.
      prepareHigh: mode === 'auto' && level < maxLevel && autoLevels[level+1].detail === 'high'
        && !recoverySeconds && fastSeconds >= 6,
      levelChanged: level !== prevLevel,
      detailChanged: nextState.detail !== prevDetail,
      overlaysChanged: simpleOverlays !== prevOverlays,
    };
  }

  function pause() {
    slowSeconds = fastSeconds = 0;
  }

  return { select, sample, pause, state };
}
