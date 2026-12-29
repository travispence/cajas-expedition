import { clampStars, pageStars } from './photo-score.js';

export const PHOTO_LIMIT = 500;
const database = 'cajas-expedition-photos';
const photos = 'photos';
const pages = 'wildlife-pages';

function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(photos)) db.createObjectStore(photos, { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains(pages)) db.createObjectStore(pages, { keyPath: 'id' });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transaction(stores, mode, run) {
  const db = await connect();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const request = run(tx);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || new Error('Storage operation was interrupted.'));
    });
  } finally {
    db.close();
  }
}

export function photoCount() {
  return transaction(photos, 'readonly', tx => tx.objectStore(photos).count());
}

// Only read the most recent thumbnail for the gallery shortcut.
export async function lastThumbnail() {
  const cursor=await transaction(photos,'readonly',tx=>tx.objectStore(photos).openCursor(null,'prev'));
  return cursor?.value?.thumbnail;
}

export function listPhotos() {
  return transaction(photos, 'readonly', tx => tx.objectStore(photos).getAll()).then(rows => rows.reverse());
}

export function deletePhoto(id) {
  return transaction(photos, 'readwrite', tx => tx.objectStore(photos).delete(id));
}

// Ratings for the viewfinder, without reading a blob into the page.
export async function notebookStars() {
  const stars = new Map();
  await transaction(pages, 'readonly', tx => {
    const cursor = tx.objectStore(pages).openCursor();
    cursor.onsuccess = () => {
      if (!cursor.result) return;
      stars.set(cursor.result.key, pageStars(cursor.result.value));
      cursor.result.continue();
    };
    return cursor;
  });
  return stars;
}

// The viewfinder only needs identities. Never load photo blobs on camera open.
export function notebookIds() {
  return transaction(pages, 'readonly', tx => tx.objectStore(pages).getAllKeys()).then(keys => new Set(keys));
}

export function listNotebookPages() {
  return transaction(pages, 'readonly', tx => tx.objectStore(pages).getAll());
}

// Keep the featured image independently of the gallery's removable originals.
function featured(photo, subject) {
  return { id: photo.id, blob: photo.blob, thumbnail: photo.thumbnail, takenAt: photo.takenAt, ...subject };
}

export async function savePhoto(photo) {
  // Derive rewards inside the gallery write. Another tab may have added the
  // same species since the viewfinder last checked. Nothing is announced
  // until both the photo and every journal entry have committed.
  const added = [], known = new Set(), improved = [], fresh = [];
  let photoId;
  const subjects = new Map();
  for (const item of photo.subjects ?? []) {
    if (item.speciesId && !subjects.has(item.speciesId)) subjects.set(item.speciesId,item);
  }
  const before = await transaction([photos, pages], 'readwrite', tx => {
    const gallery = tx.objectStore(photos), notebook = tx.objectStore(pages);
    const count = gallery.count();
    count.onsuccess = () => {
      if (count.result >= PHOTO_LIMIT) return;
      const insert = gallery.add(photo);
      insert.onsuccess = () => {
        photoId=insert.result;
        const keys = notebook.getAllKeys();
        keys.onsuccess = () => { for (const id of keys.result) known.add(id); };
        for (const subject of subjects.values()) {
          const found = notebook.get(subject.speciesId);
          found.onsuccess = () => {
            const record = { photoId, takenAt: photo.takenAt, place: subject.place, origin: subject.origin,
              ...(subject.gamePoint && {gamePoint:subject.gamePoint}) };
            const seen = found.result?.observed ?? [];
            const observed=[...new Set([...seen,...(subject.behaviors??[])])];
            const stars = clampStars(subject.stars);
            if (found.result) {
              const entry = found.result, best = pageStars(entry);
              const next = { ...entry, last: record, observed, observations: (entry.observations ?? 1) + 1,
                stars: Math.max(best, stars) };
              const behaviors = observed.filter(name => !seen.includes(name));
              if (behaviors.length) fresh.push({ id: subject.speciesId, behaviors });
              if (stars <= best) { notebook.put(next); return; }
              improved.push({ id: subject.speciesId, from: best, stars });
              // A better photo takes over the page unless the player picked
              // the current one, or it is the only copy left.
              if (entry.chosen !== false || !entry.featured) { notebook.put(next); return; }
              const old = gallery.count(entry.featured.id);
              old.onsuccess = () => notebook.put(old.result
                ? { ...next, featured: featured({ ...photo, id: photoId }, subject) } : next);
              return;
            }
            added.push(subject.speciesId);
            known.add(subject.speciesId);
            notebook.add({
              id: subject.speciesId, name: subject.name, latin: subject.latin, note: '',
              first: record, last: record, observations: 1, observed, stars, chosen: false,
              featured: featured({ ...photo, id: photoId }, subject),
            });
          };
        }
      };
    };
    return count;
  });
  if (before >= PHOTO_LIMIT) throw new DOMException('Photo gallery is full.', 'GalleryFullError');
  return {count:before+1, photoId, added, known, improved, fresh};
}

export async function saveNotebookNote(id, note) {
  await transaction(pages, 'readwrite', tx => {
    const store = tx.objectStore(pages), page = store.get(id);
    page.onsuccess = () => {
      if (!page.result) { tx.abort(); return; }
      store.put({ ...page.result, note });
    };
    return page;
  });
}

export async function chooseNotebookPhoto(id, photoId) {
  await transaction([photos, pages], 'readwrite', tx => {
    const store = tx.objectStore(pages), photo = tx.objectStore(photos).get(photoId);
    photo.onsuccess = () => {
      const subject = photo.result?.subjects?.find(item => item.speciesId === id);
      if (!subject) { tx.abort(); return; }
      const page = store.get(id);
      page.onsuccess = () => {
        if (!page.result) { tx.abort(); return; }
        store.put({ ...page.result, chosen: true, featured: featured(photo.result, subject) });
      };
    };
    return photo;
  });
}

export async function encodePhoto(copy) {
  const thumb = document.createElement('canvas');
  const scale = Math.min(1, 300 / Math.max(copy.width, copy.height));
  thumb.width = Math.max(1, Math.round(copy.width * scale));
  thumb.height = Math.max(1, Math.round(copy.height * scale));
  thumb.getContext('2d').drawImage(copy, 0, 0, thumb.width, thumb.height);
  const [blob, thumbnail] = await Promise.all([
    new Promise(resolve => copy.toBlob(resolve, 'image/png')),
    new Promise(resolve => thumb.toBlob(resolve, 'image/jpeg', .8)),
  ]);
  if (!blob?.size || !thumbnail?.size) throw new Error('Empty image');
  return { blob, thumbnail };
}
