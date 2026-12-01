import { Vector3 } from '../vendor/three.module.js';

const radius = 35;
const fieldDir = new URL('../data/field/', import.meta.url);
const $ = id => document.getElementById(id);

export function makeFieldPhotos(field, world, pilot, camera, pause) {
  const mote = $('photo-mote'), open = $('field-photo-open'), dialog = $('field-print');
  const image = $('field-print-image'), heading = $('field-print-title');
  const point = new Vector3();
  let gallery = [], index = 0;
  function within(distance) {
    return field.photos.map(photo => ({photo, distance: Math.hypot(photo.x - pilot.x, photo.z - pilot.z)}))
      .filter(site => site.distance <= distance).sort((a, b) => a.distance - b.distance);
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
    pause(); show(); dialog.showModal();
    return true;
  }
  open.addEventListener('click', view);
  for (const [id, step] of [['print-next', 1], ['print-prev', -1]]) {
    $(id).addEventListener('click', () => { index = (index + step + gallery.length) % gallery.length; show(); });
  }
  function update(enabled) {
    mote.hidden = true;
    if (!enabled || pilot.mode === 'orbit') { open.hidden = true; return; }
    const nearby = within(480);
    open.hidden = pilot.mode !== 'walk' || !nearby.length || nearby[0].distance > radius;
    // A single visible glint keeps a group of neighbouring camera positions legible.
    for (const {photo} of nearby) {
      const y = world.sampleHeight(photo.x, photo.z) + 2.7;
      point.set(photo.x, y, photo.z).project(camera);
      if (Math.abs(point.x) > .94 || Math.abs(point.y) > .84 || Math.abs(point.z) > 1) continue;
      let hidden = false;
      for (let j = 1; j <= 15; j++) {
        const t = j / 16, eye = camera.position;
        if (world.sampleHeight(eye.x + (photo.x-eye.x)*t, eye.z + (photo.z-eye.z)*t) > eye.y + (y-eye.y)*t + .35) {
          hidden = true; break;
        }
      }
      if (hidden) continue;
      mote.style.left = (point.x * 50 + 50) + '%';
      mote.style.top = (50 - point.y * 50) + '%';
      mote.hidden = false;
      break;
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
