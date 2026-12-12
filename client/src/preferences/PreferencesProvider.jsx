import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchPreferencesKeyAPI } from '../api';
import { PreferencesContext } from './context';
import { defaultPreferences, openPreferences } from './storage';
import { english } from './translations';
import { normalizeSearchHistory } from '../search/history';

export default function PreferencesProvider({ signedIn, children }) {
  const [storage, setStorage] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pendingSearches = useRef([]);
  const animateTheme = useRef(false);
  const animateLanguage = useRef(false);
  const { theme, language, searchHistory, notificationToasts } = preferences ?? storage?.initial ?? defaultPreferences;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetchPreferencesKeyAPI(controller.signal)
      .then(({ data }) => openPreferences(data))
      .then(opened => {
        if (controller.signal.aborted) return;
        const searches = pendingSearches.current;
        pendingSearches.current = [];
        setStorage(opened);
        if (searches.length) {
          setPreferences({
            ...opened.initial,
            searchHistory: normalizeSearchHistory([...searches, ...opened.initial.searchHistory])
          });
        }
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [signedIn, attempt]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const requested = animateTheme.current;
    animateTheme.current = false;
    root.dataset.theme = theme;
    if (!requested || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    root.dataset.themeTransition = '';
    const stop = () => { delete root.dataset.themeTransition; };
    const timer = setTimeout(stop, 250);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [theme]);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    const requested = animateLanguage.current;
    animateLanguage.current = false;
    if (!requested || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const labels = document.querySelectorAll('.settings-page h1, .settings-card-title, .settings-label, .side-nav .side-label');
    const animations = Array.from(labels, label =>
      label.animate?.([{ opacity: 0.62 }, { opacity: 1 }], { duration: 170, easing: 'ease-out' })
    );
    return () => animations.forEach(animation => animation?.cancel());
  }, [language]);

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
    animateTheme.current = true;
    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, theme: current.theme === 'light' ? 'dark' : 'light' };
    });
  }, [storage]);

  const toggleLanguage = useCallback(() => {
    if (!storage) return;
    animateLanguage.current = true;
    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, language: current.language === 'ru' ? 'en' : 'ru' };
    });
  }, [storage]);

  const rememberSearch = useCallback((query, type) => {
    const entry = { query, type };
    if (!storage) {
      pendingSearches.current = normalizeSearchHistory([entry, ...pendingSearches.current]);
      return;
    }

    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, searchHistory: normalizeSearchHistory([entry, ...current.searchHistory]) };
    });
  }, [storage]);

  const changeSearchHistory = useCallback(update => {
    if (!storage) return;
    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, searchHistory: update(current.searchHistory) };
    });
  }, [storage]);

  const changeNotificationToast = useCallback((type, enabled) => {
    if (!storage) return;
    setPreferences(previous => {
      const current = previous ?? storage.initial;
      return { ...current, notificationToasts: { ...current.notificationToasts, [type]: enabled } };
    });
  }, [storage]);

  const t = useCallback(text => language === 'en' && Object.hasOwn(english, text) ? english[text] : text, [language]);
  const value = useMemo(() => ({
    theme, language, toggleTheme, toggleLanguage, t, ready: Boolean(storage), loadError, saveError, retry,
    notificationToasts, changeNotificationToast, searchHistory, rememberSearch, changeSearchHistory, draftStorage: storage?.draftStorage
  }), [theme, language, toggleTheme, toggleLanguage, t, storage, loadError, saveError, retry,
    notificationToasts, changeNotificationToast, searchHistory, rememberSearch, changeSearchHistory]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
