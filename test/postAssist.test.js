const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateSuggestion, isValidRequest, InvalidSuggestionError } = require('../services/postAssist');
const changedDetails = require('../services/postAssistChecks');
const stats = require('../services/postAssistStats');

function completion(result, finish = 'stop') {
    return Response.json({
        choices: [{ finish_reason: finish, message: { content: JSON.stringify(result) } }],
        usage: { total_tokens: 123 }
    });
}

test('accepts only supported actions and nonblank drafts up to 2000 code units', () => {
    for (const action of ['shorten', 'proofread', 'rewrite', 'tags']) {
        assert.ok(isValidRequest({ action, text: 'a'.repeat(2000) }));
    }
    for (const text of [' ', 'a'.repeat(2001), null, 0]) {
        assert.ok(!isValidRequest({ action: 'rewrite', text }));
    }
    assert.ok(!isValidRequest({ action: 'other', text: 'hello' }));
    assert.ok(!isValidRequest({ action: 'tags', text: 'hello', extra: true }));
});

test('allows shortening to omit details but rejects invented details', async t => {
    const text = 'Встреча в Минске 15 марта в 16:00, вход 20 рублей. Подробности у @organizer.';
    const ask = () => generateSuggestion({ action: 'shorten', text });
    let result = 'Встреча в Минске 15 марта.';
    t.mock.method(global, 'fetch', async () => completion({ text: result }));
    assert.deepEqual((await ask()).suggestion, { text: result, warnings: ['mentions', 'numbers'] });
    for (const invalid of ['Встреча 16 марта.', 'Встреча в апреле.', 'Встреча у @stranger.', 'См. https://example.org']) {
        result = invalid;
        await assert.rejects(ask, InvalidSuggestionError);
    }
});

test('compares details in both languages and ignores surrounding punctuation', () => {
    const link = 'https://example.org/Post/5';
    assert.deepEqual(changedDetails('See ' + link + '.', link), []);
    assert.deepEqual(changedDetails(link, link.toLowerCase()), ['links']);
    assert.deepEqual(changedDetails('В пятницу', 'В субботу'), ['dates']);
    assert.deepEqual(changedDetails('15 March', '15 May'), ['dates']);
    assert.deepEqual(changedDetails('5 BYN', '5 USD'), ['numbers']);
    assert.deepEqual(changedDetails('15:00', '15:30'), ['numbers']);
    assert.deepEqual(changedDetails('5 и 5', '5'), ['numbers']);
    assert.deepEqual(changedDetails('@name', '@name #новое'), ['mentions']);
    assert.deepEqual(changedDetails('Вход 5 рублей.', 'Вход 5 рублей!'), []);
});

test('proofreading can preserve a long draft and reports token usage separately', async t => {
    const text = 'Встреча в Минске. '.repeat(24).trim();
    let tokens;
    t.mock.method(global, 'fetch', async (_, options) => {
        const { messages } = JSON.parse(options.body);
        assert.equal(messages.length, 2);
        assert.deepEqual(messages[1], { role: 'user', content: text });
        return completion({ edits: [] });
    });
    const onUsage = value => { tokens = value; };
    const result = await generateSuggestion({ action: 'proofread', text, onUsage });
    assert.deepEqual(result, { suggestion: { text } });
    assert.equal(tokens, 123);
});

test('applies local proofreading edits and rejects ambiguous, overlapping or excessive replacements', async t => {
    const text = 'Превет, друг! Мы идём в парк. В парк идти недолго.';
    const ask = () => generateSuggestion({ action: 'proofread', text });
    let result = { edits: [{ original: 'Превет', replacement: 'Привет' }] };
    t.mock.method(global, 'fetch', async () => completion(result));
    assert.equal((await ask()).suggestion.text, text.replace('Превет', 'Привет'));
    const invalid = [
        { text: 'Полностью другой текст' },
        { edits: [{ original: 'парк', replacement: 'сквер' }] },
        { edits: [{ original: 'Превет', replacement: 'Привет' }, { original: 'вет,', replacement: 'вит,' }] },
        { edits: [{ original: 'Превет, друг!', replacement: 'Новый текст про погоду.' }] },
        { edits: [{ original: 'Превет', replacement: 'Превет @new' }] }
    ];
    for (result of invalid) await assert.rejects(ask);
});

test('rewrite accepts a new wording but rejects oversized drafts and unexpected fields', async t => {
    const ask = () => generateSuggestion({ action: 'rewrite', text: 'Привет всем!' });
    let result = { text: 'Всем привет!' };
    t.mock.method(global, 'fetch', async () => completion(result));
    assert.deepEqual((await ask()).suggestion, result);
    result = { text: 'a'.repeat(2001) };
    await assert.rejects(ask);
    result = { text: 'hey', other: 1 };
    await assert.rejects(ask);
});

test('shortening requires a complete response below the original length and within 280', async t => {
    const ask = () => generateSuggestion({ action: 'shorten', text: 'a'.repeat(300) });
    let length = 281;
    let finish = 'stop';
    t.mock.method(global, 'fetch', async () => completion({ text: 'a'.repeat(length) }, finish));
    await assert.rejects(ask);
    length = 280;
    assert.equal((await ask()).suggestion.text.length, 280);
    await assert.rejects(() => generateSuggestion({ action: 'shorten', text: 'short' }));
    finish = 'length';
    await assert.rejects(ask);
});

test('normalizes and deduplicates tags', async t => {
    t.mock.method(global, 'fetch', async () => completion({ tags: ['#Минск', 'минск', '##город'] }));
    const { suggestion } = await generateSuggestion({ action: 'tags', text: 'Минск' });
    assert.deepEqual(suggestion.tags, ['#минск', '#город']);
});

test('rejects tags with punctuation or URL characters', async t => {
    t.mock.method(global, 'fetch', async () => completion({ tags: ['#https://example.org'] }));
    await assert.rejects(() => generateSuggestion({ action: 'tags', text: 'Минск' }));
});

test('propagates the provider waiting period without a second request', async t => {
    const fetch = t.mock.method(global, 'fetch', async () =>
        new Response(null, { status: 429, headers: { 'Retry-After': '11' } }));
    const response = await generateSuggestion({ action: 'rewrite', text: 'Hello' });
    assert.deepEqual(response, { providerStatus: 429, retryAfter: 11 });
    assert.equal(fetch.mock.callCount(), 1);
});

test('counts successful latency, cancellations, errors and only reported tokens', () => {
    stats.record({ status: 200, durationMs: 200, totalTokens: 25 });
    stats.record({ status: 200, durationMs: 400, totalTokens: 11 });
    stats.record({ status: 502, durationMs: 120 });
    stats.record({ status: 499, durationMs: 50 });
    assert.deepEqual(stats.snapshot(), {
        requests: 4, errors: 1, cancelled: 1, measured: 2, averageMs: 300, tokens: 36
    });
});
