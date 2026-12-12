import { usePreferences } from '../preferences/context';
import { SearchIcon } from '../components/Icons';

export default function RecentSearches({ listId, options, highlighted, onSelect, onRemove, onClear }) {
  const { t } = usePreferences();

  return (
    <div className="search-suggestions">
      <div className="search-history-header">
        <strong>{t('Недавние запросы')}</strong>
        <button type="button" className="search-history-clear" onClick={onClear}
          aria-label={t('Очистить историю поиска')}>{t('Очистить')}</button>
      </div>
      <div id={listId} role="grid" aria-label={t('Недавние запросы')}>
        {options.map(option => (
          <div className="search-history-row" role="row" key={option.id}>
            <div className="search-history-entry" role="gridcell" id={listId + '-' + option.id}
              aria-selected={highlighted === option.id}>
              <button type="button" className="search-option" onClick={() => onSelect(option)}>
                <SearchIcon aria-hidden="true" />
                <span className="search-option-label">{option.query}</span>
              </button>
            </div>
            <div role="gridcell">
              <button type="button" className="search-history-remove" onClick={() => onRemove(option)}
                aria-label={t('Удалить запрос из истории') + ' «' + option.query + '»'}>×</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
