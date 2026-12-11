export const SEARCH_LIMIT = 280;

export const SEARCH_FILTERS = ['from', 'to', 'author', 'tag', 'media', 'exact'];

export function getSearchQuery(search) {
  return (new URLSearchParams(search).get('q') ?? '').trim().slice(0, SEARCH_LIMIT);
}

export function searchType(query) {
  return query.trim().startsWith('@') ? 'people' : 'posts';
}

export function getSearchFilters(search) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(SEARCH_FILTERS
    .map(name => [name, params.get(name)])
    .filter(([name, value]) => name === 'exact' ? value === 'true' : value));
}

export function searchURL(query, type = searchType(query), filters = {}) {
  const params = new URLSearchParams({ q: query.trim().slice(0, SEARCH_LIMIT), type });
  for (const name of SEARCH_FILTERS) {
    if (filters[name]) params.set(name, filters[name]);
  }
  return '/search?' + params;
}
