// Mulberry32. The sequence and uint32 coercion belong to saved Taller presets.
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

export function rangedRandom(seed) {
  const unit = random(seed);
  return (min, max) => min + unit() * (max - min);
}
