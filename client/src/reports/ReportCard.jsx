import { Link } from 'react-router-dom';
import { usePreferences } from '../preferences/context';
import { reportReasons, reportTargets } from './labels';

const statusLabels = { pending: 'На рассмотрении', dismissed: 'Отклонена', removed: 'Материал удалён' };

export default function ReportCard({ report, showReporter = false, children }) {
  const { t, language } = usePreferences();

  return (
    <article className="report-card">
      <header>
        <b>{t(reportTargets[report.targetType])} · {t(reportReasons[report.reason])}</b>
        <span className="hint">{new Date(report.createdAt).toLocaleString(language)}</span>
      </header>
      {report.excerpt && <p className="report-excerpt">{report.excerpt}</p>}
      {showReporter && (
        <p className="hint">{t('Отправитель:')} {report.reporter?.username ? '@' + report.reporter.username : t('Пользователь не найден')}</p>
      )}
      {!(report.targetType === 'post' && report.status === 'removed') && (
        <Link to={'/tweets/' + report.tweetId}>{t('Открыть публикацию')}</Link>
      )}
      {children || (
        <p className="hint">
          {t(statusLabels[report.status])}
          {report.moderator?.username && ' · @' + report.moderator.username}
          {report.resolvedAt && ' · ' + new Date(report.resolvedAt).toLocaleString(language)}
        </p>
      )}
    </article>
  );
}
