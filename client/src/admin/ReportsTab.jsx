import { useEffect, useRef, useState } from 'react';
import { fetchReportsAPI, resolveReportAPI } from '../api';
import { clearCache } from '../cache';
import CloseIcon from '../components/CloseIcon';
import { usePreferences } from '../preferences/context';
import ReportCard from '../reports/ReportCard';
import { reportReasons, reportTargets } from '../reports/labels';
import { AdminListState, AdminPager } from './AdminControls';
import useAdminList from './useAdminList';

const filters = { status: ['history'] };
const fetchList = ({ status, page }, signal) => fetchReportsAPI(status ?? 'pending', page, signal);

function ReportDialog({ report, onClose, onResolved }) {
  const { t } = usePreferences();
  const dialog = useRef(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const canResolve = Boolean(resolutionNote.trim()) && !busy;

  useEffect(() => { dialog.current.showModal(); }, []);

  async function resolve(action) {
    if (!canResolve) return;
    setBusy(true);
    setError('');
    try {
      await resolveReportAPI(report.id, action, resolutionNote.trim());
      if (action === 'remove') clearCache();
      onResolved(t(action === 'remove' ? 'Материал удалён' : 'Жалоба отклонена'));
      dialog.current.close();
    } catch (error) {
      if (error.response?.status === 409) {
        onResolved(t('Жалоба уже рассмотрена.'));
        dialog.current.close();
      } else setError(error.response?.data?.error || 'Не удалось сохранить решение.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="composer-dialog admin-dialog" aria-labelledby="admin-report-title"
      onClose={onClose} onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className="modal-head">
        <h2 id="admin-report-title">{t('Жалоба')} #{report.id}</h2>
        <button type="button" className="modal-cancel centered-close" aria-label={t('Закрыть')}
          onClick={() => dialog.current.close()} disabled={busy}><CloseIcon /></button>
      </div>
      <ReportCard report={report} showReporter />
      <div className="admin-dialog-content">
        {error && <p className="error" role="alert">{t(error)}</p>}
        {report.status === 'pending' && (
          <>
            <label className="admin-report-note">
              <span>{t('Пояснение к решению')}</span>
              <textarea rows={3} maxLength={280} value={resolutionNote} disabled={busy}
                placeholder={t('Пользователь увидит это пояснение')}
                onChange={event => setResolutionNote(event.target.value)} />
            </label>
            {confirm && <p>{t('Удалить материал по этой жалобе?')}</p>}
            <div className="admin-dialog-choices">
              {confirm ? (
                <>
                  <button type="button" className="admin-button" onClick={() => setConfirm(false)} disabled={busy}>{t('Отмена')}</button>
                  <button type="button" className="admin-button btn-danger" onClick={() => resolve('remove')} disabled={!canResolve}>{t('Удалить материал')}</button>
                </>
              ) : (
                <>
                  <button type="button" className="admin-button" onClick={() => resolve('dismiss')} disabled={!canResolve}>{t('Отклонить жалобу')}</button>
                  <button type="button" className="admin-button btn-danger" onClick={() => setConfirm(true)} disabled={!canResolve}>{t('Удалить материал')}</button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

export default function ReportsTab({ onToast }) {
  const { t, language } = usePreferences();
  const { data, loading, error, page, filter, change, refresh } = useAdminList(fetchList, filters);
  const [selected, setSelected] = useState(null);
  const reports = data?.reports ?? [];
  const history = filter('status') === 'history';
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section className="admin-card admin-records" aria-label={t('Жалобы')}>
      <div className="admin-toolbar admin-report-filters" role="group" aria-label={t('Жалобы')}>
        <button type="button" className="admin-button" aria-pressed={!history}
          onClick={() => { if (history) change('status', ''); }}>{t('На рассмотрении')}</button>
        <button type="button" className="admin-button" aria-pressed={history}
          onClick={() => { if (!history) change('status', 'history'); }}>{t('История решений')}</button>
      </div>
      <div className="admin-record-area" aria-busy={loading}>
        {(!data || error || !reports.length) && <AdminListState loading={loading} error={error} empty={!reports.length} retry={refresh} />}
        {!error && reports.length > 0 && (
          <ul className="admin-report-list" inert={loading}>
            {reports.map(report => {
              const time = report.resolvedAt ?? report.createdAt;
              const moderator = report.moderatorUsername ?? report.moderator?.username;
              const actor = report.resolvedAt ? moderator : report.reporter?.username;
              return (
                <li key={report.id}>
                  <div className="admin-report-copy">
                    <strong>{t(reportTargets[report.targetType])} · {t(reportReasons[report.reason])}</strong>
                    {report.excerpt && <span className="admin-report-preview">{report.excerpt}</span>}
                    <span className="hint">
                      <time dateTime={time}>{date.format(new Date(time))}</time>
                      {actor && ' · @' + actor}
                      {report.status !== 'pending' && ' · ' + t(report.status === 'removed' ? 'Материал удалён' : 'Отклонена')}
                    </span>
                  </div>
                  <button type="button" className="admin-button" onClick={() => setSelected(report)}
                    aria-label={t('Подробнее') + ' · #' + report.id}>{t('Подробнее')}</button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <AdminPager page={page} pages={data?.pages} total={data?.total} loading={loading}
        onPageChange={value => change('page', value)} />
      {selected && <ReportDialog report={selected} onClose={() => setSelected(null)} onResolved={message => {
        onToast(message);
        refresh();
      }} />}
    </section>
  );
}
