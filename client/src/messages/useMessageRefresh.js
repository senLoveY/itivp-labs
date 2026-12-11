import { useEffect, useEffectEvent, useState } from 'react';
import { fetchUnreadChatsAPI } from '../api';
import { socket } from '../socket';

export function useMessageRefresh(refresh, peerId, enabled = true) {
  const onRefresh = useEffectEvent(refresh);

  useEffect(() => {
    if (!enabled) return;
    let timer;
    let controller;
    let pendingHistory = false;

    function run(opening = false) {
      controller?.abort();
      controller = new AbortController();
      const history = pendingHistory || opening;
      pendingHistory = false;
      void onRefresh(controller.signal, opening, history);
    }

    function schedule(event) {
      if (event?.peerId && peerId && event.peerId !== peerId) return;
      pendingHistory ||= Boolean(event?.history);
      clearTimeout(timer);
      timer = setTimeout(run, 45);
    }

    function reconnect() {
      schedule({ history: true });
    }

    function onVisibility() {
      if (!document.hidden) reconnect();
    }

    run(true);
    socket.on('messages:changed', schedule);
    socket.on('connect', reconnect);
    window.addEventListener('focus', reconnect);
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      socket.off('messages:changed', schedule);
      socket.off('connect', reconnect);
      window.removeEventListener('focus', reconnect);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [peerId, enabled]);
}

export function useUnreadChats(enabled) {
  const [unread, setUnread] = useState(0);
  useMessageRefresh(async signal => {
    try {
      const { data } = await fetchUnreadChatsAPI(signal);
      if (!signal.aborted) setUnread(data.unread);
    } catch { /* Retry on reconnect or the next change. */ }
  }, undefined, enabled);
  return unread;
}
