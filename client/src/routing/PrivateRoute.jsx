import { Navigate, Outlet, useLocation } from 'react-router-dom';

export default function PrivateRoute({ user, admin = false }) {
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/tweets" replace />;
  return <Outlet />;
}
