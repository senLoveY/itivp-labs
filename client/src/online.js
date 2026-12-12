import { useEffect, useState } from 'react';
import { socket } from './socket';

const subscriptions = new Map();

socket.on('connect', () => {
  for (const id of subscriptions.keys()) socket.emit('presence:watch', id);
});

socket.on('disconnect', () => {
  for (const listeners of subscriptions.values()) {
    for (const listener of listeners) listener(false);
  }
});

socket.on('presence:status', ({ id, online }) => {
  for (const listener of subscriptions.get(id) ?? []) listener(online);
});

function subscribe(id, listener) {
  const existing = subscriptions.get(id);
  const listeners = existing ?? new Set();
  subscriptions.set(id, listeners);
  listeners.add(listener);
  if (socket.connected) socket.emit('presence:watch', id);

  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    subscriptions.delete(id);
    if (socket.connected) socket.emit('presence:unwatch', id);
  };
}

export function useOnlinePresence(id, target) {
  const [presence, setPresence] = useState(null);

  useEffect(() => {
    const element = target.current;
    if (!element || !Number.isInteger(id)) return;
    let unsubscribe;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        unsubscribe ??= subscribe(id, online => setPresence({ id, online }));
      } else if (unsubscribe) {
        unsubscribe();
        unsubscribe = undefined;
        setPresence(null);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      unsubscribe?.();
    };
  }, [id, target]);

  return presence?.id === id && presence.online;
}
