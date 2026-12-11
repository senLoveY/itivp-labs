import { useId, useState } from 'react';
import { fetchMessageBlocksAPI, fetchMessageSettingsAPI, saveMessageSettingsAPI, unblockMessagesAPI } from '../api';
import Loader from '../components/Loader';
import { CheckIcon } from '../components/Icons';
import { usePreferences } from '../preferences/context';
import SettingsAccounts from '../settings/SettingsAccounts';
import { useMessageRefresh } from './useMessageRefresh';

const AUDIENCES = [
  { value: 'following', label: 'Те, на кого я подписан' },
  { value: 'all', label: 'Все пользователи' }
];

export default function MessageSettings() {
  const { t } = usePreferences();
  const audienceId = useId();
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);

  async function load(signal) {
    try {
      const [preferences, blocks] = await Promise.all([fetchMessageSettingsAPI(signal), fetchMessageBlocksAPI(signal)]);
      if (!signal?.aborted) {
        setSettings({ ...preferences.data, blocks: blocks.data.users });
        setLoadError(false);
      }
    } catch {
      if (!signal?.aborted) setLoadError(true);
    }
  }

  useMessageRefresh(load);

  async function change(allowMessagesFromAll) {
    setBusy(true);
    setError('');
    try {
      const { data } = await saveMessageSettingsAPI(allowMessagesFromAll);
      setSettings(previous => ({ ...previous, ...data }));
    } catch {
      setError('Не удалось сохранить настройки.');
    } finally {
      setBusy(false);
    }
  }

  async function unblock(id) {
    setBusy(true);
    setError('');
    try {
      await unblockMessagesAPI(id);
      setSettings(previous => ({ ...previous, blocks: previous.blocks.filter(account => account.id !== id) }));
    } catch {
      setError('Не удалось изменить блокировку.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card" aria-labelledby="message-settings">
      <h2 className="settings-card-title" id="message-settings">{t('Сообщения')}</h2>
      {loadError && (
        <div className="settings-feedback">
          <p className="settings-error" role="alert">{t('Не удалось открыть настройки.')}</p>
          <button type="button" className="settings-button" onClick={() => load()}>{t('Повторить')}</button>
        </div>
      )}
      {!settings && !loadError && <div className="settings-loading"><Loader /></div>}
      {settings && (
        <>
          <div className="settings-audience">
            <h3 className="settings-label" id={audienceId}>{t('Кто может начать со мной диалог')}</h3>
            <p className="settings-audience-note" id={audienceId + '-hint'}>{t('Настройка применяется к новым диалогам.')}</p>
            <div className="settings-audience-list" role="radiogroup" aria-labelledby={audienceId}
              aria-describedby={audienceId + '-hint'} aria-busy={busy}>
              {AUDIENCES.map(option => (
                <label key={option.value} className="settings-audience-option">
                  <input type="radio" name={audienceId} value={option.value} aria-disabled={busy}
                    className="visually-hidden settings-audience-input"
                    checked={settings.allowMessagesFromAll === (option.value === 'all')}
                    onChange={() => { if (!busy) void change(option.value === 'all'); }} />
                  <span className="settings-audience-label">
                    <span>{t(option.label)}</span>
                    <span className="settings-audience-mark" aria-hidden="true"><CheckIcon /></span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          {error && <p className="settings-error settings-row" role="alert">{t(error)}</p>}
          <div className="settings-subsection">
            <h3 className="settings-label">{t('Заблокированные собеседники')}</h3>
            <SettingsAccounts accounts={settings.blocks} busy={busy} onAction={unblock}
              actionLabel={t('Разблокировать')} emptyLabel={t('Заблокированных собеседников нет.')} />
          </div>
        </>
      )}
    </section>
  );
}
