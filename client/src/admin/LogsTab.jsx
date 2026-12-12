import { Link } from 'react-router-dom';
import { fetchLogsAPI } from '../api';
import { usePreferences } from '../preferences/context';
import { AdminListState, AdminPager, AdminSearch } from './AdminControls';
import useAdminList from './useAdminList';

const filters = { result: ['success', 'failure'], period: ['24h'] };

export default function LogsTab() {
  const { t, language } = usePreferences();
  const { data, loading, error, search, page, filter, change, refresh } = useAdminList(fetchLogsAPI, filters);
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const logs = data?.logs ?? [];

  return (
    <section className="admin-card admin-records" aria-label={t('Журнал входов')}>
      <div className="admin-toolbar">
        <AdminSearch label={t('Поиск по нику, email или IP')} placeholder={t('Ник, email или IP')} value={search} onChange={value => change('q', value)} />
        <select aria-label={t('Результат')} value={filter('result')} onChange={event => change('result', event.target.value)}>
          <option value="">{t('Все результаты входа')}</option>
          <option value="success">{t('Успешные')}</option>
          <option value="failure">{t('Неудачные')}</option>
        </select>
        <select aria-label={t('Период')} value={filter('period')} onChange={event => change('period', event.target.value)}>
          <option value="">{t('Весь журнал')}</option>
          <option value="24h">{t('Последние 24 часа')}</option>
        </select>
      </div>
      <div className="admin-record-area" aria-busy={loading}>
        {(!data || error || !logs.length) && <AdminListState loading={loading} error={error} empty={!logs.length} retry={refresh} />}
        {!error && logs.length > 0 && (
          <table className="admin-table admin-logs-table" inert={loading}>
            <colgroup><col /><col /><col /><col /></colgroup>
            <thead>
              <tr><th scope="col">{t('Время')}</th><th scope="col">{t('Пользователь')}</th><th scope="col">IP</th><th scope="col">{t('Результат')}</th></tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id}>
                  <td className="admin-field" data-label={t('Время')}><time dateTime={log.createdAt}>{date.format(new Date(log.createdAt))}</time></td>
                  <td className="admin-person-cell">
                    {log.account ? (
                      <div className="admin-person-text">
                        <Link to={'/users/' + encodeURIComponent(log.account.username)}>@{log.account.username}</Link>
                        <span className="hint" title={log.account.email}>{log.account.email}</span>
                      </div>
                    ) : <span className="hint">{log.userId ? 'ID ' + log.userId : '—'}</span>}
                  </td>
                  <td className="admin-field admin-ip" data-label="IP">{log.ip || '—'}</td>
                  <td className="admin-field" data-label={t('Результат')}>
                    <span className={log.success ? 'pill' : 'pill pill-red'}>{t(log.success ? 'успешно' : 'неудачно')}</span>
                  </td>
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
