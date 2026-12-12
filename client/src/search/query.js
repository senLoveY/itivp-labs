export const SEARCH_LIMIT = 280;

export const SEARCH_FILTERS = ['period', 'from', 'to', 'author', 'tag', 'media', 'exact'];

export const DATE_PERIODS = [
  ['day', 'Последние 24 часа'],
  ['week', 'Эта неделя'],
  ['month', 'Этот месяц'],
  ['quarter', 'Последние 3 месяца'],
  ['half-year', 'Последние 6 месяцев']
];

export function datePeriodLabel(period) {
  return DATE_PERIODS.find(([id]) => id === period)?.[1];
}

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

export function searchURL(query, type = searchType(query), filters = {}, sort) {
  const params = new URLSearchParams({ q: query.trim().slice(0, SEARCH_LIMIT), type });
  for (const name of SEARCH_FILTERS) {
    if (filters[name]) params.set(name, filters[name]);
  }
  if (sort) params.set('sort', sort);
  return '/search?' + params;
}
