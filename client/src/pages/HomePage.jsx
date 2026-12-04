import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <section className="panel">
      <h1>Место для ваших мыслей</h1>
      <p>Делитесь короткими историями, читайте публикации и присоединяйтесь к обсуждениям.</p>
      <p className="api-hint">Лента открыта для всех. Войдите, чтобы написать пост или оставить комментарий.</p>
      <div className="actions"><Link className="button primary" to="/tweets">Перейти в ленту</Link><Link className="button" to="/about">О проекте</Link></div>
    </section>
  );
}
