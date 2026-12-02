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
