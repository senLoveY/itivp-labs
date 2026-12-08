import { test } from 'node:test';
import assert from 'node:assert/strict';
import { favoritesReducer } from '../src/state/favoritesReducer.js';
import { openAccountStorage } from '../src/state/storage.js';

// Чистый редьюсер проверяется без React и браузера.
test('добавление сохраняет порядок и не меняет исходный массив', () => {
  const original = Object.freeze([1, 2]);
  assert.deepEqual(favoritesReducer(original, { type: 'ADD_FAVORITE', id: 3 }), [3, 1, 2]);
  assert.deepEqual(original, [1, 2]);
});
test('повторное добавление и некорректные ID не меняют состояние', () => {
  const state = [1];
  for (const id of [1, -1, 0, '2', null, 2.5, 2147483648]) {
    assert.equal(favoritesReducer(state, { type: 'ADD_FAVORITE', id }), state);
  }
});
test('удаление и очистка не удаляют другие записи и не мутируют состояние', () => {
  const state = Object.freeze([1, 2, 3]);
  assert.deepEqual(favoritesReducer(state, { type: 'REMOVE_FAVORITE', id: 2 }), [1, 3]);
  assert.deepEqual(favoritesReducer(state, { type: 'CLEAR_FAVORITES' }), []);
  assert.equal(favoritesReducer(state, { type: 'REMOVE_FAVORITE', id: 9 }), state);
  assert.equal(favoritesReducer(state, { type: 'UNKNOWN' }), state);
});
function memoryStorage(entries = []) {
  const data = new Map(entries);
  return {
    data,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}

const account = { key: Buffer.alloc(32, 1).toString('base64'), slot: 'account-a' };

test('старые настройки и закладки мигрируют в шифротекст и восстанавливаются', async () => {
  const storage = memoryStorage([
    ['pz24Preferences', '{"theme":"dark","language":"en"}'],
    ['pz24Favorites:42', '[9,9,2,0,"4"]']
  ]);
  const records = await openAccountStorage(account, 42, storage);
  assert.deepEqual(records.preferences.initial, { theme: 'dark', language: 'en' });
  assert.deepEqual(records.favorites.initial, [9, 2]);
  assert.equal(storage.getItem('pz24Preferences'), null);
  assert.equal(storage.getItem('pz24Favorites:42'), null);
  for (const [name, value] of storage.data) {
    assert.ok(!name.includes('42'));
    assert.deepEqual(Object.keys(JSON.parse(value)).sort(), ['data', 'iv']);
  }

  const other = await openAccountStorage({ ...account, slot: 'account-b' }, 43, storage);
  assert.deepEqual(other.favorites.initial, []);
  assert.deepEqual(other.preferences.initial, { theme: 'light', language: 'ru' });
  const restored = await openAccountStorage(account, 42, storage);
  assert.deepEqual(restored.favorites.initial, [9, 2]);
  assert.deepEqual(restored.preferences.initial, records.preferences.initial);
});

test('AES-GCM отклоняет неправильный ключ, а повторная запись меняет IV', async () => {
  const storage = memoryStorage();
  const records = await openAccountStorage(account, 42, storage);
  const name = 'pz24:v1:account-a:favorites';
  await records.favorites.save([7]);
  const first = JSON.parse(storage.getItem(name));
  await records.favorites.save([7]);
  const second = JSON.parse(storage.getItem(name));
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.data, second.data);
  const wrongKey = Buffer.alloc(32, 2).toString('base64');
  await assert.rejects(openAccountStorage({ ...account, key: wrongKey }, 42, storage));
  assert.equal(storage.getItem(name), JSON.stringify(second));
});

test('параллельные сохранения оставляют последнее состояние', async () => {
  const storage = memoryStorage();
  const records = await openAccountStorage(account, 42, storage);
  await Promise.all([records.favorites.save([1]), records.favorites.save([2]), records.favorites.save([])]);
  assert.deepEqual((await openAccountStorage(account, 42, storage)).favorites.initial, []);
});
