import { useEffect, useEffectEvent, useState } from 'react';
import { fetchUnreadChatsAPI } from '../api';
import { socket } from '../socket';

export function useMessageRefresh(refresh, peerId, enabled = true) {
  const onRefresh = useEffectEvent(refresh);

  useEffect(() => {
    if (!enabled) return;
    let timer;
    let controller;

    function run(opening = false) {
      controller?.abort();
      controller = new AbortController();
      void onRefresh(controller.signal, opening);
    }

    function schedule(event) {
      if (event?.peerId && peerId && event.peerId !== peerId) return;
      clearTimeout(timer);
      timer = setTimeout(run, 45);
    }

    function onVisibility() {
      if (!document.hidden) schedule();
    }

    run(true);
    socket.on('messages:changed', schedule);
    socket.on('connect', schedule);
    window.addEventListener('focus', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      socket.off('messages:changed', schedule);
      socket.off('connect', schedule);
      window.removeEventListener('focus', schedule);
      window.removeEventListener('online', schedule);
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
