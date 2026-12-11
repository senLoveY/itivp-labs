import { useEffect, useId, useRef, useState } from 'react';
import { assistPostAPI } from '../api';
import CloseIcon from '../components/CloseIcon';
import { usePreferences } from '../preferences/context';
import './postAssistant.css';

export default function PostAssistant({ text, onApplyText, onApplyTags }) {
  const { t } = usePreferences();
  const panelId = useId();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const request = useRef(null);
  const current = state?.draft === text ? state : null;

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, [text]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();

    function dismiss(event) {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        trigger.current?.focus();
      } else if (panel.current?.contains(event.target) || trigger.current?.contains(event.target)) {
        return;
      }

      request.current?.abort();
      request.current = null;
      setOpen(false);
      setState(null);
    }

    document.addEventListener('keydown', dismiss, true);
    document.addEventListener('pointerdown', dismiss, true);
    return () => {
      document.removeEventListener('keydown', dismiss, true);
      document.removeEventListener('pointerdown', dismiss, true);
    };
  }, [open]);

  async function ask(action) {
    if (request.current || !text.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    panel.current?.focus();
    setState({ draft: text, pending: true });

    try {
      const { data } = await assistPostAPI(action, text, controller.signal);
      if (!controller.signal.aborted) setState({ draft: text, suggestion: data });
    } catch (error) {
      if (!controller.signal.aborted) {
        setState({ draft: text, error: error.response?.data?.error || 'Не удалось получить подсказку.' });
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function reset() {
    request.current?.abort();
    request.current = null;
    setState(null);
  }

  function close() {
    reset();
    setOpen(false);
    trigger.current?.focus();
  }

  function apply() {
    const { suggestion } = current;
    close();
    if (suggestion.text) onApplyText(suggestion.text);
    else onApplyTags(suggestion.tags);
  }

  return (
    <>
      <button ref={trigger} type="button" className="attachment-button assistant-trigger"
        aria-label={t('Помощник DeepSeek')} title={t('Помощник DeepSeek')}
        aria-expanded={open} aria-controls={open ? panelId : undefined}
        disabled={!text.trim() && !open}
        onClick={() => open ? close() : setOpen(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3.5 11.9 9l5.6 2-5.6 2L10 18.5 8.1 13l-5.6-2 5.6-2L10 3.5Z" />
          <path d="M18.5 3.5v4m-2-2h4M19 15v5m-2.5-2.5h5" />
        </svg>
      </button>
      {open && (
        <div className="post-assistant-layer">
          <section ref={panel} id={panelId} className="post-assistant-panel"
            tabIndex={-1} aria-labelledby={titleId}>
            <header className="post-assistant-header">
              <h3 id={titleId}>{t('Помощник DeepSeek')}</h3>
              <button type="button" className="post-assistant-close" onClick={close}
                aria-label={t('Закрыть подсказку')}><CloseIcon /></button>
            </header>
            <div className="post-assistant-body">
              {!current && (
                <div className="post-assistant-options">
                  <button type="button" onClick={() => ask('shorten')}>{t('Сократить')}</button>
                  <button type="button" onClick={() => ask('tags')}>{t('Предложить теги')}</button>
                </div>
              )}
              {current?.pending && (
                <div className="post-assistant-status hint" role="status">
                  <span className="spinner" aria-hidden="true" />{t('Готовим подсказку…')}
                </div>
              )}
              {current?.error && <p className="error" role="alert">{t(current.error)}</p>}
              {current?.suggestion && (
                <div role="region" aria-label={t('Подсказка DeepSeek')}>
                  {current.suggestion.text ? <p>{current.suggestion.text}</p> : (
                    <ul className="post-assistant-tags">
                      {current.suggestion.tags.map(tag => <li className="tag" key={tag}>{tag}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <footer className="post-assistant-footer">
              {!current && <small className="hint">{t('Текст черновика отправится в DeepSeek.')}</small>}
              {(current?.error || current?.suggestion) && (
                <button type="button" onClick={() => { reset(); panel.current?.focus(); }}>{t('К действиям')}</button>
              )}
              {current?.suggestion && <button type="button" className="btn-main" onClick={apply}>{t('Применить')}</button>}
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
