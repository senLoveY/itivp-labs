import { useEffect, useRef, useState } from 'react';
import { assistPostAPI } from '../api';

export default function usePostAssistant(text, open) {
  const [view, setView] = useState(null);
  const request = useRef(null);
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
      setView({ text, action, regenerate, error: error.response?.data?.error || 'Не удалось получить подсказку.' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return { view: open && view?.text === text ? view : null, menu, ask, close };
}
