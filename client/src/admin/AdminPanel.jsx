import { NavLink, Outlet } from 'react-router-dom';
import { usePreferences } from '../preferences/context';
import './admin.css';

const sections = [
  ['overview', 'Обзор'],
  ['users', 'Пользователи'],
  ['logs', 'Журнал входов'],
  ['reports', 'Жалобы'],
  ['audit', 'Журнал действий']
];

export default function AdminPanel() {
  const { t } = usePreferences();

  return (
    <div className="admin-workspace">
      <header className="admin-header">
        <h1>{t('Админка')}</h1>
        <nav className="admin-nav" aria-label={t('Разделы админки')}>
          {sections.map(([path, label]) => <NavLink key={path} to={path}>{t(label)}</NavLink>)}
        </nav>
      </header>
      <Outlet />
    </div>
  );
}
