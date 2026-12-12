import { useEffect, useRef, useState } from 'react';
import { searchChatAPI } from '../api';
import CloseIcon from '../components/CloseIcon';
import Loader from '../components/Loader';
import { usePreferences } from '../preferences/context';
import { useMessageRefresh } from './useMessageRefresh';

function ChatSearchResults({ peerId, userId, username, query, onSelect, busy }) {
  const { t, language } = usePreferences();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  const [jumpError, setJumpError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jumping, setJumping] = useState(false);
  const moreRequest = useRef(null);
  const version = useRef(0);

  useMessageRefresh(async signal => {
    const current = ++version.current;
    try {
      const { data } = await searchChatAPI(peerId, query, undefined, signal);
      if (signal.aborted || current !== version.current) return;
      moreRequest.current?.abort();
      setPage(data);
      setError(false);
      setLoadingMore(false);
    } catch {
      if (!signal.aborted) setError(true);
    }
  }, peerId);

  useEffect(() => () => moreRequest.current?.abort(), []);

  async function loadMore() {
    if (!page?.nextBefore || loadingMore) return;
    const controller = new AbortController();
    const current = version.current;
    moreRequest.current = controller;
    setLoadingMore(true);
    setError(false);
    try {
      const { data } = await searchChatAPI(peerId, query, page.nextBefore, controller.signal);
      if (controller.signal.aborted || current !== version.current) return;
      setPage(previous => ({ ...data, messages: [...previous.messages, ...data.messages] }));
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  async function open(id) {
    setJumpError(false);
    setJumping(true);
    try {
      if (!await onSelect(id)) setJumpError(true);
    } finally {
      setJumping(false);
    }
  }

  const formattedDate = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' });
  return (
    <div className="chat-search-results">
      {!page && !error && <Loader />}
      {error && <p className="error" role="alert">{t('Не удалось найти сообщения.')}</p>}
      {jumpError && <p className="error" role="alert">{t('Сообщение больше недоступно.')}</p>}
      {page?.messages.length === 0 && <p className="hint" role="status">{t('Сообщений не найдено')}</p>}
      {!!page?.messages.length && (
        <ul>
          {page.messages.map(message => (
            <li key={message.id}>
              <button type="button" onClick={() => open(message.id)} disabled={busy || jumping}>
                <span className="chat-search-result-meta">
                  <strong>{message.senderId === userId ? t('Вы') : '@' + username}</strong>
                  <time dateTime={message.createdAt}>{formattedDate.format(new Date(message.createdAt))}</time>
                </span>
                <span className="chat-search-snippet">{message.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {page?.nextBefore && (
        <button type="button" className="chat-more" disabled={loadingMore} onClick={loadMore}>
          {t('Показать ещё')}
        </button>
      )}
    </div>
  );
}

export default function ChatSearch({ peerId, userId, username, onClose, onSelect, busy }) {
  const { t } = usePreferences();
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState('');
  const query = input.trim();

  useEffect(() => {
    if (!query) return;
    const timer = setTimeout(() => setSubmitted(query), 240);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <section className="chat-search" aria-label={t('Поиск в переписке')} onKeyDown={event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    }}>
      <div className="chat-search-input">
        <input type="search" autoFocus aria-label={t('Поиск в переписке')} placeholder={t('Найти сообщение…')}
          value={input} onChange={event => setInput(event.target.value)} maxLength={200} />
        <button type="button" className="chat-reaction-action" aria-label={t('Закрыть окно')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {query && submitted === query && (
        <ChatSearchResults key={query} query={query} peerId={peerId} userId={userId}
          username={username} busy={busy} onSelect={async id => {
            const found = await onSelect(id);
            if (found) onClose();
            return found;
          }} />
      )}
    </section>
  );
}
