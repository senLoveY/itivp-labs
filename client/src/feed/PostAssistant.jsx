import { useEffect, useId, useRef, useState } from 'react';
import CloseIcon from '../components/CloseIcon';
import { usePreferences } from '../preferences/context';
import './postAssistant.css';

const actions = {
  shorten: { label: 'Сократить', path: 'M4 5h16M4 12h10M4 19h6' },
  proofread: { label: 'Исправить ошибки', path: 'm3 13 5-10 5 10M5 10h6m0 7 3 3 7-8' },
  rewrite: { label: 'Улучшить формулировку', title: 'Улучшить текст', path: 'm4 15 11-11a3 3 0 0 1 4 4L8 19l-5 1 1-5Zm9-9 4 4M13 20h8' },
  tags: { label: 'Предложить теги', path: 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17' }
};

const warningLabels = {
  links: 'ссылки и адреса',
  mentions: 'упоминания и теги',
  dates: 'даты',
  numbers: 'числа, время и суммы'
};

function RetryButton({ retryAt, onRetry }) {
  const { t } = usePreferences();
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));

  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [retryAt]);

  return (
    <button type="button" className="btn-main btn-pill assistant-retry" disabled={seconds > 0} onClick={onRetry}>
      {t('Повторить')}
      {!!retryAt && (
        <span className="assistant-retry-countdown" data-finished={seconds === 0}>
          {' · '}
          <span className="assistant-retry-time">
            <span aria-hidden="true">0000 {t('сек.')}</span>
            <span>{seconds} {t('сек.')}</span>
          </span>
        </span>
      )}
    </button>
  );
}

function Icon({ path }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export default function PostAssistant({ assistant, existingTags, onApply, onClose, limit }) {
  const { t } = usePreferences();
  const { view, ask, menu } = assistant;
  const { text, action, pending, suggestion, error } = view;
  const panel = useRef(null);
  const titleId = useId();
  const [original, setOriginal] = useState(false);
  const [selected, setSelected] = useState([]);
  const tags = suggestion?.tags?.filter(tag => !existingTags.includes(tag));
  const result = suggestion?.text;
  const title = actions[action]?.title || actions[action]?.label || 'Помощник DeepSeek';
  const unchanged = result === text.trim();
  const stage = pending ? 'pending' : error ? 'error' : action || 'menu';

  useEffect(() => {
    panel.current.focus({ preventScroll: true });
  }, [stage]);

  function compare(event, showOriginal) {
    event.currentTarget.closest('.assistant-content').scrollTop = 0;
    setOriginal(showOriginal);
  }

  function toggle(tag) {
    setSelected(items => items.includes(tag) ? items.filter(item => item !== tag) : [...items, tag]);
  }

  function regenerate() {
    setOriginal(false);
    setSelected([]);
    ask(action, true);
  }

  function back() {
    setOriginal(false);
    setSelected([]);
    menu();
  }

  return (
    <section ref={panel} tabIndex={-1} aria-labelledby={titleId} className="post-assistant">
      <header className="assistant-header">
        {action && <button type="button" className="attachment-button" onClick={back}
          aria-label={t('К действиям')} title={t('К действиям')}>
          <Icon path="M20 12H4m7-7-7 7 7 7" />
        </button>}
        <h2 id={titleId}>{t(title)}</h2>
        <button type="button" className="attachment-button" onClick={onClose}
          aria-label={t('Закрыть подсказку')}><CloseIcon /></button>
      </header>

      <div key={stage} className="assistant-content">
        {!action && <div className="assistant-options">
          {Object.entries(actions).map(([id, { label, path }]) => (
            <button type="button" key={id} onClick={() => ask(id)}>
              <Icon path={path} />{t(label)}<Icon path="m9 6 6 6-6 6" />
            </button>
          ))}
        </div>}
        {pending && <div role="status" className="assistant-status hint">
          <span className="spinner" aria-hidden="true" />{t('Готовим подсказку…')}
        </div>}
        {error && <p role="alert" className="error">{t(error)}</p>}
        {result && <>
          <div className="assistant-compare" role="group" aria-label={t('Сравнить тексты')}>
            <button type="button" aria-pressed={original} onClick={e => compare(e, true)}>
              {t('Исходный')} · {text.length}
            </button>
            <button type="button" aria-pressed={!original} onClick={e => compare(e, false)}>
              {t('Вариант ИИ')} · {result.length}
            </button>
          </div>
          {!!suggestion.warnings?.length && <p role="alert" className="assistant-warning">
            {t('Проверьте изменения')} · {suggestion.warnings.map(key => t(warningLabels[key])).join(' · ')}
          </p>}
          {unchanged && <p className="hint">{t('Текст остался без изменений.')}</p>}
          {result.length > limit && !original && <p className="hint">{t('Перед публикацией сократите черновик до 280 символов.')}</p>}
          <p key={String(original)} className="assistant-copy" dir="auto">{original ? text : result}</p>
        </>}
        {tags && <div className="assistant-tags">
          {!tags.length && <p className="hint">{t('Все предложенные теги уже добавлены.')}</p>}
          {tags.map(tag => (
            <button key={tag} type="button" aria-pressed={selected.includes(tag)} onClick={() => toggle(tag)}>
              <Icon path={selected.includes(tag) ? 'm5 12 4 4 10-10' : 'M5 12h14M12 5v14'} />
              <span>{tag}</span>
            </button>
          ))}
        </div>}
      </div>

      <footer className="assistant-footer">
        {!action && <small className="hint">{t('Текст черновика отправится в DeepSeek.')}</small>}
        {error && view.regenerate && <button type="button" onClick={() => ask(action)}>
          {t('Прошлый вариант')}
        </button>}
        {error && <RetryButton retryAt={view.retryAt} onRetry={() => ask(action, view.regenerate)} />}
        {suggestion && <button type="button" className="assistant-regenerate" onClick={regenerate}>
          <Icon path="M3 11a9 9 0 1 1 2 7M3 4v7h7" />{t(tags ? 'Ещё варианты' : 'Другой вариант')}
        </button>}
        {suggestion && !unchanged && <button type="button" className="btn-main btn-pill"
          disabled={tags ? !selected.length : original}
          onClick={() => onApply(result ? { text: result } : { tags: selected })}>
          {tags ? t('Добавить') + ' (' + selected.length + ')' : t('Применить')}
        </button>}
      </footer>
    </section>
  );
}
