import { usePreferences } from './context';

export default function PreferencesControls() {
  const { theme, language, toggleTheme, toggleLanguage, t, ready, loadError, saveError, retry } = usePreferences();
  const themeLabel = t(theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  const languageLabel = language === 'ru' ? 'Switch to English' : 'Переключить на русский';

  if (loadError) {
    return <button className="preferences-retry" type="button" onClick={retry}
      title={t('Не удалось открыть настройки.')} aria-label={t('Повторить загрузку настроек')}>↻</button>;
  }

  return (
    <>
      <div className="preferences-controls">
        <button type="button" onClick={toggleTheme} title={themeLabel} aria-label={themeLabel} disabled={!ready}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {theme === 'dark' ? (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42" />
              </>
            ) : <path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z" />}
          </svg>
        </button>
        <button type="button" onClick={toggleLanguage} title={languageLabel} aria-label={languageLabel} disabled={!ready}>
          {language.toUpperCase()}
        </button>
      </div>
      {saveError && <p className="error preferences-error" role="status">{t('Не удалось сохранить настройки.')}</p>}
    </>
  );
}
