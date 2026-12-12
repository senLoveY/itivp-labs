import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePreferences } from '../preferences/context';
import { CheckIcon } from '../components/Icons';
import { DATE_PERIODS, datePeriodLabel } from './query';

const EMPTY_RANGE = { from: '', to: '' };

function Chevron({ back = false }) {
  return (
    <svg className="advanced-search-chevron" viewBox="0 0 16 16" width="16" height="16"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={back ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'} />
    </svg>
  );
}

export default function AdvancedSearch({ id, initial, query, trigger, onApply, onClose }) {
  const { t } = usePreferences();
  const panel = useRef(null);
  const title = useRef(null);
  const dateButton = useRef(null);
  const [values, setValues] = useState(initial);
  const [view, setView] = useState({ screen: 'filters', direction: '' });
  const [custom, setCustom] = useState(EMPTY_RANGE);
  const { screen, direction } = view;
  const { author = '', tag = '', from = '', to = '', media = '', exact = '', period = '' } = values;
  const normalizedAuthor = author.trim().replace(/^@/, '').toLowerCase();
  const normalizedTag = tag.trim().replace(/^#+/, '').normalize('NFC').toLowerCase();
  const validAuthor = !author.trim() || /^[a-z0-9_]{3,24}$/.test(normalizedAuthor);
  const validTag = !tag.trim() || Boolean(normalizedTag && !/[\s,#]/u.test(normalizedTag));
  const validDates = !from || !to || from <= to;
  const validCustom = !custom.from || !custom.to || custom.from <= custom.to;
  const canApply = validAuthor && validTag && validDates &&
    Boolean(query || normalizedAuthor || normalizedTag || from || to || period || media);
  const dateLabel = period ? t(datePeriodLabel(period) || 'Любая дата')
    : from && to ? from + ' – ' + to : from ? t('С даты') + ' ' + from : to ? t('По дату') + ' ' + to : t('Любая дата');

  useLayoutEffect(() => {
    panel.current.scrollTop = 0;
    (screen === 'filters' && direction === 'back' ? dateButton : title).current?.focus({ preventScroll: true });
  }, [screen, direction]);

  useEffect(() => {
    function dismiss(event) {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (screen === 'filters') onClose(true);
        else setView({ screen: screen === 'custom' ? 'dates' : 'filters', direction: 'back' });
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
  }, [onClose, screen, trigger]);

  function update(name, value) {
    setValues(previous => ({ ...previous, [name]: value }));
  }

  function selectDate(next) {
    setValues(previous => ({ ...previous, ...EMPTY_RANGE, period: '', ...next }));
    setView({ screen: 'filters', direction: 'back' });
  }

  function submit(event) {
    event.preventDefault();
    if (screen === 'custom' && validCustom && (custom.from || custom.to)) selectDate(custom);
    if (screen === 'filters' && canApply) {
      onApply({ from, to, period, author: normalizedAuthor, tag: normalizedTag, media, exact: query ? exact : '' });
    }
  }

  return (
    <form id={id} ref={panel} className="advanced-search" aria-labelledby={id + '-title'} onSubmit={submit}>
      <div key={screen} className="advanced-search-screen" data-direction={direction}>
        <header className="advanced-search-header">
          {screen !== 'filters' && (
            <button type="button" className="advanced-search-back"
              aria-label={t(screen === 'custom' ? 'Назад к выбору периода' : 'Назад к фильтрам поиска')}
              onClick={() => setView({ screen: screen === 'custom' ? 'dates' : 'filters', direction: 'back' })}>
              <Chevron back />
            </button>
          )}
          <h2 id={id + '-title'} ref={title} tabIndex={-1}>
            {t(screen === 'filters' ? 'Расширенный поиск' : screen === 'dates' ? 'Дата публикации' : 'Свой период')}
          </h2>
        </header>

        {screen === 'filters' && (
          <>
            <button ref={dateButton} type="button" className="advanced-search-date-button"
              onClick={() => setView({ screen: 'dates', direction: 'forward' })}>
              <span>{t('Дата публикации')}<small>{dateLabel}</small></span><Chevron />
            </button>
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
          </>
        )}

        {screen === 'dates' && (
          <div className="advanced-search-periods">
            {[['', 'Любая дата'], ...DATE_PERIODS].map(([value, label]) => {
              const selected = period === value && !from && !to;
              return (
                <button key={value} type="button" aria-pressed={selected} onClick={() => selectDate({ period: value })}>
                  {t(label)}{selected && <CheckIcon aria-hidden="true" />}
                </button>
              );
            })}
            <button type="button" className="advanced-search-custom-button" onClick={() => {
              setCustom({ from, to });
              setView({ screen: 'custom', direction: 'forward' });
            }}>
              {t('Свой период')}<Chevron />
            </button>
          </div>
        )}

        {screen === 'custom' && (
          <>
            <fieldset className="advanced-search-dates">
              <legend>{t('Даты по минскому времени')}</legend>
              <label><span>{t('С даты')}</span><input type="date" value={custom.from} max={custom.to || undefined}
                onChange={event => setCustom({ ...custom, from: event.target.value })} /></label>
              <label><span>{t('По дату')}</span><input type="date" value={custom.to} min={custom.from || undefined}
                onChange={event => setCustom({ ...custom, to: event.target.value })} /></label>
            </fieldset>
            {!validCustom && <p className="error">{t('Проверьте фильтры поиска.')}</p>}
            <div className="advanced-search-actions">
              <button type="submit" className="btn-main" disabled={!validCustom || (!custom.from && !custom.to)}>{t('Готово')}</button>
            </div>
          </>
        )}
      </div>
    </form>
  );
}
