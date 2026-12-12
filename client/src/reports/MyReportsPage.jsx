import { useEffect, useState } from 'react';
import { fetchMyReportsAPI } from '../api';
import Loader from '../components/Loader';
import { usePreferences } from '../preferences/context';
import ReportCard from './ReportCard';

export default function MyReportsPage() {
  const { t } = usePreferences();
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchMyReportsAPI(page, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setResult({ error: 'Не удалось загрузить жалобы.' }); });
    return () => controller.abort();
  }, [page, attempt]);

  function goToPage(next) {
    setResult(null);
    setPage(next);
  }

  function reload() {
    setResult(null);
    setAttempt(value => value + 1);
  }

  return (
    <section className="feed">
      <div className="list-toolbar my-reports-toolbar">
        <h2 className="toolbar-title">{t('Мои жалобы')}</h2>
        <button type="button" className="btn-outline" onClick={reload} disabled={!result}>
          {t(result?.error ? 'Повторить' : 'Обновить')}
        </button>
      </div>
      {!result && <Loader />}
      {result?.error && <p className="message error" role="alert">{t(result.error)}</p>}
      {result?.reports?.length === 0 && <p className="message hint">{t('Вы ещё не отправляли жалобы.')}</p>}
      {result?.reports?.map(report => <ReportCard key={report.id} report={report} />)}
      {result?.pages > 1 && (
        <div className="list-toolbar">
          <button type="button" onClick={() => goToPage(page - 1)} disabled={page === 1}>{t('← Назад')}</button>
          <span>{page} {t('из')} {result.pages}</span>
          <button type="button" onClick={() => goToPage(page + 1)} disabled={page >= result.pages}>{t('Вперёд →')}</button>
        </div>
      )}
    </section>
  );
}
