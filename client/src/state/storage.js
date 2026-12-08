const encoder = new TextEncoder();
const decoder = new TextDecoder();
const defaultPreferences = { theme: 'light', language: 'ru' };

function parseLegacy(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function toBase64(bytes) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function validatePreferences(saved) {
  return {
    theme: saved?.theme === 'dark' ? 'dark' : 'light',
    language: saved?.language === 'en' ? 'en' : 'ru'
  };
}

function validateFavorites(saved) {
  return Array.isArray(saved)
    ? [...new Set(saved.filter(id => Number.isInteger(id) && id > 0 && id <= 2147483647))]
    : [];
}

export async function openAccountStorage({ key, slot }, userId, storage = localStorage) {
  const cryptoKey = await crypto.subtle.importKey('raw', fromBase64(key), 'AES-GCM', false, ['encrypt', 'decrypt']);

  async function openRecord(name, legacyKey, fallback, validate) {
    const record = 'pz24:v1:' + slot + ':' + name;
    const additionalData = encoder.encode(record);
    let queue = Promise.resolve();
    async function save(value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData }, cryptoKey, encoder.encode(JSON.stringify(value))
      );
      storage.setItem(record, JSON.stringify({ iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }));
    }

    const encrypted = storage.getItem(record);
    let initial;
    if (encrypted === null) {
      const legacy = storage.getItem(legacyKey);
      initial = validate(parseLegacy(storage, legacyKey, fallback));
      if (legacy !== null) await save(initial);
    } else {
      const { iv, data } = JSON.parse(encrypted);
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64(iv), additionalData }, cryptoKey, fromBase64(data)
      );
      initial = validate(JSON.parse(decoder.decode(plain)));
    }
    return {
      initial,
      save(value) {
        queue = queue.catch(() => {}).then(() => save(value));
        return queue;
      }
    };
  }

  const legacyFavorites = 'pz24Favorites:' + userId;
  const preferences = await openRecord('preferences', 'pz24Preferences', defaultPreferences, validatePreferences);
  const favorites = await openRecord('favorites', legacyFavorites, [], validateFavorites);
  storage.removeItem('pz24Preferences');
  storage.removeItem(legacyFavorites);
  return { preferences, favorites };
}
