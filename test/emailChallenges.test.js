const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'docker';
process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
process.env.JWT_SECRET = 'test-secret-for-email-challenge-unit-tests';
const { createChallenge, checkChallenge } = require('../services/emailChallenges');
const { sessionMatches } = require('../middleware/auth');

test('login codes are bound to their purpose and challenge and expire after five minutes', () => {
    const { entry, secret } = createChallenge('login', 1000);
    assert.match(secret, /^\d{6}$/);
    assert.ok(!JSON.stringify(entry).includes('"secret"'));
    assert.equal(checkChallenge('login', entry, entry.id, secret, 1000), 'valid');
    assert.equal(checkChallenge('settings', entry, entry.id, secret, 1000), 'incorrect');
    assert.equal(checkChallenge('login', entry, 'another-id', secret, 1000), 'unavailable');
    assert.equal(checkChallenge('login', entry, entry.id, secret, 301000), 'unavailable');
    assert.equal(checkChallenge('login', { ...entry, attempts: 5 }, entry.id, secret, 1000), 'unavailable');
});

test('reset token has 256 bits and an independent 20-minute validity window', () => {
    const { entry, secret } = createChallenge('reset', 1000);
    assert.match(secret, /^[a-f0-9]{64}$/);
    assert.equal(checkChallenge('reset', entry, entry.id, secret, 1200999), 'valid');
    assert.equal(checkChallenge('reset', entry, entry.id, secret, 1201000), 'unavailable');
});

test('resetting the session version invalidates old and pre-migration tokens', () => {
    const account = { email: 'account@example.test', sessionVersion: 0 };
    assert.ok(sessionMatches({ email: account.email }, account));
    account.sessionVersion++;
    assert.ok(!sessionMatches({ email: account.email }, account));
    assert.ok(!sessionMatches({ email: account.email, version: 0 }, account));
    assert.ok(sessionMatches({ email: account.email, version: 1 }, account));
});
