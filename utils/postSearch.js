const { normalizeUsername, validUsername } = require('./username');

const LOCAL_NOW = "(now() AT TIME ZONE 'Europe/Minsk')";
const PERIOD_STARTS = new Map([
    ['day', "now() - INTERVAL '24 hours'"],
    ['week', `date_trunc('week', ${LOCAL_NOW}) AT TIME ZONE 'Europe/Minsk'`],
    ['month', `date_trunc('month', ${LOCAL_NOW}) AT TIME ZONE 'Europe/Minsk'`],
    ['quarter', `(${LOCAL_NOW} - INTERVAL '3 months') AT TIME ZONE 'Europe/Minsk'`],
    ['half-year', `(${LOCAL_NOW} - INTERVAL '6 months') AT TIME ZONE 'Europe/Minsk'`]
]);

function isDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function readPostSearch(query) {
    const { from, to, period, media, tag, exact } = query;
    if ((from !== undefined && !isDate(from)) || (to !== undefined && !isDate(to)) ||
        (period !== undefined && (!PERIOD_STARTS.has(period) || from || to)) ||
        (from && to && from > to) || ![undefined, 'photo', 'text'].includes(media) ||
        ![undefined, 'true', 'false'].includes(exact)) return null;

    let hashtag;
    if (tag !== undefined) {
        if (typeof tag !== 'string') return null;
        hashtag = tag.trim().replace(/^#+/, '').toLowerCase().normalize('NFC');
        if (!hashtag || hashtag.length > 280 || /[\s,#\0]/u.test(hashtag)) return null;
    }
    const advanced = query.scope === 'search' || Boolean(from || to || period || media || hashtag || exact === 'true');
    const author = normalizeUsername(advanced && typeof query.author === 'string'
        ? query.author.trim().replace(/^@/, '') : query.author);
    if (advanced && query.author !== undefined && query.author !== '' && !validUsername(author)) return null;
    return { advanced, author, from, to, periodStart: PERIOD_STARTS.get(period), media,
        tag: hashtag && '#' + hashtag, exact: exact === 'true' };
}

module.exports = readPostSearch;
