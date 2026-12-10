import { usePreferences } from '../preferences/context';
import { NavLink } from 'react-router-dom';
import { ChartIcon, CompassIcon, FlagIcon, LogoutIcon, SettingsIcon, ShieldIcon, UserIcon } from './Icons';
import UserAvatar from './UserAvatar';
import PreferencesControls from '../preferences/PreferencesControls';
import NotificationBell from './NotificationBell';

function Sidebar({ username, avatarVersion, isAdmin, onlineCount, onLogout, onToast }) {
  const { t } = usePreferences();
  const pages = [
    { path: '/tweets', title: t('Лента'), icon: <CompassIcon /> },
    { path: '/profile', title: t('Профиль'), icon: <UserIcon /> },
    { path: '/stats', title: t('Статистика'), icon: <ChartIcon /> },
    { path: '/my-reports', title: t('Мои жалобы'), icon: <FlagIcon /> }
  ];
  if (isAdmin) pages.push({ path: '/admin', title: t('Админка'), icon: <ShieldIcon /> });

  return (
    <aside className="sidebar">
      <b className="logo">
        <span className="side-label">{t('Микроблог')}</span>
        <span className="logo-short">{t('М')}</span>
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
        <NavLink to="/settings" className={({ isActive }) => isActive ? 'side-link active' : 'side-link'} title={t('Настройки')}>
          <SettingsIcon />
          <span className="side-label">{t('Настройки')}</span>
        </NavLink>
        <PreferencesControls />
        <div className="side-online hint" title={t('Пользователей в сети')}>
          <span className="online-dot-inline" />
          <span className="side-label">{t('В сети:')}</span>
          {onlineCount}
        </div>

        <div className="side-user">
          <UserAvatar username={username} version={avatarVersion} />
          <span className="side-label side-email" title={username ? '@' + username : undefined}>{username && '@' + username}</span>
          <button className="side-logout" onClick={onLogout} title={t('Выйти')}>
            <LogoutIcon />
          </button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
