import { useEffect, useId, useRef, useState } from 'react';
import CloseIcon from '../components/CloseIcon';
import { CheckIcon } from '../components/Icons';
import { usePreferences } from '../preferences/context';
import './postAssistant.css';

const actions = {
  shorten: { label: 'Сократить', path: 'M4 5h16M4 12h10M4 19h6' },
  tags: { label: 'Предложить теги', path: 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17' }
};

function Icon({ path }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export default function PostAssistant({ assistant, existingTags, onApply, onClose }) {
  const { t } = usePreferences();
  const { view, ask, menu } = assistant;
  const { text, action, pending, suggestion, error } = view;
  const panel = useRef(null);
  const titleId = useId();
  const [original, setOriginal] = useState(false);
  const [selected, setSelected] = useState([]);
  const tags = suggestion?.tags?.filter(tag => !existingTags.includes(tag));
  const result = suggestion?.text;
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
        <h2 id={titleId}>{t(action ? actions[action].label : 'Помощник DeepSeek')}</h2>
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
          <p key={String(original)} className="assistant-copy" dir="auto">{original ? text : result}</p>
        </>}
        {tags && <div className="assistant-tags">
          {!tags.length && <p className="hint">{t('Все предложенные теги уже добавлены.')}</p>}
          {tags.map(tag => (
            <button key={tag} type="button" aria-pressed={selected.includes(tag)} onClick={() => toggle(tag)}>
              <CheckIcon aria-hidden="true" /><span>{tag}</span>
            </button>
          ))}
        </div>}
      </div>

      <footer className="assistant-footer">
        {!action && <small className="hint">{t('Текст черновика отправится в DeepSeek.')}</small>}
        {error && <button type="button" className="btn-main btn-pill" onClick={() => ask(action)}>
          {t('Повторить')}
        </button>}
        {suggestion && <button type="button" className="btn-main btn-pill"
          disabled={tags ? !selected.length : original}
          onClick={() => onApply(result ? { text: result } : { tags: selected })}>
          {tags ? t('Добавить') + ' (' + selected.length + ')' : t('Применить')}
        </button>}
      </footer>
    </section>
  );
}
