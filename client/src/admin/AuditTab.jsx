import { fetchAdminAuditAPI } from '../api';
import { usePreferences } from '../preferences/context';
import { AdminListState, AdminPager, AdminSearch } from './AdminControls';
import useAdminList from './useAdminList';

const labels = {
  ban: 'Блокировка',
  unban: 'Разблокировка',
  role: 'Смена роли'
};
const filters = { action: Object.keys(labels) };
const roles = { user: 'Пользователь', admin: 'Администратор' };

function AccountSnapshot({ username, id }) {
  return (
    <div className="admin-audit-account">
      <strong>@{username}</strong>
      <span className="hint">ID {id}</span>
    </div>
  );
}

export default function AuditTab() {
  const { t, language } = usePreferences();
  const { data, loading, error, search, page, filter, change, refresh } = useAdminList(fetchAdminAuditAPI, filters);
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Minsk' });
  const events = data?.events ?? [];

  return (
    <section className="admin-card admin-records" aria-label={t('Журнал действий')}>
      <div className="admin-toolbar">
        <AdminSearch label={t('Поиск по нику администратора или пользователя')} placeholder={t('Ник участника')}
          value={search} onChange={value => change('q', value)} />
        <select aria-label={t('Действие')} value={filter('action')} onChange={event => change('action', event.target.value)}>
          <option value="">{t('Все действия')}</option>
          {Object.entries(labels).map(([value, text]) => <option value={value} key={value}>{t(text)}</option>)}
        </select>
      </div>
      <div className="admin-record-area" aria-busy={loading}>
        {(!data || error || !events.length) && <AdminListState loading={loading} error={error} empty={!events.length} retry={refresh} />}
        {!error && events.length > 0 && (
          <table className="admin-table admin-audit-table" inert={loading}>
            <colgroup><col /><col /><col /><col /><col /></colgroup>
            <thead>
              <tr><th scope="col">{t('Время')}</th><th scope="col">{t('Действие')}</th><th scope="col">{t('Администратор')}</th>
                <th scope="col">{t('Пользователь')}</th><th scope="col">{t('Причина')}</th></tr>
            </thead>
            <tbody>
              {events.map(event => (
                <tr key={event.id}>
                  <td className="admin-field" data-label={t('Время')}>
                    <time dateTime={event.createdAt}>{date.format(new Date(event.createdAt))}</time>
                  </td>
                  <td className="admin-field admin-audit-action" data-label={t('Действие')}>
                    <strong>{t(labels[event.action])}</strong>
                    {event.action === 'role' && <span className="hint">
                      {event.roleFrom ? t(roles[event.roleFrom]) : '—'} → {t(roles[event.roleTo])}
                    </span>}
                  </td>
                  <td className="admin-field" data-label={t('Администратор')}>
                    <AccountSnapshot username={event.actorUsername} id={event.actorId} />
                  </td>
                  <td className="admin-field" data-label={t('Пользователь')}>
                    <AccountSnapshot username={event.targetUsername} id={event.targetId} />
                  </td>
                  <td className="admin-field admin-audit-reason" data-label={t('Причина')}>{event.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <AdminPager page={page} pages={data?.pages} total={data?.total} loading={loading}
        onPageChange={value => change('page', value)} />
    </section>
  );
}
