// Local photo gallery. Full PNGs stay on this device.

const DB_NAME = 'holdStill.photos.v1';
const STORE = 'photos';
const MAX_PHOTOS = 36;

const memory = [];

function hasIdb() {
  try {
    return typeof indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function newPhotoId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function listPhotos() {
  if (!hasIdb()) return [...memory].sort((a, b) => (b.takenAt || 0) - (a.takenAt || 0));
  const db = await openDb();
  const rows = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows.sort((a, b) => (b.takenAt || 0) - (a.takenAt || 0));
}

export async function savePhoto(photo) {
  const row = {
    id: photo.id || newPhotoId(),
    takenAt: photo.takenAt || Date.now(),
    mapId: photo.mapId || '',
    monster: photo.monster || '',
    mission: photo.mission || '',
    png: photo.png || '',
    thumb: photo.thumb || photo.png || '',
  };
  if (!hasIdb()) {
    memory.unshift(row);
    if (memory.length > MAX_PHOTOS) memory.length = MAX_PHOTOS;
    return row;
  }
  const db = await openDb();
  const existing = await listPhotos();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put(row);
  const overflow = [row, ...existing.filter((p) => p.id !== row.id)].slice(MAX_PHOTOS);
  for (const old of overflow) tx.objectStore(STORE).delete(old.id);
  await txDone(tx);
  db.close();
  return row;
}

export async function getPhoto(id) {
  const all = await listPhotos();
  return all.find((p) => p.id === id) ?? null;
}

export async function deletePhoto(id) {
  if (!hasIdb()) {
    const i = memory.findIndex((p) => p.id === id);
    if (i >= 0) memory.splice(i, 1);
    return;
  }
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
  db.close();
}

export function downloadPhotoPng(photo, filename) {
  if (!photo?.png || typeof document === 'undefined') return false;
  const a = document.createElement('a');
  a.href = photo.png;
  a.download = filename || `hold-still-${photo.id || 'photo'}.png`;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  return true;
}

/** Test helper: wipe the in-memory fallback. */
export function resetMemoryGallery() {
  memory.length = 0;
}
