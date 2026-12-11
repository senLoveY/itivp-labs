import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { searchPeopleAPI } from '../api';
import Loader from '../components/Loader';
import TweetList from '../feed/TweetList';
import { usePreferences } from '../preferences/context';
import PersonPreview from './PersonPreview';
import { datePeriodLabel, getSearchFilters, getSearchQuery, searchURL } from './query';

function createSearchPattern(query, exact) {
  if (!query) return undefined;
  const terms = exact ? [query] : [...new Set(query.split(/\s+/u))].sort((a, b) => b.length - a.length);
  const pattern = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp(pattern, 'giu');
}

function PeopleResults({ query }) {
  const { t } = usePreferences();
  const [results, setResults] = useState(null);
  const [error, setError] = useState(false);
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const loading = !error && results?.offset !== offset;

  useEffect(() => {
    const controller = new AbortController();
    searchPeopleAPI(query, offset, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setResults(previous => ({
          people: offset ? [...previous.people, ...data.people] : data.people,
          offset,
          hasMore: data.hasMore
        }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [query, offset, attempt]);

  return (
    <>
      {results?.people.length > 0 && (
        <ul className="search-people">
          {results.people.map(person => (
            <li key={person.username}>
              <Link className="search-person-link" to={'/users/' + encodeURIComponent(person.username)}>
                <PersonPreview person={person} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {loading && <Loader />}
      {error && (
        <div className="message">
          <p className="error">{t('Не удалось найти людей.')}</p>
          <button type="button" className="btn-main" onClick={() => {
            setError(false);
            setAttempt(value => value + 1);
          }}>{t('Повторить')}</button>
        </div>
      )}
      {!loading && !error && !results.people.length && <p className="hint message">{t('Никого не найдено')}</p>}
      {!loading && !error && results.hasMore && (
        <button type="button" className="search-more" onClick={() => setOffset(results.people.length)}>
          {t('Показать ещё')}
        </button>
      )}
    </>
  );
}

export default function SearchPage(props) {
  const { t } = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const query = getSearchQuery(location.search);
  const mode = params.get('type') === 'people' ? 'people' : 'posts';
  const filters = useMemo(() => getSearchFilters(location.search), [location.search]);
  const filterLabels = {
    period: t(datePeriodLabel(filters.period) || 'Дата публикации (Минск)'),
    from: t('С даты') + ' ' + filters.from,
    to: t('По дату') + ' ' + filters.to,
    author: '@' + filters.author,
    tag: '#' + filters.tag?.replace(/^#+/, ''),
    media: t(filters.media === 'photo' ? 'С фото' : 'Без фото'),
    exact: t('Точная фраза')
  };
  const filterKeys = Object.keys(filters);
  const hasFilters = filterKeys.length > 0;
  const hasSearch = Boolean(query) || (mode === 'posts' && hasFilters);
  const selectedSort = params.get('sort');
  const sort = selectedSort === 'new' || selectedSort === 'relevance'
    ? selectedSort : query ? 'relevance' : 'new';
  const exact = filters.exact === 'true';
  const searchPattern = useMemo(() => createSearchPattern(query, exact), [query, exact]);

  return (
    <section className="feed search-results" aria-label={t('Результаты поиска')}>
      <nav className="list-toolbar segment-bar search-tabs" aria-label={t('Результаты поиска')}>
        <Link className="segment-button" aria-current={mode === 'posts' ? 'page' : undefined}
          to={searchURL(query, 'posts', filters, selectedSort)}>{t('Посты')}</Link>
        <Link className="segment-button" aria-current={mode === 'people' ? 'page' : undefined}
          to={searchURL(query, 'people', filters, selectedSort)}>{t('Люди')}</Link>
      </nav>
      {mode === 'posts' && hasSearch && (
        <div className="list-toolbar">
          <select aria-label={t('Сортировка')} value={sort}
            onChange={event => navigate(searchURL(query, 'posts', filters, event.target.value))}>
            <option value="relevance">{t('По релевантности')}</option>
            <option value="new">{t('Сначала новые')}</option>
          </select>
        </div>
      )}
      {mode === 'posts' && hasFilters && (
        <div className="search-active-filters" aria-label={t('Фильтры поиска')}>
          {filterKeys.map(name => (
            <Link key={name} className="tag search-filter-chip"
              to={searchURL(query, 'posts', { ...filters, [name]: '' }, selectedSort)}
              aria-label={t('Убрать фильтр') + ' · ' + filterLabels[name]}>
              {filterLabels[name]} <span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link className="search-reset-filters" to={searchURL(query, 'posts', {}, selectedSort)}>{t('Сбросить')}</Link>
        </div>
      )}
      {!hasSearch && <p className="hint message">{t(mode === 'posts' ? 'Введите запрос или выберите фильтры.' : 'Введите запрос для поиска.')}</p>}
      {hasSearch && mode === 'posts' && (
        <TweetList key={query + '|' + sort + '|' + new URLSearchParams(filters)} {...props}
          search={query} searchSort={sort} postSearch searchFilters={filters} searchPattern={searchPattern} showForm={false} embedded
          emptyState={(
            <div className="search-no-results message">
              <p>{t('Посты не найдены')}</p>
              {hasFilters && <Link className="search-reset-filters" to={searchURL(query, 'posts', {}, selectedSort)}>{t('Искать без фильтров')}</Link>}
            </div>
          )} />
      )}
      {query && mode === 'people' && (
        <>
          <p className="hint search-info">{t('Результаты по запросу «')}{query}»</p>
          <PeopleResults key={query} query={query} />
        </>
      )}
    </section>
  );
}
