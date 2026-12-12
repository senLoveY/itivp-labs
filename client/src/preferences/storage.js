import { defaultNotificationToasts, normalizeNotificationToasts } from '../notifications/types';
import { openPostDraft } from './postDraftStorage';
import { normalizeSearchHistory } from '../search/history';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const defaultPreferences = { theme: 'light', language: 'ru', searchHistory: [], notificationToasts: defaultNotificationToasts };

function toBase64(bytes) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function encryptedRecord(cryptoKey, name, storage) {
  const additionalData = encoder.encode(name);
  let queue = Promise.resolve();

  async function read() {
    const record = storage.getItem(name);
    if (record === null) return null;
    const { iv, data } = JSON.parse(record);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv), additionalData }, cryptoKey, fromBase64(data)
    );
    return JSON.parse(decoder.decode(plain));
  }

  return {
    read: () => queue.catch(() => {}).then(read),
    save(value) {
      queue = queue.catch(() => {}).then(async () => {
        if (value === null) {
          storage.removeItem(name);
          return;
        }
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv, additionalData }, cryptoKey, encoder.encode(JSON.stringify(value))
        );
        storage.setItem(name, JSON.stringify({ iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }));
      });
      return queue;
    },
    removeIfCurrent(id) {
      queue = queue.catch(() => {}).then(async () => {
        const record = storage.getItem(name);
        if ((await read())?.id === id && storage.getItem(name) === record) storage.removeItem(name);
      });
      return queue;
    }
  };
}

export async function openPreferences({ key, slot }, storage = localStorage) {
  const cryptoKey = await crypto.subtle.importKey('raw', fromBase64(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const preferences = encryptedRecord(cryptoKey, 'coursework:v1:preferences:' + slot, storage);
  const saved = await preferences.read();
  const initial = saved === null ? defaultPreferences : {
    theme: saved?.theme === 'dark' ? 'dark' : 'light',
    language: saved?.language === 'en' ? 'en' : 'ru',
    searchHistory: normalizeSearchHistory(saved?.searchHistory),
    notificationToasts: normalizeNotificationToasts(saved?.notificationToasts)
  };
  return {
    initial,
    save: preferences.save,
    draftStorage: openPostDraft(cryptoKey, slot, encryptedRecord(cryptoKey, 'coursework:v1:post-draft:' + slot, storage))
  };
}
