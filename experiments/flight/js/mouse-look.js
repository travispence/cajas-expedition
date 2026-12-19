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

// Pointer lock is asynchronous. A map or dialog may have opened by the
// time the browser grants it. Only the current click can acquire the view.
export function createMouseLock(canvas, { allowed, changed, unavailable }) {
  const page = canvas.ownerDocument;
  const locked = () => page.pointerLockElement === canvas;
  let pending = null;
  let acquired = false;

  function release() {
    pending = null;
    if (locked()) page.exitPointerLock();
  }
  function failed(request) {
    if (!request || request !== pending) return;
    pending = null;
    if (allowed()) unavailable();
  }
  function request() {
    if (pending || page.pointerLockElement || !allowed()) return;
    const ticket = pending = {};
    try {
      // Some browsers only emit pointerlockerror, others also reject.
      canvas.requestPointerLock()?.catch(() => failed(ticket));
    } catch {
      failed(ticket);
    }
  }
  page.addEventListener('pointerlockerror', () => failed(pending));
  page.addEventListener('pointerlockchange', () => {
    if (locked()) {
      if (!pending || !allowed()) return release();
      pending = null;
      acquired = true;
      changed(true);
    } else if (acquired) {
      acquired = false;
      changed(false);
    }
  });
  return {request, release, get active() {return locked();}, get pending() {return !!pending;}};
}
