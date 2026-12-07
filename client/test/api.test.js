import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from '../src/api.js';

test('ответ прокси без JSON отличается от ошибки сессии из API', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');

  fetch.mock.mockImplementation(async () => new Response('Bad Gateway', { status: 502 }));
  await assert.rejects(request('/api/users/1', 'GET', undefined, 'test'), {
    status: 502,
    invalidResponse: true,
    message: 'Сервер вернул неожиданный ответ. Повторите запрос.'
  });

  fetch.mock.mockImplementation(async () => Response.json({ error: 'Токен истёк' }, { status: 401 }));
  await assert.rejects(request('/api/users/1', 'GET', undefined, 'test'), error => {
    assert.equal(error.status, 401);
    assert.equal(error.message, 'Токен истёк');
    assert.equal(error.invalidResponse, undefined);
    return true;
  });
});
