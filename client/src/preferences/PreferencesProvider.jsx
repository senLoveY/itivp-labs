import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchPreferencesKeyAPI } from '../api';
import { PreferencesContext } from './context';
import { defaultPreferences, openPreferences } from './storage';
import { english } from './translations';

export default function PreferencesProvider({ signedIn, children }) {
  const [storage, setStorage] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { theme, language } = preferences ?? storage?.initial ?? defaultPreferences;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetchPreferencesKeyAPI(controller.signal)
      .then(({ data }) => openPreferences(data))
      .then(opened => { if (!controller.signal.aborted) setStorage(opened); })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [signedIn, attempt]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = language;
  }, [theme, language]);

  useEffect(() => {
    if (!storage || !preferences) return;
    let active = true;
    storage.save(preferences)
      .then(() => { if (active) setSaveError(false); })
      .catch(() => { if (active) setSaveError(true); });
    return () => { active = false; };
  }, [preferences, storage]);

  const retry = useCallback(() => {
    setLoadError(false);
    setAttempt(value => value + 1);
  }, []);

  const toggleTheme = useCallback(() => {
    if (!storage) return;
    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, theme: current.theme === 'light' ? 'dark' : 'light' };
    });
  }, [storage]);

  const toggleLanguage = useCallback(() => {
    if (!storage) return;
    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, language: current.language === 'ru' ? 'en' : 'ru' };
    });
  }, [storage]);

  const t = useCallback(text => language === 'en' && Object.hasOwn(english, text) ? english[text] : text, [language]);
  const value = useMemo(() => ({
    theme, language, toggleTheme, toggleLanguage, t, ready: Boolean(storage), loadError, saveError, retry
  }), [theme, language, toggleTheme, toggleLanguage, t, storage, loadError, saveError, retry]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
