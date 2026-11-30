import { Vector3 } from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';

export function makeFieldCamera({ camera, renderer, world, pause, resume, hidePlayer, draw, captured, controllerReady }) {
  const $ = (id) => document.getElementById(id);
  let view = null,
    busy = false,
    invoker,
    wasCruising;
  const projected = new Vector3();

  function open(position, subject) {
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
      fov: 56,
      subject,
    };
    $('photo-fov').value = '56';
    $('photo-fov-value').textContent = '56°';
    $('camera-subject').textContent = subject?.name || 'Field camera';
    $('photo-status').textContent = controllerReady?.()
      ? 'Right stick to aim · Bottom button to take photo · Right button to go back'
      : 'Drag or use the arrow keys to frame the landscape.';
    $('field-camera').hidden = false;
    document.body.dataset.photo = 'true';
    $('hud').inert = true;
    hidePlayer(true);
    apply();
    $('photo-shutter').focus({ preventScroll: true });
  }
  function apply() {
    camera.position.copy(view.position);
    camera.rotation.set(view.pitch, -view.heading, 0, 'YXZ');
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function turn(dx, dy) {
    if (!view || busy) return;
    view.heading = wrapAngle(view.heading + dx);
    view.pitch = clamp(view.pitch + dy, -1.42, 1.42);
    apply();
  }
  function zoom(value) {
    if (!view || busy) return;
    view.fov = clamp(Math.round(value), 32, 78);
    $('photo-fov').value = String(view.fov);
    $('photo-fov-value').textContent = view.fov + '°';
    apply();
  }
  function close() {
    if (!view || busy) return;
    view = null;
    $('field-camera').hidden = true;
    delete document.body.dataset.photo;
    $('hud').inert = false;
    hidePlayer(false);
    resume(wasCruising);
    if (invoker?.isConnected && invoker.offsetParent) invoker.focus({ preventScroll: true });
  }
  function framed() {
    const { subject, position } = view;
    if (!subject) return true;
    projected.set(subject.x, subject.y, subject.z).project(camera);
    if (Math.abs(projected.x) > 0.86 || Math.abs(projected.y) > 0.8 || Math.abs(projected.z) >= 1)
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
  async function shutter() {
    if (!view || busy) return;
    if (!framed()) {
      $('photo-status').textContent = 'Bring the open water of Unidas into the frame.';
      return;
    }
    busy = true;
    $('photo-shutter').disabled = true;
    let success = false;
    try {
      apply();
      draw();
      // Copy during the draw. WebGL may clear its default drawing buffer before the next callback.
      const source = renderer.domElement,
        copy = document.createElement('canvas');
      copy.width = source.width;
      copy.height = source.height;
      copy.getContext('2d').drawImage(source, 0, 0);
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
      $('photo-status').textContent = 'The photograph could not be saved. Try the shutter again.';
    } finally {
      busy = false;
      $('photo-shutter').disabled = false;
      if (success) close();
    }
  }
  $('photo-fov').addEventListener('input', (event) => zoom(event.target.valueAsNumber));
  $('photo-back').addEventListener('click', close);
  $('photo-shutter').addEventListener('click', shutter);
  return {
    open,
    close,
    apply,
    turn,
    zoom,
    shutter,
    cancelCruiseResume() { wasCruising = false; },
    get active() {
      return !!view;
    },
    get fov() {
      return view?.fov;
    },
  };
}
