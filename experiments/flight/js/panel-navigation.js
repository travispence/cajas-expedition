const controlSelector = 'button, a[href], input:not([type="hidden"]), select, textarea, summary';
const directions = {
  left: ['right', 'left', 'top', 'bottom', -1],
  right: ['left', 'right', 'top', 'bottom', 1],
  up: ['bottom', 'top', 'left', 'right', -1],
  down: ['top', 'bottom', 'left', 'right', 1],
};

export function directionalControl(current, choices, direction) {
  const [near, far, low, high, sign] = directions[direction];
  let closest = null, closestScore = Infinity, closestOffset = Infinity, aligned = false;
  for (const choice of choices) {
    if (choice === current) continue;
    const gap = sign * (choice[near] - current[far]);
    if (gap < -1) continue;
    const overlap = choice[high] > current[low] && choice[low] < current[high];
    if (aligned && !overlap) continue;
    const offset = Math.abs(choice[low] + choice[high] - current[low] - current[high]) / 2;
    const score = Math.max(0, gap) + (overlap ? 0 : 2 * offset);
    if ((overlap && !aligned) || score < closestScore || (score === closestScore && offset < closestOffset)) {
      closest = choice;
      closestScore = score;
      closestOffset = offset;
      aligned = overlap;
    }
  }
  return closest;
}

function visibleControls(panel) {
  return [...panel.querySelectorAll(controlSelector)].filter(control => {
    if (control.matches(':disabled, [aria-disabled="true"]') || control.closest('[inert], [hidden]')) return false;
    const disclosure = control.closest('details:not([open])');
    if (disclosure && control.closest('summary') !== disclosure.firstElementChild) return false;
    if (control.checkVisibility && !control.checkVisibility({ visibilityProperty: true })) return false;
    return control.getClientRects().length > 0;
  });
}

function focusControl(control) {
  if (!control) return;
  control.focus({ preventScroll: true });
  if (!control.hasAttribute('data-pad-focus')) {
    control.setAttribute('data-pad-focus', '');
    control.addEventListener('blur', () => control.removeAttribute('data-pad-focus'), { once: true });
  }
  control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function focusPanelControl(panel, preferred) {
  const controls = visibleControls(panel);
  focusControl(controls.includes(preferred) ? preferred : controls.find(control => control.autofocus) ?? controls[0]);
}

function adjustValue(control, step) {
  if (control.tagName === 'SELECT') {
    let index = control.selectedIndex + step;
    while (index >= 0 && index < control.options.length) {
      const option = control.options[index];
      if (!option.disabled && !option.hidden && !option.closest('optgroup:disabled, optgroup[hidden]')) break;
      index += step;
    }
    if (index < 0 || index >= control.options.length) return true;
    control.selectedIndex = index;
  } else if (control.matches('input[type="range"]')) {
    const value = control.value;
    if (step > 0) control.stepUp();
    else control.stepDown();
    if (control.value === value) return true;
  } else return false;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function controlRect(control) {
  // Custom checkboxes and radios show focus beside the input.
  const surface = control.matches('.toggle-row input, .input-method input') ? control.nextElementSibling : control;
  const { left, right, top, bottom } = (surface ?? control).getBoundingClientRect();
  return { control, left, right, top, bottom };
}

export function navigatePanel(panel, pressed, activate = pressed.flap) {
  const direction = Object.keys(directions).find(key => pressed[key]);
  if (!direction && !activate) return;
  const controls = visibleControls(panel);
  const active = panel.ownerDocument.activeElement;
  const current = controls.includes(active) ? active : controls.find(control => control.autofocus) ?? controls[0];
  if (!current) return;
  // A heading can hold focus after a page turn. Continue from there.
  if (direction && active !== current && active !== panel && panel.contains(active) && active.getClientRects().length) {
    const nearest = directionalControl(controlRect(active), controls.map(controlRect), direction)?.control;
    if (nearest) { focusControl(nearest); return; }
  }
  if (!direction) {
    focusControl(current);
    current.click();
    return;
  }
  const step = direction === 'right' ? 1 : direction === 'left' ? -1 : 0;
  if (active === current && step && adjustValue(current, step)) {
    focusControl(current);
    return;
  }
  const next = active === current
    ? directionalControl(controlRect(current), controls.filter(control => control !== current).map(controlRect), direction)?.control
    : current;
  if (next) focusControl(next);
  else if (!step) panel.scrollBy(0, panel.clientHeight * (direction === 'down' ? .5 : -.5));
}

// Menus read the D-pad or the left stick, and repeat while either is held.
// Other buttons pass through untouched, so confirming never repeats.
export function createMenuPad({ delay = .36, interval = .095 } = {}) {
  const names = Object.keys(directions);
  let held = null, wait = 0;
  function wanted({ actions, move = { x: 0, y: 0 } }) {
    const key = names.find(name => actions[name]);
    if (key) return key;
    const { x, y } = move, reach = Math.max(Math.abs(x), Math.abs(y));
    if (reach < (held ? .38 : .58)) return null;
    // Near a diagonal keep going the same way instead of flickering.
    const across = Math.abs(x) > Math.abs(y) * (held === 'left' || held === 'right' ? .75 : 1.3);
    return across ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
  }
  return {
    read(pad, dt) {
      const direction = wanted(pad);
      const pressed = { ...pad.pressed };
      if (direction !== held) {
        held = direction;
        wait = delay;
        if (direction) for (const name of names) pressed[name] = name === direction;
      } else if (direction) {
        wait -= dt;
        if (wait <= 0) { wait = interval; pressed[direction] = true; }
      }
      return pressed;
    },
    reset() { held = null; wait = 0; },
  };
}

// Scroll whichever part of the panel actually overflows.
export function scrollPanel(panel, amount) {
  if (!amount) return;
  const overflows = el => el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(el).overflowY);
  let target = panel.ownerDocument.activeElement;
  while (target && target !== panel && !(panel.contains(target) && overflows(target))) target = target.parentElement;
  target ??= panel;
  if (target.tagName === 'TEXTAREA' || !overflows(target)) target = overflows(panel) ? panel : [...panel.querySelectorAll('*')].find(overflows);
  target?.scrollBy({ top: amount, behavior: 'instant' });
}
