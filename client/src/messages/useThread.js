import { useEffect, useRef, useState } from 'react';
import { blockMessagesAPI, fetchChatAPI, markChatReadAPI, sendMessageAPI, unblockMessagesAPI } from '../api';
import { useMessageRefresh } from './useMessageRefresh';

function mergeMessages(existing, received) {
  const messages = new Map(existing.map(message => [message.id, message]));
  for (const message of received) messages.set(message.id, message);
  return [...messages.values()].sort((a, b) => a.id - b.id);
}

export function chatError(error, fallback) {
  return error.response?.data?.error || fallback;
}

export default function useThread(peerId, active) {
  const latest = useRef(null);
  const retryRefresh = useRef(null);
  const oldestRequest = useRef(null);
  const refreshVersion = useRef(0);
  const sentReadId = useRef(0);
  const [chat, setChat] = useState(null);
  const [outbox, setOutbox] = useState([]);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [changingBlock, setChangingBlock] = useState(false);

  function applyPage(data, olderAvailable) {
    setChat(previous => ({
      ...data,
      olderAvailable: olderAvailable ?? previous?.olderAvailable ?? false,
      messages: mergeMessages(previous?.messages ?? [], data.messages),
      ownReadId: Math.max(previous?.ownReadId ?? 0, data.ownReadId),
      peerReadId: Math.max(previous?.peerReadId ?? 0, data.peerReadId)
    }));
  }

  async function refresh(signal) {
    const version = ++refreshVersion.current;
    try {
      let after = latest.current;
      let hasMore;
      do {
        const { data } = await fetchChatAPI(peerId, { after: after ?? undefined }, signal);
        if (signal.aborted || version !== refreshVersion.current) return;
        applyPage(data, after === null ? data.hasMore : undefined);
        hasMore = after !== null && data.hasMore;
        after = data.messages.at(-1)?.id ?? after ?? 0;
        latest.current = after;
      } while (hasMore && !signal.aborted);
      setError('');
      setUnavailable(false);
    } catch (error) {
      if (signal.aborted || version !== refreshVersion.current) return;
      const missing = error.response?.status === 404;
      setUnavailable(missing);
      setError(chatError(error, missing ? 'Собеседник недоступен.' : 'Не удалось загрузить переписку.'));
      if (latest.current === null && missing) setChat(null);
    }
  }

  useMessageRefresh(refresh, peerId, active);

  function reload() {
    retryRefresh.current?.abort();
    retryRefresh.current = new AbortController();
    void refresh(retryRefresh.current.signal);
  }

  useEffect(() => () => {
    retryRefresh.current?.abort();
    oldestRequest.current?.abort();
  }, []);

  async function loadOlder() {
    if (!chat?.olderAvailable || loadingOlder) return;
    const controller = new AbortController();
    oldestRequest.current = controller;
    setLoadingOlder(true);
    try {
      const { data } = await fetchChatAPI(peerId, { before: chat.messages[0].id }, controller.signal);
      if (!controller.signal.aborted) {
        setChat(previous => ({
          ...previous, olderAvailable: data.hasMore, messages: mergeMessages(previous.messages, data.messages)
        }));
        setError('');
        return data.messages.length > 0;
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(chatError(error, 'Не удалось загрузить переписку.'));
    } finally {
      if (!controller.signal.aborted) setLoadingOlder(false);
    }
  }

  async function send(entry) {
    setOutbox(previous => [...previous.filter(message => message.clientId !== entry.clientId), { ...entry, sending: true }]);
    try {
      const { data } = await sendMessageAPI(peerId, { text: entry.text, clientId: entry.clientId });
      setChat(previous => previous && { ...previous, messages: mergeMessages(previous.messages, [data]) });
      setOutbox(previous => previous.filter(message => message.clientId !== entry.clientId));
      reload();
    } catch (error) {
      setOutbox(previous => previous.map(message => message.clientId === entry.clientId
        ? { ...message, sending: false, error: chatError(error, 'Не удалось отправить сообщение.') } : message));
      if (error.response?.status === 403) reload();
    }
  }

  async function markRead(id) {
    if (!id || id <= (chat?.ownReadId ?? 0) || id <= sentReadId.current) return;
    sentReadId.current = id;
    try {
      const { data } = await markChatReadAPI(peerId, id);
      setChat(previous => previous && { ...previous, ownReadId: Math.max(previous.ownReadId, data.ownReadId) });
    } catch {
      if (sentReadId.current === id) sentReadId.current = 0;
    }
  }

  async function toggleBlock() {
    if (!chat || changingBlock) return;
    setChangingBlock(true);
    try {
      const change = chat.blockedByMe ? unblockMessagesAPI : blockMessagesAPI;
      await change(peerId);
      reload();
    } catch (error) {
      setError(chatError(error, 'Не удалось изменить блокировку.'));
    } finally {
      setChangingBlock(false);
    }
  }

  return { chat, outbox, send, error, unavailable, loadingOlder, loadOlder, markRead, reload, changingBlock, toggleBlock };
}
