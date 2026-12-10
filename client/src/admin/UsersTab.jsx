import { usePreferences } from '../preferences/context';
import { useState } from 'react';
import { banUserAPI, unbanUserAPI, changeRoleAPI, getCurrentUser } from '../api';
import Loader from '../components/Loader';

function UsersTab({ users, loading, error, onReload, onNotice }) {
  const { t, language } = usePreferences();
  const me = getCurrentUser();
  const [search, setSearch] = useState('');

  function errorText(err) {
    return err.response?.data?.error || t('сервер недоступен');
  }

  async function runAction(request, message) {
    try {
      await request();
      onNotice(message);
      onReload();
    } catch (err) {
      onNotice(t('Ошибка:') + ' ' + errorText(err));
    }
  }

  function ban(user) {
    const reason = window.prompt(`${t('Причина бана для')} ${user.email}:`);
    if (reason === null) return;
    runAction(() => banUserAPI(user.id, reason.trim() || t('Причина не указана')), `${user.email} ${t('забанен')}`);
  }

  function unban(user) {
    runAction(() => unbanUserAPI(user.id), `${user.email} ${t('разбанен')}`);
  }

  function toggleRole(user) {
    const role = user.role === 'admin' ? 'user' : 'admin';
    runAction(() => changeRoleAPI(user.id, role), `${user.email} ${t('теперь')} ${role}`);
  }

  const shownUsers = users.filter(u => u.email.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="search">
        <input
          type="text"
          placeholder={t('Поиск по email')}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <p className="hint">{t('Найдено:')} {shownUsers.length}</p>
      </div>

      {loading && <Loader />}

      {error && (
        <div className="message">
          <p className="error">{t('Не удалось загрузить пользователей:')} {t(error)}</p>
          <button className="btn-main" onClick={onReload}>{t('Повторить')}</button>
        </div>
      )}

      {!loading && !error && shownUsers.length === 0 && (
        <p className="hint message">{t('Ничего не найдено')}</p>
      )}

      {!loading && !error && shownUsers.length > 0 && (
        <div className="admin-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Email</th>
                <th>{t('Роль')}</th>
                <th>{t('Статус')}</th>
                <th>{t('Регистрация')}</th>
                <th className="right">{t('Действия')}</th>
              </tr>
            </thead>
            <tbody>
              {shownUsers.map(user => (
                <tr key={user.id}>
                  <td>{user.id}</td>
                  <td>{user.email}</td>
                  <td>
                    <span className={user.role === 'admin' ? 'pill pill-dark' : 'pill'}>
                      {user.role === 'admin' ? t('админ') : t('пользователь')}
                    </span>
                  </td>
                  <td>
                    {user.isBanned ? (
                      <>
                        <span className="pill pill-red">{t('забанен')}</span>
                        <div className="hint">{user.banReason}</div>
                      </>
                    ) : (
                      <span className="pill">{t('активен')}</span>
                    )}
                  </td>
                  <td>{new Date(user.createdAt).toLocaleDateString(language)}</td>
                  <td>
                    {user.id === me?.id ? (
                      <div className="hint right">{t('это вы')}</div>
                    ) : (
                      <div className="admin-actions">
                        <div>
                          {user.isBanned && <button onClick={() => unban(user)}>{t('Разбанить')}</button>}
                          {!user.isBanned && user.role !== 'admin' && (
                            <button className="btn-danger" onClick={() => ban(user)}>{t('Забанить')}</button>
                          )}
                        </div>
                        <button onClick={() => toggleRole(user)}>
                          {user.role === 'admin' ? t('Снять админа') : t('Сделать админом')}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default UsersTab;
