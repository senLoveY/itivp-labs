import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { fetchCurrentUser, request } from '../api';

export default function LoginPage({ user, checking, onLogin }) {
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from;
  const destination = from ? from.pathname + from.search + from.hash : '/profile';

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: form.get('email').trim().toLowerCase(), password: form.get('password') };
    setBusy(true);
    setError('');
    try {
      if (registering) await request('/api/users', 'POST', credentials);
      const { token } = await request('/auth/login', 'POST', credentials);
      const account = await fetchCurrentUser(token);
      onLogin(account, token);
      // Программная навигация после успешной отправки формы.
      navigate(destination, { replace: true });
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  if (checking) return <p role="status">Проверка входа…</p>;
  if (user) return <Navigate to={destination} replace />;
  return (
    <section className="auth-card">
      <h1>{registering ? 'Создать аккаунт' : 'С возвращением'}</h1>
      <p className="api-hint">{from ? 'Войдите, чтобы открыть личный кабинет.' : 'Войдите, чтобы публиковать посты и обсуждать их.'}</p>
      <form onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <label>Пароль<input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : 1} maxLength={72} required /></label>
        {registering && <p className="api-hint">Пароль: 8–72 символа, заглавная и строчная латинские буквы, цифра и спецсимвол @$!%*?&.</p>}
        {error && <p className="api-message" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Подождите…' : registering ? 'Зарегистрироваться' : 'Войти'}</button>
      </form>
      <button type="button" className="auth-switch" disabled={busy} onClick={() => { setRegistering(!registering); setError(''); }}>
        {registering ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
      </button>
    </section>
  );
}
