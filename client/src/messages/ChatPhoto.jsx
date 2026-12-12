import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchChatImageAPI } from '../api';
import CloseIcon from '../components/CloseIcon';
import { usePreferences } from '../preferences/context';

export default function ChatPhoto({ peerId, messageId, image, preview, onOpen, label, stage, lazy = false }) {
  const { t } = usePreferences();
  const full = useRef(null);
  const anchor = useRef(null);
  const [visible, setVisible] = useState(!lazy);
  const [url, setUrl] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (visible || stage || !anchor.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    });
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, [stage, visible]);

  const requested = visible || Boolean(stage);
  useEffect(() => {
    if (!messageId || !requested) return;
    const controller = new AbortController();
    let objectURL;
    fetchChatImageAPI(peerId, messageId, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        objectURL = URL.createObjectURL(data);
        setVisible(true);
        setUrl(objectURL);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setVisible(true);
        setError(true);
      });
    return () => {
      controller.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [peerId, messageId, attempt, requested]);

  const src = preview || url;
  const ratio = image ? image.width + ' / ' + image.height : undefined;

  const retry = (
    <button className="chat-photo-retry" type="button" onClick={() => {
      setError(false);
      setAttempt(value => value + 1);
    }}>{t('Загрузить фото ещё раз')}</button>
  );
  if (lazy) {
    return (
      <>
        {error ? retry : (
          <button type="button" ref={anchor} className="chat-photo" aria-label={label} onClick={onOpen}>
            {src && <img src={src} alt="" />}
          </button>
        )}
        {stage && createPortal(error ? retry : src
          ? <img src={src} alt={label} />
          : <span role="status">{t('Загрузка фото…')}</span>, stage)}
      </>
    );
  }
  if (error) return retry;
  if (!src) return <span className="chat-photo-placeholder" style={{ aspectRatio: ratio }} aria-label={t('Загрузка фото…')} />;

  return (
    <>
      <button className="chat-photo" type="button" aria-label={t('Открыть фото')}
        onClick={onOpen ?? (() => full.current.showModal())}>
        <img src={src} style={{ aspectRatio: ratio }} alt={t('Фото')} />
      </button>
      {!onOpen && <dialog ref={full} className="chat-photo-dialog" aria-label={t('Фото')}
        onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}
        onClick={event => { if (event.target === event.currentTarget) full.current.close(); }}>
        <img src={src} alt={t('Фото')} />
        <button type="button" onClick={() => full.current.close()} aria-label={t('Закрыть')}><CloseIcon /></button>
      </dialog>}
    </>
  );
}
