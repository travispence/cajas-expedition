import { PHOTO_LIMIT, photoCount, savePhoto, encodePhoto } from './photo-storage.js';
import { Vector3 } from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';
import { clockMinutes, conditions } from './weather-field.js';

const BASE_FOV = 56;
const MAX_ZOOM = 12;
const ZOOM_STEP = 1.25;
const BASE_HALF_TANGENT = Math.tan(BASE_FOV * Math.PI / 360);

export function makeFieldCamera({ camera, renderer, world, pause, resume, hidePlayer, draw, identify, captured, sunsetLake, controllerReady, mouseLook, habitat }) {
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
  let countVersion = 0;

  async function refreshCount() {
    if (!view) return;
    const version = ++countVersion;
    try {
      const count = await photoCount();
      if (!view || version !== countVersion) return;
      $('camera-count').textContent = count + '/' + PHOTO_LIMIT;
      if (count === PHOTO_LIMIT) showError('Gallery full. Delete a photo to make room.');
      else if (status.dataset.error !== undefined) showHint();
    } catch {
      if (view && version === countVersion) showError('Allow site storage in this browser to save photos.');
    }
  }

  function showHint() {
    delete status.dataset.error;
    status.textContent = controllerReady?.()
      ? 'Right stick to aim · Shoulders to zoom · Bottom button to shoot'
      : matchMedia('(pointer: coarse)').matches
        ? 'Tap to aim · Drag to pan · Pinch to zoom'
        : mouseLook() ? 'Move mouse to aim · Hold Alt to keep framing · C to shoot'
          : 'Drag to aim · Click to center · C to shoot';
  }

  function open(position, subject, { zoom = 1, requireSubject = false, track, aimAt, label, panorama = false } = {}) {
    if (view || busy) return;
    wasCruising = pause();
    invoker = document.activeElement;
    const anchor = track?.();
    const aim = anchor ?? aimAt ?? subject;
    const direction = aim
      ? new Vector3(aim.x - position.x, aim.y - position.y, aim.z - position.z).normalize()
      : camera.getWorldDirection(new Vector3());
    view = {
      position: position.clone(), track, anchor,
      heading: Math.atan2(direction.x, -direction.z),
      pitch: Math.asin(clamp(direction.y, -1, 1)),
      zoom: clamp(zoom, 1, MAX_ZOOM),
      subject,
      requireSubject,
    };
    $('camera-subject').textContent = label || subject?.name || 'Field camera';
    view.opening = { heading: view.heading, pitch: view.pitch, zoom: view.zoom };
    delete $('camera-notebook').dataset.species;
    $('camera-count').textContent = '';
    showHint();
    void refreshCount();
    overlay.toggleAttribute('data-panorama',panorama);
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
    // Translate with the same live individual. Panning and zooming remain
    // relative to it and the shutter still identifies only visible pixels.
    const next = view.track?.();
    if (next && view.anchor) {
      const p = view.position;
      p.x += next.x - view.anchor.x;
      p.z += next.z - view.anchor.z;
      p.y += next.y - view.anchor.y;
      view.anchor = next;
    }
    camera.position.copy(view.position);
    // Keep clearance local to this frame. A ridge should not permanently
    // raise the camera as the animal returns to open ground.
    if (view.track) camera.position.y = Math.max(camera.position.y,world.sampleHeight(camera.position.x,camera.position.z)+.15);
    camera.rotation.set(view.pitch, -view.heading, 0, 'YXZ');
    // Compensate for the crop so the displayed zoom describes the framed image.
    const fov = Math.atan(BASE_HALF_TANGENT / (view.zoom * view.frame.height)) * 360 / Math.PI;
    if (camera.fov !== fov || camera.projectionMatrix.elements[9] !== 0 || camera.projectionMatrix.elements[8] !== 0) {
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
  function resetFraming() {
    if (!view || busy) return;
    Object.assign(view, view.opening);
    syncZoomControls();
    apply();
  }
  function aimAt(clientX, clientY) {
    if (!view || busy) return;
    const rect = frame.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return;
    const canvas = source.getBoundingClientRect();
    projected.set((clientX - canvas.left) / canvas.width * 2 - 1, 1 - (clientY - canvas.top) / canvas.height * 2, .5);
    projected.unproject(camera).sub(camera.position).normalize();
    view.heading = Math.atan2(projected.x, -projected.z);
    view.pitch = clamp(Math.asin(projected.y), -1.42, 1.42);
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
    overlay.removeAttribute('data-panorama');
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
    const objectiveShot = view.requireSubject && framed();
    busy = true;
    $('photo-shutter').setAttribute('aria-disabled', 'true');
    $('camera-notebook').disabled = $('camera-gallery').disabled = true;
    let savedFileName, proof;
    delete status.dataset.error;
    status.textContent = 'Saving photo…';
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
      const subjects = identify(copy, view.frame);
      const observation=habitat?.(view.frame);
      if(observation?.caption)for(const subject of subjects)subject.habitat=observation.caption;
      if (view.requireSubject && !objectiveShot && !subjects.length) {
        showError('Frame the open water of Unidas or a plant or animal you can recognize.');
        return;
      }
      proof={kind:'photo',ids:subjects.map(s=>s.speciesId),sunsetLake:sunsetLake?.(view.frame)};
      const sky=world.livingSky;
      const weather=sky && {condition:sky.strike && sky.aloft<.88?'Lightning':conditions(sky),minutes:clockMinutes(sky.hour),
        wind:Math.round(sky.wind.speed*3.6)};
      const { blob, thumbnail } = await encodePhoto(copy);
      const takenAt = Date.now();
      const fileName = 'Cajas-' + (view.subject?.name || 'landscape') + '-' +
        new Date(takenAt).toISOString().replace(/[:.]/g, '-') + '.png';
      const count = await savePhoto({
        blob, thumbnail, takenAt, fileName, subjects, zoom: view.zoom,weather, habitat:observation?.caption,
        place: subjects[0]?.place || observation?.place || view.subject?.name || $('location-label').textContent || 'Cajas massif',
      });
      countVersion++;
      $('camera-count').textContent = count + '/' + PHOTO_LIMIT;
      savedFileName = fileName;
      const saved = subjects.length ? subjects.map(s => s.name).join(', ') + ' · Saved to your field notebook.' : 'Photo saved to your gallery.';
      status.textContent = saved + (count === PHOTO_LIMIT ? ' Gallery full.' : '');
      if (subjects.length) $('camera-notebook').dataset.species = subjects[0].speciesId;
    } catch (error) {
      if (error.name === 'GalleryFullError') {
        $('camera-count').textContent = PHOTO_LIMIT + '/' + PHOTO_LIMIT;
        showError('Gallery full. Delete a photo to make room.');
      } else if (error.name === 'QuotaExceededError') {
        showError('Browser storage is full. Free up space or delete a photo and try again.');
      } else {
        showError('Could not save the photo. Check browser storage and try again.');
      }
    } finally {
      busy = false;
      $('photo-shutter').setAttribute('aria-disabled', 'false');
      $('camera-notebook').disabled = $('camera-gallery').disabled = false;
    }
    if (savedFileName) {
      captured(savedFileName, objectiveShot ? view.subject : null, proof);
      if (objectiveShot) close();
    }
  }
  $('photo-reset').addEventListener('click', resetFraming);
  $('photo-gallery').addEventListener('close', refreshCount);
  const tools = overlay.querySelector('.camera-tools');
  new ResizeObserver(() => {
    if (!view) return;
    const bottomSpace = overlay.getBoundingClientRect().bottom - tools.getBoundingClientRect().top;
    overlay.style.setProperty('--camera-clearance', (2 * (bottomSpace + 10)) + 'px');
  }).observe(tools);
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
    panPixels(dx,dy) {
      if (!view) return;
      const scale = 2 * BASE_HALF_TANGENT / (view.frame.height * source.clientHeight);
      if (Number.isFinite(scale)) turn(dx * scale, -dy * scale);
    },
    get capturing() { return busy; },
    zoomBy,
    aimAt,
    resetFraming,
    stepZoom,
    shutter,
    cancelCruiseResume() { wasCruising = false; },
    get active() {
      return !!view;
    },
  };
}
