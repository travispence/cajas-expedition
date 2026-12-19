// Free movement, dragging and pointer lock all use the same CSS-pixel gain.
// Keep the pending motion in pixels so sampling rate never changes the turn.
export function createMouseLook() {
  let x, y, mode, dx = 0, dy = 0;
  function reset() {
    x = y = mode = undefined;
    dx = dy = 0;
  }
  function move(view, event, locked = false) {
    if (view !== mode) {
      reset();
      mode = view;
    }
    if (locked) {
      dx += event.movementX;
      dy += event.movementY;
    } else {
      // Never bridge an interruption, a UI hit, or a trip outside the window.
      if (x !== undefined) {
        dx += event.clientX - x;
        dy += event.clientY - y;
      }
      x = event.clientX;
      y = event.clientY;
    }
  }
  function flush(view, dt, apply, immediate = false) {
    if (view !== mode) return reset();
    if (!dx && !dy) return;
    // Take out single-frame noise without adding a long inertial tail.
    const portion = immediate || Math.abs(dx) + Math.abs(dy) < .25
      ? 1 : 1 - Math.exp(-Math.max(0, dt) / .016);
    const u = dx * portion, v = dy * portion;
    dx -= u;
    dy -= v;
    apply(u,v);
  }
  return {reset, move, flush};
}
