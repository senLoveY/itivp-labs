import { Navigate, Outlet, useLocation } from 'react-router-dom';

export default function PrivateRoute({ user, checking, error, onRetry, onLogout }) {
  const location = useLocation();
  if (checking) return <p role="status">Проверка входа…</p>;
  if (error) return (
    <section className="panel">
      <p className="api-message" role="alert">{error}</p>
      <div className="actions"><button onClick={onRetry}>Повторить</button><button onClick={onLogout}>Выйти</button></div>
    </section>
  );
  // Сохраняем исходный адрес, чтобы вернуться к нему после входа.
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />;
}
