import { usePreferences } from '../context/PreferencesContext';

export default function PasswordHint({ id }) {
  const { t } = usePreferences();
  return (
    <p className="api-hint" id={id}>
      {t('От 8 до 72 символов: заглавная и строчная латинские буквы, цифра и спецсимвол')}{' '}
      <span className="password-symbols">@$!%*?&amp;.</span>
    </p>
  );
}
