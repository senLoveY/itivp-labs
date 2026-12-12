import { Link } from 'react-router-dom';
import { usePreferences } from '../preferences/context';
import { reportReasons, reportTargets } from './labels';

const statusLabels = { pending: 'На рассмотрении', dismissed: 'Отклонена', removed: 'Материал удалён' };

export default function ReportCard({ report, showReporter = false, children }) {
  const { t, language } = usePreferences();
  const moderator = showReporter ? report.moderatorUsername ?? report.moderator?.username : null;

  return (
    <article className="report-card">
      <header>
        <div className="report-heading">
          <b>{t(reportTargets[report.targetType])} · {t(reportReasons[report.reason])}</b>
          <time className="hint" dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString(language)}</time>
        </div>
        <span className="report-status">{t(statusLabels[report.status])}</span>
      </header>
      {report.excerpt && <p className="report-excerpt">{report.excerpt}</p>}
      <div className="report-meta">
        {showReporter && (
          <span className="hint">{t('Отправитель:')} {report.reporter?.username ? '@' + report.reporter.username : t('Пользователь не найден')}</span>
        )}
        {!(report.targetType === 'post' && report.status === 'removed') && (
          <Link className="report-source" to={'/tweets/' + report.tweetId}>{t('Открыть публикацию')}</Link>
        )}
      </div>
      {children || (report.resolvedAt && (
        <div className="report-resolution">
          <p className="hint">
            {t('Рассмотрена')} <time dateTime={report.resolvedAt}>{new Date(report.resolvedAt).toLocaleString(language)}</time>
            {moderator && ' · @' + moderator}
          </p>
          {report.resolutionNote ? (
            <p className="report-resolution-note">{report.resolutionNote}</p>
          ) : showReporter && <p className="hint">{t('Пояснение к решению не сохранено.')}</p>}
        </div>
      ))}
    </article>
  );
}
