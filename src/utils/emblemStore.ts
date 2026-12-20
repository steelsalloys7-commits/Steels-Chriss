/**
 * On-device local emblem photo storage backed by IndexedDB with graceful
 * localStorage fallback. Uploaded photos stay strictly private on the user's
 * device and never bloat sync links or Firestore documents.
 */

const DB_NAME = 'solstice-bonds-emblems';
const STORE_NAME = 'emblems';
const FALLBACK_PREFIX = 'solstice-bonds:emblem:';
const EMBLEM_SIZE = 512;

function openEmblemDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalEmblem(
  profileId: string,
  dataUrl: string
): Promise<boolean> {
  const safeId = (profileId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!safeId || !dataUrl.startsWith('data:image/')) return false;

  const db = await openEmblemDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, safeId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch {
      db.close();
    }
  }

  try {
    window.localStorage.setItem(FALLBACK_PREFIX + safeId, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export async function loadLocalEmblem(profileId: string): Promise<string | null> {
  const safeId = (profileId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!safeId) return null;

  const db = await openEmblemDb();
  if (db) {
    try {
      const value = await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(safeId);
        req.onsuccess = () =>
          resolve(typeof req.result === 'string' ? req.result : null);
        req.onerror = () => resolve(null);
      });
      db.close();
      if (value) return value;
    } catch {
      db.close();
    }
  }

  try {
    const raw = window.localStorage.getItem(FALLBACK_PREFIX + safeId);
    return raw && raw.startsWith('data:image/') ? raw : null;
  } catch {
    return null;
  }
}

export async function deleteLocalEmblem(profileId: string): Promise<void> {
  const safeId = (profileId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!safeId) return;

  const db = await openEmblemDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(safeId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      db.close();
    }
  }

  try {
    window.localStorage.removeItem(FALLBACK_PREFIX + safeId);
  } catch {
    // Ignore private mode errors
  }
}

/**
 * Loads an image file selected locally on Android/iOS, center-crops it to a
 * crisp 512x512 square, and returns a compact JPEG/WebP data URL ready for
 * fast 60fps canvas rendering and offline storage.
 */
export function processEmblemImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please choose a PNG, JPG, or WebP image.'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('Choose an image smaller than 15 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that photo.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Could not decode that image.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('That image format is unsupported.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = EMBLEM_SIZE;
        canvas.height = EMBLEM_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not prepare image crop.'));
          return;
        }
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = Math.max(0, (img.naturalWidth - side) / 2);
        const sy = Math.max(0, (img.naturalHeight - side) / 2);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, EMBLEM_SIZE, EMBLEM_SIZE);

        let dataUrl = '';
        try {
          dataUrl = canvas.toDataURL('image/webp', 0.84);
          if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          }
        } catch {
          dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function loadDataUrlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}
