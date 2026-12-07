import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

export default function PrivateRoute() {
  const { t } = usePreferences();
  const { user, checking, authError: error, restoreUser: onRetry, logout: onLogout } = useAuth();
  const location = useLocation();
  if (checking) return <p role="status">{t("Проверка входа…")}</p>;
  if (error) return (
    <section className="panel">
      <p className="api-message" role="alert">{t(error)}</p>
      <div className="actions"><button onClick={onRetry}>{t("Повторить")}</button><button onClick={onLogout}>{t("Выйти")}</button></div>
    </section>
  );
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />;
}
