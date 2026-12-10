import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchMutedUsersAPI, unmuteUserAPI } from '../api';
import { clearCache } from '../cache';
import Loader from '../components/Loader';
import UserAvatar from '../components/UserAvatar';
import { usePreferences } from '../preferences/context';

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
    <section className="feed">
      <div className="list-toolbar"><h2 className="toolbar-title">{t('Настройки')}</h2></div>
      <div className="profile">
        <h3>{t('Скрытые аккаунты')}</h3>
        {error && <p className="error" role="alert">{t(error)}</p>}
        {accounts === null && (error ? (
          <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>{t('Повторить')}</button>
        ) : <Loader />)}
        {accounts?.length === 0 && <p className="hint">{t('Скрытых аккаунтов пока нет.')}</p>}
        {accounts?.length > 0 && (
          <ul className="muted-list">
            {accounts.map(account => (
              <li key={account.id}>
                <UserAvatar username={account.username} />
                <Link to={'/users/' + account.username}>@{account.username}</Link>
                <button type="button" className="btn-outline" onClick={() => restore(account.id)} disabled={busy}>
                  {t('Показывать публикации')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
