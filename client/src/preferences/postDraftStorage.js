const encoder = new TextEncoder();
const decoder = new TextDecoder();

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('coursework-post-drafts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

export function openPostDraft(cryptoKey, slot, legacy) {
  let database;
  let queue = Promise.resolve();
  const files = new WeakMap();

  function enqueue(operation) {
    queue = queue.catch(() => {}).then(operation);
    return queue;
  }

  async function transaction(mode, action) {
    database ??= openDatabase().catch(error => {
      database = undefined;
      throw error;
    });
    const db = await database;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', mode);
      const store = tx.objectStore('drafts');
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error('Draft transaction aborted'));
      const request = store.get(slot);
      request.onsuccess = () => action(store, request.result, value => { result = value; });
    });
  }

  function algorithm(id, iv) {
    return { name: 'AES-GCM', iv, additionalData: encoder.encode(JSON.stringify([slot, id])) };
  }

  async function encrypt(id, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv, data: await crypto.subtle.encrypt(algorithm(id, iv), cryptoKey, bytes) };
  }

  function decrypt(id, entry) {
    return crypto.subtle.decrypt(algorithm(id, entry.iv), cryptoKey, entry.data);
  }

  async function fileId(file) {
    if (!files.has(file)) {
      const id = crypto.randomUUID();
      files.set(file, file.arrayBuffer().then(bytes => encrypt(id, bytes)).then(encrypted => ({ id, encrypted })));
    }
    try {
      return await files.get(file);
    } catch (error) {
      files.delete(file);
      throw error;
    }
  }

  async function write(value, expected, migrating = false) {
    const { images = [], ...fields } = value ?? {};
    const attachments = await Promise.all(images.map(fileId));
    const metadata = value && await encrypt('manifest', encoder.encode(JSON.stringify({
      ...fields,
      images: attachments.map(({ id }, index) => ({ id, name: images[index].name, type: images[index].type }))
    })));
    await transaction('readwrite', (store, old) => {
      if ((migrating && old) || (expected && old?.revision !== expected)) return;
      const ids = attachments.map(({ id }) => id).sort();
      for (const id of old?.ids ?? []) {
        if (!ids.includes(id)) store.delete([slot, id]);
      }
      for (const { id, encrypted } of attachments) {
        if (!old?.ids.includes(id)) store.put(encrypted, [slot, id]);
      }
      store.put({ revision: value?.id ?? null, ids, metadata }, slot);
    });
  }

  async function load() {
    const saved = await transaction('readonly', (store, entry, result) => {
      if (!entry) return;
      const blobs = new Map();
      for (const id of entry.ids) {
        const request = store.get([slot, id]);
        request.onsuccess = () => blobs.set(id, request.result);
      }
      result({ ...entry, blobs });
    });
    if (!saved) {
      const old = await legacy.read();
      await write(old, undefined, true);
      if (old?.id) await legacy.removeIfCurrent(old.id);
      return load();
    }
    if (!saved.metadata) return null;
    const value = JSON.parse(decoder.decode(await decrypt('manifest', saved.metadata)));
    const images = await Promise.all(value.images.map(async ({ id, name, type }) => {
      const encrypted = saved.blobs.get(id);
      const bytes = await decrypt(id, encrypted);
      const file = new File([bytes], name, { type });
      files.set(file, Promise.resolve({ id, encrypted }));
      return file;
    }));
    return { ...value, images };
  }

  return {
    read: () => enqueue(load),
    save: value => enqueue(() => write(value)),
    removeIfCurrent: id => enqueue(() => write(null, id))
  };
}
