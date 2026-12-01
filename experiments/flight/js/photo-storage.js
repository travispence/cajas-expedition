export const PHOTO_LIMIT = 20;
const database = 'cajas-expedition-photos';
const storeName = 'photos';

function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transaction(mode, run) {
  const db = await connect();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const result = run(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error || new Error('Photo transaction was interrupted.'));
    });
  } finally {
    db.close();
  }
}

export function photoCount() {
  return transaction('readonly', store => store.count());
}

export function listPhotos() {
  return transaction('readonly', store => store.getAll()).then(rows => rows.reverse());
}

export function deletePhoto(id) {
  return transaction('readwrite', store => store.delete(id));
}

// The count and insert share a write transaction, including across open tabs.
export async function savePhoto(photo) {
  const before = await transaction('readwrite', store => {
    const count = store.count();
    count.onsuccess = () => {
      if (count.result < PHOTO_LIMIT) store.add(photo);
    };
    return count;
  });
  if (before >= PHOTO_LIMIT) throw new DOMException('Photo gallery is full.', 'GalleryFullError');
  return before + 1;
}
