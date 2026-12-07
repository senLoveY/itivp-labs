import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { preferencesKey, readPreferences, writeStorage } from '../state/storage';
import { english } from './translations';

export const PreferencesContext = createContext(null);
export const usePreferences = () => useContext(PreferencesContext);

export function PreferencesProvider({ children }) {
  const [preferences, setPreferences] = useState(readPreferences);
  const { theme, language } = preferences;
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = language;
    setStorageError(!writeStorage(preferencesKey, preferences));
  }, [preferences, theme, language]);

  const toggleTheme = useCallback(() => setPreferences(previous => ({
    ...previous, theme: previous.theme === 'light' ? 'dark' : 'light'
  })), []);
  const toggleLanguage = useCallback(() => setPreferences(previous => ({
    ...previous, language: previous.language === 'ru' ? 'en' : 'ru'
  })), []);
  const t = useCallback(text => language === 'en' ? (english[text] ?? text) : text, [language]);
  const value = useMemo(() => ({ theme, language, toggleTheme, toggleLanguage, t, storageError }),
    [theme, language, toggleTheme, toggleLanguage, t, storageError]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
