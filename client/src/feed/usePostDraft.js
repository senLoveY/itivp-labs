import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '../preferences/context';

const EMPTY = { id: null, text: '', tags: [], tagDraft: '', images: [] };

export default function usePostDraft() {
  const { draftStorage, loadError } = usePreferences();
  const [draft, setDraft] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const current = useRef(EMPTY);

  useEffect(() => {
    if (!draftStorage) return;
    let active = true;
    draftStorage.read()
      .then(saved => {
        if (!active) return;
        if (saved && current.current === EMPTY && typeof saved.id === 'string' &&
            typeof saved.text === 'string' && Array.isArray(saved.tags) &&
            saved.tags.every(tag => typeof tag === 'string') && typeof saved.tagDraft === 'string') {
          current.current = saved;
          setDraft(saved);
        }
      })
      .catch(() => { if (active) setStorageError(true); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [draftStorage]);

  function trackSave(promise) {
    promise?.then(() => setStorageError(false)).catch(() => setStorageError(true));
  }

  function update(patch) {
    const next = { ...current.current, ...patch, id: crypto.randomUUID?.() ?? null };
    current.current = next;
    setDraft(next);
    trackSave(draftStorage?.save(next.text || next.tags.length || next.tagDraft || next.images.length ? next : null));
  }

  function clear(expected) {
    if (expected && current.current !== expected) return;
    current.current = EMPTY;
    setDraft(EMPTY);
    trackSave(expected?.id ? draftStorage?.removeIfCurrent(expected.id) : draftStorage?.save(null));
  }

  return { draft, update, clear, ready: ready || loadError, storageError: storageError || loadError };
}
