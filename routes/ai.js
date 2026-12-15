const express = require('express');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const { generateSuggestion, isValidRequest, InvalidSuggestionError } = require('../services/postAssist');

const stats = require('../services/postAssistStats');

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

function rateLimited(res, seconds) {
    const retryAfterSeconds = Math.max(1, Math.ceil(seconds));
    res.set('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({ error: 'Слишком много запросов. Попробуйте чуть позже.', retryAfterSeconds });
}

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
        return rateLimited(res, (resetAt - now) / 1000);
    }
    if (pending.has(accountId) || pending.size >= MAX_PENDING) {
        return rateLimited(res, 2);
    }

    usage.set(accountId, accountRequests + 1);
    requests++;
    pending.add(accountId);

    const client = new AbortController();
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const abort = () => client.abort();
    res.once('close', abort);
    const { action, text } = req.body;
    let status = 200;
    let totalTokens = null;

    try {
        const result = await generateSuggestion({
            action,
            text: text.trim(),
            apiKey,
            onUsage: tokens => { totalTokens = tokens; },
            signal: AbortSignal.any([client.signal, timeout])
        });
        if (client.signal.aborted) {
            status = 499;
            return;
        }
        if (result.providerStatus === 429) {
            status = 429;
            return rateLimited(res, result.retryAfter > 0 && result.retryAfter <= 3600 ? result.retryAfter : 30);
        }
        if (result.providerStatus) {
            status = result.providerStatus >= 500 ? 503 : 502;
            return res.status(status).json({ error: 'Помощник пока недоступен.' });
        }
        return res.json(result.suggestion);
    } catch (error) {
        if (client.signal.aborted) {
            status = 499;
            return;
        }
        status = timeout.aborted ? 504 : 502;
        return res.status(status).json({
            error: timeout.aborted ? 'Помощник долго отвечает. Попробуйте ещё раз.' :
                error instanceof InvalidSuggestionError ? 'Не удалось проверить подсказку. Попробуйте ещё раз.' :
                    'Не удалось получить подсказку.'
        });
    } finally {
        pending.delete(accountId);
        res.removeListener('close', abort);
        const metrics = { action, status, durationMs: Date.now() - now, totalTokens };
        stats.record(metrics);
        console.info('Post assistant', metrics);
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
