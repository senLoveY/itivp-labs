import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import SearchBar from './components/SearchBar';
import LoginForm from './auth/LoginForm';
import { PostClockProvider } from './feed/PostTime';
import TweetList from './feed/TweetList';
import AdminPanel from './admin/AdminPanel';
import StatsPage from './stats/StatsPage';
import MyProfilePage from './profile/MyProfilePage';
import UserPage from './profile/UserPage';
import PostRoute from './routing/PostRoute';
import PrivateRoute from './routing/PrivateRoute';
import Toasts from './components/Toasts';
import { getCurrentUser, setOnTokenExpired, tokenExpired } from './api';
import { clearCache } from './cache';
import { socket, connectSocket, disconnectSocket } from './socket';
import { OnlineContext } from './online';
import './App.css';

function UserRoute(props) {
  const { email } = useParams();
  return <UserPage key={email} email={email} {...props} />;
}

function App() {
  const [token, setToken] = useState(() => getCurrentUser() ? localStorage.getItem('token') : null);
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname } = location;
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [search, setSearch] = useState('');
  const [online, setOnline] = useState(new Set());
  const [toasts, setToasts] = useState([]);
  const [connectionLost, setConnectionLost] = useState(false);

  const showToast = useCallback((text) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, text }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('email');
    clearCache();
    setSearch('');
    setToken(null);
  }

  function changeSearch(value) {
    setSearch(value);
    if (!['/tweets', '/profile'].includes(pathname) && !pathname.startsWith('/users/')) {
      navigate('/tweets');
    }
  }

  useEffect(() => {
    setOnTokenExpired(logout);
    return () => setOnTokenExpired(() => {});
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!token) return;

    function onList(list) {
      setOnline(new Set(list));
    }

    function onUserOnline(email) {
      setOnline(prev => new Set(prev).add(email));
      showToast(`${email} в сети`);
    }

    function onUserOffline(email) {
      setOnline(prev => {
        const next = new Set(prev);
        next.delete(email);
        return next;
      });
      showToast(`${email} вышел`);
    }

    let lost = false;

    function onConnect() {
      if (lost) showToast('Соединение восстановлено');
      lost = false;
      setConnectionLost(false);
    }

    function onDisconnect(reason) {
      if (reason === 'io client disconnect') return;
      lost = true;
      setConnectionLost(true);
      if (reason === 'io server disconnect') socket.connect();
    }

    function onConnectError(err) {
      if (err.message === 'Invalid or expired token.') {
        tokenExpired();
        return;
      }
      lost = true;
      setConnectionLost(true);
    }

    socket.on('users:online', onList);
    socket.on('user:online', onUserOnline);
    socket.on('user:offline', onUserOffline);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    connectSocket();

    return () => {
      socket.off('users:online', onList);
      socket.off('user:online', onUserOnline);
      socket.off('user:offline', onUserOffline);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      disconnectSocket();
      setOnline(new Set());
      setConnectionLost(false);
    };
  }, [token, showToast]);

  function openPost(tweet) {
    navigate('/tweets/' + tweet.id, { state: { fromFeed: true } });
  }

  function openProfile(email) {
    navigate(email === user?.email ? '/profile' : '/users/' + encodeURIComponent(email));
  }

  function handleLogin(newToken) {
    setToken(newToken);
    const from = location.state?.from;
    navigate(from ? from.pathname + from.search + from.hash : '/tweets', { replace: true });
  }

  const user = token ? getCurrentUser() : null;
  const isAdmin = user?.role === 'admin';
  const listProps = {
    search,
    onSearchChange: changeSearch,
    onAuthorClick: openProfile,
    onOpenPost: openPost
  };

  return (
    <OnlineContext.Provider value={online}>
      <PostClockProvider>
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/tweets" replace /> : <LoginForm onLogin={handleLogin} />} />
          <Route element={<PrivateRoute user={user} />}>
            <Route element={
              <div className="layout">
                <Sidebar
                  email={user?.email}
                  avatarVersion={avatarVersion}
                  isAdmin={isAdmin}
                  onlineCount={online.size}
                  onLogout={logout}
                  onToast={showToast}
                />
                <main className={['/stats', '/admin'].includes(pathname) ? 'main wide' : 'main'}>
                  <SearchBar value={search} onChange={changeSearch} />
                  <Outlet />
                </main>
              </div>
            }>
              <Route index element={<Navigate to="/tweets" replace />} />
              <Route path="tweets" element={<TweetList key="feed" {...listProps} />} />
              <Route path="tweets/:id" element={<PostRoute onTagClick={changeSearch} onAuthorClick={openProfile} />} />
              <Route path="profile" element={
                <TweetList
                  key="profile"
                  author={user?.email}
                  header={<MyProfilePage version={avatarVersion} onSaved={() => {
                    setAvatarVersion(value => value + 1);
                    showToast('Профиль сохранён');
                  }} />}
                  title="Публикации"
                  showForm={false}
                  showSort
                  {...listProps}
                />
              } />
              <Route path="users/:email" element={<UserRoute onBack={() => navigate('/tweets')} {...listProps} />} />
              <Route path="stats" element={<StatsPage />} />
              <Route element={<PrivateRoute user={user} admin />}>
                <Route path="admin" element={<AdminPanel />} />
              </Route>
              <Route path="*" element={<p className="feed message">Страница не найдена. <Link to="/tweets">К ленте</Link></p>} />
            </Route>
          </Route>
        </Routes>

        {connectionLost && <div className="connection-lost">Нет соединения с сервером, переподключение…</div>}
        <Toasts toasts={toasts} />
      </PostClockProvider>
    </OnlineContext.Provider>
  );
}

export default App;
