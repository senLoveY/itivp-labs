import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchReportsAPI, resolveReportAPI } from '../api';
import { clearCache } from '../cache';
import Loader from '../components/Loader';
import { usePreferences } from '../preferences/context';
import { reportReasons, reportTargets } from '../reports/labels';

const statusLabels = { pending: 'На рассмотрении', dismissed: 'Отклонена', removed: 'Материал удалён' };

export default function ReportsTab() {
  const { t, language } = usePreferences();
  const [view, setView] = useState('pending');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchReportsAPI(view, page, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (page > data.pages) {
          setPage(data.pages);
          return;
        }
        setReports(data.reports);
        setPages(data.pages);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError('Не удалось загрузить жалобы.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [view, page, revision]);

  function reload() {
    setError('');
    setReports([]);
    setLoading(true);
    setRevision(value => value + 1);
  }

  function changeView(next) {
    if (view === next) return;
    setNotice('');
    setError('');
    setReports([]);
    setLoading(true);
    setView(next);
    setPage(1);
  }

  function changePage(next) {
    setNotice('');
    setError('');
    setReports([]);
    setLoading(true);
    setPage(next);
  }

  async function resolve(report, action) {
    if (action === 'remove' && !window.confirm(t('Удалить материал по этой жалобе?'))) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await resolveReportAPI(report.id, action);
      if (action === 'remove') clearCache();
      setNotice(action === 'remove' ? 'Материал удалён' : 'Жалоба отклонена');
      reload();
    } catch (error) {
      if (error.response?.status === 409) {
        setNotice('Жалоба уже рассмотрена.');
        reload();
      } else {
        setError(error.response?.data?.error || 'Не удалось сохранить решение.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-reports">
      <div className="list-toolbar" role="group" aria-label={t('Жалобы')}>
        <button type="button" aria-pressed={view === 'pending'} className={view === 'pending' ? 'btn-main' : ''}
          onClick={() => changeView('pending')} disabled={busy}>{t('На рассмотрении')}</button>
        <button type="button" aria-pressed={view === 'history'} className={view === 'history' ? 'btn-main' : ''}
          onClick={() => changeView('history')} disabled={busy}>{t('История решений')}</button>
      </div>
      {notice && <p className="message hint" role="status">{t(notice)}</p>}
      {error && <div className="message">
        <p className="error" role="alert">{t(error)}</p>
        <button type="button" onClick={reload}>{t('Повторить')}</button>
      </div>}
      {loading && <Loader />}
      {!loading && !error && reports.length === 0 && <p className="message hint">{t('Жалоб пока нет')}</p>}
      {!loading && reports.map(report => (
        <article className="report-card" key={report.id}>
          <header>
            <b>{t(reportTargets[report.targetType])} · {t(reportReasons[report.reason])}</b>
            <span className="hint">{new Date(report.createdAt).toLocaleString(language)}</span>
          </header>
          {report.excerpt && <p className="report-excerpt">{report.excerpt}</p>}
          <p className="hint">{t('Отправитель:')} {report.reporter?.username ? '@' + report.reporter.username : t('Пользователь не найден')}</p>
          {!(report.targetType === 'post' && report.status === 'removed') && (
            <Link to={'/tweets/' + report.tweetId}>{t('Открыть публикацию')}</Link>
          )}
          {report.status === 'pending' ? (
            <div className="report-actions">
              <button type="button" className="btn-outline" onClick={() => resolve(report, 'dismiss')} disabled={busy}>{t('Отклонить жалобу')}</button>
              <button type="button" className="btn-danger" onClick={() => resolve(report, 'remove')} disabled={busy}>{t('Удалить материал')}</button>
            </div>
          ) : (
            <p className="hint">
              {t(statusLabels[report.status])}
              {report.moderator?.username && ' · @' + report.moderator.username}
              {report.resolvedAt && ' · ' + new Date(report.resolvedAt).toLocaleString(language)}
            </p>
          )}
        </article>
      ))}
      {!loading && pages > 1 && (
        <div className="list-toolbar">
          <button type="button" onClick={() => changePage(page - 1)} disabled={busy || page <= 1}>{t('← Назад')}</button>
          <span>{page} {t('из')} {pages}</span>
          <button type="button" onClick={() => changePage(page + 1)} disabled={busy || page >= pages}>{t('Вперёд →')}</button>
        </div>
      )}
    </section>
  );
}
