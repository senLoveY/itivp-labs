import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPasswordAPI, resetPasswordAPI, tokenExpired } from '../api';
import { usePreferences } from '../preferences/context';

export default function PasswordRecovery({ reset = false }) {
  const { t } = usePreferences();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (reset) {
        await resetPasswordAPI(token, value);
        tokenExpired();
        setStatus('Пароль изменён. Войдите с новым паролем.');
      } else {
        await forgotPasswordAPI(value);
        setStatus('Если адрес подтверждён, мы отправим письмо со ссылкой.');
      }
      setValue('');
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Сервер недоступен');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <h1>{t(reset ? 'Новый пароль' : 'Восстановление пароля')}</h1>
      {reset && !token && <p className="error">{t('Ссылка для сброса пароля недействительна.')}</p>}
      {!status && (!reset || token) && (
        <form className="form login-form" onSubmit={submit}>
          <div className="login-field">
            <label htmlFor="recovery-input">{reset ? t('Новый пароль') : 'Email'}</label>
            <input id="recovery-input" type={reset ? 'password' : 'email'}
              autoComplete={reset ? 'new-password' : 'email'} maxLength={reset ? 72 : 254}
              minLength={reset ? 8 : undefined} required value={value}
              onChange={event => setValue(event.target.value)} />
          </div>
          <button type="submit" className="btn-main" disabled={busy}>
            {t(reset ? 'Сохранить пароль' : 'Отправить ссылку')}
          </button>
        </form>
      )}
      {status && <p role="status">{t(status)}</p>}
      {error && <p className="error" role="alert">{t(error)}</p>}
      <Link to="/login">{t('Вернуться ко входу')}</Link>
    </div>
  );
}
