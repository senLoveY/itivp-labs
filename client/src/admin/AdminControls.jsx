import { usePreferences } from '../preferences/context';
import { SearchIcon } from '../components/Icons';

export function AdminSearch({ label, placeholder = label, value, onChange }) {
  return (
    <label className="admin-search">
      <SearchIcon aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={placeholder} maxLength={120} value={value}
        onChange={event => onChange(event.target.value)} />
    </label>
  );
}

export function AdminPager({ page, pages, total, onPageChange, loading }) {
  const { t, language } = usePreferences();

  return (
    <div className="admin-pager" aria-label={t('Страницы')}>
      <span className="admin-record-count">{t('Найдено:')} {total === undefined ? '—' : new Intl.NumberFormat(language).format(total)}</span>
      <div className="admin-pages">
        <button type="button" className="admin-button" onClick={() => onPageChange(page - 1)} disabled={loading || page <= 1}>{t('Назад')}</button>
        <span>{page} {t('из')} {pages ?? '—'}</span>
        <button type="button" className="admin-button" onClick={() => onPageChange(page + 1)}
          disabled={loading || page >= (pages ?? 1)}>{t('Вперёд')}</button>
      </div>
    </div>
  );
}

export function AdminListState({ loading, error, empty, retry }) {
  const { t } = usePreferences();
  if (loading) return (
    <div className="admin-skeleton" role="status" aria-label={t('Загрузка...')}>
      {Array.from({ length: 5 }, (_, i) => <span key={i} />)}
    </div>
  );
  if (error) return (
    <div className="admin-empty" role="alert">
      <p className="error">{t(error)}</p>
      <button type="button" className="admin-button" onClick={retry}>{t('Повторить')}</button>
    </div>
  );
  if (empty) return <p className="admin-empty hint">{t('Ничего не найдено')}</p>;
  return null;
}
