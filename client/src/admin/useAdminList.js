import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export default function useAdminList(fetchList, filters) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [revision, setRevision] = useState(0);
  const search = params.get('q') ?? '';
  const page = Math.max(1, Math.min(100000, Math.floor(Number(params.get('page')) || 1)));
  const query = new URLSearchParams({ page, search });
  for (const [name, values] of Object.entries(filters)) {
    const value = params.get(name);
    if (values.includes(value)) query.set(name, value);
  }
  const key = query.toString();
  const requestId = key + ':' + revision;
  const loading = outcome?.id !== requestId;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await fetchList(Object.fromEntries(new URLSearchParams(key)), controller.signal);
        if (controller.signal.aborted) return;
        if (page > data.pages) {
          setParams(previous => {
            const next = new URLSearchParams(previous);
            if (data.pages > 1) next.set('page', data.pages);
            else next.delete('page');
            return next;
          }, { replace: true });
          return;
        }
        setData(data);
        setOutcome({ id: requestId });
      } catch (error) {
        if (!controller.signal.aborted) setOutcome({ id: requestId, error: error.response?.data?.error || 'Сервер недоступен' });
      }
    }, search ? 240 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchList, key, page, requestId, search, setParams]);

  function change(name, value) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value && !(name === 'page' && value === 1)) next.set(name, value);
      else next.delete(name);
      if (name !== 'page') next.delete('page');
      return next;
    }, { replace: name === 'q', preventScrollReset: true });
  }

  return {
    data, loading, error: loading ? '' : outcome?.error, search, page,
    filter: name => query.get(name) ?? '',
    change, refresh: () => setRevision(value => value + 1)
  };
}
