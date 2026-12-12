import { usePreferences } from '../preferences/context';
import { notificationTitles } from './types';

export default function NotificationSettings() {
  const { t, ready, loadError, saveError, retry, notificationToasts, changeNotificationToast } = usePreferences();

  return (
    <section className="settings-card" aria-labelledby="notification-settings">
      <h2 className="settings-card-title" id="notification-settings">{t('Уведомления')}</h2>
      <p className="settings-note" id="notification-toast-hint">
        {t('Выберите, какие уведомления будут всплывать на экране. Все события остаются в списке уведомлений.')}
      </p>
      <div role="group" aria-labelledby="notification-settings" aria-describedby="notification-toast-hint">
        {Object.entries(notificationTitles).map(([type, label]) => (
          <label key={type} className="settings-row settings-notification-row">
            <span className="settings-label">{t(label)}</span>
            <input type="checkbox" role="switch" checked={notificationToasts[type]}
              disabled={!ready} onChange={event => changeNotificationToast(type, event.target.checked)} />
          </label>
        ))}
      </div>
      {loadError && (
        <div className="settings-feedback">
          <p className="settings-error" role="alert">{t('Не удалось открыть настройки.')}</p>
          <button type="button" className="settings-button" onClick={retry}>{t('Повторить')}</button>
        </div>
      )}
      {saveError && <p className="settings-error settings-row" role="status">{t('Не удалось сохранить настройки.')}</p>}
    </section>
  );
}
