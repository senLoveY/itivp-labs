import { usePreferences } from './context';
import SettingsChoice from '../settings/SettingsChoice';

function ThemeIcon({ dark }) {
  return (
    <svg className="settings-theme-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dark ? <path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z" /> : (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </>
      )}
    </svg>
  );
}

export default function PreferencesControls() {
  const { theme, language, toggleTheme, toggleLanguage, t, ready, loadError, saveError, retry } = usePreferences();

  if (loadError) {
    return (
      <div className="settings-feedback">
        <p className="settings-error" role="alert">{t('Не удалось открыть настройки.')}</p>
        <button className="settings-button" type="button" onClick={retry}>{t('Повторить')}</button>
      </div>
    );
  }

  return (
    <>
      <SettingsChoice label={t('Тема')} value={theme} onChange={toggleTheme} disabled={!ready}
        options={[
          { value: 'light', label: t('Светлая'), icon: <ThemeIcon /> },
          { value: 'dark', label: t('Тёмная'), icon: <ThemeIcon dark /> }
        ]} />
      <SettingsChoice label={t('Язык')} value={language} onChange={toggleLanguage} disabled={!ready}
        options={[
          { value: 'ru', label: 'Русский', lang: 'ru' },
          { value: 'en', label: 'English', lang: 'en' }
        ]} />
      {saveError && <p className="settings-error settings-row" role="status">{t('Не удалось сохранить настройки.')}</p>}
    </>
  );
}
