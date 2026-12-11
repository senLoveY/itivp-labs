import { Link } from 'react-router-dom';
import { usePreferences } from '../preferences/context';

export default function RouteStatus({ message, onRetry }) {
  const { t } = usePreferences();

  return (
    <section className="feed route-status">
      <div role="status"><h2 className="toolbar-title">{t(message)}</h2></div>
      <div className="route-status-actions">
        {onRetry && <button type="button" className="btn-main" onClick={onRetry}>{t('Повторить')}</button>}
        <Link className="btn-outline" to="/tweets">{t('К ленте')}</Link>
      </div>
    </section>
  );
}
