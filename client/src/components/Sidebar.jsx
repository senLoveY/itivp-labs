import { usePreferences } from '../preferences/context';
import { NavLink } from 'react-router-dom';
import { ChartIcon, CommentIcon, CompassIcon, FlagIcon, LogoutIcon, SettingsIcon, ShieldIcon, UserIcon } from './Icons';
import UserAvatar from './UserAvatar';
import NotificationBell from './NotificationBell';

function Sidebar({ username, avatarVersion, isAdmin, unreadChats, notifications, onLogout }) {
  const { t } = usePreferences();
  const pages = [
    { path: '/tweets', title: t('Лента'), icon: <CompassIcon /> },
    { path: '/messages', title: t('Сообщения'), icon: <CommentIcon />, unread: unreadChats },
    { path: '/profile', title: t('Профиль'), icon: <UserIcon /> },
    { path: '/stats', title: t('Статистика'), icon: <ChartIcon /> },
    { path: '/my-reports', title: t('Мои жалобы'), icon: <FlagIcon /> }
  ];
  if (isAdmin) pages.push({ path: '/admin', title: t('Админка'), icon: <ShieldIcon /> });
  pages.push({ path: '/settings', title: t('Настройки'), icon: <SettingsIcon /> });

  return (
    <aside className="sidebar">
      <b className="logo">
        <span className="side-label">{t('Микроблог')}</span>
        <span className="logo-short">{t('М')}</span>
      </b>

      <nav className="side-nav" aria-label={t('Навигация')}>
        {pages.map(p => (
          <NavLink
            key={p.path}
            to={p.path}
            className={({ isActive }) => isActive ? 'side-link active' : 'side-link'}
            title={p.title}
            aria-label={p.unread ? p.title + ' · ' + t('Непрочитанные диалоги') + ' ' + p.unread : p.title}
          >
            {p.path === '/messages' ? (
              <span className="side-chat-icon" aria-hidden="true">
                {p.icon}
                {p.unread > 0 && <span className="side-chat-badge">{p.unread > 99 ? '99+' : p.unread}</span>}
              </span>
            ) : p.icon}
            <span className="side-label">{p.title}</span>
          </NavLink>
        ))}
        <NotificationBell {...notifications} />
      </nav>

      <div className="side-bottom">
        <div className="side-user">
          <UserAvatar username={username} version={avatarVersion} />
          <span className="side-label side-username" title={username ? '@' + username : undefined}>{username && '@' + username}</span>
          <button className="side-logout" onClick={onLogout} title={t('Выйти')} aria-label={t('Выйти')}>
            <LogoutIcon />
          </button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
