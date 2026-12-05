import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { request } from '../api';

export default function ProfilePage({ user, onUpdate, onLogout }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [saving, setSaving] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');

  async function saveProfile(event) {
    event.preventDefault();
    setProfileError('');
    setProfileMessage('');
    setSaving('profile');
    try {
      const updated = await request('/api/users/' + user.id, 'PATCH', { email: email.trim().toLowerCase(), currentPassword });
      onUpdate(updated);
      setEmail(updated.email);
      setCurrentPassword('');
      setProfileMessage('Данные профиля сохранены.');
    } catch (error) { setProfileError(error.message); }
    finally { setSaving(''); }
  }

  async function changePassword(event) {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    if (password !== confirmation) {
      setPasswordError('Пароли не совпадают.');
      return;
    }
    setSaving('password');
    try {
      const updated = await request('/api/users/' + user.id, 'PATCH', { password });
      onUpdate(updated);
      setPassword('');
      setConfirmation('');
      setPasswordMessage('Пароль изменён. При следующем входе используйте новый пароль.');
    } catch (error) { setPasswordError(error.message); }
    finally { setSaving(''); }
  }

  function logout() {
    onLogout();
    navigate('/login', { replace: true });
  }
  return (
    <>
    <section className="panel">
      <h1>Личный кабинет</h1>
      <dl className="profile-data">
        <dt>Email</dt><dd>{user.email}</dd>
        <dt>Роль</dt><dd>{user.role === 'admin' ? 'Администратор' : 'Пользователь'}</dd>
        <dt>Дата регистрации</dt><dd>{new Date(user.createdAt).toLocaleDateString('ru-RU')}</dd>
      </dl>
      <div className="actions"><Link className="button primary" to="/tweets">Написать пост</Link><button onClick={logout}>Выйти</button></div>
    </section>
    <section className="panel">
      <h2>Данные профиля</h2>
      <form className="profile-form" onSubmit={saveProfile}>
        <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required value={email} onChange={event => { setEmail(event.target.value); setProfileMessage(''); setProfileError(''); }} disabled={Boolean(saving)} /></label>
        <label>Текущий пароль<input name="currentPassword" type="password" autoComplete="current-password" required value={currentPassword} onChange={event => { setCurrentPassword(event.target.value); setProfileMessage(''); setProfileError(''); }} disabled={Boolean(saving)} /></label>
        <p className="api-hint">Для смены email подтвердите текущий пароль.</p>
        {profileError && <p className="api-message" role="alert">{profileError}</p>}
        {profileMessage && <p className="profile-message" role="status">{profileMessage}</p>}
        <div className="actions"><button className="primary" disabled={Boolean(saving) || email.trim().toLowerCase() === user.email}>{saving === 'profile' ? 'Сохранение…' : 'Сохранить данные'}</button></div>
      </form>
    </section>
    <section className="panel">
      <h2>Смена пароля</h2>
      <form className="profile-form" onSubmit={changePassword}>
        <label>Новый пароль<input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={event => { setPassword(event.target.value); setPasswordMessage(''); setPasswordError(''); }} disabled={Boolean(saving)} aria-describedby="password-rules" /></label>
        <p className="api-hint" id="password-rules">От 8 до 72 символов: заглавная и строчная латинские буквы, цифра и спецсимвол @$!%*?&.</p>
        <label>Повторите пароль<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmation} onChange={event => { setConfirmation(event.target.value); setPasswordMessage(''); setPasswordError(''); }} disabled={Boolean(saving)} /></label>
        {passwordError && <p className="api-message" role="alert">{passwordError}</p>}
        {passwordMessage && <p className="profile-message" role="status">{passwordMessage}</p>}
        <div className="actions"><button className="primary" disabled={Boolean(saving)}>{saving === 'password' ? 'Сохранение…' : 'Изменить пароль'}</button></div>
      </form>
    </section>
    </>
  );
}
