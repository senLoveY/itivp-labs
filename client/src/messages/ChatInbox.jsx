import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchChatsAPI, searchPeopleAPI } from '../api';
import Loader from '../components/Loader';
import UserAvatar from '../components/UserAvatar';
import { usePreferences } from '../preferences/context';
import { useMessageRefresh } from './useMessageRefresh';

function combineChats(previous, incoming) {
  const chats = new Map(previous.map(chat => [chat.peerId, chat]));
  for (const chat of incoming) {
    if ((chats.get(chat.peerId)?.lastMessageId ?? 0) <= chat.lastMessageId) chats.set(chat.peerId, chat);
  }
  return [...chats.values()].sort((a, b) => b.lastMessageId - a.lastMessageId);
}

function ConversationLink({ peerId, active, onSelect, onFollow, children }) {
  if (onSelect) return <button type="button" className="chat-list-link" onClick={() => onSelect(peerId)}>{children}</button>;
  return <Link className="chat-list-link" to={'/messages/' + peerId} aria-current={active ? 'page' : undefined}
    onClick={onFollow}>{children}</Link>;
}

export default function ChatInbox({ userId, activePeerId, active = true, onSelectPeer, compact = false }) {
  const { t, language } = usePreferences();
  const [results, setResults] = useState(null);
  const [contacts, setContacts] = useState(null);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [value, setValue] = useState('');
  const query = value.trim();
  const pages = useRef(1);

  useMessageRefresh(async signal => {
    try {
      let chats = [];
      let hasMore = true;
      for (let page = 0; page < pages.current && hasMore; page++) {
        const { data } = await fetchChatsAPI(chats.at(-1)?.lastMessageId, signal);
        if (signal.aborted) return;
        chats = combineChats(chats, data.chats);
        hasMore = data.hasMore;
      }
      setResults({ chats, hasMore });
      setError(false);
    } catch {
      if (!signal.aborted) setError(true);
    }
  }, undefined, active);

  useEffect(() => {
    if (!active || !query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await searchPeopleAPI(query, 0, controller.signal);
        if (!controller.signal.aborted) setContacts({ query, people: data.people.filter(person => person.id !== userId) });
      } catch {
        if (!controller.signal.aborted) setContacts({ query, error: true, people: [] });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, query, userId]);

  function retry() {
    setError(false);
    pages.current = 1;
    fetchChatsAPI()
      .then(({ data }) => setResults(data))
      .catch(() => setError(true));
  }

  async function more() {
    if (!results?.hasMore || loadingMore) return;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const { data } = await fetchChatsAPI(results.chats.at(-1).lastMessageId);
      pages.current += 1;
      setResults(previous => ({
        chats: combineChats(previous.chats, data.chats), hasMore: data.hasMore
      }));
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  const time = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' });
  const contactsReady = contacts?.query === query;

  return (
    <aside className="chat-inbox" aria-label={t('Сообщения')}>
      <header className="chat-inbox-header">
        {!compact && <h1>{t('Сообщения')}</h1>}
        <input type="search" value={value} onChange={event => setValue(event.target.value)} maxLength={25}
          aria-label={t('Найти собеседника по нику')} placeholder={t('Найти собеседника по нику')} />
      </header>
      <div className="chat-inbox-scroll">
        {query ? (
          !contactsReady ? <Loader /> : contacts.error ? <p className="error chat-notice">{t('Не удалось найти людей.')}</p> : (
            contacts.people.length ? (
              <ul className="chat-list">
                {contacts.people.map(person => (
                  <li key={person.id}>
                    <ConversationLink peerId={person.id} active={person.id === activePeerId}
                      onSelect={onSelectPeer} onFollow={() => setValue('')}>
                      <UserAvatar username={person.username} hasAvatar={person.hasAvatar} as="span" aria-hidden="true" />
                      <span className="chat-list-copy"><strong>@{person.username}</strong></span>
                    </ConversationLink>
                  </li>
                ))}
              </ul>
            ) : <p className="hint chat-notice">{t('Никого не найдено')}</p>
          )
        ) : (
          <>
            {!results && !error && <Loader />}
            {error && <p className="error chat-notice">{t('Не удалось загрузить список диалогов.')} <button type="button" onClick={retry}>{t('Повторить')}</button></p>}
            {results && !results.chats.length && <p className="hint chat-notice">{t('Найди пользователя по нику, чтобы начать диалог.')}</p>}
            {!!results?.chats.length && (
              <ul className="chat-list">
                {results.chats.map(chat => (
                  <li key={chat.peerId}>
                    <ConversationLink peerId={chat.peerId} active={chat.peerId === activePeerId} onSelect={onSelectPeer}>
                      <UserAvatar username={chat.username} hasAvatar={chat.hasAvatar} as="span" aria-hidden="true" />
                      <span className="chat-list-copy">
                        <span className="chat-list-heading">
                          <strong>@{chat.username}</strong>
                          {chat.unread && <span className="chat-unread-dot" aria-label={t('Новые сообщения')} />}
                          <time dateTime={chat.createdAt}>
                            {(new Date(chat.createdAt).toDateString() === new Date().toDateString() ? time : date).format(new Date(chat.createdAt))}
                          </time>
                        </span>
                        <span className="chat-preview">{chat.senderId === userId ? t('Вы:') + ' ' : ''}{chat.deletedAt ? t('Сообщение удалено') : chat.text || (chat.hasImage && t('Фото'))}</span>
                      </span>
                    </ConversationLink>
                  </li>
                ))}
              </ul>
            )}
            {moreError && <p className="error chat-notice">{t('Не удалось загрузить список диалогов.')}</p>}
            {results?.hasMore && <button className="chat-more" type="button" onClick={more} disabled={loadingMore}>{t('Показать ещё')}</button>}
          </>
        )}
      </div>
    </aside>
  );
}
