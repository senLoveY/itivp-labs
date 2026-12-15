import { useEffect, useState } from 'react';
import { fetchMutedUsersAPI, unmuteUserAPI } from '../api';
import { clearCache } from '../cache';
import Loader from '../components/Loader';
import { usePreferences } from '../preferences/context';
import PreferencesControls from '../preferences/PreferencesControls';
import NotificationSettings from '../notifications/NotificationSettings';
import MessageSettings from '../messages/MessageSettings';
import SettingsAccounts from './SettingsAccounts';
import EmailSecurity from './EmailSecurity';
import './settings.css';

export default function SettingsPage() {
  const { t } = usePreferences();
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchMutedUsersAPI(controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setAccounts(data.users); })
      .catch(() => { if (!controller.signal.aborted) setError('Не удалось загрузить скрытые аккаунты.'); });
    return () => controller.abort();
  }, [attempt]);

  async function restore(id) {
    setBusy(true);
    setError('');
    try {
      await unmuteUserAPI(id);
      clearCache();
      setAccounts(previous => previous.filter(account => account.id !== id));
    } catch {
      setError('Не удалось изменить видимость публикаций.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-page">
      <h1>{t('Настройки')}</h1>
      <section className="settings-card" aria-labelledby="interface-settings">
        <h2 className="settings-card-title" id="interface-settings">{t('Интерфейс')}</h2>
        <PreferencesControls />
      </section>
      <EmailSecurity />
      <NotificationSettings />
      <MessageSettings />
      <section className="settings-card" aria-labelledby="muted-settings">
        <h2 className="settings-card-title" id="muted-settings">{t('Скрытые аккаунты')}</h2>
        {error && (
          <div className="settings-feedback">
            <p className="settings-error" role="alert">{t(error)}</p>
            {accounts === null && (
              <button type="button" className="settings-button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>
                {t('Повторить')}
              </button>
            )}
          </div>
        )}
        {accounts === null && !error && <div className="settings-loading"><Loader /></div>}
        {accounts !== null && (
          <SettingsAccounts accounts={accounts} busy={busy} onAction={restore}
            actionLabel={t('Вернуть в ленту')} emptyLabel={t('Скрытых аккаунтов пока нет.')} />
        )}
      </section>
    </div>
  );
}
