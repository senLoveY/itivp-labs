// Aggregate only completed provider calls for this server process.
let requests = 0;
let errors = 0;
let cancelled = 0;
let totalMs = 0;
let successes = 0;
let tokens = 0;
let measured = 0;

function record({ status, durationMs, totalTokens }) {
    requests++;
    if (status === 499) cancelled++;
    else if (status !== 200) errors++;
    else {
        totalMs += durationMs;
        successes++;
    }
    if (Number.isSafeInteger(totalTokens) && totalTokens >= 0) {
        tokens += totalTokens;
        measured++;
    }
}

function snapshot() {
    return {
        requests, errors, cancelled, measured,
        averageMs: successes ? Math.round(totalMs / successes) : null,
        tokens: measured ? tokens : null
    };
}

module.exports = { record, snapshot };
