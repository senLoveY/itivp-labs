import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { fetchSearchSuggestionsAPI } from '../api';
import { usePreferences } from '../preferences/context';
import AdvancedSearch from '../search/AdvancedSearch';
import '../search/advancedSearch.css';
import PersonPreview from '../search/PersonPreview';
import RecentSearches from '../search/RecentSearches';
import { historyKey } from '../search/history';
import { SEARCH_LIMIT, searchType } from '../search/query';
import { SearchIcon, SettingsIcon } from './Icons';

function SearchBar({ initialQuery, filters, onSearch, onOpenProfile }) {
  const { t, searchHistory, changeSearchHistory } = usePreferences();
  const [value, setValue] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterTrigger = useRef(null);
  const filtersId = useId();
  const [highlighted, setHighlighted] = useState(null);
  const [suggestions, setSuggestions] = useState(null);
  const inputRef = useRef(null);
  const listId = useId();
  const query = value.trim();
  const showingHistory = !query;
  const expanded = !filtersOpen && open && (Boolean(query) || searchHistory.length > 0);

  useEffect(() => {
    if (!expanded || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchSearchSuggestionsAPI(query, controller.signal)
        .then(({ data }) => {
          if (!controller.signal.aborted) setSuggestions({ query, ...data });
        })
        .catch(() => {});
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [expanded, query]);

  const matches = suggestions?.query === query ? suggestions : null;
  const type = searchType(query);
  const options = showingHistory ? searchHistory.map((entry, index) => ({ ...entry, id: 'recent-' + index })) : [
    { id: 'all', label: t(type === 'people' ? 'Найти людей' : 'Найти посты'), query, type },
    ...(matches?.tags ?? []).map(tag => ({ id: 'tag-' + tag, label: tag, query: tag, type: 'posts' })),
    ...(matches?.people ?? []).map(person => ({ id: 'person-' + person.username, person }))
  ];

  function close() {
    setOpen(false);
    setHighlighted(null);
  }

  const dismissFilters = useCallback(restoreFocus => {
    setFiltersOpen(false);
    if (restoreFocus) filterTrigger.current?.focus({ preventScroll: true });
  }, []);

  function select(option) {
    close();
    if (option.person) onOpenProfile(option.person.username);
    else if (option.type === 'profile') onOpenProfile(option.query.slice(1));
    else {
      setValue(option.query);
      onSearch(option.query, option.type, option.id === 'all' && option.type === 'posts' ? filters : undefined);
    }
  }

  function handleKeys(event) {
    if (event.nativeEvent.isComposing || !options.length) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const current = options.findIndex(option => option.id === highlighted);
      const next = event.key === 'ArrowDown'
        ? (current + 1) % options.length
        : (current <= 0 ? options.length - 1 : current - 1);
      const option = options[next];
      setHighlighted(option.id);
      requestAnimationFrame(() => document.getElementById(listId + '-' + option.id)?.scrollIntoView({ block: 'nearest' }));
    }

    if (event.key === 'Enter' && expanded && highlighted) {
      const option = options.find(item => item.id === highlighted);
      if (option) {
        event.preventDefault();
        select(option);
      }
    }
  }

  function clear() {
    setValue('');
    setSuggestions(null);
    setHighlighted(null);
    setOpen(true);
    inputRef.current?.focus();
  }

  function updateHistory(update) {
    inputRef.current?.focus();
    setHighlighted(null);
    changeSearchHistory(update);
  }

  return (
    <div className="search-panel">
      <form className="search-bar" role="search"
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
        onKeyDown={event => {
          if (event.key === 'Escape' && expanded && !event.nativeEvent.isComposing) {
            event.preventDefault();
            inputRef.current?.focus();
            close();
          }
        }}
        onSubmit={event => {
          event.preventDefault();
          if (query) select(options[0]);
        }}>
        <SearchIcon aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-label={t('Поиск постов и людей')}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-haspopup={showingHistory ? 'grid' : 'listbox'}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded && highlighted ? listId + '-' + highlighted : undefined}
          autoComplete="off"
          placeholder={t('Поиск постов и людей')}
          maxLength={SEARCH_LIMIT}
          value={value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeys}
          onChange={event => {
            setValue(event.target.value);
            setHighlighted(null);
            setOpen(true);
          }}
        />
        {value && (
          <button type="button" className="search-clear" aria-label={t('Очистить')} onClick={clear} title={t('Очистить')}>×</button>
        )}
        <button ref={filterTrigger} type="button" className="search-filter-button"
          aria-label={t('Расширенный поиск')} title={t('Расширенный поиск')}
          aria-controls={filtersOpen ? filtersId : undefined} aria-expanded={filtersOpen}
          data-filtered={Object.keys(filters).length > 0}
          onClick={() => {
            close();
            setFiltersOpen(previous => !previous);
          }}>
          <SettingsIcon aria-hidden="true" />
        </button>
        {expanded && showingHistory && (
          <RecentSearches listId={listId} options={options} highlighted={highlighted} onSelect={select}
            onRemove={option => updateHistory(history => history.filter(entry => historyKey(entry.query) !== historyKey(option.query)))}
            onClear={() => updateHistory(() => [])} />
        )}
        {expanded && !showingHistory && (
          <ul id={listId} className="search-suggestions" role="listbox" aria-label={t('Подсказки поиска')}>
            {options.map(option => (
              <li key={option.id} id={listId + '-' + option.id} role="option"
                aria-selected={highlighted === option.id} className="search-option"
                onMouseDown={event => event.preventDefault()}
                onClick={() => select(option)}>
                {option.person ? <PersonPreview person={option.person} /> : (
                  <>
                    {option.id === 'all' && <SearchIcon aria-hidden="true" />}
                    <span className="search-option-label">
                      {option.id === 'all' ? option.label + ' «' + option.query + '»' : option.label}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </form>
      {filtersOpen && <AdvancedSearch id={filtersId} initial={filters} query={query} trigger={filterTrigger} onClose={dismissFilters}
        onApply={values => {
          dismissFilters(true);
          onSearch(query, 'posts', values);
        }} />}
    </div>
  );
}

export default SearchBar;
