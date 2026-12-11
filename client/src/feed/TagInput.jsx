import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CloseIcon from '../components/CloseIcon';
import { usePreferences } from '../preferences/context';
import { collectTags } from './tags';

export default function TagInput({ tags, draft, onChange, onDraftChange }) {
  const { t } = usePreferences();
  const field = useRef(null);
  const preview = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const panelId = useId();
  const titleId = useId();
  const [previewCount, setPreviewCount] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const extraCount = tags.length - previewCount;
  const form = expanded ? field.current?.form : null;

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setPreviewCount(entry.contentRect.width >= 220 ? 2 : 1);
    });
    observer.observe(preview.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!expanded) return;
    panel.current?.focus({ preventScroll: true });

    function dismiss(event) {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        (trigger.current ?? field.current)?.focus({ preventScroll: true });
      } else if (panel.current?.contains(event.target) || trigger.current?.contains(event.target)) {
        return;
      }
      setExpanded(false);
    }

    document.addEventListener('keydown', dismiss, true);
    document.addEventListener('pointerdown', dismiss, true);
    return () => {
      document.removeEventListener('keydown', dismiss, true);
      document.removeEventListener('pointerdown', dismiss, true);
    };
  }, [expanded]);

  function addTags() {
    onChange(collectTags(tags, draft));
    onDraftChange('');
  }

  function removeTag(tag, event) {
    onChange(tags.filter(item => item !== tag));
    if (!event || tags.length === 1) {
      setExpanded(false);
      field.current?.focus({ preventScroll: true });
      return;
    }

    const row = event.currentTarget.parentElement;
    const adjacent = row.nextElementSibling ?? row.previousElementSibling;
    (adjacent?.querySelector('button') ?? panel.current)?.focus({ preventScroll: true });
  }

  function closePanel() {
    setExpanded(false);
    (trigger.current ?? field.current)?.focus({ preventScroll: true });
  }

  return (
    <div className="tag-editor">
      <input
        ref={field}
        type="text"
        aria-label={t('Теги публикации')}
        aria-description={t('Добавить тег и нажать Enter')}
        title={t('Добавить тег и нажать Enter')}
        placeholder={t('Добавить тег')}
        enterKeyHint="done"
        value={draft}
        onChange={e => onDraftChange(e.target.value)}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !['Enter', ','].includes(e.key)) return;
          e.preventDefault();
          addTags();
        }}
      />
      <div className="tag-editor-preview" ref={preview}>
        {tags.slice(0, previewCount).map(tag => (
          <button key={tag} type="button" className="tag"
            aria-label={`${t('Удалить тег')} ${tag}`}
            title={tag} onClick={() => removeTag(tag)}>
            <span className="tag-editor-name">{tag}</span><span aria-hidden="true">×</span>
          </button>
        ))}
        {extraCount > 0 && (
          <button ref={trigger} type="button" className="tag tag-editor-more"
            aria-label={t('Все теги') + ' (' + tags.length + ')'}
            aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}
            title={t('Все теги')} onClick={() => expanded ? closePanel() : setExpanded(true)}>
            +{extraCount}
          </button>
        )}
      </div>
      {form && createPortal(
        <div className="tag-editor-layer">
          <section ref={panel} id={panelId} className="tag-editor-panel" tabIndex={-1} aria-labelledby={titleId}>
            <header className="tag-editor-panel-header">
              <h3 id={titleId}>{t('Все теги')}</h3>
              <button type="button" onClick={closePanel} aria-label={t('Закрыть список тегов')}>
                <CloseIcon />
              </button>
            </header>
            <ul className="tag-editor-list">
              {tags.map(tag => (
                <li key={tag}>
                  <button type="button" onClick={event => removeTag(tag, event)}
                    aria-label={`${t('Удалить тег')} ${tag}`}>
                    <span>{tag}</span><CloseIcon />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>,
        form
      )}
    </div>
  );
}
