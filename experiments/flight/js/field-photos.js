import { Vector3 } from '../vendor/three.module.js';
import { bearing } from './expedition-route.js';
import { wrapAngle } from './motion.js';

const radius = 35;
const clueRadius = 120;
const glintRadius = 480;
const fieldDir = new URL('../data/field/', import.meta.url);
const $ = id => document.getElementById(id);

export function makeFieldPhotos(field, world, pilot, camera, pause) {
  const mote = $('photo-mote'), open = $('field-photo-open'), dialog = $('field-print');
  const clue = $('field-photo-clue'), arrow = $('field-photo-bearing'), distanceText = $('field-photo-distance');
  const image = $('field-print-image'), heading = $('field-print-title');
  const point = new Vector3();
  let gallery = [], index = 0;
  function within(distance) {
    const nearby = [];
    for (const photo of field.photos) {
      const separation = Math.hypot(photo.x - pilot.x, photo.z - pilot.z);
      if (separation <= distance) nearby.push({photo, distance: separation});
    }
    return nearby.sort((a, b) => a.distance - b.distance);
  }
  function show() {
    const photo = gallery[index].photo;
    image.alt = photo.alt; image.src = new URL(photo.file, fieldDir).href;
    heading.textContent = photo.title;
    $('field-print-credit').textContent = 'Photograph by ' + photo.credit;
    $('print-position').textContent = gallery.length > 1 ? (index + 1) + ' / ' + gallery.length : '';
    for (const id of ['print-next', 'print-prev']) $(id).hidden = gallery.length < 2;
  }
  function view() {
    if (open.hidden || pilot.mode !== 'walk' || dialog.open) return false;
    gallery = within(radius);
    if (!gallery.length) return false;
    index = 0;
    pause();
    show();
    open.focus({ preventScroll: true });
    dialog.showModal();
    return true;
  }
  open.addEventListener('click', view);
  for (const [id, step] of [['print-next', 1], ['print-prev', -1]]) {
    $(id).addEventListener('click', () => { index = (index + step + gallery.length) % gallery.length; show(); });
  }
  function canSee(photo) {
    const y = world.sampleHeight(photo.x, photo.z) + 2.7;
    point.set(photo.x, y, photo.z).project(camera);
    if (Math.abs(point.x) > .94 || Math.abs(point.y) > .84 || Math.abs(point.z) > 1) return false;
    const eye = camera.position;
    for (let j = 1; j <= 15; j++) {
      const t = j / 16;
      if (world.sampleHeight(eye.x + (photo.x-eye.x)*t, eye.z + (photo.z-eye.z)*t) > eye.y + (y-eye.y)*t + .35) {
        return false;
      }
    }
    return true;
  }
  function update(enabled) {
    const walking = pilot.mode === 'walk';
    const nearby = enabled && pilot.mode !== 'orbit' ? within(glintRadius) : [];
    const nearest = nearby[0];
    const walkTarget = walking && nearest?.distance <= clueRadius;
    const inReach = walkTarget && nearest.distance <= radius;
    // At walking range, point at the same site that opens first in the print viewer.
    const visible = walkTarget ? canSee(nearest.photo) : nearby.some(({photo}) => canSee(photo));
    open.hidden = !inReach && !dialog.open;
    mote.hidden = !visible;
    clue.hidden = !walkTarget || inReach || visible;
    if (visible) {
      mote.style.left = (point.x * 50 + 50) + '%';
      mote.style.top = (50 - point.y * 50) + '%';
    }
    if (!clue.hidden) {
      const angle = wrapAngle(bearing(pilot, nearest.photo) - pilot.heading);
      const sector = Math.round(angle / (Math.PI / 4));
      const direction = ['ahead', 'ahead right', 'right', 'behind right', 'behind', 'behind left', 'left', 'ahead left'][(sector + 8) % 8];
      arrow.style.transform = `rotate(${sector * 45}deg)`;
      const label = `Field photograph · ${Math.round(nearest.distance / 5) * 5} m ${direction}`;
      if (distanceText.textContent !== label) distanceText.textContent = label;
    }
  }
  return { update, view };
}

export function drawFieldMap(ctx, field, world) {
  const x = value => (.5 + value / world.width) * ctx.canvas.width;
  const y = value => (.5 + value / world.depth) * ctx.canvas.height;
  ctx.save();
  ctx.beginPath();
  for (const line of field.channels) {
    line.forEach(([px,pz],i) => i ? ctx.lineTo(x(px),y(pz)) : ctx.moveTo(x(px),y(pz)));
  }
  ctx.strokeStyle = '#709f9a'; ctx.lineWidth = .65; ctx.stroke();
  ctx.strokeStyle = '#79b8b7'; ctx.lineWidth = 1.35;
  ctx.beginPath();
  for (const {line} of field.rivers) {
    line.forEach(([px, pz], i) => i ? ctx.lineTo(x(px), y(pz)) : ctx.moveTo(x(px), y(pz)));
  }
  ctx.stroke();
  ctx.fillStyle = '#fff3bd'; ctx.strokeStyle = '#39422c'; ctx.lineWidth = 1;
  for (const photo of field.photos) {
    ctx.beginPath(); ctx.arc(x(photo.x), y(photo.z), 2.8, 0, 2*Math.PI); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
