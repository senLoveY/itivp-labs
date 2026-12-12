import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { fetchAdminOnlineAPI, fetchAdminStatsAPI } from '../api';
import { usePreferences } from '../preferences/context';
import { AdminListState } from './AdminControls';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

function Metric({ label, value, to }) {
  const content = (
    <>
      <span className="admin-metric-label">{label}</span>
      <strong>{value}</strong>
    </>
  );
  return to ? <Link className="admin-metric" to={to}>{content}</Link> : <div className="admin-metric">{content}</div>;
}

function ActivityChart({ data, language, theme, t }) {
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: data.timeZone });
  const labels = data.timeline.map(point => date.format(new Date(point.day + 'T12:00:00Z')));
  const dark = theme === 'dark';
  const text = dark ? '#c1c1c8' : '#565660';
  const grid = dark ? '#34343b' : '#e5e5e5';
  const values = data.timeline.map(point => point.failures);

  return (
    <>
      <div className="admin-chart">
        <Bar aria-label={t('Неудачные входы по дням')} role="img"
          data={{ labels, datasets: [{
            label: t('Неудачные входы'), data: values, backgroundColor: dark ? '#efeff4' : '#222228',
            borderRadius: 4, maxBarThickness: 28
          }] }}
          options={{
            responsive: true, maintainAspectRatio: false, animation: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: text, maxRotation: 0, maxTicksLimit: 7 }, grid: { display: false } },
              y: { beginAtZero: true, ticks: { color: text, precision: 0 }, grid: { color: grid } }
            }
          }} />
      </div>
      <details className="admin-chart-details">
        <summary>{t('Данные графика')}</summary>
        <table className="admin-chart-data">
          <thead><tr><th>{t('Дата')}</th><th>{t('Неудачные входы')}</th></tr></thead>
          <tbody>{labels.map((label, index) => (
            <tr key={data.timeline[index].day}><td>{label}</td><td>{values[index]}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </>
  );
}

export default function OverviewTab() {
  const { t, language, theme } = usePreferences();
  const [days, setDays] = useState(7);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  const [online, setOnline] = useState(null);
  const request = days + ':' + revision;
  const loading = response?.request !== request;
  const data = response?.data;
  const error = loading ? '' : response?.error;

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminStatsAPI(days, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setResponse({ request, data }); })
      .catch(() => {
        if (!controller.signal.aborted) setResponse(previous => ({ request, data: previous?.data, error: 'Не удалось загрузить статистику.' }));
      });
    return () => controller.abort();
  }, [days, request]);

  useEffect(() => {
    let controller;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const { data } = await fetchAdminOnlineAPI(current.signal);
        if (!current.signal.aborted) setOnline(data.online);
      } catch {
        if (!current.signal.aborted) setOnline(null);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 8000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      controller?.abort();
    };
  }, []);

  const assistant = data?.assistant;
  const totals = data?.totals ?? {};
  const formatter = new Intl.NumberFormat(language);
  const number = value => value == null ? '—' : formatter.format(value);

  return (
    <section className="admin-overview" aria-label={t('Статистика системы')}>
      <div className="admin-online hint">
        <span className="admin-status-dot" aria-hidden="true" />
        <span>{t('Сейчас онлайн')} <strong>{number(online)}</strong></span>
      </div>
      <div className="admin-metrics">
        <Metric label={t('Неудачные входы за 24 часа')} value={number(totals.failedLogins)} to="../logs?result=failure&period=24h" />
        <Metric label={t('Администраторы')} value={number(totals.administrators)} to="../users?role=admin" />
        <Metric label={t('Заблокированные аккаунты')} value={number(totals.banned)} to="../users?status=banned" />
        <Metric label={t('Жалобы на рассмотрении')} value={number(totals.pendingReports)} to="../reports" />
      </div>
      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>{t('Неудачные входы по дням')}</h2>
            <span className="hint">{t('По времени Минска')}</span>
          </div>
          <div className="admin-period" role="group" aria-label={t('Период')}>
            {[7, 30].map(period => (
              <button key={period} type="button" className="admin-button" aria-pressed={days === period}
                onClick={() => setDays(period)}>{t(period === 7 ? '7 дней' : '30 дней')}</button>
            ))}
          </div>
        </div>
        {error && <AdminListState error={error} retry={() => setRevision(value => value + 1)} />}
        <div className="admin-chart-frame" aria-busy={loading}>
          {data ? <ActivityChart data={data} language={language} theme={theme} t={t} />
            : <AdminListState loading={loading} />}
        </div>
      </section>
      {assistant && <details className="admin-card admin-chart-details">
        <summary>{t('Помощник DeepSeek')} · {t('С запуска сервера')}</summary>
        <table className="admin-chart-data">
          <tbody>
            <tr><th scope="row">{t('Запросы к модели')}</th><td>{number(assistant.requests)}</td></tr>
            <tr><th scope="row">{t('Ошибки запросов')}</th><td>{number(assistant.errors)}</td></tr>
            <tr><th scope="row">{t('Отменено')}</th><td>{number(assistant.cancelled)}</td></tr>
            <tr><th scope="row">{t('Среднее время ответа, мс')}</th><td>{number(assistant.averageMs)}</td></tr>
            <tr><th scope="row">{t('Токены по данным DeepSeek')}</th><td>{number(assistant.tokens)}</td></tr>
            <tr><th scope="row">{t('Ответы с данными о токенах')}</th><td>{number(assistant.measured)}</td></tr>
          </tbody>
        </table>
      </details>}
    </section>
  );
}
