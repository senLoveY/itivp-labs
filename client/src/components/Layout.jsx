import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useFavorites } from '../context/FavoritesContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, language, toggleTheme, toggleLanguage, t, storageError } = usePreferences();
  const { favorites } = useFavorites();
  const isDark = theme === 'dark';
  const themeTitle = t(isDark ? 'Включить светлую тему' : 'Включить тёмную тему');
  const linkClass = ({ isActive }) => isActive ? 'nav-link active' : 'nav-link';
  const menuLinks = (
    <>
      <NavLink to="/" end className={linkClass}>{t('Главная')}</NavLink>
      <NavLink to="/tweets" className={linkClass}>{t('Лента')}</NavLink>
      <NavLink to="/about" className={linkClass}>{t('О проекте')}</NavLink>
      <NavLink to="/profile" className={linkClass}>{t('Профиль')}</NavLink>
      {user
        ? <NavLink to="/favorites" className={linkClass}>{t('Избранное')} <span className="favorite-count">{favorites.length}</span></NavLink>
        : <NavLink to="/login" className={linkClass}>{t('Вход')}</NavLink>}
    </>
  );
  return (
    <>
      <header>
        <div className="app-nav">
          <Link className="brand" to="/">{t('Микроблог')}</Link>
          <nav className="nav-wide" aria-label={t('Главное меню')}>{menuLinks}</nav>
          {user && <div className="nav-settings">
            <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={themeTitle} title={themeTitle}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                {isDark ? <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
                </> : <path d="M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13Z" />}
              </svg>
            </button>
            <button type="button" onClick={toggleLanguage} aria-label={t('Сменить язык')} title={t('Сменить язык')}>{language === 'ru' ? 'EN' : 'RU'}</button>
            <button type="button" className="nav-logout" onClick={logout}>{t('Выйти')}</button>
          </div>}
          <nav className="nav-compact" aria-label={t('Главное меню')}>{menuLinks}</nav>
        </div>
      </header>
      <main>
        {storageError && <p className="api-message" role="alert">{t('Настройки работают, но браузер не разрешил сохранить их после перезагрузки.')}</p>}
        <Outlet />
      </main>
    </>
  );
}
