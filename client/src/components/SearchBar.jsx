import { usePreferences } from '../preferences/context';
import { SearchIcon } from './Icons';

function SearchBar({ value, onChange }) {
  const { t } = usePreferences();
  return (
    <div className="topbar">
      <div className="search-bar">
        <SearchIcon />
        <input
          type="text"
          placeholder={t('Поиск по твитам')}
          value={value}
          onChange={e => onChange(e.target.value)}
        />
        {value && (
          <button className="search-clear" onClick={() => onChange('')} title={t('Очистить')}>
            ×
          </button>
        )}
      </div>
    </div>
  );
}

export default SearchBar;
