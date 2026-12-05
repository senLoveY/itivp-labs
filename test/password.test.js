const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const { hashPassword, verifyPassword, isLegacyHash } = require('../utils/password');

test('новый хеш зависит и от пароля, и от нормализованного логина', async () => {
    const hash = await hashPassword(' Demo@Example.com ', 'TestPass!9');
    assert.equal(isLegacyHash(hash), false);
    assert.equal(await verifyPassword('demo@example.com', 'TestPass!9', hash), true);
    assert.equal(await verifyPassword('other@example.com', 'TestPass!9', hash), false);
    assert.equal(await verifyPassword('demo@example.com', 'WrongPass!9', hash), false);
    assert.equal(await bcrypt.compare('TestPass!9', hash.slice('login-v1$'.length)), false);
    assert.notEqual(await hashPassword('demo@example.com', 'TestPass!9'), hash);
});

test('bcrypt учитывает всю пару даже при длине больше 72 байт', async () => {
    const password = 'Aa1!' + 'x'.repeat(68);
    const email = 'long-' + 'a'.repeat(100) + '@example.com';
    const hash = await hashPassword(email, password);
    assert.equal(await verifyPassword(email, password, hash), true);
    assert.equal(await verifyPassword(email.replace('@example.com', '@other.com'), password, hash), false);
    assert.equal(await verifyPassword(email, password.slice(0, -1) + 'y', hash), false);
});

test('старые bcrypt-хеши можно проверить перед обновлением формата', async () => {
    const hash = await bcrypt.hash('OldPass!9', 10);
    assert.equal(isLegacyHash(hash), true);
    assert.equal(await verifyPassword('demo@example.com', 'OldPass!9', hash), true);
    assert.equal(await verifyPassword('demo@example.com', 'WrongPass!9', hash), false);
    assert.equal(await verifyPassword('demo@example.com', undefined, hash), false);
});
