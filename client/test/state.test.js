import { test } from 'node:test';
import assert from 'node:assert/strict';
import { favoritesReducer } from '../src/state/favoritesReducer.js';
import { favoritesKey, readFavorites, readPreferences, writeStorage } from '../src/state/storage.js';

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
test('сохранение и восстановление избранного разделены по аккаунтам', () => {
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  try {
    assert.equal(writeStorage(favoritesKey(1), [3, 2]), true);
    assert.deepEqual(readFavorites(1), [3, 2]);
    assert.deepEqual(readFavorites(2), []);
    assert.deepEqual(readFavorites(undefined), []);
  } finally { delete globalThis.localStorage; }
});
test('повреждённые или запрещённые хранилища не ломают приложение', () => {
  for (const raw of ['{broken', 'null', '{}', '"text"']) {
    globalThis.localStorage = { getItem: () => raw };
    assert.deepEqual(readFavorites(1), []);
    assert.deepEqual(readPreferences(), { theme: 'light', language: 'ru' });
  }
  globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  try {
    assert.deepEqual(readFavorites(1), []);
    assert.equal(writeStorage('key', []), false);
  } finally { delete globalThis.localStorage; }
});
test('сохранённые ID очищаются от дублей и неверных значений', () => {
  globalThis.localStorage = { getItem: () => '[2,2,1,"3",0,-1,null,2147483648]' };
  try { assert.deepEqual(readFavorites(1), [2, 1]); }
  finally { delete globalThis.localStorage; }
});
