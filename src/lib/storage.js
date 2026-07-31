/**
 * Safe localStorage wrapper.
 *
 * Every access is guarded: private browsing, disabled storage, quota errors and
 * corrupted JSON all degrade to an in-memory fallback instead of throwing.
 */

const PREFIX = 'atp.';
const memory = new Map();

function available() {
  try {
    const probe = `${PREFIX}__probe__`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

const hasLocalStorage = typeof window !== 'undefined' && available();

export function readStorage(key, fallback) {
  const full = `${PREFIX}${key}`;
  try {
    const raw = hasLocalStorage ? window.localStorage.getItem(full) : memory.get(full);
    if (raw === null || raw === undefined) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  const full = `${PREFIX}${key}`;
  try {
    const raw = JSON.stringify(value);
    if (hasLocalStorage) window.localStorage.setItem(full, raw);
    else memory.set(full, raw);
    return true;
  } catch {
    try {
      memory.set(full, JSON.stringify(value));
    } catch {
      /* value is not serialisable — drop it rather than crash the app */
    }
    return false;
  }
}

export function removeStorage(key) {
  const full = `${PREFIX}${key}`;
  try {
    if (hasLocalStorage) window.localStorage.removeItem(full);
    memory.delete(full);
  } catch {
    /* ignore */
  }
}

export function clearStorage() {
  try {
    if (hasLocalStorage) {
      Object.keys(window.localStorage)
        .filter((k) => k.startsWith(PREFIX))
        .forEach((k) => window.localStorage.removeItem(k));
    }
    memory.clear();
  } catch {
    memory.clear();
  }
}

/** Raw string read/write, used for the theme flag that index.html also reads. */
export function readRaw(key, fallback = null) {
  try {
    const v = hasLocalStorage ? window.localStorage.getItem(`${PREFIX}${key}`) : memory.get(`${PREFIX}${key}`);
    return v === null || v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export function writeRaw(key, value) {
  try {
    if (hasLocalStorage) window.localStorage.setItem(`${PREFIX}${key}`, String(value));
    else memory.set(`${PREFIX}${key}`, String(value));
  } catch {
    memory.set(`${PREFIX}${key}`, String(value));
  }
}
