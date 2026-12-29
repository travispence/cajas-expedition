import { PHOTO_LIMIT, deletePhoto, listPhotos } from './photo-storage.js';
import { focusPanelControl } from './panel-navigation.js';
import { fillPadHints } from './pad-labels.js';
import { clampStars, starText } from './photo-score.js';

const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function makePhotoGallery(openEntry, { pad = () => null } = {}) {
  const $ = id => document.getElementById(id);
  const dialog = $('photo-gallery');
  const confirm = $('gallery-confirm');
  const grid = $('gallery-grid');
  const detail = $('gallery-detail');
  const status = $('gallery-status');
  let photos = [], index = -1, loadVersion = 0;
  let previewUrl;
  const thumbnails = [];

  function releaseImages() {
    for (const url of thumbnails) URL.revokeObjectURL(url);
    thumbnails.length = 0;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    $('gallery-image').removeAttribute('src');
  }

  function syncPad() {
    const keys = dialog.open && pad();
    fillPadHints($('gallery-pad'), !keys ? null : index < 0
      ? [[[keys.flap], 'Open'], [['R stick'], 'Scroll'], [[keys.back], 'Close']]
      : [[[keys.descend, keys.ascend], 'Previous / next'], [[keys.flap], 'Select'], [[keys.back], 'All photos']]);
  }
  // Shoulders turn through the photographs. Back leaves one level at a time.
  function control(pressed) {
    if (index < 0) return false;
    if (pressed.ascend || pressed.descend) {
      showPhoto(index + (pressed.ascend ? 1 : -1));
      return true;
    }
    if (!pressed.back) return false;
    const id = photos[index].id;
    showGrid(id);
    focusPanelControl(dialog, grid.querySelector('[data-id="' + id + '"]'));
    return true;
  }

  function showGrid(focusId) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    $('gallery-image').removeAttribute('src');
    index = -1;
    detail.hidden = true;
    grid.hidden = false;
    syncPad();
    $('gallery-count').textContent = photos.length + ' of ' + PHOTO_LIMIT + ' photos · This browser';
    status.textContent = photos.length === 0 ? 'Your gallery is empty. Take a photo with the field camera.' :
      photos.length === PHOTO_LIMIT ? 'Gallery full. Open a photo to delete it and make room.' : '';
    if (focusId != null) (grid.querySelector('[data-id="' + focusId + '"]') || grid.querySelector('button') || $('gallery-close')).focus();
  }

  function showPhoto(next, focus = false) {
    const photo = photos[next];
    if (!photo) return;
    index = next;
    grid.hidden = true;
    detail.hidden = false;
    syncPad();
    status.textContent = '';
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(photo.blob);
    const image = $('gallery-image');
    image.alt = 'Expedition photograph · ' + photo.place;
    image.src = previewUrl;
    $('gallery-place').textContent = photo.place;
    const subjects=$('gallery-subjects');
    subjects.replaceChildren();
    for (const subject of photo.subjects??[]) {
      const button=document.createElement('button');
      button.type='button';
      button.textContent=subject.name;
      if (subject.stars) {
        const stars=document.createElement('span');
        stars.className='gallery-stars';stars.textContent=starText(clampStars(subject.stars));
        button.append(' ',stars);
      }
      button.setAttribute('aria-label','View '+subject.name+' in the field journal');
      button.setAttribute('aria-haspopup','dialog');
      button.onclick=()=>openEntry(subject.speciesId,photo.id);
      subjects.append(button);
    }
    const caption = $('gallery-date');
    const zoom = photo.zoom.toLocaleString(undefined, {maximumFractionDigits: 1}) + '× zoom';
    caption.textContent = dateLabel.format(photo.takenAt);
    if (photo.weather) {
      const { condition, minutes, wind } = photo.weather;
      const hour = String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
      const conditions = document.createElement('span');
      conditions.className = 'gallery-weather';
      conditions.textContent = condition + ' at ' + hour + ' in game';
      caption.append(conditions, 'SW ' + wind + ' km/h · ' + zoom);
    } else caption.append(' · ' + zoom);
    if(photo.habitat){
      const note=document.createElement('span');
      note.className='gallery-habitat';
      note.textContent=photo.habitat;
      caption.append(note);
    }
    $('gallery-position').textContent = (index + 1) + ' / ' + photos.length;
    $('gallery-previous').disabled = index === 0;
    $('gallery-next').disabled = index === photos.length - 1;
    if (focus) $('gallery-all').focus();
  }

  async function refresh(focusId) {
    const version = ++loadVersion;
    try {
      const rows = await listPhotos();
      if (!dialog.open || version !== loadVersion) return;
      releaseImages();
      photos = rows;
      grid.replaceChildren(...rows.map((photo, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.id = photo.id;
        const image = document.createElement('img');
        const url = URL.createObjectURL(photo.thumbnail);
        thumbnails.push(url);
        image.src = url;
        image.alt = '';
        image.loading = 'lazy';
        const name = document.createElement('strong');
        name.textContent = photo.place;
        const date = document.createElement('time');
        date.dateTime = new Date(photo.takenAt).toISOString();
        date.textContent = dateLabel.format(photo.takenAt);
        button.append(image, name, date);
        button.addEventListener('click', () => showPhoto(i, true));
        return button;
      }));
      showGrid(focusId);
    } catch {
      if (dialog.open && version === loadVersion) status.textContent = 'Gallery storage is unavailable. Allow site storage in this browser and reopen the gallery.';
    }
  }

  function open() {
    if (dialog.open) return;
    detail.hidden = true;
    grid.hidden = false;
    $('gallery-count').textContent = 'This browser';
    status.textContent = 'Loading photos…';
    dialog.showModal();
    void refresh();
  }

  $('gallery-all').addEventListener('click', () => showGrid(photos[index]?.id));
  $('gallery-previous').addEventListener('click', () => showPhoto(index - 1));
  $('gallery-next').addEventListener('click', () => showPhoto(index + 1));
  dialog.addEventListener('keydown', event => {
    if (index < 0 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    showPhoto(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  $('gallery-delete').addEventListener('click', () => confirm.showModal());
  confirm.addEventListener('close', async () => {
    const remove = confirm.returnValue === 'delete';
    confirm.returnValue = '';
    if (!remove || index < 0) return;
    const id = photos[index].id;
    const nextId = photos[index + 1]?.id ?? photos[index - 1]?.id ?? id;
    try {
      await deletePhoto(id);
      if (dialog.open) await refresh(nextId);
    } catch {
      if (dialog.open) status.textContent = 'Could not delete this photo. Try again.';
    }
  });
  dialog.addEventListener('close', () => {
    loadVersion++;
    releaseImages();
    photos = [];
    $('gallery-subjects').replaceChildren();
    index = -1;
    grid.replaceChildren();
  });
  return { open, control, syncPad };
}
