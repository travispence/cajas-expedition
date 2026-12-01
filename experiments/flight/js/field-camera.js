import { Vector3 } from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';

const BASE_FOV = 56;
const MAX_ZOOM = 12;
const ZOOM_STEP = 1.25;
const BASE_HALF_TANGENT = Math.tan(BASE_FOV * Math.PI / 360);

export function makeFieldCamera({ camera, renderer, world, pause, resume, hidePlayer, draw, captured, controllerReady }) {
  const $ = (id) => document.getElementById(id);
  const overlay = $('field-camera');
  const frame = $('photo-frame');
  const slider = $('photo-zoom');
  const zoomIn = $('photo-zoom-in');
  const zoomOut = $('photo-zoom-out');
  const presets = [...overlay.querySelectorAll('[data-photo-zoom]')];
  const status = $('photo-status');
  const source = renderer.domElement;
  let view = null,
    busy = false,
    invoker,
    wasCruising;
  const projected = new Vector3();

  function open(position, subject, { zoom = 1, requireSubject = false } = {}) {
    if (view || busy) return;
    wasCruising = pause();
    invoker = document.activeElement;
    const direction = subject
      ? new Vector3(subject.x - position.x, subject.y - position.y, subject.z - position.z).normalize()
      : camera.getWorldDirection(new Vector3());
    view = {
      position: position.clone(),
      heading: Math.atan2(direction.x, -direction.z),
      pitch: Math.asin(clamp(direction.y, -1, 1)),
      zoom: clamp(zoom, 1, MAX_ZOOM),
      subject,
      requireSubject,
    };
    $('camera-subject').textContent = subject?.name || 'Field camera';
    delete status.dataset.error;
    status.textContent = controllerReady?.()
      ? 'Right stick to aim · Shoulders to zoom'
      : matchMedia('(pointer: coarse)').matches
        ? 'Drag to aim · Pinch to zoom'
        : 'Drag to aim · Scroll or press + / − to zoom';
    overlay.hidden = false;
    document.body.dataset.photo = 'true';
    $('hud').inert = true;
    hidePlayer(true);
    updateFrame();
    syncZoomControls();
    $('photo-shutter').focus({ preventScroll: true });
  }
  function frameBounds() {
    const photo = frame.getBoundingClientRect();
    const canvas = source.getBoundingClientRect();
    return {
      x: (photo.left - canvas.left) / canvas.width,
      y: (photo.top - canvas.top) / canvas.height,
      width: photo.width / canvas.width,
      height: photo.height / canvas.height,
    };
  }
  function updateFrame() {
    if (!view) return;
    view.frame = frameBounds();
    apply();
  }
  function apply() {
    camera.position.copy(view.position);
    camera.rotation.set(view.pitch, -view.heading, 0, 'YXZ');
    // Compensate for the crop so the displayed zoom describes the framed image.
    const fov = Math.atan(BASE_HALF_TANGENT / (view.zoom * view.frame.height)) * 360 / Math.PI;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }
  function turn(dx, dy) {
    if (!view || busy) return;
    view.heading = wrapAngle(view.heading + dx / view.zoom);
    view.pitch = clamp(view.pitch + dy / view.zoom, -1.42, 1.42);
    apply();
  }
  function syncZoomControls() {
    const { zoom } = view;
    const label = String(Math.round(zoom * 10) / 10);
    slider.value = String(Math.round(100 * Math.log(zoom) / Math.log(MAX_ZOOM)));
    slider.setAttribute('aria-valuetext', label + (label === '1' ? ' time' : ' times'));
    $('photo-zoom-value').textContent = label + '×';
    zoomOut.setAttribute('aria-disabled', String(zoom === 1));
    zoomIn.setAttribute('aria-disabled', String(zoom === MAX_ZOOM));
    for (const preset of presets) {
      preset.setAttribute('aria-pressed', String(Number(preset.dataset.photoZoom) === Number(label)));
    }
  }
  function setZoom(zoom) {
    if (!view || busy) return;
    view.zoom = clamp(zoom, 1, MAX_ZOOM);
    syncZoomControls();
    apply();
  }
  function zoomBy(factor) {
    if (view) setZoom(view.zoom * factor);
  }
  function stepZoom(direction) {
    zoomBy(ZOOM_STEP ** direction);
  }
  function close() {
    if (!view || busy) return;
    view = null;
    overlay.hidden = true;
    delete document.body.dataset.photo;
    $('hud').inert = false;
    hidePlayer(false);
    resume(wasCruising);
    if (invoker?.isConnected && invoker.offsetParent) invoker.focus({ preventScroll: true });
  }
  function framed() {
    const { subject, position } = view;
    if (!subject || !view.requireSubject) return true;
    projected.set(subject.x, subject.y, subject.z).project(camera);
    if (Math.abs(projected.x) > view.frame.width * 0.86 || Math.abs(projected.y) > view.frame.height * 0.8 || Math.abs(projected.z) >= 1)
      return false;
    const steps = Math.ceil(Math.hypot(subject.x - position.x, subject.z - position.z) / 3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (
        world.sampleHeight(
          position.x + (subject.x - position.x) * t,
          position.z + (subject.z - position.z) * t,
        ) >
        position.y + (subject.y - position.y) * t + 0.1
      )
        return false;
    }
    return true;
  }
  function showError(message) {
    status.dataset.error = '';
    status.textContent = message;
  }
  async function shutter() {
    if (!view || busy) return;
    updateFrame();
    if (!framed()) {
      showError('Bring the open water of Unidas into the frame.');
      return;
    }
    busy = true;
    $('photo-shutter').disabled = true;
    let success = false;
    try {
      draw();
      // Copy during the draw. WebGL may clear its default drawing buffer before the next callback.
      const { x, y, width, height } = view.frame;
      const left = Math.round(x * source.width);
      const top = Math.round(y * source.height);
      const copy = document.createElement('canvas');
      copy.width = Math.round((x + width) * source.width) - left;
      copy.height = Math.round((y + height) * source.height) - top;
      copy.getContext('2d').drawImage(source, left, top, copy.width, copy.height, 0, 0, copy.width, copy.height);
      const blob = await new Promise((resolve) => copy.toBlob(resolve, 'image/png'));
      if (!blob?.size) throw new Error('Empty image');
      const fileName =
        'Cajas-' +
        (view.subject?.name || 'landscape') +
        '-' +
        new Date().toISOString().replace(/[:.]/g, '-') +
        '.png';
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      captured(fileName, view.subject);
      success = true;
    } catch {
      showError('The photograph could not be saved. Try the shutter again.');
    } finally {
      busy = false;
      $('photo-shutter').disabled = false;
      if (success) close();
    }
  }
  new ResizeObserver(updateFrame).observe(frame);
  slider.addEventListener('input', () => setZoom(MAX_ZOOM ** (slider.valueAsNumber / 100)));
  zoomOut.addEventListener('click', () => stepZoom(-1));
  zoomIn.addEventListener('click', () => stepZoom(1));
  for (const preset of presets) {
    preset.addEventListener('click', () => setZoom(Number(preset.dataset.photoZoom)));
  }
  $('photo-back').addEventListener('click', close);
  $('photo-shutter').addEventListener('click', shutter);
  return {
    open,
    close,
    apply,
    turn,
    zoomBy,
    stepZoom,
    shutter,
    cancelCruiseResume() { wasCruising = false; },
    get active() {
      return !!view;
    },
  };
}
