import { usePreferences } from '../preferences/context';
import { useEffect, useId, useRef, useState } from 'react';
import CloseIcon from '../components/CloseIcon';
import { TrashIcon } from '../components/Icons';
import UserAvatar from '../components/UserAvatar';

import SortablePostImages from './SortablePostImages';
import { moveItem } from './moveItem';
import TagInput from './TagInput';
import { collectTags } from './tags';
import PostAssistant from './PostAssistant';
import usePostAssistant from './usePostAssistant';
import usePostDraft from './usePostDraft';

const POST_LIMIT = 280;
const DRAFT_LIMIT = 2000;

function TweetForm({ username, sending, onAdd }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const { draft, update, clear, ready, storageError } = usePostDraft();
  const { text, tags, tagDraft, images } = draft;
  const assistant = usePostAssistant(text, open);
  const assisting = Boolean(assistant.view);
  const assistantTrigger = useRef(null);
  const [original, setOriginal] = useState(null);
  const hasDraft = Boolean(text || tags.length || tagDraft || images.length);
  const publishing = useRef(false);
  const overLimit = text.length > POST_LIMIT;
  const canPublish = Boolean(text.trim()) && !overLimit && !sending;
  const [previews, setPreviews] = useState([]);
  const previewURLs = useRef(new Map());
  const [imageError, setImageError] = useState('');
  const imagePicker = useRef(null);
  const composer = useRef(null);
  const textField = useRef(null);
  const titleId = useId();
  const limitHintId = useId();
  const dragDepth = useRef(0);
  const [draggingImage, setDraggingImage] = useState(false);

  useEffect(() => {
    let active = true;
    const urls = previewURLs.current;
    for (const [file, url] of urls) {
      if (!images.includes(file)) {
        URL.revokeObjectURL(url);
        urls.delete(file);
      }
    }
    for (const file of images) {
      if (!urls.has(file)) urls.set(file, URL.createObjectURL(file));
    }
    const next = images.map(file => ({ id: urls.get(file), src: urls.get(file), alt: file.name }));
    queueMicrotask(() => { if (active) setPreviews(next); });
    return () => { active = false; };
  }, [images]);

  useEffect(() => {
    const urls = previewURLs.current;
    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function attachImages(fileList) {
    const files = Array.from(fileList);
    if (!files.length) return;
    if (images.length + files.length > 4) {
      setImageError(t('Можно прикрепить до четырёх изображений.'));
      return;
    }
    if (files.some(file => !/\.(jpe?g|png|webp|gif|avif)$/i.test(file.name) &&
        !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type))) {
      setImageError(t('Выбери изображения JPEG, PNG, WebP, GIF или AVIF.'));
      return;
    }
    if (files.some(file => file.size > 10 * 1024 * 1024)) {
      setImageError(t('Каждое изображение должно весить не больше 10 МБ.'));
      return;
    }
    setImageError('');
    update({ images: [...images, ...files] });
  }

  function selectImages(e) {
    attachImages(e.target.files);
    e.target.value = '';
  }

  function isFileDrag(e) {
    return e.dataTransfer.types.includes('Files');
  }

  useEffect(() => {
    const dialog = composer.current;
    if (!open) {
      dialog.close();
      return;
    }

    dialog.showModal();
    textField.current.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function closeAssistant(target = assistantTrigger) {
    assistant.close();
    requestAnimationFrame(() => target.current?.focus({ preventScroll: true }));
  }

  function applySuggestion(suggestion) {
    if (suggestion.text) {
      setOriginal(text);
      update({ text: suggestion.text });
    } else {
      update({ tags: collectTags([...tags, ...suggestion.tags], '') });
    }
    closeAssistant(textField);
  }

  function closeComposer() {
    assistant.close();
    dragDepth.current = 0;
    setDraggingImage(false);
    setOpen(false);
  }

  function discardDraft(expected) {
    setOriginal(null);
    clear(expected);
    setImageError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (assisting || !canPublish || publishing.current) return;

    publishing.current = true;
    const hashtags = collectTags(tags, tagDraft);
    setOpen(false);
    try {
      const ok = await onAdd(text.trim(), hashtags, images);
      if (ok) discardDraft(draft);
      else setOpen(true);
    } finally {
      publishing.current = false;
    }
  }

  function handleKeyDown(e) {
    if (canPublish && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      handleSubmit(e);
    }
  }

  return (
    <>
      <div className="compose-row" onClick={() => ready && !sending && setOpen(true)}>
        <UserAvatar username={username} />
        <span className="compose-placeholder">{t(hasDraft ? 'Продолжить черновик' : 'Что нового?')}</span>
        <button type="button" className="btn-outline" disabled={sending || !ready}>
          {sending ? t('Отправка...') : t(hasDraft ? 'Открыть' : 'Опубликовать')}
        </button>
      </div>

      <dialog ref={composer} className="composer-dialog new-post-dialog" aria-labelledby={titleId}
        onKeyDown={e => {
          if (assisting && e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeAssistant();
          }
        }}
        onCancel={e => {
          e.preventDefault();
          if (assisting && e.cancelable) closeAssistant();
          else closeComposer();
        }}
        onClick={e => {
          if (e.target === e.currentTarget) {
            if (assisting) closeAssistant();
            else closeComposer();
          }
        }}>
        <form className={draggingImage ? 'modal modal-file-drag' : 'modal'}
          onSubmit={handleSubmit}
          onDragEnter={e => {
            if (!isFileDrag(e)) return;
            e.preventDefault();
            if (assisting) return;
            dragDepth.current += 1;
            setDraggingImage(true);
          }}
          onDragOver={e => {
            if (!isFileDrag(e)) return;
            e.preventDefault();
            if (assisting) return;
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (!dragDepth.current) setDraggingImage(false);
          }}
          onDrop={e => {
            if (!isFileDrag(e)) return;
            e.preventDefault();
            if (assisting) return;
            dragDepth.current = 0;
            setDraggingImage(false);
            attachImages(e.dataTransfer.files);
          }}>
          <div className="modal-head" inert={assisting}>
            <h2 id={titleId}>{t('Новая публикация')}</h2>
            <div className="composer-tools">
              <button type="button" className="attachment-button" disabled={!hasDraft && !images.length}
                aria-label={t('Удалить черновик')} title={t('Удалить черновик')} onClick={() => {
                  discardDraft();
                  textField.current?.focus();
                }}>
                <TrashIcon width="18" height="18" aria-hidden="true" />
              </button>
              <button type="button" className="modal-cancel centered-close" aria-label={t('Закрыть окно')}
                onClick={closeComposer}><CloseIcon /></button>
            </div>
          </div>

          <div className="modal-body" inert={assisting}>
            <div className="modal-fields">
              <div className="modal-author">
                <UserAvatar username={username} aria-hidden="true" />
                <b>{username && '@' + username}</b>
                {original !== null && <button type="button" className="assistant-undo" onClick={() => {
                  update({ text: original });
                  setOriginal(null);
                  textField.current.focus();
                }}>{t('Вернуть исходный')}</button>}
              </div>
              <textarea
                ref={textField}
                aria-label={t('Текст публикации')}
                aria-describedby={overLimit ? limitHintId : undefined}
                placeholder={t('Что нового?')}
                value={text}
                onChange={e => {
                  setOriginal(null);
                  update({ text: e.target.value });
                }}
                onKeyDown={handleKeyDown}
                rows={4}
                maxLength={DRAFT_LIMIT}
              />
              {overLimit && <span id={limitHintId} className="visually-hidden">
                {t('Перед публикацией сократите черновик до 280 символов.')} {t('Текст черновика отправится в DeepSeek.')}
              </span>}
              <TagInput tags={tags} draft={tagDraft}
                onChange={tags => update({ tags })} onDraftChange={tagDraft => update({ tagDraft })} />
              {storageError && <p className="hint" role="status">{t('Не удалось сохранить черновик в браузере.')}</p>}
              {imageError && <p className="error" role="alert">{imageError}</p>}
              <SortablePostImages
                items={previews}
                onMove={(from, to) => update({ images: moveItem(images, from, to) })}
                onRemove={index => {
                  update({ images: images.filter((_, position) => position !== index) });
                  setImageError('');
                }} />
            </div>
          </div>

          {draggingImage && <div className="modal-drop-hint">{t('Отпусти изображения, чтобы прикрепить')}</div>}
          <div className="modal-foot" inert={assisting}>
            <div className="composer-tools">
              <div className="post-image-picker">
                <input ref={imagePicker} type="file" hidden multiple
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={selectImages} />
                <button type="button" className="attachment-button"
                  aria-label={t('Прикрепить фото')}
                  title={t('Прикрепить фото (до 4, по 10 МБ)')}
                  disabled={images.length >= 4}
                  onClick={() => imagePicker.current.click()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M21 11.5 12 20.5a5 5 0 0 1-7.1-7.1l9.4-9.4a3.5 3.5 0 0 1 5 5l-9.4 9.4a2 2 0 0 1-2.8-2.8l8.5-8.5" />
                  </svg>
                </button>
              </div>
              <button type="button" ref={assistantTrigger} className="attachment-button assistant-trigger"
                disabled={!text.trim()} onClick={assistant.menu}
                aria-label={t('Помощник DeepSeek')} title={t('Помощник DeepSeek')}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                  strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10 3.5 11.9 9l5.6 2-5.6 2L10 18.5 8.1 13l-5.6-2 5.6-2L10 3.5Z" />
                  <path d="M18.5 3.5v4m-2-2h4M19 15v5m-2.5-2.5h5" />
                </svg>
              </button>
            </div>
            <span className={overLimit ? 'modal-count at-limit' : 'modal-count'}
              title={overLimit ? t('Перед публикацией сократите черновик до 280 символов.') : undefined}>
              {text.length}/{POST_LIMIT}
            </span>
            {overLimit ? (
              <button type="button" className="btn-main btn-pill" disabled={!text.trim()}
                title={t('Сократить до 280 символов в DeepSeek')}
                aria-describedby={limitHintId} onClick={() => assistant.ask('shorten')}>
                {t('Сократить с ИИ')}
              </button>
            ) : (
              <button type="submit" className="btn-main btn-pill" disabled={!canPublish}>
                {t('Опубликовать')}
              </button>
            )}
          </div>
          {assisting && <PostAssistant assistant={assistant} limit={POST_LIMIT} existingTags={collectTags(tags, tagDraft)}
            onClose={() => closeAssistant()} onApply={applySuggestion} />}
        </form>
      </dialog>
    </>
  );
}

export default TweetForm;
