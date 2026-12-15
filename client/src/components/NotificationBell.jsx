import { Link } from 'react-router-dom';
import displayUsername from '../profile/displayUsername';
import { usePreferences } from '../preferences/context';
import { useEffect, useRef, useState } from 'react';
import { notificationTitles } from '../notifications/types';
import { BellIcon } from './Icons';

function notificationURL({ type, from, tweetId, commentId, replyId }) {
  if (type === 'follow') return from ? '/users/' + encodeURIComponent(from) : null;
  if (!tweetId) return null;
  const path = '/tweets/' + tweetId;
  if (!commentId) return path;
  const query = new URLSearchParams({ comment: commentId });
  if (replyId) query.set('reply', replyId);
  return path + '?' + query;
}

function NotificationBell({ items, unread, markAllRead }) {
  const { t, language } = usePreferences();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (open && unread > 0) void markAllRead();
  }, [open, unread, markAllRead]);

  function close() {
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    function onClick(e) {
      if (!box.current.contains(e.target)) close();
    }

    function onKey(e) {
      if (e.key === 'Escape') close();
    }

    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="bell" ref={box}>
      <button className={open ? 'side-link active' : 'side-link'} onClick={() => setOpen(value => !value)} title={t('Уведомления')} aria-label={t('Уведомления')} aria-expanded={open}>
        <span className="bell-icon">
          <BellIcon />
          {unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : unread}</span>}
        </span>
        <span className="side-label">{t('Уведомления')}</span>
      </button>

      {open && (
        <div className="bell-menu">
          {items.length === 0 && <p className="hint bell-empty">{t('Уведомлений пока нет')}</p>}
          {items.map(n => {
            const url = notificationURL(n);
            const title = n.actorCount > 1
              ? t('Лайки на пост') + ' · ' + n.actorCount
              : t(notificationTitles[n.type] ?? n.type);
            const label = <><b>{title}</b>{!(n.actorCount > 1) && (
              <> {n.type === 'follow' ? '·' : t('от')} {displayUsername(n.from, t)}</>
            )}</>;
            return (
              <div key={n._id} className={n.read ? 'bell-item' : 'bell-item unread'}>
                <div>
                  {url ? <Link className="mention-link" to={url} onClick={close}>{label}</Link> : label}
                </div>
                {n.text && <div className="bell-text">«{n.text}»</div>}
                <div className="hint">{new Date(n.createdAt).toLocaleString(language)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
