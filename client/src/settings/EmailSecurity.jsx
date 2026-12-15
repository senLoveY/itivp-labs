import { useEffect, useState } from 'react';
import { confirmEmailSecurityAPI, emailSecurityAPI, startEmailSecurityAPI, tokenExpired } from '../api';
import EmailCodeField from '../auth/EmailCodeField';
import { usePreferences } from '../preferences/context';

export default function EmailSecurity() {
  const { t } = usePreferences();
  const [settings, setSettings] = useState(null);
  const [intent, setIntent] = useState('');
  const [password, setPassword] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    emailSecurityAPI(controller.signal).then(({ data }) => setSettings(data))
      .catch(() => { if (!controller.signal.aborted) setError('Сервер недоступен'); });
    return () => controller.abort();
  }, []);

  function closeForm() {
    setIntent('');
    setPassword('');
    setChallengeId('');
    setCode('');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (challengeId) {
        const { data } = await confirmEmailSecurityAPI(challengeId, code);
        setSettings(previous => ({ ...previous, ...data }));
        closeForm();
        if (data.reauthenticate) tokenExpired();
      } else {
        const { data } = await startEmailSecurityAPI(intent, password);
        setPassword('');
        setChallengeId(data.challengeId);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Сервер недоступен');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card" aria-labelledby="email-security-heading">
      <h2 className="settings-card-title" id="email-security-heading">{t('Безопасность входа')}</h2>
      <div className="email-security-body">
        {settings && (
          <>
            <p className="settings-note">{t(settings.verified ? 'Почта подтверждена.' : 'Подтвердите почту для восстановления пароля.')}</p>
            <p className="settings-note">{t(settings.enabled ? 'Вход по коду из письма включён.' : 'Вход по коду из письма выключен.')}</p>
            {!settings.mailAvailable && <p className="settings-note">{t('Почта временно недоступна.')}</p>}
            {settings.mailAvailable && !intent && (
              <div className="email-security-actions">
                {!settings.verified && <button type="button" className="settings-button" onClick={() => setIntent('verify')}>
                  {t('Подтвердить почту')}
                </button>}
                <button type="button" className="settings-button" onClick={() => setIntent(settings.enabled ? 'disable' : 'enable')}>
                  {t(settings.enabled ? 'Отключить вход по коду' : 'Включить вход по коду')}
                </button>
              </div>
            )}
            {intent && (
              <form className="form email-security-form" onSubmit={submit}>
                {challengeId ? (
                  <>
                    <p className="hint">{t('Код отправлен на вашу почту и действует 5 минут.')}</p>
                    <EmailCodeField code={code} onChange={setCode} />
                  </>
                ) : (
                  <div className="login-field">
                    <label htmlFor="email-security-password">{t('Пароль')}</label>
                    <input id="email-security-password" type="password" autoComplete="current-password"
                      maxLength={1024} required value={password}
                      onChange={event => setPassword(event.target.value)} />
                  </div>
                )}
                {intent !== 'verify' && <p className="hint">{t('После изменения нужно будет войти заново.')}</p>}
                <div className="email-security-actions">
                  <button type="submit" className="btn-main" disabled={busy || (challengeId && code.length !== 6)}>
                    {t(challengeId ? 'Подтвердить' : 'Отправить код')}
                  </button>
                  <button type="button" className="settings-button" disabled={busy} onClick={closeForm}>{t('Отмена')}</button>
                </div>
              </form>
            )}
          </>
        )}
        {error && <p className="settings-error" role="alert">{t(error)}</p>}
      </div>
    </section>
  );
}
