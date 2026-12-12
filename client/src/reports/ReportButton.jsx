import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { submitReportAPI } from '../api';
import CloseIcon from '../components/CloseIcon';
import { FlagIcon } from '../components/Icons';
import { usePreferences } from '../preferences/context';
import { reportReasons } from './labels';

export default function ReportButton({ targetType, targetId, commentId, disabled }) {
  const { t } = usePreferences();
  const dialog = useRef(null);
  const reasonInput = useRef(null);
  const titleId = useId();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  function open() {
    setReason('');
    setError('');
    dialog.current.showModal();
    reasonInput.current.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      await submitReportAPI({ targetType, targetId, commentId, reason });
      setSent(true);
      dialog.current?.close();
    } catch (error) {
      setError(error.response?.data?.error || 'Не удалось отправить жалобу.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="icon-action" title={t('Пожаловаться')} aria-label={t('Пожаловаться')}
        disabled={disabled || sent} onClick={open}>
        <FlagIcon aria-hidden="true" />
      </button>
      {sent && (
        <span className="hint report-feedback" role="status">{t('Жалоба отправлена')} <Link to="/my-reports">{t('Мои жалобы')}</Link></span>
      )}
      <dialog ref={dialog} className="composer-dialog report-dialog" aria-labelledby={titleId}
        onCancel={event => { if (busy) event.preventDefault(); }}>
        <form className="form report-form" onSubmit={submit}>
          <div className="modal-head">
            <h2 id={titleId}>{t('Пожаловаться')}</h2>
            <button type="button" className="modal-cancel centered-close" aria-label={t('Закрыть')}
              disabled={busy} onClick={() => dialog.current.close()}><CloseIcon /></button>
          </div>
          <div className="report-dialog-body">
            <label>
              {t('Причина жалобы')}
              <select ref={reasonInput} value={reason} onChange={event => setReason(event.target.value)} disabled={busy} required>
                <option value="">{t('Выберите причину')}</option>
                {Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </label>
            {error && <p className="error" role="alert">{t(error)}</p>}
          </div>
          <div className="modal-foot">
            <button type="button" disabled={busy} onClick={() => dialog.current.close()}>{t('Отмена')}</button>
            <button className="btn-main" type="submit" disabled={!reason || busy}>{t('Отправить жалобу')}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
