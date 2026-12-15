const { test } = require('node:test');
const assert = require('node:assert/strict');
const { verificationEmail, passwordResetEmail } = require('../services/authMailTemplates');

test('uses action-specific subjects and keeps the full code in both email parts', () => {
    const subjects = new Set();
    for (const action of ['login', 'verify', 'enable', 'disable']) {
        const { subject, text, html } = verificationEmail('012345', action);
        subjects.add(subject);
        assert.match(text, /Код: 012345/);
        assert.match(html, />012345<\/div>/);
        assert.match(html, /5 минут/);
    }
    assert.equal(subjects.size, 4);
    assert.throws(() => verificationEmail('<img>', 'login'));
});

test('preserves reset URL fragments and escapes HTML attributes', () => {
    const url = 'https://example.test/reset-password?first=1&second=2#token=sample';
    const { text, html } = passwordResetEmail(url);
    assert.ok(text.includes(url));
    assert.ok(html.includes(`href="${url.replace('&', '&amp;')}"`));
    assert.match(html, /20 минут/);
    assert.throws(() => passwordResetEmail('javascript:alert(1)'));
});
