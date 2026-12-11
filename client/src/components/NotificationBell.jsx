import { Link } from 'react-router-dom';
import displayUsername from '../profile/displayUsername';
import { usePreferences } from '../preferences/context';
import { useEffect, useRef, useState } from 'react';
import { notificationTitles } from '../notifications/useNotifications';
import { BellIcon } from './Icons';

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
          {items.map(n => (
            <div key={n._id} className={n.read ? 'bell-item' : 'bell-item unread'}>
              <div>
                {n.type === 'mention' && n.tweetId
                  ? <Link className="mention-link" to={'/tweets/' + n.tweetId} onClick={close}><b>{t(notificationTitles.mention)}</b></Link>
                  : <b>{t(notificationTitles[n.type] ?? n.type)}</b>} {t('от')} {displayUsername(n.from, t)}
              </div>
              {n.text && <div className="bell-text">«{n.text}»</div>}
              <div className="hint">{new Date(n.createdAt).toLocaleString(language)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
