import { NavLink } from 'react-router-dom';
import { ChartIcon, CompassIcon, LogoutIcon, ShieldIcon, UserIcon } from './Icons';
import UserAvatar from './UserAvatar';
import NotificationBell from './NotificationBell';

function Sidebar({ email, avatarVersion, isAdmin, onlineCount, onLogout, onToast }) {
  const pages = [
    { path: '/tweets', title: 'Лента', icon: <CompassIcon /> },
    { path: '/profile', title: 'Профиль', icon: <UserIcon /> },
    { path: '/stats', title: 'Статистика', icon: <ChartIcon /> }
  ];
  if (isAdmin) pages.push({ path: '/admin', title: 'Админка', icon: <ShieldIcon /> });

  return (
    <aside className="sidebar">
      <b className="logo">
        <span className="side-label">Микроблог</span>
        <span className="logo-short">М</span>
      </b>

      <nav className="side-nav">
        {pages.map(p => (
          <NavLink
            key={p.path}
            to={p.path}
            className={({ isActive }) => isActive ? 'side-link active' : 'side-link'}
            title={p.title}
          >
            {p.icon}
            <span className="side-label">{p.title}</span>
          </NavLink>
        ))}
        <NotificationBell onToast={onToast} />
      </nav>

      <div className="side-bottom">
        <div className="side-online hint" title="Пользователей в сети">
          <span className="online-dot-inline" />
          <span className="side-label">В сети:</span>
          {onlineCount}
        </div>

        <div className="side-user">
          <UserAvatar email={email} version={avatarVersion} />
          <span className="side-label side-email" title={email}>{email}</span>
          <button className="side-logout" onClick={onLogout} title="Выйти">
            <LogoutIcon />
          </button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
