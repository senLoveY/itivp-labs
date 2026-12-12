import { useEffect, useRef, useState } from 'react';
import { assistPostAPI } from '../api';

export default function usePostAssistant(text, open) {
  const [view, setView] = useState(null);
  const request = useRef(null);
  const retryAt = useRef(0);
  const cache = useRef(new Map());

  useEffect(() => {
    const results = cache.current;
    return () => {
      request.current?.abort();
      request.current = null;
      results.clear();
    };
  }, [text, open]);

  function close() {
    request.current?.abort();
    request.current = null;
    setView(null);
  }

  function menu() {
    close();
    setView({ text });
  }

  async function ask(action, regenerate = false) {
    if (request.current || !text.trim()) return;
    if (!regenerate && cache.current.has(action)) {
      setView({ text, action, suggestion: cache.current.get(action) });
      return;
    }

    if (retryAt.current > Date.now()) {
      setView({ text, action, regenerate, retryAt: retryAt.current,
        error: 'Слишком много запросов. Попробуйте чуть позже.' });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setView({ text, action, pending: true });
    try {
      const { data } = await assistPostAPI(action, text, controller.signal);
      if (controller.signal.aborted) return;
      cache.current.set(action, data);
      setView({ text, action, suggestion: data });
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      if (response?.status === 429) {
        const seconds = Number(response.data?.retryAfterSeconds ?? response.headers?.['retry-after']);
        if (seconds > 0) retryAt.current = Date.now() + seconds * 1000;
      }
      setView({ text, action, regenerate, retryAt: retryAt.current,
        error: response?.data?.error || 'Не удалось получить подсказку.' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return { view: open && view?.text === text ? view : null, menu, ask, close };
}
