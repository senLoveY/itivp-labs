import { useId } from 'react';
import { usePreferences } from '../preferences/context';

export default function EmailCodeField({ code, onChange }) {
  const { t } = usePreferences();
  const id = useId();
  return (
    <div className="login-field">
      <label htmlFor={id}>{t('Код из письма')}</label>
      <input id={id} type="text" inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6}" maxLength={6} required value={code}
        onChange={event => onChange(event.target.value.replace(/\D/g, ''))} />
    </div>
  );
}
