import { usePreferences } from './preferences/context';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import SearchBar from './components/SearchBar';
import SearchPage from './search/SearchPage';
import MessagesPage from './messages/MessagesPage';
import FloatingChats from './messages/FloatingChats';
import ChatDraftsProvider from './messages/ChatDraftsProvider';
import { useUnreadChats } from './messages/useMessageRefresh';
import { getSearchFilters, getSearchQuery, searchType, searchURL } from './search/query';
import LoginForm from './auth/LoginForm';
import PasswordRecovery from './auth/PasswordRecovery';
import { PostClockProvider } from './feed/PostTime';
import TweetList from './feed/TweetList';
import FeedPage from './feed/FeedPage';
import SettingsPage from './settings/SettingsPage';
import MyReportsPage from './reports/MyReportsPage';
import AdminPanel from './admin/AdminPanel';
import OverviewTab from './admin/OverviewTab';
import UsersTab from './admin/UsersTab';
import LogsTab from './admin/LogsTab';
import ReportsTab from './admin/ReportsTab';
import AuditTab from './admin/AuditTab';
import StatsPage from './stats/StatsPage';
import MyProfilePage from './profile/MyProfilePage';
import UserPage from './profile/UserPage';
import PostRoute from './routing/PostRoute';
import PrivateRoute from './routing/PrivateRoute';
import RouteStatus from './routing/RouteStatus';
import TabTitle from './routing/TabTitle';
import useNotifications from './notifications/useNotifications';
import Toasts from './components/Toasts';
import { fetchMyProfileAPI, getCurrentUser, setOnTokenExpired, tokenExpired } from './api';
import { clearCache } from './cache';
import { socket, connectSocket, disconnectSocket } from './socket';
import PreferencesProvider from './preferences/PreferencesProvider';
import './App.css';

function UserRoute({ username: viewerUsername, ...props }) {
  const { username } = useParams();
  return <UserPage key={username} {...props} username={username} viewerUsername={viewerUsername} />;
}

function App() {
  const [token, setToken] = useState(() => getCurrentUser() ? localStorage.getItem('token') : null);
  const user = token ? getCurrentUser() : null;

  return (
    <PreferencesProvider key={user?.id ?? 'guest'} signedIn={Boolean(user)}>
      <ChatDraftsProvider>
        <Workspace user={user} token={token} setToken={setToken} />
      </ChatDraftsProvider>
    </PreferencesProvider>
  );
}

function Workspace({ user, token, setToken }) {
  const { t, rememberSearch } = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname } = location;
  const onMessagesPage = /^\/messages(?:\/|$)/.test(pathname);
  const onAdminPage = /^\/admin(?:\/|$)/i.test(pathname);
  const unreadChats = useUnreadChats(Boolean(user));
  const [username, setUsername] = useState('');
  const [accountRole, setAccountRole] = useState(user?.role);
  const [avatarVersion, setAvatarVersion] = useState(0);
  const submittedQuery = pathname === '/search' ? getSearchQuery(location.search) : '';
  const searchFilters = pathname === '/search' ? getSearchFilters(location.search) : {};
  const [toasts, setToasts] = useState([]);
  const [connectionLost, setConnectionLost] = useState(false);

  const showToast = useCallback((text) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, text }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);
  const notifications = useNotifications(Boolean(user), showToast);

  const showReconnectToast = useEffectEvent(() => showToast(t('Соединение восстановлено')));

  function logout() {
    localStorage.removeItem('token');
    clearCache();
    setToken(null);
  }

  function openSearch(query, type = searchType(query), filters) {
    if (query.trim()) rememberSearch(query, type);
    const sort = pathname === '/search' && query.trim() === submittedQuery
      ? new URLSearchParams(location.search).get('sort') : undefined;
    navigate(searchURL(query, type, filters, sort));
    if (pathname === '/search') window.scrollTo(0, 0);
  }

  function openFoundProfile(author) {
    rememberSearch('@' + author, 'profile');
    openProfile(author);
  }

  useEffect(() => {
    setOnTokenExpired(logout);
    return () => setOnTokenExpired(() => {});
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    fetchMyProfileAPI(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setUsername(current => current || data.user.username);
        setAccountRole(data.user.role);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [user?.id]);

  useEffect(() => {
    if (!token) return;

    let lost = false;

    function onConnect() {
      if (lost) showReconnectToast();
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

    function onRoleChange({ role }) {
      setAccountRole(role);
    }

    socket.on('account:role', onRoleChange);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    connectSocket();

    return () => {
      socket.off('account:role', onRoleChange);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      disconnectSocket();
      setConnectionLost(false);
    };
  }, [token]);

  function openPost(tweet) {
    navigate('/tweets/' + tweet.id, { state: { fromFeed: true } });
  }

  function openProfile(author) {
    if (author) navigate('/users/' + encodeURIComponent(author));
  }

  function handleLogin(newToken) {
    setToken(newToken);
    const from = location.state?.from;
    navigate(from ? from.pathname + from.search + from.hash : '/tweets', { replace: true });
  }

  const isAdmin = accountRole === 'admin';
  const listProps = {
    username,
    onSearchChange: openSearch,
    onAuthorClick: openProfile,
    onOpenPost: openPost
  };

  return (
    <PostClockProvider>
      <TabTitle signedIn={Boolean(user)} unread={notifications.unread + unreadChats} />
      <Routes>
        <Route path="/forgot-password" element={<PasswordRecovery key="forgot" />} />
        <Route path="/reset-password" element={<PasswordRecovery key="reset" reset />} />
        <Route path="/login" element={user ? <Navigate to="/tweets" replace /> : <LoginForm onLogin={handleLogin} />} />
        <Route element={<PrivateRoute user={user} />}>
          <Route element={
            <div className={onAdminPage ? 'layout layout-admin' : pathname === '/stats' || onMessagesPage ? 'layout layout-wide' : 'layout'}>
              <Sidebar
                username={username}
                avatarVersion={avatarVersion}
                isAdmin={isAdmin}
                unreadChats={unreadChats}
                notifications={notifications}
                onLogout={logout}
              />
              {!onAdminPage && <SearchBar key={pathname + '|' + submittedQuery} initialQuery={submittedQuery} filters={searchFilters} onSearch={openSearch} onOpenProfile={openFoundProfile} />}
              <main className="main">
                <Outlet />
              </main>
            </div>
          }>
            <Route index element={<Navigate to="/tweets" replace />} />
            <Route path="tweets" element={<FeedPage {...listProps} />} />
            <Route path="tweets/:id" element={<PostRoute onTagClick={openSearch} onAuthorClick={openProfile} />} />
            <Route path="search" element={<SearchPage {...listProps} />} />
            <Route path="messages/:peerId?" element={<MessagesPage userId={user?.id} />} />
            <Route path="profile" element={
              <TweetList
                key="profile"
                author={username}
                enabled={Boolean(username)}
                header={<MyProfilePage version={avatarVersion} onLoaded={setUsername} onSaved={profile => {
                  clearCache();
                  setUsername(profile.username);
                  setAvatarVersion(value => value + 1);
                  showToast(t('Профиль сохранён'));
                }} />}
                title={t('Публикации')}
                showForm={false}
                showSort
                {...listProps}
              />
            } />
            <Route path="users/:username" element={<UserRoute onBack={() => navigate('/tweets')} {...listProps} />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="my-reports" element={<MyReportsPage />} />
            <Route element={<PrivateRoute user={user && { ...user, role: accountRole }} admin />}>
              <Route path="admin" element={<AdminPanel />}>
                <Route index element={<Navigate to="overview" replace />} />
                <Route path="overview" element={<OverviewTab />} />
                <Route path="users" element={<UsersTab userId={user?.id} onToast={showToast} />} />
                <Route path="logs" element={<LogsTab />} />
                <Route path="reports" element={<ReportsTab onToast={showToast} />} />
                <Route path="audit" element={<AuditTab />} />
              </Route>
            </Route>
            <Route path="*" element={<RouteStatus message="Страница не найдена." />} />
          </Route>
        </Route>
      </Routes>
      {user && <FloatingChats userId={user.id} unread={unreadChats} hidden={onMessagesPage} />}

      {connectionLost && <div className="connection-lost">{t('Нет соединения с сервером, переподключение…')}</div>}
      <Toasts toasts={toasts} />
    </PostClockProvider>
  );
}

export default App;
