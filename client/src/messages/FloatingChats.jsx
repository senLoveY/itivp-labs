import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CommentIcon } from '../components/Icons';
import CloseIcon from '../components/CloseIcon';
import { usePreferences } from '../preferences/context';
import ChatInbox from './ChatInbox';
import ChatThread from './ChatThread';
import './floatingChats.css';

export default function FloatingChats({ userId, unread, hidden }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [peerId, setPeerId] = useState(null);
  const launcher = useRef(null);
  const heading = useRef(null);
  const id = useId();
  const active = open && !hidden;
  const launchLabel = t(active ? 'Свернуть чаты' : 'Открыть чаты');
  const unreadLabel = unread ? ' · ' + t('Непрочитанные диалоги') + ' ' + unread : '';

  useLayoutEffect(() => {
    if (active) heading.current.focus({ preventScroll: true });
  }, [active, peerId]);

  function minimize() {
    setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  }

  function toggle() {
    if (active) minimize();
    else {
      setStarted(true);
      setOpen(true);
    }
  }

  return (
    <div className="floating-chats" hidden={hidden} data-open={active}
      onKeyDown={event => {
        if (active && event.key === 'Escape' && !event.nativeEvent.isComposing && !event.defaultPrevented) {
          event.preventDefault();
          minimize();
        }
      }}>
      <button className="floating-chat-launcher" type="button" ref={launcher} onClick={toggle}
        aria-expanded={active} aria-controls={id} aria-label={launchLabel + unreadLabel} title={launchLabel}>
        {active ? <CloseIcon /> : <CommentIcon aria-hidden="true" />}
        {!active && unread > 0 && <span className="floating-chat-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <section id={id} className="floating-chat-panel" role="dialog" aria-labelledby={id + '-title'}
        aria-hidden={!active} inert={!active}>
        <header className="floating-chat-header">
          <h2 id={id + '-title'} ref={heading} tabIndex={-1}>{t('Быстрые сообщения')}</h2>
          <div className="floating-chat-actions">
            <Link to={peerId ? '/messages/' + peerId : '/messages'} onClick={() => setOpen(false)}>
              {t('Открыть полностью')}
            </Link>
            <button type="button" className="floating-chat-minimize" onClick={minimize}
              aria-label={t('Свернуть чаты')} title={t('Свернуть чаты')}>
              <span aria-hidden="true" />
            </button>
          </div>
        </header>
        {started && (peerId ? (
          <ChatThread key={peerId} userId={userId} peerId={peerId} active={active} onBack={() => setPeerId(null)} />
        ) : <ChatInbox userId={userId} active={active} onSelectPeer={setPeerId} compact />)}
      </section>
    </div>
  );
}
