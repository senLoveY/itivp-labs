import { Link, useNavigate } from 'react-router-dom';

export default function ProfilePage({ user, onLogout }) {
  const navigate = useNavigate();
  function logout() {
    onLogout();
    navigate('/login', { replace: true });
  }
  return (
    <section className="panel">
      <h1>Личный кабинет</h1>
      <dl className="profile-data">
        <dt>Email</dt><dd>{user.email}</dd>
        <dt>Роль</dt><dd>{user.role === 'admin' ? 'Администратор' : 'Пользователь'}</dd>
        <dt>Дата регистрации</dt><dd>{new Date(user.createdAt).toLocaleDateString('ru-RU')}</dd>
      </dl>
      <div className="actions"><Link className="button primary" to="/tweets">Написать пост</Link><button onClick={logout}>Выйти</button></div>
    </section>
  );
}
