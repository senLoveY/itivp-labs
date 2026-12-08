import { useEffect, useState } from 'react';
import { request } from '../api';
import { openAccountStorage } from '../state/storage';
import { useAuth } from './AuthContext';
import { FavoritesProvider } from './FavoritesContext';
import { PreferencesProvider } from './PreferencesContext';

function AccountProviders({ userId, children }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { logout } = useAuth();

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setError(false);
    request('/api/me/storage-key')
      .then(credentials => active && openAccountStorage(credentials, userId))
      .then(result => { if (active) setRecords(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [userId, attempt]);

  if (userId && !records) {
    return <main className="panel">
      {error ? <>
        <p role="alert">Не удалось открыть сохранённые настройки и избранное.</p>
        <div className="actions">
          <button onClick={() => setAttempt(previous => previous + 1)}>Повторить</button>
          <button onClick={logout}>Выйти</button>
        </div>
      </> : <p role="status">Загрузка настроек аккаунта…</p>}
    </main>;
  }

  return (
    <PreferencesProvider storage={records?.preferences}>
      <FavoritesProvider storage={records?.favorites}>{children}</FavoritesProvider>
    </PreferencesProvider>
  );
}

export default function AccountStorage({ children }) {
  const { user } = useAuth();
  return <AccountProviders key={user?.id ?? 'guest'} userId={user?.id}>{children}</AccountProviders>;
}
