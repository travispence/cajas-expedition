/**
 * Translate a GamepadInput snapshot into Cajas Flight World's existing
 * advancePilot(pilot, input, dt, world) contract. No Three.js dependency.
 * Keep keyboard/touch inputs and all collision handling in the game.
 */
const unit = value => Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
const sum = (a, b) => unit((Number.isFinite(a) ? a : 0) + (Number.isFinite(b) ? b : 0));

// Remote D-pad navigation is handled by the active panel. In the world
// use the same actions as the keyboard, keeping physical keys independent.
export function remoteCode(action,racing){
  switch(action){
    case 'up': return racing?'boost':'KeyW';
    case 'down': return racing?null:'KeyS';
    case 'left': return 'ArrowLeft';
    case 'right': return 'ArrowRight';
    default: return null;
  }
}

export function mergeGamepadInput(mode, keyboard = {}, frame = null) {
  if (frame?.status !== 'ready') return { ...keyboard };
  const move = frame.move ?? { x: 0, y: 0 };
  const look = frame.look ?? { x: 0, y: 0 };
  const actions = frame.actions ?? {};
  if (mode === 'walk') {
    return {
      ...keyboard,
      forward: sum(keyboard.forward, -move.y),
      strafe: sum(keyboard.strafe, move.x),
      turn: sum(keyboard.turn, look.x),
      pitch: sum(keyboard.pitch, -look.y),
      boost: !!keyboard.boost || !!actions.boost,
    };
  }
  if (mode === 'flight') {
    return {
      ...keyboard,
      turn: sum(keyboard.turn, move.x),
      pitch: sum(keyboard.pitch, -move.y),
      lift: sum(keyboard.lift, Number(!!actions.ascend) - Number(!!actions.descend)),
      flap: !!keyboard.flap || !!actions.flap,
      boost: !!keyboard.boost || !!actions.boost,
    };
  }
  return { ...keyboard };
}

/** Radians of free-look this frame. Negative raw Y is stick-up. */
export function gamepadLookDelta(frame, dt, sensitivity = 1) {
  if (frame?.status !== 'ready') return { yaw: 0, pitch: 0 };
  const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
  const rate = Number.isFinite(sensitivity) ? Math.max(0, Math.min(sensitivity, 4)) : 1;
  return {
    yaw: unit(frame.look?.x) * seconds * 1.5 * rate,
    pitch: -unit(frame.look?.y) * seconds * 1.1 * rate,
  };
}
