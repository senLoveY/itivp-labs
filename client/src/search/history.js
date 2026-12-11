import { SEARCH_LIMIT } from './query';

const HISTORY_LIMIT = 8;
const searchTypes = new Set(['posts', 'people', 'profile']);

export function historyKey(query) {
  return query.normalize('NFC').toLowerCase();
}

export function normalizeSearchHistory(entries) {
  if (!Array.isArray(entries)) return [];

  const history = [];
  const seen = new Set();
  for (const entry of entries) {
    if (typeof entry?.query !== 'string' || !searchTypes.has(entry.type)) continue;
    const query = entry.query.trim().slice(0, SEARCH_LIMIT);
    if (!query || (entry.type === 'profile' && !/^@[a-z0-9_]{3,24}$/.test(query))) continue;
    const key = historyKey(query);
    if (seen.has(key)) continue;
    seen.add(key);
    history.push({ query, type: entry.type });
    if (history.length === HISTORY_LIMIT) break;
  }
  return history;
}
