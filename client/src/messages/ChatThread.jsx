import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import CloseIcon from '../components/CloseIcon';
import { SearchIcon } from '../components/Icons';
import ChatSearch from './ChatSearch';
import ChatGallery from './ChatGallery';
import useObjectURLs from '../hooks/useObjectURLs';
import ChatPhoto from './ChatPhoto';
import { CHAT_EMOJIS, REACTIONS } from './chatEmojis';
import Loader from '../components/Loader';
import UserAvatar from '../components/UserAvatar';
import { usePreferences } from '../preferences/context';
import useThread from './useThread';
import { ChatDraftsContext } from './drafts';

function ChatToolIcon({ photo = false }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {photo ? (
        <path d="M21 11.5 12 20.5a5 5 0 0 1-7.1-7.1l9.4-9.4a3.5 3.5 0 0 1 5 5l-9.4 9.4a2 2 0 0 1-2.8-2.8l8.5-8.5" />
      ) : (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M9 10h.01M15 10h.01M9 14a3.5 3.5 0 0 0 6 0" />
        </>
      )}
    </svg>
  );
}

function isAtBottom(element) {
  return element.scrollHeight - element.scrollTop - element.clientHeight < 48;
}

function ChatEmojiPicker({ panelRef, label, options, selected, onSelect, anchored = false }) {
  return (
    <section className={anchored ? 'chat-emoji-picker chat-reaction-picker' : 'chat-emoji-picker'}
      ref={panelRef} tabIndex={-1} aria-label={label}>
      {options.map(emoji => (
        <button key={emoji} type="button" aria-pressed={anchored ? selected === emoji : undefined}
          onClick={() => onSelect(emoji)}>{emoji}</button>
      ))}
    </section>
  );
}

function ChatQuote({ reply, userId, username, onClick }) {
  const { t } = usePreferences();
  if (reply.hidden || reply.deleted) {
    return <div className="chat-quote"><span>{t(reply.hidden ? 'Сообщение скрыто' : 'Сообщение удалено')}</span></div>;
  }
  const contents = (
    <>
      <strong>{reply.senderId === userId ? t('Вы') : '@' + username}</strong>
      <span>{reply.text || (reply.hasImage ? t('Фото') : t('Сообщение'))}</span>
    </>
  );
  return onClick ? (
    <button className="chat-quote" type="button" aria-label={t('Перейти к исходному сообщению')}
      aria-description={reply.text || (reply.hasImage ? t('Фото') : undefined)} title={reply.text}
      onClick={onClick}>{contents}</button>
  ) : <div className="chat-quote">{contents}</div>;
}

export default function ChatThread({ peerId, userId, active = true, onBack }) {
  const { t, language } = usePreferences();
  const { drafts, changeDraft } = useContext(ChatDraftsContext);
  const draft = drafts[peerId] ?? '';
  const thread = useThread(peerId, active);
  const { chat, outbox, send, react, changeMessage, error, unavailable, loadingOlder, loadOlder, loadingWindow, loadWindow, loadNewer,
    unreadStart, openingVersion, markRead, reload, changingBlock, toggleBlock } = thread;
  const { createURL, releaseURL } = useObjectURLs();
  const [attachment, setAttachment] = useState(null);
  const [attachmentError, setAttachmentError] = useState('');
  const [reply, setReply] = useState(null);
  const [highlighted, setHighlighted] = useState(null);
  const [openPanel, setOpenPanel] = useState(null);
  const [initialPhotoId, setInitialPhotoId] = useState(null);
  const searchTrigger = useRef(null);
  const galleryTrigger = useRef(null);
  const [picker, setPicker] = useState(null);
  const [action, setAction] = useState(null);
  const [editText, setEditText] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const actionDialog = useRef(null);
  const photoInput = useRef(null);
  const textInput = useRef(null);
  const pickerPanel = useRef(null);
  const pickerTrigger = useRef(null);
  const threadElement = useRef(null);
  const actionsId = typeof picker === 'string' && picker.startsWith('actions:') ? Number(picker.slice(8)) : null;
  const actionMessage = chat?.messages.find(message => message.id === actionsId);
  const replyOriginal = chat?.messages.find(message => message.id === reply?.id);
  const replyPreview = !reply ? null : replyOriginal
    ? { ...reply, text: replyOriginal.text.slice(0, 150), deleted: Boolean(replyOriginal.deletedAt) }
    : { ...reply, hidden: true };
  const reactionMessage = typeof picker === 'number' ? chat?.messages.find(message => message.id === picker) : null;
  const [nearBottom, setNearBottom] = useState(true);
  const [visible, setVisible] = useState(() => !document.hidden);
  const area = useRef(null);
  const shouldFollow = useRef(true);
  const olderAnchor = useRef(null);
  const initialPosition = useRef(0);
  const requestedMessage = useRef(null);
  const renderedMessages = chat?.messages;
  const lastIncoming = chat?.messages.findLast(message => message.senderId === peerId && !message.deletedAt)?.id ?? 0;
  const blockLabel = t(chat?.blockedByMe ? 'Разблокировать сообщения' : 'Заблокировать сообщения');
  const sending = outbox.some(message => message.sending);

  function focusMessage(viewport, row, id) {
    viewport.scrollTop += row.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 12;
    shouldFollow.current = false;
    setNearBottom(isAtBottom(viewport));
    if (id) setHighlighted(id);
  }

  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(null), 1800);
    return () => clearTimeout(timer);
  }, [highlighted]);

  useEffect(() => {
    const onVisibilityChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useLayoutEffect(() => {
    const viewport = area.current;
    if (!active || !viewport || !renderedMessages) return;
    if (initialPosition.current !== openingVersion) {
      initialPosition.current = openingVersion;
      const divider = unreadStart && viewport.querySelector('.chat-unread-divider');
      if (divider) {
        focusMessage(viewport, divider);
        return;
      }
    }
    if (requestedMessage.current) {
      const row = viewport.querySelector('[data-message-id="' + requestedMessage.current + '"]');
      if (row) {
        focusMessage(viewport, row, requestedMessage.current);
        requestedMessage.current = null;
        return;
      }
    }
    if (olderAnchor.current && olderAnchor.current.firstId !== renderedMessages?.[0]?.id) {
      const row = viewport.querySelector('[data-message-id="' + olderAnchor.current.firstId + '"]');
      if (row) viewport.scrollTop += row.getBoundingClientRect().top - olderAnchor.current.top;
      olderAnchor.current = null;
    } else if (shouldFollow.current) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [active, renderedMessages, outbox, draft, reply, attachment, attachmentError, unreadStart, openingVersion]);

  const markLatest = useEffectEvent(id => {
    const viewport = area.current;
    if (!active || openPanel === 'gallery' || chat?.newerAvailable || !viewport || !isAtBottom(viewport)) return;
    const rect = viewport.getBoundingClientRect();
    if (rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0) void markRead(id);
  });

  useEffect(() => {
    if (active && visible && nearBottom && lastIncoming > (chat?.ownReadId ?? 0)) markLatest(lastIncoming);
  }, [active, visible, nearBottom, lastIncoming, chat?.ownReadId, chat?.newerAvailable, openPanel]);

  useLayoutEffect(() => {
    if (picker === null || picker === 'draft' || !active) return;
    const root = threadElement.current;
    const viewport = area.current;
    const anchor = pickerTrigger.current;
    const menu = pickerPanel.current;
    if (!root || !viewport || !anchor || !menu) return;

    function placeMenu() {
      const bounds = viewport.getBoundingClientRect();
      const button = anchor.getBoundingClientRect();
      const surface = root.getBoundingClientRect();
      const topEdge = Math.max(bounds.top, 0) + 4;
      const bottomEdge = Math.min(bounds.top + viewport.clientHeight, window.innerHeight) - 4;
      if (!anchor.isConnected || button.bottom <= topEdge || button.top >= bottomEdge) {
        setPicker(null);
        return;
      }

      const gap = 4;
      const leftEdge = Math.max(bounds.left, 0) + gap;
      const rightEdge = Math.min(bounds.left + viewport.clientWidth, window.innerWidth) - gap;
      const left = Math.max(leftEdge, Math.min(button.left + (button.width - menu.offsetWidth) / 2,
        rightEdge - menu.offsetWidth));
      const above = button.top - menu.offsetHeight - gap;
      const top = above >= topEdge ? above : Math.max(topEdge, Math.min(button.bottom + gap, bottomEdge - menu.offsetHeight));
      menu.style.left = (left - surface.left) + 'px';
      menu.style.top = (top - surface.top) + 'px';
      menu.dataset.anchored = '';
    }

    placeMenu();
    const observer = new ResizeObserver(placeMenu);
    observer.observe(viewport);
    observer.observe(anchor);
    viewport.addEventListener('scroll', placeMenu, { passive: true });
    window.addEventListener('scroll', placeMenu, { passive: true });
    window.addEventListener('resize', placeMenu);
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', placeMenu);
      window.removeEventListener('scroll', placeMenu);
      window.removeEventListener('resize', placeMenu);
    };
  }, [picker, active]);

  function handleScroll() {
    const bottom = isAtBottom(area.current);
    shouldFollow.current = bottom;
    setNearBottom(bottom);
  }

  function goToLatest() {
    const viewport = area.current;
    if (!viewport) return;
    if (chat.newerAvailable) {
      shouldFollow.current = true;
      setNearBottom(true);
      void loadWindow({});
      return;
    }
    viewport.scrollTop = viewport.scrollHeight;
    shouldFollow.current = true;
    setNearBottom(true);
  }

  async function showOlder() {
    const firstId = chat.messages[0]?.id;
    const row = firstId && area.current?.querySelector('[data-message-id="' + firstId + '"]');
    if (row) olderAnchor.current = { firstId, top: row.getBoundingClientRect().top };
    if (!await loadOlder()) olderAnchor.current = null;
  }

  async function jumpToMessage(id) {
    const viewport = area.current;
    const row = viewport.querySelector('[data-message-id="' + id + '"]');
    if (row) {
      focusMessage(viewport, row, id);
      return true;
    }
    if (loadingWindow) return false;
    requestedMessage.current = id;
    shouldFollow.current = false;
    if (await loadWindow({ around: id })) return true;
    requestedMessage.current = null;
    return false;
  }

  function openGallery(id = null) {
    setInitialPhotoId(id);
    setOpenPanel('gallery');
  }

  function closePanel() {
    setOpenPanel(null);
    const trigger = openPanel === 'gallery' ? galleryTrigger : searchTrigger;
    trigger.current?.focus({ preventScroll: true });
  }

  function selectReply(message) {
    setReply({ id: message.id, senderId: message.senderId, text: message.text.slice(0, 150), hasImage: Boolean(message.image) });
    textInput.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (picker === null) return;
    pickerPanel.current?.focus({ preventScroll: true });

    function dismiss(event) {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        pickerTrigger.current?.focus({ preventScroll: true });
      } else if (pickerPanel.current?.contains(event.target) || pickerTrigger.current?.contains(event.target)) {
        return;
      }
      setPicker(null);
    }
    document.addEventListener('keydown', dismiss, true);
    document.addEventListener('pointerdown', dismiss, true);
    return () => {
      document.removeEventListener('keydown', dismiss, true);
      document.removeEventListener('pointerdown', dismiss, true);
    };
  }, [picker]);

  useEffect(() => {
    const dialog = actionDialog.current;
    if (!action || !active) return;
    dialog.showModal();
    return () => dialog.close();
  }, [action, active]);

  function openAction(message, scope) {
    setPicker(null);
    setEditText(message.text);
    setAction({ message, scope });
  }

  async function submitAction(event) {
    event.preventDefault();
    if (!action || busyAction) return;
    const { message, scope } = action;
    setBusyAction(true);
    try {
      if (await changeMessage(message.id, { scope, text: editText })) {
        if (scope && reply?.id === message.id) setReply(null);
      }
      setAction(null);
    } finally {
      setBusyAction(false);
    }
  }

  function selectPhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError('Фото должно весить не больше 10 МБ.');
      return;
    }
    if (!/\.(jpe?g|png|webp|gif|avif)$/i.test(file.name) &&
        !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type)) {
      setAttachmentError('Выберите фото в формате JPEG, PNG, WebP, GIF или AVIF.');
      return;
    }
    if (attachment) releaseURL(attachment.preview);
    setAttachment({ file, preview: createURL(file) });
    setAttachmentError('');
  }

  function removePhoto() {
    if (attachment) releaseURL(attachment.preview);
    setAttachment(null);
    setAttachmentError('');
  }

  function togglePicker(value, event) {
    pickerTrigger.current = event.currentTarget;
    setPicker(previous => previous === value ? null : value);
  }

  function chooseEmoji(emoji) {
    setPicker(null);
    if (picker !== 'draft') {
      void react(picker, reactionMessage?.reactions?.[userId] === emoji ? null : emoji);
      pickerTrigger.current?.focus({ preventScroll: true });
      return;
    }
    const input = textInput.current;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    input.focus({ preventScroll: true });
    if (next.length > 2000) return;
    changeDraft(peerId, next);
    requestAnimationFrame(() => input.setSelectionRange(start + emoji.length, start + emoji.length));
  }

  async function dispatch(entry) {
    if (await send(entry) && entry.preview) releaseURL(entry.preview);
  }

  function submit(event) {
    event.preventDefault();
    const text = draft.trim();
    const validReply = replyOriginal && !replyOriginal.deletedAt;
    if (!chat?.canSend || sending || loadingWindow || (!text && !attachment) || text.length > 2000) return;
    shouldFollow.current = true;
    setNearBottom(true);
    changeDraft(peerId, '');
    setAttachment(null);
    setAttachmentError('');
    setPicker(null);
    setReply(null);
    void dispatch({
      text, clientId: crypto.randomUUID(), createdAt: new Date().toISOString(), senderId: userId,
      imageFile: attachment?.file, preview: attachment?.preview, reply: validReply ? reply : null
    });
  }

  const time = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year: 'numeric' });
  const delivered = new Set(chat?.messages.filter(message => message.senderId === userId).map(message => message.clientId));
  const pending = outbox.filter(message => !delivered.has(message.clientId));
  const messages = [...(chat?.messages ?? []), ...pending];

  return (
    <section ref={threadElement} className="chat-thread" aria-label={t('Переписка')}>
      <header className="chat-thread-header">
        {onBack ? (
          <button type="button" className="chat-back" onClick={onBack} aria-label={t('К списку диалогов')}>‹</button>
        ) : <Link className="chat-back" to="/messages" aria-label={t('К списку диалогов')}>‹</Link>}
        {chat && (
          <>
            <UserAvatar username={chat.peer.username} hasAvatar={chat.peer.hasAvatar} as="span" aria-hidden="true" />
            <Link className="chat-peer-link" to={'/users/' + encodeURIComponent(chat.peer.username)}>@{chat.peer.username}</Link>
            <button ref={searchTrigger} type="button" className="chat-reaction-action chat-search-trigger"
              aria-expanded={openPanel === 'search' && active} aria-label={t('Поиск в переписке')} title={t('Поиск в переписке')}
              onClick={() => setOpenPanel(openPanel === 'search' ? null : 'search')}><SearchIcon /></button>
            <button ref={galleryTrigger} type="button" className="chat-reaction-action chat-gallery-trigger"
              aria-haspopup="dialog" aria-label={t('Фото в переписке')} title={t('Фото в переписке')}
              aria-expanded={openPanel === 'gallery' && active} onClick={() => openGallery()}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <circle cx="9" cy="9" r="1.6" />
                <path d="m4 18 5-5 3 3 4-5 5 6" />
              </svg>
            </button>
            <button type="button" className="chat-block-button" disabled={changingBlock} onClick={toggleBlock}
              aria-label={blockLabel} title={blockLabel}>
              <span>{blockLabel}</span>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {chat.blockedByMe ? <path d="M4 12l5 5L20 6" /> : (
                  <><circle cx="12" cy="12" r="9" /><path d="m6 6 12 12" /></>
                )}
              </svg>
            </button>
          </>
        )}
      </header>
      {chat && openPanel === 'search' && active && (
        <ChatSearch peerId={peerId} userId={userId} username={chat.peer.username}
          onClose={closePanel} onSelect={jumpToMessage} busy={loadingWindow} />
      )}
      {chat && openPanel === 'gallery' && active && (
        <ChatGallery peerId={peerId} username={chat.peer.username} initialPhotoId={initialPhotoId}
          onClose={closePanel} onSelect={jumpToMessage} busy={loadingWindow} />
      )}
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
              <button type="button" className="chat-more" disabled={loadingOlder || loadingWindow} onClick={showOlder}>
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
                    data-message-id={message.id} data-deleted={Boolean(message.deletedAt)} data-highlighted={highlighted === message.id}>
                    {currentDate !== previousDate && <span className="chat-date">{currentDate}</span>}
                    {message.id === unreadStart && <span className="chat-unread-divider">{t('Непрочитанные')}</span>}
                    <div className="chat-message-row">
                      <div className="chat-bubble">
                        {message.reply && <ChatQuote reply={message.reply} userId={userId} username={chat.peer.username}
                          onClick={() => jumpToMessage(message.reply.id)} />}
                        {(message.image || message.preview) && (
                          <ChatPhoto peerId={peerId} messageId={message.id} image={message.image} preview={message.preview}
                            onOpen={message.id ? () => openGallery(message.id) : undefined} />
                        )}
                        {message.deletedAt ? <p className="chat-tombstone">{t('Сообщение удалено')}</p> : message.text && <p>{message.text}</p>}
                        <div className="chat-message-meta">
                          <time dateTime={message.createdAt}>{time.format(new Date(message.createdAt))}</time>
                          {message.editedAt && <span>{t('Изменено')}</span>}
                          {mine && !message.deletedAt && (
                            <span>{t(message.sending ? 'Отправляется…' : message.error ? 'Ошибка отправки'
                              : message.id <= chat.peerReadId ? 'Прочитано' : 'Отправлено')}</span>
                          )}
                        </div>
                        {message.error && (
                          <p className="chat-send-error">
                            {t(message.error)}
                            {chat.canSend && <button type="button" onClick={() => dispatch(message)} disabled={sending}>{t('Повторить')}</button>}
                          </p>
                        )}
                        {Object.keys(message.reactions ?? {}).length > 0 && (
                          <div className="chat-reactions" aria-label={t('Реакции')}>
                            {REACTIONS.filter(emoji => Object.values(message.reactions).includes(emoji)).map(emoji => (
                              <span key={emoji} data-own={message.reactions[userId] === emoji}>
                                {emoji} {Object.values(message.reactions).filter(value => value === emoji).length}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      {message.id && (
                        <div className="chat-message-tools">
                          {chat.canSend && !message.deletedAt && <><button type="button" className="chat-reaction-action" aria-label={t('Поставить реакцию')}
                            title={t('Поставить реакцию')} aria-expanded={picker === message.id}
                            onClick={event => togglePicker(message.id, event)}><ChatToolIcon /></button>
                          <button type="button" className="chat-reaction-action" aria-label={t('Ответить')}
                            title={t('Ответить')} onClick={() => selectReply(message)}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
                              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="m10 5-6 6 6 6M4 11h10a6 6 0 0 1 6 6v2" />
                            </svg>
                          </button></>}
                          <button type="button" className="chat-reaction-action chat-actions-trigger"
                            aria-label={t('Действия с сообщением')} title={t('Действия с сообщением')}
                            aria-expanded={actionsId === message.id}
                            onClick={event => togglePicker('actions:' + message.id, event)}>
                            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {chat.newerAvailable && (
              <button type="button" className="chat-more" disabled={loadingWindow} onClick={loadNewer}>
                {t('Загрузить следующие сообщения')}
              </button>
            )}
          </div>
          {chat.newerAvailable ? (
            <button type="button" className="btn-outline chat-new" disabled={loadingWindow} onClick={goToLatest}>
              {t('К последним сообщениям')}
            </button>
          ) : !nearBottom && lastIncoming > chat.ownReadId && (
            <button type="button" className="btn-outline chat-new" onClick={goToLatest}>{t('Новые сообщения')}</button>
          )}
          {chat.canSend ? (
            <form className="chat-composer" onSubmit={submit}>
              {replyPreview && (
                <div className="chat-reply-preview">
                  <ChatQuote reply={replyPreview} userId={userId} username={chat.peer.username} />
                  <button type="button" aria-label={t('Убрать цитату')} onClick={() => setReply(null)}><CloseIcon /></button>
                </div>
              )}
              {attachmentError && <p className="error chat-attachment-error" role="alert">{t(attachmentError)}</p>}
              {attachment && (
                <div className="chat-attachment">
                  <img src={attachment.preview} alt="" />
                  <span>{attachment.file.name}</span>
                  <button type="button" aria-label={t('Убрать фото')} onClick={removePhoto}><CloseIcon /></button>
                </div>
              )}
              <div className="chat-composer-row">
                <input ref={photoInput} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={selectPhoto} />
                <button type="button" className="chat-tool" aria-label={t('Прикрепить фото')} title={t('Прикрепить фото')}
                  onClick={() => photoInput.current.click()}><ChatToolIcon photo /></button>
                <textarea ref={textInput} rows={1} maxLength={2000} value={draft} onChange={event => changeDraft(peerId, event.target.value)}
                  aria-label={t('Сообщение')} placeholder={t('Сообщение…')}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      event.currentTarget.form.requestSubmit();
                    }
                  }} />
                <button type="button" className="chat-tool" aria-label={t('Выбрать эмодзи')} title={t('Выбрать эмодзи')}
                  aria-expanded={picker === 'draft'} onClick={event => togglePicker('draft', event)}><ChatToolIcon /></button>
                <button type="submit" className="chat-send" aria-label={t('Отправить')} title={t('Отправить')}
                  aria-keyshortcuts="Control+Enter Meta+Enter" disabled={sending || loadingWindow || (!draft.trim() && !attachment)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 19V5m-6 6 6-6 6 6" />
                  </svg>
                </button>
                {picker === 'draft' && (
                  <ChatEmojiPicker panelRef={pickerPanel} options={CHAT_EMOJIS} label={t('Выбрать эмодзи')} onSelect={chooseEmoji} />
                )}
              </div>
            </form>
          ) : <p className="hint chat-composer-notice">{t('Сейчас этому пользователю нельзя написать.')}</p>}
          {actionMessage && (
            <section ref={pickerPanel} tabIndex={-1} aria-label={t('Действия с сообщением')}
              className="chat-emoji-picker chat-reaction-picker chat-message-menu">
              {actionMessage.senderId === userId && chat.canSend && !actionMessage.deletedAt && (
                <button type="button" onClick={() => openAction(actionMessage, null)}>{t('Изменить')}</button>
              )}
              <button className="btn-danger" type="button" disabled={busyAction} onClick={async () => {
                setPicker(null);
                if (await changeMessage(actionMessage.id, { scope: 'me' }) && reply?.id === actionMessage.id) setReply(null);
              }}>{t('Удалить у себя')}</button>
              {actionMessage.senderId === userId && !actionMessage.deletedAt && (
                <button className="btn-danger" type="button" onClick={() => openAction(actionMessage, 'everyone')}>{t('Удалить у всех')}</button>
              )}
            </section>
          )}
          {reactionMessage && !reactionMessage.deletedAt && chat.canSend && (
            <ChatEmojiPicker panelRef={pickerPanel} options={REACTIONS} label={t('Выбрать реакцию')}
              selected={reactionMessage.reactions?.[userId]} onSelect={chooseEmoji} anchored />
          )}
        </>
      )}
      <dialog ref={actionDialog} className="chat-action-dialog"
        aria-label={t(action?.scope ? 'Удалить у всех' : 'Изменить сообщение')}
        onCancel={event => { event.preventDefault(); if (!busyAction) setAction(null); }}>
        {action && (
          <form onSubmit={submitAction}>
            <strong>{t(action.scope ? 'Удалить у всех' : 'Изменить сообщение')}</strong>
            {action.scope
              ? <p>{t('Сообщение исчезнет у обоих участников чата.')}</p>
              : <textarea aria-label={t('Сообщение')} autoFocus rows={3} maxLength={2000}
                  value={editText} onChange={event => setEditText(event.target.value)} />}
            <div className="chat-action-dialog-buttons">
              <button className="btn-outline" type="button" disabled={busyAction} onClick={() => setAction(null)}>{t('Отмена')}</button>
              <button className={action.scope ? 'chat-confirm-delete' : 'btn-main'} type="submit"
                disabled={busyAction || (!action.scope && !editText.trim() && !action.message.image)}>
                {t(action.scope ? 'Удалить' : 'Сохранить')}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
