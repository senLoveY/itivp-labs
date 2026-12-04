import { Link, NavLink, Outlet } from 'react-router-dom';

export default function Layout({ user, onLogout }) {
  const linkClass = ({ isActive }) => isActive ? 'nav-link active' : 'nav-link';
  return (
    <>
      <header>
        <div className="app-nav">
          <Link className="brand" to="/">Микроблог</Link>
          <nav aria-label="Главное меню">
            <NavLink to="/" end className={linkClass}>Главная</NavLink>
            <NavLink to="/tweets" className={linkClass}>Лента</NavLink>
            <NavLink to="/about" className={linkClass}>О проекте</NavLink>
            <NavLink to="/profile" className={linkClass}>Профиль</NavLink>
            {!user && <NavLink to="/login" className={linkClass}>Вход</NavLink>}
          </nav>
          {user && <button type="button" onClick={onLogout}>Выйти</button>}
        </div>
      </header>
      <main><Outlet /></main>
    </>
  );
}
