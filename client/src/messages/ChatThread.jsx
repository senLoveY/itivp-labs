import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Loader from '../components/Loader';
import UserAvatar from '../components/UserAvatar';
import { usePreferences } from '../preferences/context';
import useThread from './useThread';
import { ChatDraftsContext } from './drafts';

function isAtBottom(element) {
  return element.scrollHeight - element.scrollTop - element.clientHeight < 48;
}

export default function ChatThread({ peerId, userId, active = true, onBack }) {
  const { t, language } = usePreferences();
  const { drafts, changeDraft } = useContext(ChatDraftsContext);
  const draft = drafts[peerId] ?? '';
  const thread = useThread(peerId, active);
  const { chat, outbox, send, error, unavailable, loadingOlder, loadOlder, markRead, reload, changingBlock, toggleBlock } = thread;
  const [nearBottom, setNearBottom] = useState(true);
  const [visible, setVisible] = useState(() => !document.hidden);
  const area = useRef(null);
  const shouldFollow = useRef(true);
  const olderAnchor = useRef(null);
  const renderedMessages = chat?.messages;
  const lastIncoming = chat?.messages.findLast(message => message.senderId === peerId)?.id ?? 0;
  const sending = outbox.some(message => message.sending);

  useEffect(() => {
    const onVisibilityChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useLayoutEffect(() => {
    const viewport = area.current;
    if (!active || !viewport) return;
    if (olderAnchor.current && olderAnchor.current.firstId !== renderedMessages?.[0]?.id) {
      const row = viewport.querySelector('[data-message-id="' + olderAnchor.current.firstId + '"]');
      if (row) viewport.scrollTop += row.getBoundingClientRect().top - olderAnchor.current.top;
      olderAnchor.current = null;
    } else if (shouldFollow.current) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [active, renderedMessages, outbox]);

  const markLatest = useEffectEvent(id => {
    const viewport = area.current;
    if (!active || !viewport || !isAtBottom(viewport)) return;
    const rect = viewport.getBoundingClientRect();
    if (rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0) void markRead(id);
  });

  useEffect(() => {
    if (active && visible && nearBottom && lastIncoming > (chat?.ownReadId ?? 0)) markLatest(lastIncoming);
  }, [active, visible, nearBottom, lastIncoming, chat?.ownReadId]);

  function handleScroll() {
    const bottom = isAtBottom(area.current);
    shouldFollow.current = bottom;
    setNearBottom(bottom);
  }

  function goToLatest() {
    const viewport = area.current;
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
    shouldFollow.current = true;
    setNearBottom(true);
  }

  async function showOlder() {
    const firstId = chat.messages[0].id;
    const row = area.current?.querySelector('[data-message-id="' + firstId + '"]');
    if (row) olderAnchor.current = { firstId, top: row.getBoundingClientRect().top };
    if (!await loadOlder()) olderAnchor.current = null;
  }

  function submit(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!chat?.canSend || sending || !text || text.length > 2000) return;
    shouldFollow.current = true;
    setNearBottom(true);
    changeDraft(peerId, '');
    void send({ text, clientId: crypto.randomUUID(), createdAt: new Date().toISOString(), senderId: userId });
  }

  const time = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year: 'numeric' });
  const delivered = new Set(chat?.messages.filter(message => message.senderId === userId).map(message => message.clientId));
  const pending = outbox.filter(message => !delivered.has(message.clientId));
  const messages = [...(chat?.messages ?? []), ...pending];

  return (
    <section className="chat-thread" aria-label={t('Переписка')}>
      <header className="chat-thread-header">
        {onBack ? (
          <button type="button" className="chat-back" onClick={onBack} aria-label={t('К списку диалогов')}>‹</button>
        ) : <Link className="chat-back" to="/messages" aria-label={t('К списку диалогов')}>‹</Link>}
        {chat && (
          <>
            <UserAvatar username={chat.peer.username} hasAvatar={chat.peer.hasAvatar} as="span" aria-hidden="true" />
            <Link className="chat-peer-link" to={'/users/' + encodeURIComponent(chat.peer.username)}>@{chat.peer.username}</Link>
            <button type="button" className="chat-block-button" disabled={changingBlock} onClick={toggleBlock}>
              {t(chat.blockedByMe ? 'Разблокировать сообщения' : 'Заблокировать сообщения')}
            </button>
          </>
        )}
      </header>
      {error && (
        <p className="error chat-notice" role="alert">
          {t(error)} {!unavailable && <button type="button" onClick={reload}>{t('Повторить')}</button>}
        </p>
      )}
      {!chat && !error && <Loader />}
      {chat && (
        <>
          <div className="chat-transcript" ref={area} onScroll={handleScroll} tabIndex={0} aria-label={t('История сообщений')}>
            {chat.olderAvailable && (
              <button type="button" className="chat-more" disabled={loadingOlder} onClick={showOlder}>
                {t('Загрузить предыдущие сообщения')}
              </button>
            )}
            {messages.length === 0 && <p className="hint chat-empty">{t('Здесь появятся сообщения.')}</p>}
            <ol className="chat-messages">
              {messages.map((message, index) => {
                const mine = message.senderId === userId;
                const currentDate = date.format(new Date(message.createdAt));
                const previousDate = index ? date.format(new Date(messages[index - 1].createdAt)) : null;
                return (
                  <li key={message.id ?? message.clientId} className={mine ? 'chat-message mine' : 'chat-message'}
                    data-message-id={message.id}>
                    {currentDate !== previousDate && <span className="chat-date">{currentDate}</span>}
                    <div className="chat-bubble">
                      <p>{message.text}</p>
                      <div className="chat-message-meta">
                        <time dateTime={message.createdAt}>{time.format(new Date(message.createdAt))}</time>
                        {mine && (
                          <span>{t(message.sending ? 'Отправляется…' : message.error ? 'Ошибка отправки'
                            : message.id <= chat.peerReadId ? 'Прочитано' : 'Отправлено')}</span>
                        )}
                      </div>
                      {message.error && (
                        <p className="chat-send-error">
                          {t(message.error)}
                          {chat.canSend && <button type="button" onClick={() => send(message)} disabled={sending}>{t('Повторить')}</button>}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          {!nearBottom && lastIncoming > chat.ownReadId && (
            <button type="button" className="btn-outline chat-new" onClick={goToLatest}>{t('Новые сообщения')}</button>
          )}
          {chat.canSend ? (
            <form className="chat-composer" onSubmit={submit}>
              <textarea rows={2} maxLength={2000} value={draft} onChange={event => changeDraft(peerId, event.target.value)}
                aria-label={t('Сообщение')} placeholder={t('Написать сообщение…')}
                onKeyDown={event => {
                  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form.requestSubmit();
                  }
                }} />
              <button type="submit" className="btn-main" disabled={sending || !draft.trim()}>{t('Отправить')}</button>
            </form>
          ) : <p className="hint chat-composer-notice">{t('Сейчас этому пользователю нельзя написать.')}</p>}
        </>
      )}
    </section>
  );
}
