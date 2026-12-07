// Отдельный учебный пример: промежуточные компоненты не используют userName.
// Для сравнения с рабочим AuthContext. Не подключается к интерфейсу приложения.
export default function PropDrillingDemo({ userName }) {
  return <Header userName={userName} />;
}
function Header({ userName }) {
  return <Navigation userName={userName} />;
}
function Navigation({ userName }) {
  return <UserMenu userName={userName} />;
}
function UserMenu({ userName }) {
  return <UserName userName={userName} />;
}
function UserName({ userName }) {
  return <span>{userName}</span>;
}
