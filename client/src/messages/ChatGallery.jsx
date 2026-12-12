import { useEffect, useRef, useState } from 'react';
import { fetchChatGalleryAPI } from '../api';
import CloseIcon from '../components/CloseIcon';
import Loader from '../components/Loader';
import { usePreferences } from '../preferences/context';
import ChatPhoto from './ChatPhoto';
import { useMessageRefresh } from './useMessageRefresh';

export default function ChatGallery({ peerId, username, initialPhotoId, onClose, onSelect, busy }) {
  const { t, language } = usePreferences();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [selected, setSelected] = useState(initialPhotoId);
  const [stage, setStage] = useState(null);
  const dialog = useRef(null);
  const back = useRef(null);
  const swipe = useRef(null);
  const request = useRef(null);
  const photos = page?.photos ?? [];
  const index = photos.findIndex(photo => photo.id === selected);
  const current = photos[index];

  // Keep the loaded range when a message arrives or the socket reconnects.
  async function load(more = false, advance = false) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoadingMore(more);
    setError(null);
    const oldest = photos.at(-1)?.id ?? selected;
    let before = more ? page.nextBefore : undefined;
    const items = more ? [...photos] : [];
    try {
      do {
        const { data } = await fetchChatGalleryAPI(peerId, before, controller.signal);
        if (controller.signal.aborted) return;
        items.push(...data.photos);
        before = data.nextBefore;
      } while (!more && before && oldest && before > oldest);
      setPage({ photos: items, nextBefore: before });
      if (advance && items[photos.length]) {
        setSelected(id => id === selected ? items[photos.length].id : id);
      }
      if (selected && !items.some(photo => photo.id === selected)) {
        setSelected(null);
        setUnavailable(true);
      }
    } catch {
      if (!controller.signal.aborted) setError({ more, advance });
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  useMessageRefresh(() => load(), peerId);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      request.current?.abort();
      element.close();
    };
  }, []);

  function open(id) {
    setUnavailable(false);
    setSelected(id);
    requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
  }

  function showGrid() {
    setSelected(null);
    requestAnimationFrame(() => dialog.current?.querySelector('[data-photo-id="' + selected + '"] button')?.focus());
  }

  function step(direction) {
    if (busy || jumping || loadingMore) return;
    setUnavailable(false);
    const next = photos[index + direction];
    if (next) setSelected(next.id);
    else if (direction > 0 && page.nextBefore) void load(true, true);
  }

  async function jump() {
    setJumping(true);
    setUnavailable(false);
    try {
      if (await onSelect(selected)) onClose();
      else setUnavailable(true);
    } finally {
      setJumping(false);
    }
  }

  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const month = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' });
  const groups = Map.groupBy(photos, photo => month.format(new Date(photo.createdAt)));

  return (
    <dialog ref={dialog} className="chat-gallery" aria-label={t('Фото в переписке')}
      onCancel={event => {
        event.preventDefault();
        if (current) showGrid();
        else onClose();
      }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={event => {
        if (event.key === 'Escape') event.stopPropagation();
        if (!current || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        step(event.key === 'ArrowLeft' ? -1 : 1);
      }}>
      <div className="chat-gallery-body">
        <header className="chat-gallery-heading">
          {current ? (
            <button type="button" ref={back} className="chat-gallery-back" onClick={showGrid}>
              <span aria-hidden="true">‹</span> {t('Все фото')}
            </button>
          ) : <h2>{t('Фото в переписке')}</h2>}
          <span className="chat-gallery-peer">@{username}</span>
          <button type="button" className="chat-reaction-action" aria-label={t('Закрыть окно')} onClick={onClose}><CloseIcon /></button>
        </header>
        {error && <p className="error" role="alert">{t('Не удалось загрузить фотографии.')}
          <button type="button" onClick={() => load(error.more, error.advance && !!current)}>{t('Повторить')}</button>
        </p>}
        {unavailable && <p className="error" role="alert">{t('Сообщение больше недоступно.')}</p>}
        <div className="chat-gallery-scroll" hidden={!!current}>
          {!page && !error && <Loader />}
          {page?.photos.length === 0 && <p className="hint" role="status">{t('В переписке пока нет фото.')}</p>}
          {Array.from(groups, ([title, items]) => (
            <section key={title}>
              <h3>{title}</h3>
              <ul className="chat-gallery-grid">
                {items.map(photo => (
                  <li key={photo.id} data-photo-id={photo.id}>
                    <ChatPhoto lazy peerId={peerId} messageId={photo.id} onOpen={() => open(photo.id)}
                      label={t('Открыть фото') + ' · ' + date.format(new Date(photo.createdAt))}
                      stage={selected === photo.id ? stage : null} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {page?.nextBefore && !error && (
            <button type="button" className="chat-more" disabled={loadingMore} onClick={() => load(true)}>
              {t('Показать ещё')}
            </button>
          )}
        </div>
        {current && (
          <>
            <div className="chat-gallery-stage" ref={setStage}
              onTouchStart={event => { swipe.current = event.touches.length === 1 ? event.touches[0] : null; }}
              onTouchEnd={event => {
                if (!swipe.current) return;
                const dx = event.changedTouches[0].clientX - swipe.current.clientX;
                const dy = event.changedTouches[0].clientY - swipe.current.clientY;
                if (Math.abs(dx) > Math.max(50, Math.abs(dy))) step(dx > 0 ? -1 : 1);
                swipe.current = null;
              }} />
            <footer className="chat-gallery-footer">
              <div className="chat-gallery-nav">
                <button type="button" disabled={!index || loadingMore} aria-label={t('Предыдущее изображение')} onClick={() => step(-1)}>‹</button>
                <time dateTime={current.createdAt} aria-live="polite">{date.format(new Date(current.createdAt))}</time>
                <button type="button" disabled={loadingMore || (!page.nextBefore && index === photos.length - 1)}
                  aria-label={t('Следующее изображение')} onClick={() => step(1)}>›</button>
              </div>
              <button type="button" className="btn-main chat-gallery-jump" disabled={busy || jumping} onClick={jump}>
                {t('К сообщению')}
              </button>
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
