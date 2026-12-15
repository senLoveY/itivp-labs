import { usePreferences } from '../preferences/context';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import EmailCodeField from './EmailCodeField';
import { loginAPI, registerAPI, loginByEmailCodeAPI } from '../api';
import { clearCache } from '../cache';

const REGISTRATION_PASSWORD_LIMIT = 72;

function LoginForm({ onLogin }) {
  const { t } = usePreferences();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');

  const emailLimit = isRegister ? 254 : 255;
  // Older accounts could use passwords longer than the current registration limit.
  const passwordLimit = isRegister ? REGISTRATION_PASSWORD_LIMIT : 1024;
  const canSubmit = email && email.length <= emailLimit && password && password.length <= passwordLimit;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit || loading) return;
    setError('');
    setLoading(true);

    try {
      if (isRegister) {
        await registerAPI(email, username, password);
      }
      const { data } = await loginAPI(email, password);
      if (data.challengeId) {
        setPassword('');
        setChallenge({ challengeId: data.challengeId, userId: data.userId });
      } else {
        finishLogin(data.token);
      }
    } catch (err) {
      setError(err.response?.data?.error || t('Сервер недоступен'));
    } finally {
      setLoading(false);
    }
  }

  function finishLogin(token) {
    localStorage.setItem('token', token);
    clearCache();
    onLogin(token);
  }

  async function submitCode(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await loginByEmailCodeAPI(challenge, code);
      finishLogin(data.token);
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Сервер недоступен');
    } finally {
      setLoading(false);
    }
  }

  if (challenge) {
    return (
      <div className="login">
        <h1>{t('Подтверждение входа')}</h1>
        <p className="hint">{t('Код отправлен на вашу почту и действует 5 минут.')}</p>
        <form className="form login-form" onSubmit={submitCode}>
          <EmailCodeField code={code} onChange={setCode} />
          <button type="submit" className="btn-main" disabled={loading || code.length !== 6}>{t('Войти')}</button>
        </form>
        {error && <p className="error" role="alert">{t(error)}</p>}
        <button type="button" disabled={loading} onClick={() => {
          setChallenge(null);
          setCode('');
          setError('');
        }}>{t('Вернуться ко входу')}</button>
      </div>
    );
  }

  return (
    <div className="login">
      <h1>{isRegister ? t('Регистрация') : t('Вход')}</h1>

      <form onSubmit={handleSubmit} className="form login-form">
        <div className="login-field">
          <label htmlFor="login-email">Email</label>
          <input type="email" id="login-email" name="email" autoComplete="email" required
            maxLength={emailLimit} value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        {isRegister && (
          <div className="login-field">
            <label htmlFor="login-username">{t('Ник')}</label>
            <input id="login-username" name="username" autoComplete="nickname" value={username}
              onChange={event => setUsername(event.target.value)} minLength={3} maxLength={24}
              pattern="[A-Za-z0-9_]{3,24}" required aria-describedby="registration-username-hint" />
            <small className="hint" id="registration-username-hint">{t('Ник должен содержать от 3 до 24 латинских букв, цифр или знаков подчёркивания.')}</small>
          </div>
        )}
        <div className="login-field">
          <label htmlFor="login-password">{t('Пароль')}</label>
          <div className="login-password">
            <input
              type={showPassword ? 'text' : 'password'}
              id="login-password"
              name="password"
              required
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              maxLength={passwordLimit}
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword(visible => !visible)}
              aria-label={showPassword ? t('Скрыть пароль') : t('Показать пароль')}
              title={showPassword ? t('Скрыть пароль') : t('Показать пароль')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {showPassword ? (
                  <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9 5.5A10.6 10.6 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-2.7 3.4M6 6.9C3.6 9 2 12 2 12s4 7 10 7a9.8 9.8 0 0 0 4.8-1.4" />
                ) : (
                  <>
                    <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
        <button type="submit" className="btn-main" disabled={loading || !canSubmit}>
          {loading ? t('Подождите...') : isRegister ? t('Зарегистрироваться') : t('Войти')}
        </button>
      </form>

      {error && <p className="error">{t(error)}</p>}
      {!isRegister && <Link to="/forgot-password">{t('Забыли пароль?')}</Link>}

      <p className="hint">
        {isRegister ? t('Уже есть аккаунт?') + ' ' : t('Нет аккаунта?') + ' '}
        <a
          href="#"
          onClick={e => {
            e.preventDefault();
            if (!isRegister && password.length > REGISTRATION_PASSWORD_LIMIT) setPassword('');
            setIsRegister(!isRegister);
            setShowPassword(false);
            setError('');
          }}
        >
          {isRegister ? t('Войти') : t('Зарегистрироваться')}
        </a>
      </p>
    </div>
  );
}

export default LoginForm;
