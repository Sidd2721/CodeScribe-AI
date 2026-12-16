const ALLOWED_KEYS = new Set([
  'cs2:theme',
  'cs2:dev_user',
  'cs2:recent_jobs',
  'cs2:lens',
  'cs2:ui_prefs',
  'cs2:level',
  'cs2:reduce_motion',
]);

function getStorage(storageOverride = null) {
  if (storageOverride) return storageOverride;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readStored(key, fallback = null, storageOverride = null) {
  if (!ALLOWED_KEYS.has(key)) return fallback;
  const storage = getStorage(storageOverride);
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeStored(key, value, storageOverride = null) {
  if (!ALLOWED_KEYS.has(key)) return false;
  const storage = getStorage(storageOverride);
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key, storageOverride = null) {
  if (!ALLOWED_KEYS.has(key)) return false;
  const storage = getStorage(storageOverride);
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export const ALLOWED_STORAGE_KEYS = Object.freeze([...ALLOWED_KEYS]);
