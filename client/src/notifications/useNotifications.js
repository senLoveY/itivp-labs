import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { fetchNotificationsAPI, readNotificationsAPI } from '../api';
import { usePreferences } from '../preferences/context';
import displayUsername from '../profile/displayUsername';
import { socket } from '../socket';

import { notificationTitles } from './types';

export default function useNotifications(enabled, onToast) {
  const { t, ready, notificationToasts } = usePreferences();
  const [snapshot, setSnapshot] = useState({ items: [], unread: 0 });
  const refresh = useRef(null);
  const notify = useEffectEvent(notification => {
    if (!ready || notificationToasts[notification.type] === false) return;
    const title = t(notificationTitles[notification.type] ?? notification.type);
    const separator = notification.type === 'follow' ? '·' : t('от');
    onToast(`${title} ${separator} ${displayUsername(notification.from, t)}`);
  });

  useEffect(() => {
    if (!enabled) return;
    let controller;
    let timer;

    function load() {
      const current = new AbortController();
      controller = current;
      fetchNotificationsAPI(current.signal)
        .then(({ data }) => {
          if (!current.signal.aborted) setSnapshot({ items: data.notifications, unread: data.unread });
        })
        .catch(() => {});
    }

    function schedule() {
      controller?.abort();
      clearTimeout(timer);
      timer = setTimeout(load, 45);
    }

    function receive(notification) {
      notify(notification);
      schedule();
    }

    function onVisibility() {
      if (!document.hidden) schedule();
    }

    refresh.current = schedule;
    socket.on('connect', schedule);
    socket.on('notification', receive);
    socket.on('notifications:read', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', onVisibility);
    load();

    return () => {
      refresh.current = null;
      clearTimeout(timer);
      controller?.abort();
      socket.off('connect', schedule);
      socket.off('notification', receive);
      socket.off('notifications:read', schedule);
      window.removeEventListener('online', schedule);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled]);

  const markAllRead = useCallback(async () => {
    try {
      await readNotificationsAPI();
      refresh.current?.();
    } catch { /* Leave unread items visible when the request fails. */ }
  }, []);

  return { ...snapshot, markAllRead };
}
