import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { banUserAPI, changeRoleAPI, unbanUserAPI } from '../api';
import { usePreferences } from '../preferences/context';
import CloseIcon from '../components/CloseIcon';

const actions = {
  ban: { label: 'Заблокировать', success: 'Пользователь заблокирован' },
  unban: { label: 'Разблокировать', success: 'Пользователь разблокирован' },
  promote: { label: 'Сделать администратором', success: 'Роль пользователя обновлена' },
  demote: { label: 'Снять права администратора', success: 'Роль пользователя обновлена' }
};

export default function UserActionsDialog({ account, onClose, onSaved }) {
  const { t } = usePreferences();
  const dialog = useRef(null);
  const [mode, setMode] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current.showModal(); }, []);

  function choose(action) {
    setMode(action);
    setError('');
    setReason('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'ban') await banUserAPI(account.id, reason.trim());
      else if (mode === 'unban') await unbanUserAPI(account.id, reason.trim());
      else await changeRoleAPI(account.id, mode === 'promote' ? 'admin' : 'user', reason.trim());
      onSaved(t(actions[mode].success));
      dialog.current.close();
    } catch (error) {
      setError(error.response?.data?.error || 'Не удалось сохранить изменение.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog className="composer-dialog admin-dialog" ref={dialog} onClose={onClose}
      onCancel={event => { if (busy) event.preventDefault(); }} aria-labelledby="admin-user-actions-title">
      <div className="modal-head">
        <h2 id="admin-user-actions-title">{t(mode ? actions[mode].label : 'Действия пользователя')}</h2>
        <button type="button" className="modal-cancel centered-close" disabled={busy}
          aria-label={t('Закрыть')} onClick={() => dialog.current.close()}><CloseIcon /></button>
      </div>
      <div className="admin-dialog-content">
        <div className="admin-account-detail">
          <Link to={'/users/' + encodeURIComponent(account.username)}>@{account.username}</Link>
          <span className="hint">{account.email} · ID {account.id}</span>
          {account.isBanned && account.banReason && <span className="hint">{t('Причина блокировки') + ' · ' + account.banReason}</span>}
        </div>
        {!mode ? (
          <div className="admin-dialog-choices">
            {(account.isBanned || account.role !== 'admin') && (
              <button type="button" className={'admin-button' + (account.isBanned ? '' : ' btn-danger')}
                onClick={() => choose(account.isBanned ? 'unban' : 'ban')}>
                {t(actions[account.isBanned ? 'unban' : 'ban'].label)}
              </button>
            )}
            <button type="button" className="admin-button" onClick={() => choose(account.role === 'admin' ? 'demote' : 'promote')}>
              {t(actions[account.role === 'admin' ? 'demote' : 'promote'].label)}
            </button>
          </div>
        ) : (
          <form className="admin-dialog-form" onSubmit={submit}>
            <label>
              {t(mode === 'ban' ? 'Причина блокировки' : 'Комментарий (необязательно)')}
              <textarea rows={2} maxLength={200} required={mode === 'ban'} value={reason}
                onChange={event => setReason(event.target.value)} />
            </label>
            {error && <p className="error" role="alert">{t(error)}</p>}
            <div className="admin-dialog-choices">
              <button type="button" className="admin-button" onClick={() => choose('')} disabled={busy}>{t('Назад')}</button>
              <button type="submit" className="btn-main admin-button" disabled={busy || (mode === 'ban' && !reason.trim())}>
                {t(actions[mode].label)}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
