import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchUsersAPI } from '../api';
import UserAvatar from '../components/UserAvatar';
import { usePreferences } from '../preferences/context';
import { AdminListState, AdminPager, AdminSearch } from './AdminControls';
import UserActionsDialog from './UserActionsDialog';
import useAdminList from './useAdminList';

const filters = { role: ['user', 'admin'], status: ['active', 'banned'] };

export default function UsersTab({ userId, onToast }) {
  const { t, language } = usePreferences();
  const { data, loading, error, search, page, filter, change, refresh } = useAdminList(fetchUsersAPI, filters);
  const [selected, setSelected] = useState(null);
  const date = new Intl.DateTimeFormat(language, { year: 'numeric', month: 'short', day: 'numeric' });
  const users = data?.users ?? [];

  return (
    <section className="admin-card admin-records" aria-label={t('Пользователи')}>
      <div className="admin-toolbar">
        <AdminSearch label={t('Поиск по нику или email')} placeholder={t('Ник или email')} value={search} onChange={value => change('q', value)} />
        <select aria-label={t('Роль')} value={filter('role')} onChange={event => change('role', event.target.value)}>
          <option value="">{t('Все роли')}</option>
          <option value="user">{t('Пользователь')}</option>
          <option value="admin">{t('Администратор')}</option>
        </select>
        <select aria-label={t('Статус')} value={filter('status')} onChange={event => change('status', event.target.value)}>
          <option value="">{t('Все статусы')}</option>
          <option value="active">{t('Активные')}</option>
          <option value="banned">{t('Заблокированные')}</option>
        </select>
      </div>
      <div className="admin-record-area" aria-busy={loading}>
        {(!data || error || !users.length) && <AdminListState loading={loading} error={error} empty={!users.length} retry={refresh} />}
        {!error && users.length > 0 && (
          <table className="admin-table admin-users-table" inert={loading}>
            <colgroup><col /><col /><col /><col /><col /></colgroup>
            <thead>
              <tr><th scope="col">{t('Пользователь')}</th><th scope="col">{t('Роль')}</th><th scope="col">{t('Статус')}</th>
                <th scope="col">{t('Регистрация')}</th><th scope="col">{t('Действия')}</th></tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id}>
                  <td className="admin-person-cell">
                    <div className="admin-person">
                      <UserAvatar username={user.username} hasAvatar={user.hasAvatar} as="span" aria-hidden="true" />
                      <div className="admin-person-text">
                        <Link to={'/users/' + encodeURIComponent(user.username)}>@{user.username}</Link>
                        <span className="hint" title={user.email}>{user.email}</span>
                      </div>
                    </div>
                  </td>
                  <td className="admin-field" data-label={t('Роль')}>
                    <span className={user.role === 'admin' ? 'pill pill-dark' : 'pill'}>{t(user.role === 'admin' ? 'Администратор' : 'Пользователь')}</span>
                  </td>
                  <td className="admin-field" data-label={t('Статус')}>
                    <span className={user.isBanned ? 'pill pill-red' : 'pill'}>{t(user.isBanned ? 'Заблокирован' : 'Активен')}</span>
                  </td>
                  <td className="admin-field" data-label={t('Регистрация')}>
                    <time dateTime={user.createdAt}>{date.format(new Date(user.createdAt))}</time>
                  </td>
                  <td className="admin-action-cell">
                    {user.id === userId ? <span className="hint">{t('Это вы')}</span> : (
                      <button type="button" className="admin-button admin-user-action" aria-haspopup="dialog"
                        aria-label={t('Действия') + ' · @' + user.username} title={t('Действия')}
                        onClick={() => setSelected(user)}>
                        <span aria-hidden="true">⋯</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <AdminPager page={page} pages={data?.pages} total={data?.total} loading={loading}
        onPageChange={value => change('page', value)} />
      {selected && <UserActionsDialog account={selected} onClose={() => setSelected(null)} onSaved={message => {
        onToast(message);
        refresh();
      }} />}
    </section>
  );
}
