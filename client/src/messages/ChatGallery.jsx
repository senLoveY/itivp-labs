import { useEffect, useRef, useState } from 'react';
import { fetchChatGalleryAPI } from '../api';
import CloseIcon from '../components/CloseIcon';
import Loader from '../components/Loader';
import { usePreferences } from '../preferences/context';
import ChatPhoto from './ChatPhoto';
import { useMessageRefresh } from './useMessageRefresh';

export default function ChatGallery({ peerId, onClose, onSelect, busy }) {
  const { t, language } = usePreferences();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jumping, setJumping] = useState(false);
  const moreRequest = useRef(null);
  const heading = useRef(null);

  useMessageRefresh(async signal => {
    moreRequest.current?.abort();
    try {
      const { data } = await fetchChatGalleryAPI(peerId, undefined, signal);
      if (signal.aborted) return;
      setPage(data);
      setError(false);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoadingMore(false);
    }
  }, peerId);

  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    return () => moreRequest.current?.abort();
  }, []);

  async function loadMore() {
    if (!page?.nextBefore || loadingMore) return;
    const controller = new AbortController();
    moreRequest.current = controller;
    setLoadingMore(true);
    setError(false);
    try {
      const { data } = await fetchChatGalleryAPI(peerId, page.nextBefore, controller.signal);
      if (controller.signal.aborted) return;
      setPage(previous => ({ ...data, photos: [...previous.photos, ...data.photos] }));
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  async function jump(id) {
    setJumping(true);
    setUnavailable(false);
    try {
      if (await onSelect(id)) onClose();
      else setUnavailable(true);
    } finally {
      setJumping(false);
    }
  }

  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <section className="chat-search chat-gallery" aria-label={t('Фото в переписке')} onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.stopPropagation();
      onClose();
    }}>
      <div className="chat-gallery-heading">
        <h3 ref={heading} tabIndex={-1}>{t('Фото в переписке')}</h3>
        <button type="button" className="chat-reaction-action" aria-label={t('Закрыть окно')} onClick={onClose}><CloseIcon /></button>
      </div>
      {!page && !error && <Loader />}
      {error && <p className="error" role="alert">{t('Не удалось загрузить фотографии.')}</p>}
      {unavailable && <p className="error" role="alert">{t('Сообщение больше недоступно.')}</p>}
      {page?.photos.length === 0 && <p className="hint" role="status">{t('В переписке пока нет фото.')}</p>}
      {!!page?.photos.length && (
        <div className="chat-gallery-scroll">
          <ul className="chat-gallery-grid">
            {page.photos.map(photo => (
              <li key={photo.id}>
                <ChatPhoto peerId={peerId} messageId={photo.id} image={photo.image} lazy />
                <button type="button" className="chat-gallery-jump" disabled={busy || jumping}
                  aria-label={t('К сообщению') + ' · ' + date.format(new Date(photo.createdAt))}
                  onClick={() => jump(photo.id)}>
                  {t('К сообщению')}
                </button>
              </li>
            ))}
          </ul>
          {page.nextBefore && (
            <button type="button" className="chat-more" disabled={loadingMore} onClick={loadMore}>
              {t('Показать ещё')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
