import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '../preferences/context';

export default function AdvancedSearch({ id, initial, query, trigger, onApply, onClose }) {
  const { t } = usePreferences();
  const panel = useRef(null);
  const [values, setValues] = useState(initial);
  const { author = '', tag = '', from = '', to = '', media = '', exact = '' } = values;
  const normalizedAuthor = author.trim().replace(/^@/, '').toLowerCase();
  const normalizedTag = tag.trim().replace(/^#+/, '').normalize('NFC').toLowerCase();
  const validAuthor = !author.trim() || /^[a-z0-9_]{3,24}$/.test(normalizedAuthor);
  const validTag = !tag.trim() || Boolean(normalizedTag && !/[\s,#]/u.test(normalizedTag));
  const validDates = !from || !to || from <= to;
  const canApply = validAuthor && validTag && validDates && Boolean(query || normalizedAuthor || normalizedTag || from || to || media);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });

    function dismiss(event) {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
      } else if (!panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) {
        onClose(false);
      }
    }

    document.addEventListener('keydown', dismiss, true);
    document.addEventListener('pointerdown', dismiss, true);
    return () => {
      document.removeEventListener('keydown', dismiss, true);
      document.removeEventListener('pointerdown', dismiss, true);
    };
  }, [onClose, trigger]);

  function update(name, value) {
    setValues(previous => ({ ...previous, [name]: value }));
  }

  return (
    <form id={id} ref={panel} tabIndex={-1} className="advanced-search" aria-labelledby={id + '-title'}
      onSubmit={event => {
        event.preventDefault();
        if (canApply) onApply({ from, to, author: normalizedAuthor, tag: normalizedTag, media, exact: query ? exact : '' });
      }}>
      <h2 id={id + '-title'}>{t('Расширенный поиск')}</h2>
      <fieldset className="advanced-search-dates">
        <legend>{t('Дата публикации (Минск)')}</legend>
        <label><span>{t('С даты')}</span><input type="date" value={from} max={to || undefined} onChange={event => update('from', event.target.value)} /></label>
        <label><span>{t('По дату')}</span><input type="date" value={to} min={from || undefined} onChange={event => update('to', event.target.value)} /></label>
      </fieldset>
      <label className="advanced-search-field">
        <span>{t('Автор')}</span>
        <input type="text" placeholder="@username" maxLength={25} autoComplete="off" autoCapitalize="none"
          spellCheck={false} value={author} aria-invalid={!validAuthor || undefined} onChange={event => update('author', event.target.value)} />
      </label>
      <label className="advanced-search-field">
        <span>{t('Тег')}</span>
        <input type="text" placeholder="#react" maxLength={281} autoComplete="off" value={tag}
          aria-invalid={!validTag || undefined} onChange={event => update('tag', event.target.value)} />
      </label>
      <div className="advanced-search-field">
        <label htmlFor={id + '-media'}>{t('Тип публикации')}</label>
        <select id={id + '-media'} value={media} onChange={event => update('media', event.target.value)}>
          <option value="">{t('Любой тип')}</option>
          <option value="photo">{t('С фото')}</option>
          <option value="text">{t('Без фото')}</option>
        </select>
      </div>
      <label className="advanced-search-switch">
        <input type="checkbox" checked={Boolean(exact) && Boolean(query)} disabled={!query}
          onChange={event => update('exact', event.target.checked ? 'true' : '')} />
        {t('Точная фраза')}
      </label>
      {(!validAuthor || !validTag || !validDates) && <p className="error">{t('Проверьте фильтры поиска.')}</p>}
      <div className="advanced-search-actions">
        <button type="button" onClick={() => onApply({})}>{t('Сбросить')}</button>
        <button type="submit" className="btn-main" disabled={!canApply}>{t('Применить')}</button>
      </div>
    </form>
  );
}
