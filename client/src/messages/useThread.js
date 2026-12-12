import { useEffect, useRef, useState } from 'react';
import { blockMessagesAPI, deleteChatMessageAPI, editChatMessageAPI, fetchChatAPI, fetchChatMessagesAPI, markChatReadAPI, reactToMessageAPI, sendMessageAPI, unblockMessagesAPI } from '../api';
import { socket } from '../socket';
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
  const oldest = useRef(null);
  const retryRefresh = useRef(null);
  const oldestRequest = useRef(null);
  const windowRequest = useRef(null);
  const windowGap = useRef(false);
  const openingPending = useRef(true);
  const refreshVersion = useRef(0);
  const sentReadId = useRef(0);
  const reacting = useRef(false);
  const historyPending = useRef(false);
  const [chat, setChat] = useState(null);
  const [outbox, setOutbox] = useState([]);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadingWindow, setLoadingWindow] = useState(false);
  const [unreadStart, setUnreadStart] = useState(null);
  const [openingVersion, setOpeningVersion] = useState(0);
  const [changingBlock, setChangingBlock] = useState(false);

  function applyPage(data, { olderAvailable, newerAvailable, replace = false } = {}) {
    if (replace) oldest.current = data.messages[0]?.id ?? null;
    setChat(previous => ({
      ...data,
      olderAvailable: olderAvailable ?? previous?.olderAvailable ?? false,
      newerAvailable: newerAvailable ?? previous?.newerAvailable ?? false,
      messages: replace ? data.messages : mergeMessages(previous?.messages ?? [], data.messages),
      ownReadId: Math.max(previous?.ownReadId ?? 0, data.ownReadId),
      peerReadId: Math.max(previous?.peerReadId ?? 0, data.peerReadId)
    }));
  }

  async function refresh(signal, opening = false, history = false) {
    if (opening) openingPending.current = true;
    historyPending.current ||= history;
    if (windowRequest.current) return;
    const version = ++refreshVersion.current;
    try {
      if (historyPending.current && chat?.messages.length) {
        const ids = chat.messages.map(message => message.id);
        const requests = [];
        for (let i = 0; i < ids.length; i += 100) {
          requests.push(fetchChatMessagesAPI(peerId, ids.slice(i, i + 100), signal));
        }
        const responses = await Promise.all(requests);
        if (signal.aborted || version !== refreshVersion.current) return;
        const requested = new Set(ids);
        const received = new Map(responses.flatMap(({ data }) => data.messages).map(message => [message.id, message]));
        setChat(previous => previous && {
          ...previous,
          messages: previous.messages.flatMap(message => requested.has(message.id) ? received.get(message.id) ?? [] : message)
        });
        setUnreadStart(id => requested.has(id) && (!received.has(id) || received.get(id).deletedAt) ? null : id);
      }
      historyPending.current = false;
      let after = openingPending.current ? null : latest.current;
      let hasMore;
      do {
        const { data } = await fetchChatAPI(peerId, after === null ? { unread: true } : { after }, signal);
        if (signal.aborted || version !== refreshVersion.current) return;
        if (after === null) {
          openingPending.current = false;
          setUnreadStart(data.firstUnreadId ?? null);
          if (latest.current !== null && !data.firstUnreadId) {
            after = latest.current;
            hasMore = true;
            continue;
          }
          windowGap.current = Boolean(data.hasNewer);
          setOpeningVersion(value => value + 1);
          applyPage(data, { olderAvailable: data.hasMore, newerAvailable: windowGap.current, replace: true });
        } else if (windowGap.current) {
          applyPage({ ...data, messages: [] });
          break;
        } else {
          applyPage(data);
        }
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

  function applyReaction({ messageId, actorId, emoji }) {
    setChat(previous => previous && {
      ...previous,
      messages: previous.messages.map(message => {
        if (message.id !== messageId || message.deletedAt || (message.reactions?.[actorId] ?? null) === emoji) return message;
        const reactions = { ...message.reactions };
        if (emoji === null) delete reactions[actorId];
        else reactions[actorId] = emoji;
        return { ...message, reactions };
      })
    });
  }

  useEffect(() => {
    function onReaction(event) {
      if (event.peerId === peerId) applyReaction(event);
    }
    socket.on('messages:reaction', onReaction);
    return () => socket.off('messages:reaction', onReaction);
  }, [peerId]);

  function reload(history = false) {
    retryRefresh.current?.abort();
    retryRefresh.current = new AbortController();
    void refresh(retryRefresh.current.signal, false, history === true);
  }

  useEffect(() => () => {
    retryRefresh.current?.abort();
    oldestRequest.current?.abort();
    windowRequest.current?.abort();
  }, []);

  async function loadOlder() {
    if (!chat?.olderAvailable || loadingOlder || windowRequest.current) return;
    const controller = new AbortController();
    oldestRequest.current = controller;
    setLoadingOlder(true);
    try {
      const { data } = await fetchChatAPI(peerId, { before: oldest.current }, controller.signal);
      if (!controller.signal.aborted) {
        oldest.current = data.messages[0]?.id ?? oldest.current;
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

  async function loadWindow(params, append = false) {
    if (windowRequest.current) return false;
    const controller = new AbortController();
    windowRequest.current = controller;
    refreshVersion.current++;
    oldestRequest.current?.abort();
    setLoadingOlder(false);
    setLoadingWindow(true);
    let refreshAfter = false;
    try {
      const { data } = await fetchChatAPI(peerId, params, controller.signal);
      if (controller.signal.aborted) return false;
      latest.current = data.messages.at(-1)?.id ?? (append ? latest.current : 0);
      windowGap.current = Boolean(append ? data.hasMore : data.hasNewer);
      refreshAfter = !windowGap.current;
      applyPage(data, {
        olderAvailable: append ? undefined : data.hasMore,
        newerAvailable: windowGap.current,
        replace: !append
      });
      setError('');
      return true;
    } catch (error) {
      if (!controller.signal.aborted) setError(chatError(error, params.around
        ? 'Исходное сообщение недоступно.' : 'Не удалось загрузить переписку.'));
      return false;
    } finally {
      windowRequest.current = null;
      if (!controller.signal.aborted) {
        setLoadingWindow(false);
        if (refreshAfter || historyPending.current) reload();
      }
    }
  }

  function loadNewer() {
    return loadWindow({ after: latest.current }, true);
  }

  async function send(entry) {
    setOutbox(previous => [...previous.filter(message => message.clientId !== entry.clientId), { ...entry, sending: true }]);
    try {
      const { data } = await sendMessageAPI(peerId, {
        text: entry.text, clientId: entry.clientId, replyToId: entry.reply?.id
      }, entry.imageFile);
      setOutbox(previous => previous.filter(message => message.clientId !== entry.clientId));
      if (windowGap.current) void loadWindow({});
      else {
        setChat(previous => previous && { ...previous, messages: mergeMessages(previous.messages, [data]) });
        reload();
      }
      return true;
    } catch (error) {
      setOutbox(previous => previous.map(message => message.clientId === entry.clientId
        ? { ...message, sending: false, error: chatError(error, 'Не удалось отправить сообщение.') } : message));
      if (error.response?.status === 403) reload();
      return false;
    }
  }

  async function changeMessage(messageId, { scope, text }) {
    try {
      if (scope) await deleteChatMessageAPI(peerId, messageId, scope);
      else await editChatMessageAPI(peerId, messageId, text);
      reload(true);
      return true;
    } catch (error) {
      setError(chatError(error, scope ? 'Не удалось удалить сообщение.' : 'Не удалось изменить сообщение.'));
      return false;
    }
  }

  async function react(messageId, emoji) {
    if (reacting.current) return;
    reacting.current = true;
    try {
      const { data } = await reactToMessageAPI(peerId, messageId, emoji);
      applyReaction(data);
    } catch (error) {
      setError(chatError(error, 'Не удалось сохранить реакцию.'));
    } finally {
      reacting.current = false;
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

  return {
    chat, outbox, send, react, changeMessage, error, unavailable, loadingOlder, loadOlder, loadingWindow, loadWindow, loadNewer,
    unreadStart, openingVersion, markRead, reload, changingBlock, toggleBlock
  };
}
