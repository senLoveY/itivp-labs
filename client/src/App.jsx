import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { fetchCurrentUser, tokenKey } from './api';
import Layout from './components/Layout';
import PrivateRoute from './components/PrivateRoute';
import HomePage from './pages/HomePage';
import FeedPage from './pages/FeedPage';
import TweetPage from './pages/TweetPage';
import AboutPage from './pages/AboutPage';
import LoginPage from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(sessionStorage.getItem(tokenKey)));
  const [authError, setAuthError] = useState('');

  async function restoreUser() {
    const token = sessionStorage.getItem(tokenKey);
    if (!token) { setChecking(false); return; }
    setChecking(true);
    setAuthError('');
    try {
      setUser(await fetchCurrentUser(token));
    } catch (error) {
      if ([401, 403, 404].includes(error.status) || error instanceof SyntaxError) {
        sessionStorage.removeItem(tokenKey);
        setUser(null);
      } else {
        setAuthError(error.message);
      }
    } finally { setChecking(false); }
  }

  useEffect(() => { restoreUser(); }, []);

  function login(account, token) {
    sessionStorage.setItem(tokenKey, token);
    setAuthError('');
    setUser(account);
  }

  function logout() {
    sessionStorage.removeItem(tokenKey);
    setAuthError('');
    setUser(null);
  }

  return (
    <Routes>
      {/* Общие шапка и меню. Вложенная страница появится в Outlet макета. */}
      <Route element={<Layout user={user} onLogout={logout} />}>
        <Route index element={<HomePage />} />
        <Route path="tweets" element={<FeedPage user={user} />} />
        {/* ID публикации читается на странице через useParams. */}
        <Route path="tweets/:id" element={<TweetPage user={user} />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="login" element={<LoginPage user={user} checking={checking} onLogin={login} />} />
        {/* Защита применяется только к вложенным в PrivateRoute страницам. */}
        <Route element={<PrivateRoute user={user} checking={checking} error={authError} onRetry={restoreUser} onLogout={logout} />}>
          <Route path="profile" element={<ProfilePage user={user} onLogout={logout} />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
