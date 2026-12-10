const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const defaultPreferences = { theme: 'light', language: 'ru' };

function toBase64(bytes) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

export async function openPreferences({ key, slot }, storage = localStorage) {
  const cryptoKey = await crypto.subtle.importKey('raw', fromBase64(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const name = 'coursework:v1:preferences:' + slot;
  const additionalData = encoder.encode(name);
  let queue = Promise.resolve();
  let initial = defaultPreferences;
  const record = storage.getItem(name);

  if (record !== null) {
    const { iv, data } = JSON.parse(record);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv), additionalData }, cryptoKey, fromBase64(data)
    );
    const saved = JSON.parse(decoder.decode(plain));
    initial = {
      theme: saved?.theme === 'dark' ? 'dark' : 'light',
      language: saved?.language === 'en' ? 'en' : 'ru'
    };
  }

  return {
    initial,
    save(preferences) {
      queue = queue.catch(() => {}).then(async () => {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv, additionalData }, cryptoKey, encoder.encode(JSON.stringify(preferences))
        );
        storage.setItem(name, JSON.stringify({ iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }));
      });
      return queue;
    }
  };
}
