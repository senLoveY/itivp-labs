const express = require('express');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const { generateSuggestion, isValidRequest } = require('../services/postAssist');

const router = express.Router();
const WINDOW_MS = 60_000;
const REQUESTS_PER_ACCOUNT = 5;
const REQUESTS_PER_WINDOW = 60;
const MAX_PENDING = 6;
const TIMEOUT_MS = 12_000;
const usage = new Map();
const pending = new Set();
let resetAt = 0;
let requests = 0;

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

router.post('/post-assist', verifyToken, isNotBanned, express.json({ limit: '16kb' }), async (req, res) => {
    if (!isValidRequest(req.body)) {
        return res.status(400).json({ error: 'Укажите действие и черновик до 2000 символов.' });
    }

    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    if (!apiKey) return res.status(503).json({ error: 'Помощник пока недоступен.' });

    const now = Date.now();
    const accountId = req.account.id;
    if (now >= resetAt) {
        resetAt = now + WINDOW_MS;
        requests = 0;
        usage.clear();
    }
    const accountRequests = usage.get(accountId) ?? 0;
    if (requests >= REQUESTS_PER_WINDOW || accountRequests >= REQUESTS_PER_ACCOUNT) {
        res.set('Retry-After', String(Math.ceil((resetAt - now) / 1000)));
        return res.status(429).json({ error: 'Слишком много запросов. Попробуйте чуть позже.' });
    }
    if (pending.has(accountId) || pending.size >= MAX_PENDING) {
        res.set('Retry-After', '2');
        return res.status(429).json({ error: 'Слишком много запросов. Попробуйте чуть позже.' });
    }

    usage.set(accountId, accountRequests + 1);
    requests++;
    pending.add(accountId);

    const client = new AbortController();
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const abort = () => client.abort();
    res.once('close', abort);
    let status = 200;

    try {
        const { action, text } = req.body;
        const result = await generateSuggestion({
            action,
            text: text.trim(),
            apiKey,
            signal: AbortSignal.any([client.signal, timeout])
        });
        if (client.signal.aborted) {
            status = 499;
            return;
        }
        if (result.providerStatus) {
            status = result.providerStatus === 429 || result.providerStatus >= 500 ? 503 : 502;
            return res.status(status).json({ error: 'Помощник пока недоступен.' });
        }
        return res.json(result.suggestion);
    } catch {
        if (client.signal.aborted) {
            status = 499;
            return;
        }
        status = timeout.aborted ? 504 : 502;
        return res.status(status).json({
            error: timeout.aborted ? 'Помощник долго отвечает. Попробуйте ещё раз.' : 'Не удалось получить подсказку.'
        });
    } finally {
        pending.delete(accountId);
        res.removeListener('close', abort);
        console.info('Post assistant', { status, durationMs: Date.now() - now });
    }
});

router.use((error, req, res, next) => {
    if (error.type === 'entity.too.large') {
        return res.status(413).json({ error: 'Слишком большой запрос к помощнику.' });
    }
    if (error.status >= 400 && error.status < 500) {
        return res.status(400).json({ error: 'Укажите действие и черновик до 2000 символов.' });
    }
    return next(error);
});

module.exports = router;
