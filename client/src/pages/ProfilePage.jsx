import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { request } from '../api';
import PasswordHint from '../components/PasswordHint';

function ProfileForm() {
  const { t } = usePreferences();
  const { user, updateUser: onUpdate, logout: onLogout } = useAuth();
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
      <h1>{t("Личный кабинет")}</h1>
      <dl className="profile-data">
        <dt>Email</dt><dd>{user.email}</dd>
        <dt>{t("Роль")}</dt><dd>{user.role === 'admin' ? t('Администратор') : t('Пользователь')}</dd>
        <dt>{t("Дата регистрации")}</dt><dd>{new Date(user.createdAt).toLocaleDateString(t('ru-RU'))}</dd>
      </dl>
      <div className="actions"><Link className="button primary" to="/tweets">{t("Написать пост")}</Link><button onClick={logout}>{t("Выйти")}</button></div>
    </section>
    <section className="panel">
      <h2>{t("Данные профиля")}</h2>
      <form className="profile-form" onSubmit={saveProfile}>
        <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required value={email} onChange={event => { setEmail(event.target.value); setProfileMessage(''); setProfileError(''); }} disabled={Boolean(saving)} /></label>
        <label>{t("Текущий пароль")}<input name="currentPassword" type="password" autoComplete="current-password" required value={currentPassword} onChange={event => { setCurrentPassword(event.target.value); setProfileMessage(''); setProfileError(''); }} disabled={Boolean(saving)} /></label>
        <p className="api-hint">{t("Для смены email подтвердите текущий пароль.")}</p>
        {profileError && <p className="api-message" role="alert">{t(profileError)}</p>}
        {profileMessage && <p className="profile-message" role="status">{t(profileMessage)}</p>}
        <div className="actions"><button className="primary" disabled={Boolean(saving) || email.trim().toLowerCase() === user.email}>{saving === 'profile' ? t('Сохранение…') : t('Сохранить данные')}</button></div>
      </form>
    </section>
    <section className="panel">
      <h2>{t("Смена пароля")}</h2>
      <form className="profile-form" onSubmit={changePassword}>
        <label>{t("Новый пароль")}<input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={event => { setPassword(event.target.value); setPasswordMessage(''); setPasswordError(''); }} disabled={Boolean(saving)} aria-describedby="password-rules" /></label>
        <PasswordHint id="password-rules" />
        <label>{t("Повторите пароль")}<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmation} onChange={event => { setConfirmation(event.target.value); setPasswordMessage(''); setPasswordError(''); }} disabled={Boolean(saving)} /></label>
        {passwordError && <p className="api-message" role="alert">{t(passwordError)}</p>}
        {passwordMessage && <p className="profile-message" role="status">{t(passwordMessage)}</p>}
        <div className="actions"><button className="primary" disabled={Boolean(saving)}>{saving === 'password' ? t('Сохранение…') : t('Изменить пароль')}</button></div>
      </form>
    </section>
    </>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  return <ProfileForm key={user.id} />;
}
