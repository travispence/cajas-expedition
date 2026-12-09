// Switch Pro full input report layout and fallback stick calibration:
// https://chromium.googlesource.com/chromium/src/+/HEAD/device/gamepad/nintendo_controller.cc
const filter = { vendorId: 0x057e, productId: 0x2009 };
const preference = 'cajas-switch-pro-direct-v1';
// A direct device has no browser Gamepad.index. Keep it outside browser slots
// so a gamepaddisconnected event from the duplicate cannot stop the USB input.
export const DIRECT_SLOT = 0x10000;

function stick(data, offset) {
  const middle = data.getUint8(offset + 1);
  const x = (data.getUint8(offset) | ((middle & 15) << 8)) - 2050;
  const y = ((middle >> 4) | (data.getUint8(offset + 2) << 4)) - 2050;
  if (Math.hypot(x, y) <= 160) return [0, 0];
  const scale = value => Math.max(-1, Math.min(1, value / 1500));
  return [scale(x), scale(-y)];
}

export function decodeSwitchReport(reportId, data) {
  // WebHID supplies the report ID separately. Ignore acknowledgements, padding
  // and motion sensors. Only complete Nintendo full input reports drive controls.
  if (reportId !== 0x30 || (data?.byteLength !== 63 && data?.byteLength !== 48)) return null;
  const right = data.getUint8(2), shared = data.getUint8(3), left = data.getUint8(4);
  const bit = (byte, position) => (byte >> position) & 1;
  return {
    id: 'Nintendo Switch Pro Controller · direct USB', index: DIRECT_SLOT, mapping: 'standard', connected: true,
    axes: [...stick(data, 5), ...stick(data, 8)],
    buttons: [
      bit(right, 2), bit(right, 3), bit(right, 0), bit(right, 1), // B, A, Y, X
      bit(left, 6), bit(right, 6), bit(left, 7), bit(right, 7),   // L, R, ZL, ZR
      bit(shared, 0), bit(shared, 1), bit(shared, 3), bit(shared, 2),
      bit(left, 1), bit(left, 0), bit(left, 3), bit(left, 2),
      bit(shared, 4), bit(shared, 5),
    ],
  };
}

// Both the game and the tester select exactly one input source. Permission to a
// named HID device is requested only by clicking the button on this origin.
export function bindControllerSource(button, detail) {
  if (location.origin === 'https://appassets.androidplatform.net') {
    let pad = null, pendingPresses = [];
    window.cajasTvController = next => {
      if (!next || next.index !== pad?.index) pendingPresses = [];
      if (next && pad?.index === next.index) {
        next.buttons.forEach((value, index) => {
          if (value >= .5 && pad.buttons[index] < .5) pendingPresses[index] = true;
        });
      }
      pad = next;
    };
    return () => {
      if (!pad) return [];
      // A quick tap can begin and end between two rendered frames.
      const buttons = pad.buttons.map((value, index) => pendingPresses[index] ? 1 : value);
      pendingPresses = [];
      return [{ ...pad, buttons }];
    };
  }
  const browserPads = navigator.getGamepads?.bind(navigator);
  const hid = navigator.hid;
  if (!hid?.requestDevice) return browserPads;
  button.hidden = false;
  let direct = false, device = null, sample = null, receivedAt = 0, generation = 0;

  function describe(message) {
    if (detail.textContent === message && detail.hidden === !message) return;
    detail.textContent = message;
    detail.hidden = !message;
  }
  function useDirect(value) {
    direct = value;
    button.textContent = direct ? 'Use browser input' : 'Use direct USB input';
  }
  function remember(value) {
    try {
      if (value) localStorage.setItem(preference, '1');
      else localStorage.removeItem(preference);
    } catch { /* The current page still works without storage. */ }
  }
  function receive(event) {
    if (event.device !== device) return;
    const next = decodeSwitchReport(event.reportId, event.data);
    if (next) { sample = next; receivedAt = performance.now(); }
  }
  function detach() {
    ++generation;
    sample = null;
    if (!device) return;
    device.removeEventListener('inputreport', receive);
    if (device.opened) device.close().catch(() => {});
    device = null;
  }
  async function connect(choose) {
    const attempt = ++generation;
    button.disabled = true;
    try {
      const devices = choose ? await hid.requestDevice({ filters: [filter] }) : await hid.getDevices();
      if (attempt !== generation) return;
      const next = devices.find(d => d.vendorId === filter.vendorId && d.productId === filter.productId);
      if (!next) {
        describe(direct ? 'Reconnect the Pro Controller by USB, or use browser input.' : '');
        return;
      }
      device = next;
      device.addEventListener('inputreport', receive);
      if (!next.opened) await next.open();
      if (attempt !== generation) {
        if (device !== next && next.opened) await next.close().catch(() => {});
        return;
      }
      useDirect(true);
      remember(true);
      describe('Waiting for controller reports. If the sticks stay disconnected, reconnect the USB cable.');
    } catch (error) {
      if (attempt !== generation) return;
      detach();
      button.disabled = false;
      if (error.name !== 'NotFoundError') describe('Could not open the Pro Controller. Reconnect its USB cable and try again.');
    } finally {
      if (attempt === generation) button.disabled = false;
    }
  }
  function restore() {
    detach();
    button.disabled = false;
    try { useDirect(localStorage.getItem(preference) === '1'); } catch { useDirect(direct); }
    if (direct) { describe('Looking for your USB controller…'); void connect(false); }
    else describe('');
  }
  button.addEventListener('click', () => {
    if (direct) {
      detach();
      useDirect(false);
      remember(false);
      describe('');
    } else void connect(true);
  });
  hid.addEventListener('disconnect', event => {
    if (event.device !== device) return;
    detach();
    button.disabled = false;
    describe('USB controller disconnected. Reconnect it to resume.');
  });
  hid.addEventListener('connect', event => {
    if (direct && !device && event.device.vendorId === filter.vendorId && event.device.productId === filter.productId) void connect(false);
  });
  window.addEventListener('pagehide', detach);
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => { if (event.key === preference) restore(); });
  restore();
  return () => {
    if (!direct) return browserPads?.() ?? [];
    if (!sample) return [];
    // Full reports normally arrive continuously, even with untouched controls.
    if (performance.now() - receivedAt > 350) {
      sample = null;
      describe('USB input stopped. Reconnect the cable or use browser input.');
      return [];
    }
    describe('Reading directly from the Pro Controller.');
    return [sample];
  };
}
